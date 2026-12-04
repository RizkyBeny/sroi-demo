"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  Upload,
  FileText,
  Trash2,
  Clock,
  X,
  ArrowRight,
  CheckCircle2,
  Circle,
  Loader2,
  Camera,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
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
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTimeID, formatSroiRatio } from "@/lib/formatters";
import {
  AI_ANALYZER_STORAGE_KEY,
  type SavedAiAnalysis,
} from "./components/AiReportDocument";
import { OcrPhotoPanel } from "./components/OcrPhotoPanel";
import { DocMatrixPreviewPanel } from "./components/DocMatrixPreviewPanel";
import type { RawSurveyMatrixResult } from "@/app/lib/rawSurveyMatrixParser";

const PIPELINE_STAGES = [
  {
    key: "extracting",
    title: "Ekstraksi Dokumen Survei",
    desc: "Membaca sheet Excel/CSV, tabel Word, atau teks PDF",
  },
  {
    key: "formulating",
    title: "Prompt A — SROI Formulator",
    desc: "Memetakan stakeholder, outcome, proxy & faktor koreksi",
  },
  {
    key: "calculating",
    title: "Mesin Hitung Deterministik",
    desc: "Mengunci Gross → Deadweight → Net Outcome → PV (5,5%) & Rasio SROI",
  },
  {
    key: "writing",
    title: "Prompt B — Report Writer",
    desc: "Menyusun narasi resmi 13 bagian laporan SROI",
  },
  {
    key: "guardrails",
    title: "Server Guardrails",
    desc: "Number-Diff Checker & verifikasi gerbang proxy",
  },
];

export function AiAnalyzerClient() {
  const router = useRouter();
  const [inputMode, setInputMode] = React.useState<"doc" | "ocr">("doc");
  const [files, setFiles] = React.useState<File[]>([]);
  const [programName, setProgramName] = React.useState("");
  const [totalInvestment, setTotalInvestment] = React.useState("");
  const [horizonYears, setHorizonYears] = React.useState("1");
  const [discountRatePct, setDiscountRatePct] = React.useState("5.5");
  const [notes, setNotes] = React.useState("");

  const [analyzing, setAnalyzing] = React.useState(false);
  const [parsingMatrix, setParsingMatrix] = React.useState(false);
  const [matrixPreview, setMatrixPreview] =
    React.useState<RawSurveyMatrixResult | null>(null);
  const [progressState, setProgressState] = React.useState<{
    stage: string;
    percent: number;
    label: string;
  }>({ stage: "extracting", percent: 0, label: "" });
  const [elapsedSec, setElapsedSec] = React.useState(0);

  const [history, setHistory] = React.useState<SavedAiAnalysis[]>([]);

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(AI_ANALYZER_STORAGE_KEY);
      if (raw) {
        setHistory(JSON.parse(raw) as SavedAiAnalysis[]);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  React.useEffect(() => {
    if (!analyzing) {
      setElapsedSec(0);
      return;
    }
    const timer = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [analyzing]);

  function saveToHistory(entry: SavedAiAnalysis) {
    const next = [entry, ...history].slice(0, 10);
    setHistory(next);
    try {
      localStorage.setItem(AI_ANALYZER_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }

  function removeFromHistory(id: string) {
    const next = history.filter((h) => h.id !== id);
    setHistory(next);
    try {
      localStorage.setItem(AI_ANALYZER_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function handleFileAdd(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length === 0) return;
    setFiles((prev) => [...prev, ...selected]);
    e.target.value = "";
  }

  async function runAnalysisWithFiles(
    targetFiles: File[],
    overrideProgramName?: string,
    overrideInvestmentIdr?: number
  ) {
    if (targetFiles.length === 0) {
      toast.error("Pilih minimal 1 dokumen survei (.xlsx, .csv, .docx, .pdf).");
      return;
    }

    setAnalyzing(true);
    setProgressState({
      stage: "extracting",
      percent: 10,
      label: "Mengunggah dan menyiapkan dokumen...",
    });

    try {
      const fd = new FormData();
      for (const f of targetFiles) {
        fd.append("files", f);
      }
      const effProgramName = (overrideProgramName ?? programName).trim();
      if (effProgramName) fd.append("programName", effProgramName);
      if (overrideInvestmentIdr && overrideInvestmentIdr > 0) {
        fd.append("totalInvestment", String(overrideInvestmentIdr));
      } else if (totalInvestment.trim()) {
        fd.append("totalInvestment", totalInvestment.trim());
      }
      if (horizonYears.trim()) fd.append("horizonYears", horizonYears.trim());
      if (discountRatePct.trim())
        fd.append("discountRatePct", discountRatePct.trim());
      if (notes.trim()) fd.append("notes", notes.trim());

      const res = await fetch("/api/ai-analyzer", {
        method: "POST",
        body: fd,
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        toast.error(errData.error || "Gagal menganalisis dokumen.");
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finalAnalysis: SavedAiAnalysis["analysis"] | null = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          const evt = JSON.parse(line);
          if (evt.type === "progress") {
            setProgressState({
              stage: evt.stage,
              percent: evt.percent,
              label: evt.label,
            });
          } else if (evt.type === "error") {
            toast.error(evt.error || "Gagal menganalisis dokumen.");
            return;
          } else if (evt.type === "done" && evt.analysis) {
            finalAnalysis = evt.analysis;
            setProgressState({
              stage: "guardrails",
              percent: 100,
              label: "Selesai! Membuka laporan SROI...",
            });
          }
        }
      }

      if (!finalAnalysis) {
        toast.error("Stream selesai tanpa hasil analisis.");
        return;
      }

      const id = crypto.randomUUID();
      const entry: SavedAiAnalysis = {
        id,
        createdAt: new Date().toISOString(),
        fileNames: targetFiles.map((f) => f.name),
        analysis: finalAnalysis,
      };
      saveToHistory(entry);
      toast.success("Analisis SROI selesai!");
      router.push(`/ai-analyzer/report/${id}`);
    } catch {
      toast.error("Terjadi kesalahan jaringan saat menghubungi AI.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (files.length === 0) {
      toast.error("Pilih minimal 1 dokumen survei (.xlsx, .csv, .docx, .pdf).");
      return;
    }

    const hasSpreadsheet = files.some((f) =>
      /\.(xlsx|xls|csv)$/i.test(f.name)
    );
    if (hasSpreadsheet) {
      setParsingMatrix(true);
      try {
        const fd = new FormData();
        for (const f of files) fd.append("files", f);
        const res = await fetch("/api/ai-analyzer/doc-parse", {
          method: "POST",
          body: fd,
        });
        if (res.ok) {
          const parsed = (await res.json()) as RawSurveyMatrixResult;
          if (parsed.isMatrix && parsed.metrics.length > 0) {
            setMatrixPreview(parsed);
            toast.success(
              `Berhasil mengekstrak ${parsed.metrics.length} indikator dari ${parsed.stakeholders.length} kelompok stakeholder.`
            );
            return;
          }
        }
      } catch {
        // Fallback ke analisis langsung jika gagal parse matriks
      } finally {
        setParsingMatrix(false);
      }
    }

    await runAnalysisWithFiles(files);
  }

  const activeStageIdx = PIPELINE_STAGES.findIndex(
    (s) => s.key === progressState.stage
  );

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className={inputMode === "ocr" ? "lg:col-span-3 space-y-4" : "lg:col-span-2 space-y-4"}>
        {/* Live Progress Card when Analyzing */}
        {analyzing && (
          <Card className="surface-card rounded-2xl border-primary/30 bg-primary/[0.03]">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base flex items-center gap-2 text-primary">
                  <Loader2 className="size-4 animate-spin" />
                  Sedang Menganalisis Dokumen SROI...
                </CardTitle>
                <Badge variant="secondary" className="tabular-nums font-mono">
                  {progressState.percent}% • {elapsedSec}d
                </Badge>
              </div>
              <CardDescription>{progressState.label}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Progress value={progressState.percent} className="h-2" />
              <div className="grid gap-2 sm:grid-cols-5">
                {PIPELINE_STAGES.map((st, idx) => {
                  const isDone = idx < activeStageIdx || progressState.percent === 100;
                  const isCurrent =
                    idx === activeStageIdx && progressState.percent < 100;
                  return (
                    <div
                      key={st.key}
                      className={cn(
                        "rounded-xl border p-2.5 text-xs transition-colors",
                        isCurrent
                          ? "border-primary bg-primary/10"
                          : isDone
                          ? "border-primary/30 bg-card"
                          : "border-border/60 bg-muted/20 opacity-60"
                      )}
                    >
                      <div className="flex items-center gap-1.5 font-semibold">
                        {isDone ? (
                          <CheckCircle2 className="size-3.5 text-primary shrink-0" />
                        ) : isCurrent ? (
                          <Loader2 className="size-3.5 text-primary animate-spin shrink-0" />
                        ) : (
                          <Circle className="size-3.5 text-muted-foreground shrink-0" />
                        )}
                        <span className="truncate">{st.title}</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
                        {st.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        <Card className="surface-card rounded-2xl">
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Sparkles className="size-4 text-primary" />
                  {inputMode === "ocr"
                    ? "Scan Foto Formulir Survei (OCR + DeepSeek)"
                    : "Unggah Dokumen Survei (Pipeline 2-Tahap + Mesin Deterministik)"}
                </CardTitle>
                <CardDescription className="mt-1">
                  {inputMode === "ocr"
                    ? "Unggah 1 foto formulir kertas untuk dibaca oleh Tesseract.js, dirapikan DeepSeek, lalu Anda verifikasi sebelum analisis SROI."
                    : "Mendukung multi-file .xlsx, .csv, .docx, .pdf. Prompt A memformulasi komponen, mesin kode mengunci angka SROI, dan Prompt B menyusun laporan 13 bagian."}
                </CardDescription>
              </div>
              <div className="inline-flex rounded-xl bg-muted p-1 gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setInputMode("doc")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                    inputMode === "doc"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Upload className="size-3.5" />
                  Dokumen
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode("ocr")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                    inputMode === "ocr"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Camera className="size-3.5" />
                  Scan Foto (OCR)
                </button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {inputMode === "ocr" ? (
              <OcrPhotoPanel
                disabled={analyzing}
                onRunSroiAnalysis={(file, suggestedProgramName, bantuanInvestmentIdr) =>
                  void runAnalysisWithFiles([file], suggestedProgramName, bantuanInvestmentIdr)
                }
              />
            ) : matrixPreview ? (
              <DocMatrixPreviewPanel
                fileNames={files.map((f) => f.name)}
                initialStakeholders={matrixPreview.stakeholders}
                initialMetrics={matrixPreview.metrics}
                warnings={matrixPreview.warnings}
                disabled={analyzing}
                onReset={() => setMatrixPreview(null)}
                onRunSroiAnalysis={(
                  virtualFile,
                  suggestedProgramName,
                  bantuanInvestmentIdr
                ) =>
                  void runAnalysisWithFiles(
                    [virtualFile],
                    suggestedProgramName,
                    bantuanInvestmentIdr
                  )
                }
              />
            ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-xl border border-dashed border-border bg-muted/20 p-4 space-y-2.5">
                <Label
                  htmlFor="ai-files"
                  className="text-xs font-medium flex items-center gap-1.5"
                >
                  <Upload className="size-4 text-primary" />
                  Pilih Dokumen Survei (bisa lebih dari satu file)
                </Label>
                <Input
                  id="ai-files"
                  type="file"
                  multiple
                  accept=".xlsx,.xls,.csv,.docx,.pdf"
                  onChange={handleFileAdd}
                  disabled={analyzing}
                />
                {files.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {files.map((f, idx) => (
                      <Badge
                        key={`${f.name}-${idx}`}
                        variant="secondary"
                        className="gap-1 pr-1"
                      >
                        <FileText className="size-3" />
                        <span className="max-w-[180px] truncate">{f.name}</span>
                        <button
                          type="button"
                          aria-label={`Hapus ${f.name}`}
                          onClick={() =>
                            setFiles((prev) => prev.filter((_, i) => i !== idx))
                          }
                          disabled={analyzing}
                          className="ml-1 rounded-full hover:bg-muted p-0.5"
                        >
                          <X className="size-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ai-prog">Nama Program (Opsional)</Label>
                  <Input
                    id="ai-prog"
                    placeholder="mis. Pemberdayaan Petani Kopi Garut"
                    value={programName}
                    onChange={(e) => setProgramName(e.target.value)}
                    disabled={analyzing}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ai-inv">
                    Investasi Cadangan IDR (Opsional)
                  </Label>
                  <Input
                    id="ai-inv"
                    type="number"
                    min={0}
                    placeholder="Dipakai hanya jika dokumen tidak menyebut investasi"
                    value={totalInvestment}
                    onChange={(e) => setTotalInvestment(e.target.value)}
                    disabled={analyzing}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ai-hor">Horizon Proyeksi (Tahun)</Label>
                  <Input
                    id="ai-hor"
                    type="number"
                    min={1}
                    max={30}
                    value={horizonYears}
                    onChange={(e) => setHorizonYears(e.target.value)}
                    disabled={analyzing}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ai-disc">Discount Rate (%)</Label>
                  <Input
                    id="ai-disc"
                    type="number"
                    min={0}
                    max={50}
                    step="0.5"
                    value={discountRatePct}
                    onChange={(e) => setDiscountRatePct(e.target.value)}
                    disabled={analyzing}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ai-notes">Catatan Analis (Opsional)</Label>
                  <Textarea
                    id="ai-notes"
                    rows={2}
                    placeholder="mis. Fokus analisis pada kelompok petani dan pengepul lokal..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    disabled={analyzing}
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={analyzing || parsingMatrix}>
                  {analyzing ? (
                    <>
                      <Clock className="size-4 mr-1.5 animate-spin" />
                      Memproses ({progressState.percent}%)...
                    </>
                  ) : parsingMatrix ? (
                    <>
                      <Loader2 className="size-4 mr-1.5 animate-spin" />
                      Mengekstrak Matriks Survei...
                    </>
                  ) : files.some((f) => /\.(xlsx|xls|csv)$/i.test(f.name)) ? (
                    <>
                      <Sparkles className="size-4 mr-1.5" />
                      Ekstrak &amp; Pratinjau Data
                    </>
                  ) : (
                    <>
                      <Sparkles className="size-4 mr-1.5" />
                      Submit &amp; Buka Laporan SROI
                    </>
                  )}
                </Button>
              </div>
            </form>
            )}
          </CardContent>
        </Card>
      </div>

      {/* LocalStorage History (hanya tampil pada mode Dokumen agar OCR side-by-side lega) */}
      {inputMode === "doc" && (
      <Card className="surface-card rounded-2xl h-fit">
        <CardHeader>
          <CardTitle className="text-base">
            Riwayat Analisis Sementara
          </CardTitle>
          <CardDescription>
            Klik salah satu riwayat untuk membuka halaman laporan.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {history.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              Belum ada riwayat analisis. Unggah dokumen untuk memulai.
            </p>
          ) : (
            history.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-border p-3 text-xs cursor-pointer hover:bg-muted/40 transition-colors"
                onClick={() => router.push(`/ai-analyzer/report/${item.id}`)}
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-semibold truncate flex items-center gap-1">
                    {item.analysis.formulationSpec.program_meta.title}
                    <ArrowRight className="size-3 shrink-0 text-primary" />
                  </p>
                  <p className="text-muted-foreground tabular-nums">
                    Rasio:{" "}
                    {formatSroiRatio(
                      item.analysis.sroiResult.totals.sroi_ratio,
                      1
                    )}{" "}
                    • {item.fileNames.length} file
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {formatDateTimeID(item.createdAt)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Hapus riwayat"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeFromHistory(item.id);
                  }}
                >
                  <Trash2 className="size-3.5 text-muted-foreground" />
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>
      )}
    </div>
  );
}
