"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, FileText, Sliders } from "lucide-react";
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
      const rRes = await recalculateProgramSroiAction(props.programId);
      if (!rRes.ok) {
        toast.error(rRes.error);
        return;
      }
      toast.success(
        `Model disimpan & SROI dihitung ulang: ${(rRes.sroiRatio ?? 0)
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
      const res = await publishReportAction({
        programId: props.programId,
        sroiResultId: props.latestResultId,
        title: `Laporan SROI — ${props.programName}`,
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
    <Card className="surface-card rounded-2xl">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Sliders className="size-4 text-primary" />
            Parameter Model SROI &amp; Uji Sensitivitas
          </CardTitle>
          <CardDescription>
            Ubah asumsi model untuk simulasi &amp; hitung ulang hasil SROI
            secara instan.
          </CardDescription>
        </div>
        {props.canPublish && props.latestResultId && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={handlePublishReport}
          >
            <FileText className="size-4 mr-1.5" />
            Terbitkan Laporan PDF
          </Button>
        )}
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSaveAndRecalc} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5">
              <Label htmlFor="m-horizon">Horizon Maks (Tahun)</Label>
              <Input
                id="m-horizon"
                type="number"
                min={1}
                max={30}
                value={horizonYears}
                onChange={(e) => setHorizonYears(e.target.value)}
                disabled={!props.canCalculate}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-disc">Discount Rate (%)</Label>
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
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-lag">Tahun Mulai Manfaat</Label>
              <Input
                id="m-lag"
                type="number"
                min={1}
                max={5}
                value={benefitStartYear}
                onChange={(e) => setBenefitStartYear(e.target.value)}
                disabled={!props.canCalculate}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Kebijakan Drop-off</Label>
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
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-thresh">Ambang Layak (x : 1)</Label>
              <Input
                id="m-thresh"
                type="number"
                step="0.1"
                min={0}
                value={eligibilityThreshold}
                onChange={(e) => setEligibilityThreshold(e.target.value)}
                disabled={!props.canCalculate}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-border">
            <div className="flex flex-wrap items-center gap-5 text-xs">
              <div className="flex items-center gap-2">
                <Switch
                  id="sw-sub"
                  checked={includeSubmitted}
                  onCheckedChange={setIncludeSubmitted}
                  disabled={!props.canCalculate}
                />
                <Label htmlFor="sw-sub" className="text-xs">
                  Ikutkan status Submitted
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="sw-sup"
                  checked={includeSupporting}
                  onCheckedChange={setIncludeSupporting}
                  disabled={!props.canCalculate}
                />
                <Label htmlFor="sw-sup" className="text-xs">
                  Hitung Indikator Pendukung
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="sw-ext"
                  checked={extrapolateToActive}
                  onCheckedChange={setExtrapolateToActive}
                  disabled={!props.canCalculate}
                />
                <Label htmlFor="sw-ext" className="text-xs">
                  Ekstrapolasi ke Populasi Aktif
                </Label>
              </div>
            </div>

            {props.canCalculate && (
              <Button type="submit" size="sm" disabled={busy}>
                <RefreshCw className="size-4 mr-1.5" />
                {busy ? "Menghitung..." : "Simpan & Hitung Ulang SROI"}
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
