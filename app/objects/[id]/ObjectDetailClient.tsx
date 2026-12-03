"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import {
  anonymizeObjectAction,
  updateObjectStatusAction,
} from "@/app/actions/object";
import { Button } from "@/components/ui/button";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const STATUS_OPTIONS = [
  { value: "TERDAFTAR", label: "Terdaftar" },
  { value: "TERVERIFIKASI", label: "Terverifikasi" },
  { value: "INTERVENSI_BERJALAN", label: "Intervensi Berjalan" },
  { value: "DALAM_PEMANTAUAN", label: "Dalam Pemantauan" },
  { value: "DIEVALUASI", label: "Dievaluasi (SROI)" },
  { value: "SELESAI", label: "Selesai / Keluar" },
];

const HEALTH_OPTIONS = [
  { value: "ON_TRACK", label: "On-Track" },
  { value: "PERLU_PERHATIAN", label: "Perlu Perhatian" },
  { value: "BERISIKO", label: "Berisiko" },
];

export function ObjectDetailClient({
  objectId,
  objectName,
  currentStatus,
  currentHealth,
  canMonitor,
  canAdmin,
  isAnonymized,
}: {
  objectId: string;
  objectName: string;
  currentStatus: string;
  currentHealth: string;
  canMonitor: boolean;
  canAdmin: boolean;
  isAnonymized: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = React.useState(currentStatus);
  const [healthStatus, setHealthStatus] = React.useState(currentHealth);
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [statusAnnouncement, setStatusAnnouncement] = React.useState("");

  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [anonymizing, setAnonymizing] = React.useState(false);

  async function handleUpdateStatus(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await updateObjectStatusAction({
        objectId,
        toStatus: status,
        healthStatus,
        note,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Status objek diperbarui");
      setStatusAnnouncement(`Status ${objectName} diperbarui menjadi ${status}`);
      setNote("");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleAnonymize() {
    setAnonymizing(true);
    try {
      const res = await anonymizeObjectAction(objectId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Data pribadi objek berhasil dianonimkan");
      setConfirmOpen(false);
      router.refresh();
    } finally {
      setAnonymizing(false);
    }
  }

  return (
    <div className="space-y-4">
      <div role="status" aria-live="polite" className="sr-only">
        {statusAnnouncement}
      </div>

      {canMonitor && (
        <form onSubmit={handleUpdateStatus} className="space-y-3">
          <div className="space-y-1.5 min-w-0">
            <Label htmlFor="obj-status-select">Siklus Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger id="obj-status-select" className="min-h-10 sm:min-h-9">
                <SelectValue>
                  {STATUS_OPTIONS.find((o) => o.value === status)?.label ??
                    status}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 min-w-0">
            <Label htmlFor="obj-health-select">Indikator Kesehatan</Label>
            <Select value={healthStatus} onValueChange={setHealthStatus}>
              <SelectTrigger id="obj-health-select" className="min-h-10 sm:min-h-9">
                <SelectValue>
                  {HEALTH_OPTIONS.find((o) => o.value === healthStatus)
                    ?.label ?? healthStatus}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {HEALTH_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="status-note">Catatan Pembaruan</Label>
            <Input
              id="status-note"
              placeholder="mis. Kunjungan lapangan Q2 selesai"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="text-base sm:text-sm min-h-10 sm:min-h-9"
            />
          </div>

          <Button
            type="submit"
            size="sm"
            disabled={saving}
            className="w-full min-h-10 sm:min-h-9"
          >
            <CheckCircle2 className="size-4 mr-1.5" aria-hidden="true" />
            {saving ? "Menyimpan..." : "Simpan Status"}
          </Button>
        </form>
      )}

      {canAdmin && !isAnonymized && (
        <div className="pt-4 border-t border-border space-y-2">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Sesuai UU PDP, Anda dapat menghapus identitas pribadi (nama, kontak,
            koordinat) tanpa merusak agregat SROI terbit.
          </p>
          <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
            <DialogTrigger
              render={
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="w-full min-h-10 sm:min-h-9"
                />
              }
            >
              <ShieldAlert className="size-4 mr-1.5" aria-hidden="true" />
              Anonimkan Data Pribadi
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Konfirmasi Anonimisasi UU PDP</DialogTitle>
                <DialogDescription>
                  Tindakan ini tidak dapat dibatalkan. Nama{" "}
                  <strong>{objectName}</strong>, nomor kontak, dan koordinat
                  lokasi akan dihapus permanen, sementara nilai bantuan dan
                  agregat SROI tetap terjaga.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConfirmOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={anonymizing}
                  onClick={handleAnonymize}
                >
                  {anonymizing ? "Memproses..." : "Ya, Anonimkan Permanen"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </div>
  );
}
