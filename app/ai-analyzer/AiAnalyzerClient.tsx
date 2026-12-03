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
} from "lucide-react";
import { toast } from "sonner";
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
import { Textarea } from "@/components/ui/textarea";
import { formatDateTimeID, formatSroiRatio } from "@/lib/formatters";
import {
  AI_ANALYZER_STORAGE_KEY,
  type SavedAiAnalysis,
} from "./components/AiReportDocument";

export function AiAnalyzerClient() {
  const router = useRouter();
  const [files, setFiles] = React.useState<File[]>([]);
  const [programName, setProgramName] = React.useState("");
  const [totalInvestment, setTotalInvestment] = React.useState("");
  const [horizonYears, setHorizonYears] = React.useState("5");
  const [discountRatePct, setDiscountRatePct] = React.useState("10");
  const [notes, setNotes] = React.useState("");

  const [analyzing, setAnalyzing] = React.useState(false);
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (files.length === 0) {
      toast.error("Pilih minimal 1 dokumen survei (.xlsx, .csv, .docx, .pdf).");
      return;
    }

    setAnalyzing(true);
    try {
      const fd = new FormData();
      for (const f of files) {
        fd.append("files", f);
      }
      if (programName.trim()) fd.append("programName", programName.trim());
      if (totalInvestment.trim())
        fd.append("totalInvestment", totalInvestment.trim());
      if (horizonYears.trim()) fd.append("horizonYears", horizonYears.trim());
      if (discountRatePct.trim())
        fd.append("discountRatePct", discountRatePct.trim());
      if (notes.trim()) fd.append("notes", notes.trim());

      const res = await fetch("/api/ai-analyzer", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Gagal menganalisis dokumen.");
        return;
      }

      const id = crypto.randomUUID();
      const entry: SavedAiAnalysis = {
        id,
        createdAt: new Date().toISOString(),
        fileNames: files.map((f) => f.name),
        analysis: data.analysis,
      };
      saveToHistory(entry);
      toast.success("Analisis SROI selesai! Membuka halaman laporan...");
      router.push(`/ai-analyzer/report/${id}`);
    } catch {
      toast.error("Terjadi kesalahan jaringan saat menghubungi AI.");
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="surface-card rounded-2xl lg:col-span-2">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="size-4 text-primary" />
            Unggah Dokumen Survei (Pipeline 2-Tahap + Mesin Deterministik)
          </CardTitle>
          <CardDescription>
            Mendukung multi-file <strong>.xlsx, .csv, .docx, .pdf</strong>.
            Prompt A memformulasi komponen, mesin kode mengunci angka SROI, dan
            Prompt B menyusun laporan 13 bagian di halaman terpisah.
          </CardDescription>
        </CardHeader>
        <CardContent>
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
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={analyzing}>
                {analyzing ? (
                  <>
                    <Clock className="size-4 mr-1.5 animate-spin" />
                    Menjalankan Formulator -&gt; Mesin Hitung -&gt; Writer...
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
        </CardContent>
      </Card>

      {/* LocalStorage History */}
      <Card className="surface-card rounded-2xl">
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
    </div>
  );
}
