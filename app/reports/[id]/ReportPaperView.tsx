import Link from "next/link";
import { ArrowLeft, ArrowDown, CheckCircle2, Sprout } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  formatDateID,
  formatDateTimeID,
  formatIDR,
  formatIDRCompact,
  formatSroiRatio,
} from "@/lib/formatters";
import { ReportPrintButtons } from "./ReportPrintButtons";

export interface ReportSnapshotData {
  organization: { name: string; address?: string };
  program: {
    name: string;
    code: string;
    region: string;
    description?: string;
    startDate: string;
    totalObjects: number;
  };
  model: {
    horizonYears: number;
    discountRate: number;
    benefitStartYear: number;
    dropOffPolicy: string;
    eligibilityThreshold: number;
  };
  result: {
    id: string;
    totalInvestment: number;
    totalSocialValuePv: number;
    netSocialValue: number;
    sroiRatio: number;
    netSroiRatio: number;
    credibilityLevel: string;
    credibilityScore: number;
    credibility: {
      verifiedRatio: number;
      coverageRatio: number;
      openFlagsCount: number;
      directValuationRatio: number;
    };
    eligibilityStatus: string;
    sensitivity: Array<{
      parameter: string;
      variation: string;
      sroiRatio: number;
      deltaPct: number;
    }>;
    recommendations: string[];
    sdgSummary: Array<{ sdg: string; valuePv: number }>;
    lines: Array<{
      id: string;
      stakeholderCode?: string;
      stakeholderName: string;
      investment: number;
      socialValuePv: number;
      sroiRatio: number | null;
      valuePerIdr1: number;
      impactSummary: string | null;
    }>;
    calculatedAt: string;
  };
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-lg font-bold tracking-tight border-l-4 border-primary pl-3 text-foreground">
      {children}
    </h2>
  );
}

function Highlight({ children }: { children: React.ReactNode }) {
  return (
    <strong className="font-semibold text-foreground bg-primary/10 px-1 py-0.5 rounded print:bg-emerald-50">
      {children}
    </strong>
  );
}

export function ReportPaperView({
  reportId,
  title,
  versionLabel,
  authorName,
  publishedAt,
  snap,
  isPrintMode = false,
}: {
  reportId: string;
  title: string;
  versionLabel: string;
  authorName: string;
  publishedAt: Date;
  snap: ReportSnapshotData;
  isPrintMode?: boolean;
}) {
  const sortedLines = [...snap.result.lines].sort(
    (a, b) => b.valuePerIdr1 - a.valuePerIdr1
  );
  const maxValPerIdr1 = Math.max(
    1,
    ...sortedLines.map((l) => Math.abs(l.valuePerIdr1))
  );
  const topThreeDrivers = sortedLines.slice(0, 3);
  const ratioFormatted = snap.result.sroiRatio.toFixed(2).replace(".", ",");
  const netRatioFormatted = snap.result.netSroiRatio
    .toFixed(2)
    .replace(".", ",");
  const coveragePct = Math.round(
    (snap.result.credibility.coverageRatio ?? 0) * 100
  );

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        {!isPrintMode ? (
          <Link href="/reports">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="size-4 mr-1.5" />
              Semua Laporan
            </Button>
          </Link>
        ) : (
          <span className="text-xs text-muted-foreground">
            Mode Pratinjau Cetak SROI Report ({versionLabel})
          </span>
        )}
        <ReportPrintButtons
          reportId={reportId}
          title={title}
          lines={snap.result.lines}
          isPrintMode={isPrintMode}
        />
      </div>

      {/* Paper-style Editorial Report Container */}
      <article className="surface-card rounded-2xl bg-card text-card-foreground p-6 sm:p-10 space-y-8 print:border-0 print:rounded-none print:p-0 print:shadow-none">
        {/* Document Title + Key Highlights Strip */}
        <header className="space-y-2 border-b border-border pb-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
              <Sprout className="size-4" />
              {snap.organization.name} — EVALUATIVE
            </span>
            <Badge variant="outline" className="text-[11px]">
              {versionLabel} •{" "}
              {snap.result.eligibilityStatus === "WORTH_IT"
                ? "Worth It"
                : "Perlu Evaluasi"}{" "}
              • Keyakinan {snap.result.credibilityLevel}
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
            Laporan Analisis Social Return on Investment (SROI) Komprehensif:{" "}
            {snap.program.name}
          </h1>
          <p className="text-xs text-muted-foreground">
            Wilayah: {snap.program.region} • Responden:{" "}
            {snap.program.totalObjects} objek • Diterbitkan oleh {authorName}{" "}
            pada {formatDateTimeID(publishedAt)}
          </p>

          {/* Key SROI Highlights Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3">
            <div className="rounded-xl bg-primary/10 border border-primary/20 p-3">
              <span className="text-[11px] text-muted-foreground font-medium">
                Rasio SROI
              </span>
              <p className="text-xl font-bold text-primary tabular-nums mt-0.5">
                {formatSroiRatio(
                  snap.result.sroiRatio,
                  snap.result.totalInvestment
                )}
              </p>
            </div>
            <div className="rounded-xl bg-muted/40 border border-border p-3">
              <span className="text-[11px] text-muted-foreground font-medium">
                Nilai Sosial (PV)
              </span>
              <p className="text-base font-bold tabular-nums mt-1">
                {formatIDRCompact(snap.result.totalSocialValuePv)}
              </p>
            </div>
            <div className="rounded-xl bg-muted/40 border border-border p-3">
              <span className="text-[11px] text-muted-foreground font-medium">
                Total Investasi
              </span>
              <p className="text-base font-bold tabular-nums mt-1">
                {formatIDRCompact(snap.result.totalInvestment)}
              </p>
            </div>
            <div className="rounded-xl bg-muted/40 border border-border p-3">
              <span className="text-[11px] text-muted-foreground font-medium">
                Kelayakan &amp; Keyakinan
              </span>
              <p className="text-sm font-bold mt-1">
                {snap.result.eligibilityStatus === "WORTH_IT"
                  ? "Worth It"
                  : "Evaluasi"}{" "}
                ({snap.result.credibilityLevel})
              </p>
            </div>
          </div>
        </header>

        {/* 1. Ringkasan Eksekutif */}
        <section className="space-y-3 print-avoid-break">
          <SectionHeading>1. Ringkasan Eksekutif</SectionHeading>
          <p className="text-sm leading-relaxed text-foreground/90">
            Analisis Social Return on Investment (SROI) ini mengevaluasi dampak
            sosial, ekonomi, dan lingkungan dari program{" "}
            <Highlight>{snap.program.name}</Highlight> yang menargetkan{" "}
            <Highlight>{snap.program.totalObjects} objek CSR</Highlight> di{" "}
            {snap.program.region}. Analisis SROI menunjukkan bahwa setiap{" "}
            <Highlight>IDR 1</Highlight> yang diinvestasikan menghasilkan nilai
            sosial sebesar <Highlight>IDR {ratioFormatted}</Highlight> (NPV{" "}
            <Highlight>{formatIDR(snap.result.netSocialValue)}</Highlight>, Net
            SROI <Highlight>{netRatioFormatted} : 1</Highlight>).
          </p>

          {topThreeDrivers.length > 0 && (
            <div className="text-sm leading-relaxed text-foreground/90">
              <Highlight>Area Penciptaan Nilai Utama:</Highlight>
              <ul className="list-disc pl-5 mt-1.5 space-y-1 marker:text-primary">
                {topThreeDrivers.map((d, i) => (
                  <li key={i}>
                    <Highlight>{d.stakeholderName}</Highlight>: menyumbang{" "}
                    <Highlight>
                      IDR {d.valuePerIdr1.toFixed(2).replace(".", ",")} per IDR 1
                    </Highlight>{" "}
                    ({formatIDR(d.socialValuePv)})
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-sm leading-relaxed text-foreground/90">
            Dengan tingkat kepercayaan SROI{" "}
            <Highlight>
              &quot;{snap.result.credibilityLevel}&quot; (skor{" "}
              {snap.result.credibilityScore}/100, cakupan responden{" "}
              {coveragePct}%)
            </Highlight>
            , Pernyataan Kelayakan Investasi:{" "}
            <Highlight>
              {snap.result.eligibilityStatus === "WORTH_IT"
                ? '"Worth It" (Layak Dilanjutkan)'
                : '"Perlu Evaluasi Ulang"'}
            </Highlight>
            .
          </p>
        </section>

        {/* 2. Proses Metodologi Riset */}
        <section className="space-y-3 print-avoid-break">
          <SectionHeading>2. Proses Metodologi Riset</SectionHeading>
          <p className="text-sm leading-relaxed text-foreground/90">
            Analisis ini mengadopsi pendekatan tiga tahap yang sistematis untuk
            memastikan evaluasi yang holistik, transparan, dan dapat diaudit:
          </p>
          <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2">
            <div className="rounded-lg border border-border bg-card px-4 py-2.5">
              <p className="text-xs font-semibold text-primary">
                TAHAP 1: PENGUMPULAN DATA SURVEI LAPANGAN
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Pengisian formulir digital &amp; import Excel/CSV terikat versi
                form beserta tanda tangan &amp; persetujuan UU PDP.
              </p>
            </div>
            <div className="flex justify-center text-muted-foreground">
              <ArrowDown className="size-4" />
            </div>
            <div className="rounded-lg border border-border bg-card px-4 py-2.5">
              <p className="text-xs font-semibold text-primary">
                TAHAP 2: VERIFIKASI &amp; PENJAMINAN KUALITAS DATA (QA)
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Deteksi otomatis outlier &amp; koreksi ekstrem, review
                verifikator, serta audit trail perubahan nilai.
              </p>
            </div>
            <div className="flex justify-center text-muted-foreground">
              <ArrowDown className="size-4" />
            </div>
            <div className="rounded-lg border border-border bg-card px-4 py-2.5">
              <p className="text-xs font-semibold text-primary">
                TAHAP 3: PENGUKURAN DAMPAK &amp; KUANTIFIKASI SROI
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Kalkulasi manfaat bersih (Deadweight, Atribusi, Displacement),
                diskonto multi-tahun, dan Nilai Sosial per IDR 1 Investasi.
              </p>
            </div>
          </div>
        </section>

        {/* 3. Indeks Skor SROI & Distribusi Nilai per IDR 1 */}
        <section className="space-y-4 print-avoid-break">
          <SectionHeading>
            3. Indeks Skor SROI — Rincian Nilai Sosial
          </SectionHeading>
          <p className="text-sm text-muted-foreground">
            Tabel dan grafik berikut merangkum nilai sosial yang diciptakan
            untuk setiap pemangku kepentingan berdasarkan total investasi{" "}
            <Highlight>{formatIDR(snap.result.totalInvestment)}</Highlight>{" "}
            dengan horizon proyeksi{" "}
            <Highlight>{snap.model.horizonYears} tahun</Highlight> (discount
            rate {(snap.model.discountRate * 100).toFixed(1)}%).
          </p>

          {/* Horizontal Bar: Nilai Sosial per IDR 1 Investasi */}
          <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Distribusi Nilai Sosial per IDR 1 Investasi
            </h3>
            <div className="space-y-2.5">
              {sortedLines.map((l) => {
                const pct = Math.max(
                  4,
                  Math.round((Math.abs(l.valuePerIdr1) / maxValPerIdr1) * 100)
                );
                const isNeg = l.valuePerIdr1 < 0;
                return (
                  <div key={l.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium">{l.stakeholderName}</span>
                      <span
                        className={`font-semibold tabular-nums shrink-0 ${
                          isNeg ? "text-destructive" : "text-foreground"
                        }`}
                      >
                        IDR {l.valuePerIdr1.toFixed(2).replace(".", ",")}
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

          {/* Wrapped Non-Scrolling Table */}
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
                {snap.result.lines.map((l) => (
                  <tr key={l.id} className="hover:bg-muted/30">
                    <td className="px-3 py-2.5 font-medium text-primary align-top break-words">
                      {l.stakeholderName}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums align-top break-words">
                      {formatIDR(l.investment)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums align-top break-words">
                      {formatIDR(l.socialValuePv)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-semibold align-top">
                      {formatSroiRatio(l.sroiRatio, l.investment)}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground align-top break-words leading-relaxed">
                      {l.impactSummary || "—"}
                    </td>
                  </tr>
                ))}
                <tr className="bg-primary/15 font-bold">
                  <td className="px-3 py-2.5 text-primary align-top">
                    TOTAL SROI
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums align-top">
                    {formatIDR(snap.result.totalInvestment)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums align-top">
                    {formatIDR(snap.result.totalSocialValuePv)}
                  </td>
                  <td
                    colSpan={2}
                    className="px-3 py-2.5 text-right tabular-nums text-primary align-top"
                  >
                    {ratioFormatted} : 1 (Net SROI: {netRatioFormatted} : 1)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* 4. Metodologi Kalkulasi SROI Rinci */}
        <section className="space-y-2.5 print-avoid-break">
          <SectionHeading>4. Metodologi Kalkulasi SROI Rinci</SectionHeading>
          <p className="text-sm text-muted-foreground">
            Perhitungan SROI didasarkan pada formula:{" "}
            <Highlight>
              Rasio SROI = Total Nilai Sosial (PV) ÷ Jumlah Investasi Awal
            </Highlight>{" "}
            dengan memperhitungkan faktor koreksi (Deadweight, Atribusi,
            Displacement) serta diskonto multi-tahun.
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-sm text-foreground/90 marker:text-primary">
            <li>
              <Highlight>Jumlah Investasi Terhitung:</Highlight>{" "}
              <span className="tabular-nums">
                {formatIDR(snap.result.totalInvestment)}
              </span>{" "}
              (bantuan program + biaya tambahan responden).
            </li>
            <li>
              <Highlight>Total Nilai Sosial Kini (PV):</Highlight>{" "}
              <span className="tabular-nums">
                {formatIDR(snap.result.totalSocialValuePv)}
              </span>{" "}
              (nilai bersih setelah dikurangi koreksi).
            </li>
            <li>
              <Highlight>Parameter Diskonto &amp; Drop-off:</Highlight> Horizon
              maksimum {snap.model.horizonYears} tahun, discount rate{" "}
              {(snap.model.discountRate * 100).toFixed(1)}%, mulai tahun ke-
              {snap.model.benefitStartYear}, kebijakan drop-off{" "}
              {snap.model.dropOffPolicy}.
            </li>
          </ul>
        </section>

        {/* 5. Analisis Dampak per Pemangku Kepentingan */}
        <section className="space-y-4 print-break-before">
          <SectionHeading>
            5. Analisis Dampak Pemangku Kepentingan
          </SectionHeading>
          <div className="space-y-3">
            {sortedLines.map((l) => (
              <div
                key={l.id}
                className="rounded-xl border border-border p-4 space-y-2 print-avoid-break"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-primary">
                    {l.stakeholderName} — Kontribusi SROI: IDR{" "}
                    {l.valuePerIdr1.toFixed(2).replace(".", ",")} per IDR 1
                  </h3>
                  <Badge variant="secondary" className="tabular-nums">
                    Rasio: {formatSroiRatio(l.sroiRatio, l.investment)}
                  </Badge>
                </div>
                <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-foreground/85 marker:text-primary">
                  <li>
                    <Highlight>Hasil Sosial Spesifik:</Highlight>{" "}
                    {l.impactSummary ||
                      "Peningkatan pendapatan bersih dan efisiensi operasional."}
                  </li>
                  <li>
                    <Highlight>Nilai Kini (PV) Teratribusi:</Highlight>{" "}
                    <span className="tabular-nums font-medium">
                      {formatIDR(l.socialValuePv)}
                    </span>{" "}
                    dari investasi{" "}
                    <span className="tabular-nums">
                      {formatIDR(l.investment)}
                    </span>
                    .
                  </li>
                </ul>
              </div>
            ))}
          </div>
          {snap.result.sdgSummary.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-medium text-muted-foreground">
                Kontribusi SDG Terpetakan:
              </span>
              {snap.result.sdgSummary.map((s) => (
                <Badge key={s.sdg} variant="outline">
                  {s.sdg}: {formatIDRCompact(s.valuePv)}
                </Badge>
              ))}
            </div>
          )}
        </section>

        {/* 6. Kualitas SROI, Kredibilitas & Sensitivitas */}
        <section className="space-y-3 print-avoid-break">
          <SectionHeading>
            6. Kualitas SROI, Kredibilitas &amp; Analisis Sensitivitas
          </SectionHeading>
          <p className="text-sm text-foreground/90">
            Kredibilitas analisis SROI dinilai pada tingkat{" "}
            <Highlight>
              &quot;{snap.result.credibilityLevel}&quot; (Skor{" "}
              {snap.result.credibilityScore}/100)
            </Highlight>
            . Cakupan responden terverifikasi mencapai{" "}
            <Highlight>{coveragePct}%</Highlight> dengan{" "}
            <Highlight>{snap.result.credibility.openFlagsCount ?? 0}</Highlight>{" "}
            flag kualitas data terbuka.
          </p>
          <div className="rounded-xl border border-border overflow-hidden">
            <table className="w-full table-fixed border-collapse text-xs sm:text-sm">
              <thead className="bg-muted/60">
                <tr>
                  <th className="w-[35%] px-3 py-2 text-left font-medium">
                    Parameter Uji
                  </th>
                  <th className="w-[35%] px-3 py-2 text-left font-medium">
                    Skenario Variasi
                  </th>
                  <th className="w-[15%] px-3 py-2 text-right font-medium">
                    Rasio SROI
                  </th>
                  <th className="w-[15%] px-3 py-2 text-right font-medium">
                    Perubahan
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {snap.result.sensitivity.map((s, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2 font-medium break-words">
                      {s.parameter}
                    </td>
                    <td className="px-3 py-2 text-xs text-muted-foreground break-words">
                      {s.variation}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums font-semibold">
                      {formatSroiRatio(s.sroiRatio, 1)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-xs">
                      {s.deltaPct > 0 ? "+" : ""}
                      {s.deltaPct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 7. Rekomendasi Strategis */}
        <section className="space-y-2.5 print-avoid-break">
          <SectionHeading>
            7. Rekomendasi Strategis untuk Peningkatan Dampak
          </SectionHeading>
          <ol className="list-decimal pl-5 space-y-1.5 text-sm text-foreground/90 marker:font-semibold marker:text-primary">
            {snap.result.recommendations.map((r, i) => (
              <li key={i} className="pl-1">
                {r}
              </li>
            ))}
          </ol>
        </section>

        {/* 8. Kesimpulan & Lampiran */}
        <section className="space-y-3 print-avoid-break">
          <SectionHeading>8. Kesimpulan</SectionHeading>
          <p className="text-sm leading-relaxed text-foreground/90">
            Analisis SROI ini secara kuantitatif menegaskan bahwa program{" "}
            <Highlight>{snap.program.name}</Highlight> menghasilkan{" "}
            <Highlight>IDR {ratioFormatted}</Highlight> nilai sosial untuk setiap
            IDR 1 yang diinvestasikan. Dengan komitmen pemantauan progres
            berkala dan verifikasi data survei berkelanjutan, program ini layak
            untuk dilanjutkan dan diperluas dampaknya.
          </p>
          <footer className="pt-4 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5 text-primary" />
              Hasil SROI ID: {snap.result.id} • Dihitung{" "}
              {formatDateID(snap.result.calculatedAt)}
            </span>
            <span>
              {snap.organization.name} — SROI &amp; CSR Impact Platform
            </span>
          </footer>
        </section>
      </article>
    </div>
  );
}
