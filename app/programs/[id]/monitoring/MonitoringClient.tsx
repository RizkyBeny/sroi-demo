"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  CheckCircle2,
  AlertTriangle,
  ClipboardCheck,
  Flag,
  Clock,
} from "lucide-react";
import { toast } from "sonner";
import {
  addMilestoneAction,
  recordCheckinIndicatorAction,
  resolveAlertAction,
  toggleMilestoneStatusAction,
} from "@/app/actions/monitoring";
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
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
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
import { formatDateID, formatDateTimeID } from "@/lib/formatters";

const INDICATOR_PRESETS = [
  { code: "survival_rate", label: "Tingkat Hidup Bibit", unit: "%", defaultVal: "88" },
  { code: "monthly_revenue", label: "Pendapatan Bulanan", unit: "Rp", defaultVal: "2500000" },
  { code: "production_yield", label: "Hasil Panen / Produksi", unit: "kg", defaultVal: "120" },
  { code: "mentoring_visit", label: "Kunjungan Pendampingan", unit: "kali", defaultVal: "1" },
];

const MILESTONE_STATUS_META: Record<
  string,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  COMPLETED: { label: "Selesai", variant: "default" },
  IN_PROGRESS: { label: "Berjalan", variant: "secondary" },
  DELAYED: { label: "Tertunda", variant: "destructive" },
  PENDING: { label: "Menunggu", variant: "outline" },
};

export function MonitoringClient({
  programId,
  objects,
  milestones,
  alerts,
  recentLogs,
  canMonitor,
}: {
  programId: string;
  objects: { id: string; name: string; respondentCode: string }[];
  milestones: Array<{
    id: string;
    title: string;
    targetDate: string;
    criteria: string | null;
    status: string;
  }>;
  alerts: Array<{
    id: string;
    severity: string;
    title: string;
    message: string;
    isResolved: boolean;
    createdAt: string;
  }>;
  recentLogs: Array<{
    id: string;
    objectName: string;
    metricLabel: string;
    value: number;
    unit: string;
    note: string | null;
    recordedAt: string;
  }>;
  canMonitor: boolean;
}) {
  const router = useRouter();
  const [checkinOpen, setCheckinOpen] = React.useState(false);
  const [objId, setObjId] = React.useState(objects[0]?.id ?? "");
  const [metricLabel, setMetricLabel] = React.useState("Tingkat Hidup Bibit");
  const [metricCode, setMetricCode] = React.useState("survival_rate");
  const [value, setValue] = React.useState("88");
  const [unit, setUnit] = React.useState("%");
  const [note, setNote] = React.useState("");
  const [savingCheckin, setSavingCheckin] = React.useState(false);

  const [milestoneOpen, setMilestoneOpen] = React.useState(false);
  const [msTitle, setMsTitle] = React.useState("");
  const [msDate, setMsDate] = React.useState("2026-09-30");
  const [addingMilestone, setAddingMilestone] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [showResolvedAlerts, setShowResolvedAlerts] = React.useState(false);

  const activeAlerts = alerts.filter((a) => !a.isResolved);
  const resolvedAlerts = alerts.filter((a) => a.isResolved);

  const completedMilestones = milestones.filter(
    (m) => m.status === "COMPLETED"
  ).length;
  const milestonePct =
    milestones.length > 0
      ? Math.round((completedMilestones / milestones.length) * 100)
      : 0;

  async function handleCheckin(e: React.FormEvent) {
    e.preventDefault();
    if (!objId) {
      toast.error("Pilih penerima manfaat terlebih dahulu.");
      return;
    }
    setSavingCheckin(true);
    try {
      await recordCheckinIndicatorAction({
        programId,
        csrObjectId: objId,
        metricCode,
        metricLabel,
        value: Number(value),
        unit,
        note,
      });
      toast.success("Check-in indikator & catatan lapangan disimpan");
      setNote("");
      setCheckinOpen(false);
      router.refresh();
    } finally {
      setSavingCheckin(false);
    }
  }

  async function handleAddMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!msTitle.trim()) return;
    setAddingMilestone(true);
    try {
      await addMilestoneAction({
        programId,
        title: msTitle.trim(),
        targetDate: msDate,
      });
      toast.success("Milestone ditambahkan");
      setMsTitle("");
      setMilestoneOpen(false);
      router.refresh();
    } finally {
      setAddingMilestone(false);
    }
  }

  const selectedObj = objects.find((o) => o.id === objId);

  return (
    <div className="space-y-6">
      {/* Compact Inline Alert Banner (hanya menonjol saat ada alert aktif) */}
      {(activeAlerts.length > 0 || resolvedAlerts.length > 0) && (
        <div className="space-y-2">
          {activeAlerts.length > 0 ? (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="size-4 shrink-0 text-amber-600" />
                  {activeAlerts.length} Peringatan Lapangan Membutuhkan Tindak
                  Lanjut
                </div>
                {resolvedAlerts.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setShowResolvedAlerts((v) => !v)}
                  >
                    {showResolvedAlerts
                      ? "Sembunyikan Riwayat"
                      : `Riwayat Selesai (${resolvedAlerts.length})`}
                  </Button>
                )}
              </div>
              <div className="space-y-2">
                {activeAlerts.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border bg-card/90 p-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant={
                            a.severity === "HIGH" ? "destructive" : "secondary"
                          }
                          className="text-[11px]"
                        >
                          {a.severity}
                        </Badge>
                        <span className="text-sm font-semibold">{a.title}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {a.message} • {formatDateTimeID(a.createdAt)}
                      </p>
                    </div>
                    {canMonitor && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyId === a.id}
                        onClick={async () => {
                          setBusyId(a.id);
                          try {
                            await resolveAlertAction(a.id);
                            toast.success("Alert ditandai selesai");
                            router.refresh();
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="shrink-0"
                      >
                        <CheckCircle2 className="size-3.5 mr-1.5" />
                        Tandai Selesai
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
              <span>Semua kondisi lapangan terpantau aman.</span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setShowResolvedAlerts((v) => !v)}
              >
                {showResolvedAlerts
                  ? "Sembunyikan Riwayat Alert"
                  : `Riwayat Alert Selesai (${resolvedAlerts.length})`}
              </Button>
            </div>
          )}

          {showResolvedAlerts && resolvedAlerts.length > 0 && (
            <div className="rounded-xl border border-border/60 bg-muted/30 p-3 space-y-1.5">
              {resolvedAlerts.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-3 text-xs text-muted-foreground"
                >
                  <span>
                    <strong className="text-foreground/80">{a.title}</strong> —{" "}
                    {a.message}
                  </span>
                  <Badge variant="outline" className="text-[10px] shrink-0">
                    Selesai
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Susunan Atas-Bawah: 1. Tabel Riwayat Check-in, 2. Milestone Program */}
      <div className="space-y-6">
        {/* Riwayat Check-in & Catatan Lapangan */}
        <Card className="surface-card rounded-2xl overflow-hidden flex flex-col">
          <CardHeader className="border-b border-border/60 bg-muted/20 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <ClipboardCheck className="size-4 text-primary" />
                  Riwayat Check-in &amp; Catatan Lapangan ({recentLogs.length})
                </CardTitle>
                <CardDescription>
                  Catatan perkembangan berkala anggota &amp; hasil kunjungan
                  lapangan.
                </CardDescription>
              </div>

              {canMonitor && (
                <Dialog open={checkinOpen} onOpenChange={setCheckinOpen}>
                  <DialogTrigger
                    render={
                      <Button
                        size="sm"
                        disabled={objects.length === 0}
                        className="min-h-[40px]"
                      >
                        <Plus className="size-4 mr-1.5" />
                        Catat Check-in
                      </Button>
                    }
                  />
                  <DialogContent className="sm:max-w-lg overflow-hidden">
                    <DialogHeader className="min-w-0">
                      <DialogTitle>
                        Check-in Indikator &amp; Catatan Lapangan
                      </DialogTitle>
                      <DialogDescription>
                        Catat perkembangan berkala anggota (tingkat hidup bibit
                        &lt; 75% memicu alert otomatis).
                      </DialogDescription>
                    </DialogHeader>
                    <form
                      onSubmit={handleCheckin}
                      className="space-y-3.5 min-w-0"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <Label className="text-xs font-semibold">
                          Penerima Manfaat
                        </Label>
                        <Select value={objId} onValueChange={setObjId}>
                          <SelectTrigger className="w-full min-w-0">
                            <SelectValue>
                              <span className="block truncate">
                                {selectedObj
                                  ? `${selectedObj.respondentCode} — ${selectedObj.name}`
                                  : "Pilih Penerima Manfaat"}
                              </span>
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {objects.map((o) => (
                              <SelectItem key={o.id} value={o.id}>
                                {o.respondentCode} — {o.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-[11px] font-medium text-muted-foreground">
                          Pilih Cepat Indikator:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {INDICATOR_PRESETS.map((preset) => {
                            const active = metricLabel === preset.label;
                            return (
                              <button
                                key={preset.code}
                                type="button"
                                onClick={() => {
                                  setMetricCode(preset.code);
                                  setMetricLabel(preset.label);
                                  setUnit(preset.unit);
                                  setValue(preset.defaultVal);
                                }}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium border transition-colors ${
                                  active
                                    ? "bg-primary/10 border-primary/40 text-primary"
                                    : "bg-background border-border text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                {preset.label} ({preset.unit})
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-12 gap-2.5">
                        <div className="space-y-1.5 col-span-6">
                          <Label className="text-xs font-semibold">
                            Nama Indikator
                          </Label>
                          <Input
                            required
                            value={metricLabel}
                            onChange={(e) => {
                              setMetricLabel(e.target.value);
                              setMetricCode(
                                e.target.value.toLowerCase().includes("hidup")
                                  ? "survival_rate"
                                  : "custom_metric"
                              );
                            }}
                          />
                        </div>
                        <div className="space-y-1.5 col-span-4">
                          <Label className="text-xs font-semibold">Nilai</Label>
                          <Input
                            type="number"
                            step="any"
                            required
                            value={value}
                            onChange={(e) => setValue(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1.5 col-span-2">
                          <Label className="text-xs font-semibold">
                            Satuan
                          </Label>
                          <Input
                            required
                            value={unit}
                            onChange={(e) => setUnit(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">
                          Catatan Lapangan
                        </Label>
                        <Textarea
                          rows={3}
                          placeholder="Tulis kondisi di lapangan, kendala, atau tindak lanjut pendampingan..."
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                        />
                      </div>

                      <DialogFooter>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setCheckinOpen(false)}
                        >
                          Batal
                        </Button>
                        <Button type="submit" disabled={savingCheckin}>
                          {savingCheckin
                            ? "Menyimpan..."
                            : "Simpan Check-in & Catatan"}
                        </Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>
              )}
            </div>
          </CardHeader>

          <CardContent className="p-0 flex-1">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Waktu</TableHead>
                  <TableHead>Anggota</TableHead>
                  <TableHead>Indikator</TableHead>
                  <TableHead className="text-right">Nilai</TableHead>
                  <TableHead>Catatan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentLogs.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="text-center text-sm text-muted-foreground py-10"
                    >
                      Belum ada riwayat check-in untuk program ini. Klik{" "}
                      <strong>+ Catat Check-in</strong> untuk mulai mencatat.
                    </TableCell>
                  </TableRow>
                ) : (
                  recentLogs.map((l) => {
                    const isLow =
                      l.unit === "%" &&
                      l.metricLabel.toLowerCase().includes("hidup") &&
                      l.value < 75;
                    return (
                      <TableRow key={l.id}>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {formatDateTimeID(l.recordedAt)}
                        </TableCell>
                        <TableCell className="font-medium text-xs sm:text-sm">
                          {l.objectName}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {l.metricLabel}
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge
                            variant={isLow ? "destructive" : "secondary"}
                            className="tabular-nums text-xs"
                          >
                            {l.value} {l.unit}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[220px]">
                          {l.note || "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Milestone Program */}
        <Card className="surface-card rounded-2xl overflow-hidden flex flex-col">
          <CardHeader className="border-b border-border/60 bg-muted/20 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Flag className="size-4 text-primary" />
                  Milestone Program
                </CardTitle>
                <CardDescription>
                  Capaian tahapan pelaksanaan program ({completedMilestones}/
                  {milestones.length}).
                </CardDescription>
              </div>
              {canMonitor && (
                <Dialog open={milestoneOpen} onOpenChange={setMilestoneOpen}>
                  <DialogTrigger
                    render={
                      <Button variant="outline" size="sm" className="min-h-[40px]">
                        <Plus className="size-4 mr-1" />
                        Tambah Milestone
                      </Button>
                    }
                  />
                  <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                      <DialogTitle>Tambah Milestone Program</DialogTitle>
                      <DialogDescription>
                        Tetapkan target tahapan pelaksanaan program CSR.
                      </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleAddMilestone} className="space-y-3.5">
                      <div className="space-y-1.5">
                        <Label htmlFor="ms-title">Judul Tahapan</Label>
                        <Input
                          id="ms-title"
                          required
                          placeholder="Mis. Pelatihan Budidaya Tahap 2"
                          value={msTitle}
                          onChange={(e) => setMsTitle(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="ms-date">Target Tanggal</Label>
                        <Input
                          id="ms-date"
                          type="date"
                          required
                          value={msDate}
                          onChange={(e) => setMsDate(e.target.value)}
                        />
                      </div>
                      <DialogFooter>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setMilestoneOpen(false)}
                        >
                          Batal
                        </Button>
                        <Button type="submit" disabled={addingMilestone}>
                          {addingMilestone ? "Menambah..." : "Simpan Milestone"}
                        </Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>
              )}
            </div>
            {milestones.length > 0 && (
              <div className="flex items-center gap-2.5 pt-3">
                <Progress value={milestonePct} className="h-2 flex-1" />
                <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                  {milestonePct}%
                </span>
              </div>
            )}
          </CardHeader>

          <CardContent className="pt-4 space-y-2.5 flex-1">
            {milestones.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                Belum ada milestone yang ditambahkan.
              </p>
            ) : (
              milestones.map((m) => {
                const meta = MILESTONE_STATUS_META[m.status] ?? {
                  label: m.status,
                  variant: "secondary" as const,
                };
                const isDone = m.status === "COMPLETED";
                return (
                  <div
                    key={m.id}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                      isDone
                        ? "bg-muted/30 border-border/60"
                        : "bg-background/70 border-border"
                    }`}
                  >
                    <div className="space-y-1">
                      <p
                        className={`text-sm font-medium ${
                          isDone ? "line-through text-muted-foreground" : ""
                        }`}
                      >
                        {m.title}
                      </p>
                      {m.criteria && (
                        <p className="text-xs text-muted-foreground">
                          {m.criteria}
                        </p>
                      )}
                      <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <Clock className="size-3" />
                        Target: {formatDateID(m.targetDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge variant={meta.variant} className="text-[11px]">
                        {meta.label}
                      </Badge>
                      {canMonitor && (
                        <Button
                          variant={isDone ? "ghost" : "outline"}
                          size="icon-sm"
                          disabled={busyId === m.id}
                          aria-label={
                            isDone
                              ? "Buka kembali milestone"
                              : "Selesaikan milestone"
                          }
                          title={
                            isDone ? "Ubah ke Berjalan" : "Tandai Selesai"
                          }
                          onClick={async () => {
                            setBusyId(m.id);
                            try {
                              const next = isDone
                                ? "IN_PROGRESS"
                                : "COMPLETED";
                              await toggleMilestoneStatusAction(m.id, next);
                              toast.success(
                                isDone
                                  ? "Milestone dibuka kembali"
                                  : "Milestone selesai"
                              );
                              router.refresh();
                            } finally {
                              setBusyId(null);
                            }
                          }}
                        >
                          <CheckCircle2
                            className={`size-4 ${
                              isDone
                                ? "text-emerald-600"
                                : "text-muted-foreground"
                            }`}
                          />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
