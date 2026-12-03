import * as XLSX from "xlsx";
import mammoth from "mammoth";
import { extractText } from "unpdf";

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

async function extractSingleFile(
  buffer: Buffer,
  fileName: string
): Promise<{ text: string; fileType: string }> {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";

  if (ext === "xlsx" || ext === "xls" || ext === "csv") {
    const wb = XLSX.read(buffer, { type: "buffer" });
    const parts: string[] = [];
    for (const sheetName of wb.SheetNames) {
      const sheet = wb.Sheets[sheetName];
      const csv = XLSX.utils.sheet_to_csv(sheet);
      if (csv.trim()) {
        parts.push(`[Sheet: ${sheetName}]\n${csv.trim()}`);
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

  throw new Error(
    `Format file "${fileName}" tidak didukung. Gunakan .xlsx, .csv, .docx, atau .pdf.`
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
