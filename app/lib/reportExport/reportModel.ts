import type { SavedAiAnalysis } from "@/app/ai-analyzer/components/AiReportDocument";
import { formatDateTimeID, formatIDR, formatSroiRatio } from "@/lib/formatters";
import { sampleCoverage, sampleCoverageShort } from "./sampleCoverage";

/**
 * Model data laporan AI Analyzer SROI yang netral format.
 * Dipakai bersama oleh ekspor Google Docs (HTML) dan unduhan .docx agar tabel,
 * angka, dan catatan di kedua format selalu identik. Semua angka diambil dari
 * hasil mesin hitung deterministik (sroiResult).
 */

export interface ReportCell {
  text: string;
  bold?: boolean;
  /** Teks sekunder di bawah teks utama (abu-abu). */
  sub?: string;
}

export interface ReportTable {
  title?: string;
  headers: Array<{ label: string; numeric?: boolean }>;
  rows: ReportCell[][];
}

export function formatRatio(value: number): string {
  return `${value.toFixed(2).replace(".", ",")} : 1`;
}

export function formatPctFromRate(rate: number): string {
  return `${Number((rate * 100).toFixed(2)).toString().replace(".", ",")}%`;
}

export function reportMetaParts(item: SavedAiAnalysis): string[] {
  const { formulationSpec: spec, writerOutput: writer } = item.analysis;
  return [
    `${writer.report_meta.program} — ${spec.scope.evaluation_type.toUpperCase()}`,
    `Wilayah: ${spec.program_meta.region}`,
    `Responden: ${sampleCoverageShort(sampleCoverage(item))}`,
    `Tanggal: ${formatDateTimeID(item.createdAt)}`,
    `Dokumen: ${item.fileNames.join(", ")}`,
  ];
}

export function kpiTable(item: SavedAiAnalysis): ReportTable {
  const { sroiResult: sroi } = item.analysis;
  const t = sroi.totals;
  const rows: Array<[string, string]> = [
    ["Rasio SROI", formatSroiRatio(t.sroi_ratio, t.investment_idr)],
    ["Net SROI", formatRatio(t.net_sroi)],
    ["Nilai Sosial (PV)", formatIDR(t.pv_benefit_idr)],
    ["Total Investasi", formatIDR(t.investment_idr)],
    ["NPV", formatIDR(t.npv_idr)],
    ["Verdict", sroi.verdict.label],
    [
      "Tingkat Keyakinan Data",
      `${sroi.data_quality.confidence_level} (skor ${sroi.data_quality.confidence_score}/100)`,
    ],
  ];
  return {
    headers: [{ label: "Indikator" }, { label: "Nilai", numeric: true }],
    rows: rows.map(([label, value]) => [
      { text: label, bold: true },
      { text: value, bold: true },
    ]),
  };
}

export function stakeholderTable(item: SavedAiAnalysis): ReportTable {
  const { sroiResult: sroi } = item.analysis;
  const rows: ReportCell[][] = sroi.by_stakeholder.map((s) => [
    { text: s.name },
    { text: formatIDR(s.investment_idr) },
    { text: formatIDR(s.social_value_idr) },
    { text: formatSroiRatio(s.ratio, s.investment_idr) },
    { text: s.main_impact_description },
  ]);
  rows.push([
    { text: "TOTAL SROI", bold: true },
    { text: formatIDR(sroi.totals.investment_idr), bold: true },
    { text: formatIDR(sroi.totals.pv_benefit_idr), bold: true },
    { text: formatRatio(sroi.totals.sroi_ratio), bold: true },
    {
      text: `Net SROI: ${formatRatio(sroi.totals.net_sroi)} • NPV: ${formatIDR(sroi.totals.npv_idr)}`,
    },
  ]);
  return {
    headers: [
      { label: "Pemangku Kepentingan" },
      { label: "Investasi (IDR)", numeric: true },
      { label: "Nilai Sosial PV (IDR)", numeric: true },
      { label: "Rasio", numeric: true },
      { label: "Deskripsi Dampak Utama" },
    ],
    rows,
  };
}

export function outcomeLinesTable(item: SavedAiAnalysis): ReportTable | null {
  const { sroiResult: sroi } = item.analysis;
  const lines = sroi.outcome_lines ?? [];
  if (lines.length === 0) return null;
  const rows: ReportCell[][] = lines.map((line) => [
    { text: line.indicator, sub: line.stakeholder_name },
    { text: formatIDR(line.gross_outcome_idr) },
    { text: `${formatIDR(line.after_deadweight_idr)} (DW ${formatPctFromRate(line.deadweight_rate)})` },
    { text: `${formatIDR(line.net_outcome_idr)} (Atribusi ${formatPctFromRate(line.attribution_rate)})` },
    { text: formatIDR(line.pv_idr) },
  ]);
  rows.push([
    { text: "TOTAL", bold: true },
    { text: formatIDR(sroi.totals.gross_outcome_idr ?? 0), bold: true },
    { text: formatIDR(sroi.totals.after_deadweight_idr ?? 0), bold: true },
    { text: formatIDR(sroi.totals.net_outcome_idr ?? 0), bold: true },
    { text: formatIDR(sroi.totals.pv_benefit_idr), bold: true },
  ]);
  return {
    title: "Rincian Pemberian Nilai & Sumber Perhitungan (LP-TJSL-SROI-04)",
    headers: [
      { label: "Uraian Outcome" },
      { label: "Gross Outcome", numeric: true },
      { label: "Setelah Deadweight", numeric: true },
      { label: "Net Outcome", numeric: true },
      { label: `PV (r = ${formatPctFromRate(sroi.parameters.discount_rate)})`, numeric: true },
    ],
    rows,
  };
}

export function sensitivityTable(item: SavedAiAnalysis): ReportTable | null {
  const { sroiResult: sroi } = item.analysis;
  if (sroi.sensitivity.length === 0) return null;
  return {
    headers: [{ label: "Parameter" }, { label: "Skenario" }, { label: "Rasio SROI", numeric: true }],
    rows: sroi.sensitivity.map((sc) => [
      { text: sc.parameter },
      { text: sc.scenario },
      { text: formatSroiRatio(sc.sroi_ratio, 1) },
    ]),
  };
}

/** Tabel tambahan yang ditampilkan setelah narasi bagian tertentu (sama seperti laporan web). */
export function sectionTables(item: SavedAiAnalysis, sectionId: string): ReportTable[] {
  const tables: Array<ReportTable | null> =
    sectionId === "5"
      ? [stakeholderTable(item), outcomeLinesTable(item)]
      : sectionId === "8"
        ? [sensitivityTable(item)]
        : [];
  return tables.filter((t): t is ReportTable => t !== null);
}

export const GUARDRAIL_HEADING = "Catatan Guardrail & Kualitas Data";

/** Koreksi yang diisi manual oleh analis di form (bukan dari survei/AI). */
export function manualAdjustmentNotes(item: SavedAiAnalysis): string[] {
  const o = item.analysis.analysisInputs?.adjustmentOverrides;
  if (!o) return [];
  const parts = [
    o.deadweightRate !== undefined ? `Deadweight ${formatPctFromRate(o.deadweightRate)}` : null,
    o.attributionRate !== undefined ? `Attribution ${formatPctFromRate(o.attributionRate)}` : null,
    o.displacementIdr !== undefined ? `Displacement ${formatIDR(o.displacementIdr)}/tahun` : null,
    o.dropOffRate !== undefined ? `Drop-off ${formatPctFromRate(o.dropOffRate)}/tahun` : null,
  ].filter((x): x is string => x !== null);
  return parts.length
    ? [`[Parameter Manual] ${parts.join(", ")} ditetapkan manual oleh analis untuk semua pemangku kepentingan (menggantikan nilai dari survei/AI).`]
    : [];
}

export function guardrailNotes(item: SavedAiAnalysis): string[] {
  const { sroiResult: sroi, formulationSpec: spec, guardrails: guard } = item.analysis;
  return [
    ...manualAdjustmentNotes(item),
    guard.numberDiffCheck.passed
      ? `Cek angka (number-diff): lolos (${guard.numberDiffCheck.checkedCount} angka diperiksa).`
      : `Cek angka (number-diff): ${guard.numberDiffCheck.ungroundedCount} dari ${guard.numberDiffCheck.checkedCount} angka perlu dicek manual.`,
    ...sroi.data_quality.blocked_proxy_outcomes.map((b) => `[Gerbang Proxy] ${b}`),
    ...(spec.proposed_proxies ?? []).map(
      (pp) => `[Usulan Proxy — ${pp.status}] ${pp.name} (${formatIDR(pp.proposed_value_idr)}/${pp.unit})`
    ),
    ...(spec.data_gaps ?? []).map((g) => `[Celah Data] ${g}`),
    ...(spec.needs_human_review ?? []).map((n) => `[Perlu Tinjauan] ${n}`),
  ];
}

export function reportFooterText(item: SavedAiAnalysis): string {
  return `Disusun melalui Pipeline 2-Tahap (Prompt A Formulator → Mesin Deterministik → Prompt B Writer) • ${formatDateTimeID(item.createdAt)}`;
}

/** Nama dasar file ekspor: "SROI – <program> – <yyyy-mm-dd>". */
export function buildReportFileBaseName(item: SavedAiAnalysis): string {
  const date = new Date(item.createdAt);
  const day = Number.isNaN(date.getTime())
    ? new Date().toISOString().slice(0, 10)
    : date.toISOString().slice(0, 10);
  const program = item.analysis.writerOutput.report_meta.program?.trim() || "Laporan";
  return `SROI – ${program} – ${day}`;
}
