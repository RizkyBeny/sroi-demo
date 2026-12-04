import type { SavedAiAnalysis } from "@/app/ai-analyzer/components/AiReportDocument";
import { formatIDR, formatInteger } from "@/lib/formatters";
import { formatPctFromRate, formatRatio } from "@/app/lib/reportExport/reportModel";
import type { FullReportNarrative, SavedFullReport } from "./narrative";
import {
  buildPlaceholderMap,
  fillPlaceholders,
  mapStrings,
  reportYear,
} from "./placeholders";
import { formatRespondentShare, type SurveyInsightItem } from "./surveyInsights";
import { sampleCoverage } from "@/app/lib/reportExport/sampleCoverage";

/**
 * Model dokumen Full Report yang netral format (dirender ke web/print dan .docx).
 * Struktur bab mengikuti laporan SROI resmi (acuan: laporan.pdf):
 * Sampul → BAB I Pendahuluan → BAB II Metodologi → BAB III Penutup → Lampiran.
 *
 * Semua angka diambil dari hasil analisis (sroiResult/formulationSpec/surveyInsights)
 * secara deterministik. Narasi AI hanya mengisi kalimat kualitatif.
 * Teks inline boleh memuat **tebal**.
 */

/**
 * Posisi tepi kiri teks dalam inci dari margin kiri halaman (diukur dari laporan.pdf:
 * isi 0,4"; butir bernomor 0,8"; ● pada 2.4 1,3"; ● pada 2.5.1 1,4").
 * Penanda (●, 1., a., -) menggantung di kiri teks selebar markerWidth().
 */
export type Indent = number;

export const BODY_INDENT: Indent = 0.4;
/** Indent baris pertama paragraf (inci). */
export const FIRST_LINE_INDENT = 0.4;

/** Lebar penanda (inci) — teks dimulai tepat setelahnya. */
export function markerWidth(marker: string): number {
  if (marker === "•" || marker === "-") return 0.2;
  if (marker === "●") return 0.3;
  if (/^[a-z]\.$/.test(marker)) return 0.3;
  return 0.4; // "1." dst.
}

export type FullReportBlock =
  /** Paragraf rata kiri-kanan dengan indent baris pertama. */
  | { kind: "para"; text: string; indent: Indent; firstLineIndent?: boolean }
  /** Judul berpenanda (●, •, a., 1.) dicetak tebal dengan hanging indent. */
  | { kind: "label"; marker?: string; text: string; indent: Indent; bold?: boolean }
  /** Daftar butir dengan penanda yang sama untuk setiap butir. */
  | { kind: "list"; marker: "-" | "•" | "●"; items: string[]; indent: Indent }
  /** Baris perhitungan (tanpa indent baris pertama). */
  | { kind: "calc"; lines: string[]; indent: Indent }
  | { kind: "lpTable"; table: LpTable }
  | { kind: "spacer" };

export interface FullReportSection {
  number?: string;
  title?: string;
  blocks: FullReportBlock[];
}

export interface FullReportChapter {
  label: string;
  title: string;
  sections: FullReportSection[];
}

export interface FullReportDoc {
  cover: { heading: string; titleLines: string[]; year: string; logoSrc: string };
  chapters: FullReportChapter[];
  warnings: string[];
}

export interface LpTableRow {
  no?: string;
  label: string;
  /** Baris judul kelompok (tebal, tanpa angka). */
  group?: boolean;
  total?: boolean;
  gross?: string;
  afterDeadweight?: string;
  net?: string;
}

export interface LpTable {
  code: string;
  program: string;
  subtitle: string;
  headers: { gross: string; afterDeadweight: string; net: string };
  rows: LpTableRow[];
  summary: Array<{ label: string; value: string }>;
}

export const FULL_REPORT_LOGO_SRC = "/brand/surveyor-indonesia.png";

const num = (v: number) => formatInteger(v);

function distinctRates(rates: number[]): number[] {
  return [...new Set(rates.map((r) => Math.round(r * 10000) / 10000))];
}

/** "10%" bila seragam, atau "10% (Petani), 0% (Pedagang)" bila berbeda per stakeholder. */
function describeRate(
  item: SavedAiAnalysis,
  pick: (a: SavedAiAnalysis["analysis"]["formulationSpec"]["impact_adjustments"][number]) => number
): { uniform: boolean; text: string } {
  const { formulationSpec: spec } = item.analysis;
  const adjs = spec.impact_adjustments;
  if (adjs.length === 0) return { uniform: true, text: "0%" };
  const rates = distinctRates(adjs.map(pick));
  if (rates.length === 1) return { uniform: true, text: formatPctFromRate(rates[0]) };
  const nameOf = (id: string) => spec.stakeholders.find((s) => s.id === id)?.name ?? id;
  return {
    uniform: false,
    text: adjs.map((a) => `${formatPctFromRate(pick(a))} (${nameOf(a.stakeholder_id)})`).join(", "),
  };
}

function firstRationale(
  item: SavedAiAnalysis,
  pick: (a: SavedAiAnalysis["analysis"]["formulationSpec"]["impact_adjustments"][number]) => string
): string {
  return item.analysis.formulationSpec.impact_adjustments.map(pick).find((r) => r.trim()) ?? "";
}

const letter = (i: number) => String.fromCharCode(97 + i);

function insightText(ins: SurveyInsightItem, paragraph: string | undefined): string {
  if (paragraph?.trim()) return paragraph;
  const share =
    ins.count !== null && ins.total !== null
      ? `Berdasarkan hasil wawancara, sebanyak ${formatRespondentShare(ins.count, ins.total)} menyatakan kondisi ini. `
      : "";
  return `${share}${ins.detail}`.trim();
}

// ---------------------------------------------------------------------------
// BAB I
// ---------------------------------------------------------------------------

function chapterOne(n: FullReportNarrative): FullReportChapter {
  const numberedItems = (items: Array<{ title: string; paragraph: string }>): FullReportBlock[] =>
    items.flatMap((it, i) => [
      { kind: "label", marker: `${i + 1}.`, text: it.title, indent: 0.8, bold: true },
      { kind: "para", text: it.paragraph, indent: 0.8, firstLineIndent: true },
    ]);

  return {
    label: "BAB I",
    title: "Pendahuluan",
    sections: [
      {
        number: "1.1.",
        title: "Latar Belakang",
        blocks: n.chapter1.latar_belakang.map((p) => ({ kind: "para", text: p, indent: 0.4, firstLineIndent: true })),
      },
      {
        number: "1.2.",
        title: "Tujuan",
        blocks: [
          {
            kind: "para",
            text: "Penyusunan Social Return on Investment (SROI) pada program ini bertujuan untuk:",
            indent: 0.4,
            firstLineIndent: true,
          },
          ...numberedItems(n.chapter1.tujuan),
        ],
      },
      { number: "1.3.", title: "Manfaat", blocks: numberedItems(n.chapter1.manfaat) },
    ],
  };
}

// ---------------------------------------------------------------------------
// BAB II
// ---------------------------------------------------------------------------

function sampleSentences(item: SavedAiAnalysis): string[] {
  const { formulationSpec: spec } = item.analysis;
  const coverage = sampleCoverage(item);
  const included = spec.stakeholders.filter((s) => s.included && s.n_consulted > 0);

  const sentences: string[] = [];
  if (included.length === 0) {
    if (coverage.respondents > 0) {
      sentences.push(
        `Pengumpulan data dilakukan melalui survei terhadap ${num(coverage.respondents)} responden penerima manfaat program.`
      );
    }
  } else {
    const parts = included.map((s) =>
      s.n_population > s.n_consulted
        ? `${num(s.n_consulted)} ${s.name} sebagai sampel dari total ${num(s.n_population)} penerima manfaat`
        : `${num(s.n_consulted)} ${s.name}`
    );
    const joined =
      parts.length > 1 ? `${parts.slice(0, -1).join(", ")}, serta ${parts[parts.length - 1]}` : parts[0];
    sentences.push(`Dalam proses pengumpulan data, survei dan wawancara dilakukan terhadap ${joined}.`);
  }

  const sampled = included.some((s) => s.n_population > s.n_consulted);
  if (coverage.partial || sampled) {
    const ofTotal =
      coverage.population !== null && coverage.population > coverage.respondents
        ? ` dari total ${num(coverage.population)} penerima manfaat program`
        : "";
    sentences.push(
      `Tidak semua penerima manfaat disurvei: perhitungan nilai manfaat pada laporan ini hanya menggunakan data ${num(coverage.respondents)} responden yang masuk (sampel)${ofTotal} dan tidak diekstrapolasi ke seluruh penerima manfaat, sehingga nilai SROI yang dihasilkan merupakan estimasi berbasis sampel dari data yang tersedia.`
    );
  } else if (coverage.population === null && coverage.respondents > 0) {
    sentences.push(
      "Jumlah total penerima manfaat program tidak tercatat, sehingga nilai SROI pada laporan ini hanya mencerminkan responden yang datanya masuk."
    );
  }
  return sentences;
}

function lpTable(item: SavedAiAnalysis): LpTable {
  const { formulationSpec: spec, sroiResult: sroi, writerOutput } = item.analysis;
  const dw = describeRate(item, (a) => a.deadweight.rate);
  const attr = describeRate(item, (a) => a.attribution.other_rate);
  const rows: LpTableRow[] = [{ no: "1", label: "Input", group: true }];

  const investLines = sroi.investment_lines ?? [];
  if (investLines.length > 0) {
    for (const inv of investLines) rows.push({ label: inv.description, gross: num(inv.amount_idr) });
  } else {
    rows.push({ label: spec.program_meta.title, gross: num(sroi.totals.investment_idr) });
  }

  rows.push({ no: "2", label: "Outcome", group: true });
  const lines = sroi.outcome_lines ?? [];
  spec.stakeholders
    .filter((s) => s.included)
    .forEach((s, i) => {
      rows.push({ label: `2.${i + 1} ${s.name}`, group: true });
      for (const line of lines.filter((l) => l.stakeholder_id === s.id)) {
        rows.push({
          label: `- ${line.indicator}`,
          gross: num(line.gross_outcome_idr),
          afterDeadweight: num(line.after_deadweight_idr),
          net: num(line.net_outcome_idr),
        });
      }
    });
  rows.push({
    label: "Total Outcome",
    total: true,
    gross: num(sroi.totals.gross_outcome_idr ?? 0),
    afterDeadweight: num(sroi.totals.after_deadweight_idr ?? 0),
    net: num(sroi.totals.net_outcome_idr ?? 0),
  });

  return {
    code: "LP-TJSL-SROI-04-Pemberian Nilai",
    program: writerOutput.report_meta.program || spec.program_meta.title,
    subtitle: "Pemberian Nilai",
    headers: {
      gross: "Gross Outcome (Rp)",
      afterDeadweight: dw.uniform ? `Setelah Deadweight (${dw.text})` : "Setelah Deadweight (per stakeholder)",
      net: attr.uniform
        ? `Net Outcome (Setelah Attribution ${attr.text})`
        : "Net Outcome (Setelah Attribution per stakeholder)",
    },
    rows,
    summary: [
      { label: "PV", value: num(sroi.totals.pv_benefit_idr) },
      { label: "SROI", value: sroi.totals.sroi_ratio.toFixed(2).replace(".", ",") },
    ],
  };
}

function chapterTwo(item: SavedAiAnalysis, n: FullReportNarrative): FullReportChapter {
  const { formulationSpec: spec, sroiResult: sroi, surveyInsights } = item.analysis;
  const c2 = n.chapter2;
  const c3 = n.chapter3;
  const stakeholders = spec.stakeholders.filter((s) => s.included);
  const paras = (texts: string[], indent = BODY_INDENT): FullReportBlock[] =>
    texts.filter((t) => t.trim()).map((t) => ({ kind: "para", text: t, indent, firstLineIndent: true }));

  // 2.1 Survey Lapangan: paragraf AI + kalimat sampel deterministik setelah paragraf pertama.
  const surveyParas = c2.survey_lapangan.length > 0 ? c2.survey_lapangan : [
    "Survei lapangan dilakukan untuk memperoleh informasi mengenai kondisi penerima manfaat sebelum dan sesudah pelaksanaan program sebagai dasar dalam analisis Social Return on Investment (SROI).",
  ];
  const surveyBlocks: FullReportBlock[] = [
    ...paras(surveyParas.slice(0, 1)),
    ...paras([sampleSentences(item).join(" ")]),
    ...paras(surveyParas.slice(1)),
  ];

  // 2.4 Sebelum & Sesudah
  const paragraphFor = new Map(c2.insight_paragraphs.map((p) => [p.insight_id, p.paragraph]));
  const insightBlocks = (items: SurveyInsightItem[]): FullReportBlock[] =>
    items.length === 0
      ? [{ kind: "para", text: "Data temuan survei terstruktur tidak tersedia untuk analisis ini.", indent: 1.3, firstLineIndent: true }]
      : items.flatMap((ins): FullReportBlock[] => [
          { kind: "label", marker: "●", text: ins.title, indent: 1.3, bold: true },
          { kind: "para", text: insightText(ins, paragraphFor.get(ins.id)), indent: 1.3, firstLineIndent: true },
          ...(ins.sub_items.length > 0 ? [{ kind: "list", marker: "-", items: ins.sub_items, indent: 1.5 } as FullReportBlock] : []),
        ]);

  // 2.5.1 Identifikasi Stakeholders
  const roleFor = new Map((surveyInsights?.stakeholder_roles ?? []).map((r) => [r.stakeholder_id, r]));
  const shNarr = new Map(c2.stakeholders.map((s) => [s.stakeholder_id, s]));
  const identifyBlocks = stakeholders.flatMap((s, i): FullReportBlock[] => {
    const nar = shNarr.get(s.id);
    const role = roleFor.get(s.id);
    const items = nar?.dampak_items.length ? nar.dampak_items : role?.impacts ?? [];
    return [
      { kind: "label", marker: `${letter(i)}.`, text: s.name, indent: 1.1, bold: true },
      { kind: "label", marker: "●", text: `Peran ${s.name} dalam Program`, indent: 1.4, bold: true },
      ...paras([nar?.peran || role?.role || s.rationale], 1.4),
      { kind: "label", marker: "●", text: "Dampak yang Ditimbulkan", indent: 1.4, bold: true },
      ...paras([nar?.dampak_intro ?? ""], 1.4),
      ...(items.length > 0 ? [{ kind: "list", marker: "-", items: items.map((t, k) => `${t}${k < items.length - 1 ? ";" : "."}`), indent: 1.6 } as FullReportBlock] : []),
      ...paras([nar?.dampak_penutup ?? ""], 1.4),
    ];
  });

  // 2.5.2 Pendekatan Perhitungan Dampak
  const approachFor = new Map(c2.pendekatan.map((p) => [p.stakeholder_id, p]));
  const approachBlocks = stakeholders.flatMap((s, i): FullReportBlock[] => {
    const ap = approachFor.get(s.id);
    if (!ap) return [{ kind: "label", marker: `${letter(i)}.`, text: s.name, indent: 1.1, bold: true }];
    const group = (title: string, items: string[]): FullReportBlock[] =>
      items.length ? [{ kind: "label", text: `${title}:`, indent: 1.1, bold: false }, { kind: "list", marker: "-", items, indent: 1.3 }] : [];
    return [
      { kind: "label", marker: `${letter(i)}.`, text: s.name, indent: 1.1, bold: true },
      ...group("Dampak", ap.dampak),
      ...group("Pendekatan", ap.pendekatan),
      ...group("Monetisasi", ap.monetisasi),
      ...(ap.sumber_informasi ? [{ kind: "label", text: "Sumber Informasi:", indent: 1.1, bold: false } as FullReportBlock, ...paras([ap.sumber_informasi], 1.1)] : []),
    ];
  });

  // 2.5.3 Menghitung Dampak
  const outcomeNarr = new Map(c3.outcomes.map((o) => [o.outcome_id, o]));
  const fallbackNarr = new Map((surveyInsights?.outcome_narratives ?? []).map((o) => [o.outcome_id, o]));
  const lines = sroi.outcome_lines ?? [];
  const calcBlocks = stakeholders.flatMap((s, i): FullReportBlock[] => {
    const shOutcomes = spec.outcomes.filter((o) => o.stakeholder_id === s.id);
    const blocks: FullReportBlock[] = [{ kind: "label", marker: `${letter(i)}.`, text: s.name, indent: 1.1, bold: true }];
    if (shOutcomes.length === 0) {
      blocks.push(...paras(["Tidak terdapat outcome yang diukur untuk pemangku kepentingan ini."], 1.4));
    }
    for (const o of shOutcomes) {
      const nar = outcomeNarr.get(o.id);
      const fb = fallbackNarr.get(o.id);
      const line = lines.find((l) => l.id === o.id);
      blocks.push({ kind: "label", marker: "•", text: nar?.peran_judul || o.indicator, indent: 1.4, bold: true });
      const before = nar?.sebelum.length ? nar.sebelum : fb?.before ?? [];
      const after = nar?.sesudah.length ? nar.sesudah : fb?.after ?? [];
      if (before.length) {
        blocks.push({ kind: "label", text: "Sebelum Adanya Bantuan", indent: 1.4, bold: true });
        blocks.push({ kind: "list", marker: "-", items: before, indent: 1.6 });
      }
      if (after.length) {
        blocks.push({ kind: "label", text: "Setelah Adanya Bantuan", indent: 1.4, bold: true });
        blocks.push({ kind: "list", marker: "-", items: after, indent: 1.6 });
      }
      if (line) {
        blocks.push({ kind: "label", text: "Nilai Manfaat", indent: 1.4, bold: true });
        blocks.push({
          kind: "calc",
          indent: 1.4,
          lines: [
            `Dasar perhitungan: ${line.valuation_source}${line.source_note ? ` — ${line.source_note}` : ""}`,
            `**Gross Outcome = ${formatIDR(line.gross_outcome_idr)}/tahun**`,
            `Setelah Deadweight ${formatPctFromRate(line.deadweight_rate)} = ${formatIDR(line.after_deadweight_idr)}`,
            `Net Outcome (Setelah Attribution ${formatPctFromRate(line.attribution_rate)}) = ${formatIDR(line.net_outcome_idr)}`,
            ...(line.displacement_idr > 0 ? [`Displacement = ${formatIDR(line.displacement_idr)}/tahun`] : []),
            `**Present Value (PV) = ${formatIDR(line.pv_idr)}**`,
          ],
        });
        if (nar?.makna_nilai) blocks.push(...paras([nar.makna_nilai], 1.4));
      } else {
        blocks.push(
          ...paras(
            [
              o.valuation.type === "non_monetary"
                ? "Dampak ini bersifat non-finansial (intangible) sehingga tidak dimonetisasi dalam perhitungan SROI."
                : "Dampak ini belum dapat dimonetisasi karena nilai proxy belum tersedia, sehingga tidak dimasukkan dalam perhitungan rasio SROI.",
            ],
            1.4
          )
        );
      }
    }
    return blocks;
  });

  // 2.5.4 Penilaian SROI
  const dw = describeRate(item, (a) => a.deadweight.rate);
  const attr = describeRate(item, (a) => a.attribution.other_rate);
  const totalDisp = spec.impact_adjustments.reduce((acc, a) => acc + a.displacement.annual_idr, 0);
  const dwWhy = firstRationale(item, (a) => a.deadweight.rationale);
  const attrWhy = firstRationale(item, (a) => a.attribution.rationale);
  const dispWhy = firstRationale(item, (a) => a.displacement.rationale);
  const r = formatPctFromRate(sroi.parameters.discount_rate);
  const horizon = sroi.parameters.horizon_years;
  const t = sroi.totals;

  const assessmentBlocks: FullReportBlock[] = [
    { kind: "lpTable", table: lpTable(item) },
    {
      kind: "para",
      text: `Pada perhitungan ini, tingkat diskonto (discount rate) ditetapkan sebesar ${r} sesuai standar LP-TJSL-SROI-04, dengan horizon manfaat ${horizon} tahun.`,
      indent: 0.8,
      firstLineIndent: true,
    },
    {
      kind: "list",
      marker: "●",
      indent: 1.1,
      items: [
        `Deadweight = ${dw.text}${dwWhy ? ` (${dwWhy})` : ""}`,
        `Attribution = ${attr.text}${attrWhy ? ` (${attrWhy})` : ""}`,
        `Displacement = ${totalDisp > 0 ? `${formatIDR(totalDisp)}/tahun` : "0"}${dispWhy ? ` (${dispWhy})` : totalDisp > 0 ? "" : " (Dampak tidak menggantikan dampak lain)"}`,
        `Drop-off = ${sroi.parameters.drop_off === "cutoff" || horizon <= 1 ? `0 (Dampak dihitung untuk horizon ${horizon} tahun)` : sroi.parameters.drop_off}`,
      ],
    },
    {
      kind: "calc",
      indent: 0.8,
      lines: [
        "Perhitungan SROI adalah:",
        horizon <= 1
          ? `PV = ${formatIDR(t.net_outcome_idr ?? 0)} / (1 + ${r}) = ${formatIDR(t.pv_benefit_idr)}`
          : `PV = Σ Net Outcome / (1 + ${r})^t selama ${horizon} tahun = ${formatIDR(t.pv_benefit_idr)}`,
        `**SROI = ${formatIDR(t.pv_benefit_idr)} / ${formatIDR(t.investment_idr)} => ${t.sroi_ratio.toFixed(2).replace(".", ",")}**`,
      ],
    },
  ];

  const sumber = c2.sumber_data;
  return {
    label: "BAB II",
    title: "METODOLOGI",
    sections: [
      { number: "2.1.", title: "Survey Lapangan", blocks: surveyBlocks },
      {
        number: "2.2.",
        title: "Wawancara",
        blocks: paras(c2.wawancara.length ? c2.wawancara : ["Wawancara dilakukan secara terstruktur dengan menggali informasi mengenai kondisi sebelum dan sesudah program, manfaat yang diperoleh, serta persepsi responden terhadap dampak ekonomi, sosial, dan lingkungan yang dihasilkan dari program."]),
      },
      {
        number: "2.3.",
        title: "Sumber Informasi Data",
        blocks: [
          ...paras([sumber.intro || "Data yang digunakan dalam penyusunan analisis Social Return on Investment (SROI) berasal dari data primer dan data sekunder."]),
          {
            kind: "list",
            marker: "•",
            indent: 0.6,
            items: [
              `**Data primer** ${sumber.primer || "diperoleh melalui survei lapangan, wawancara dengan penerima manfaat, observasi, serta dokumentasi kegiatan program."}`,
              `**Data sekunder** ${sumber.sekunder || "diperoleh dari dokumen pelaksanaan program, data penerima manfaat, laporan program TJSL, serta referensi penentuan nilai monetisasi manfaat (financial proxy)."}`,
            ],
          },
        ],
      },
      { number: "2.4.", title: "Sebelum & Sesudah Pemberian Bantuan", blocks: [] },
      { number: "2.4.1.", title: "Sebelum Pemberian Bantuan", blocks: insightBlocks(surveyInsights?.before ?? []) },
      { number: "2.4.2.", title: "Sesudah Pemberian Bantuan", blocks: insightBlocks(surveyInsights?.after ?? []) },
      { number: "2.5.", title: "Hasil Penilaian SROI", blocks: [] },
      { number: "2.5.1.", title: "Identifikasi Stakeholders", blocks: identifyBlocks },
      { number: "2.5.2.", title: "Pendekatan Perhitungan Dampak", blocks: approachBlocks },
      { number: "2.5.3.", title: "Menghitung Dampak", blocks: calcBlocks },
      { number: "2.5.4.", title: "Penilaian SROI", blocks: assessmentBlocks },
    ],
  };
}

// ---------------------------------------------------------------------------
// BAB III & Lampiran
// ---------------------------------------------------------------------------

function chapterThree(item: SavedAiAnalysis, n: FullReportNarrative): FullReportChapter {
  const { sroiResult: sroi } = item.analysis;
  const t = sroi.totals;
  const c3 = n.chapter3;
  const dw = describeRate(item, (a) => a.deadweight.rate);
  const attr = describeRate(item, (a) => a.attribution.other_rate);
  const factor = (name: string, d: { uniform: boolean; text: string }) =>
    d.uniform ? `${name} sebesar ${d.text}` : `${name} sesuai masing-masing pemangku kepentingan`;

  const totalDisp = item.analysis.formulationSpec.impact_adjustments.reduce((acc, a) => acc + a.displacement.annual_idr, 0);
  const factors =
    totalDisp > 0
      ? `${factor("Deadweight", dw)}, ${factor("Attribution", attr)}, serta Displacement sebesar ${formatIDR(totalDisp)}/tahun`
      : `${factor("Deadweight", dw)} dan ${factor("Attribution", attr)}`;
  const numbersParagraph = `Berdasarkan hasil monetisasi manfaat yang diperoleh, program menghasilkan Total Outcome sebesar ${formatIDR(t.gross_outcome_idr ?? 0)}. Setelah dilakukan penyesuaian menggunakan faktor ${factors}, diperoleh Present Value (PV) sebesar ${formatIDR(t.pv_benefit_idr)}. Dengan nilai investasi program sebesar ${formatIDR(t.investment_idr)}, diperoleh rasio Social Return on Investment (SROI) sebesar ${formatRatio(t.sroi_ratio)}.`;

  const aspect = (no: number, title: string, items: string[]): FullReportBlock[] =>
    items.length
      ? [
          { kind: "label", marker: `${no}.`, text: title, indent: 0.8, bold: true },
          { kind: "list", marker: "•", items, indent: 1.0 },
        ]
      : [];

  return {
    label: "BAB III",
    title: "Penutup",
    sections: [
      {
        blocks: [
          ...(c3.penutup_pembuka ? [{ kind: "para", text: c3.penutup_pembuka, indent: 0.4, firstLineIndent: true } as FullReportBlock] : []),
          { kind: "para", text: numbersParagraph, indent: 0.4, firstLineIndent: true },
          ...(c3.penutup_penegasan ? [{ kind: "para", text: c3.penutup_penegasan, indent: 0.4, firstLineIndent: true } as FullReportBlock] : []),
          { kind: "para", text: "Secara keseluruhan, manfaat program yang diperoleh meliputi:", indent: 0.4, firstLineIndent: false },
          ...aspect(1, "Aspek Sosial", c3.aspek_sosial),
          ...aspect(2, "Aspek Ekonomi", c3.aspek_ekonomi),
          ...aspect(3, "Aspek Lingkungan", c3.aspek_lingkungan),
        ],
      },
    ],
  };
}

function appendix(): FullReportChapter {
  return {
    label: "LAMPIRAN DOKUMENTASI KEGIATAN",
    title: "",
    sections: [
      {
        blocks: [
          {
            kind: "para",
            text: "Dokumentasi kegiatan program dilampirkan secara terpisah.",
            indent: 0.4,
            firstLineIndent: false,
          },
        ],
      },
    ],
  };
}

/**
 * Menyusun Full Report dari hasil analisis + narasi AI tersimpan.
 * Placeholder angka pada narasi diisi di sini dari hasil analisis yang sama.
 */
export function buildFullReportDoc(item: SavedAiAnalysis, saved: SavedFullReport): FullReportDoc {
  const map = buildPlaceholderMap(item);
  const narrative = mapStrings(saved.narrative, (s) => fillPlaceholders(s, map).text);
  const { formulationSpec: spec, writerOutput } = item.analysis;
  const program = (writerOutput.report_meta.program || spec.program_meta.title).toUpperCase();

  return {
    cover: {
      heading: "LAPORAN",
      titleLines: [`PERHITUNGAN SROI TERHADAP PROGRAM ${program}`],
      year: `TAHUN ${reportYear(item)}`,
      logoSrc: FULL_REPORT_LOGO_SRC,
    },
    chapters: [
      chapterOne(narrative),
      chapterTwo(item, narrative),
      chapterThree(item, narrative),
      appendix(),
    ],
    warnings: saved.warnings,
  };
}

/** Nama file Full Report .docx. */
export function buildFullReportFileName(item: SavedAiAnalysis): string {
  const program = item.analysis.writerOutput.report_meta.program?.trim() || "Laporan";
  const d = new Date(item.createdAt);
  const day = Number.isNaN(d.getTime()) ? "" : ` – ${d.toISOString().slice(0, 10)}`;
  return `Full Report SROI – ${program}${day}.docx`.replace(/[\\/:*?"<>|]/g, "-");
}
