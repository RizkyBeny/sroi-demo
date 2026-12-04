import { NextResponse } from "next/server";
import { z } from "zod";
import type { SavedAiAnalysis } from "@/app/ai-analyzer/components/AiReportDocument";

/** Batas ukuran payload laporan (JSON dari localStorage). */
export const MAX_REPORT_BODY_BYTES = 2 * 1024 * 1024;

/**
 * Validasi bentuk minimal SavedAiAnalysis yang dikirim browser ke route ekspor/generate.
 * Field lain dibiarkan lolos (looseObject) karena berasal dari pipeline yang sama.
 */
export const ReportRequestSchema = z.looseObject({
  id: z.string().min(1),
  createdAt: z.string().min(1),
  fileNames: z.array(z.string()),
  analysis: z.looseObject({
    formulationSpec: z.looseObject({
      scope: z.looseObject({ evaluation_type: z.string() }),
      program_meta: z.looseObject({}),
    }),
    sroiResult: z.looseObject({
      totals: z.looseObject({
        investment_idr: z.number(),
        pv_benefit_idr: z.number(),
        npv_idr: z.number(),
        sroi_ratio: z.number(),
        net_sroi: z.number(),
      }),
      by_stakeholder: z.array(z.looseObject({ name: z.string() })),
      sensitivity: z.array(z.looseObject({})),
      verdict: z.looseObject({ label: z.string() }),
      data_quality: z.looseObject({ confidence_level: z.string() }),
      parameters: z.looseObject({ discount_rate: z.number() }),
    }),
    writerOutput: z.looseObject({
      report_meta: z.looseObject({ title: z.string(), program: z.string() }),
      sections: z
        .array(
          z.looseObject({
            id: z.string(),
            title: z.string(),
            markdown: z.string(),
          })
        )
        .min(1),
    }),
    guardrails: z.looseObject({
      numberDiffCheck: z.looseObject({ passed: z.boolean() }),
    }),
  }),
});

/**
 * Membaca & memvalidasi body laporan. Mengembalikan item, atau Response error siap kirim.
 */
export async function parseReportRequest(
  request: Request
): Promise<{ item: SavedAiAnalysis } | { error: NextResponse }> {
  const tooLarge = () =>
    NextResponse.json(
      { error: "Ukuran laporan terlalu besar untuk diproses (maks. 2 MB)." },
      { status: 413 }
    );

  if (Number(request.headers.get("content-length") ?? 0) > MAX_REPORT_BODY_BYTES) {
    return { error: tooLarge() };
  }
  const raw = await request.text();
  if (Buffer.byteLength(raw, "utf8") > MAX_REPORT_BODY_BYTES) return { error: tooLarge() };

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return {
      error: NextResponse.json({ error: "Format data laporan tidak valid." }, { status: 400 }),
    };
  }

  const parsed = ReportRequestSchema.safeParse(json);
  if (!parsed.success) {
    return {
      error: NextResponse.json(
        {
          error:
            "Data laporan tidak lengkap atau berasal dari versi lama AI Analyzer. Jalankan ulang analisis lalu coba lagi.",
        },
        { status: 400 }
      ),
    };
  }
  return { item: parsed.data as unknown as SavedAiAnalysis };
}
