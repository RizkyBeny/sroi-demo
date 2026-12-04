import {
  SAMPLE_COVERAGE_HEADING,
  sampleCoverage,
  sampleCoverageNote,
} from "@/app/lib/reportExport/sampleCoverage";
import type { SavedAiAnalysis } from "@/app/ai-analyzer/components/AiReportDocument";
import {
  reportMarkdownToBlocks,
  splitBoldSegments,
  type MarkdownBlock,
} from "@/app/lib/reportText/markdownBlocks";
import {
  GUARDRAIL_HEADING,
  buildReportFileBaseName,
  guardrailNotes,
  kpiTable,
  reportFooterText,
  reportMetaParts,
  sectionTables,
  type ReportCell,
  type ReportTable,
} from "@/app/lib/reportExport/reportModel";

/**
 * Menyusun laporan AI Analyzer SROI (MVP) menjadi satu dokumen HTML yang siap
 * dikonversi Google Drive menjadi Google Docs. Deterministik: semua angka diambil
 * dari hasil mesin hitung (sroiResult) lewat reportModel, tanpa panggilan AI.
 *
 * Hanya memakai inline style sederhana karena konverter Google Docs mengabaikan
 * CSS eksternal/class.
 */

const COLOR_PRIMARY = "#047857";
const FONT = "font-family:Arial,sans-serif;";
const CELL = "border:1px solid #d1d5db;padding:6px 8px;vertical-align:top;font-size:10pt;";
const HEAD_CELL = `${CELL}background-color:${COLOR_PRIMARY};color:#ffffff;font-weight:bold;`;
const NUM = "text-align:right;";
const TABLE = "border-collapse:collapse;width:100%;margin:8px 0 12px 0;";
const TEXT = "font-size:11pt;line-height:1.5;";
const H2 = `${FONT}font-size:14pt;color:${COLOR_PRIMARY};`;

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Escape teks lalu ubah **bold** menjadi <strong>. */
export function inlineToHtml(text: string): string {
  return splitBoldSegments(text)
    .map((seg) =>
      seg.bold ? `<strong>${escapeHtml(seg.text)}</strong>` : escapeHtml(seg.text)
    )
    .join("");
}

export function blocksToHtml(blocks: MarkdownBlock[]): string {
  return blocks
    .map((block) => {
      switch (block.type) {
        case "heading":
          return `<h3 style="${FONT}font-size:12pt;color:${COLOR_PRIMARY};">${escapeHtml(block.text)}</h3>`;
        case "paragraph":
          return `<p style="${FONT}${TEXT}">${inlineToHtml(block.text)}</p>`;
        case "ul":
        case "ol": {
          const items = block.items
            .map((it) => `<li style="${FONT}${TEXT}">${inlineToHtml(it)}</li>`)
            .join("");
          return `<${block.type}>${items}</${block.type}>`;
        }
      }
    })
    .join("\n");
}

function cellToHtml(cell: ReportCell): string {
  const main = cell.bold ? `<strong>${escapeHtml(cell.text)}</strong>` : escapeHtml(cell.text);
  return cell.sub
    ? `${main}<br/><span style="color:#6b7280;">${escapeHtml(cell.sub)}</span>`
    : main;
}

export function tableToHtml(table: ReportTable): string {
  const head = table.headers
    .map(
      (h) =>
        `<th style="${HEAD_CELL}${h.numeric ? NUM : "text-align:left;"}">${escapeHtml(h.label)}</th>`
    )
    .join("");
  const body = table.rows
    .map(
      (cells) =>
        `<tr>${cells
          .map(
            (cell, i) =>
              `<td style="${CELL}${table.headers[i]?.numeric ? NUM : ""}">${cellToHtml(cell)}</td>`
          )
          .join("")}</tr>`
    )
    .join("");
  const title = table.title
    ? `<h3 style="${FONT}font-size:12pt;">${escapeHtml(table.title)}</h3>`
    : "";
  return `${title}<table style="${TABLE}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

/** Kotak "Cakupan Sampel Survei" (latar kuning bila sampel parsial). */
function coverageToHtml(item: SavedAiAnalysis): string {
  const note = sampleCoverageNote(sampleCoverage(item));
  const bg = note.tone === "warning" ? "#fef3c7" : "#eff6ff";
  const lines = note.lines.map((l) => `<p style="${FONT}${TEXT}margin:2px 0;">${inlineToHtml(l)}</p>`).join("");
  return `<div style="background:${bg};padding:8px 10px;margin:8px 0;"><p style="${FONT}font-weight:bold;margin:0 0 4px;">${escapeHtml(SAMPLE_COVERAGE_HEADING)}</p>${lines}</div>`;
}

export function buildReportHtml(item: SavedAiAnalysis): string {
  const { writerOutput: writer } = item.analysis;

  const sections = writer.sections
    .map(
      (sec) =>
        `<h2 style="${H2}">${escapeHtml(`${sec.id}. ${sec.title}`)}</h2>\n` +
        blocksToHtml(reportMarkdownToBlocks(sec.markdown)) +
        sectionTables(item, sec.id).map(tableToHtml).join("")
    )
    .join("\n");

  const notes = guardrailNotes(item)
    .map((n) => `<li style="${FONT}${TEXT}">${escapeHtml(n)}</li>`)
    .join("");

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(writer.report_meta.title)}</title>
</head>
<body style="${FONT}">
<h1 style="${FONT}font-size:20pt;">${escapeHtml(writer.report_meta.title)}</h1>
<p style="${FONT}font-size:9pt;color:#6b7280;">${reportMetaParts(item).map(escapeHtml).join(" • ")}</p>
${coverageToHtml(item)}
${tableToHtml(kpiTable(item))}
${sections}
<h2 style="${H2}">${escapeHtml(GUARDRAIL_HEADING)}</h2><ul>${notes}</ul>
<p style="${FONT}font-size:8pt;color:#6b7280;">${escapeHtml(reportFooterText(item))}</p>
</body>
</html>`;
}

/** Nama file Google Docs: "SROI – <program> – <yyyy-mm-dd>". */
export function buildGoogleDocName(item: SavedAiAnalysis): string {
  return buildReportFileBaseName(item);
}
