import { z } from "zod";
import type { SurveyInsights } from "@/app/lib/fullReport/surveyInsights";
import type { AdjustmentOverrides } from "@/app/lib/aiSroiExecutor";

export interface AnalysisInputs {
  /** Total penerima manfaat program yang diisi analis. */
  beneficiaryPopulation?: number;
  /** Total responden yang disurvei menurut analis. */
  respondentCount?: number;
  /** Komponen Nilai Total Investasi Program yang diisi analis. */
  investmentItems?: Array<{ label: string; value: number }>;
  /** Nilai koreksi manual (rate 0–1, Rupiah/tahun). */
  adjustmentOverrides?: AdjustmentOverrides;
}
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
  type DeterministicSroiOutput,
  type FormulationSpec,
  type ReadonlyProxyItem,
  type ReportWriterOutput,
} from "./aiSroiExecutor";

export interface TwoStageAiSroiResult {
  formulationSpec: FormulationSpec;
  sroiResult: DeterministicSroiOutput;
  writerOutput: ReportWriterOutput;
  /** Temuan survei terstruktur (Prompt A-2) untuk Full Report. Tidak ada pada analisis lama. */
  surveyInsights?: SurveyInsights;
  /** Input analis dari form (populasi & koreksi manual). Tidak ada pada analisis lama. */
  analysisInputs?: AnalysisInputs;
  guardrails: {
    numberDiffCheck: {
      passed: boolean;
      ungroundedCount: number;
      checkedCount: number;
    };
    blockedProxiesCount: number;
    hasFailedChecks: boolean;
  };
}

export async function callDeepSeekJson<T>(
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
  // Retry up to 2 times on JSON / schema validation failures (Bagian 4)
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
        "Output DeepSeek terpotong karena melebihi batas token (max_tokens: 8192). Coba ringkas dokumen atau pecah menjadi beberapa batch."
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
      const parsedJson = JSON.parse(cleaned);
      return schema.parse(parsedJson);
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Output DeepSeek gagal melewati validasi skema.");
}

export async function runTwoStageSroiAnalysis(input: {
  extractedText: string;
  fileNames: string[];
  organizationName: string;
  proxyLibrary: ReadonlyProxyItem[];
  programName?: string;
  totalInvestment?: number;
  horizonYears?: number;
  discountRatePct?: number;
  notes?: string;
}): Promise<TwoStageAiSroiResult> {
  // Stage 1: Prompt A (SROI Formulator)
  const formulatorPrompt = buildFormulatorUserPrompt({
    extractedText: input.extractedText,
    fileNames: input.fileNames,
    proxyLibrary: input.proxyLibrary,
    programName: input.programName,
    totalInvestment: input.totalInvestment,
    horizonYears: input.horizonYears,
    discountRatePct: input.discountRatePct,
    notes: input.notes,
  });

  const formulationSpec = await callDeepSeekJson(
    SROI_FORMULATOR_SYSTEM_PROMPT,
    formulatorPrompt,
    FormulationSpecSchema,
    0.1
  );

  // Stage 2: Deterministic Calculation Engine (Decimal.js — locks all numbers)
  const sroiResult = executeFormulationDeterministic(
    formulationSpec,
    input.proxyLibrary,
    {
      totalInvestmentOverride: input.totalInvestment,
      horizonYearsMax: input.horizonYears,
      discountRatePct: input.discountRatePct,
    }
  );

  // Stage 3: Prompt B (SROI Report Writer — 13 sections from locked numbers)
  const lockedPayload = {
    report_context: {
      program: formulationSpec.program_meta.title,
      organization: input.organizationName,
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
    rule_based_recommendations: formulationSpec.rule_based_recommendations,
    audit_trail: formulationSpec.audit_trail,
    sdg_map: sroiResult.sdg_map,
  };

  const writerOutput = await callDeepSeekJson(
    SROI_REPORT_WRITER_SYSTEM_PROMPT,
    buildReportWriterUserPrompt(lockedPayload),
    ReportWriterOutputSchema,
    0.15
  );

  // Stage 4: Server Guardrails (Number-Diff Checker)
  const numberDiffCheck = runNumberDiffCheck(writerOutput.sections, sroiResult);
  const checksValues = Object.values(formulationSpec.checks);
  const hasFailedChecks = checksValues.some((v) =>
    v.toLowerCase().startsWith("gagal")
  );

  return {
    formulationSpec,
    sroiResult,
    writerOutput,
    guardrails: {
      numberDiffCheck,
      blockedProxiesCount: sroiResult.data_quality.blocked_proxy_outcomes.length,
      hasFailedChecks,
    },
  };
}
