"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, CheckCircle2, AlertTriangle } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDateID, formatDateTimeID } from "@/lib/formatters";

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
  const [objId, setObjId] = React.useState(objects[0]?.id ?? "");
  const [metricLabel, setMetricLabel] = React.useState("Tingkat Hidup Bibit");
  const [metricCode, setMetricCode] = React.useState("survival_rate");
  const [value, setValue] = React.useState("88");
  const [unit, setUnit] = React.useState("%");
  const [note, setNote] = React.useState("");

  const [msTitle, setMsTitle] = React.useState("");
  const [msDate, setMsDate] = React.useState("2026-09-30");

  async function handleCheckin(e: React.FormEvent) {
    e.preventDefault();
    await recordCheckinIndicatorAction({
      programId,
      csrObjectId: objId,
      metricCode,
      metricLabel,
      value: Number(value),
      unit,
      note,
    });
    toast.success("Check-in indikator dicatat");
    setNote("");
    router.refresh();
  }

  async function handleAddMilestone(e: React.FormEvent) {
    e.preventDefault();
    await addMilestoneAction({
      programId,
      title: msTitle,
      targetDate: msDate,
    });
    toast.success("Milestone ditambahkan");
    setMsTitle("");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {/* Alerts */}
      <Card className="surface-card rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <AlertTriangle className="size-4 text-amber-500" />
            Alert Pemantauan ({alerts.filter((a) => !a.isResolved).length} aktif)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {alerts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Tidak ada alert untuk program ini.
            </p>
          ) : (
            alerts.map((a) => (
              <div
                key={a.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-border p-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        a.severity === "HIGH" ? "destructive" : "secondary"
                      }
                    >
                      {a.severity}
                    </Badge>
                    <span className="text-sm font-medium">{a.title}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {a.message} • {formatDateTimeID(a.createdAt)}
                  </p>
                </div>
                {!a.isResolved && canMonitor && (
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={async () => {
                      await resolveAlertAction(a.id);
                      toast.success("Alert ditandai selesai");
                      router.refresh();
                    }}
                  >
                    Tandai Selesai
                  </Button>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Check-in Form */}
        <Card className="surface-card rounded-2xl">
          <CardHeader>
            <CardTitle className="text-base">
              Check-in Indikator Progres
            </CardTitle>
            <CardDescription>
              Catat perkembangan berkala objek CSR (nilai &lt; 75% memicu alert
              otomatis).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {canMonitor && (
              <form onSubmit={handleCheckin} className="space-y-3">
                <div className="space-y-1.5">
                  <Label>Objek CSR</Label>
                  <Select value={objId} onValueChange={setObjId}>
                    <SelectTrigger>
                      <SelectValue>
                        {(() => {
                          const found = objects.find((o) => o.id === objId);
                          return found
                            ? `${found.respondentCode} — ${found.name}`
                            : "Pilih Objek CSR";
                        })()}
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
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1.5 col-span-2">
                    <Label>Indikator</Label>
                    <Input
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
                  <div className="space-y-1.5">
                    <Label>Nilai ({unit})</Label>
                    <Input
                      type="number"
                      step="any"
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Catatan</Label>
                  <Input
                    placeholder="Keterangan hasil pengecekan..."
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>
                <Button type="submit" size="sm">
                  <Plus className="size-4 mr-1.5" />
                  Simpan Check-in
                </Button>
              </form>
            )}

            <div className="space-y-2 pt-2 border-t border-border">
              <p className="text-xs font-medium text-muted-foreground">
                Riwayat Check-in Terbaru
              </p>
              {recentLogs.map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between text-xs rounded-lg bg-muted/40 px-3 py-2"
                >
                  <div>
                    <span className="font-medium">{l.objectName}</span> —{" "}
                    {l.metricLabel}
                  </div>
                  <span className="font-semibold tabular-nums">
                    {l.value} {l.unit}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Milestones */}
        <Card className="surface-card rounded-2xl">
          <CardHeader>
            <CardTitle className="text-base">Milestone Program</CardTitle>
            <CardDescription>
              Pelacakan capaian tahapan intervensi program CSR.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              {milestones.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border p-3"
                >
                  <div>
                    <p className="text-sm font-medium">{m.title}</p>
                    <p className="text-xs text-muted-foreground">
                      Target: {formatDateID(m.targetDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        m.status === "COMPLETED" ? "default" : "secondary"
                      }
                    >
                      {m.status}
                    </Badge>
                    {canMonitor && m.status !== "COMPLETED" && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Selesaikan milestone"
                        onClick={async () => {
                          await toggleMilestoneStatusAction(m.id, "COMPLETED");
                          toast.success("Milestone selesai");
                          router.refresh();
                        }}
                      >
                        <CheckCircle2 className="size-4 text-primary" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {canMonitor && (
              <form
                onSubmit={handleAddMilestone}
                className="flex items-end gap-2 pt-2 border-t border-border"
              >
                <div className="flex-1 space-y-1">
                  <Label className="text-xs">Milestone Baru</Label>
                  <Input
                    required
                    placeholder="Judul milestone..."
                    value={msTitle}
                    onChange={(e) => setMsTitle(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Target</Label>
                  <Input
                    type="date"
                    value={msDate}
                    onChange={(e) => setMsDate(e.target.value)}
                  />
                </div>
                <Button type="submit" size="sm">
                  Tambah
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
