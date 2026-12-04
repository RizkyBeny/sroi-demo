"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { assertPermission } from "@/app/lib/acl";
import { recordAuditLog } from "@/app/lib/auditLog";

const stakeholderSchema = z.object({
  programId: z.string().min(1),
  name: z.string().min(2, "Nama stakeholder wajib diisi"),
  code: z.string().min(2, "Kode stakeholder wajib diisi"),
  category: z.enum(["DIRECT", "INDIRECT", "FACILITATOR"]).default("DIRECT"),
  pic: z.string().optional(),
  investmentAllocation: z.coerce.number().min(0).default(0),
  description: z.string().optional(),
});

export async function createStakeholderGroupAction(
  input: z.input<typeof stakeholderSchema>
) {
  const session = await requireSession();
  assertPermission(session, "program:write");

  const parsed = stakeholderSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Data stakeholder tidak valid",
    };
  }

  const program = await prisma.program.findFirst({
    where: { id: parsed.data.programId, orgId: session.orgId },
  });
  if (!program) return { ok: false, error: "Program tidak ditemukan" };

  const created = await prisma.stakeholderGroup.create({
    data: {
      programId: program.id,
      name: parsed.data.name.trim(),
      code: parsed.data.code.trim().toUpperCase(),
      category: parsed.data.category,
      pic: parsed.data.pic?.trim() || null,
      investmentAllocation: parsed.data.investmentAllocation,
      description: parsed.data.description?.trim() || null,
    },
  });

  await recordAuditLog({
    orgId: session.orgId,
    userId: session.userId,
    entityType: "StakeholderGroup",
    entityId: created.id,
    action: "CREATE",
    newValue: { name: created.name, category: created.category },
  });

  revalidatePath(`/programs/${program.id}`);
  return { ok: true, id: created.id };
}

const impactItemSchema = z.object({
  id: z.string().optional(),
  programId: z.string().min(1),
  stakeholderGroupId: z.string().min(1),
  roleInProgram: z.string().min(2, "Peran dalam program wajib diisi"),
  impactDescription: z.string().min(2, "Deskripsi dampak wajib diisi"),
  approach: z.string().optional(),
  monetizationType: z.enum(["MONETIZED", "NON_MONETIZED"]).default("MONETIZED"),
  monetizationFormula: z.string().optional(),
  informationSource: z.string().default("Wawancara"),
  beforeValue: z.coerce.number().default(0),
  afterValue: z.coerce.number().default(0),
  grossOutcome: z.coerce.number().default(0),
  deadweightPct: z.coerce.number().min(0).max(100).default(0),
  attributionPct: z.coerce.number().min(0).max(100).default(0),
  displacementIdr: z.coerce.number().min(0).default(0),
});

export async function upsertProgramImpactItemAction(
  input: z.input<typeof impactItemSchema>
) {
  const session = await requireSession();
  assertPermission(session, "program:write");

  const parsed = impactItemSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Data dampak tidak valid",
    };
  }

  const program = await prisma.program.findFirst({
    where: { id: parsed.data.programId, orgId: session.orgId },
  });
  if (!program) return { ok: false, error: "Program tidak ditemukan" };

  // Compute grossOutcome automatically if before/after provided and grossOutcome is 0
  const computedGross =
    parsed.data.monetizationType === "NON_MONETIZED"
      ? 0
      : parsed.data.grossOutcome > 0
        ? parsed.data.grossOutcome
        : Math.max(0, parsed.data.afterValue - parsed.data.beforeValue);

  if (parsed.data.id) {
    await prisma.programImpactItem.update({
      where: { id: parsed.data.id },
      data: {
        stakeholderGroupId: parsed.data.stakeholderGroupId,
        roleInProgram: parsed.data.roleInProgram.trim(),
        impactDescription: parsed.data.impactDescription.trim(),
        approach: parsed.data.approach?.trim() || null,
        monetizationType: parsed.data.monetizationType,
        monetizationFormula: parsed.data.monetizationFormula?.trim() || null,
        informationSource: parsed.data.informationSource.trim() || "Wawancara",
        beforeValue: parsed.data.beforeValue,
        afterValue: parsed.data.afterValue,
        grossOutcome: computedGross,
        deadweightPct: parsed.data.deadweightPct,
        attributionPct: parsed.data.attributionPct,
        displacementIdr: parsed.data.displacementIdr,
      },
    });
  } else {
    await prisma.programImpactItem.create({
      data: {
        programId: program.id,
        stakeholderGroupId: parsed.data.stakeholderGroupId,
        roleInProgram: parsed.data.roleInProgram.trim(),
        impactDescription: parsed.data.impactDescription.trim(),
        approach: parsed.data.approach?.trim() || null,
        monetizationType: parsed.data.monetizationType,
        monetizationFormula: parsed.data.monetizationFormula?.trim() || null,
        informationSource: parsed.data.informationSource.trim() || "Wawancara",
        beforeValue: parsed.data.beforeValue,
        afterValue: parsed.data.afterValue,
        grossOutcome: computedGross,
        deadweightPct: parsed.data.deadweightPct,
        attributionPct: parsed.data.attributionPct,
        displacementIdr: parsed.data.displacementIdr,
      },
    });
  }

  await recordAuditLog({
    orgId: session.orgId,
    userId: session.userId,
    entityType: "ProgramImpactItem",
    entityId: parsed.data.id ?? program.id,
    action: parsed.data.id ? "UPDATE" : "CREATE",
    newValue: {
      impactDescription: parsed.data.impactDescription,
      monetizationType: parsed.data.monetizationType,
      grossOutcome: computedGross,
    },
  });

  revalidatePath(`/programs/${program.id}`);
  return { ok: true };
}

export async function deleteProgramImpactItemAction(
  id: string,
  programId: string
) {
  const session = await requireSession();
  assertPermission(session, "program:write");

  await prisma.programImpactItem.deleteMany({
    where: { id, programId, program: { orgId: session.orgId } },
  });

  revalidatePath(`/programs/${programId}`);
  return { ok: true };
}
