"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  formatMatrixPreviewToDocument,
  type MatrixExtractedMetric,
  type MatrixMetricCategory,
  type MatrixStakeholderSummary,
} from "@/app/lib/rawSurveyMatrixParser";

const CATEGORY_LABELS: Record<MatrixMetricCategory, string> = {
  BENEFIT: "Manfaat (Benefit)",
  COST: "Biaya / Kerja Ekstra",
  DEADWEIGHT: "Deadweight (%)",
  ATTRIBUTION: "Attribution (%)",
  DISPLACEMENT: "Displacement (Rp)",
  DROPOFF: "Drop-off (Tahun)",
  INFO: "Non-Moneter",
};

export function DocMatrixPreviewPanel({
  fileNames,
  initialStakeholders,
  initialMetrics,
  warnings,
  disabled,
  onReset,
  onRunSroiAnalysis,
}: {
  fileNames: string[];
  initialStakeholders: MatrixStakeholderSummary[];
  initialMetrics: MatrixExtractedMetric[];
  warnings: string[];
  disabled: boolean;
  onReset: () => void;
  onRunSroiAnalysis: (
    virtualFile: File,
    suggestedProgramName?: string,
    bantuanInvestmentIdr?: number
  ) => void;
}) {
  const [metrics, setMetrics] =
    React.useState<MatrixExtractedMetric[]>(initialMetrics);
  const [bantuanEnabled, setBantuanEnabled] = React.useState(true);
  const [bantuanItems, setBantuanItems] = React.useState<
    Array<{ label: string; value: string }>
  >([{ label: "Nilai Bantuan Program", value: "" }]);

  const totalBantuanIdr = React.useMemo(() => {
    if (!bantuanEnabled) return 0;
    return bantuanItems.reduce((sum, item) => {
      const cleaned = Number(item.value.replace(/[^0-9.-]/g, ""));
      return sum + (Number.isFinite(cleaned) && cleaned > 0 ? cleaned : 0);
    }, 0);
  }, [bantuanEnabled, bantuanItems]);

  function updateMetric(
    id: string,
    patch: Partial<MatrixExtractedMetric>
  ) {
    setMetrics((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...patch } : m))
    );
  }

  function addCustomMetric(stakeholder: string) {
    const st = initialStakeholders.find((s) => s.stakeholder === stakeholder);
    const firstResp = st?.respondents[0];
    const newId = `custom_${Date.now()}`;
    setMetrics((prev) => [
      ...prev,
      {
        id: newId,
        stakeholder,
        respondentIndex: firstResp?.index ?? 1,
        respondentName: firstResp?.name ?? "Semua Responden",
        pillar: "Ekonomi",
        question: "Parameter Tambahan",
        rawText: "Ditambahkan manual pada pratinjau",
        label: "Parameter manfaat tambahan",
        category: "BENEFIT",
        value: 0,
        unit: "Rp/thn",
        included: true,
      },
    ]);
  }

  function handleConfirmAndAnalyze() {
    const validBantuan = bantuanEnabled
      ? bantuanItems
          .map((b) => ({
            label: b.label.trim() || "Nilai Bantuan",
            value: Number(b.value.replace(/[^0-9.-]/g, "")) || 0,
          }))
          .filter((b) => b.value > 0)
      : [];

    const content = formatMatrixPreviewToDocument({
      fileName: fileNames.join(", "),
      stakeholders: initialStakeholders,
      metrics,
      bantuanItems: validBantuan,
    });

    const baseName =
      fileNames[0]?.replace(/\.[^.]+$/, "") || "matriks-survei";
    const virtualFile = new File([content], `${baseName}-verified.txt`, {
      type: "text/plain",
    });

    onRunSroiAnalysis(
      virtualFile,
      undefined,
      totalBantuanIdr > 0 ? totalBantuanIdr : undefined
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-3.5 py-2.5">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="size-4" />
            Pratinjau &amp; Koreksi Data Matriks Survei ({fileNames.join(", ")})
          </p>
          <p className="text-[11px] text-muted-foreground">
            Periksa angka hasil ekstraksi teks bebas, centang indikator yang dihitung (anti double-counting), dan isi Nilai Bantuan sebagai pembagi SROI.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={onReset}
          disabled={disabled}
        >
          <RotateCcw className="size-3.5 mr-1" />
          Ganti File
        </Button>
      </div>

      {warnings.length > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-1 text-xs text-amber-800 dark:text-amber-300">
          <p className="font-semibold flex items-center gap-1.5">
            <AlertTriangle className="size-4" />
            Periksa Format Angka Berikut (Terdeteksi Kemungkinan Salah Ketik):
          </p>
          {warnings.map((w, i) => (
            <p key={i}>• {w}</p>
          ))}
        </div>
      )}

      {/* Toggle Pilar / Aspek Khusus: Nilai Bantuan (Pembagi SROI) */}
      <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Switch
              id="matrix-toggle-bantuan"
              checked={bantuanEnabled}
              onCheckedChange={setBantuanEnabled}
            />
            <div>
              <Label
                htmlFor="matrix-toggle-bantuan"
                className="text-xs font-semibold text-primary cursor-pointer"
              >
                Aspek Khusus: Nilai Bantuan (Pembagi SROI = PV ÷ Nilai Bantuan)
              </Label>
              <p className="text-[11px] text-muted-foreground">
                File kuesioner mentah biasanya tidak mencantumkan nilai bantuan/investasi program. Isi di sini agar SROI dihitung akurat.
              </p>
            </div>
          </div>
          {bantuanEnabled && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() =>
                setBantuanItems((prev) => [
                  ...prev,
                  { label: `Komponen Bantuan ${prev.length + 1}`, value: "" },
                ])
              }
            >
              <Plus className="size-3 mr-1" />
              Tambah Sub-Bantuan
            </Button>
          )}
        </div>

        {bantuanEnabled && (
          <div className="space-y-2">
            {bantuanItems.map((b, bIdx) => (
              <div
                key={bIdx}
                className="grid gap-2 sm:grid-cols-[1fr_190px_auto] items-center"
              >
                <Input
                  value={b.label}
                  onChange={(e) =>
                    setBantuanItems((prev) =>
                      prev.map((row, idx) =>
                        idx === bIdx ? { ...row, label: e.target.value } : row
                      )
                    )
                  }
                  placeholder="Nama komponen bantuan (mis. Bibit Kopi)"
                  className="h-8 text-xs bg-background"
                />
                <Input
                  type="number"
                  min={0}
                  value={b.value}
                  onChange={(e) =>
                    setBantuanItems((prev) =>
                      prev.map((row, idx) =>
                        idx === bIdx ? { ...row, value: e.target.value } : row
                      )
                    )
                  }
                  placeholder="Nominal (Rp)"
                  className="h-8 text-xs tabular-nums bg-background"
                />
                {bantuanItems.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() =>
                      setBantuanItems((prev) =>
                        prev.filter((_, idx) => idx !== bIdx)
                      )
                    }
                    className="h-8 px-2 text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-primary/20 pt-2 text-xs font-semibold">
              <span>Total Nilai Bantuan (Pembagi SROI)</span>
              <span className="tabular-nums text-primary">
                Rp {totalBantuanIdr.toLocaleString("id-ID")}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Daftar Stakeholder & Metrik Terekstrak */}
      <div className="space-y-4">
        {initialStakeholders.map((st) => {
          const stMetrics = metrics.filter(
            (m) => m.stakeholder === st.stakeholder
          );
          const totalBenefit = stMetrics
            .filter((m) => m.category === "BENEFIT" && m.included)
            .reduce((s, m) => s + m.value, 0);
          const totalCost = stMetrics
            .filter((m) => m.category === "COST" && m.included)
            .reduce((s, m) => s + m.value, 0);
          const dwList = stMetrics.filter(
            (m) => m.category === "DEADWEIGHT" && m.included
          );
          const avgDw =
            dwList.length > 0
              ? dwList.reduce((s, m) => s + m.value, 0) / dwList.length
              : 0;
          const attrList = stMetrics.filter(
            (m) => m.category === "ATTRIBUTION" && m.included
          );
          const avgAttr =
            attrList.length > 0
              ? attrList.reduce((s, m) => s + m.value, 0) / attrList.length
              : 0;

          return (
            <div
              key={st.stakeholder}
              className="rounded-xl border border-border bg-card overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/40 px-3.5 py-2.5 border-b border-border">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-primary">
                    {st.stakeholder}
                  </span>
                  <Badge variant="secondary" className="text-[11px]">
                    {st.respondentCount} Responden
                  </Badge>
                  <span className="text-[11px] text-muted-foreground">
                    ({st.respondents.map((r) => r.name).join(", ")})
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => addCustomMetric(st.stakeholder)}
                >
                  <Plus className="size-3 mr-1" />
                  Tambah Parameter
                </Button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 px-3.5 py-2 bg-muted/20 border-b border-border text-[11px]">
                <div>
                  <span className="text-muted-foreground">Manfaat Bruto/thn: </span>
                  <strong className="tabular-nums">
                    Rp {totalBenefit.toLocaleString("id-ID")}
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Biaya/Kerja Ekstra: </span>
                  <strong className="tabular-nums">
                    Rp {totalCost.toLocaleString("id-ID")}
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Rata2 Deadweight: </span>
                  <strong className="tabular-nums">{avgDw.toFixed(1)}%</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Rata2 Attribution: </span>
                  <strong className="tabular-nums">{avgAttr.toFixed(1)}%</strong>
                </div>
              </div>

              <div className="divide-y divide-border max-h-96 overflow-y-auto">
                {stMetrics.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3 grid gap-2 sm:grid-cols-[auto_1fr_140px_140px] items-start text-xs ${
                      !m.included ? "opacity-55 bg-muted/20" : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={m.included}
                      onChange={(e) =>
                        updateMetric(m.id, { included: e.target.checked })
                      }
                      className="mt-1 size-4 accent-primary cursor-pointer"
                      aria-label={`Sertakan ${m.label}`}
                    />
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px]">
                          {m.respondentName}
                        </Badge>
                        <Badge variant="secondary" className="text-[10px]">
                          {m.pillar}
                        </Badge>
                        {m.overlapNote && (
                          <Badge
                            variant="outline"
                            className="text-[10px] border-amber-500/50 text-amber-700"
                          >
                            {m.overlapNote}
                          </Badge>
                        )}
                        {m.warningNote && (
                          <Badge
                            variant="destructive"
                            className="text-[10px]"
                          >
                            {m.warningNote}
                          </Badge>
                        )}
                      </div>
                      <Input
                        value={m.label}
                        onChange={(e) =>
                          updateMetric(m.id, { label: e.target.value })
                        }
                        className="h-7 text-xs font-medium"
                      />
                      <p className="text-[11px] text-muted-foreground break-words">
                        Teks asli: &ldquo;{m.rawText}&rdquo;
                      </p>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] text-muted-foreground block">
                        Kategori
                      </span>
                      <span className="text-[11px] font-medium block">
                        {CATEGORY_LABELS[m.category]}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] text-muted-foreground block">
                        Nilai ({m.unit})
                      </span>
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        value={m.value}
                        onChange={(e) =>
                          updateMetric(m.id, {
                            value: Number(e.target.value) || 0,
                          })
                        }
                        className="h-7 text-xs tabular-nums text-right"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex justify-end pt-2">
        <Button
          type="button"
          onClick={handleConfirmAndAnalyze}
          disabled={disabled}
        >
          <Sparkles className="size-4 mr-1.5" />
          Jalankan Analisis SROI dari Data Terverifikasi
        </Button>
      </div>
    </div>
  );
}
