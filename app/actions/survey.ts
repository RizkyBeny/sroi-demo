"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { assertPermission } from "@/app/lib/acl";
import { recordAuditLog } from "@/app/lib/auditLog";
import { emitRealtimeEvent } from "@/app/lib/realtime";
import { recalculateProgramSroi } from "@/app/lib/recalculateSroi";

interface QaFlag {
  code: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  field: string;
  message: string;
}

function detectQaFlags(
  answers: Record<string, unknown>,
  questions: Array<{ code: string; label: string; type: string; required: boolean; correctionType: string | null }>
): QaFlag[] {
  const flags: QaFlag[] = [];
  let dw = 0;
  let attr = 0;

  for (const q of questions) {
    const val = answers[q.code];
    if (q.required && (val === undefined || val === null || val === "")) {
      flags.push({
        code: "MISSING_REQUIRED",
        severity: "HIGH",
        field: q.code,
        message: `Field wajib "${q.label}" belum diisi.`,
      });
      continue;
    }

    if (q.type === "percent" && val !== undefined && val !== "") {
      const num = Number(val);
      if (Number.isNaN(num) || num < 0 || num > 100) {
        flags.push({
          code: "INVALID_PERCENT",
          severity: "HIGH",
          field: q.code,
          message: `Persentase pada "${q.label}" di luar rentang 0–100%.`,
        });
      }
      if (q.correctionType === "DEADWEIGHT") dw = num;
      if (q.correctionType === "ATTRIBUTION") attr = num;
    }
  }

  if (dw + attr >= 80) {
    flags.push({
      code: "EXTREME_CORRECTION",
      severity: "MEDIUM",
      field: "deadweight_attribution",
      message: `Kombinasi Deadweight (${dw}%) + Atribusi (${attr}%) sangat tinggi (≥ 80%).`,
    });
  }

  return flags;
}

export async function saveSurveyResponseAction(input: {
  responseId?: string;
  programId: string;
  waveId: string;
  csrObjectId: string;
  formVersionId: string;
  status: "DRAFT" | "SUBMITTED";
  answers: Record<string, unknown>;
  respondentSignature?: string;
  enumeratorSignature?: string;
  consentAccepted: boolean;
}) {
  const session = await requireSession();
  assertPermission(session, "survey:fill");

  const formVersion = await prisma.formVersion.findFirst({
    where: { id: input.formVersionId, formTemplate: { orgId: session.orgId } },
    include: { questions: true },
  });
  if (!formVersion) return { ok: false, error: "Versi form tidak ditemukan" };

  if (input.status === "SUBMITTED" && !input.consentAccepted) {
    return {
      ok: false,
      error: "Persetujuan (consent) responden wajib dicentang sebelum submit.",
    };
  }

  const flags =
    input.status === "SUBMITTED"
      ? detectQaFlags(input.answers, formVersion.questions)
      : [];

  let savedId = input.responseId;
  if (savedId) {
    await prisma.surveyResponse.update({
      where: { id: savedId },
      data: {
        status: input.status,
        answersJson: JSON.stringify(input.answers),
        respondentSignature: input.respondentSignature ?? null,
        enumeratorSignature: input.enumeratorSignature ?? null,
        consentAccepted: input.consentAccepted,
        flagsJson: JSON.stringify(flags),
        submittedAt: input.status === "SUBMITTED" ? new Date() : null,
      },
    });
  } else {
    const created = await prisma.surveyResponse.create({
      data: {
        programId: input.programId,
        waveId: input.waveId,
        csrObjectId: input.csrObjectId,
        formVersionId: input.formVersionId,
        enumeratorId: session.userId,
        status: input.status,
        answersJson: JSON.stringify(input.answers),
        respondentSignature: input.respondentSignature ?? null,
        enumeratorSignature: input.enumeratorSignature ?? null,
        consentAccepted: input.consentAccepted,
        flagsJson: JSON.stringify(flags),
        submittedAt: input.status === "SUBMITTED" ? new Date() : null,
      },
    });
    savedId = created.id;
  }

  emitRealtimeEvent({
    type: "SURVEY_UPDATED",
    orgId: session.orgId,
    programId: input.programId,
    message:
      input.status === "SUBMITTED"
        ? "Respons survei baru masuk antrean verifikasi"
        : "Draf survei disimpan",
  });

  revalidatePath("/surveys");
  revalidatePath("/surveys/review");
  revalidatePath("/dashboard");
  return { ok: true, id: savedId, flagsCount: flags.length };
}

export async function bulkImportSurveysAction(input: {
  programId: string;
  waveId: string;
  formVersionId: string;
  fileName: string;
  rows: Array<{
    respondentCode: string;
    answers: Record<string, unknown>;
  }>;
}) {
  const session = await requireSession();
  assertPermission(session, "survey:import");

  const formVersion = await prisma.formVersion.findFirst({
    where: { id: input.formVersionId, formTemplate: { orgId: session.orgId } },
    include: { questions: true },
  });
  if (!formVersion) return { ok: false, error: "Versi form tidak ditemukan" };

  const batch = await prisma.importBatch.create({
    data: {
      orgId: session.orgId,
      programId: input.programId,
      fileName: input.fileName,
      importedById: session.userId,
      totalRows: input.rows.length,
    },
  });

  let validRows = 0;
  let errorRows = 0;
  const errors: Array<{ row: number; message: string }> = [];

  for (let i = 0; i < input.rows.length; i++) {
    const r = input.rows[i];
    const obj = await prisma.csrObject.findUnique({
      where: {
        orgId_respondentCode: {
          orgId: session.orgId,
          respondentCode: r.respondentCode.trim().toUpperCase(),
        },
      },
    });
    if (!obj) {
      errorRows++;
      errors.push({
        row: i + 1,
        message: `Objek dengan kode "${r.respondentCode}" tidak ditemukan.`,
      });
      continue;
    }

    const flags = detectQaFlags(r.answers, formVersion.questions);
    await prisma.surveyResponse.create({
      data: {
        programId: input.programId,
        waveId: input.waveId,
        csrObjectId: obj.id,
        formVersionId: formVersion.id,
        enumeratorId: session.userId,
        importBatchId: batch.id,
        status: "SUBMITTED",
        answersJson: JSON.stringify(r.answers),
        consentAccepted: true,
        flagsJson: JSON.stringify(flags),
        submittedAt: new Date(),
      },
    });
    validRows++;
  }

  await prisma.importBatch.update({
    where: { id: batch.id },
    data: {
      validRows,
      errorRows,
      errorsJson: JSON.stringify(errors),
    },
  });

  emitRealtimeEvent({
    type: "SURVEY_UPDATED",
    orgId: session.orgId,
    programId: input.programId,
    message: `Import batch "${input.fileName}": ${validRows} respons masuk`,
  });

  revalidatePath("/surveys");
  revalidatePath("/surveys/review");
  return { ok: true, batchId: batch.id, validRows, errorRows, errors };
}

export async function rollbackImportBatchAction(batchId: string) {
  const session = await requireSession();
  assertPermission(session, "survey:import");

  const batch = await prisma.importBatch.findFirst({
    where: { id: batchId, orgId: session.orgId },
    include: { responses: true },
  });
  if (!batch) return { ok: false, error: "Batch tidak ditemukan" };
  if (batch.responses.some((r) => r.status === "VERIFIED")) {
    return {
      ok: false,
      error: "Batch tidak dapat di-rollback karena sebagian respons sudah diverifikasi.",
    };
  }

  await prisma.surveyResponse.deleteMany({ where: { importBatchId: batch.id } });
  await prisma.importBatch.update({
    where: { id: batch.id },
    data: { status: "ROLLED_BACK" },
  });

  revalidatePath("/surveys");
  revalidatePath("/surveys/review");
  return { ok: true };
}

export async function reviewSurveyResponseAction(input: {
  responseId: string;
  action: "VERIFY" | "REJECT" | "EDIT_VALUE";
  reason?: string;
  updatedAnswers?: Record<string, unknown>;
}) {
  const session = await requireSession();
  assertPermission(session, "survey:review");

  const resp = await prisma.surveyResponse.findFirst({
    where: {
      id: input.responseId,
      wave: { program: { orgId: session.orgId } },
    },
  });
  if (!resp) return { ok: false, error: "Respons survei tidak ditemukan" };

  if (
    (input.action === "REJECT" || input.action === "EDIT_VALUE") &&
    (!input.reason || input.reason.trim().length < 3)
  ) {
    return {
      ok: false,
      error: "Alasan wajib diisi untuk penolakan atau perubahan nilai.",
    };
  }

  const oldAnswers = JSON.parse(resp.answersJson || "{}");

  await prisma.surveyResponse.update({
    where: { id: resp.id },
    data: {
      status:
        input.action === "VERIFY"
          ? "VERIFIED"
          : input.action === "REJECT"
          ? "REJECTED"
          : resp.status,
      answersJson: input.updatedAnswers
        ? JSON.stringify(input.updatedAnswers)
        : resp.answersJson,
      flagsJson: input.action === "VERIFY" ? "[]" : resp.flagsJson,
      verifiedAt: input.action === "VERIFY" ? new Date() : resp.verifiedAt,
      reviews: {
        create: {
          reviewerId: session.userId,
          action: input.action,
          reason: input.reason ?? null,
          changesJson: input.updatedAnswers
            ? JSON.stringify({ old: oldAnswers, new: input.updatedAnswers })
            : null,
        },
      },
    },
  });

  await recordAuditLog({
    orgId: session.orgId,
    userId: session.userId,
    entityType: "SurveyResponse",
    entityId: resp.id,
    action: input.action,
    oldValue: input.updatedAnswers ? oldAnswers : { status: resp.status },
    newValue: input.updatedAnswers ?? { status: input.action },
  });

  if (input.action === "VERIFY") {
    await recalculateProgramSroi(resp.programId, resp.waveId);
  }

  revalidatePath("/surveys/review");
  revalidatePath("/dashboard");
  revalidatePath(`/programs/${resp.programId}`);
  return { ok: true };
}

export async function bulkVerifyCleanSurveysAction(programId: string) {
  const session = await requireSession();
  assertPermission(session, "survey:review");

  const candidates = await prisma.surveyResponse.findMany({
    where: {
      programId,
      status: "SUBMITTED",
      flagsJson: "[]",
      wave: { program: { orgId: session.orgId } },
    },
  });

  for (const c of candidates) {
    await prisma.surveyResponse.update({
      where: { id: c.id },
      data: {
        status: "VERIFIED",
        verifiedAt: new Date(),
        reviews: {
          create: {
            reviewerId: session.userId,
            action: "VERIFY",
            reason: "Bulk approve respons tanpa flag",
          },
        },
      },
    });
  }

  if (candidates.length > 0) {
    await recalculateProgramSroi(programId);
  }

  revalidatePath("/surveys/review");
  revalidatePath("/dashboard");
  return { ok: true, count: candidates.length };
}
