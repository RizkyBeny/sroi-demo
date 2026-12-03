import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/app/lib/auth";
import { prisma } from "@/app/lib/prisma";
import { extractDocumentsText } from "@/app/lib/aiDocExtractor";
import {
  SROI_FORMULATOR_SYSTEM_PROMPT,
  buildFormulatorUserPrompt,
} from "@/app/prompts/sroiFormulatorPrompt";
import {
  SROI_REPORT_WRITER_SYSTEM_PROMPT,
  buildReportWriterUserPrompt,
} from "@/app/prompts/sroiReportWriterPrompt";
import {
  FormulationSpecSchema,
  ReportWriterOutputSchema,
  executeFormulationDeterministic,
  runNumberDiffCheck,
  type ReadonlyProxyItem,
} from "@/app/lib/aiSroiExecutor";
import { z } from "zod";

async function callDeepSeekWithRetry<T>(
  systemPrompt: string,
  userPrompt: string,
  schema: z.ZodType<T>,
  temperature = 0.1
): Promise<T> {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "DEEPSEEK_API_KEY belum dikonfigurasi di file .env. Silakan tambahkan API key DeepSeek terlebih dahulu."
    );
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        temperature,
        max_tokens: 8192,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(
        `DeepSeek API error (${response.status}): ${errText.slice(0, 300)}`
      );
    }

    const payload = (await response.json()) as {
      choices?: Array<{
        finish_reason?: string;
        message?: { content?: string };
      }>;
    };
    const choice = payload.choices?.[0];
    if (choice?.finish_reason === "length") {
      lastError = new Error(
        "Output DeepSeek terpotong karena melebihi batas token (max_tokens: 8192)."
      );
      continue;
    }

    const rawContent = choice?.message?.content;
    if (!rawContent) {
      lastError = new Error("DeepSeek API tidak mengembalikan konten JSON.");
      continue;
    }

    try {
      const cleaned = rawContent
        .trim()
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```$/i, "")
        .trim();
      return schema.parse(JSON.parse(cleaned));
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Output DeepSeek gagal melewati validasi skema.");
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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

  const totalInvestment = rawInv ? Number(rawInv) : undefined;
  const horizonYears = rawHorizon ? Number(rawHorizon) : undefined;
  const discountRatePct = rawDisc ? Number(rawDisc) : undefined;

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
      };

      try {
        // Stage 1: Document Extraction
        send({
          type: "progress",
          stage: "extracting",
          percent: 15,
          label: `Mengekstrak ${files.length} dokumen survei...`,
        });

        const extracted = await extractDocumentsText(files);
        if (!extracted.combinedText.trim()) {
          send({
            type: "error",
            error: "Dokumen tidak mengandung teks yang dapat dibaca.",
          });
          controller.close();
          return;
        }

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

        // Stage 2: Prompt A (SROI Formulator)
        send({
          type: "progress",
          stage: "formulating",
          percent: 40,
          label:
            "Prompt A (Formulator): Memetakan pemangku kepentingan, outcome & koreksi...",
        });

        const formulationSpec = await callDeepSeekWithRetry(
          SROI_FORMULATOR_SYSTEM_PROMPT,
          buildFormulatorUserPrompt({
            extractedText: extracted.combinedText,
            fileNames: files.map((f) => f.name),
            proxyLibrary,
            programName,
            totalInvestment,
            horizonYears,
            discountRatePct,
            notes,
          }),
          FormulationSpecSchema,
          0.1
        );

        // Stage 3: Deterministic Calculation Engine
        send({
          type: "progress",
          stage: "calculating",
          percent: 65,
          label:
            "Mesin Deterministik: Menghitung PV Manfaat, Rasio SROI & Sensitivitas 3,5%...",
        });

        const sroiResult = executeFormulationDeterministic(
          formulationSpec,
          proxyLibrary,
          {
            totalInvestmentOverride: totalInvestment,
            horizonYearsMax: horizonYears,
            discountRatePct,
          }
        );

        // Stage 4: Prompt B (13-Section Report Writer)
        send({
          type: "progress",
          stage: "writing",
          percent: 82,
          label:
            "Prompt B (Report Writer): Menyusun 13 bagian laporan SROI resmi...",
        });

        const lockedPayload = {
          report_context: {
            program: formulationSpec.program_meta.title,
            organization: session.orgName,
            evaluation_type: formulationSpec.scope.evaluation_type,
            period: formulationSpec.scope.period,
            language: "id",
            generated_at: new Date().toISOString(),
          },
          sroi_result: sroiResult,
          formulation_spec: formulationSpec,
          data_quality: sroiResult.data_quality,
          sensitivity: sroiResult.sensitivity,
          verdict: sroiResult.verdict,
          rule_based_recommendations:
            formulationSpec.rule_based_recommendations,
          audit_trail: formulationSpec.audit_trail,
          sdg_map: sroiResult.sdg_map,
        };

        const writerOutput = await callDeepSeekWithRetry(
          SROI_REPORT_WRITER_SYSTEM_PROMPT,
          buildReportWriterUserPrompt(lockedPayload),
          ReportWriterOutputSchema,
          0.15
        );

        // Stage 5: Guardrails
        send({
          type: "progress",
          stage: "guardrails",
          percent: 96,
          label:
            "Server Guardrails: Menjalankan Number-Diff Checker & Gerbang Proxy...",
        });

        const numberDiffCheck = runNumberDiffCheck(
          writerOutput.sections,
          sroiResult
        );
        const hasFailedChecks = Object.values(formulationSpec.checks).some(
          (v) => v.toLowerCase().startsWith("gagal")
        );

        send({
          type: "done",
          ok: true,
          analysis: {
            formulationSpec,
            sroiResult,
            writerOutput,
            guardrails: {
              numberDiffCheck,
              blockedProxiesCount:
                sroiResult.data_quality.blocked_proxy_outcomes.length,
              hasFailedChecks,
            },
          },
          fileSummaries: extracted.fileSummaries,
        });
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Gagal menganalisis dokumen dengan DeepSeek AI.";
        console.error("[api/ai-analyzer]", err);
        send({ type: "error", error: message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
