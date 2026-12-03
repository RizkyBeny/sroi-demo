import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { requirePermission, ROLE_LABELS, type UserRole } from "@/app/lib/acl";
import { AppShell } from "@/app/components/AppShell";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTimeID } from "@/lib/formatters";

export default async function AdminPage() {
  const session = await requireSession();
  requirePermission(session, "admin:manage");

  const [memberships, auditLogs] = await Promise.all([
    prisma.membership.findMany({
      where: { orgId: session.orgId },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.auditLog.findMany({
      where: { orgId: session.orgId },
      include: { user: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  return (
    <AppShell user={session}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Admin Organisasi &amp; Audit Trail
          </h1>
          <p className="text-sm text-muted-foreground">
            Manajemen peran pengguna (RBAC) dan jejak audit perubahan data
            (R-SEC-1).
          </p>
        </div>

        <Card className="surface-card rounded-2xl overflow-hidden">
          <CardHeader>
            <CardTitle className="text-base">Pengguna &amp; Peran</CardTitle>
            <CardDescription>
              Daftar akun aktif pada organisasi {session.orgName}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Peran RBAC</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {memberships.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="font-medium">{m.user.name}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {m.user.email}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {ROLE_LABELS[m.role as UserRole] ?? m.role}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={m.user.isActive ? "default" : "outline"}>
                        {m.user.isActive ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="surface-card rounded-2xl overflow-hidden">
          <CardHeader>
            <CardTitle className="text-base">Audit Trail Terbaru</CardTitle>
            <CardDescription>
              30 aktivitas mutasi data dan autentikasi terakhir.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Waktu</TableHead>
                  <TableHead>Pengguna</TableHead>
                  <TableHead>Entitas</TableHead>
                  <TableHead>Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {auditLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTimeID(log.createdAt)}
                    </TableCell>
                    <TableCell className="text-sm">
                      {log.user?.name ?? "Sistem"}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {log.entityType}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{log.action}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
