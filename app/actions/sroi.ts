"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { assertPermission } from "@/app/lib/acl";
import { recordAuditLog } from "@/app/lib/auditLog";
import { recalculateProgramSroi } from "@/app/lib/recalculateSroi";

export async function recalculateProgramSroiAction(
  programId: string,
  waveId?: string
) {
  const session = await requireSession();
  assertPermission(session, "sroi:calculate");

  const program = await prisma.program.findFirst({
    where: { id: programId, orgId: session.orgId },
  });
  if (!program) return { ok: false, error: "Program tidak ditemukan" };

  const result = await recalculateProgramSroi(program.id, waveId || undefined);
  revalidatePath(`/programs/${program.id}`);
  revalidatePath("/dashboard");
  return {
    ok: true,
    sroiRatio: result?.sroiRatio ?? 0,
  };
}

const proxySchema = z.object({
  code: z.string().min(2),
  name: z.string().min(3),
  category: z.enum(["EKONOMI", "SOSIAL", "LINGKUNGAN"]),
  valueIdr: z.coerce.number().min(0),
  unit: z.string().min(1),
  source: z.string().min(2),
  year: z.coerce.number().int().min(2000).max(2100),
  region: z.string().optional(),
});

export async function createOrVersionProxyAction(
  input: z.infer<typeof proxySchema>
) {
  const session = await requireSession();
  assertPermission(session, "proxy:write");

  const parsed = proxySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Input proxy tidak valid",
    };
  }

  const code = parsed.data.code.trim().toUpperCase();
  const existing = await prisma.proxy.findUnique({
    where: { orgId_code: { orgId: session.orgId, code } },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });

  if (existing) {
    const nextVersion = (existing.versions[0]?.version ?? 0) + 1;
    await prisma.proxyVersion.create({
      data: {
        proxyId: existing.id,
        version: nextVersion,
        valueIdr: parsed.data.valueIdr,
        unit: parsed.data.unit,
        source: parsed.data.source,
        year: parsed.data.year,
        region: parsed.data.region || null,
      },
    });
    await recordAuditLog({
      orgId: session.orgId,
      userId: session.userId,
      entityType: "Proxy",
      entityId: existing.id,
      action: "NEW_VERSION",
      newValue: { version: nextVersion, valueIdr: parsed.data.valueIdr },
    });
  } else {
    const created = await prisma.proxy.create({
      data: {
        orgId: session.orgId,
        code,
        name: parsed.data.name,
        category: parsed.data.category,
        versions: {
          create: {
            version: 1,
            valueIdr: parsed.data.valueIdr,
            unit: parsed.data.unit,
            source: parsed.data.source,
            year: parsed.data.year,
            region: parsed.data.region || null,
          },
        },
      },
    });
    await recordAuditLog({
      orgId: session.orgId,
      userId: session.userId,
      entityType: "Proxy",
      entityId: created.id,
      action: "CREATE",
      newValue: parsed.data,
    });
  }

  revalidatePath("/proxies");
  return { ok: true };
}
