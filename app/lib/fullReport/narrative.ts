import { z } from "zod";

/**
 * Skema narasi Full Report dari Prompt C (dipecah menjadi 3 panggilan agar tidak
 * terpotong batas token). Semua teks boleh memuat placeholder {{...}}; angka langsung
 * tidak diperbolehkan (lihat placeholders.ts).
 */

const TitledParagraph = z.object({ title: z.string(), paragraph: z.string() });

/** C1 — BAB I Pendahuluan. */
export const NarrativeChapter1Schema = z.object({
  latar_belakang: z.array(z.string()).min(1),
  tujuan: z.array(TitledParagraph).min(1),
  manfaat: z.array(TitledParagraph).min(1),
});

/** C2 — BAB II 2.1–2.5.2 (bagian naratif). */
export const NarrativeChapter2Schema = z.object({
  survey_lapangan: z.array(z.string()).default([]),
  wawancara: z.array(z.string()).default([]),
  sumber_data: z
    .object({
      intro: z.string().default(""),
      primer: z.string().default(""),
      sekunder: z.string().default(""),
    })
    .default({ intro: "", primer: "", sekunder: "" }),
  insight_paragraphs: z
    .array(z.object({ insight_id: z.string(), paragraph: z.string() }))
    .default([]),
  stakeholders: z
    .array(
      z.object({
        stakeholder_id: z.string(),
        peran: z.string().default(""),
        dampak_intro: z.string().default(""),
        dampak_items: z.array(z.string()).default([]),
        dampak_penutup: z.string().default(""),
      })
    )
    .default([]),
  pendekatan: z
    .array(
      z.object({
        stakeholder_id: z.string(),
        dampak: z.array(z.string()).default([]),
        pendekatan: z.array(z.string()).default([]),
        monetisasi: z.array(z.string()).default([]),
        sumber_informasi: z.string().default(""),
      })
    )
    .default([]),
});

/** C3 — 2.5.3 per outcome + BAB III Penutup. */
export const NarrativeChapter3Schema = z.object({
  outcomes: z
    .array(
      z.object({
        outcome_id: z.string(),
        peran_judul: z.string().default(""),
        sebelum: z.array(z.string()).default([]),
        sesudah: z.array(z.string()).default([]),
        makna_nilai: z.string().default(""),
      })
    )
    .default([]),
  penutup_pembuka: z.string().default(""),
  penutup_penegasan: z.string().default(""),
  aspek_sosial: z.array(z.string()).default([]),
  aspek_ekonomi: z.array(z.string()).default([]),
  aspek_lingkungan: z.array(z.string()).default([]),
});

export type NarrativeChapter1 = z.infer<typeof NarrativeChapter1Schema>;
export type NarrativeChapter2 = z.infer<typeof NarrativeChapter2Schema>;
export type NarrativeChapter3 = z.infer<typeof NarrativeChapter3Schema>;

export const FullReportNarrativeSchema = z.object({
  chapter1: NarrativeChapter1Schema,
  chapter2: NarrativeChapter2Schema,
  chapter3: NarrativeChapter3Schema,
});

export type FullReportNarrative = z.infer<typeof FullReportNarrativeSchema>;

/** Disimpan di localStorage bersama hasil analisis (SavedAiAnalysis.fullReport). */
export interface SavedFullReport {
  narrative: FullReportNarrative;
  warnings: string[];
  generatedAt: string;
}
