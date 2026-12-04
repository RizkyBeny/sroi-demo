import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/app/lib/auth";
import {
  OCR_SURVEY_PARSER_SYSTEM_PROMPT,
  OcrParsedSurveySchema,
  buildOcrParserUserPrompt,
} from "@/app/prompts/ocrSurveyParserPrompt";

const requestSchema = z.object({
  rawOcrText: z.string().min(10, "Teks OCR terlalu pendek atau kosong."),
  fileName: z.string().default("formulir-foto.jpg"),
});

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "Sesi login diperlukan" },
      { status: 401 }
    );
  }

  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "DEEPSEEK_API_KEY belum dikonfigurasi di file .env untuk merapikan hasil OCR.",
      },
      { status: 500 }
    );
  }

  try {
    const body = await request.json();
    const parsedReq = requestSchema.safeParse(body);
    if (!parsedReq.success) {
      return NextResponse.json(
        {
          ok: false,
          error:
            parsedReq.error.issues[0]?.message ?? "Payload OCR tidak valid.",
        },
        { status: 400 }
      );
    }

    const response = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        temperature: 0.1,
        max_tokens: 4096,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: OCR_SURVEY_PARSER_SYSTEM_PROMPT },
          {
            role: "user",
            content: buildOcrParserUserPrompt(
              parsedReq.data.rawOcrText,
              parsedReq.data.fileName
            ),
          },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return NextResponse.json(
        {
          ok: false,
          error: `DeepSeek API error (${response.status}): ${errText.slice(0, 240)}`,
        },
        { status: 502 }
      );
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = payload.choices?.[0]?.message?.content ?? "{}";
    const jsonObj = JSON.parse(rawContent);
    const validated = OcrParsedSurveySchema.safeParse(jsonObj);

    if (!validated.success) {
      return NextResponse.json(
        {
          ok: false,
          error: "Format JSON hasil parsing DeepSeek tidak sesuai skema.",
        },
        { status: 422 }
      );
    }

    return NextResponse.json({ ok: true, parsed: validated.data });
  } catch (err) {
    console.error("[/api/ai-analyzer/ocr-parse]", err);
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Gagal memparsing hasil OCR dengan DeepSeek.",
      },
      { status: 500 }
    );
  }
}
