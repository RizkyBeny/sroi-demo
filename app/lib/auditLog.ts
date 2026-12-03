import { prisma } from "./prisma";

interface AuditInput {
  orgId: string;
  userId?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  oldValue?: unknown;
  newValue?: unknown;
}

/**
 * Non-throwing audit logging (per nextjs-app-structure.md & R-SEC-1).
 */
export async function recordAuditLog(input: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        orgId: input.orgId,
        userId: input.userId ?? null,
        entityType: input.entityType,
        entityId: input.entityId,
        action: input.action,
        oldValue:
          input.oldValue !== undefined ? JSON.stringify(input.oldValue) : null,
        newValue:
          input.newValue !== undefined ? JSON.stringify(input.newValue) : null,
      },
    });
  } catch (err) {
    console.error("[auditLog] Failed to write audit log:", err);
  }
}
