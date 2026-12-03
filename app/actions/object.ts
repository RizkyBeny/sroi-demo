"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { assertPermission } from "@/app/lib/acl";
import { recordAuditLog } from "@/app/lib/auditLog";
import { emitRealtimeEvent } from "@/app/lib/realtime";

const createObjectSchema = z.object({
  objectTypeId: z.string().min(1),
  programId: z.string().optional(),
  respondentCode: z.string().min(2, "Nomor responden wajib diisi"),
  name: z.string().min(2, "Nama objek wajib diisi"),
  groupName: z.string().optional(),
  village: z.string().optional(),
  district: z.string().optional(),
  regency: z.string().optional(),
  province: z.string().optional(),
  phone: z.string().optional(),
  aidValue: z.coerce.number().min(0).default(0),
});

export async function createCsrObjectAction(
  input: z.infer<typeof createObjectSchema>
) {
  const session = await requireSession();
  assertPermission(session, "object:write");

  const parsed = createObjectSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Data objek tidak valid",
    };
  }

  try {
    const obj = await prisma.csrObject.create({
      data: {
        orgId: session.orgId,
        objectTypeId: parsed.data.objectTypeId,
        respondentCode: parsed.data.respondentCode.trim().toUpperCase(),
        name: parsed.data.name.trim(),
        groupName: parsed.data.groupName || null,
        village: parsed.data.village || null,
        district: parsed.data.district || null,
        regency: parsed.data.regency || null,
        province: parsed.data.province || null,
        phone: parsed.data.phone || null,
        aidValue: parsed.data.aidValue,
        status: "TERDAFTAR",
        consentGiven: true,
        consentAt: new Date(),
        programs: parsed.data.programId
          ? {
              create: {
                programId: parsed.data.programId,
                aidValue: parsed.data.aidValue,
              },
            }
          : undefined,
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: "TERDAFTAR",
            note: "Pendaftaran objek baru",
            changedBy: session.userId,
          },
        },
      },
    });

    await recordAuditLog({
      orgId: session.orgId,
      userId: session.userId,
      entityType: "CsrObject",
      entityId: obj.id,
      action: "CREATE",
      newValue: { respondentCode: obj.respondentCode, name: obj.name },
    });

    emitRealtimeEvent({
      type: "OBJECT_UPDATED",
      orgId: session.orgId,
      programId: parsed.data.programId,
      message: `Objek CSR ${obj.name} (${obj.respondentCode}) terdaftar`,
    });

    revalidatePath("/objects");
    revalidatePath("/dashboard");
    return { ok: true, id: obj.id };
  } catch (err) {
    console.error("[createCsrObjectAction]", err);
    return {
      ok: false,
      error: "Gagal menambah objek (nomor responden mungkin sudah ada).",
    };
  }
}

export async function bulkImportObjectsAction(input: {
  objectTypeId: string;
  programId?: string;
  rows: Array<{
    respondentCode: string;
    name: string;
    groupName?: string;
    village?: string;
    district?: string;
    regency?: string;
    aidValue?: number;
  }>;
}) {
  const session = await requireSession();
  assertPermission(session, "object:write");

  let inserted = 0;
  let skipped = 0;

  for (const row of input.rows) {
    if (!row.respondentCode || !row.name) {
      skipped++;
      continue;
    }
    const code = row.respondentCode.trim().toUpperCase();
    const exists = await prisma.csrObject.findUnique({
      where: {
        orgId_respondentCode: { orgId: session.orgId, respondentCode: code },
      },
    });
    if (exists) {
      skipped++;
      continue;
    }
    await prisma.csrObject.create({
      data: {
        orgId: session.orgId,
        objectTypeId: input.objectTypeId,
        respondentCode: code,
        name: row.name.trim(),
        groupName: row.groupName || null,
        village: row.village || null,
        district: row.district || null,
        regency: row.regency || null,
        aidValue: Number(row.aidValue ?? 0),
        status: "TERDAFTAR",
        programs: input.programId
          ? {
              create: {
                programId: input.programId,
                aidValue: Number(row.aidValue ?? 0),
              },
            }
          : undefined,
        statusHistory: {
          create: {
            toStatus: "TERDAFTAR",
            note: "Import massal CSV/Excel",
            changedBy: session.userId,
          },
        },
      },
    });
    inserted++;
  }

  await recordAuditLog({
    orgId: session.orgId,
    userId: session.userId,
    entityType: "CsrObject",
    entityId: "bulk",
    action: "BULK_IMPORT",
    newValue: { inserted, skipped },
  });

  revalidatePath("/objects");
  revalidatePath("/dashboard");
  return { ok: true, inserted, skipped };
}

export async function updateObjectStatusAction(input: {
  objectId: string;
  toStatus: string;
  healthStatus?: string;
  note?: string;
}) {
  const session = await requireSession();
  assertPermission(session, "monitoring:write");

  const existing = await prisma.csrObject.findFirst({
    where: { id: input.objectId, orgId: session.orgId },
  });
  if (!existing) return { ok: false, error: "Objek tidak ditemukan" };

  await prisma.csrObject.update({
    where: { id: existing.id },
    data: {
      status: input.toStatus,
      healthStatus: input.healthStatus ?? existing.healthStatus,
      statusHistory: {
        create: {
          fromStatus: existing.status,
          toStatus: input.toStatus,
          note: input.note || "Pembaruan status progres",
          changedBy: session.userId,
        },
      },
    },
  });

  await recordAuditLog({
    orgId: session.orgId,
    userId: session.userId,
    entityType: "CsrObject",
    entityId: existing.id,
    action: "STATUS_CHANGE",
    oldValue: { status: existing.status },
    newValue: { status: input.toStatus },
  });

  emitRealtimeEvent({
    type: "OBJECT_UPDATED",
    orgId: session.orgId,
    message: `Status ${existing.name} berubah menjadi ${input.toStatus}`,
  });

  revalidatePath(`/objects/${existing.id}`);
  revalidatePath("/objects");
  return { ok: true };
}

export async function anonymizeObjectAction(objectId: string) {
  const session = await requireSession();
  assertPermission(session, "admin:manage");

  const existing = await prisma.csrObject.findFirst({
    where: { id: objectId, orgId: session.orgId },
  });
  if (!existing) return { ok: false, error: "Objek tidak ditemukan" };

  await prisma.csrObject.update({
    where: { id: existing.id },
    data: {
      name: `Responden Anonim (${existing.respondentCode})`,
      phone: null,
      latitude: null,
      longitude: null,
      isAnonymized: true,
    },
  });

  await recordAuditLog({
    orgId: session.orgId,
    userId: session.userId,
    entityType: "CsrObject",
    entityId: existing.id,
    action: "ANONYMIZE_UU_PDP",
    oldValue: { name: existing.name },
    newValue: { isAnonymized: true },
  });

  revalidatePath(`/objects/${existing.id}`);
  revalidatePath("/objects");
  return { ok: true };
}
