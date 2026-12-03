import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";
import {
  OBJECT_PERFORMANCE_SYSTEM_PROMPT,
  buildObjectPerformanceUserPrompt,
} from "@/app/prompts/objectPerformancePrompt";

const ObjectPerformanceSchema = z.object({
  trendStatus: z
    .enum(["MEMBAIK", "STABIL", "PERLU_PERHATIAN", "MENURUN"])
    .default("STABIL"),
  summary: z.string(),
  progressHighlights: z.array(z.string()).default([]),
  risks: z.array(z.string()).default([]),
  recommendations: z.array(z.string()).default([]),
});

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "DEEPSEEK_API_KEY belum dikonfigurasi di file .env. Tambahkan API key terlebih dahulu.",
      },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  const obj = await prisma.csrObject.findFirst({
    where: { id, orgId: session.orgId },
    include: {
      objectType: true,
      programs: { include: { program: { select: { name: true } } } },
      statusHistory: { orderBy: { changedAt: "asc" } },
      monitoringLogs: { orderBy: { recordedAt: "asc" } },
      alerts: { orderBy: { createdAt: "desc" } },
      surveyResponses: {
        include: {
          wave: { select: { name: true } },
          formVersion: { include: { formTemplate: { select: { name: true } } } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!obj) {
    return NextResponse.json(
      { error: "Objek CSR tidak ditemukan." },
      { status: 404 }
    );
  }

  const payload = {
    profile: {
      respondentCode: obj.respondentCode,
      type: obj.objectType.name,
      groupName: obj.groupName,
      region: [obj.village, obj.district, obj.regency, obj.province]
        .filter(Boolean)
        .join(", "),
      aidValueIdr: obj.aidValue,
      currentStatus: obj.status,
      healthStatus: obj.healthStatus,
      customData: JSON.parse(obj.customDataJson || "{}"),
      programs: obj.programs.map((p) => p.program.name),
    },
    monitoringHistory: obj.monitoringLogs.map((l) => ({
      date: l.recordedAt.toISOString(),
      metric: l.metricLabel,
      value: l.value,
      unit: l.unit,
      note: l.note,
    })),
    surveyHistory: obj.surveyResponses.map((r) => ({
      wave: r.wave.name,
      form: r.formVersion.formTemplate.name,
      status: r.status,
      flags: JSON.parse(r.flagsJson || "[]"),
      answers: JSON.parse(r.answersJson || "{}"),
      updatedAt: r.updatedAt.toISOString(),
    })),
    statusTimeline: obj.statusHistory.map((h) => ({
      from: h.fromStatus,
      to: h.toStatus,
      note: h.note,
      date: h.changedAt.toISOString(),
    })),
    activeAlerts: obj.alerts
      .filter((a) => !a.isResolved)
      .map((a) => ({
        severity: a.severity,
        title: a.title,
        message: a.message,
      })),
  };

  try {
    const res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        temperature: 0.2,
        max_tokens: 2048,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: OBJECT_PERFORMANCE_SYSTEM_PROMPT },
          { role: "user", content: buildObjectPerformanceUserPrompt(payload) },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: `DeepSeek API error (${res.status}): ${errText.slice(0, 200)}` },
        { status: 500 }
      );
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = json.choices?.[0]?.message?.content;
    if (!raw) {
      return NextResponse.json(
        { error: "DeepSeek tidak mengembalikan hasil analisis." },
        { status: 500 }
      );
    }

    const cleaned = raw
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    const parsed = ObjectPerformanceSchema.parse(JSON.parse(cleaned));

    return NextResponse.json({
      ok: true,
      generatedAt: new Date().toISOString(),
      performance: parsed,
    });
  } catch (err) {
    console.error("[performance-analysis]", err);
    return NextResponse.json(
      { error: "Gagal menganalisis performa penerima manfaat." },
      { status: 500 }
    );
  }
}
