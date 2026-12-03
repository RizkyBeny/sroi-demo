import { redirect } from "next/navigation";
import type { SessionPayload, UserRole } from "./auth";
export type { UserRole };

export type Permission =
  | "dashboard:read"
  | "program:read"
  | "program:write"
  | "object:read"
  | "object:write"
  | "form:read"
  | "form:write"
  | "survey:fill"
  | "survey:import"
  | "survey:review"
  | "sroi:read"
  | "sroi:calculate"
  | "proxy:write"
  | "monitoring:write"
  | "report:read"
  | "report:publish"
  | "admin:manage";

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  ADMIN: [
    "dashboard:read",
    "program:read",
    "program:write",
    "object:read",
    "object:write",
    "form:read",
    "form:write",
    "survey:fill",
    "survey:import",
    "survey:review",
    "sroi:read",
    "sroi:calculate",
    "proxy:write",
    "monitoring:write",
    "report:read",
    "report:publish",
    "admin:manage",
  ],
  CSR_MANAGER: [
    "dashboard:read",
    "program:read",
    "program:write",
    "object:read",
    "object:write",
    "form:read",
    "form:write",
    "survey:fill",
    "survey:import",
    "survey:review",
    "sroi:read",
    "sroi:calculate",
    "proxy:write",
    "monitoring:write",
    "report:read",
    "report:publish",
  ],
  ENUMERATOR: [
    "dashboard:read",
    "program:read",
    "object:read",
    "object:write",
    "form:read",
    "survey:fill",
    "survey:import",
    "monitoring:write",
  ],
  REVIEWER: [
    "dashboard:read",
    "program:read",
    "object:read",
    "form:read",
    "survey:review",
    "sroi:read",
    "report:read",
  ],
  VIEWER: [
    "dashboard:read",
    "program:read",
    "object:read",
    "sroi:read",
    "report:read",
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function requirePermission(
  session: SessionPayload,
  permission: Permission
): void {
  if (!hasPermission(session.role, permission)) {
    redirect("/dashboard?error=forbidden");
  }
}

export function assertPermission(
  session: SessionPayload,
  permission: Permission
): void {
  if (!hasPermission(session.role, permission)) {
    throw new Error("Akses ditolak: Anda tidak memiliki izin untuk aksi ini.");
  }
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "Admin Platform",
  CSR_MANAGER: "CSR Manager",
  ENUMERATOR: "Enumerator Lapangan",
  REVIEWER: "Reviewer / Verifikator",
  VIEWER: "Viewer (Pemangku Kepentingan)",
};
