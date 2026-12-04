import type { SavedAiAnalysis } from "@/app/ai-analyzer/components/AiReportDocument";
import { formatIDR, formatInteger } from "@/lib/formatters";
import { formatPctFromRate, formatRatio } from "@/app/lib/reportExport/reportModel";
import { formatRespondentShare } from "./surveyInsights";
import { sampleCoverage } from "@/app/lib/reportExport/sampleCoverage";

/**
 * Placeholder angka untuk narasi Full Report.
 * AI (Prompt C) hanya boleh menulis angka lewat token {{kunci}}; nilainya diisi di sini
 * secara deterministik dari hasil analisis yang tersimpan. Dengan begitu narasi selalu
 * konsisten dengan mesin hitung, termasuk bila narasi dirender ulang.
 */

export interface PlaceholderEntry {
  value: string;
  description: string;
}

export type PlaceholderMap = Record<string, PlaceholderEntry>;

const PLACEHOLDER_RE = /\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g;

function safeKey(id: string): string {
  return id.replace(/[^A-Za-z0-9_-]/g, "_");
}

export function reportYear(item: SavedAiAnalysis): string {
  const d = new Date(item.createdAt);
  return String(Number.isNaN(d.getTime()) ? new Date().getFullYear() : d.getFullYear());
}

export function buildPlaceholderMap(item: SavedAiAnalysis): PlaceholderMap {
  const { formulationSpec: spec, sroiResult: sroi, surveyInsights } = item.analysis;
  const t = sroi.totals;
  const coverage = sampleCoverage(item);
  const map: PlaceholderMap = {
    "program.title": { value: spec.program_meta.title, description: "Nama program" },
    "program.region": { value: spec.program_meta.region, description: "Wilayah program" },
    "program.year": { value: reportYear(item), description: "Tahun laporan" },
    "program.respondents": {
      value: formatInteger(coverage.respondents),
      description: "Jumlah total responden survei yang datanya masuk",
    },
    ...(coverage.population !== null
      ? {
          "program.population": {
            value: formatInteger(coverage.population),
            description: "Total penerima manfaat program (populasi; hanya konteks — tidak dipakai menghitung)",
          },
        }
      : {}),
    "totals.investment": { value: formatIDR(t.investment_idr), description: "Total investasi (input)" },
    "totals.gross": { value: formatIDR(t.gross_outcome_idr ?? 0), description: "Total Outcome (gross)" },
    "totals.after_deadweight": {
      value: formatIDR(t.after_deadweight_idr ?? 0),
      description: "Total setelah deadweight",
    },
    "totals.net": { value: formatIDR(t.net_outcome_idr ?? 0), description: "Total Net Outcome (setelah atribusi)" },
    "totals.pv": { value: formatIDR(t.pv_benefit_idr), description: "Present Value (PV) manfaat" },
    "totals.npv": { value: formatIDR(t.npv_idr), description: "Net Present Value" },
    "totals.ratio": { value: formatRatio(t.sroi_ratio), description: "Rasio SROI, mis. '2,03 : 1'" },
    "totals.ratio_value": {
      value: t.sroi_ratio.toFixed(2).replace(".", ","),
      description: "Nilai rasio tanpa ': 1' untuk kalimat 'setiap Rp 1,00 menghasilkan Rp X'",
    },
    "totals.net_sroi": { value: formatRatio(t.net_sroi), description: "Net SROI" },
    "params.discount_rate": {
      value: formatPctFromRate(sroi.parameters.discount_rate),
      description: "Discount rate",
    },
    "params.horizon_years": {
      value: String(sroi.parameters.horizon_years),
      description: "Horizon manfaat (tahun)",
    },
    "verdict.label": { value: sroi.verdict.label, description: "Verdict kelayakan" },
    "quality.confidence": {
      value: sroi.data_quality.confidence_level,
      description: "Tingkat keyakinan data",
    },
  };

  for (const s of spec.stakeholders) {
    const k = `sh.${safeKey(s.id)}`;
    const bs = sroi.by_stakeholder.find((b) => b.id === s.id);
    map[`${k}.name`] = { value: s.name, description: `Nama stakeholder ${s.name}` };
    map[`${k}.n_consulted`] = {
      value: formatInteger(s.n_consulted),
      description: `Jumlah responden ${s.name} yang disurvei (sampel)`,
    };
    if (s.n_population > 0) {
      map[`${k}.n_population`] = {
        value: formatInteger(s.n_population),
        description: `Total penerima manfaat ${s.name} (populasi, hanya konteks — tidak dipakai menghitung)`,
      };
    }
    if (bs) {
      map[`${k}.social_value`] = {
        value: formatIDR(bs.social_value_idr),
        description: `Nilai sosial (PV) ${s.name}`,
      };
    }
  }

  for (const line of sroi.outcome_lines ?? []) {
    const k = `outcome.${safeKey(line.id)}`;
    map[`${k}.gross`] = { value: formatIDR(line.gross_outcome_idr), description: `Gross outcome: ${line.indicator}` };
    map[`${k}.net`] = { value: formatIDR(line.net_outcome_idr), description: `Net outcome: ${line.indicator}` };
    map[`${k}.pv`] = { value: formatIDR(line.pv_idr), description: `PV: ${line.indicator}` };
  }

  for (const ins of [...(surveyInsights?.before ?? []), ...(surveyInsights?.after ?? [])]) {
    if (ins.count === null || ins.total === null) continue;
    const k = `insight.${safeKey(ins.id)}`;
    map[`${k}.share`] = {
      value: formatRespondentShare(ins.count, ins.total),
      description: `"X dari Y responden (Z%)" untuk temuan: ${ins.title}`,
    };
  }

  return map;
}

/** Daftar placeholder untuk prompt (kunci + makna, TANPA nilai agar AI tidak menyalin angka). */
export function describePlaceholders(map: PlaceholderMap): string {
  return Object.entries(map)
    .map(([key, entry]) => `{{${key}}} — ${entry.description}`)
    .join("\n");
}

export interface FillResult {
  text: string;
  unknownKeys: string[];
}

export function fillPlaceholders(text: string, map: PlaceholderMap): FillResult {
  const unknownKeys: string[] = [];
  const filled = text.replace(PLACEHOLDER_RE, (_, key: string) => {
    const entry = map[key];
    if (!entry) {
      unknownKeys.push(key);
      return "[data tidak tersedia]";
    }
    return entry.value;
  });
  return { text: filled, unknownKeys };
}

/**
 * Angka yang ditulis AI sendiri (di luar placeholder): Rupiah, persen, desimal/ribuan
 * (mis. "2,03", "1.000"), atau bilangan >= 10.
 * Tahun (1900–2099) dan bilangan satu digit diperbolehkan (mis. "tujuh prinsip", "SDG 8").
 */
const UNGROUNDED_RE = /Rp\.?\s?\d[\d.,]*|\d[\d.,]*\s?%|\b\d+(?:[.,]\d+)+\b|\b\d{2,}\b/g;
const YEAR_RE = /^(19|20)\d{2}$/;
/** Frasa baku laporan: "setiap investasi sebesar Rp 1,00 ..." (bukan angka hasil hitung). */
const UNIT_RUPIAH_RE = /^Rp\.?\s?1(?:,0{1,2})?$/;

const isAllowedNumber = (m: string) => YEAR_RE.test(m.trim()) || UNIT_RUPIAH_RE.test(m.trim());

export function findUngroundedNumbers(text: string): string[] {
  const withoutPlaceholders = text.replace(PLACEHOLDER_RE, "");
  return (withoutPlaceholders.match(UNGROUNDED_RE) ?? []).filter((m) => !isAllowedNumber(m));
}

export function stripUngroundedNumbers(text: string): string {
  // Lindungi placeholder agar tidak ikut terhapus.
  const tokens: string[] = [];
  const masked = text.replace(PLACEHOLDER_RE, (m) => {
    tokens.push(m);
    return `\u0000${tokens.length - 1}\u0000`;
  });
  const cleaned = masked.replace(UNGROUNDED_RE, (m) =>
    isAllowedNumber(m) ? m : "[angka dihapus]"
  );
  return cleaned.replace(/\u0000(\d+)\u0000/g, (_, i: string) => tokens[Number(i)]);
}

/** Field identitas (mis. outcome_id) bukan teks narasi: tidak dicek/diubah. */
const isIdKey = (key: string) => key === "id" || key.endsWith("_id");

/** Semua string narasi di dalam objek JSON (rekursif), untuk pengecekan guard angka. */
export function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => collectStrings(v, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) if (!isIdKey(k)) collectStrings(v, out);
  }
  return out;
}

/** Terapkan transformasi ke setiap string narasi di dalam objek JSON (rekursif, immutable). */
export function mapStrings<T>(value: T, fn: (s: string) => string): T {
  if (typeof value === "string") return fn(value) as T;
  if (Array.isArray(value)) return value.map((v) => mapStrings(v, fn)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, isIdKey(k) ? v : mapStrings(v, fn)])
    ) as T;
  }
  return value;
}
