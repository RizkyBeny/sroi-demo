import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import type { SavedAiAnalysis } from "../app/ai-analyzer/components/AiReportDocument";
import { applyAnalysisInputs, parseAnalysisInputs } from "../app/lib/analysisInputs";
import { executeFormulationDeterministic, FormulationSpecSchema, type FormulationSpec } from "../app/lib/aiSroiExecutor";
import { buildReportDocxBuffer } from "../app/lib/docxExport/buildReportDocx";
import { buildReportHtml } from "../app/lib/gdocExport/buildReportHtml";
import { computeSampleCoverage, sampleCoverageNote } from "../app/lib/reportExport/sampleCoverage";
import { guardrailNotes, reportMetaParts } from "../app/lib/reportExport/reportModel";
import { buildFullReportDoc } from "../app/lib/fullReport/model";
import { makeFullReportItem, makeSavedFullReport } from "./fixtures/fullReport";

function spec(overrides: Partial<{ consulted: number; population: number; adj: boolean }> = {}): FormulationSpec {
  return FormulationSpecSchema.parse({
    program_meta: { title: "Program Uji", respondent_count: overrides.consulted ?? 10 },
    stakeholders: [
      { id: "s1", name: "Petani", n_consulted: overrides.consulted ?? 10, n_population: overrides.population ?? 0 },
    ],
    outcomes: [
      {
        id: "o1",
        stakeholder_id: "s1",
        indicator: "Kenaikan pendapatan",
        valuation: { type: "direct", annual_gross_idr: 100_000_000 },
        duration_years: 3,
      },
    ],
    impact_adjustments:
      overrides.adj === false
        ? []
        : [
            {
              stakeholder_id: "s1",
              deadweight: { rate: 0.2, rationale: "AI" },
              attribution: { other_rate: 0.1, rationale: "AI" },
            },
          ],
    investment: { components: [{ id: "i1", amount_idr: 50_000_000 }] },
  });
}

const form = (entries: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.append(k, v);
  return fd;
};

describe("sample coverage", () => {
  it("10 dari 20 → parsial, dengan keterangan tidak semua penerima manfaat disurvei", () => {
    const c = computeSampleCoverage(spec(), { beneficiaryPopulation: 20 });
    expect(c).toMatchObject({ respondents: 10, population: 20, partial: true, percent: 50, populationSource: "form" });
    const note = sampleCoverageNote(c);
    expect(note.tone).toBe("warning");
    expect(note.lines[0]).toContain("**10 dari 20 penerima manfaat (50%)**");
    expect(note.lines[0]).toContain("Tidak semua penerima manfaat disurvei");
    expect(note.lines[0]).toContain("tidak diekstrapolasi");
  });

  it("populasi tidak diketahui → catatan 'tidak dapat dinilai'", () => {
    const c = computeSampleCoverage(spec());
    expect(c.population).toBeNull();
    expect(sampleCoverageNote(c).lines[0]).toContain("cakupan sampel tidak dapat dinilai");
  });

  it("semua penerima manfaat disurvei → tidak parsial", () => {
    const c = computeSampleCoverage(spec({ population: 10 }));
    expect(c.partial).toBe(false);
    expect(sampleCoverageNote(c).tone).toBe("info");
  });

  it("memakai n_population dokumen bila form kosong", () => {
    const c = computeSampleCoverage(spec({ consulted: 5, population: 25 }));
    expect(c).toMatchObject({ respondents: 5, population: 25, partial: true, populationSource: "dokumen" });
  });
});

describe("parseAnalysisInputs", () => {
  it("kosong = Otomatis", () => {
    expect(parseAnalysisInputs(form({}))).toEqual({ inputs: {} });
  });

  it("mengubah persen ke rate dan menerima 0 sebagai nilai manual", () => {
    expect(
      parseAnalysisInputs(
        form({ beneficiaryPopulation: "20", deadweightPct: "0", attributionPct: "12,5", displacementIdr: "1000000", dropOffPct: "20" })
      )
    ).toEqual({
      inputs: {
        beneficiaryPopulation: 20,
        adjustmentOverrides: { deadweightRate: 0, attributionRate: 0.125, displacementIdr: 1_000_000, dropOffRate: 0.2 },
      },
    });
  });

  it("membaca total responden & komponen investasi", () => {
    expect(
      parseAnalysisInputs(
        form({
          beneficiaryPopulation: "20",
          respondentCount: "10",
          investmentItems: JSON.stringify([
            { label: "Bibit Kopi", value: 40_000_000 },
            { label: "Pelatihan", value: 20_000_000 },
            { label: "Kosong", value: 0 },
          ]),
        })
      )
    ).toEqual({
      inputs: {
        beneficiaryPopulation: 20,
        respondentCount: 10,
        investmentItems: [
          { label: "Bibit Kopi", value: 40_000_000 },
          { label: "Pelatihan", value: 20_000_000 },
        ],
      },
    });
  });

  it("menolak responden > penerima manfaat dan komponen investasi rusak", () => {
    expect(parseAnalysisInputs(form({ beneficiaryPopulation: "10", respondentCount: "12" }))).toHaveProperty("error");
    expect(parseAnalysisInputs(form({ investmentItems: "{bukan json" }))).toHaveProperty("error");
    expect(parseAnalysisInputs(form({ investmentItems: JSON.stringify([{ label: "x", value: -5 }]) }))).toHaveProperty("error");
  });

  it("menolak nilai di luar rentang", () => {
    expect(parseAnalysisInputs(form({ deadweightPct: "150" }))).toEqual({ error: "Deadweight harus di antara 0–100%." });
    expect(parseAnalysisInputs(form({ beneficiaryPopulation: "2.5" }))).toHaveProperty("error");
    expect(parseAnalysisInputs(form({ displacementIdr: "-1" }))).toHaveProperty("error");
  });
});

describe("koreksi manual & drop-off di mesin hitung", () => {
  it("override menggantikan nilai AI; field kosong tetap memakai nilai AI", () => {
    const s = applyAnalysisInputs(spec(), { adjustmentOverrides: { deadweightRate: 0 } });
    expect(s.impact_adjustments[0].deadweight).toEqual({ rate: 0, rationale: "Ditetapkan manual oleh analis" });
    expect(s.impact_adjustments[0].attribution).toEqual({ other_rate: 0.1, rationale: "AI" });

    const r = executeFormulationDeterministic(s, [], { adjustmentOverrides: { deadweightRate: 0 } });
    expect(r.outcome_lines?.[0].deadweight_rate).toBe(0);
    expect(r.outcome_lines?.[0].net_outcome_idr).toBe(90_000_000); // 100 jt × (1−0) × (1−0,1)
  });

  it("membuat adjustment untuk stakeholder yang belum punya", () => {
    const s = applyAnalysisInputs(spec({ adj: false }), { adjustmentOverrides: { attributionRate: 0.5 } });
    expect(s.impact_adjustments).toHaveLength(1);
    expect(s.impact_adjustments[0].attribution.other_rate).toBe(0.5);
  });

  it("populasi form menjadi n_population bila hanya satu stakeholder", () => {
    const s = applyAnalysisInputs(spec(), { beneficiaryPopulation: 20 });
    expect(s.stakeholders[0].n_population).toBe(20);
  });

  it("total responden form menjadi respondent_count dan dipakai cakupan sampel", () => {
    const inputs = { beneficiaryPopulation: 20, respondentCount: 10 };
    const s = applyAnalysisInputs(spec({ consulted: 7 }), inputs);
    expect(s.program_meta.respondent_count).toBe(10);
    expect(s.stakeholders[0]).toMatchObject({ n_consulted: 10, n_population: 20 });
    expect(computeSampleCoverage(s, inputs)).toMatchObject({ respondents: 10, population: 20, percent: 50 });
  });

  it("komponen investasi dari form menjadi baris investasi terpisah", () => {
    const items = [
      { label: "Bibit Kopi", value: 40_000_000 },
      { label: "Pelatihan", value: 20_000_000 },
    ];
    const r = executeFormulationDeterministic(spec(), [], { totalInvestmentOverride: 60_000_000, investmentItems: items });
    expect(r.totals.investment_idr).toBe(60_000_000);
    expect(r.investment_lines?.map((l) => [l.description, l.amount_idr])).toEqual([
      ["Bibit Kopi", 40_000_000],
      ["Pelatihan", 20_000_000],
    ]);
  });

  it("drop-off 20%/tahun selama 3 tahun: PV = Σ net·0,8^i/(1+r)^t", () => {
    const s = spec();
    const net = 100_000_000 * 0.8 * 0.9;
    const r = executeFormulationDeterministic(s, [], {
      horizonYearsMax: 3,
      adjustmentOverrides: { dropOffRate: 0.2 },
    });
    const expected = [0, 1, 2].reduce((acc, i) => acc + (net * 0.8 ** i) / 1.055 ** (i + 1), 0);
    expect(r.outcome_lines?.[0].pv_idr).toBeCloseTo(expected, 0);
    expect(r.parameters.drop_off).toBe("20%/tahun");

    const noDrop = executeFormulationDeterministic(s, [], { horizonYearsMax: 3 });
    expect(noDrop.outcome_lines?.[0].pv_idr).toBeGreaterThan(r.outcome_lines?.[0].pv_idr ?? 0);
  });

  it("drop-off tidak berpengaruh pada horizon 1 tahun", () => {
    const s = spec();
    const a = executeFormulationDeterministic(s, [], { adjustmentOverrides: { dropOffRate: 0.5 } });
    const b = executeFormulationDeterministic(s, []);
    expect(a.totals.pv_benefit_idr).toBe(b.totals.pv_benefit_idr);
  });
});

describe("keterangan cakupan di laporan & ekspor", () => {
  function partialItem(): SavedAiAnalysis {
    const item = makeFullReportItem();
    item.analysis.analysisInputs = {
      beneficiaryPopulation: 40,
      adjustmentOverrides: { deadweightRate: 0 },
    };
    return item;
  }

  it("meta dan guardrail notes menyebut cakupan & parameter manual", () => {
    const item = partialItem();
    expect(reportMetaParts(item)).toContain("Responden: 6 dari 40 penerima manfaat (15%)");
    expect(guardrailNotes(item)[0]).toContain("[Parameter Manual] Deadweight 0% ditetapkan manual oleh analis");
  });

  it("ekspor .docx dan Google Docs memuat kotak cakupan sampel", async () => {
    const item = partialItem();
    const html = buildReportHtml(item);
    expect(html).toContain("Cakupan Sampel Survei");
    expect(html).toContain("<strong>6 dari 40 penerima manfaat (15%)</strong>");
    const xml = strFromU8(unzipSync(new Uint8Array(await buildReportDocxBuffer(item)))["word/document.xml"]);
    expect(xml).toContain("Cakupan Sampel Survei");
    expect(xml).toContain("6 dari 40 penerima manfaat (15%)");
  });

  it("Full Report 2.1 memakai populasi tingkat program dari form", () => {
    const doc = buildFullReportDoc(partialItem(), makeSavedFullReport());
    const survey = doc.chapters[1].sections[0].blocks.map((b) => ("text" in b ? b.text : "")).join(" ");
    expect(survey).toContain("hanya menggunakan data 6 responden yang masuk (sampel) dari total 40 penerima manfaat program");
  });
});
