"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { assertPermission } from "@/app/lib/acl";
import { recordAuditLog } from "@/app/lib/auditLog";
import { emitRealtimeEvent } from "@/app/lib/realtime";
import { geocodeIndonesianAddress } from "@/app/lib/geocode";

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
  customData: z.record(z.string(), z.unknown()).optional(),
  consentGiven: z.boolean().default(true),
});

export async function createCsrObjectAction(
  input: z.input<typeof createObjectSchema>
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

  const customData = parsed.data.customData ?? {};
  const bibitDiterima = Number(customData.bibit_diterima ?? 0);
  const bibitHidup = Number(customData.bibit_hidup ?? 0);
  if (bibitDiterima > 0 && bibitHidup > bibitDiterima) {
    return {
      ok: false,
      error: "Jumlah bibit hidup tidak boleh melebihi jumlah bibit diterima.",
    };
  }

  try {
    const coords = await geocodeIndonesianAddress({
      village: parsed.data.village,
      district: parsed.data.district,
      regency: parsed.data.regency,
      province: parsed.data.province,
    });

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
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        phone: parsed.data.phone || null,
        aidValue: parsed.data.aidValue,
        customDataJson: JSON.stringify(customData),
        status: "TERDAFTAR",
        consentGiven: parsed.data.consentGiven,
        consentAt: parsed.data.consentGiven ? new Date() : null,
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
            note: "Pendaftaran penerima manfaat baru",
            changedBy: session.userId,
          },
        },
      },
    });

    if (parsed.data.programId && bibitDiterima > 0 && bibitHidup >= 0) {
      const rate = Math.round((bibitHidup / bibitDiterima) * 100);
      await prisma.monitoringIndicator.create({
        data: {
          programId: parsed.data.programId,
          csrObjectId: obj.id,
          metricCode: "survival_rate",
          metricLabel: "Tingkat Hidup Bibit",
          value: rate,
          unit: "%",
          note: `${bibitHidup} dari ${bibitDiterima} bibit hidup saat pendaftaran`,
        },
      });
    }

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
    revalidatePath("/programs");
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
  const geocodeCache = new Map<string, { lat: number; lng: number } | null>();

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

    const geoKey = [row.village, row.district, row.regency]
      .map((v) => v?.trim().toLowerCase() ?? "")
      .join("|");
    let coords = geocodeCache.get(geoKey);
    if (coords === undefined) {
      coords = await geocodeIndonesianAddress({
        village: row.village,
        district: row.district,
        regency: row.regency,
      });
      geocodeCache.set(geoKey, coords);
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
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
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
  revalidatePath("/programs");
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

const updateObjectSchema = z.object({
  objectId: z.string().min(1),
  name: z.string().min(2, "Nama wajib diisi"),
  groupName: z.string().optional(),
  phone: z.string().optional(),
  village: z.string().optional(),
  district: z.string().optional(),
  regency: z.string().optional(),
  province: z.string().optional(),
});

export async function updateCsrObjectAction(
  input: z.input<typeof updateObjectSchema>
) {
  const session = await requireSession();
  assertPermission(session, "object:write");

  const parsed = updateObjectSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Data anggota tidak valid",
    };
  }

  const existing = await prisma.csrObject.findFirst({
    where: { id: parsed.data.objectId, orgId: session.orgId },
  });
  if (!existing) return { ok: false, error: "Anggota tidak ditemukan" };
  if (existing.isAnonymized) {
    return { ok: false, error: "Data yang sudah dianonimkan tidak dapat diubah." };
  }

  const coords = await geocodeIndonesianAddress({
    village: parsed.data.village,
    district: parsed.data.district,
    regency: parsed.data.regency,
    province: parsed.data.province,
  });

  await prisma.csrObject.update({
    where: { id: existing.id },
    data: {
      name: parsed.data.name.trim(),
      groupName: parsed.data.groupName?.trim() || null,
      phone: parsed.data.phone?.trim() || null,
      village: parsed.data.village?.trim() || null,
      district: parsed.data.district?.trim() || null,
      regency: parsed.data.regency?.trim() || null,
      province: parsed.data.province?.trim() || null,
      latitude: coords?.lat ?? existing.latitude,
      longitude: coords?.lng ?? existing.longitude,
    },
  });

  await recordAuditLog({
    orgId: session.orgId,
    userId: session.userId,
    entityType: "CsrObject",
    entityId: existing.id,
    action: "UPDATE",
    oldValue: {
      name: existing.name,
      village: existing.village,
      regency: existing.regency,
    },
    newValue: {
      name: parsed.data.name,
      village: parsed.data.village,
      regency: parsed.data.regency,
    },
  });

  revalidatePath(`/objects/${existing.id}`);
  revalidatePath("/objects");
  revalidatePath("/programs");
  return { ok: true };
}
