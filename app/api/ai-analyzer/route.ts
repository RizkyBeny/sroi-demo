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
import { callDeepSeekJson } from "@/app/lib/deepseekSroi";
import { applyAnalysisInputs, hasAnalysisInputs, parseAnalysisInputs } from "@/app/lib/analysisInputs";
import { sampleCoverageForPrompt } from "@/app/lib/reportExport/sampleCoverage";
import { SurveyInsightsSchema } from "@/app/lib/fullReport/surveyInsights";
import {
  SROI_SURVEY_INSIGHT_SYSTEM_PROMPT,
  buildSurveyInsightUserPrompt,
} from "@/app/prompts/sroiSurveyInsightPrompt";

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

  const parsedInputs = parseAnalysisInputs(formData);
  if ("error" in parsedInputs) {
    return NextResponse.json({ error: parsedInputs.error }, { status: 400 });
  }
  const analysisInputs = parsedInputs.inputs;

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

        const rawFormulationSpec = await callDeepSeekJson(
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
            beneficiaryPopulation: analysisInputs.beneficiaryPopulation,
            respondentCount: analysisInputs.respondentCount,
          }),
          FormulationSpecSchema,
          0.1
        );
        // Koreksi manual & populasi dari form dikunci ke spesifikasi agar laporan,
        // Prompt B, dan mesin hitung memakai nilai yang sama.
        const formulationSpec = applyAnalysisInputs(rawFormulationSpec, analysisInputs);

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
            adjustmentOverrides: analysisInputs.adjustmentOverrides,
            investmentItems: analysisInputs.investmentItems,
          }
        );

        // Stage 4: Prompt B (13-Section Report Writer)
        send({
          type: "progress",
          stage: "writing",
          percent: 82,
          label:
            "Prompt B (Report Writer) & A-2 (Temuan Survei): Menyusun laporan dan temuan sebelum/sesudah...",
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
          sample_coverage: sampleCoverageForPrompt(formulationSpec, analysisInputs),
        };

        // Prompt A-2 (Survey Insight Extractor) berjalan paralel dengan Prompt B.
        // Non-blocking: bila gagal, analisis MVP tetap selesai tanpa surveyInsights.
        const surveyInsightsPromise = callDeepSeekJson(
          SROI_SURVEY_INSIGHT_SYSTEM_PROMPT,
          buildSurveyInsightUserPrompt({
            extractedText: extracted.combinedText,
            programTitle: formulationSpec.program_meta.title,
            respondentCount: formulationSpec.program_meta.respondent_count,
            stakeholders: formulationSpec.stakeholders.map((s) => ({
              id: s.id,
              name: s.name,
              n_population: s.n_population,
              n_consulted: s.n_consulted,
            })),
            outcomes: formulationSpec.outcomes.map((o) => ({
              id: o.id,
              stakeholder_id: o.stakeholder_id,
              indicator: o.indicator,
              pillar: o.pillar,
            })),
          }),
          SurveyInsightsSchema,
          0.1
        ).catch((err) => {
          console.error("[api/ai-analyzer] survey insights gagal", err);
          return null;
        });

        const [writerOutput, surveyInsights] = await Promise.all([
          callDeepSeekJson(
            SROI_REPORT_WRITER_SYSTEM_PROMPT,
            buildReportWriterUserPrompt(lockedPayload),
            ReportWriterOutputSchema,
            0.15
          ),
          surveyInsightsPromise,
        ]);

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
            ...(surveyInsights ? { surveyInsights } : {}),
            ...(hasAnalysisInputs(analysisInputs) ? { analysisInputs } : {}),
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
