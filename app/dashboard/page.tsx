import Link from "next/link";
import {
  ArrowUpRight,
  AlertTriangle,
  CheckCircle2,
  Coins,
  TrendingUp,
  Users,
  ClipboardCheck,
  Sparkles,
} from "lucide-react";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { AppShell } from "@/app/components/AppShell";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatIDR,
  formatIDRCompact,
  formatInteger,
  formatSroiRatio,
} from "@/lib/formatters";
import { DashboardCharts } from "./DashboardCharts";
import { SroiRatioTooltip, SroiPvTooltip } from "@/app/components/SroiRatioTooltip";

export default async function DashboardPage() {
  const session = await requireSession();

  const [programs, objectsHealth, surveyStats, alerts] = await Promise.all([
    prisma.program.findMany({
      where: { orgId: session.orgId },
      include: {
        sroiResults: {
          orderBy: { calculatedAt: "desc" },
          take: 1,
          include: { lines: true },
        },
        _count: {
          select: { csrObjects: true, alerts: { where: { isResolved: false } } },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.csrObject.groupBy({
      by: ["healthStatus"],
      where: { orgId: session.orgId, isArchived: false },
      _count: true,
    }),
    prisma.surveyResponse.groupBy({
      by: ["status"],
      where: { wave: { program: { orgId: session.orgId } } },
      _count: true,
    }),
    prisma.alert.findMany({
      where: {
        program: { orgId: session.orgId },
        isResolved: false,
      },
      include: {
        program: { select: { name: true } },
        csrObject: { select: { name: true, respondentCode: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
  ]);

  const totalObjects = objectsHealth.reduce((acc, g) => acc + g._count, 0);
  const atRiskObjects =
    objectsHealth.find((h) => h.healthStatus === "BERISIKO")?._count ?? 0;
  const attentionObjects =
    objectsHealth.find((h) => h.healthStatus === "PERLU_PERHATIAN")?._count ?? 0;

  const verifiedSurveys =
    surveyStats.find((s) => s.status === "VERIFIED")?._count ?? 0;
  const submittedSurveys =
    surveyStats.find((s) => s.status === "SUBMITTED")?._count ?? 0;
  const coveragePct =
    totalObjects > 0 ? Math.round((verifiedSurveys / totalObjects) * 100) : 0;

  let aggregateInvestment = 0;
  let aggregateSocialPv = 0;
  const stakeholderMap: Record<
    string,
    { name: string; investment: number; socialValuePv: number }
  > = {};
  const pillarMap: Record<string, number> = {
    EKONOMI: 0,
    SOSIAL: 0,
    LINGKUNGAN: 0,
  };

  for (const p of programs) {
    const latest = p.sroiResults[0];
    if (latest) {
      aggregateInvestment += latest.totalInvestment;
      aggregateSocialPv += latest.totalSocialValuePv;
      for (const line of latest.lines) {
        if (!stakeholderMap[line.stakeholderCode]) {
          stakeholderMap[line.stakeholderCode] = {
            name: line.stakeholderName,
            investment: 0,
            socialValuePv: 0,
          };
        }
        stakeholderMap[line.stakeholderCode].investment += line.investment;
        stakeholderMap[line.stakeholderCode].socialValuePv +=
          line.socialValuePv;
      }
      try {
        const snap = JSON.parse(latest.snapshotJson);
        for (const pb of snap.pillarBreakdown ?? []) {
          pillarMap[pb.pillar] = (pillarMap[pb.pillar] ?? 0) + pb.valuePv;
        }
      } catch {
        // ignore invalid json
      }
    } else {
      aggregateInvestment += p.totalInvestment;
    }
  }

  const aggregateRatio =
    aggregateInvestment > 0 ? aggregateSocialPv / aggregateInvestment : 0;
  const isWorthIt = aggregateRatio > 1;

  const stakeholderLines = Object.values(stakeholderMap)
    .map((s) => ({
      ...s,
      sroiRatio: s.investment > 0 ? s.socialValuePv / s.investment : null,
      valuePerIdr1:
        aggregateInvestment > 0 ? s.socialValuePv / aggregateInvestment : 0,
    }))
    .sort((a, b) => b.valuePerIdr1 - a.valuePerIdr1);

  const maxPerIdr1 = Math.max(
    1,
    ...stakeholderLines.map((l) => Math.abs(l.valuePerIdr1))
  );

  return (
    <AppShell user={session}>
      <div className="space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">
              Ringkasan Portofolio CSR
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Gambaran umum dampak sosial, nilai manfaat yang dihasilkan, dan
              kondisi penerima manfaat di lapangan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link href="/surveys">
              <Button variant="outline" size="sm" className="min-h-[40px]">
                <ClipboardCheck className="size-4 mr-1.5" />
                Isi / Upload Survei
              </Button>
            </Link>
            <Link href="/programs">
              <Button size="sm" className="min-h-[40px]">
                Kelola Program
                <ArrowUpRight className="size-4 ml-1" />
              </Button>
            </Link>
          </div>
        </div>

        {/* 1. 4 KPI Cards — lega, mudah dipindai */}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="surface-card rounded-2xl border-primary/25 flex flex-col justify-between">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription className="text-[13px] font-medium text-foreground/75 inline-flex items-center gap-1">
                Pengembalian Sosial (SROI)
                <SroiRatioTooltip
                  pvBenefit={aggregateSocialPv}
                  investment={aggregateInvestment}
                  ratio={aggregateRatio}
                />
              </CardDescription>
              <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <TrendingUp className="size-4" />
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-2xl sm:text-3xl font-bold tabular-nums tracking-tight text-primary">
                  {formatSroiRatio(aggregateRatio, aggregateInvestment)}
                </span>
                {aggregateInvestment > 0 && (
                  <Badge
                    variant={isWorthIt ? "default" : "destructive"}
                    className="text-[11px]"
                  >
                    {isWorthIt ? "Layak" : "Perlu Evaluasi"}
                  </Badge>
                )}
              </div>
              <p className="text-[13px] text-muted-foreground leading-snug">
                Setiap Rp1 menghasilkan{" "}
                <span className="font-medium text-foreground tabular-nums">
                  {formatIDR(aggregateRatio)}
                </span>{" "}
                manfaat
              </p>
            </CardContent>
          </Card>

          <Card className="surface-card rounded-2xl flex flex-col justify-between">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription className="text-[13px] font-medium text-foreground/75 inline-flex items-center gap-1">
                Total Manfaat Sosial
                <SroiPvTooltip pvBenefit={aggregateSocialPv} />
              </CardDescription>
              <div className="size-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="size-4" />
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="text-2xl sm:text-3xl font-bold tabular-nums tracking-tight">
                {formatIDRCompact(aggregateSocialPv)}
              </div>
              <p className="text-[13px] text-muted-foreground tabular-nums leading-snug">
                Dari total investasi {formatIDRCompact(aggregateInvestment)}
              </p>
            </CardContent>
          </Card>

          <Card className="surface-card rounded-2xl flex flex-col justify-between">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription className="text-[13px] font-medium text-foreground/75">
                Penerima Manfaat
              </CardDescription>
              <div className="size-8 rounded-lg bg-muted text-muted-foreground flex items-center justify-center">
                <Users className="size-4" />
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="text-2xl sm:text-3xl font-bold tabular-nums tracking-tight">
                {formatInteger(totalObjects)}{" "}
                <span className="text-sm font-normal text-muted-foreground">
                  anggota
                </span>
              </div>
              <p className="text-[13px] text-muted-foreground leading-snug">
                {atRiskObjects > 0 || attentionObjects > 0
                  ? `${atRiskObjects} berisiko • ${attentionObjects} perlu perhatian`
                  : "Semua anggota dalam kondisi baik"}
              </p>
            </CardContent>
          </Card>

          <Card className="surface-card rounded-2xl flex flex-col justify-between">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription className="text-[13px] font-medium text-foreground/75">
                Survei Terverifikasi
              </CardDescription>
              <div className="size-8 rounded-lg bg-muted text-muted-foreground flex items-center justify-center">
                <Coins className="size-4" />
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-2xl sm:text-3xl font-bold tabular-nums tracking-tight">
                  {coveragePct}%
                </span>
                <span className="text-[13px] text-muted-foreground tabular-nums">
                  {verifiedSurveys} dari {totalObjects}
                </span>
              </div>
              <Progress value={coveragePct} className="h-2" />
            </CardContent>
          </Card>
        </div>

        {/* 2. Ringkasan Eksekutif & Kontribusi per Kelompok */}
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="surface-card rounded-2xl lg:col-span-7 flex flex-col">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Manfaat Sosial per Kelompok Penerima
              </CardTitle>
              <CardDescription className="text-[13px]">
                Nilai manfaat yang tercipta untuk setiap Rp1 investasi pada
                masing-masing kelompok
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-3 space-y-5 flex-1">
              {stakeholderLines.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  Belum ada data survei yang terverifikasi.
                </p>
              ) : (
                stakeholderLines.map((l) => {
                  const pct = Math.max(
                    5,
                    Math.round((Math.abs(l.valuePerIdr1) / maxPerIdr1) * 100)
                  );
                  return (
                    <div key={l.name} className="space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-medium text-foreground">
                          {l.name}
                        </span>
                        <div className="flex items-center gap-2 text-[13px] tabular-nums shrink-0">
                          <span className="font-semibold text-foreground">
                            {formatIDR(l.valuePerIdr1)} / Rp1
                          </span>
                          <Badge variant="secondary" className="text-xs">
                            {formatSroiRatio(l.sroiRatio, l.investment)}
                          </Badge>
                        </div>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card className="surface-card rounded-2xl lg:col-span-5 flex flex-col">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Sparkles className="size-4 text-primary" />
                  Intisari &amp; Tindak Lanjut
                </CardTitle>
                {alerts.length > 0 && (
                  <Badge variant="destructive" className="text-[11px]">
                    {alerts.length} perlu dicek
                  </Badge>
                )}
              </div>
              <CardDescription className="text-[13px]">
                Kesimpulan singkat portofolio &amp; hal yang perlu ditinjau
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-3 space-y-5 flex-1 flex flex-col justify-between">
              <div className="space-y-4">
                <p className="text-[15px] text-muted-foreground leading-7">
                  Setiap <strong className="text-foreground">Rp1</strong>{" "}
                  investasi CSR menghasilkan{" "}
                  <strong className="text-primary tabular-nums">
                    {formatIDR(aggregateRatio)}
                  </strong>{" "}
                  nilai manfaat sosial.
                  {stakeholderLines[0] && (
                    <>
                      {" "}
                      Kontribusi terbesar datang dari{" "}
                      <strong className="text-foreground">
                        {stakeholderLines[0].name}
                      </strong>{" "}
                      ({formatIDRCompact(stakeholderLines[0].socialValuePv)}).
                    </>
                  )}
                </p>

                {alerts.length > 0 && (
                  <div className="space-y-2.5 pt-3 border-t border-border/60">
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="size-3.5" />
                      Perlu Perhatian
                    </p>
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {alerts.slice(0, 4).map((al) => {
                        const targetHref =
                          al.code === "QA_FLAG_OPEN"
                            ? al.csrObjectId
                              ? `/objects/${al.csrObjectId}`
                              : "/surveys/review"
                            : al.csrObjectId
                            ? `/objects/${al.csrObjectId}`
                            : `/programs/${al.programId}?tab=monitoring`;
                        return (
                          <Link
                            key={al.id}
                            href={targetHref}
                            className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 hover:border-primary/40 hover:bg-muted/60 transition-colors group"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-[13px] font-medium truncate group-hover:text-primary">
                                {al.title}
                              </div>
                              <div className="text-xs text-muted-foreground truncate">
                                {al.message}
                              </div>
                            </div>
                            <ArrowUpRight className="size-4 shrink-0 text-primary" />
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2.5 pt-3 border-t border-border/60">
                <Link href="/reports">
                  <Button variant="outline" size="sm" className="min-h-[38px]">
                    Lihat Laporan PDF
                  </Button>
                </Link>
                {submittedSurveys > 0 && (
                  <Link href="/surveys/review">
                    <Button variant="secondary" size="sm" className="min-h-[38px]">
                      Review {submittedSurveys} Survei QA
                    </Button>
                  </Link>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 3. Grafik */}
        <DashboardCharts
          stakeholderData={stakeholderLines}
          pillarData={Object.entries(pillarMap).map(([pillar, valuePv]) => ({
            pillar,
            valuePv,
          }))}
        />

        {/* 4. Daftar Program CSR */}
        <Card className="surface-card rounded-2xl overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between pb-4">
            <div>
              <CardTitle className="text-base">Daftar Program CSR</CardTitle>
              <CardDescription className="text-[13px]">
                Rasio SROI terbaru dan tingkat kredibilitas data setiap program
              </CardDescription>
            </div>
            <Link href="/programs">
              <Button variant="ghost" size="sm">
                Lihat semua
                <ArrowUpRight className="size-3.5 ml-1" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Program</TableHead>
                  <TableHead>Wilayah</TableHead>
                  <TableHead className="text-right">Anggota</TableHead>
                  <TableHead className="text-right">Rasio SROI</TableHead>
                  <TableHead>Kredibilitas</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {programs.map((p) => {
                  const latest = p.sroiResults[0];
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="py-3.5">
                        <Link
                          href={`/programs/${p.id}`}
                          className="text-sm font-medium hover:text-primary hover:underline"
                        >
                          {p.name}
                        </Link>
                      </TableCell>
                      <TableCell className="text-[13px] text-muted-foreground py-3.5">
                        {p.region}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-sm py-3.5">
                        {p._count.csrObjects}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-primary text-sm py-3.5">
                        {latest
                          ? formatSroiRatio(
                              latest.sroiRatio,
                              latest.totalInvestment
                            )
                          : "Belum dihitung"}
                      </TableCell>
                      <TableCell className="py-3.5">
                        {latest ? (
                          <Badge
                            variant={
                              latest.credibilityLevel === "TINGGI"
                                ? "default"
                                : "secondary"
                            }
                          >
                            {latest.credibilityLevel} ({latest.credibilityScore})
                          </Badge>
                        ) : (
                          <Badge variant="outline">—</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link href={`/programs/${p.id}?tab=monitoring`}>
                            <Button variant="ghost" size="xs">
                              Monitoring
                            </Button>
                          </Link>
                          <Link href={`/programs/${p.id}`}>
                            <Button variant="outline" size="xs">
                              Detail
                            </Button>
                          </Link>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
