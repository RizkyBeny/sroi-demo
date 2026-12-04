"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, FileDown, Loader2, Printer, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AI_ANALYZER_STORAGE_KEY,
  type SavedAiAnalysis,
} from "@/app/ai-analyzer/components/AiReportDocument";
import { buildFullReportDoc, buildFullReportFileName } from "@/app/lib/fullReport/model";
import type { SavedFullReport } from "@/app/lib/fullReport/narrative";
import { FullReportDocument } from "./FullReportDocument";

function readHistory(): SavedAiAnalysis[] {
  try {
    const raw = localStorage.getItem(AI_ANALYZER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedAiAnalysis[]) : [];
  } catch {
    return [];
  }
}

/** Simpan narasi Full Report ke item riwayat agar tidak perlu generate ulang. */
function persistFullReport(id: string, fullReport: SavedFullReport): boolean {
  try {
    const list = readHistory().map((x) => (x.id === id ? { ...x, fullReport } : x));
    localStorage.setItem(AI_ANALYZER_STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

const subscribeNoop = () => () => {};

export function FullReportClient({ reportId }: { reportId: string }) {
  // Snapshot localStorage dibaca sekali di klien (tanpa setState di dalam effect).
  const initial = React.useSyncExternalStore(
    subscribeNoop,
    () => localStorage.getItem(AI_ANALYZER_STORAGE_KEY),
    () => undefined
  );
  const [override, setOverride] = React.useState<SavedAiAnalysis | null>(null);
  const [generating, setGenerating] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);

  const item = React.useMemo<SavedAiAnalysis | null>(() => {
    if (override) return override;
    if (!initial) return null;
    try {
      return (JSON.parse(initial) as SavedAiAnalysis[]).find((x) => x.id === reportId) ?? null;
    } catch {
      return null;
    }
  }, [initial, override, reportId]);

  const doc = React.useMemo(
    () => (item?.fullReport ? buildFullReportDoc(item, item.fullReport) : null),
    [item]
  );

  async function generate() {
    if (!item) return;
    setGenerating(true);
    try {
      const { fullReport: _previous, ...payload } = item;
      void _previous;
      const res = await fetch("/api/ai-analyzer/full-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<SavedFullReport> & { error?: string };
      if (!res.ok || !data.narrative) {
        throw new Error(data.error || "Gagal menyusun Full Report.");
      }
      const fullReport: SavedFullReport = {
        narrative: data.narrative,
        warnings: data.warnings ?? [],
        generatedAt: data.generatedAt ?? new Date().toISOString(),
      };
      setOverride({ ...item, fullReport });
      if (!persistFullReport(item.id, fullReport)) {
        toast.warning("Full Report jadi, tetapi gagal disimpan ke riwayat browser (penyimpanan penuh?).");
      } else {
        toast.success("Full Report berhasil disusun.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyusun Full Report.");
    } finally {
      setGenerating(false);
    }
  }

  async function downloadDocx() {
    if (!item || !doc) return;
    setExporting(true);
    try {
      const { buildFullReportDocxBlob, loadFullReportAssets } = await import(
        "@/app/lib/fullReport/buildFullReportDocx"
      );
      const assets = await loadFullReportAssets(doc.cover.logoSrc);
      const blob = await buildFullReportDocxBlob(doc, assets);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = buildFullReportFileName(item);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Full Report .docx berhasil diunduh.");
    } catch (err) {
      console.error("[fullReportDocx]", err);
      toast.error("Gagal membuat file .docx Full Report.");
    } finally {
      setExporting(false);
    }
  }

  if (initial === undefined) {
    return <div className="py-12 text-center text-sm text-muted-foreground">Memuat laporan...</div>;
  }

  if (!item) {
    return (
      <div className="mx-auto max-w-xl py-10 text-center space-y-3">
        <p className="text-sm text-muted-foreground">Laporan analisis tidak ditemukan di riwayat browser Anda.</p>
        <Link href="/ai-analyzer">
          <Button size="sm">
            <ArrowLeft className="size-4 mr-1.5" />
            Kembali ke AI Analyzer
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="no-print mx-auto flex max-w-[8.5in] flex-wrap items-center justify-between gap-3">
        <Link href={`/ai-analyzer/report/${item.id}`}>
          <Button variant="ghost" size="sm">
            <ArrowLeft className="size-4 mr-1.5" />
            Kembali ke Laporan Ringkas
          </Button>
        </Link>
        {doc && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" disabled={generating} onClick={generate}>
              {generating ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : <RefreshCw className="size-4 mr-1.5" />}
              {generating ? "Menyusun ulang..." : "Generate Ulang"}
            </Button>
            <Button variant="outline" size="sm" disabled={exporting} onClick={downloadDocx}>
              {exporting ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : <FileDown className="size-4 mr-1.5" />}
              {exporting ? "Menyiapkan..." : "Unduh .docx"}
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="size-4 mr-1.5" />
              Cetak / Simpan PDF
            </Button>
          </div>
        )}
      </div>

      {doc && doc.warnings.length > 0 && (
        <div className="no-print mx-auto max-w-[8.5in] rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="mb-1 flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="size-4" /> Catatan penyusunan (periksa sebelum dibagikan)
          </p>
          <ul className="list-disc pl-5 space-y-0.5">
            {doc.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {doc ? (
        <FullReportDocument doc={doc} />
      ) : (
        <div className="no-print mx-auto max-w-xl rounded-2xl border bg-card p-8 text-center space-y-4">
          <Sparkles className="mx-auto size-8 text-primary" />
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">Full Report belum disusun</h2>
            <p className="text-sm text-muted-foreground">
              AI akan menulis narasi laporan lengkap (BAB I–III) mengikuti format laporan SROI resmi. Semua
              angka diambil dari hasil perhitungan analisis ini, bukan dari AI. Proses sekitar 1–2 menit.
            </p>
          </div>
          <Button disabled={generating} onClick={generate}>
            {generating ? <Loader2 className="size-4 mr-1.5 animate-spin" /> : <Sparkles className="size-4 mr-1.5" />}
            {generating ? "Menyusun Full Report..." : "Generate Full Report"}
          </Button>
        </div>
      )}
    </div>
  );
}
