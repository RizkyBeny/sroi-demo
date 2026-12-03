import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowDown, CheckCircle2, Sprout } from "lucide-react";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { AppShell } from "@/app/components/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatDateID,
  formatDateTimeID,
  formatIDR,
  formatIDRCompact,
  formatSroiRatio,
} from "@/lib/formatters";
import { ReportPrintButtons } from "./ReportPrintButtons";

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-lg font-bold tracking-tight border-l-4 border-primary pl-3 text-foreground">
      {children}
    </h2>
  );
}

export default async function ReportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;

  const report = await prisma.report.findFirst({
    where: { id, program: { orgId: session.orgId } },
    include: { author: { select: { name: true } } },
  });

  if (!report) notFound();

  const snap = JSON.parse(report.snapshotJson) as {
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
  };

  const sortedLines = [...snap.result.lines].sort(
    (a, b) => b.valuePerIdr1 - a.valuePerIdr1
  );
  const maxValPerIdr1 = Math.max(
    1,
    ...sortedLines.map((l) => Math.abs(l.valuePerIdr1))
  );
  const topThreeDrivers = sortedLines.slice(0, 3);
  const ratioFormatted = snap.result.sroiRatio.toFixed(2).replace(".", ",");
  const coveragePct = Math.round(
    (snap.result.credibility.coverageRatio ?? 0) * 100
  );

  return (
    <AppShell user={session}>
      <div className="space-y-6 max-w-4xl mx-auto">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <Link href="/reports">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="size-4 mr-1" />
              Semua Laporan
            </Button>
          </Link>
          <ReportPrintButtons
            title={report.title}
            lines={snap.result.lines}
          />
        </div>

        {/* Paper-style Editorial Report Container */}
        <article className="surface-card rounded-2xl bg-card text-card-foreground p-6 sm:p-10 space-y-8 print:border-0 print:p-0 print:shadow-none">
          {/* Document Title */}
          <header className="space-y-2 border-b border-border pb-6">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                <Sprout className="size-4" />
                {snap.organization.name}
              </span>
              <Badge variant="outline" className="text-[11px]">
                {report.versionLabel} • Immutable
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
              Laporan Analisis Social Return on Investment (SROI) Komprehensif:{" "}
              {snap.program.name}
            </h1>
            <p className="text-xs text-muted-foreground">
              Wilayah: {snap.program.region} • Diterbitkan oleh{" "}
              {report.author.name} pada {formatDateTimeID(report.publishedAt)}
            </p>
          </header>

          {/* 1. Ringkasan Eksekutif */}
          <section className="space-y-3">
            <SectionHeading>Ringkasan Eksekutif</SectionHeading>
            <p className="text-sm leading-relaxed text-foreground/90">
              Analisis Social Return on Investment (SROI) ini mengevaluasi
              dampak sosial, ekonomi, dan lingkungan dari program{" "}
              <strong>{snap.program.name}</strong> yang menargetkan{" "}
              <strong>{snap.program.totalObjects} objek CSR</strong> di{" "}
              {snap.program.region}.{" "}
              <strong>
                Analisis SROI menunjukkan bahwa setiap IDR 1 yang diinvestasikan
                menghasilkan nilai sosial sebesar IDR {ratioFormatted}
              </strong>
              .{" "}
              {sortedLines[0] && (
                <>
                  Rasio yang kuat ini didorong terutama oleh penciptaan nilai
                  pada kelompok{" "}
                  <strong>{sortedLines[0].stakeholderName}</strong> (menyumbang{" "}
                  <span className="tabular-nums font-medium">
                    IDR {sortedLines[0].valuePerIdr1.toFixed(2).replace(".", ",")}
                  </span>{" "}
                  per IDR 1).
                </>
              )}
            </p>

            {topThreeDrivers.length > 0 && (
              <p className="text-sm leading-relaxed text-foreground/90">
                Area penciptaan nilai utama meliputi:{" "}
                {topThreeDrivers
                  .map(
                    (d, i) =>
                      `(${i + 1}) ${d.stakeholderName} (IDR ${d.valuePerIdr1
                        .toFixed(2)
                        .replace(".", ",")} per IDR 1)`
                  )
                  .join(", ")}
                .
              </p>
            )}

            <p className="text-sm leading-relaxed text-foreground/90">
              Dengan tingkat kepercayaan SROI{" "}
              <strong>&quot;{snap.result.credibilityLevel}&quot;</strong> (skor{" "}
              {snap.result.credibilityScore}/100, cakupan responden{" "}
              {coveragePct}%),{" "}
              <strong>
                Pernyataan Kelayakan Investasi:{" "}
                {snap.result.eligibilityStatus === "WORTH_IT"
                  ? '"Worth It" (Layak Dilanjutkan)'
                  : '"Perlu Evaluasi Ulang"'}
              </strong>
              .
            </p>
          </section>

          {/* 2. Proses Metodologi Riset */}
          <section className="space-y-3 print-avoid-break">
            <SectionHeading>Proses Metodologi Riset</SectionHeading>
            <p className="text-sm leading-relaxed text-foreground/90">
              Analisis ini mengadopsi pendekatan tiga tahap yang sistematis
              untuk memastikan evaluasi yang holistik, transparan, dan dapat
              diaudit:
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
              Indeks Skor SROI — Rincian Nilai Sosial
            </SectionHeading>
            <p className="text-sm text-muted-foreground">
              Tabel dan grafik berikut merangkum nilai sosial yang diciptakan
              untuk setiap pemangku kepentingan berdasarkan total investasi{" "}
              <strong className="text-foreground tabular-nums">
                {formatIDR(snap.result.totalInvestment)}
              </strong>{" "}
              dengan horizon proyeksi{" "}
              <strong>{snap.model.horizonYears} tahun</strong> (discount rate{" "}
              {(snap.model.discountRate * 100).toFixed(1)}%).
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
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium">{l.stakeholderName}</span>
                        <span
                          className={`font-semibold tabular-nums ${
                            isNeg ? "text-destructive" : "text-foreground"
                          }`}
                        >
                          {isNeg
                            ? `(IDR ${l.valuePerIdr1
                                .toFixed(2)
                                .replace(".", ",")})`
                            : `IDR ${l.valuePerIdr1
                                .toFixed(2)
                                .replace(".", ",")}`}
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

            {/* Indeks Skor SROI Table (Highlighted Total Row) */}
            <div className="rounded-xl border border-border overflow-hidden">
              <Table>
                <TableHeader className="bg-primary text-primary-foreground">
                  <TableRow className="hover:bg-primary">
                    <TableHead className="text-primary-foreground font-semibold">
                      Kelompok Pemangku Kepentingan
                    </TableHead>
                    <TableHead className="text-right text-primary-foreground font-semibold">
                      Investasi (IDR)
                    </TableHead>
                    <TableHead className="text-right text-primary-foreground font-semibold">
                      Nilai Sosial Diciptakan (IDR)
                    </TableHead>
                    <TableHead className="text-right text-primary-foreground font-semibold">
                      Rasio SROI
                    </TableHead>
                    <TableHead className="text-primary-foreground font-semibold">
                      Deskripsi Dampak Utama
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {snap.result.lines.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="font-medium text-primary">
                        {l.stakeholderName}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatIDR(l.investment)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatIDR(l.socialValuePv)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-semibold">
                        {formatSroiRatio(l.sroiRatio, l.investment)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-xs">
                        {l.impactSummary || "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-primary/15 font-bold hover:bg-primary/15">
                    <TableCell className="text-primary">TOTAL SROI</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatIDR(snap.result.totalInvestment)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatIDR(snap.result.totalSocialValuePv)}
                    </TableCell>
                    <TableCell
                      colSpan={2}
                      className="text-right tabular-nums text-primary"
                    >
                      {ratioFormatted} : 1 (IDR {ratioFormatted} per IDR 1
                      diinvestasikan)
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </section>

          {/* 4. Metodologi Kalkulasi SROI Rinci */}
          <section className="space-y-2.5 print-avoid-break">
            <SectionHeading>Metodologi Kalkulasi SROI Rinci</SectionHeading>
            <p className="text-sm text-muted-foreground">
              Perhitungan SROI didasarkan pada formula:{" "}
              <strong className="text-foreground">
                Rasio SROI = Total Nilai Sosial (PV) ÷ Jumlah Investasi Awal
              </strong>{" "}
              dengan memperhitungkan faktor koreksi (Deadweight, Atribusi,
              Displacement) serta diskonto multi-tahun.
            </p>
            <ul className="list-disc pl-5 space-y-1 text-sm text-foreground/90">
              <li>
                <strong>Jumlah Investasi Terhitung:</strong>{" "}
                <span className="tabular-nums">
                  {formatIDR(snap.result.totalInvestment)}
                </span>{" "}
                (bantuan program + biaya tambahan responden).
              </li>
              <li>
                <strong>Total Nilai Sosial Kini (PV):</strong>{" "}
                <span className="tabular-nums">
                  {formatIDR(snap.result.totalSocialValuePv)}
                </span>{" "}
                (nilai bersih setelah dikurangi koreksi).
              </li>
              <li>
                <strong>Parameter Diskonto &amp; Drop-off:</strong> Horizon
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
              Analisis Dampak Pemangku Kepentingan
            </SectionHeading>
            <div className="space-y-4">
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
                  <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-foreground/85">
                    <li>
                      <strong>Hasil Sosial Spesifik:</strong>{" "}
                      {l.impactSummary ||
                        "Peningkatan pendapatan bersih dan efisiensi operasional."}
                    </li>
                    <li>
                      <strong>Nilai Kini (PV) Teratribusi:</strong>{" "}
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
              Kualitas SROI, Kredibilitas &amp; Analisis Sensitivitas
            </SectionHeading>
            <p className="text-sm text-foreground/90">
              Kredibilitas analisis SROI dinilai pada tingkat{" "}
              <strong>
                &quot;{snap.result.credibilityLevel}&quot; (Skor{" "}
                {snap.result.credibilityScore}/100)
              </strong>
              . Cakupan responden terverifikasi mencapai{" "}
              <strong>{coveragePct}%</strong> dengan{" "}
              <strong>{snap.result.credibility.openFlagsCount ?? 0}</strong>{" "}
              flag kualitas data terbuka.
            </p>
            <div className="rounded-xl border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Parameter Uji</TableHead>
                    <TableHead>Skenario Variasi</TableHead>
                    <TableHead className="text-right">Rasio SROI</TableHead>
                    <TableHead className="text-right">Perubahan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {snap.result.sensitivity.map((s, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="text-sm font-medium">
                        {s.parameter}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {s.variation}
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-semibold">
                        {formatSroiRatio(s.sroiRatio, 1)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        {s.deltaPct > 0 ? "+" : ""}
                        {s.deltaPct.toFixed(1)}%
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>

          {/* 7. Rekomendasi Strategis */}
          <section className="space-y-2.5 print-avoid-break">
            <SectionHeading>
              Rekomendasi Strategis untuk Peningkatan Dampak
            </SectionHeading>
            <ol className="list-decimal pl-5 space-y-1.5 text-sm text-foreground/90">
              {snap.result.recommendations.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ol>
          </section>

          {/* 8. Kesimpulan & Lampiran */}
          <section className="space-y-3 print-avoid-break">
            <SectionHeading>Kesimpulan</SectionHeading>
            <p className="text-sm leading-relaxed text-foreground/90">
              Analisis SROI ini secara kuantitatif menegaskan bahwa program{" "}
              <strong>{snap.program.name}</strong> menghasilkan{" "}
              <strong>IDR {ratioFormatted}</strong> nilai sosial untuk setiap
              IDR 1 yang diinvestasikan. Dengan komitmen pemantauan progres
              berkala dan verifikasi data survei berkelanjutan, program ini
              layak untuk dilanjutkan dan diperluas dampaknya.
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
    </AppShell>
  );
}
