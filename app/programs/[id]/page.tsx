import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Activity,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
} from "lucide-react";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { hasPermission } from "@/app/lib/acl";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatDateTimeID,
  formatIDR,
  formatIDRCompact,
  formatSroiRatio,
} from "@/lib/formatters";
import { ProgramSroiClient } from "./ProgramSroiClient";

export default async function ProgramDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;

  const program = await prisma.program.findFirst({
    where: { id, orgId: session.orgId },
    include: {
      sroiModels: { orderBy: { version: "desc" }, take: 1 },
      sroiResults: {
        orderBy: { calculatedAt: "desc" },
        take: 1,
        include: { lines: true },
      },
      _count: { select: { csrObjects: true } },
    },
  });

  if (!program) notFound();

  const model = program.sroiModels[0];
  const latest = program.sroiResults[0];
  const sensitivity = latest
    ? (JSON.parse(latest.sensitivityJson || "[]") as Array<{
        parameter: string;
        variation: string;
        sroiRatio: number;
        socialValuePv: number;
        deltaPct: number;
      }>)
    : [];
  const recommendations = latest
    ? (JSON.parse(latest.recommendationsJson || "[]") as string[])
    : [];
  const sdgSummary = latest
    ? (JSON.parse(latest.sdgSummaryJson || "[]") as Array<{
        sdg: string;
        valuePv: number;
        count: number;
      }>)
    : [];

  return (
    <AppShell user={session}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/programs">
              <Button variant="ghost" size="sm">
                <ArrowLeft className="size-4 mr-1" />
                Semua Program
              </Button>
            </Link>
            <h1 className="text-2xl font-semibold tracking-tight mt-2">
              {program.name}
            </h1>
            <p className="text-sm text-muted-foreground">
              {program.region} • {program._count.csrObjects} objek CSR terdaftar
            </p>
          </div>
          <Link href={`/programs/${program.id}/monitoring`}>
            <Button variant="outline" size="sm">
              <Activity className="size-4 mr-1.5" />
              Monitoring Progres &amp; Alert
            </Button>
          </Link>
        </div>

        {/* Summary KPIs */}
        {latest && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="surface-card rounded-2xl">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">
                  Rasio SROI
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums text-primary">
                  {formatSroiRatio(latest.sroiRatio, latest.totalInvestment)}
                </div>
                <Badge
                  variant={
                    latest.eligibilityStatus === "WORTH_IT"
                      ? "default"
                      : "destructive"
                  }
                  className="mt-2"
                >
                  {latest.eligibilityStatus === "WORTH_IT"
                    ? "LAYAK (Worth It)"
                    : "Di Bawah Ambang"}
                </Badge>
              </CardContent>
            </Card>

            <Card className="surface-card rounded-2xl">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">
                  Nilai Sosial Diciptakan (PV)
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">
                  {formatIDRCompact(latest.totalSocialValuePv)}
                </div>
                <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                  Net: {formatIDRCompact(latest.netSocialValue)}
                </p>
              </CardContent>
            </Card>

            <Card className="surface-card rounded-2xl">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">
                  Total Investasi Terhitung
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">
                  {formatIDRCompact(latest.totalInvestment)}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Dihitung {formatDateTimeID(latest.calculatedAt)}
                </p>
              </CardContent>
            </Card>

            <Card className="surface-card rounded-2xl">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">
                  Skor Kredibilitas
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums flex items-center gap-2">
                  {latest.credibilityScore}/100
                  <Badge variant="secondary">{latest.credibilityLevel}</Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Kelengkapan, verifikasi &amp; kualitas proxy
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Model Editor & Recalculate */}
        {model && (
          <ProgramSroiClient
            programId={program.id}
            programName={program.name}
            latestResultId={latest?.id}
            horizonYears={model.horizonYears}
            discountRate={model.discountRate}
            benefitStartYear={model.benefitStartYear}
            dropOffPolicy={model.dropOffPolicy}
            eligibilityThreshold={model.eligibilityThreshold}
            includeSubmitted={model.includeSubmitted}
            includeSupporting={model.includeSupporting}
            extrapolateToActive={model.extrapolateToActive}
            canCalculate={hasPermission(session.role, "sroi:calculate")}
            canPublish={hasPermission(session.role, "report:publish")}
          />
        )}

        {/* Stakeholder Breakdown Table (Lampiran B #4) */}
        {latest && (
          <Card className="surface-card rounded-2xl overflow-hidden">
            <CardHeader>
              <CardTitle className="text-base">
                Indeks Skor SROI per Kelompok Pemangku Kepentingan
              </CardTitle>
              <CardDescription>
                Distribusi investasi, nilai sosial PV, rasio SROI, dan nilai per
                IDR 1 investasi.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pemangku Kepentingan</TableHead>
                    <TableHead className="text-right">Investasi (IDR)</TableHead>
                    <TableHead className="text-right">
                      Nilai Sosial PV (IDR)
                    </TableHead>
                    <TableHead className="text-right">Rasio SROI</TableHead>
                    <TableHead className="text-right">
                      Nilai / IDR 1
                    </TableHead>
                    <TableHead>Dampak Utama</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {latest.lines.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="font-medium">
                        {l.stakeholderName}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatIDR(l.investment)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-medium">
                        {formatIDR(l.socialValuePv)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-semibold text-primary">
                        {formatSroiRatio(l.sroiRatio, l.investment)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatIDR(l.valuePerIdr1)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-xs">
                        {l.impactSummary}
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-muted/50 font-semibold">
                    <TableCell>TOTAL PROGRAM</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatIDR(latest.totalInvestment)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatIDR(latest.totalSocialValuePv)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-primary">
                      {formatSroiRatio(
                        latest.sroiRatio,
                        latest.totalInvestment
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatIDR(latest.sroiRatio)}
                    </TableCell>
                    <TableCell />
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        {/* Sensitivity + Recommendations & SDG */}
        {latest && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="surface-card rounded-2xl overflow-hidden">
              <CardHeader>
                <CardTitle className="text-base">
                  Analisis Sensitivitas Otomatis
                </CardTitle>
                <CardDescription>
                  Dampak variasi asumsi kunci terhadap rasio SROI (R-SROI-8).
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Parameter</TableHead>
                      <TableHead>Skenario</TableHead>
                      <TableHead className="text-right">Rasio SROI</TableHead>
                      <TableHead className="text-right">Perubahan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sensitivity.map((s, idx) => (
                      <TableRow key={idx}>
                        <TableCell className="font-medium text-sm">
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
              </CardContent>
            </Card>

            <Card className="surface-card rounded-2xl">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <ShieldCheck className="size-4 text-primary" />
                  Rekomendasi Strategis &amp; Kontribusi SDG
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2 text-sm">
                  {recommendations.map((rec, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="size-4 text-primary mt-0.5 shrink-0" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>

                {sdgSummary.length > 0 && (
                  <div className="pt-3 border-t border-border">
                    <p className="text-xs font-medium text-muted-foreground mb-2">
                      Kontribusi Sustainable Development Goals (SDG)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {sdgSummary.map((sdg) => (
                        <Badge key={sdg.sdg} variant="secondary">
                          {sdg.sdg}: {formatIDRCompact(sdg.valuePv)}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {latest.eligibilityStatus !== "WORTH_IT" && (
                  <div className="flex items-center gap-2 rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
                    <AlertTriangle className="size-4 shrink-0" />
                    Rasio SROI saat ini berada di bawah ambang kelayakan.
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}
