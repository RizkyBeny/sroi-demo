"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/app/lib/prisma";
import { hashPassword, requireSession } from "@/app/lib/auth";
import { assertPermission } from "@/app/lib/acl";
import { recordAuditLog } from "@/app/lib/auditLog";

const ROLES = ["ADMIN", "CSR_MANAGER", "ENUMERATOR", "REVIEWER", "VIEWER"] as const;

const createUserSchema = z.object({
  name: z.string().min(2, "Nama minimal 2 karakter"),
  email: z.string().email("Format email tidak valid"),
  password: z.string().min(6, "Password minimal 6 karakter"),
  role: z.enum(ROLES),
});

export async function createUserAction(
  input: z.input<typeof createUserSchema>
) {
  const session = await requireSession();
  assertPermission(session, "admin:manage");

  const parsed = createUserSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Data pengguna tidak valid",
    };
  }

  const email = parsed.data.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return { ok: false, error: `Email "${email}" sudah terdaftar.` };
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const user = await prisma.user.create({
    data: {
      name: parsed.data.name.trim(),
      email,
      passwordHash,
      isActive: true,
      memberships: {
        create: {
          orgId: session.orgId,
          role: parsed.data.role,
        },
      },
    },
  });

  await recordAuditLog({
    orgId: session.orgId,
    userId: session.userId,
    entityType: "User",
    entityId: user.id,
    action: "CREATE_USER",
    newValue: { email, role: parsed.data.role },
  });

  revalidatePath("/admin");
  return { ok: true, userId: user.id };
}

export async function updateMembershipRoleAction(input: {
  membershipId: string;
  role: (typeof ROLES)[number];
}) {
  const session = await requireSession();
  assertPermission(session, "admin:manage");

  const membership = await prisma.membership.findFirst({
    where: { id: input.membershipId, orgId: session.orgId },
    include: { user: true },
  });
  if (!membership) {
    return { ok: false, error: "Keanggotaan tidak ditemukan" };
  }
  if (membership.userId === session.userId && input.role !== "ADMIN") {
    return {
      ok: false,
      error: "Anda tidak dapat menurunkan peran ADMIN milik sendiri.",
    };
  }

  await prisma.membership.update({
    where: { id: membership.id },
    data: { role: input.role },
  });

  await recordAuditLog({
    orgId: session.orgId,
    userId: session.userId,
    entityType: "Membership",
    entityId: membership.id,
    action: "UPDATE_ROLE",
    oldValue: { role: membership.role },
    newValue: { role: input.role, email: membership.user.email },
  });

  revalidatePath("/admin");
  return { ok: true };
}

export async function toggleUserActiveAction(input: {
  userId: string;
  isActive: boolean;
}) {
  const session = await requireSession();
  assertPermission(session, "admin:manage");

  if (input.userId === session.userId && !input.isActive) {
    return {
      ok: false,
      error: "Anda tidak dapat menonaktifkan akun Anda sendiri.",
    };
  }

  const membership = await prisma.membership.findFirst({
    where: { userId: input.userId, orgId: session.orgId },
    include: { user: true },
  });
  if (!membership) {
    return { ok: false, error: "Pengguna tidak ditemukan" };
  }

  await prisma.user.update({
    where: { id: membership.userId },
    data: { isActive: input.isActive },
  });

  await recordAuditLog({
    orgId: session.orgId,
    userId: session.userId,
    entityType: "User",
    entityId: membership.userId,
    action: input.isActive ? "ACTIVATE_USER" : "DEACTIVATE_USER",
    newValue: { email: membership.user.email, isActive: input.isActive },
  });

  revalidatePath("/admin");
  return { ok: true };
}
