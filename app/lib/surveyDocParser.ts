import * as XLSX from "xlsx";
import mammoth from "mammoth";
import { parseLpTjslSheets } from "./lpTjslParser";

export interface ParserQuestionDef {
  code: string;
  label: string;
  type: string;
  unit?: string | null;
}

export interface ParsedFieldMatch {
  code: string;
  label: string;
  type: string;
  rawText: string | null;
  parsedValue: unknown;
  matched: boolean;
}

export interface DocumentParseResult {
  fileType: "xlsx" | "csv" | "docx";
  matchedAnswers: Record<string, unknown>;
  fieldMatches: ParsedFieldMatch[];
  matchedCount: number;
  totalQuestions: number;
  warnings: string[];
}

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parses Indonesian-formatted numbers/currencies like "Rp 6.000.000", "20%", "0,8".
 */
export function parseIndonesianNumber(raw: unknown): number | null {
  if (typeof raw === "number" && !Number.isNaN(raw)) return raw;
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;

  // Handle explicit zero phrases
  if (/^(tidak\s*ada|nihil|kosong|-)$/i.test(s)) return 0;

  // Strip Rp, IDR, %, units, whitespace
  let cleaned = s.replace(/(rp|idr|%|tahun|thn|kg|ha|btg)/gi, "").trim();

  // If format uses dots as thousand separators (e.g. 6.000.000 or 1.200.000,50)
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (/^\d+,\d+$/.test(cleaned)) {
    cleaned = cleaned.replace(",", ".");
  } else {
    cleaned = cleaned.replace(/[^0-9.-]/g, "");
  }

  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isNaN(num) ? null : num;
}

function coerceAnswerValue(
  raw: unknown,
  type: string,
  warnings: string[],
  label: string
): unknown {
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return undefined;
  }

  if (type === "conditional_checkbox_currency") {
    const str = String(raw).trim();
    if (/^(tidak|no|false|0|rp\s*0)$/i.test(str)) {
      return { selected: false, amount: 0 };
    }
    const num = parseIndonesianNumber(str);
    if (num !== null && num > 0) {
      return { selected: true, amount: num };
    }
    if (/^(ya|yes|true)/i.test(str)) {
      return { selected: true, amount: 0 };
    }
    return { selected: false, amount: 0 };
  }

  if (
    type === "currency_idr" ||
    type === "number" ||
    type === "percent" ||
    type === "zero_option"
  ) {
    const num = parseIndonesianNumber(raw);
    if (num === null) {
      warnings.push(
        `Nilai "${String(raw)}" pada "${label}" tidak dapat dibaca sebagai angka.`
      );
      return undefined;
    }
    if (type === "percent" && (num < 0 || num > 100)) {
      warnings.push(
        `Persentase ${num}% pada "${label}" berada di luar rentang 0–100%.`
      );
    }
    return num;
  }

  return String(raw).trim();
}

function findBestQuestionMatch(
  key: string,
  questions: ParserQuestionDef[]
): ParserQuestionDef | undefined {
  const normKey = normalizeText(key);
  if (!normKey) return undefined;

  // 1. Exact code match
  const byCode = questions.find(
    (q) => q.code.toLowerCase() === key.trim().toLowerCase()
  );
  if (byCode) return byCode;

  // 2. Exact normalized label match
  const byExactLabel = questions.find(
    (q) => normalizeText(q.label) === normKey
  );
  if (byExactLabel) return byExactLabel;

  // 3. Substring / token overlap match (minimum 2 meaningful words)
  const keyTokens = normKey.split(" ").filter((t) => t.length > 2);
  let best: { q: ParserQuestionDef; score: number } | null = null;

  for (const q of questions) {
    const qNorm = normalizeText(q.label);
    if (qNorm.includes(normKey) || normKey.includes(qNorm)) {
      return q;
    }
    const qTokens = new Set(qNorm.split(" ").filter((t) => t.length > 2));
    let overlap = 0;
    for (const t of keyTokens) {
      if (qTokens.has(t)) overlap++;
    }
    if (overlap >= 2 && (!best || overlap > best.score)) {
      best = { q, score: overlap };
    }
  }

  return best?.q;
}

function extractEntriesFromSpreadsheet(buffer: Buffer): Array<[string, unknown]> {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];

  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
  });
  const lpParsed = parseLpTjslSheets([
    { name: wb.SheetNames[0], grid },
  ]);
  if (lpParsed.transposedRespondents.length > 0) {
    return Object.entries(lpParsed.transposedRespondents[0].fields);
  }

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
  if (rows.length === 0) return [];

  // Check if vertical key-value layout (e.g. columns: Pertanyaan / Kode, Jawaban / Nilai)
  const firstKeys = Object.keys(rows[0]).map((k) => k.toLowerCase());
  const isVertical =
    rows.length > 1 &&
    firstKeys.some((k) => k.includes("pertanyaan") || k.includes("kode") || k.includes("field")) &&
    firstKeys.some((k) => k.includes("jawaban") || k.includes("nilai") || k.includes("value"));

  if (isVertical) {
    const keyCol = Object.keys(rows[0]).find((k) =>
      /pertanyaan|kode|field/i.test(k)
    )!;
    const valCol = Object.keys(rows[0]).find((k) =>
      /jawaban|nilai|value/i.test(k)
    )!;
    return rows
      .filter((r) => r[keyCol] !== undefined)
      .map((r) => [String(r[keyCol]), r[valCol]]);
  }

  // Horizontal layout: use first data row
  return Object.entries(rows[0]);
}

async function extractEntriesFromDocx(
  buffer: Buffer
): Promise<Array<[string, unknown]>> {
  const entries: Array<[string, unknown]> = [];

  // 1. Parse HTML tables from .docx
  const htmlResult = await mammoth.convertToHtml({ buffer });
  const rowMatches = htmlResult.value.match(/<tr[\s\S]*?<\/tr>/gi) ?? [];
  for (const rowHtml of rowMatches) {
    const cells = [...rowHtml.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(
      (m) => m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
    );
    if (cells.length >= 2 && cells[0] && cells[cells.length - 1]) {
      // If 3 columns (No | Pertanyaan | Jawaban), take col 1 & last col
      const key = cells.length >= 3 && /^\d+\.?$/.test(cells[0]) ? cells[1] : cells[0];
      const val = cells[cells.length - 1];
      if (key && val && !/^(pertanyaan|isian|jawaban|nilai|no)$/i.test(key)) {
        entries.push([key, val]);
      }
    }
  }

  // 2. Also parse "Key: Value" or "Key = Value" lines from raw text
  const textResult = await mammoth.extractRawText({ buffer });
  const lines = textResult.value.split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(/^([^:=]{3,80})\s*[:=]\s*(.+)$/);
    if (match) {
      entries.push([match[1].trim(), match[2].trim()]);
    }
  }

  return entries;
}

export async function parseSurveyDocument(
  buffer: Buffer,
  fileName: string,
  questions: ParserQuestionDef[]
): Promise<DocumentParseResult> {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const fileType: "xlsx" | "csv" | "docx" =
    ext === "docx" ? "docx" : ext === "csv" ? "csv" : "xlsx";

  const warnings: string[] = [];
  const entries =
    fileType === "docx"
      ? await extractEntriesFromDocx(buffer)
      : extractEntriesFromSpreadsheet(buffer);

  const matchedAnswers: Record<string, unknown> = {};
  const rawMatchedText: Record<string, string> = {};

  for (const [key, rawVal] of entries) {
    const q = findBestQuestionMatch(key, questions);
    if (!q) continue;
    const coerced = coerceAnswerValue(rawVal, q.type, warnings, q.label);
    if (coerced !== undefined) {
      matchedAnswers[q.code] = coerced;
      rawMatchedText[q.code] = String(rawVal);
    }
  }

  const fieldMatches: ParsedFieldMatch[] = questions.map((q) => ({
    code: q.code,
    label: q.label,
    type: q.type,
    rawText: rawMatchedText[q.code] ?? null,
    parsedValue: matchedAnswers[q.code] ?? null,
    matched: matchedAnswers[q.code] !== undefined,
  }));

  return {
    fileType,
    matchedAnswers,
    fieldMatches,
    matchedCount: fieldMatches.filter((f) => f.matched).length,
    totalQuestions: questions.length,
    warnings,
  };
}
