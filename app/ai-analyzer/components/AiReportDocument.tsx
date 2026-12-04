"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileDown,
  FileText,
  Loader2,
  Lock,
  Printer,
  ShieldCheck,
  Sparkles,
  AlertTriangle,
} from "lucide-react";
import type { TwoStageAiSroiResult } from "@/app/lib/deepseekSroi";
import type { SavedFullReport } from "@/app/lib/fullReport/narrative";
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
  formatDateTimeID,
  formatIDR,
  formatIDRCompact,
  formatSroiRatio,
} from "@/lib/formatters";
import {
  FormulaInfoTooltip,
  SroiInvestmentTooltip,
  SroiPvTooltip,
  SroiRatioTooltip,
} from "@/app/components/SroiRatioTooltip";
import { reportMarkdownToBlocks, splitBoldSegments } from "@/app/lib/reportText/markdownBlocks";
import {
  SAMPLE_COVERAGE_HEADING,
  sampleCoverage,
  sampleCoverageNote,
  sampleCoverageShort,
} from "@/app/lib/reportExport/sampleCoverage";
import { manualAdjustmentNotes } from "@/app/lib/reportExport/reportModel";
import { toast } from "sonner";

export interface SavedAiAnalysis {
  id: string;
  createdAt: string;
  fileNames: string[];
  analysis: TwoStageAiSroiResult;
  /** Narasi Full Report (format laporan resmi) yang sudah digenerate, bila ada. */
  fullReport?: SavedFullReport;
}

export const AI_ANALYZER_STORAGE_KEY = "sroi_ai_mvp_v2_history";

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-lg font-bold tracking-tight border-l-4 border-primary pl-3 text-foreground">
      {children}
    </h2>
  );
}

/**
 * Renders inline **bold** highlights and SROI key figures with subtle accent styling.
 */
function renderHighlightedInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong
          key={idx}
          className="font-semibold text-foreground bg-primary/10 px-1 py-0.5 rounded print:bg-emerald-50"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

/**
 * Renders markdown text into structured paragraphs, subheadings, and highlighted bullet/numbered lists.
 * Paragraf panjang (laporan lama) otomatis dipecah menjadi bullet point via reportMarkdownToBlocks.
 */
function MarkdownReportBlock({ content }: { content: string }) {
  const blocks = reportMarkdownToBlocks(content);

  return (
    <div className="space-y-2.5">
      {blocks.map((block, idx) => {
        if (block.type === "heading") {
          return (
            <h3 key={idx} className="text-sm font-semibold text-primary pt-1">
              {block.text}
            </h3>
          );
        }
        if (block.type === "paragraph") {
          return (
            <p key={idx} className="text-sm leading-relaxed text-foreground/90">
              {renderHighlightedInline(block.text)}
            </p>
          );
        }
        if (block.type === "ol") {
          return (
            <ol
              key={idx}
              className="list-decimal pl-5 space-y-1.5 text-sm leading-relaxed text-foreground/90 marker:font-semibold marker:text-primary"
            >
              {block.items.map((it, i) => (
                <li key={i} className="pl-1">
                  {renderHighlightedInline(it)}
                </li>
              ))}
            </ol>
          );
        }
        return (
          <ul
            key={idx}
            className="list-disc pl-5 space-y-1.5 text-sm leading-relaxed text-foreground/90 marker:text-primary"
          >
            {block.items.map((it, i) => (
              <li key={i} className="pl-1">
                {renderHighlightedInline(it)}
              </li>
            ))}
          </ul>
        );
      })}
    </div>
  );
}

export function AiReportDocument({
  reportId,
  isPrintMode = false,
  gdocExportEnabled = false,
}: {
  reportId: string;
  isPrintMode?: boolean;
  /** Tampilkan tombol ekspor Google Docs (env Google Drive sudah dikonfigurasi di server). */
  gdocExportEnabled?: boolean;
}) {
  const [item, setItem] = React.useState<SavedAiAnalysis | null>(null);
  const [loaded, setLoaded] = React.useState(false);
  const [exportingGdoc, setExportingGdoc] = React.useState(false);
  const [exportingDocx, setExportingDocx] = React.useState(false);

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(AI_ANALYZER_STORAGE_KEY);
      if (raw) {
        const list = JSON.parse(raw) as SavedAiAnalysis[];
        const found = list.find((x) => x.id === reportId) ?? null;
        setItem(found);
      }
    } catch {
      // ignore
    } finally {
      setLoaded(true);
    }
  }, [reportId]);

  async function downloadDocx(report: SavedAiAnalysis) {
    setExportingDocx(true);
    try {
      // Dimuat saat dibutuhkan agar library docx tidak membebani halaman laporan.
      const { buildReportDocxBlob, buildDocxFileName } = await import(
        "@/app/lib/docxExport/buildReportDocx"
      );
      const blob = await buildReportDocxBlob(report);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = buildDocxFileName(report);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("File .docx berhasil diunduh.");
    } catch (err) {
      console.error("[docxExport]", err);
      toast.error("Gagal membuat file .docx dari laporan ini.");
    } finally {
      setExportingDocx(false);
    }
  }

  async function exportToGoogleDocs(report: SavedAiAnalysis) {
    setExportingGdoc(true);
    try {
      const res = await fetch("/api/ai-analyzer/export-gdoc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(report),
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Gagal mengekspor laporan ke Google Docs.");
      }
      const url = data.url;
      toast.success("Laporan berhasil diekspor ke Google Docs.", {
        duration: 10000,
        action: {
          label: "Buka di Google Docs",
          onClick: () => window.open(url, "_blank", "noopener,noreferrer"),
        },
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengekspor laporan ke Google Docs."
      );
    } finally {
      setExportingGdoc(false);
    }
  }

  if (!loaded) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        Memuat laporan SROI...
      </div>
    );
  }

  if (!item) {
    return (
      <Card className="surface-card rounded-2xl max-w-xl mx-auto">
        <CardContent className="py-10 text-center space-y-3">
          <p className="text-sm text-muted-foreground">
            Laporan analisis tidak ditemukan di riwayat browser Anda.
          </p>
          <Link href="/ai-analyzer">
            <Button size="sm">
              <ArrowLeft className="size-4 mr-1.5" />
              Kembali ke AI Analyzer
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const { sroiResult: sroi, formulationSpec: spec, writerOutput: writer, guardrails: guard } =
    item.analysis;

  const maxValPerIdr1 = Math.max(
    1,
    ...sroi.by_stakeholder.map((s) => Math.abs(s.value_per_idr1))
  );
  const ratioFormatted = sroi.totals.sroi_ratio.toFixed(2).replace(".", ",");

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Top Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        {!isPrintMode ? (
          <Link href="/ai-analyzer">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="size-4 mr-1.5" />
              Kembali ke AI Analyzer
            </Button>
          </Link>
        ) : (
          <span className="text-xs text-muted-foreground">
            Mode Pratinjau Cetak SROI Report
          </span>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {!isPrintMode && (
            <Link href={`/ai-analyzer/report/${item.id}/full`}>
              <Button variant="outline" size="sm">
                <BookOpen className="size-4 mr-1.5" />
                Full Report
              </Button>
            </Link>
          )}
          {!isPrintMode && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                window.open(
                  `/ai-analyzer/report/${item.id}/print`,
                  "_blank",
                  "noopener,noreferrer"
                )
              }
            >
              <ExternalLink className="size-4 mr-1.5" />
              Buka Tab Cetak
            </Button>
          )}
          {!isPrintMode && (
            <Button
              variant="outline"
              size="sm"
              disabled={exportingDocx}
              onClick={() => downloadDocx(item)}
            >
              {exportingDocx ? (
                <Loader2 className="size-4 mr-1.5 animate-spin" />
              ) : (
                <FileDown className="size-4 mr-1.5" />
              )}
              {exportingDocx ? "Menyiapkan..." : "Unduh .docx"}
            </Button>
          )}
          {!isPrintMode && gdocExportEnabled && (
            <Button
              variant="outline"
              size="sm"
              disabled={exportingGdoc}
              onClick={() => exportToGoogleDocs(item)}
            >
              {exportingGdoc ? (
                <Loader2 className="size-4 mr-1.5 animate-spin" />
              ) : (
                <FileText className="size-4 mr-1.5" />
              )}
              {exportingGdoc ? "Mengekspor..." : "Ekspor ke Google Docs"}
            </Button>
          )}
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="size-4 mr-1.5" />
            Cetak / Simpan PDF
          </Button>
        </div>
      </div>

      {/* Guardrails Panel (screen only, hidden in print mode & @media print) */}
      {!isPrintMode && (
        <Card className="no-print surface-card rounded-2xl border-primary/20">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" />
                Kontrol Pengamanan &amp; Tinjauan Manusia (Server Guardrails)
              </CardTitle>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="secondary" className="gap-1 text-[11px]">
                  <Lock className="size-3" />
                  Angka Terkunci (Decimal.js)
                </Badge>
                <Badge
                  variant={guard.numberDiffCheck.passed ? "default" : "secondary"}
                  className="text-[11px]"
                >
                  Number-Diff Check:{" "}
                  {guard.numberDiffCheck.passed
                    ? `Lolos (${guard.numberDiffCheck.checkedCount} angka)`
                    : `${guard.numberDiffCheck.ungroundedCount} angka perlu cek`}
                </Badge>
              </div>
            </div>
            <CardDescription>
              Panel audit transparansi AI (tidak ikut tercetak di PDF).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-muted/50 p-3">
                <span className="text-muted-foreground inline-flex items-center gap-1">
                  Rasio SROI
                  <SroiRatioTooltip
                    pvBenefit={sroi.totals.pv_benefit_idr}
                    investment={sroi.totals.investment_idr}
                    ratio={sroi.totals.sroi_ratio}
                  />
                </span>
                <p className="text-base font-bold text-primary tabular-nums mt-0.5">
                  {formatSroiRatio(
                    sroi.totals.sroi_ratio,
                    sroi.totals.investment_idr
                  )}
                </p>
              </div>
              <div className="rounded-xl bg-muted/50 p-3">
                <span className="text-muted-foreground inline-flex items-center gap-1">
                  PV Manfaat
                  <SroiPvTooltip
                    pvBenefit={sroi.totals.pv_benefit_idr}
                    netOutcome={sroi.totals.net_outcome_idr}
                    horizonYears={sroi.parameters.horizon_years}
                    discountRatePct={Number(
                      (sroi.parameters.discount_rate * 100).toFixed(2)
                    )}
                  />
                </span>
                <p className="text-base font-bold tabular-nums mt-0.5">
                  {formatIDRCompact(sroi.totals.pv_benefit_idr)}
                </p>
              </div>
              <div className="rounded-xl bg-muted/50 p-3">
                <span className="text-muted-foreground inline-flex items-center gap-1">
                  Investasi (PV_I)
                  <SroiInvestmentTooltip
                    investment={sroi.totals.investment_idr}
                    components={sroi.investment_lines ?? spec.investment.components}
                  />
                </span>
                <p className="text-base font-bold tabular-nums mt-0.5">
                  {formatIDRCompact(sroi.totals.investment_idr)}
                </p>
              </div>
              <div className="rounded-xl bg-muted/50 p-3">
                <span className="text-muted-foreground">
                  Verdict &amp; Keyakinan
                </span>
                <p className="text-sm font-bold mt-0.5">
                  {sroi.verdict.label} ({sroi.data_quality.confidence_level})
                </p>
              </div>
            </div>

            {(spec.proposed_proxies.length > 0 ||
              spec.data_gaps.length > 0 ||
              spec.needs_human_review.length > 0 ||
              sroi.data_quality.blocked_proxy_outcomes.length > 0) && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-1.5">
                <p className="font-semibold flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="size-3.5" />
                  Catatan Celah Data, Proxy Menunggu Persetujuan &amp; Review
                  Manusia
                </p>
                {sroi.data_quality.blocked_proxy_outcomes.map((b, i) => (
                  <p key={`bp-${i}`}>• [Gerbang Proxy] {b}</p>
                ))}
                {spec.proposed_proxies.map((pp, i) => (
                  <p key={`pp-${i}`}>
                    • [Usulan Proxy — {pp.status}] {pp.name} (
                    {formatIDR(pp.proposed_value_idr)}/{pp.unit})
                  </p>
                ))}
                {spec.data_gaps.map((g, i) => (
                  <p key={`dg-${i}`}>• [Celah Data] {g}</p>
                ))}
                {spec.needs_human_review.map((nhr, i) => (
                  <p key={`nhr-${i}`}>• [Perlu Tinjauan] {nhr}</p>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Official 13-Section SROI Report Paper */}
      <article className="surface-card rounded-2xl bg-card text-card-foreground p-6 sm:p-10 space-y-8 print:border-0 print:rounded-none print:p-0 print:shadow-none">
        <header className="space-y-2 border-b border-border pb-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
              <Sparkles className="size-4" />
              {writer.report_meta.program} —{" "}
              {spec.scope.evaluation_type.toUpperCase()}
            </span>
            <Badge variant="outline" className="text-[11px]">
              {sroi.verdict.label} • Keyakinan{" "}
              {sroi.data_quality.confidence_level}
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
            {writer.report_meta.title}
          </h1>
          <p className="text-xs text-muted-foreground">
            Wilayah: {spec.program_meta.region} • Responden:{" "}
            {sampleCoverageShort(sampleCoverage(item))} • Tanggal:{" "}
            {formatDateTimeID(item.createdAt)} • Dokumen:{" "}
            {item.fileNames.join(", ")}
          </p>

          <SampleCoverageNotice item={item} />

          {/* Key SROI Highlights Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3">
            <div className="rounded-xl bg-primary/10 border border-primary/20 p-3">
              <span className="text-[11px] text-muted-foreground font-medium inline-flex items-center gap-1">
                Rasio SROI
                <SroiRatioTooltip
                  pvBenefit={sroi.totals.pv_benefit_idr}
                  investment={sroi.totals.investment_idr}
                  ratio={sroi.totals.sroi_ratio}
                />
              </span>
              <p className="text-xl font-bold text-primary tabular-nums mt-0.5">
                {formatSroiRatio(
                  sroi.totals.sroi_ratio,
                  sroi.totals.investment_idr
                )}
              </p>
            </div>
            <div className="rounded-xl bg-muted/40 border border-border p-3">
              <span className="text-[11px] text-muted-foreground font-medium inline-flex items-center gap-1">
                Nilai Sosial (PV)
                <SroiPvTooltip
                  pvBenefit={sroi.totals.pv_benefit_idr}
                  netOutcome={sroi.totals.net_outcome_idr}
                  horizonYears={sroi.parameters.horizon_years}
                  discountRatePct={Number(
                    (sroi.parameters.discount_rate * 100).toFixed(2)
                  )}
                />
              </span>
              <p className="text-base font-bold tabular-nums mt-1">
                {formatIDRCompact(sroi.totals.pv_benefit_idr)}
              </p>
            </div>
            <div className="rounded-xl bg-muted/40 border border-border p-3">
              <span className="text-[11px] text-muted-foreground font-medium inline-flex items-center gap-1">
                Total Investasi
                <SroiInvestmentTooltip
                  investment={sroi.totals.investment_idr}
                  components={sroi.investment_lines ?? spec.investment.components}
                />
              </span>
              <p className="text-base font-bold tabular-nums mt-1">
                {formatIDRCompact(sroi.totals.investment_idr)}
              </p>
            </div>
            <div className="rounded-xl bg-muted/40 border border-border p-3">
              <span className="text-[11px] text-muted-foreground font-medium">
                Kelayakan &amp; Keyakinan
              </span>
              <p className="text-sm font-bold mt-1">
                {sroi.verdict.label} ({sroi.data_quality.confidence_level})
              </p>
            </div>
          </div>
        </header>

        {writer.sections.map((sec) => (
          <section
            key={sec.id}
            className={
              sec.id === "7"
                ? "space-y-3 print-break-before"
                : "space-y-3 print-avoid-break"
            }
          >
            <SectionHeading>
              {sec.id}. {sec.title}
            </SectionHeading>
            <MarkdownReportBlock content={sec.markdown} />

            {/* Section 5: Wrapped Non-Scrolling Table & Horizontal Bar Chart */}
            {sec.id === "5" && (
              <div className="space-y-4 pt-2">
                <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Distribusi Nilai Sosial per IDR 1 Investasi (Angka Terkunci)
                  </h3>
                  <div className="space-y-2.5">
                    {sroi.by_stakeholder.map((s) => {
                      const pct = Math.max(
                        4,
                        Math.round(
                          (Math.abs(s.value_per_idr1) / maxValPerIdr1) * 100
                        )
                      );
                      const isNeg = s.value_per_idr1 < 0;
                      return (
                        <div key={s.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="font-medium">{s.name}</span>
                            <span
                              className={`font-semibold tabular-nums shrink-0 ${
                                isNeg ? "text-destructive" : "text-foreground"
                              }`}
                            >
                              IDR {s.value_per_idr1.toFixed(2).replace(".", ",")}
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                isNeg ? "bg-destructive" : "bg-primary"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                    <div className="pt-2 border-t border-border flex items-center justify-between text-xs font-bold">
                      <span>Total Nilai Sosial per IDR 1</span>
                      <span className="text-primary tabular-nums">
                        IDR {ratioFormatted}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Responsive full-width wrapped table (ZERO horizontal scroll) */}
                <div className="rounded-xl border border-border overflow-hidden">
                  <table className="w-full table-fixed border-collapse text-xs sm:text-sm">
                    <thead className="bg-primary text-primary-foreground">
                      <tr>
                        <th className="w-[20%] px-3 py-2.5 text-left font-semibold align-top">
                          Pemangku Kepentingan
                        </th>
                        <th className="w-[17%] px-3 py-2.5 text-right font-semibold align-top">
                          Investasi (IDR)
                        </th>
                        <th className="w-[19%] px-3 py-2.5 text-right font-semibold align-top">
                          Nilai Sosial PV (IDR)
                        </th>
                        <th className="w-[12%] px-3 py-2.5 text-right font-semibold align-top">
                          Rasio
                        </th>
                        <th className="w-[32%] px-3 py-2.5 text-left font-semibold align-top">
                          Deskripsi Dampak Utama
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {sroi.by_stakeholder.map((s) => (
                        <tr key={s.id} className="hover:bg-muted/30">
                          <td className="px-3 py-2.5 font-medium text-primary align-top break-words">
                            {s.name}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums align-top break-words">
                            {formatIDR(s.investment_idr)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums align-top break-words">
                            {formatIDR(s.social_value_idr)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums font-semibold align-top">
                            {formatSroiRatio(s.ratio, s.investment_idr)}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-muted-foreground align-top break-words leading-relaxed">
                            {s.main_impact_description}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-primary/15 font-bold">
                        <td className="px-3 py-2.5 text-primary align-top">
                          TOTAL SROI
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums align-top">
                          <span className="inline-flex items-center justify-end gap-1">
                            {formatIDR(sroi.totals.investment_idr)}
                            <SroiInvestmentTooltip
                              investment={sroi.totals.investment_idr}
                              components={sroi.investment_lines ?? spec.investment.components}
                            />
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums align-top">
                          <span className="inline-flex items-center justify-end gap-1">
                            {formatIDR(sroi.totals.pv_benefit_idr)}
                            <SroiPvTooltip
                              pvBenefit={sroi.totals.pv_benefit_idr}
                              netOutcome={sroi.totals.net_outcome_idr}
                              horizonYears={sroi.parameters.horizon_years}
                              discountRatePct={Number(
                                (sroi.parameters.discount_rate * 100).toFixed(2)
                              )}
                            />
                          </span>
                        </td>
                        <td
                          colSpan={2}
                          className="px-3 py-2.5 text-right tabular-nums text-primary align-top"
                        >
                          <span className="inline-flex items-center justify-end gap-1 flex-wrap">
                            <span>
                              {ratioFormatted} : 1 (Net SROI:{" "}
                              {sroi.totals.net_sroi.toFixed(2).replace(".", ",")} : 1)
                            </span>
                            <FormulaInfoTooltip
                              ariaLabel="Penjelasan rumus Rasio SROI & Net SROI"
                              title="Rumus Rasio SROI & Net SROI"
                              formula="SROI = PV ÷ Input | Net SROI = (PV − Input) ÷ Input"
                              substitution={`${formatIDRCompact(sroi.totals.pv_benefit_idr)} ÷ ${formatIDRCompact(sroi.totals.investment_idr)} = ${ratioFormatted} : 1 (Net: ${sroi.totals.net_sroi.toFixed(2).replace(".", ",")} : 1)`}
                              description={`NPV = ${formatIDR(sroi.totals.npv_idr)}`}
                            />
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Tabel Rincian LP-TJSL-SROI-04: Gross -> Deadweight -> Net Outcome -> PV */}
                {sroi.outcome_lines && sroi.outcome_lines.length > 0 && (
                  <div className="space-y-2 pt-3">
                    <h3 className="text-sm font-semibold text-foreground">
                      Rincian Pemberian Nilai &amp; Sumber Perhitungan (LP-TJSL-SROI-04)
                    </h3>
                    <div className="rounded-xl border border-border overflow-hidden">
                      <table className="w-full table-fixed border-collapse text-xs">
                        <thead className="bg-muted/70 text-foreground">
                          <tr>
                            <th className="w-[26%] px-3 py-2 text-left font-semibold align-top">
                              Uraian Outcome
                            </th>
                            <th className="w-[18%] px-3 py-2 text-right font-semibold align-top">
                              Gross Outcome
                            </th>
                            <th className="w-[18%] px-3 py-2 text-right font-semibold align-top">
                              Setelah Deadweight
                            </th>
                            <th className="w-[19%] px-3 py-2 text-right font-semibold align-top">
                              Net Outcome (Atribusi)
                            </th>
                            <th className="w-[19%] px-3 py-2 text-right font-semibold align-top">
                              PV (r = {Number((sroi.parameters.discount_rate * 100).toFixed(2)).toString().replace(".", ",")}%)
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {sroi.outcome_lines.map((line) => {
                            const dwPct = Math.round(line.deadweight_rate * 100);
                            const attrPct = Math.round(line.attribution_rate * 100);
                            const rPct = Number((line.discount_rate * 100).toFixed(2))
                              .toString()
                              .replace(".", ",");
                            return (
                              <tr key={line.id} className="hover:bg-muted/30">
                                <td className="px-3 py-2 align-top break-words">
                                  <div className="font-medium text-foreground">
                                    {line.indicator}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground">
                                    {line.stakeholder_name}
                                  </div>
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums align-top">
                                  <span className="inline-flex items-center justify-end gap-1">
                                    {formatIDR(line.gross_outcome_idr)}
                                    <FormulaInfoTooltip
                                      ariaLabel={`Sumber Gross Outcome ${line.indicator}`}
                                      title="Asal Gross Outcome"
                                      formula="Gross Outcome = Nilai manfaat bruto per tahun"
                                      substitution={formatIDR(line.gross_outcome_idr)}
                                      sourceNote={
                                        line.source_note
                                          ? `${line.valuation_source} — ${line.source_note}`
                                          : line.valuation_source
                                      }
                                    />
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums align-top">
                                  <span className="inline-flex items-center justify-end gap-1">
                                    {formatIDR(line.after_deadweight_idr)}
                                    <FormulaInfoTooltip
                                      ariaLabel={`Rumus Setelah Deadweight ${line.indicator}`}
                                      title={`Setelah Deadweight (${dwPct}%)`}
                                      formula="Setelah DW = Gross Outcome × (1 − DW%)"
                                      substitution={`${formatIDRCompact(line.gross_outcome_idr)} × (1 − ${dwPct}%) = ${formatIDRCompact(line.after_deadweight_idr)}`}
                                    />
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums align-top">
                                  <span className="inline-flex items-center justify-end gap-1">
                                    {formatIDR(line.net_outcome_idr)}
                                    <FormulaInfoTooltip
                                      ariaLabel={`Rumus Net Outcome ${line.indicator}`}
                                      title={`Net Outcome (Setelah Atribusi ${attrPct}%)`}
                                      formula="Net Outcome = Setelah DW × (1 − Atribusi%)"
                                      substitution={`${formatIDRCompact(line.after_deadweight_idr)} × (1 − ${attrPct}%) = ${formatIDRCompact(line.net_outcome_idr)}`}
                                    />
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums font-semibold align-top">
                                  <span className="inline-flex items-center justify-end gap-1">
                                    {formatIDR(line.pv_idr)}
                                    <FormulaInfoTooltip
                                      ariaLabel={`Rumus PV ${line.indicator}`}
                                      title="Present Value (PV)"
                                      formula={
                                        line.horizon_years === 1
                                          ? "PV = Net Outcome ÷ (1 + r)"
                                          : "PV = ∑ [ Net Outcome ÷ (1 + r)^t ]"
                                      }
                                      substitution={
                                        line.horizon_years === 1
                                          ? `${formatIDRCompact(line.net_outcome_idr)} ÷ (1 + ${rPct}%) = ${formatIDRCompact(line.pv_idr)}`
                                          : `${formatIDRCompact(line.net_outcome_idr)} selama ${line.horizon_years} thn (r=${rPct}%) = ${formatIDRCompact(line.pv_idr)}`
                                      }
                                    />
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                          <tr className="bg-muted/50 font-semibold">
                            <td className="px-3 py-2 align-top">
                              Total Outcome
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums align-top">
                              {formatIDR(sroi.totals.gross_outcome_idr ?? 0)}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums align-top">
                              {formatIDR(sroi.totals.after_deadweight_idr ?? 0)}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums align-top">
                              {formatIDR(sroi.totals.net_outcome_idr ?? 0)}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-primary align-top">
                              {formatIDR(sroi.totals.pv_benefit_idr)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Section 8: Wrapped Sensitivity Table */}
            {sec.id === "8" && sroi.sensitivity.length > 0 && (
              <div className="rounded-xl border border-border overflow-hidden pt-1">
                <table className="w-full table-fixed border-collapse text-xs sm:text-sm">
                  <thead className="bg-muted/60">
                    <tr>
                      <th className="w-[40%] px-3 py-2 text-left font-medium">
                        Parameter
                      </th>
                      <th className="w-[40%] px-3 py-2 text-left font-medium">
                        Skenario
                      </th>
                      <th className="w-[20%] px-3 py-2 text-right font-medium">
                        Rasio SROI
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {sroi.sensitivity.map((sc, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2 font-medium break-words">
                          {sc.parameter}
                        </td>
                        <td className="px-3 py-2 text-xs text-muted-foreground break-words">
                          {sc.scenario}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums font-semibold">
                          {formatSroiRatio(sc.sroi_ratio, 1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ))}

        <footer className="pt-4 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-primary" />
            Disusun melalui Pipeline 2-Tahap (Prompt A Formulator -&gt; Mesin
            Deterministik -&gt; Prompt B Writer)
          </span>
          <span>{formatDateTimeID(item.createdAt)}</span>
        </footer>
      </article>
    </div>
  );
}

/** Keterangan cakupan sampel (ikut tercetak) + catatan parameter koreksi manual. */
function SampleCoverageNotice({ item }: { item: SavedAiAnalysis }) {
  const note = sampleCoverageNote(sampleCoverage(item));
  const manual = manualAdjustmentNotes(item);
  const warn = note.tone === "warning";
  return (
    <div
      className={
        warn
          ? "rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 print-avoid-break"
          : "rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-950 print-avoid-break"
      }
    >
      <p className="mb-1 flex items-center gap-1.5 font-semibold">
        <AlertTriangle className="size-3.5 shrink-0" />
        {SAMPLE_COVERAGE_HEADING}
      </p>
      {note.lines.map((line, i) => (
        <p key={i} className={i === 0 ? "leading-relaxed" : "mt-0.5 text-[11px]"}>
          {splitBoldSegments(line).map((seg, k) =>
            seg.bold ? <strong key={k}>{seg.text}</strong> : <React.Fragment key={k}>{seg.text}</React.Fragment>
          )}
        </p>
      ))}
      {manual.map((m) => (
        <p key={m} className="mt-1.5 text-[11px]">
          {m}
        </p>
      ))}
    </div>
  );
}
