import { paragraphToBullets } from "./paragraphToBullets";

/**
 * Parser markdown ringan untuk narasi laporan SROI (Prompt B).
 * Dipakai bersama oleh renderer web/print (AiReportDocument) dan ekspor Google Docs
 * agar struktur keduanya identik.
 */
export type MarkdownBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] };

export function parseMarkdownBlocks(content: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let list: { type: "ul" | "ol"; items: string[] } | null = null;

  const flushList = () => {
    if (list) blocks.push(list);
    list = null;
  };

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (!list || list.type !== "ul") {
        flushList();
        list = { type: "ul", items: [] };
      }
      list.items.push(bulletMatch[1]);
      continue;
    }

    const numMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (numMatch) {
      if (!list || list.type !== "ol") {
        flushList();
        list = { type: "ol", items: [] };
      }
      list.items.push(numMatch[1]);
      continue;
    }

    flushList();

    const headingMatch = line.match(/^#{2,4}\s+(.+)$/);
    if (headingMatch) {
      blocks.push({ type: "heading", text: headingMatch[1].replace(/\*\*/g, "") });
      continue;
    }

    blocks.push({ type: "paragraph", text: line });
  }

  flushList();
  return blocks;
}

/** Narasi laporan siap render: paragraf panjang dipecah jadi bullet, lalu di-parse. */
export function reportMarkdownToBlocks(content: string): MarkdownBlock[] {
  return parseMarkdownBlocks(paragraphToBullets(content));
}

/** Memecah teks menjadi segmen biasa dan **bold** (penanda tidak disertakan). */
export function splitBoldSegments(
  text: string
): Array<{ text: string; bold: boolean }> {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .filter((part) => part.length > 0)
    .map((part) =>
      part.startsWith("**") && part.endsWith("**") && part.length > 4
        ? { text: part.slice(2, -2), bold: true }
        : { text: part, bold: false }
    );
}
