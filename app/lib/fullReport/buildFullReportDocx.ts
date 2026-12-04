import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TabStopType,
  TextRun,
  VerticalAlign,
  WidthType,
  type IParagraphOptions,
  type ParagraphChild,
} from "docx";
import { splitBoldSegments } from "@/app/lib/reportText/markdownBlocks";
import { FIRST_LINE_INDENT, markerWidth, type FullReportBlock, type FullReportDoc, type LpTable } from "./model";

/**
 * Full Report → Microsoft Word (.docx) dengan tata letak mengikuti laporan.pdf:
 * Letter, margin 1", isi menjorok 0,4", Montserrat 12 pt, justify, spasi 1,5,
 * sampul Tahoma Bold, tabel LP-TJSL-SROI-04 Arial dengan header teal.
 */

export interface FullReportDocxAssets {
  logo?: Uint8Array;
  fontRegular?: Uint8Array;
  fontBold?: Uint8Array;
}

const TWIP = 1440; // per inci
const BODY_FONT = "Montserrat";
const FALLBACK_FONT = "Arial";
const BODY_SIZE = 24; // 12 pt (half-points)
const LINE = 360; // 1,5 baris
const AFTER = 200; // 10 pt
const TEAL = "6BBFC9";
const TEAL_LIGHT = "E3F4F6";

const tw = (inches: number) => Math.round(inches * TWIP);
const FIRST_LINE = tw(FIRST_LINE_INDENT);

/** Teks mulai di `indent`; penanda menggantung di kirinya (sama dengan render web). */
function hanging(indent: number, marker: string) {
  const left = tw(indent);
  return {
    indent: { left, hanging: tw(markerWidth(marker)) },
    tabStops: [{ type: TabStopType.LEFT, position: left }],
  };
}

function runs(text: string, opts: { bold?: boolean; size?: number; font?: string } = {}): ParagraphChild[] {
  return splitBoldSegments(text).map(
    (seg) =>
      new TextRun({
        text: seg.text,
        bold: opts.bold || seg.bold,
        size: opts.size,
        font: opts.font,
      })
  );
}

function body(children: ParagraphChild[], extra: Partial<IParagraphOptions> = {}): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: LINE, after: AFTER },
    ...extra,
    children,
  });
}

function blockToDocx(block: FullReportBlock): Array<Paragraph | Table> {
  switch (block.kind) {
    case "para":
      return [
        body(runs(block.text), {
          indent: {
            left: tw(block.indent),
            firstLine: block.firstLineIndent === false ? undefined : FIRST_LINE,
          },
        }),
      ];
    case "label": {
      return [
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { line: LINE, after: 0 },
          keepNext: true,
          ...(block.marker ? hanging(block.indent, block.marker) : { indent: { left: tw(block.indent) } }),
          children: [
            ...(block.marker ? [new TextRun({ text: `${block.marker}\t`, bold: block.bold !== false })] : []),
            ...runs(block.text, { bold: block.bold !== false }),
          ],
        }),
      ];
    }
    case "list": {
      return block.items.map(
        (item, i) =>
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { line: LINE, after: i === block.items.length - 1 ? AFTER : 0 },
            ...hanging(block.indent, block.marker),
            children: [new TextRun({ text: `${block.marker}\t` }), ...runs(item)],
          })
      );
    }
    case "calc":
      return block.lines.map(
        (line, i) =>
          new Paragraph({
            alignment: AlignmentType.LEFT,
            spacing: { line: LINE, after: i === block.lines.length - 1 ? AFTER : 0 },
            indent: { left: tw(block.indent) },
            children: runs(line),
          })
      );
    case "lpTable":
      return lpTableToDocx(block.table);
    case "spacer":
      return [new Paragraph({ children: [] })];
  }
}

function lpTableToDocx(t: LpTable): Array<Paragraph | Table> {
  const font = FALLBACK_FONT;
  const size = 15; // 7,5 pt
  const border = { style: BorderStyle.SINGLE, size: 2, color: "BFBFBF" };
  const borders = { top: border, bottom: border, left: border, right: border };
  const cell = (
    text: string,
    o: { bold?: boolean; fill?: string; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; width: number; span?: number }
  ) =>
    new TableCell({
      borders,
      columnSpan: o.span,
      width: { size: o.width, type: WidthType.PERCENTAGE },
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: 30, bottom: 30, left: 60, right: 60 },
      shading: o.fill ? { type: ShadingType.CLEAR, color: "auto", fill: o.fill } : undefined,
      children: [
        new Paragraph({
          alignment: o.align ?? AlignmentType.LEFT,
          children: [new TextRun({ text, bold: o.bold, size, font })],
        }),
      ],
    });

  const W = { no: 6, label: 40, gross: 15, dw: 13, net: 15, sumLabel: 0 };
  const header = new TableRow({
    tableHeader: true,
    children: [
      cell("NO", { bold: true, fill: TEAL, align: AlignmentType.CENTER, width: W.no }),
      cell("URAIAN", { bold: true, fill: TEAL, align: AlignmentType.CENTER, width: W.label }),
      cell(t.headers.gross, { bold: true, fill: TEAL, align: AlignmentType.CENTER, width: W.gross }),
      cell(t.headers.afterDeadweight, { bold: true, fill: TEAL, align: AlignmentType.CENTER, width: W.dw }),
      cell(t.headers.net, { bold: true, fill: TEAL, align: AlignmentType.CENTER, width: W.net }),
    ],
  });
  const rows = t.rows.map(
    (r) =>
      new TableRow({
        children: [
          cell(r.no ?? "", { fill: TEAL_LIGHT, align: AlignmentType.CENTER, width: W.no }),
          cell(r.label, { bold: r.group || r.total, fill: TEAL_LIGHT, width: W.label }),
          cell(r.gross ?? "", { bold: r.total, fill: TEAL_LIGHT, align: AlignmentType.RIGHT, width: W.gross }),
          cell(r.afterDeadweight ?? "", { bold: r.total, fill: TEAL_LIGHT, align: AlignmentType.RIGHT, width: W.dw }),
          cell(r.net ?? "", { bold: r.total, fill: TEAL_LIGHT, align: AlignmentType.RIGHT, width: W.net }),
        ],
      })
  );

  const caption = (text: string, bold = false) =>
    new Paragraph({ spacing: { after: 40 }, indent: { left: tw(0.4) }, children: [new TextRun({ text, bold, size: 16, font })] });

  const summary = new Table({
    width: { size: 40, type: WidthType.PERCENTAGE },
    indent: { size: tw(0.4), type: WidthType.DXA },
    rows: [
      new TableRow({
        children: [
          cell("Perhitungan SROI", { bold: true, fill: TEAL, width: 60 }),
          cell("Nilai", { bold: true, fill: TEAL, align: AlignmentType.RIGHT, width: 40 }),
        ],
      }),
      ...t.summary.map(
        (s) =>
          new TableRow({
            children: [
              cell(s.label, { fill: TEAL_LIGHT, width: 60 }),
              cell(s.value, { bold: true, fill: TEAL_LIGHT, align: AlignmentType.RIGHT, width: 40 }),
            ],
          })
      ),
    ],
  });

  return [
    caption(t.code),
    caption(t.program, true),
    caption(t.subtitle, true),
    new Table({
      // Lebar isi 6,5" − indent 0,4" ≈ 94%.
      width: { size: 94, type: WidthType.PERCENTAGE },
      indent: { size: tw(0.4), type: WidthType.DXA },
      rows: [header, ...rows],
    }),
    new Paragraph({ spacing: { after: 120 }, children: [] }),
    summary,
    new Paragraph({ spacing: { after: AFTER }, children: [] }),
  ];
}

function chapterHeading(label: string, title: string): Paragraph[] {
  const centered = (text: string) =>
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE, after: 0 },
      keepNext: true,
      children: [new TextRun({ text, bold: true })],
    });
  return [
    centered(label),
    ...(title ? [centered(title)] : []),
    new Paragraph({ spacing: { after: AFTER }, children: [] }),
  ];
}

function sectionHeading(number: string | undefined, title: string | undefined): Paragraph[] {
  if (!title) return [];
  const depth = (number ?? "").split(".").filter(Boolean).length;
  // 1.1. / 2.4. di margin isi; 2.4.1. / 2.5.1. menjorok satu tingkat (seperti laporan acuan).
  const left = depth >= 3 ? Math.round(0.4 * TWIP) : 0;
  const tab = left + Math.round(0.4 * TWIP) + (depth >= 3 ? Math.round(0.2 * TWIP) : 0);
  return [
    new Paragraph({
      spacing: { before: 120, line: LINE, after: 60 },
      keepNext: true,
      indent: { left: tab, hanging: tab - left },
      tabStops: [{ type: TabStopType.LEFT, position: tab }],
      children: [new TextRun({ text: number ? `${number}\t${title}` : title, bold: true })],
    }),
  ];
}

function cover(doc: FullReportDoc, logo?: Uint8Array): Paragraph[] {
  const coverRun = (text: string, size: number) =>
    new TextRun({ text, bold: true, size, font: "Tahoma" });
  return [
    new Paragraph({ spacing: { before: 1200 }, alignment: AlignmentType.CENTER, children: [coverRun(doc.cover.heading, 40)] }),
    new Paragraph({ spacing: { before: 240 }, children: [] }),
    ...doc.cover.titleLines.map(
      (line) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 300 }, children: [coverRun(line, 28)] })
    ),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 480, after: 480 },
      children: logo
        ? [new ImageRun({ type: "png", data: logo, transformation: { width: 300, height: 245 } })]
        : [],
    }),
    new Paragraph({ spacing: { before: 1440 }, alignment: AlignmentType.CENTER, children: [coverRun(doc.cover.year, 40)] }),
  ];
}

export function buildFullReportDocument(doc: FullReportDoc, assets: FullReportDocxAssets = {}): Document {
  const font = assets.fontRegular ? BODY_FONT : FALLBACK_FONT;
  const pageProps = {
    page: {
      size: { width: 12240, height: 15840 },
      margin: { top: TWIP, bottom: TWIP, left: TWIP, right: TWIP },
    },
  };

  const bodyChildren: Array<Paragraph | Table> = [];
  doc.chapters.forEach((chapter, ci) => {
    if (ci > 0) bodyChildren.push(new Paragraph({ children: [new PageBreak()] }));
    bodyChildren.push(...chapterHeading(chapter.label, chapter.title));
    for (const section of chapter.sections) {
      bodyChildren.push(...sectionHeading(section.number, section.title));
      for (const block of section.blocks) bodyChildren.push(...blockToDocx(block));
    }
  });

  return new Document({
    creator: "SROI AI Analyzer",
    title: doc.cover.titleLines.join(" "),
    styles: { default: { document: { run: { font, size: BODY_SIZE } } } },
    fonts: assets.fontRegular
      ? [
          {
            name: BODY_FONT,
            data: assets.fontRegular as Buffer,
            ...(assets.fontBold ? { bold: assets.fontBold as Buffer } : {}),
          },
        ]
      : undefined,
    sections: [
      { properties: pageProps, children: cover(doc, assets.logo) },
      { properties: pageProps, children: bodyChildren },
    ],
  });
}

export function buildFullReportDocxBuffer(doc: FullReportDoc, assets?: FullReportDocxAssets): Promise<Buffer> {
  return Packer.toBuffer(buildFullReportDocument(doc, assets));
}

export function buildFullReportDocxBlob(doc: FullReportDoc, assets?: FullReportDocxAssets): Promise<Blob> {
  return Packer.toBlob(buildFullReportDocument(doc, assets));
}

/** Di browser: ambil logo & font dari /public. Aset yang gagal dimuat dilewati (fallback). */
export async function loadFullReportAssets(logoSrc: string): Promise<FullReportDocxAssets> {
  const get = async (url: string) => {
    try {
      const res = await fetch(url);
      return res.ok ? new Uint8Array(await res.arrayBuffer()) : undefined;
    } catch {
      return undefined;
    }
  };
  const [logo, fontRegular, fontBold] = await Promise.all([
    get(logoSrc),
    get("/fonts/Montserrat-Regular.ttf"),
    get("/fonts/Montserrat-Bold.ttf"),
  ]);
  return { logo, fontRegular, fontBold };
}
