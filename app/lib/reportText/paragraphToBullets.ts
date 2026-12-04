/**
 * Mengubah paragraf narasi laporan SROI yang panjang menjadi bullet point markdown.
 *
 * Dipakai sebagai fallback deterministik untuk laporan lama (tersimpan di localStorage)
 * yang ditulis Prompt B sebagai satu paragraf per bagian. Laporan baru sudah diminta
 * berformat bullet langsung di Prompt B, sehingga fungsi ini idempoten terhadapnya.
 */

/** Baris yang lebih pendek dari ini dibiarkan sebagai paragraf. */
export const MIN_SPLIT_LENGTH = 200;

/** Kata (huruf kecil, tanpa titik) yang diikuti titik tetapi bukan akhir kalimat. */
const ABBREVIATIONS = new Set([
  "dll",
  "dsb",
  "dst",
  "mis",
  "misal",
  "no",
  "nomor",
  "pt",
  "tbk",
  "cv",
  "bpk",
  "ibu",
  "dr",
  "ir",
  "jl",
  "kab",
  "kec",
  "kel",
  "rp",
  "tsb",
  "yth",
  "hlm",
  "vs",
  "sbb",
  "a.n",
  "s.d",
  "u.p",
  "e.g",
  "i.e",
]);

const LIST_OR_BLOCK_PREFIX = /^(?:[-*•]\s+|\d+[.)]\s+|#{1,6}\s+|>\s*|\|)/;

function isAbbreviationBefore(text: string, dotIndex: number): boolean {
  let start = dotIndex - 1;
  while (start >= 0 && /[A-Za-z.]/.test(text[start])) start--;
  const word = text.slice(start + 1, dotIndex);
  if (!word) return false;
  // Inisial satu huruf, mis. "A. Rahman"
  if (word.length === 1 && /[A-Z]/.test(word)) return true;
  return ABBREVIATIONS.has(word.toLowerCase());
}

/**
 * Memecah teks menjadi kalimat. Tidak memecah di dalam **bold**, di angka
 * (mis. "Rp 121.516.587,68" — titik tidak diikuti spasi), atau setelah singkatan.
 */
export function splitSentences(text: string): string[] {
  const sentences: string[] = [];
  let start = 0;
  let inBold = false;

  for (let i = 0; i < text.length; i++) {
    if (text[i] === "*" && text[i + 1] === "*") {
      inBold = !inBold;
      i++;
      continue;
    }
    const ch = text[i];
    if (inBold || (ch !== "." && ch !== "?" && ch !== "!")) continue;

    // Sertakan penutup langsung setelah tanda baca, mis. `.)` atau `."`
    let end = i + 1;
    while (end < text.length && /[)"'”’]/.test(text[end])) end++;

    if (end >= text.length || !/\s/.test(text[end])) continue;
    let next = end;
    while (next < text.length && /\s/.test(text[next])) next++;
    if (next >= text.length) continue;
    if (!/[A-Z0-9("“*]/.test(text[next])) continue;
    if (ch === "." && isAbbreviationBefore(text, i)) continue;

    sentences.push(text.slice(start, end).trim());
    start = next;
    i = next - 1;
  }

  const tail = text.slice(start).trim();
  if (tail) sentences.push(tail);
  return sentences.filter(Boolean);
}

const ENUM_MARKER = /\((\d{1,2})\)\s+/g;

/**
 * Memecah kalimat berpola "...: (1) A, dan (2) B" menjadi kalimat induk + daftar bernomor.
 * Mengembalikan null bila pola tidak ditemukan (minimal (1) dan (2) berurutan).
 */
export function splitEnumeration(
  sentence: string
): { lead: string; items: string[] } | null {
  const markers = [...sentence.matchAll(ENUM_MARKER)];
  if (markers.length < 2) return null;
  for (let k = 0; k < markers.length; k++) {
    if (Number(markers[k][1]) !== k + 1) return null;
  }

  const lead = sentence.slice(0, markers[0].index).trim();
  const items = markers.map((m, k) => {
    const from = m.index! + m[0].length;
    const to = k + 1 < markers.length ? markers[k + 1].index! : sentence.length;
    return sentence
      .slice(from, to)
      .trim()
      .replace(/(?:[,;]\s*)?(?:\b(?:dan|serta|atau)\s*)?[,;]?$/i, "")
      .trim();
  });
  if (!lead || items.some((it) => !it)) return null;
  return { lead, items };
}

function sentenceToMarkdown(sentence: string): string[] {
  const enumeration = splitEnumeration(sentence);
  if (!enumeration) return [`- ${sentence}`];
  return [
    `- ${enumeration.lead}`,
    ...enumeration.items.map((it, idx) => `  ${idx + 1}. ${it}`),
  ];
}

/**
 * Mengubah setiap baris paragraf panjang (> MIN_SPLIT_LENGTH karakter, berisi >1 kalimat)
 * menjadi daftar bullet "- ". Baris list, heading, kutipan, tabel, dan paragraf pendek
 * dibiarkan apa adanya.
 */
export function paragraphToBullets(markdown: string): string {
  const out: string[] = [];
  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (
      !line ||
      line.length <= MIN_SPLIT_LENGTH ||
      LIST_OR_BLOCK_PREFIX.test(line)
    ) {
      out.push(rawLine);
      continue;
    }

    const sentences = splitSentences(line);
    if (sentences.length < 2 && !splitEnumeration(line)) {
      out.push(rawLine);
      continue;
    }

    // Pisahkan dari paragraf/daftar sebelumnya agar renderer membuat list baru.
    if (out.length > 0 && out[out.length - 1].trim() !== "") out.push("");
    for (const sentence of sentences) out.push(...sentenceToMarkdown(sentence));
    out.push("");
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
