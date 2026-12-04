import { z } from "zod";

/**
 * Temuan survei terstruktur (Prompt A-2 "Survey Insight Extractor").
 * Disimpan bersama hasil analisis sebagai bahan Full Report (bagian Sebelum & Sesudah,
 * Identifikasi Stakeholder, Menghitung Dampak). Teks bersifat KUALITATIF; semua angka
 * hitungan responden dipisah di `count`/`total` agar persen dihitung oleh kode.
 */

const InsightItemSchema = z.object({
  id: z.string(),
  /** Judul singkat tebal, mis. "Pemahaman mengenai Sertifikasi Halal Masih Rendah". */
  title: z.string(),
  /** Penjelasan kualitatif tanpa angka. */
  detail: z.string().default(""),
  /** Jumlah responden yang menyatakan kondisi ini (hasil tabulasi survei), bila ada. */
  count: z.number().int().nonnegative().nullable().default(null),
  /** Total responden yang ditanya untuk butir ini, bila ada. */
  total: z.number().int().positive().nullable().default(null),
  stakeholder_id: z.string().nullable().default(null),
  /** Sub-butir kualitatif (daftar "-"). */
  sub_items: z.array(z.string()).default([]),
});

export const SurveyInsightsSchema = z.object({
  program_context: z
    .object({
      background: z.string().default(""),
      problem_before: z.string().default(""),
      implementer_partner: z.string().default(""),
      activities: z.array(z.string()).default([]),
      beneficiary_description: z.string().default(""),
      location: z.string().default(""),
    })
    .default({
      background: "",
      problem_before: "",
      implementer_partner: "",
      activities: [],
      beneficiary_description: "",
      location: "",
    }),
  before: z.array(InsightItemSchema).default([]),
  after: z.array(InsightItemSchema).default([]),
  stakeholder_roles: z
    .array(
      z.object({
        stakeholder_id: z.string(),
        role: z.string().default(""),
        impacts: z.array(z.string()).default([]),
      })
    )
    .default([]),
  outcome_narratives: z
    .array(
      z.object({
        outcome_id: z.string(),
        before: z.array(z.string()).default([]),
        after: z.array(z.string()).default([]),
      })
    )
    .default([]),
});

export type SurveyInsights = z.infer<typeof SurveyInsightsSchema>;
export type SurveyInsightItem = z.infer<typeof InsightItemSchema>;

export const EMPTY_SURVEY_INSIGHTS: SurveyInsights = SurveyInsightsSchema.parse({});

/** "X dari Y responden (Z%)" — persen dibulatkan, dihitung di kode (bukan oleh AI). */
export function formatRespondentShare(count: number, total: number): string {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return `${count} dari ${total} responden (${pct}%)`;
}
