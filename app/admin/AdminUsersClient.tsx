"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import {
  createUserAction,
  toggleUserActiveAction,
  updateMembershipRoleAction,
} from "@/app/actions/admin";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const ROLE_OPTIONS = [
  { value: "ADMIN", label: "Admin Organisasi" },
  { value: "CSR_MANAGER", label: "Manajer CSR" },
  { value: "ENUMERATOR", label: "Enumerator Lapangan" },
  { value: "REVIEWER", label: "Reviewer & QA" },
  { value: "VIEWER", label: "Viewer / Eksekutif" },
] as const;

type RoleValue = (typeof ROLE_OPTIONS)[number]["value"];

export interface AdminUserRow {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
}

export function AdminUsersClient({
  currentUserId,
  orgName,
  rows,
}: {
  currentUserId: string;
  orgName: string;
  rows: AdminUserRow[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [role, setRole] = React.useState<RoleValue>("ENUMERATOR");

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await createUserAction({ name, email, password, role });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Akun ${email} berhasil ditambahkan`);
      setName("");
      setEmail("");
      setPassword("");
      setRole("ENUMERATOR");
      setOpen(false);
      router.refresh();
    } finally {
      setCreating(false);
    }
  }

  async function handleRoleChange(membershipId: string, nextRole: string) {
    setBusyId(membershipId);
    try {
      const res = await updateMembershipRoleAction({
        membershipId,
        role: nextRole as RoleValue,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Peran pengguna diperbarui");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleActive(userId: string, nextActive: boolean) {
    setBusyId(userId);
    try {
      const res = await toggleUserActiveAction({
        userId,
        isActive: nextActive,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(nextActive ? "Akun diaktifkan" : "Akun dinonaktifkan");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card className="surface-card rounded-2xl overflow-hidden">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <CardTitle className="text-base">Pengguna &amp; Peran</CardTitle>
          <CardDescription>
            Kelola akun aktif dan hak akses RBAC pada organisasi {orgName}.
          </CardDescription>
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger
            render={
              <Button size="sm">
                <UserPlus className="size-4 mr-1.5" />
                Tambah Pengguna
              </Button>
            }
          />
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Tambah Pengguna Organisasi</DialogTitle>
              <DialogDescription>
                Buat akun baru dan tetapkan perannya di organisasi {orgName}.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateUser} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="cu-name">Nama Lengkap</Label>
                <Input
                  id="cu-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cu-email">Email</Label>
                <Input
                  id="cu-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cu-pass">Password Awal</Label>
                <Input
                  id="cu-pass"
                  type="password"
                  minLength={6}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Peran RBAC</Label>
                <Select
                  value={role}
                  onValueChange={(v) => setRole(v as RoleValue)}
                >
                  <SelectTrigger>
                    <SelectValue>
                      {ROLE_OPTIONS.find((r) => r.value === role)?.label ??
                        role}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {ROLE_OPTIONS.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? "Menyimpan..." : "Buat Akun"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </CardHeader>

      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Peran RBAC</TableHead>
              <TableHead>Status Akun</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((m) => {
              const isSelf = m.userId === currentUserId;
              const roleLabel =
                ROLE_OPTIONS.find((r) => r.value === m.role)?.label ?? m.role;
              return (
                <TableRow key={m.membershipId}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      {m.name}
                      {isSelf && (
                        <Badge variant="outline" className="text-[10px]">
                          Anda
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {m.email}
                  </TableCell>
                  <TableCell>
                    <Select
                      value={m.role}
                      disabled={isSelf || busyId === m.membershipId}
                      onValueChange={(val) =>
                        handleRoleChange(m.membershipId, val)
                      }
                    >
                      <SelectTrigger className="w-48 h-8 text-xs">
                        <SelectValue>{roleLabel}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {ROLE_OPTIONS.map((r) => (
                          <SelectItem key={r.value} value={r.value}>
                            {r.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={m.isActive}
                        disabled={isSelf || busyId === m.userId}
                        aria-label={`Status aktif ${m.name}`}
                        onCheckedChange={(checked) =>
                          handleToggleActive(m.userId, checked)
                        }
                      />
                      <Badge variant={m.isActive ? "default" : "outline"}>
                        {m.isActive ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
