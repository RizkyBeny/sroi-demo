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
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Dashboard Portofolio SROI
            </h1>
            <p className="text-sm text-muted-foreground">
              Ringkasan eksekutif rasio SROI, distribusi nilai per IDR 1, dan
              status pemantauan objek CSR.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/surveys">
              <Button variant="outline" size="sm">
                <ClipboardCheck className="size-4 mr-1.5" />
                Isi / Upload Survei
              </Button>
            </Link>
            <Link href="/programs">
              <Button size="sm">
                Kelola Program
                <ArrowUpRight className="size-4 ml-1" />
              </Button>
            </Link>
          </div>
        </div>

        {/* 4 Concise KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="surface-card rounded-2xl">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription className="text-xs font-medium">
                Rasio SROI Agregat
              </CardDescription>
              <TrendingUp className="size-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-2xl font-bold tabular-nums tracking-tight text-primary">
                  {formatSroiRatio(aggregateRatio, aggregateInvestment)}
                </span>
                {aggregateInvestment > 0 && (
                  <Badge
                    variant={isWorthIt ? "default" : "destructive"}
                    className="text-[10px]"
                  >
                    {isWorthIt ? "Worth It" : "Evaluasi"}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Setiap Rp 1 menghasilkan{" "}
                <span className="font-medium text-foreground tabular-nums">
                  {formatIDR(aggregateRatio)}
                </span>
              </p>
            </CardContent>
          </Card>

          <Card className="surface-card rounded-2xl">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription className="text-xs font-medium">
                Total Nilai Sosial (PV)
              </CardDescription>
              <CheckCircle2 className="size-4 text-emerald-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tabular-nums tracking-tight">
                {formatIDRCompact(aggregateSocialPv)}
              </div>
              <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                Dari investasi {formatIDRCompact(aggregateInvestment)}
              </p>
            </CardContent>
          </Card>

          <Card className="surface-card rounded-2xl">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription className="text-xs font-medium">
                Kesehatan Objek CSR
              </CardDescription>
              <Users className="size-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tabular-nums tracking-tight">
                {formatInteger(totalObjects)}{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  objek
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {atRiskObjects > 0 || attentionObjects > 0
                  ? `${atRiskObjects} berisiko • ${attentionObjects} perlu perhatian`
                  : "Seluruh objek dalam kondisi baik"}
              </p>
            </CardContent>
          </Card>

          <Card className="surface-card rounded-2xl">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription className="text-xs font-medium">
                Cakupan Survei Terverifikasi
              </CardDescription>
              <Coins className="size-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-bold tabular-nums tracking-tight">
                  {coveragePct}%
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {verifiedSurveys}/{totalObjects} • {submittedSurveys} antre QA
                </span>
              </div>
              <Progress value={coveragePct} className="h-1.5" />
            </CardContent>
          </Card>
        </div>

        {/* Executive Takeaway + Per IDR 1 Breakdown (Compact PDF-inspired strip) */}
        <div className="grid gap-4 lg:grid-cols-7">
          <Card className="surface-card rounded-2xl lg:col-span-4">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Nilai Sosial per IDR 1 Investasi
              </CardTitle>
              <CardDescription>
                Kontribusi nilai sosial per Rupiah investasi berdasarkan
                kelompok pemangku kepentingan
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {stakeholderLines.length === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  Belum ada data terverifikasi.
                </p>
              ) : (
                stakeholderLines.map((l) => {
                  const pct = Math.max(
                    5,
                    Math.round((Math.abs(l.valuePerIdr1) / maxPerIdr1) * 100)
                  );
                  return (
                    <div key={l.name} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium">{l.name}</span>
                        <span className="tabular-nums text-muted-foreground">
                          <strong className="text-foreground">
                            IDR {l.valuePerIdr1.toFixed(2).replace(".", ",")}
                          </strong>{" "}
                          / IDR 1 • Rasio{" "}
                          <span className="text-primary font-semibold">
                            {formatSroiRatio(l.sroiRatio, l.investment)}
                          </span>
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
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

          <Card className="surface-card rounded-2xl lg:col-span-3">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Sparkles className="size-4 text-primary" />
                Ringkasan Eksekutif
              </CardTitle>
              <CardDescription>
                Intisari kelayakan &amp; pendorong nilai utama portofolio
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-muted-foreground leading-relaxed">
                Setiap <strong className="text-foreground">IDR 1</strong>{" "}
                investasi CSR menghasilkan{" "}
                <strong className="text-primary tabular-nums">
                  IDR {aggregateRatio.toFixed(2).replace(".", ",")}
                </strong>{" "}
                nilai sosial bersih.
                {stakeholderLines[0] && (
                  <>
                    {" "}
                    Pendorong nilai terbesar berasal dari{" "}
                    <strong className="text-foreground">
                      {stakeholderLines[0].name}
                    </strong>{" "}
                    ({formatIDRCompact(stakeholderLines[0].socialValuePv)}).
                  </>
                )}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Link href="/reports">
                  <Button variant="outline" size="xs">
                    Lihat Laporan PDF
                  </Button>
                </Link>
                {submittedSurveys > 0 && (
                  <Link href="/surveys/review">
                    <Button variant="secondary" size="xs">
                      Review {submittedSurveys} Survei QA
                    </Button>
                  </Link>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Charts */}
        <DashboardCharts
          stakeholderData={stakeholderLines}
          pillarData={Object.entries(pillarMap).map(([pillar, valuePv]) => ({
            pillar,
            valuePv,
          }))}
        />

        {/* Programs Table + Alerts */}
        <div className="grid gap-4 lg:grid-cols-7">
          <Card className="surface-card rounded-2xl lg:col-span-4">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Portofolio Program</CardTitle>
                <CardDescription>
                  Rasio SROI terkini &amp; tingkat kredibilitas per program
                </CardDescription>
              </div>
              <Link href="/programs">
                <Button variant="ghost" size="sm">
                  Lihat semua
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Program</TableHead>
                    <TableHead className="text-right">Objek</TableHead>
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
                        <TableCell>
                          <Link
                            href={`/programs/${p.id}`}
                            className="font-medium hover:text-primary hover:underline"
                          >
                            {p.name}
                          </Link>
                          <div className="text-xs text-muted-foreground">
                            {p.region}
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {p._count.csrObjects}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-primary">
                          {latest
                            ? formatSroiRatio(
                                latest.sroiRatio,
                                latest.totalInvestment
                              )
                            : "Belum dihitung"}
                        </TableCell>
                        <TableCell>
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
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Link href={`/programs/${p.id}/monitoring`}>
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

          <Card className="surface-card rounded-2xl lg:col-span-3">
            <CardHeader className="flex flex-row items-start justify-between gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <AlertTriangle className="size-4 text-amber-500" />
                  Peringatan &amp; Kualitas Data
                </CardTitle>
                <CardDescription>
                  Klik peringatan untuk langsung menindaklanjuti objek atau QA
                </CardDescription>
              </div>
              {submittedSurveys > 0 && (
                <Link href="/surveys/review">
                  <Button variant="ghost" size="xs">
                    Antrean QA
                    <ArrowUpRight className="size-3.5 ml-1" />
                  </Button>
                </Link>
              )}
            </CardHeader>
            <CardContent className="space-y-2.5">
              {alerts.length === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  Tidak ada peringatan aktif. Semua objek dalam kondisi baik.
                </p>
              ) : (
                alerts.map((al) => {
                  const targetHref =
                    al.code === "QA_FLAG_OPEN"
                      ? al.csrObjectId
                        ? `/objects/${al.csrObjectId}`
                        : "/surveys/review"
                      : al.csrObjectId
                      ? `/objects/${al.csrObjectId}`
                      : `/programs/${al.programId}/monitoring`;
                  const actionLabel =
                    al.code === "QA_FLAG_OPEN"
                      ? "Tinjau & Verifikasi QA"
                      : "Lihat & Tindak Lanjuti Objek";

                  return (
                    <Link
                      key={al.id}
                      href={targetHref}
                      className="block rounded-xl border border-border bg-muted/30 p-3 space-y-1.5 hover:border-primary/40 hover:bg-muted/60 transition-[border-color,background-color] duration-150 group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold group-hover:text-primary transition-colors">
                          {al.title}
                        </span>
                        <Badge
                          variant={
                            al.severity === "HIGH" ? "destructive" : "secondary"
                          }
                          className="text-[10px] shrink-0"
                        >
                          {al.severity}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {al.message}
                      </p>
                      <div className="flex items-center justify-between pt-0.5 text-[11px] font-medium text-primary">
                        <span>{actionLabel}</span>
                        <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </div>
                    </Link>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
