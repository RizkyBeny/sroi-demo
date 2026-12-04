import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type ParagraphChild,
} from "docx";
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
 * Menyusun laporan AI Analyzer SROI (MVP) menjadi file Microsoft Word (.docx).
 * Deterministik dan berjalan di browser (tanpa server / kredensial). Isi dan tabelnya
 * sama dengan ekspor Google Docs karena memakai reportModel + parser narasi yang sama.
 * File .docx juga bisa diunggah ke Google Drive dan dibuka langsung di Google Docs.
 */

const COLOR_PRIMARY = "047857";
const COLOR_MUTED = "6B7280";
const COLOR_BORDER = "D1D5DB";
const NUMBERING_REF = "sroi-numbered";
const FONT = "Arial";

const CELL_BORDER = { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER };
const CELL_BORDERS = {
  top: CELL_BORDER,
  bottom: CELL_BORDER,
  left: CELL_BORDER,
  right: CELL_BORDER,
};

function inlineRuns(text: string, opts: { size?: number; color?: string } = {}): ParagraphChild[] {
  return splitBoldSegments(text).map(
    (seg) => new TextRun({ text: seg.text, bold: seg.bold, size: opts.size, color: opts.color })
  );
}

function heading(text: string, level: (typeof HeadingLevel)[keyof typeof HeadingLevel], size: number, color = COLOR_PRIMARY) {
  return new Paragraph({
    heading: level,
    spacing: { before: 240, after: 120 },
    children: [new TextRun({ text, bold: true, size, color, font: FONT })],
  });
}

/** Mengubah blok narasi menjadi paragraf Word (bullet & daftar bernomor asli Word). */
export function blocksToDocx(blocks: MarkdownBlock[], nextListInstance: () => number): Paragraph[] {
  const out: Paragraph[] = [];
  for (const block of blocks) {
    switch (block.type) {
      case "heading":
        out.push(heading(block.text, HeadingLevel.HEADING_3, 24));
        break;
      case "paragraph":
        out.push(new Paragraph({ spacing: { after: 120 }, children: inlineRuns(block.text) }));
        break;
      case "ul":
        for (const item of block.items) {
          out.push(
            new Paragraph({ bullet: { level: 0 }, spacing: { after: 60 }, children: inlineRuns(item) })
          );
        }
        break;
      case "ol": {
        // Instance baru agar setiap daftar bernomor mulai dari 1.
        const instance = nextListInstance();
        for (const item of block.items) {
          out.push(
            new Paragraph({
              numbering: { reference: NUMBERING_REF, level: 0, instance },
              spacing: { after: 60 },
              children: inlineRuns(item),
            })
          );
        }
        break;
      }
    }
  }
  return out;
}

function cellParagraphs(cell: ReportCell, numeric: boolean): Paragraph[] {
  const alignment = numeric ? AlignmentType.RIGHT : AlignmentType.LEFT;
  const paragraphs = [
    new Paragraph({
      alignment,
      children: [new TextRun({ text: cell.text, bold: cell.bold, size: 18 })],
    }),
  ];
  if (cell.sub) {
    paragraphs.push(
      new Paragraph({
        alignment,
        children: [new TextRun({ text: cell.sub, size: 16, color: COLOR_MUTED })],
      })
    );
  }
  return paragraphs;
}

export function tableToDocx(table: ReportTable): Array<Paragraph | Table> {
  const margins = { top: 60, bottom: 60, left: 100, right: 100 };
  const header = new TableRow({
    tableHeader: true,
    children: table.headers.map(
      (h) =>
        new TableCell({
          borders: CELL_BORDERS,
          margins,
          shading: { type: ShadingType.CLEAR, color: "auto", fill: COLOR_PRIMARY },
          children: [
            new Paragraph({
              alignment: h.numeric ? AlignmentType.RIGHT : AlignmentType.LEFT,
              children: [new TextRun({ text: h.label, bold: true, color: "FFFFFF", size: 18 })],
            }),
          ],
        })
    ),
  });
  const rows = table.rows.map(
    (cells) =>
      new TableRow({
        children: cells.map(
          (cell, i) =>
            new TableCell({
              borders: CELL_BORDERS,
              margins,
              children: cellParagraphs(cell, Boolean(table.headers[i]?.numeric)),
            })
        ),
      })
  );

  const out: Array<Paragraph | Table> = [];
  if (table.title) out.push(heading(table.title, HeadingLevel.HEADING_3, 22, "111827"));
  out.push(
    new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [header, ...rows] }),
    new Paragraph({ spacing: { after: 120 }, children: [] })
  );
  return out;
}

/** Kotak "Cakupan Sampel Survei" di bawah judul (latar kuning bila sampel parsial). */
function coverageToDocx(item: SavedAiAnalysis): Paragraph[] {
  const note = sampleCoverageNote(sampleCoverage(item));
  const fill = note.tone === "warning" ? "FEF3C7" : "EFF6FF";
  const shading = { type: ShadingType.CLEAR, color: "auto", fill };
  return [
    new Paragraph({
      shading,
      spacing: { after: 0 },
      children: [new TextRun({ text: SAMPLE_COVERAGE_HEADING, bold: true, size: 20, font: FONT })],
    }),
    ...note.lines.map(
      (line, i) =>
        new Paragraph({
          shading,
          spacing: { after: i === note.lines.length - 1 ? 200 : 0 },
          children: inlineRuns(line, { size: 18 }),
        })
    ),
  ];
}

export function buildReportDocument(item: SavedAiAnalysis): Document {
  const { writerOutput: writer } = item.analysis;
  let listInstance = 0;
  const nextListInstance = () => ++listInstance;

  const children: Array<Paragraph | Table> = [
    new Paragraph({
      heading: HeadingLevel.TITLE,
      spacing: { after: 120 },
      children: [new TextRun({ text: writer.report_meta.title, bold: true, size: 40, font: FONT })],
    }),
    new Paragraph({
      spacing: { after: 200 },
      children: [new TextRun({ text: reportMetaParts(item).join(" • "), size: 18, color: COLOR_MUTED })],
    }),
    ...coverageToDocx(item),
    ...tableToDocx(kpiTable(item)),
  ];

  for (const sec of writer.sections) {
    children.push(heading(`${sec.id}. ${sec.title}`, HeadingLevel.HEADING_2, 28));
    children.push(...blocksToDocx(reportMarkdownToBlocks(sec.markdown), nextListInstance));
    for (const table of sectionTables(item, sec.id)) children.push(...tableToDocx(table));
  }

  children.push(heading(GUARDRAIL_HEADING, HeadingLevel.HEADING_2, 28));
  children.push(
    ...blocksToDocx([{ type: "ul", items: guardrailNotes(item) }], nextListInstance),
    new Paragraph({
      spacing: { before: 240 },
      children: [new TextRun({ text: reportFooterText(item), size: 16, color: COLOR_MUTED })],
    })
  );

  return new Document({
    creator: "SROI AI Analyzer",
    title: writer.report_meta.title,
    description: `Laporan SROI — ${writer.report_meta.program}`,
    styles: {
      default: { document: { run: { font: FONT, size: 22 } } },
    },
    numbering: {
      config: [
        {
          reference: NUMBERING_REF,
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: "%1.",
              alignment: AlignmentType.START,
              style: { paragraph: { indent: { left: 720, hanging: 360 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
        children,
      },
    ],
  });
}

/** Untuk browser: Blob siap diunduh. */
export function buildReportDocxBlob(item: SavedAiAnalysis): Promise<Blob> {
  return Packer.toBlob(buildReportDocument(item));
}

/** Untuk Node (test/server): Buffer .docx. */
export function buildReportDocxBuffer(item: SavedAiAnalysis): Promise<Buffer> {
  return Packer.toBuffer(buildReportDocument(item));
}

/** Nama file unduhan: "SROI – <program> – <yyyy-mm-dd>.docx" (karakter ilegal dibuang). */
export function buildDocxFileName(item: SavedAiAnalysis): string {
  return `${buildReportFileBaseName(item).replace(/[\\/:*?"<>|]/g, "-")}.docx`;
}
