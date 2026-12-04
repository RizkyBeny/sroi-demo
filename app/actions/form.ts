"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { assertPermission } from "@/app/lib/acl";
import { recordAuditLog } from "@/app/lib/auditLog";

const createTemplateSchema = z.object({
  name: z.string().min(3),
  code: z.string().min(2),
  description: z.string().optional(),
  targetRole: z.enum(["SURVEY", "MONITORING"]).default("SURVEY"),
  cloneFromTemplateId: z.string().optional(),
});

export async function createFormTemplateAction(
  input: z.infer<typeof createTemplateSchema>
) {
  const session = await requireSession();
  assertPermission(session, "form:write");

  const parsed = createTemplateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Input tidak valid" };
  }

  try {
    let initialSections = JSON.stringify([
      { id: "sec_1", title: "Bagian 1 — Informasi & Dampak", order: 1 },
    ]);
    let sourceQuestions: Array<{
      sectionId: string;
      order: number;
      code: string;
      label: string;
      helpText: string | null;
      type: string;
      required: boolean;
      pillar: string | null;
      sroiRole: string | null;
      correctionType: string | null;
      stakeholderCode: string | null;
      unit: string | null;
      valuationMethod: string | null;
      proxyCode: string | null;
      includeInSroi: boolean;
    }> = [];

    if (parsed.data.cloneFromTemplateId) {
      const source = await prisma.formTemplate.findFirst({
        where: { id: parsed.data.cloneFromTemplateId, orgId: session.orgId },
        include: {
          versions: {
            orderBy: { version: "desc" },
            take: 1,
            include: { questions: true },
          },
        },
      });
      if (source?.versions[0]) {
        initialSections = source.versions[0].sectionsJson;
        sourceQuestions = source.versions[0].questions;
      }
    }

    const template = await prisma.formTemplate.create({
      data: {
        orgId: session.orgId,
        name: parsed.data.name,
        code: parsed.data.code.toUpperCase().trim(),
        description: parsed.data.description ?? "",
        targetRole: parsed.data.targetRole,
        versions: {
          create: {
            version: 1,
            status: "DRAFT",
            sectionsJson: initialSections,
            questions: {
              create: sourceQuestions.map((q) => ({
                sectionId: q.sectionId,
                order: q.order,
                code: q.code,
                label: q.label,
                helpText: q.helpText,
                type: q.type,
                required: q.required,
                pillar: q.pillar,
                sroiRole: q.sroiRole,
                correctionType: q.correctionType,
                stakeholderCode: q.stakeholderCode,
                unit: q.unit,
                valuationMethod: q.valuationMethod,
                proxyCode: q.proxyCode,
                includeInSroi: q.includeInSroi,
              })),
            },
          },
        },
      },
    });

    await recordAuditLog({
      orgId: session.orgId,
      userId: session.userId,
      entityType: "FormTemplate",
      entityId: template.id,
      action: "CREATE",
      newValue: { name: template.name, code: template.code },
    });

    revalidatePath("/forms");
    return { ok: true, id: template.id };
  } catch {
    return { ok: false, error: "Gagal membuat template form (kode mungkin duplikat)." };
  }
}

export async function addSectionToVersionAction(input: {
  formVersionId: string;
  title: string;
}) {
  const session = await requireSession();
  assertPermission(session, "form:write");

  const title = input.title.trim();
  if (title.length < 2) {
    return { ok: false, error: "Nama kategori/section minimal 2 karakter." };
  }

  const version = await prisma.formVersion.findFirst({
    where: { id: input.formVersionId, formTemplate: { orgId: session.orgId } },
  });
  if (!version) return { ok: false, error: "Versi form tidak ditemukan" };
  if (version.status !== "DRAFT") {
    return {
      ok: false,
      error: "Versi Published tidak dapat diubah. Silakan clone menjadi Draft.",
    };
  }

  const sections = JSON.parse(version.sectionsJson || "[]") as Array<{
    id: string;
    title: string;
    order: number;
  }>;
  const nextOrder = sections.length + 1;
  const newSection = {
    id: `sec_${Date.now()}`,
    title,
    order: nextOrder,
  };

  await prisma.formVersion.update({
    where: { id: version.id },
    data: {
      sectionsJson: JSON.stringify([...sections, newSection]),
    },
  });

  revalidatePath(`/forms/${version.formTemplateId}`);
  return { ok: true, section: newSection };
}

export async function addQuestionToVersionAction(input: {
  formVersionId: string;
  sectionId: string;
  code: string;
  label: string;
  helpText?: string;
  type: string;
  options?: string[];
  optionsJson?: string;
  required: boolean;
  pillar?: string;
  sroiRole?: string;
  correctionType?: string;
  stakeholderCode?: string;
  unit?: string;
  valuationMethod?: string;
  proxyCode?: string;
}) {
  const session = await requireSession();
  assertPermission(session, "form:write");

  const version = await prisma.formVersion.findFirst({
    where: { id: input.formVersionId, formTemplate: { orgId: session.orgId } },
    include: { questions: true },
  });
  if (!version) return { ok: false, error: "Versi form tidak ditemukan" };
  if (version.status !== "DRAFT") {
    return {
      ok: false,
      error: "Versi yang sudah dipublikasikan tidak dapat diubah. Silakan clone menjadi versi baru.",
    };
  }

  try {
    await prisma.formQuestion.create({
      data: {
        formVersionId: version.id,
        sectionId: input.sectionId,
        order: version.questions.length + 1,
        code: input.code.trim().toLowerCase().replace(/\s+/g, "_"),
        label: input.label,
        helpText: input.helpText?.trim() || null,
        type: input.type,
        optionsJson:
          input.optionsJson ??
          (input.options && input.options.length > 0
            ? JSON.stringify(input.options)
            : null),
        required: input.required,
        pillar: input.pillar || null,
        sroiRole: input.sroiRole || null,
        correctionType: input.correctionType || null,
        stakeholderCode: input.stakeholderCode || null,
        unit: input.unit || null,
        valuationMethod: input.valuationMethod || "DIRECT_IDR",
        proxyCode: input.proxyCode || null,
        includeInSroi: input.sroiRole !== "SUPPORTING",
      },
    });

    revalidatePath(`/forms/${version.formTemplateId}`);
    return { ok: true };
  } catch {
    return { ok: false, error: "Kode pertanyaan duplikat atau tidak valid." };
  }
}

export async function deleteQuestionAction(questionId: string) {
  const session = await requireSession();
  assertPermission(session, "form:write");

  const q = await prisma.formQuestion.findFirst({
    where: { id: questionId, formVersion: { formTemplate: { orgId: session.orgId } } },
    include: { formVersion: true },
  });
  if (!q) return { ok: false, error: "Pertanyaan tidak ditemukan" };
  if (q.formVersion.status !== "DRAFT") {
    return { ok: false, error: "Versi Published tidak dapat diubah." };
  }

  await prisma.formQuestion.delete({ where: { id: q.id } });
  revalidatePath(`/forms/${q.formVersion.formTemplateId}`);
  return { ok: true };
}

export async function publishFormVersionAction(formVersionId: string) {
  const session = await requireSession();
  assertPermission(session, "form:write");

  const version = await prisma.formVersion.findFirst({
    where: { id: formVersionId, formTemplate: { orgId: session.orgId } },
  });
  if (!version) return { ok: false, error: "Versi form tidak ditemukan" };

  await prisma.formVersion.update({
    where: { id: version.id },
    data: { status: "PUBLISHED", publishedAt: new Date() },
  });

  await recordAuditLog({
    orgId: session.orgId,
    userId: session.userId,
    entityType: "FormVersion",
    entityId: version.id,
    action: "PUBLISH",
  });

  revalidatePath(`/forms/${version.formTemplateId}`);
  revalidatePath("/forms");
  return { ok: true };
}

export async function cloneFormVersionAction(formTemplateId: string) {
  const session = await requireSession();
  assertPermission(session, "form:write");

  const template = await prisma.formTemplate.findFirst({
    where: { id: formTemplateId, orgId: session.orgId },
    include: {
      versions: { orderBy: { version: "desc" }, take: 1, include: { questions: true } },
    },
  });
  if (!template || !template.versions[0]) {
    return { ok: false, error: "Template tidak ditemukan" };
  }

  const latest = template.versions[0];
  const nextVersion = latest.version + 1;

  await prisma.formVersion.create({
    data: {
      formTemplateId: template.id,
      version: nextVersion,
      status: "DRAFT",
      sectionsJson: latest.sectionsJson,
      questions: {
        create: latest.questions.map((q) => ({
          sectionId: q.sectionId,
          order: q.order,
          code: q.code,
          label: q.label,
          helpText: q.helpText,
          type: q.type,
          required: q.required,
          optionsJson: q.optionsJson,
          validationJson: q.validationJson,
          conditionalJson: q.conditionalJson,
          pillar: q.pillar,
          sroiRole: q.sroiRole,
          correctionType: q.correctionType,
          stakeholderCode: q.stakeholderCode,
          unit: q.unit,
          valuationMethod: q.valuationMethod,
          proxyCode: q.proxyCode,
          sdgTagsJson: q.sdgTagsJson,
          includeInSroi: q.includeInSroi,
        })),
      },
    },
  });

  revalidatePath(`/forms/${template.id}`);
  return { ok: true, version: nextVersion };
}
