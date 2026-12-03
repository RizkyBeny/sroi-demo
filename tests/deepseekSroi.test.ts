import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { extractDocumentsText } from "../app/lib/aiDocExtractor";
import {
  FormulationSpecSchema,
  executeFormulationDeterministic,
  runNumberDiffCheck,
} from "../app/lib/aiSroiExecutor";
import { SROI_CORE_BLOCK } from "../app/prompts/sroiCoreBlock";
import { SROI_FORMULATOR_SYSTEM_PROMPT } from "../app/prompts/sroiFormulatorPrompt";
import { SROI_REPORT_WRITER_SYSTEM_PROMPT } from "../app/prompts/sroiReportWriterPrompt";

describe("2-Stage AI SROI Analyzer (Formulator -> Deterministic -> Writer)", () => {
  it("keeps Core Block, Prompt A, and Prompt B in dedicated app/prompts/ folder", () => {
    expect(SROI_CORE_BLOCK).toContain("Deadweight");
    expect(SROI_FORMULATOR_SYSTEM_PROMPT).toContain("PROMPT A");
    expect(SROI_REPORT_WRITER_SYSTEM_PROMPT).toContain("PROMPT B");
  });

  it("extracts text from uploaded .xlsx survey files", async () => {
    const ws = XLSX.utils.json_to_sheet([
      { Responden: "PTN-001", TambahanPendapatan: 6000000, Investasi: 3000000 },
      { Responden: "PTN-002", TambahanPendapatan: 4000000, Investasi: 2000000 },
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Petani");
    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

    const result = await extractDocumentsText([
      { name: "survei-petani.xlsx", buffer },
    ]);

    expect(result.fileSummaries[0]?.fileType).toBe("XLSX");
    expect(result.combinedText).toContain("RINGKASAN AGREGASI KOLOM OTOMATIS");
    expect(result.combinedText).toContain("SUM=10000000");
    expect(result.combinedText).toContain("PTN-001");
  });

  it("executes FormulationSpec deterministically, enforces Proxy Gate, and includes 3.5% sensitivity", () => {
    const spec = FormulationSpecSchema.parse({
      program_meta: { title: "Program Kopi", region: "Jawa Barat", respondent_count: 1 },
      stakeholders: [{ id: "PETANI", name: "Petani", included: true }],
      outcomes: [
        {
          id: "out-1",
          stakeholder_id: "PETANI",
          pillar: "ekonomi",
          indicator: "Tambahan pendapatan bersih",
          valuation: { type: "direct", annual_gross_idr: 7_000_000 },
          included_in_ratio: true,
          duration_years: 8,
        },
        {
          id: "out-unapproved-proxy",
          stakeholder_id: "PETANI",
          pillar: "sosial",
          indicator: "Nilai pelatihan unapproved",
          valuation: { type: "proxy", proxy_id: "UNAPPROVED_PROXY", quantity_annual: 1 },
          included_in_ratio: true,
          duration_years: 5,
        },
      ],
      impact_adjustments: [
        {
          stakeholder_id: "PETANI",
          deadweight: { rate: 0.2 },
          attribution: { other_rate: 0.1 },
          displacement: { annual_idr: 500_000 },
          drop_off: { policy: "cutoff", horizon_years: 8 },
        },
      ],
      investment: {
        components: [
          { id: "inv-1", stakeholder_id: "PETANI", description: "Bibit & Biaya", amount_idr: 4_000_000, timing_year: 0 },
        ],
      },
    });

    const out = executeFormulationDeterministic(spec, [], {
      horizonYearsMax: 8,
      discountRatePct: 10,
    });

    // Matches PRD worked example: 7M * 0.8 * 0.9 - 500k = 4.54M/yr over 8 yrs @ 10% = 24,220,564.94 -> 6.06 : 1
    expect(out.totals.investment_idr).toBe(4_000_000);
    expect(out.totals.pv_benefit_idr).toBeCloseTo(24_220_564.94, 0);
    expect(out.totals.sroi_ratio).toBeCloseTo(6.055, 2);
    expect(out.data_quality.blocked_proxy_outcomes.length).toBe(1);
    expect(out.sensitivity.some((s) => s.scenario.includes("3,5%"))).toBe(true);
  });

  it("flags ungrounded large numbers in runNumberDiffCheck", () => {
    const dummyResult = executeFormulationDeterministic(
      FormulationSpecSchema.parse({
        program_meta: { title: "Test", region: "ID", respondent_count: 1 },
        stakeholders: [{ id: "S1", name: "Petani", included: true }],
        investment: { components: [{ id: "i1", stakeholder_id: "S1", amount_idr: 1_000_000 }] },
      }),
      []
    );

    const check = runNumberDiffCheck(
      [
        {
          id: "1",
          title: "Ringkasan",
          markdown: "Investasi sebesar Rp 1.000.000 namun angka fiktif Rp 9.999.999 muncul.",
          figures_used: [{ ref: "totals.investment_idr", displayed: "1.000.000" }],
        },
      ],
      dummyResult
    );

    expect(check.passed).toBe(false);
    expect(check.ungroundedCount).toBe(1);
  });
});
