"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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
  beneficiaryPopulation,
  respondentCount,
  investmentItems,
  onReset,
  onRunSroiAnalysis,
}: {
  fileNames: string[];
  initialStakeholders: MatrixStakeholderSummary[];
  initialMetrics: MatrixExtractedMetric[];
  warnings: string[];
  disabled: boolean;
  /** Total penerima manfaat yang diisi di form (untuk info cakupan sampel). */
  beneficiaryPopulation?: number;
  /** Total responden yang disurvei menurut form. */
  respondentCount?: number;
  /** Komponen Nilai Total Investasi Program dari form unggah. */
  investmentItems: Array<{ label: string; value: number }>;
  onReset: () => void;
  onRunSroiAnalysis: (
    virtualFile: File,
    suggestedProgramName?: string,
    bantuanInvestmentIdr?: number
  ) => void;
}) {
  const [metrics, setMetrics] =
    React.useState<MatrixExtractedMetric[]>(initialMetrics);
  const totalRespondents = initialStakeholders.reduce((sum, st) => sum + st.respondentCount, 0);
  const totalInvestmentIdr = investmentItems.reduce((sum, it) => sum + it.value, 0);

  function updateMetric(
    id: string,
    patch: Partial<MatrixExtractedMetric>
  ) {
    setMetrics((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...patch } : m))
    );
  }

  function addCustomMetric(stakeholder: string, respondentIndex?: number) {
    const st = initialStakeholders.find((s) => s.stakeholder === stakeholder);
    const firstResp =
      st?.respondents.find((r) => r.index === respondentIndex) ?? st?.respondents[0];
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
    const content = formatMatrixPreviewToDocument({
      fileName: fileNames.join(", "),
      stakeholders: initialStakeholders,
      metrics,
      bantuanItems: investmentItems,
    });

    const baseName =
      fileNames[0]?.replace(/\.[^.]+$/, "") || "matriks-survei";
    const virtualFile = new File([content], `${baseName}-verified.txt`, {
      type: "text/plain",
    });

    // Nilai investasi dikirim oleh form unggah (bukan dari pratinjau).
    onRunSroiAnalysis(virtualFile);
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
            Periksa angka hasil ekstraksi teks bebas dan centang indikator yang dihitung (anti double-counting).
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

      <div className="rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-xs">
        <span className="font-semibold text-primary">Nilai Total Investasi Program: </span>
        {totalInvestmentIdr > 0 ? (
          <>
            <strong className="tabular-nums">Rp {totalInvestmentIdr.toLocaleString("id-ID")}</strong>
            <span className="text-muted-foreground">
              {" "}
              ({investmentItems.map((it) => it.label).join(", ")}) — diisi di form unggah.
            </span>
          </>
        ) : (
          <span className="text-muted-foreground">
            belum diisi di form unggah; investasi akan diambil dari dokumen bila tersedia. Klik &ldquo;Ganti File&rdquo; untuk kembali ke form.
          </span>
        )}
      </div>

      {/* Daftar Stakeholder & Metrik Terekstrak (dikelompokkan per responden) */}
      <div className="space-y-4">
        <p className="text-[11px] text-muted-foreground">
          Total responden terbaca:{" "}
          <strong className="text-foreground tabular-nums">
            {totalRespondents}
            {beneficiaryPopulation && beneficiaryPopulation > 0
              ? ` dari ${beneficiaryPopulation} penerima manfaat`
              : ""}
          </strong>
          {beneficiaryPopulation && beneficiaryPopulation > (respondentCount ?? totalRespondents)
            ? " — laporan akan mencantumkan bahwa tidak semua penerima manfaat disurvei."
            : ""}
          {respondentCount !== undefined && respondentCount !== totalRespondents && (
            <span className="block text-amber-700">
              Catatan: form menyebut {respondentCount} responden disurvei, sedangkan file memuat {totalRespondents}{" "}
              responden. Laporan memakai angka dari form ({respondentCount}).
            </span>
          )}
        </p>
        {initialStakeholders.map((st) => (
          <StakeholderCard
            key={st.stakeholder}
            stakeholder={st}
            metrics={metrics.filter((m) => m.stakeholder === st.stakeholder)}
            onUpdate={updateMetric}
            onAdd={(respondentIndex) => addCustomMetric(st.stakeholder, respondentIndex)}
          />
        ))}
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

const CATEGORY_ORDER: MatrixMetricCategory[] = [
  "BENEFIT",
  "COST",
  "DEADWEIGHT",
  "ATTRIBUTION",
  "DISPLACEMENT",
  "DROPOFF",
  "INFO",
];

const byCategoryOrder = (a: MatrixExtractedMetric, b: MatrixExtractedMetric) =>
  CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category);

function summarize(list: MatrixExtractedMetric[]) {
  const sum = (cat: MatrixMetricCategory) =>
    list.filter((m) => m.category === cat && m.included).reduce((s, m) => s + m.value, 0);
  const avg = (cat: MatrixMetricCategory) => {
    const items = list.filter((m) => m.category === cat && m.included);
    return items.length ? items.reduce((s, m) => s + m.value, 0) / items.length : 0;
  };
  return {
    benefit: sum("BENEFIT"),
    cost: sum("COST"),
    dw: avg("DEADWEIGHT"),
    attr: avg("ATTRIBUTION"),
  };
}

function SummaryStrip({ list, avgLabel }: { list: MatrixExtractedMetric[]; avgLabel: string }) {
  const t = summarize(list);
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 px-3.5 py-2 bg-muted/20 border-b border-border text-[11px]">
      <div>
        <span className="text-muted-foreground">Manfaat Bruto/thn: </span>
        <strong className="tabular-nums">Rp {t.benefit.toLocaleString("id-ID")}</strong>
      </div>
      <div>
        <span className="text-muted-foreground">Biaya/Kerja Ekstra: </span>
        <strong className="tabular-nums">Rp {t.cost.toLocaleString("id-ID")}</strong>
      </div>
      <div>
        <span className="text-muted-foreground">{avgLabel} Deadweight: </span>
        <strong className="tabular-nums">{t.dw.toFixed(1)}%</strong>
      </div>
      <div>
        <span className="text-muted-foreground">{avgLabel} Attribution: </span>
        <strong className="tabular-nums">{t.attr.toFixed(1)}%</strong>
      </div>
    </div>
  );
}

function MetricRow({
  m,
  onUpdate,
}: {
  m: MatrixExtractedMetric;
  onUpdate: (id: string, patch: Partial<MatrixExtractedMetric>) => void;
}) {
  return (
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
                        onUpdate(m.id, { included: e.target.checked })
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
                          onUpdate(m.id, { label: e.target.value })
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
                          onUpdate(m.id, {
                            value: Number(e.target.value) || 0,
                          })
                        }
                        className="h-7 text-xs tabular-nums text-right"
                      />
                    </div>
                  </div>
  );
}

/** Kartu stakeholder dengan tab per responden: [Semua] [R1] … [Rn]. */
function StakeholderCard({
  stakeholder: st,
  metrics,
  onUpdate,
  onAdd,
}: {
  stakeholder: MatrixStakeholderSummary;
  metrics: MatrixExtractedMetric[];
  onUpdate: (id: string, patch: Partial<MatrixExtractedMetric>) => void;
  onAdd: (respondentIndex?: number) => void;
}) {
  // "all" = semua responden, selain itu nomor responden.
  const [tab, setTab] = React.useState<"all" | number>("all");

  const respondents = React.useMemo(() => {
    const known = st.respondents.map((r) => ({ ...r }));
    // Metrik dengan nomor responden yang tidak tercatat (mis. "Semua Responden") tetap ditampilkan.
    for (const m of metrics) {
      if (!known.some((r) => r.index === m.respondentIndex)) {
        known.push({ index: m.respondentIndex, name: m.respondentName, role: "", location: "" });
      }
    }
    return known.sort((a, b) => a.index - b.index);
  }, [st.respondents, metrics]);

  const metricsOf = (index: number) =>
    metrics.filter((m) => m.respondentIndex === index).sort(byCategoryOrder);
  const visible = tab === "all" ? respondents : respondents.filter((r) => r.index === tab);

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/40 px-3.5 py-2.5 border-b border-border">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-primary">{st.stakeholder}</span>
          <Badge variant="secondary" className="text-[11px]">
            {st.respondentCount} Responden
          </Badge>
        </div>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => onAdd(tab === "all" ? undefined : tab)}
        >
          <Plus className="size-3 mr-1" />
          Tambah Parameter{tab === "all" ? "" : ` (R${tab})`}
        </Button>
      </div>

      <SummaryStrip list={metrics} avgLabel="Rata2" />

      {/* Tab responden */}
      <div
        role="tablist"
        aria-label={`Responden ${st.stakeholder}`}
        className="flex gap-1.5 overflow-x-auto px-3.5 py-2 border-b border-border"
      >
        {[{ key: "all" as const, label: "Semua" }, ...respondents.map((r) => ({ key: r.index, label: `R${r.index}` }))].map(
          (t) => {
            const list = t.key === "all" ? metrics : metricsOf(t.key);
            const flagged = list.some((m) => !m.included || m.warningNote);
            const active = tab === t.key;
            const resp = t.key === "all" ? null : respondents.find((r) => r.index === t.key);
            return (
              <button
                key={String(t.key)}
                type="button"
                role="tab"
                aria-selected={active}
                title={resp ? resp.name : `Semua responden (${respondents.length})`}
                onClick={() => setTab(t.key)}
                className={`relative shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.label}
                <span className="ml-1 tabular-nums opacity-70">{list.length}</span>
                {flagged && (
                  <span
                    aria-label="ada parameter dinonaktifkan/peringatan"
                    className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-amber-500"
                  />
                )}
              </button>
            );
          }
        )}
      </div>

      <div className="max-h-[32rem] overflow-y-auto">
        {visible.map((r) => {
          const list = metricsOf(r.index);
          const detail = [r.role, r.location].filter(Boolean).join(", ");
          return (
            <section key={r.index} className="border-b border-border last:border-b-0">
              <div className="sticky top-0 z-10 flex flex-wrap items-baseline justify-between gap-2 bg-muted/60 px-3.5 py-1.5 backdrop-blur-sm">
                <p className="text-[11px] font-semibold">
                  Responden {r.index} — {r.name}
                  {detail && <span className="font-normal text-muted-foreground"> ({detail})</span>}
                </p>
                <span className="text-[10px] text-muted-foreground tabular-nums">{list.length} parameter</span>
              </div>
              {tab !== "all" && <SummaryStrip list={list} avgLabel="Responden" />}
              {list.length === 0 ? (
                <p className="px-3.5 py-3 text-[11px] text-muted-foreground">Belum ada parameter untuk responden ini.</p>
              ) : (
                <div className="divide-y divide-border">
                  {list.map((m) => (
                    <MetricRow key={m.id} m={m} onUpdate={onUpdate} />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
