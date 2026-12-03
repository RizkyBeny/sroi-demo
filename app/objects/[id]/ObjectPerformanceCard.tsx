"use client";

import * as React from "react";
import {
  Sparkles,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Radio,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTimeID } from "@/lib/formatters";

interface PerformanceData {
  trendStatus: "MEMBAIK" | "STABIL" | "PERLU_PERHATIAN" | "MENURUN";
  summary: string;
  progressHighlights: string[];
  risks: string[];
  recommendations: string[];
}

interface CachedPerformance {
  dataSignature: string;
  generatedAt: string;
  performance: PerformanceData;
}

const TREND_BADGE: Record<
  PerformanceData["trendStatus"],
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  MEMBAIK: { label: "Tren Membaik", variant: "default" },
  STABIL: { label: "Stabil", variant: "secondary" },
  PERLU_PERHATIAN: { label: "Perlu Perhatian", variant: "secondary" },
  MENURUN: { label: "Menurun / Berisiko", variant: "destructive" },
};

export function ObjectPerformanceCard({
  objectId,
  objectName,
  dataSignature,
}: {
  objectId: string;
  objectName: string;
  dataSignature: string;
}) {
  const storageKey = `sroi_obj_perf_v2_${objectId}`;
  const [syncing, setSyncing] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [cached, setCached] = React.useState<CachedPerformance | null>(null);
  const inFlightRef = React.useRef(false);

  const runSync = React.useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setSyncing(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/objects/${objectId}/performance-analysis`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Gagal menyinkronkan ringkasan performa.");
        return;
      }
      const next: CachedPerformance = {
        dataSignature,
        generatedAt: data.generatedAt,
        performance: data.performance,
      };
      setCached(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    } catch {
      setErrorMsg("Tidak dapat terhubung ke layanan analisis AI.");
    } finally {
      setSyncing(false);
      inFlightRef.current = false;
    }
  }, [objectId, dataSignature, storageKey]);

  React.useEffect(() => {
    let existing: CachedPerformance | null = null;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        existing = JSON.parse(raw) as CachedPerformance;
        setCached(existing);
      }
    } catch {
      // ignore
    }

    if (!existing || existing.dataSignature !== dataSignature) {
      void runSync();
    }
  }, [storageKey, dataSignature, runSync]);

  const p = cached?.performance;
  const badgeMeta = p ? TREND_BADGE[p.trendStatus] : null;

  return (
    <Card className="surface-card rounded-2xl border-primary/20">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="size-4 text-primary" aria-hidden="true" />
            Ringkasan &amp; Analisis Performa Historis (AI)
          </CardTitle>
          <CardDescription>
            Otomatis tersinkronisasi dari riwayat monitoring, survei, perubahan
            status, dan alert {objectName}.
          </CardDescription>
        </div>

        <Badge
          variant="outline"
          className="gap-1.5 text-[11px] shrink-0 self-start sm:self-center"
        >
          {syncing ? (
            <>
              <Loader2 className="size-3 animate-spin text-primary" aria-hidden="true" />
              Menyinkronkan...
            </>
          ) : (
            <>
              <Radio className="size-3 text-emerald-600" aria-hidden="true" />
              Auto-sync aktif
            </>
          )}
        </Badge>
      </CardHeader>

      <CardContent>
        {errorMsg && !p ? (
          <div
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-center justify-between gap-3"
          >
            <span>{errorMsg}</span>
            <Button variant="outline" size="xs" onClick={() => void runSync()}>
              Coba lagi
            </Button>
          </div>
        ) : !p ? (
          <div className="space-y-3" aria-busy="true" aria-label="Menyinkronkan ringkasan performa">
            <Skeleton className="h-16 w-full rounded-xl" />
            <div className="grid gap-3 md:grid-cols-3">
              <Skeleton className="h-28 rounded-xl" />
              <Skeleton className="h-28 rounded-xl" />
              <Skeleton className="h-28 rounded-xl" />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {badgeMeta && (
                <Badge variant={badgeMeta.variant}>{badgeMeta.label}</Badge>
              )}
              {cached && (
                <span className="text-[11px] text-muted-foreground">
                  Disinkronkan pada {formatDateTimeID(cached.generatedAt)}
                </span>
              )}
            </div>

            <p className="text-sm leading-relaxed text-foreground/90 rounded-xl bg-muted/40 p-3.5">
              {p.summary}
            </p>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-border p-3 space-y-2">
                <h4 className="text-xs font-semibold flex items-center gap-1.5 text-primary">
                  <TrendingUp className="size-3.5" aria-hidden="true" />
                  Sorotan Progres
                </h4>
                {p.progressHighlights.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Belum ada sorotan progres.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs text-foreground/85">
                    {p.progressHighlights.map((item, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <CheckCircle2
                          className="size-3.5 text-primary mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-border p-3 space-y-2">
                <h4 className="text-xs font-semibold flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="size-3.5" aria-hidden="true" />
                  Risiko Terdeteksi
                </h4>
                {p.risks.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Tidak ada risiko menonjol.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs text-foreground/85 list-disc pl-4">
                    {p.risks.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-border p-3 space-y-2">
                <h4 className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                  <CheckCircle2
                    className="size-3.5 text-primary"
                    aria-hidden="true"
                  />
                  Rekomendasi Pendampingan
                </h4>
                {p.recommendations.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Pertahankan pemantauan rutin.
                  </p>
                ) : (
                  <ol className="space-y-1.5 text-xs text-foreground/85 list-decimal pl-4">
                    {p.recommendations.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
