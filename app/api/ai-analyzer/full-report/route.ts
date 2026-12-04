import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/app/lib/auth";
import { callDeepSeekJson } from "@/app/lib/deepseekSroi";
import { generateFullReportNarrative } from "@/app/lib/fullReport/generateNarrative";
import { parseReportRequest } from "@/app/lib/reportExport/requestSchema";

/**
 * POST /api/ai-analyzer/full-report
 * Body: SavedAiAnalysis (dari riwayat AI Analyzer di browser).
 * Menyusun narasi Full Report (Prompt C, 3 bagian paralel) berformat laporan SROI resmi.
 * Respons: SavedFullReport { narrative, warnings, generatedAt } — narasi masih berisi
 * placeholder angka; angka diisi deterministik saat dirender dari hasil analisis.
 */
export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = await parseReportRequest(request);
  if ("error" in parsed) return parsed.error;

  try {
    const fullReport = await generateFullReportNarrative(parsed.item, callDeepSeekJson);
    return NextResponse.json(fullReport);
  } catch (error) {
    console.error("[api/ai-analyzer/full-report]", error);
    const message =
      error instanceof Error && error.message.includes("DEEPSEEK_API_KEY")
        ? error.message
        : "Gagal menyusun Full Report dengan DeepSeek AI. Silakan coba lagi.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
