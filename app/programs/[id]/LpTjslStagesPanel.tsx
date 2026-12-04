"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Layers, Users } from "lucide-react";
import { toast } from "sonner";
import {
  createStakeholderGroupAction,
  deleteProgramImpactItemAction,
  upsertProgramImpactItemAction,
} from "@/app/actions/lpTjsl";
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
import { formatIDR } from "@/lib/formatters";

export interface LpStakeholderRow {
  id: string;
  name: string;
  code: string;
  category: string;
  pic: string | null;
  investmentAllocation: number;
}

export interface LpImpactItemRow {
  id: string;
  stakeholderGroupId: string;
  stakeholderName: string;
  roleInProgram: string;
  impactDescription: string;
  approach: string | null;
  monetizationType: string;
  monetizationFormula: string | null;
  informationSource: string;
  beforeValue: number;
  afterValue: number;
  grossOutcome: number;
  deadweightPct: number;
  attributionPct: number;
  displacementIdr: number;
}

const CATEGORY_LABELS: Record<string, string> = {
  DIRECT: "Penerima Langsung",
  INDIRECT: "Penerima Tidak Langsung",
  FACILITATOR: "Pendamping / Local Hero",
};

export function LpTjslStagesPanel({
  programId,
  programInvestment,
  discountRate,
  stakeholders,
  impactItems,
  canWrite,
}: {
  programId: string;
  programInvestment: number;
  discountRate: number;
  stakeholders: LpStakeholderRow[];
  impactItems: LpImpactItemRow[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [stage, setStage] = React.useState<"01" | "02" | "03" | "04">("01");
  const [stOpen, setStOpen] = React.useState(false);
  const [impOpen, setImpOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  // Add Stakeholder form
  const [stName, setStName] = React.useState("");
  const [stCode, setStCode] = React.useState("");
  const [stCat, setStCat] = React.useState<"DIRECT" | "INDIRECT" | "FACILITATOR">("DIRECT");
  const [stPic, setStPic] = React.useState("");

  // Add Impact Item form
  const [impStId, setImpStId] = React.useState(stakeholders[0]?.id ?? "");
  const [impRole, setImpRole] = React.useState("");
  const [impDesc, setImpDesc] = React.useState("");
  const [impApproach, setImpApproach] = React.useState("");
  const [impMonType, setImpMonType] = React.useState<"MONETIZED" | "NON_MONETIZED">("MONETIZED");
  const [impFormula, setImpFormula] = React.useState("");
  const [impSource, setImpSource] = React.useState("Wawancara");
  const [impBefore, setImpBefore] = React.useState("0");
  const [impAfter, setImpAfter] = React.useState("0");
  const [impGross, setImpGross] = React.useState("0");
  const [impDw, setImpDw] = React.useState("10");
  const [impAttr, setImpAttr] = React.useState("0");
  const [impDisp, setImpDisp] = React.useState("0");

  React.useEffect(() => {
    if (!impStId && stakeholders.length > 0) {
      setImpStId(stakeholders[0].id);
    }
  }, [stakeholders, impStId]);

  async function handleAddStakeholder(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await createStakeholderGroupAction({
        programId,
        name: stName,
        code: stCode || stName.slice(0, 6).toUpperCase().replace(/\s+/g, "_"),
        category: stCat,
        pic: stPic,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Stakeholder ditambahkan");
      setStName("");
      setStCode("");
      setStPic("");
      setStOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleAddImpact(e: React.FormEvent) {
    e.preventDefault();
    if (!impStId) {
      toast.error("Tambahkan/pilih stakeholder terlebih dahulu.");
      return;
    }
    setBusy(true);
    try {
      const res = await upsertProgramImpactItemAction({
        programId,
        stakeholderGroupId: impStId,
        roleInProgram: impRole,
        impactDescription: impDesc,
        approach: impApproach,
        monetizationType: impMonType,
        monetizationFormula: impFormula,
        informationSource: impSource,
        beforeValue: Number(impBefore || 0),
        afterValue: Number(impAfter || 0),
        grossOutcome: Number(impGross || 0),
        deadweightPct: Number(impDw || 0),
        attributionPct: Number(impAttr || 0),
        displacementIdr: Number(impDisp || 0),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Item dampak LP-TJSL disimpan");
      setImpRole("");
      setImpDesc("");
      setImpApproach("");
      setImpFormula("");
      setImpBefore("0");
      setImpAfter("0");
      setImpGross("0");
      setImpOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  // Compute Stage 04 totals
  const monetizedItems = impactItems.filter(
    (i) => i.monetizationType === "MONETIZED"
  );
  const totalGross = monetizedItems.reduce((s, i) => s + i.grossOutcome, 0);
  const totalNet = monetizedItems.reduce((s, i) => {
    const afterDw = i.grossOutcome * (1 - i.deadweightPct / 100);
    const afterAttr = afterDw * (1 - i.attributionPct / 100);
    return s + Math.max(0, afterAttr - i.displacementIdr);
  }, 0);
  const totalPv = totalNet / (1 + discountRate);
  const stage4Ratio = programInvestment > 0 ? totalPv / programInvestment : 0;

  return (
    <Card className="surface-card rounded-2xl overflow-hidden">
      <CardHeader className="border-b border-border/60 bg-muted/20 pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Layers className="size-4 text-primary" />
              Kertas Kerja Resmi 4 Tahap LP-TJSL-SROI (01–04)
            </CardTitle>
            <CardDescription>
              Kelola identifikasi stakeholder, pendekatan dampak (moneter &amp;
              non-moneter), komparasi sebelum–sesudah, dan tabel pemberian nilai.
            </CardDescription>
          </div>
          {canWrite && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Dialog open={stOpen} onOpenChange={setStOpen}>
                <DialogTrigger
                  render={
                    <Button variant="outline" size="sm">
                      <Users className="size-3.5 mr-1.5" />
                      + Stakeholder
                    </Button>
                  }
                />
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle>Tambah Stakeholder (LP-TJSL-01)</DialogTitle>
                    <DialogDescription>
                      Tambahkan kelompok penerima langsung, tidak langsung
                      (mis. konsumen), atau pendamping/Local Hero.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleAddStakeholder} className="space-y-3">
                    <div className="space-y-1">
                      <Label>Nama Stakeholder</Label>
                      <Input
                        required
                        placeholder="Mis. Halal Center Unsoed / Konsumen"
                        value={stName}
                        onChange={(e) => setStName(e.target.value)}
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label>Kategori</Label>
                        <Select
                          value={stCat}
                          onValueChange={(v) =>
                            setStCat(v as "DIRECT" | "INDIRECT" | "FACILITATOR")
                          }
                        >
                          <SelectTrigger>
                            <SelectValue>{CATEGORY_LABELS[stCat]}</SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="DIRECT">
                              Penerima Langsung
                            </SelectItem>
                            <SelectItem value="INDIRECT">
                              Penerima Tidak Langsung
                            </SelectItem>
                            <SelectItem value="FACILITATOR">
                              Pendamping / Local Hero
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label>Kode</Label>
                        <Input
                          placeholder="HALAL_CTR"
                          value={stCode}
                          onChange={(e) => setStCode(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label>PIC (Opsional)</Label>
                      <Input
                        placeholder="Nama penanggung jawab"
                        value={stPic}
                        onChange={(e) => setStPic(e.target.value)}
                      />
                    </div>
                    <DialogFooter>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setStOpen(false)}
                      >
                        Batal
                      </Button>
                      <Button type="submit" disabled={busy}>
                        {busy ? "Menyimpan..." : "Simpan"}
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>

              <Dialog open={impOpen} onOpenChange={setImpOpen}>
                <DialogTrigger
                  render={
                    <Button size="sm" disabled={stakeholders.length === 0}>
                      <Plus className="size-3.5 mr-1.5" />
                      Tambah Dampak
                    </Button>
                  }
                />
                <DialogContent className="sm:max-w-lg overflow-hidden">
                  <DialogHeader className="min-w-0">
                    <DialogTitle>Catat Dampak &amp; Pendekatan (01–04)</DialogTitle>
                    <DialogDescription>
                      Isi peran, dampak, jenis monetisasi, dan nilai
                      sebelum/sesudah program.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleAddImpact} className="space-y-3 min-w-0">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1 min-w-0">
                        <Label>Stakeholder</Label>
                        <Select value={impStId} onValueChange={setImpStId}>
                          <SelectTrigger className="w-full min-w-0">
                            <SelectValue>
                              <span className="block truncate">
                                {stakeholders.find((s) => s.id === impStId)
                                  ?.name ?? "Pilih Stakeholder"}
                              </span>
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {stakeholders.map((s) => (
                              <SelectItem key={s.id} value={s.id}>
                                {s.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label>Jenis Monetisasi</Label>
                        <Select
                          value={impMonType}
                          onValueChange={(v) =>
                            setImpMonType(v as "MONETIZED" | "NON_MONETIZED")
                          }
                        >
                          <SelectTrigger>
                            <SelectValue>
                              {impMonType === "MONETIZED"
                                ? "Dimonetisasi"
                                : "Tidak Dimonetisasi Langsung"}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="MONETIZED">
                              Dimonetisasi (Rp)
                            </SelectItem>
                            <SelectItem value="NON_MONETIZED">
                              Tidak Dimonetisasi Langsung
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label>Peran dalam Program</Label>
                      <Input
                        required
                        placeholder="Mis. Sebagai penerima fasilitasi sertifikat halal"
                        value={impRole}
                        onChange={(e) => setImpRole(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Dampak yang Ditimbulkan</Label>
                      <Input
                        required
                        placeholder="Mis. Peningkatan omzet / penghematan biaya urus mandiri"
                        value={impDesc}
                        onChange={(e) => setImpDesc(e.target.value)}
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label>Pendekatan / Sumber</Label>
                        <Input
                          placeholder="Wawancara / Selisih Omzet"
                          value={impApproach}
                          onChange={(e) => setImpApproach(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Formula / Catatan Monetisasi</Label>
                        <Input
                          placeholder="21 x Rp3.000.000"
                          value={impFormula}
                          onChange={(e) => setImpFormula(e.target.value)}
                        />
                      </div>
                    </div>
                    {impMonType === "MONETIZED" && (
                      <div className="grid gap-2 sm:grid-cols-3">
                        <div className="space-y-1">
                          <Label className="text-xs">Sebelum Bantuan (Rp)</Label>
                          <Input
                            type="number"
                            value={impBefore}
                            onChange={(e) => setImpBefore(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Setelah Bantuan (Rp)</Label>
                          <Input
                            type="number"
                            value={impAfter}
                            onChange={(e) => setImpAfter(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">
                            Gross Outcome (opsional)
                          </Label>
                          <Input
                            type="number"
                            value={impGross}
                            onChange={(e) => setImpGross(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Deadweight (%)</Label>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            value={impDw}
                            onChange={(e) => setImpDw(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Attribution (%)</Label>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            value={impAttr}
                            onChange={(e) => setImpAttr(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Displacement (Rp)</Label>
                          <Input
                            type="number"
                            min={0}
                            value={impDisp}
                            onChange={(e) => setImpDisp(e.target.value)}
                          />
                        </div>
                      </div>
                    )}
                    <DialogFooter>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setImpOpen(false)}
                      >
                        Batal
                      </Button>
                      <Button type="submit" disabled={busy}>
                        {busy ? "Menyimpan..." : "Simpan Dampak"}
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          )}
        </div>

        {/* 4 Stage Stepper Buttons */}
        <div className="flex flex-wrap gap-1.5 pt-3">
          {(
            [
              ["01", "01. Identifikasi Stakeholder"],
              ["02", "02. Pendekatan Dampak"],
              ["03", "03. Menghitung Dampak (Sebelum–Sesudah)"],
              ["04", "04. Pemberian Nilai"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setStage(k)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                stage === k
                  ? "bg-primary text-primary-foreground"
                  : "bg-background border border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {stage === "01" && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Stakeholder</TableHead>
                <TableHead>Kategori</TableHead>
                <TableHead>Peran &amp; Dampak Tercatat</TableHead>
                <TableHead>PIC</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stakeholders.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="text-center text-sm text-muted-foreground py-8"
                  >
                    Belum ada stakeholder. Klik <strong>+ Stakeholder</strong>{" "}
                    untuk menambahkan.
                  </TableCell>
                </TableRow>
              ) : (
                stakeholders.map((s) => {
                  const items = impactItems.filter(
                    (i) => i.stakeholderGroupId === s.id
                  );
                  return (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[11px]">
                          {CATEGORY_LABELS[s.category] ?? s.category}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {items.length > 0
                          ? items.map((i) => i.impactDescription).join("; ")
                          : "Belum ada item dampak"}
                      </TableCell>
                      <TableCell className="text-xs">
                        {s.pic || "—"}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        )}

        {stage === "02" && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Stakeholder &amp; Peran</TableHead>
                <TableHead>Pendekatan</TableHead>
                <TableHead>Status Monetisasi</TableHead>
                <TableHead>Sumber</TableHead>
                {canWrite && <TableHead className="text-right">Hapus</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {impactItems.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="text-center text-sm text-muted-foreground py-8"
                  >
                    Belum ada pendekatan dampak. Klik <strong>Tambah Dampak</strong>.
                  </TableCell>
                </TableRow>
              ) : (
                impactItems.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell>
                      <div className="font-medium text-sm">{i.stakeholderName}</div>
                      <div className="text-xs text-muted-foreground">
                        {i.roleInProgram}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs max-w-xs">
                      {i.approach || "—"}
                      {i.monetizationFormula && (
                        <div className="text-[11px] text-primary mt-0.5">
                          {i.monetizationFormula}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          i.monetizationType === "MONETIZED"
                            ? "default"
                            : "secondary"
                        }
                        className="text-[11px]"
                      >
                        {i.monetizationType === "MONETIZED"
                          ? "Dimonetisasi"
                          : "Tidak Dimonetisasi Langsung"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">{i.informationSource}</TableCell>
                    {canWrite && (
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={async () => {
                            await deleteProgramImpactItemAction(i.id, programId);
                            toast.success("Item dihapus");
                            router.refresh();
                          }}
                        >
                          <Trash2 className="size-3.5 text-muted-foreground" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        )}

        {stage === "03" && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Dampak (Dimonetisasi)</TableHead>
                <TableHead className="text-right">Sebelum Bantuan</TableHead>
                <TableHead className="text-right">Setelah Bantuan</TableHead>
                <TableHead className="text-right">Selisih / Gross</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {monetizedItems.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="text-center text-sm text-muted-foreground py-8"
                  >
                    Belum ada item dampak yang dimonetisasi.
                  </TableCell>
                </TableRow>
              ) : (
                monetizedItems.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell>
                      <div className="font-medium text-sm">{i.impactDescription}</div>
                      <div className="text-xs text-muted-foreground">
                        {i.stakeholderName}
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-xs">
                      {formatIDR(i.beforeValue)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-xs">
                      {formatIDR(i.afterValue)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-semibold text-primary">
                      {formatIDR(i.grossOutcome)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        )}

        {stage === "04" && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Uraian Outcome</TableHead>
                <TableHead className="text-right">Gross Outcome</TableHead>
                <TableHead className="text-right">Setelah Deadweight</TableHead>
                <TableHead className="text-right">Net (Setelah Attribution)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow className="bg-muted/20">
                <TableCell className="font-medium">
                  1. Input (Investasi Program)
                </TableCell>
                <TableCell className="text-right tabular-nums font-semibold">
                  {formatIDR(programInvestment)}
                </TableCell>
                <TableCell className="text-right text-xs text-muted-foreground">
                  —
                </TableCell>
                <TableCell className="text-right text-xs text-muted-foreground">
                  —
                </TableCell>
              </TableRow>
              {monetizedItems.map((i) => {
                const afterDw = i.grossOutcome * (1 - i.deadweightPct / 100);
                const afterAttr = Math.max(
                  0,
                  afterDw * (1 - i.attributionPct / 100) - i.displacementIdr
                );
                return (
                  <TableRow key={i.id}>
                    <TableCell className="text-sm">
                      {i.impactDescription}{" "}
                      <span className="text-xs text-muted-foreground">
                        ({i.stakeholderName})
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatIDR(i.grossOutcome)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatIDR(afterDw)} ({i.deadweightPct}%)
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-medium">
                      {formatIDR(afterAttr)} ({i.attributionPct}%)
                    </TableCell>
                  </TableRow>
                );
              })}
              <TableRow className="bg-muted/50 font-semibold">
                <TableCell>
                  Total Outcome → PV (r={(discountRate * 100).toFixed(1)}%) →
                  Rasio SROI
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatIDR(totalGross)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  PV: {formatIDR(totalPv)}
                </TableCell>
                <TableCell className="text-right tabular-nums text-primary">
                  SROI: {stage4Ratio.toFixed(2).replace(".", ",")} : 1
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
