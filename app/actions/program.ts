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
  memberObjectIds: z.array(z.string()).optional().default([]),
});

export async function createProgramAction(
  input: z.input<typeof createProgramSchema>
) {
  const session = await requireSession();
  assertPermission(session, "program:write");

  const parsed = createProgramSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Input tidak valid" };
  }

  try {
    const selectedObjects =
      parsed.data.memberObjectIds.length > 0
        ? await prisma.csrObject.findMany({
            where: {
              orgId: session.orgId,
              id: { in: parsed.data.memberObjectIds },
            },
            select: { id: true, aidValue: true },
          })
        : [];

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
        csrObjects:
          selectedObjects.length > 0
            ? {
                create: selectedObjects.map((o) => ({
                  csrObjectId: o.id,
                  aidValue: o.aidValue,
                })),
              }
            : undefined,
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

const assignObjectSchema = z.object({
  programId: z.string().min(1),
  csrObjectId: z.string().min(1),
  aidValue: z.coerce.number().min(0, "Nilai bantuan tidak boleh negatif").default(0),
});

export async function assignObjectToProgramAction(
  input: z.input<typeof assignObjectSchema>
) {
  const session = await requireSession();
  if (
    !session.role ||
    (session.role !== "ADMIN" && session.role !== "CSR_MANAGER")
  ) {
    assertPermission(session, "object:write");
  }

  const parsed = assignObjectSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Data penautan tidak valid",
    };
  }

  const [program, csrObject] = await Promise.all([
    prisma.program.findFirst({
      where: { id: parsed.data.programId, orgId: session.orgId },
    }),
    prisma.csrObject.findFirst({
      where: { id: parsed.data.csrObjectId, orgId: session.orgId },
    }),
  ]);
  if (!program || !csrObject) {
    return { ok: false, error: "Program atau anggota tidak ditemukan" };
  }

  const existingLink = await prisma.csrObjectProgram.findFirst({
    where: {
      programId: program.id,
      csrObjectId: csrObject.id,
    },
  });

  if (existingLink) {
    await prisma.csrObjectProgram.update({
      where: { id: existingLink.id },
      data: { aidValue: parsed.data.aidValue },
    });
  } else {
    await prisma.csrObjectProgram.create({
      data: {
        programId: program.id,
        csrObjectId: csrObject.id,
        aidValue: parsed.data.aidValue,
      },
    });
  }

  // Update CsrObject.aidValue to total across its programs if higher or newly linked
  const allLinks = await prisma.csrObjectProgram.findMany({
    where: { csrObjectId: csrObject.id },
  });
  const totalAid = allLinks.reduce((sum, l) => sum + l.aidValue, 0);
  await prisma.csrObject.update({
    where: { id: csrObject.id },
    data: { aidValue: totalAid },
  });

  await recordAuditLog({
    orgId: session.orgId,
    userId: session.userId,
    entityType: "CsrObjectProgram",
    entityId: `${program.id}:${csrObject.id}`,
    action: existingLink ? "UPDATE_AID_LINK" : "ASSIGN_TO_PROGRAM",
    newValue: {
      programName: program.name,
      objectName: csrObject.name,
      aidValue: parsed.data.aidValue,
    },
  });

  revalidatePath(`/programs/${program.id}`);
  revalidatePath(`/objects/${csrObject.id}`);
  revalidatePath("/objects");
  revalidatePath("/programs");
  revalidatePath("/dashboard");
  return { ok: true };
}

const createWaveSchema = z.object({
  programId: z.string().min(1),
  name: z.string().min(2, "Nama periode wajib diisi"),
  code: z.string().min(2, "Kode periode wajib diisi"),
  startDate: z.string().min(1),
  endDate: z.string().optional(),
  isActive: z.boolean().default(true),
});

export async function createWaveAction(
  input: z.input<typeof createWaveSchema>
) {
  const session = await requireSession();
  assertPermission(session, "program:write");

  const parsed = createWaveSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Data periode tidak valid",
    };
  }

  const program = await prisma.program.findFirst({
    where: { id: parsed.data.programId, orgId: session.orgId },
  });
  if (!program) return { ok: false, error: "Program tidak ditemukan" };

  const code = parsed.data.code.trim().toUpperCase();
  const duplicate = await prisma.wave.findFirst({
    where: { programId: program.id, code },
  });
  if (duplicate) {
    return { ok: false, error: `Kode periode "${code}" sudah ada pada program ini.` };
  }

  const wave = await prisma.wave.create({
    data: {
      programId: program.id,
      name: parsed.data.name.trim(),
      code,
      startDate: new Date(parsed.data.startDate),
      endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
      isActive: parsed.data.isActive,
    },
  });

  await recordAuditLog({
    orgId: session.orgId,
    userId: session.userId,
    entityType: "Wave",
    entityId: wave.id,
    action: "CREATE",
    newValue: { programId: program.id, name: wave.name, code: wave.code },
  });

  revalidatePath(`/programs/${program.id}`);
  revalidatePath("/surveys");
  return { ok: true, waveId: wave.id };
}

const updateProgramSchema = z.object({
  programId: z.string().min(1),
  name: z.string().min(3, "Nama program minimal 3 karakter"),
  description: z.string().optional(),
  region: z.string().min(2, "Wilayah wajib diisi"),
  startDate: z.string().min(1),
  endDate: z.string().optional(),
  totalInvestment: z.coerce.number().min(0),
  status: z.enum(["DRAFT", "ACTIVE", "COMPLETED", "ARCHIVED"]),
  seasonsPerYear: z.coerce.number().int().min(1).max(12),
});

export async function updateProgramAction(
  input: z.input<typeof updateProgramSchema>
) {
  const session = await requireSession();
  assertPermission(session, "program:write");

  const parsed = updateProgramSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Data program tidak valid",
    };
  }

  const existing = await prisma.program.findFirst({
    where: { id: parsed.data.programId, orgId: session.orgId },
  });
  if (!existing) return { ok: false, error: "Program tidak ditemukan" };

  await prisma.program.update({
    where: { id: existing.id },
    data: {
      name: parsed.data.name.trim(),
      description: parsed.data.description?.trim() || null,
      region: parsed.data.region.trim(),
      startDate: new Date(parsed.data.startDate),
      endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
      totalInvestment: parsed.data.totalInvestment,
      status: parsed.data.status,
      seasonsPerYear: parsed.data.seasonsPerYear,
    },
  });

  await recordAuditLog({
    orgId: session.orgId,
    userId: session.userId,
    entityType: "Program",
    entityId: existing.id,
    action: "UPDATE",
    oldValue: {
      name: existing.name,
      totalInvestment: existing.totalInvestment,
      status: existing.status,
    },
    newValue: {
      name: parsed.data.name,
      totalInvestment: parsed.data.totalInvestment,
      status: parsed.data.status,
    },
  });

  revalidatePath(`/programs/${existing.id}`);
  revalidatePath("/programs");
  revalidatePath("/dashboard");
  return { ok: true };
}
