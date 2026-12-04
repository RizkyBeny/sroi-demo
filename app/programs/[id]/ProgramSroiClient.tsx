"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  RefreshCw,
  FileText,
  Sliders,
  Calendar,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import { updateSroiModelAction } from "@/app/actions/program";
import { recalculateProgramSroiAction } from "@/app/actions/sroi";
import { publishReportAction } from "@/app/actions/monitoring";
import { Button } from "@/components/ui/button";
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
import { Switch } from "@/components/ui/switch";

interface ModelProps {
  programId: string;
  programName: string;
  waves: Array<{ id: string; name: string; code: string }>;
  selectedWaveId?: string;
  latestResultId?: string;
  horizonYears: number;
  discountRate: number;
  benefitStartYear: number;
  dropOffPolicy: string;
  eligibilityThreshold: number;
  includeSubmitted: boolean;
  includeSupporting: boolean;
  extrapolateToActive: boolean;
  canCalculate: boolean;
  canPublish: boolean;
}

export function ProgramSroiClient(props: ModelProps) {
  const router = useRouter();
  const [horizonYears, setHorizonYears] = React.useState(
    String(props.horizonYears)
  );
  const [discountRatePct, setDiscountRatePct] = React.useState(
    String(props.discountRate * 100)
  );
  const [benefitStartYear, setBenefitStartYear] = React.useState(
    String(props.benefitStartYear)
  );
  const [dropOffPolicy, setDropOffPolicy] = React.useState(props.dropOffPolicy);
  const [eligibilityThreshold, setEligibilityThreshold] = React.useState(
    String(props.eligibilityThreshold)
  );
  const [includeSubmitted, setIncludeSubmitted] = React.useState(
    props.includeSubmitted
  );
  const [includeSupporting, setIncludeSupporting] = React.useState(
    props.includeSupporting
  );
  const [extrapolateToActive, setExtrapolateToActive] = React.useState(
    props.extrapolateToActive
  );
  const [busy, setBusy] = React.useState(false);

  const activeWave = props.waves.find((w) => w.id === props.selectedWaveId);

  function handleWaveChange(val: string) {
    if (val === "__ALL__") {
      router.push(`/programs/${props.programId}?tab=sroi`);
    } else {
      router.push(`/programs/${props.programId}?tab=sroi&wave=${val}`);
    }
  }

  async function handleSaveAndRecalc(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const mRes = await updateSroiModelAction({
        programId: props.programId,
        horizonYears: Number(horizonYears),
        discountRate: Number(discountRatePct) / 100,
        benefitStartYear: Number(benefitStartYear),
        dropOffPolicy: dropOffPolicy as "CONSTANT" | "LINEAR",
        eligibilityThreshold: Number(eligibilityThreshold),
        includeSubmitted,
        includeSupporting,
        extrapolateToActive,
      });
      if (!mRes.ok) {
        toast.error(mRes.error);
        return;
      }
      const rRes = await recalculateProgramSroiAction(
        props.programId,
        props.selectedWaveId || undefined
      );
      if (!rRes.ok) {
        toast.error(rRes.error);
        return;
      }
      toast.success(
        `Model disimpan & SROI ${activeWave ? `(${activeWave.name}) ` : ""}dihitung ulang: ${(
          rRes.sroiRatio ?? 0
        )
          .toFixed(2)
          .replace(".", ",")} : 1`
      );
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handlePublishReport() {
    if (!props.latestResultId) {
      toast.error("Hitung SROI terlebih dahulu sebelum menerbitkan laporan.");
      return;
    }
    setBusy(true);
    try {
      const periodSuffix = activeWave ? ` — ${activeWave.name}` : "";
      const res = await publishReportAction({
        programId: props.programId,
        sroiResultId: props.latestResultId,
        title: `Laporan SROI — ${props.programName}${periodSuffix}`,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Laporan SROI resmi diterbitkan");
      router.push(`/reports/${res.reportId}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="surface-card rounded-2xl overflow-hidden">
      <CardHeader className="border-b border-border/60 bg-muted/20 pb-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base flex items-center gap-2">
              <Sliders className="size-4 text-primary" />
              Kalkulasi &amp; Asumsi SROI per Periode
            </CardTitle>
            <CardDescription>
              Pilih periode bantuan yang ingin dihitung, lalu sesuaikan asumsi
              proyeksi dampak sesuai karakteristik program.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {props.waves.length > 0 && (
              <div className="flex items-center gap-2">
                <Label
                  htmlFor="sroi-period-select"
                  className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1"
                >
                  <Calendar className="size-3.5" aria-hidden="true" />
                  Periode:
                </Label>
                <Select
                  value={props.selectedWaveId || "__ALL__"}
                  onValueChange={handleWaveChange}
                >
                  <SelectTrigger
                    id="sroi-period-select"
                    className="w-56 min-h-[40px] bg-background"
                  >
                    <SelectValue>
                      {activeWave
                        ? activeWave.name
                        : "Semua Periode (Gabungan)"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__ALL__">
                      Semua Periode (Gabungan)
                    </SelectItem>
                    {props.waves.map((w) => (
                      <SelectItem key={w.id} value={w.id}>
                        {w.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-5">
        <form onSubmit={handleSaveAndRecalc} className="space-y-6">
          {/* Bagian 1: Asumsi Metodologi SROI */}
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Info className="size-3.5 text-primary" />
              Asumsi Proyeksi Dampak (Metodologi SROI)
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-xl border border-border/70 bg-background/60 p-3 space-y-1.5">
                <Label htmlFor="m-horizon" className="text-xs font-semibold">
                  Horizon Maks (Tahun)
                </Label>
                <Input
                  id="m-horizon"
                  type="number"
                  min={1}
                  max={30}
                  value={horizonYears}
                  onChange={(e) => setHorizonYears(e.target.value)}
                  disabled={!props.canCalculate}
                />
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Lama manfaat program bertahan (mis. tanaman kopi 5 tahun).
                </p>
              </div>

              <div className="rounded-xl border border-border/70 bg-background/60 p-3 space-y-1.5">
                <Label htmlFor="m-disc" className="text-xs font-semibold">
                  Discount Rate (%)
                </Label>
                <Input
                  id="m-disc"
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={discountRatePct}
                  onChange={(e) => setDiscountRatePct(e.target.value)}
                  disabled={!props.canCalculate}
                />
                {props.canCalculate && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setDiscountRatePct("5.5")}
                      className={`rounded px-1.5 py-0.5 text-[10px] border transition-colors ${
                        discountRatePct === "5.5"
                          ? "bg-primary/10 border-primary/40 text-primary font-medium"
                          : "border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      5,5% (TJSL)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountRatePct("10")}
                      className={`rounded px-1.5 py-0.5 text-[10px] border transition-colors ${
                        discountRatePct === "10"
                          ? "bg-primary/10 border-primary/40 text-primary font-medium"
                          : "border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      10% (Konservatif)
                    </button>
                  </div>
                )}
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Diskonto nilai masa depan (TJSL: 5,5%, Konservatif: 10%).
                </p>
              </div>

              <div className="rounded-xl border border-border/70 bg-background/60 p-3 space-y-1.5">
                <Label htmlFor="m-lag" className="text-xs font-semibold">
                  Tahun Mulai Manfaat
                </Label>
                <Input
                  id="m-lag"
                  type="number"
                  min={1}
                  max={5}
                  value={benefitStartYear}
                  onChange={(e) => setBenefitStartYear(e.target.value)}
                  disabled={!props.canCalculate}
                />
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Tahun ke berapa dampak mulai terasa (mis. panen tahun ke-1/2).
                </p>
              </div>

              <div className="rounded-xl border border-border/70 bg-background/60 p-3 space-y-1.5">
                <Label className="text-xs font-semibold">
                  Kebijakan Drop-off
                </Label>
                <Select
                  value={dropOffPolicy}
                  onValueChange={setDropOffPolicy}
                  disabled={!props.canCalculate}
                >
                  <SelectTrigger>
                    <SelectValue>
                      {dropOffPolicy === "LINEAR" ? "Menurun Linear" : "Konstan"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CONSTANT">Konstan</SelectItem>
                    <SelectItem value="LINEAR">Menurun Linear</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Pola penyusutan manfaat tiap tahun: tetap atau turun bertahap.
                </p>
              </div>

              <div className="rounded-xl border border-border/70 bg-background/60 p-3 space-y-1.5">
                <Label htmlFor="m-thresh" className="text-xs font-semibold">
                  Ambang Layak (x : 1)
                </Label>
                <Input
                  id="m-thresh"
                  type="number"
                  step="0.1"
                  min={0}
                  value={eligibilityThreshold}
                  onChange={(e) => setEligibilityThreshold(e.target.value)}
                  disabled={!props.canCalculate}
                />
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Batas minimal rasio agar program layak (standar SROI: &gt; 1).
                </p>
              </div>
            </div>
          </div>

          {/* Bagian 2: Opsi Cakupan Data & Toolbar Aksi */}
          <div className="rounded-xl bg-muted/40 border border-border/60 p-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <label
                htmlFor="sw-sub"
                className="flex items-start gap-2.5 cursor-pointer"
              >
                <Switch
                  id="sw-sub"
                  checked={includeSubmitted}
                  onCheckedChange={setIncludeSubmitted}
                  disabled={!props.canCalculate}
                  className="mt-0.5"
                />
                <div className="space-y-0.5">
                  <div className="text-xs font-medium">
                    Ikutkan status Submitted
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug">
                    Hitung juga survei yang belum selesai diverifikasi reviewer.
                  </p>
                </div>
              </label>

              <label
                htmlFor="sw-sup"
                className="flex items-start gap-2.5 cursor-pointer"
              >
                <Switch
                  id="sw-sup"
                  checked={includeSupporting}
                  onCheckedChange={setIncludeSupporting}
                  disabled={!props.canCalculate}
                  className="mt-0.5"
                />
                <div className="space-y-0.5">
                  <div className="text-xs font-medium">
                    Hitung Indikator Pendukung
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug">
                    Sertakan dampak sekunder di luar indikator ekonomi utama.
                  </p>
                </div>
              </label>

              <label
                htmlFor="sw-ext"
                className="flex items-start gap-2.5 cursor-pointer"
              >
                <Switch
                  id="sw-ext"
                  checked={extrapolateToActive}
                  onCheckedChange={setExtrapolateToActive}
                  disabled={!props.canCalculate}
                  className="mt-0.5"
                />
                <div className="space-y-0.5">
                  <div className="text-xs font-medium">
                    Ekstrapolasi ke Populasi Aktif
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug">
                    Proyeksikan hasil sampel survei ke seluruh anggota program.
                  </p>
                </div>
              </label>
            </div>

            {(props.canCalculate || props.canPublish) && (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-border/60">
                <p className="text-xs text-muted-foreground">
                  {props.latestResultId
                    ? `Hasil SROI ${activeWave ? `untuk ${activeWave.name}` : "gabungan"} siap diterbitkan menjadi laporan resmi.`
                    : "Jalankan perhitungan SROI terlebih dahulu sebelum menerbitkan laporan PDF."}
                </p>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  {props.canCalculate && (
                    <Button
                      type="submit"
                      variant={props.latestResultId ? "outline" : "default"}
                      disabled={busy}
                      className="min-h-[44px] px-4"
                    >
                      <RefreshCw className="size-4 mr-2" aria-hidden="true" />
                      {busy
                        ? "Menghitung..."
                        : activeWave
                          ? `Hitung SROI (${activeWave.name})`
                          : "Simpan & Hitung SROI"}
                    </Button>
                  )}

                  {props.canPublish && (
                    <Button
                      type="button"
                      variant={props.latestResultId ? "default" : "outline"}
                      disabled={busy || !props.latestResultId}
                      onClick={handlePublishReport}
                      className="min-h-[44px] px-4"
                    >
                      <FileText className="size-4 mr-2" aria-hidden="true" />
                      {activeWave
                        ? `Terbitkan SROI (${activeWave.name})`
                        : "Terbitkan Laporan SROI (PDF)"}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
