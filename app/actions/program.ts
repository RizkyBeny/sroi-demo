"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { assertPermission } from "@/app/lib/acl";
import { recordAuditLog } from "@/app/lib/auditLog";
import { emitRealtimeEvent } from "@/app/lib/realtime";

const createProgramSchema = z.object({
  name: z.string().min(3, "Nama program minimal 3 karakter"),
  code: z.string().min(2, "Kode program wajib diisi"),
  region: z.string().min(2, "Wilayah wajib diisi"),
  description: z.string().optional(),
  totalInvestment: z.coerce.number().min(0),
  seasonsPerYear: z.coerce.number().int().min(1).max(12).default(2),
  startDate: z.string().min(1),
});

export async function createProgramAction(input: {
  name: string;
  code: string;
  region: string;
  description?: string;
  totalInvestment: number;
  seasonsPerYear?: number;
  startDate: string;
}) {
  const session = await requireSession();
  assertPermission(session, "program:write");

  const parsed = createProgramSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Input tidak valid" };
  }

  try {
    const program = await prisma.program.create({
      data: {
        orgId: session.orgId,
        name: parsed.data.name,
        code: parsed.data.code.toUpperCase().trim(),
        region: parsed.data.region,
        description: parsed.data.description ?? "",
        totalInvestment: parsed.data.totalInvestment,
        seasonsPerYear: parsed.data.seasonsPerYear,
        startDate: new Date(parsed.data.startDate),
        status: "ACTIVE",
        waves: {
          create: {
            name: "Gelombang 1 (2026)",
            code: "WAVE-1",
            startDate: new Date(parsed.data.startDate),
            isActive: true,
          },
        },
        sroiModels: {
          create: {
            version: 1,
            name: "Model SROI Default v1",
            horizonYears: 5,
            discountRate: 0.1,
            benefitStartYear: 1,
            workHoursPerDay: 8,
            workWeeksPerYear: 52,
            dropOffPolicy: "CONSTANT",
            eligibilityThreshold: 1.0,
          },
        },
        stakeholderGroups: {
          create: [
            { name: "Petani", code: "PETANI", investmentAllocation: parsed.data.totalInvestment * 0.8 },
            { name: "Pedagang / Pengepul", code: "PEDAGANG", investmentAllocation: parsed.data.totalInvestment * 0.2 },
          ],
        },
      },
    });

    await recordAuditLog({
      orgId: session.orgId,
      userId: session.userId,
      entityType: "Program",
      entityId: program.id,
      action: "CREATE",
      newValue: { name: program.name, code: program.code },
    });

    emitRealtimeEvent({
      type: "OBJECT_UPDATED",
      orgId: session.orgId,
      programId: program.id,
      message: `Program baru "${program.name}" ditambahkan`,
    });

    revalidatePath("/programs");
    revalidatePath("/dashboard");
    return { ok: true, id: program.id };
  } catch (err) {
    console.error("[createProgramAction]", err);
    return { ok: false, error: "Gagal membuat program (kode mungkin sudah dipakai)." };
  }
}

const updateModelSchema = z.object({
  programId: z.string().min(1),
  horizonYears: z.coerce.number().int().min(1).max(30),
  discountRate: z.coerce.number().min(0).max(1),
  benefitStartYear: z.coerce.number().int().min(1).max(10),
  dropOffPolicy: z.enum(["CONSTANT", "LINEAR"]),
  eligibilityThreshold: z.coerce.number().min(0),
  includeSubmitted: z.boolean(),
  includeSupporting: z.boolean(),
  extrapolateToActive: z.boolean(),
});

export async function updateSroiModelAction(input: z.infer<typeof updateModelSchema>) {
  const session = await requireSession();
  assertPermission(session, "sroi:calculate");

  const parsed = updateModelSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Parameter tidak valid" };
  }

  const program = await prisma.program.findFirst({
    where: { id: parsed.data.programId, orgId: session.orgId },
    include: { sroiModels: { orderBy: { version: "desc" }, take: 1 } },
  });
  if (!program) {
    return { ok: false, error: "Program tidak ditemukan" };
  }

  const nextVersion = (program.sroiModels[0]?.version ?? 0) + 1;
  const created = await prisma.sroiModel.create({
    data: {
      programId: program.id,
      version: nextVersion,
      name: `Model SROI v${nextVersion}`,
      horizonYears: parsed.data.horizonYears,
      discountRate: parsed.data.discountRate,
      benefitStartYear: parsed.data.benefitStartYear,
      dropOffPolicy: parsed.data.dropOffPolicy,
      eligibilityThreshold: parsed.data.eligibilityThreshold,
      includeSubmitted: parsed.data.includeSubmitted,
      includeSupporting: parsed.data.includeSupporting,
      extrapolateToActive: parsed.data.extrapolateToActive,
    },
  });

  await recordAuditLog({
    orgId: session.orgId,
    userId: session.userId,
    entityType: "SroiModel",
    entityId: created.id,
    action: "CREATE_VERSION",
    newValue: parsed.data,
  });

  revalidatePath(`/programs/${program.id}`);
  return { ok: true, modelId: created.id };
}
