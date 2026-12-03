"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import {
  anonymizeObjectAction,
  updateObjectStatusAction,
} from "@/app/actions/object";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";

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
  currentStatus,
  currentHealth,
  canMonitor,
  canAdmin,
  isAnonymized,
}: {
  objectId: string;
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
      setNote("");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleAnonymize() {
    if (
      !window.confirm(
        "Anonimkan data pribadi objek ini sesuai UU PDP? Nama, kontak, dan koordinat akan dihapus tanpa merusak agregat SROI."
      )
    ) {
      return;
    }
    const res = await anonymizeObjectAction(objectId);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Data pribadi objek berhasil dianonimkan");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {canMonitor && (
        <form onSubmit={handleUpdateStatus} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Siklus Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger>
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
            <div className="space-y-1.5">
              <Label>Indikator Kesehatan</Label>
              <Select value={healthStatus} onValueChange={setHealthStatus}>
                <SelectTrigger>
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
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="status-note">Catatan Pembaruan</Label>
            <Input
              id="status-note"
              placeholder="mis. Kunjungan lapangan Q2 selesai"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? "Menyimpan..." : "Perbarui Status"}
          </Button>
        </form>
      )}

      {canAdmin && !isAnonymized && (
        <div className="pt-3 border-t border-border">
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={handleAnonymize}
          >
            <ShieldAlert className="size-4 mr-1.5" />
            Anonimkan Data Pribadi (UU PDP)
          </Button>
        </div>
      )}
    </div>
  );
}
