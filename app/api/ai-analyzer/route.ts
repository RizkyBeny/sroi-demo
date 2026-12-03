import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";
import { extractDocumentsText } from "@/app/lib/aiDocExtractor";
import { runTwoStageSroiAnalysis } from "@/app/lib/deepseekSroi";
import type { ReadonlyProxyItem } from "@/app/lib/aiSroiExecutor";

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const fileEntries = formData.getAll("files");
    const files: Array<{ name: string; buffer: Buffer }> = [];

    for (const entry of fileEntries) {
      if (entry instanceof File && entry.size > 0) {
        const buf = Buffer.from(await entry.arrayBuffer());
        files.push({ name: entry.name, buffer: buf });
      }
    }

    if (files.length === 0) {
      return NextResponse.json(
        {
          error:
            "Minimal 1 dokumen survei (.xlsx, .csv, .docx, .pdf) wajib diunggah.",
        },
        { status: 400 }
      );
    }

    const programName =
      String(formData.get("programName") ?? "").trim() || undefined;
    const rawInv = String(formData.get("totalInvestment") ?? "").trim();
    const rawHorizon = String(formData.get("horizonYears") ?? "").trim();
    const rawDisc = String(formData.get("discountRatePct") ?? "").trim();
    const notes = String(formData.get("notes") ?? "").trim() || undefined;

    const extracted = await extractDocumentsText(files);
    if (!extracted.combinedText.trim()) {
      return NextResponse.json(
        { error: "Dokumen tidak mengandung teks yang dapat dibaca." },
        { status: 400 }
      );
    }

    // Read-only lookup of organization's Proxy Library
    const proxies = await prisma.proxy.findMany({
      where: { orgId: session.orgId },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
    });

    const proxyLibrary: ReadonlyProxyItem[] = proxies
      .map((p) => {
        const v = p.versions[0];
        if (!v) return null;
        return {
          proxy_id: p.code,
          name: p.name,
          value: v.valueIdr,
          unit: v.unit,
          source: v.source,
          year: v.year,
          region: v.region,
        };
      })
      .filter((x): x is ReadonlyProxyItem => x !== null);

    const analysis = await runTwoStageSroiAnalysis({
      extractedText: extracted.combinedText,
      fileNames: files.map((f) => f.name),
      organizationName: session.orgName,
      proxyLibrary,
      programName,
      totalInvestment: rawInv ? Number(rawInv) : undefined,
      horizonYears: rawHorizon ? Number(rawHorizon) : undefined,
      discountRatePct: rawDisc ? Number(rawDisc) : undefined,
      notes,
    });

    return NextResponse.json({
      ok: true,
      analysis,
      fileSummaries: extracted.fileSummaries,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal menganalisis dokumen dengan DeepSeek AI.";
    console.error("[api/ai-analyzer]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
