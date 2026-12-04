import type { z } from "zod";
import type { SavedAiAnalysis } from "@/app/ai-analyzer/components/AiReportDocument";
import {
  buildFullReportContext,
  buildFullReportSystemPrompt,
  buildFullReportUserPrompt,
  type FullReportPart,
} from "@/app/prompts/fullReportWriterPrompt";
import {
  NarrativeChapter1Schema,
  NarrativeChapter2Schema,
  NarrativeChapter3Schema,
  type FullReportNarrative,
  type SavedFullReport,
} from "./narrative";
import {
  buildPlaceholderMap,
  collectStrings,
  describePlaceholders,
  findUngroundedNumbers,
  mapStrings,
  stripUngroundedNumbers,
  type PlaceholderMap,
} from "./placeholders";

/** Signature yang sama dengan callDeepSeekJson (dapat diganti mock di test). */
export type JsonCaller = <T>(
  systemPrompt: string,
  userPrompt: string,
  schema: z.ZodType<T>,
  temperature?: number
) => Promise<T>;

const PART_SCHEMAS = {
  chapter1: NarrativeChapter1Schema,
  chapter2: NarrativeChapter2Schema,
  chapter3: NarrativeChapter3Schema,
} as const;

const PART_LABELS: Record<FullReportPart, string> = {
  chapter1: "BAB I",
  chapter2: "BAB II",
  chapter3: "2.5.3 & BAB III",
};

const PLACEHOLDER_KEY_RE = /\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g;

function unknownPlaceholderKeys(strings: string[], map: PlaceholderMap): string[] {
  const keys = new Set<string>();
  for (const s of strings) {
    for (const m of s.matchAll(PLACEHOLDER_KEY_RE)) if (!map[m[1]]) keys.add(m[1]);
  }
  return [...keys];
}

async function generatePart<P extends FullReportPart>(
  part: P,
  call: JsonCaller,
  context: ReturnType<typeof buildFullReportContext>,
  placeholderList: string,
  map: PlaceholderMap,
  warnings: string[]
): Promise<z.infer<(typeof PART_SCHEMAS)[P]>> {
  const schema = PART_SCHEMAS[part] as unknown as z.ZodType<z.infer<(typeof PART_SCHEMAS)[P]>>;
  const system = buildFullReportSystemPrompt(part);

  let result = await call(system, buildFullReportUserPrompt(context, placeholderList), schema, 0.3);
  let ungrounded = collectStrings(result).flatMap(findUngroundedNumbers);

  if (ungrounded.length > 0) {
    const note = `Keluaran sebelumnya menulis angka langsung (${[...new Set(ungrounded)].slice(0, 8).join(", ")}). Ganti SEMUA angka dengan placeholder dari daftar, atau tulis kalimat tanpa angka.`;
    result = await call(system, buildFullReportUserPrompt(context, placeholderList, note), schema, 0.2);
    ungrounded = collectStrings(result).flatMap(findUngroundedNumbers);
  }

  if (ungrounded.length > 0) {
    result = mapStrings(result, stripUngroundedNumbers);
    warnings.push(
      `${PART_LABELS[part]}: ${ungrounded.length} angka yang tidak berasal dari mesin hitung dihapus dari narasi.`
    );
  }

  const unknown = unknownPlaceholderKeys(collectStrings(result), map);
  if (unknown.length > 0) {
    warnings.push(
      `${PART_LABELS[part]}: placeholder tidak dikenal diganti "[data tidak tersedia]" (${unknown.join(", ")}).`
    );
  }
  return result;
}

/**
 * Menyusun narasi Full Report (Prompt C, 3 bagian paralel) dengan guard angka.
 * Narasi disimpan MENTAH (masih berisi placeholder); angka diisi saat dirender.
 */
export async function generateFullReportNarrative(
  item: SavedAiAnalysis,
  call: JsonCaller
): Promise<SavedFullReport> {
  const map = buildPlaceholderMap(item);
  const context = buildFullReportContext(item);
  const placeholderList = describePlaceholders(map);
  const warnings: string[] = [];

  if (!item.analysis.surveyInsights) {
    warnings.push(
      "Analisis ini dibuat sebelum fitur Full Report: temuan survei sebelum/sesudah yang terstruktur tidak tersedia. Jalankan ulang analisis untuk detail lengkap."
    );
  }

  const [chapter1, chapter2, chapter3] = await Promise.all([
    generatePart("chapter1", call, context, placeholderList, map, warnings),
    generatePart("chapter2", call, context, placeholderList, map, warnings),
    generatePart("chapter3", call, context, placeholderList, map, warnings),
  ]);

  const narrative: FullReportNarrative = { chapter1, chapter2, chapter3 };
  return { narrative, warnings, generatedAt: new Date().toISOString() };
}
