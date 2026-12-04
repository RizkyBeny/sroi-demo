import * as XLSX from "xlsx";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { parseIndonesianNumber } from "./surveyDocParser";
import {
  formatLpTjslSummaryForAi,
  parseLpTjslSheets,
} from "./lpTjslParser";
import {
  formatMatrixPreviewToDocument,
  parseRawSurveyMatrix,
} from "./rawSurveyMatrixParser";

export interface ExtractedDocResult {
  combinedText: string;
  fileSummaries: Array<{
    fileName: string;
    fileType: string;
    charCount: number;
  }>;
}

const MAX_CHARS_PER_FILE = 28000;
const MAX_TOTAL_CHARS = 65000;

function computeColumnAggregations(
  rows: Record<string, unknown>[]
): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const summaryLines: string[] = [];

  for (const col of headers) {
    // Skip obvious identifier columns
    if (/^(no|id|kode|respondent|responden|nama|desa|kecamatan|kabupaten|tanggal)$/i.test(col.trim())) {
      continue;
    }

    const nums: number[] = [];
    for (const r of rows) {
      const val = r[col];
      if (val === undefined || val === null || String(val).trim() === "") {
        continue;
      }
      const parsed = parseIndonesianNumber(val);
      if (parsed !== null) {
        nums.push(parsed);
      }
    }

    if (nums.length === 0) continue;

    const sorted = [...nums].sort((a, b) => a - b);
    const sum = nums.reduce((acc, n) => acc + n, 0);
    const mean = sum / nums.length;
    const mid = Math.floor(sorted.length / 2);
    const median =
      sorted.length % 2 === 0
        ? (sorted[mid - 1] + sorted[mid]) / 2
        : sorted[mid];

    summaryLines.push(
      `- ${col}: n=${nums.length}, SUM=${sum}, MEAN=${mean.toFixed(
        2
      )}, MEDIAN=${median}, MIN=${sorted[0]}, MAX=${sorted[sorted.length - 1]}`
    );
  }

  if (summaryLines.length === 0) return "";
  return `[RINGKASAN AGREGASI KOLOM OTOMATIS (Total Baris: ${rows.length})]\n${summaryLines.join(
    "\n"
  )}`;
}

async function extractSingleFile(
  buffer: Buffer,
  fileName: string
): Promise<{ text: string; fileType: string }> {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";

  if (ext === "xlsx" || ext === "xls" || ext === "csv") {
    const wb = XLSX.read(buffer, { type: "buffer" });
    const parts: string[] = [];
    const sheetGrids: Array<{ name: string; grid: unknown[][] }> = [];
    for (const sheetName of wb.SheetNames) {
      const sheet = wb.Sheets[sheetName];
      const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: "",
      });
      sheetGrids.push({ name: sheetName, grid });
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
      });
      const aggSummary = computeColumnAggregations(rows);
      const csv = XLSX.utils.sheet_to_csv(sheet);
      if (csv.trim() || aggSummary) {
        parts.push(
          [
            `[Sheet: ${sheetName}]`,
            aggSummary,
            csv.trim() ? `[DATA BARIS]\n${csv.trim()}` : "",
          ]
            .filter(Boolean)
            .join("\n")
        );
      }
    }
    const lpParsed = parseLpTjslSheets(sheetGrids);
    if (lpParsed.isLpTjsl) {
      parts.unshift(formatLpTjslSummaryForAi(lpParsed));
    } else {
      const matrixParsed = parseRawSurveyMatrix(sheetGrids);
      if (matrixParsed.isMatrix) {
        parts.unshift(
          formatMatrixPreviewToDocument({
            fileName,
            stakeholders: matrixParsed.stakeholders,
            metrics: matrixParsed.metrics,
          })
        );
      }
    }
    return { text: parts.join("\n\n"), fileType: ext.toUpperCase() };
  }

  if (ext === "docx") {
    const res = await mammoth.extractRawText({ buffer });
    return { text: res.value.trim(), fileType: "DOCX" };
  }

  if (ext === "pdf") {
    const { text } = await extractText(new Uint8Array(buffer), {
      mergePages: true,
    });
    return { text: String(text ?? "").trim(), fileType: "PDF" };
  }

  if (ext === "txt") {
    return { text: buffer.toString("utf-8").trim(), fileType: "TXT" };
  }

  throw new Error(
    `Format file "${fileName}" tidak didukung. Gunakan .xlsx, .csv, .docx, .pdf, atau .txt.`
  );
}

export async function extractDocumentsText(
  files: Array<{ name: string; buffer: Buffer }>
): Promise<ExtractedDocResult> {
  const chunks: string[] = [];
  const fileSummaries: ExtractedDocResult["fileSummaries"] = [];
  let totalChars = 0;

  for (const f of files) {
    const { text, fileType } = await extractSingleFile(f.buffer, f.name);
    const trimmed =
      text.length > MAX_CHARS_PER_FILE
        ? `${text.slice(0, MAX_CHARS_PER_FILE)}\n...[terpotong karena batas panjang]...`
        : text;

    fileSummaries.push({
      fileName: f.name,
      fileType,
      charCount: text.length,
    });

    if (totalChars < MAX_TOTAL_CHARS) {
      const remaining = MAX_TOTAL_CHARS - totalChars;
      const slice = trimmed.slice(0, remaining);
      chunks.push(`=== DOKUMEN: ${f.name} (${fileType}) ===\n${slice}`);
      totalChars += slice.length;
    }
  }

  return {
    combinedText: chunks.join("\n\n"),
    fileSummaries,
  };
}
