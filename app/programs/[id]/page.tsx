import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Activity,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Users,
  Calendar,
  FileText,
  Calculator,
  ClipboardList,
  MapPin,
  ExternalLink,
  PenTool,
} from "lucide-react";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { hasPermission } from "@/app/lib/acl";
import { AppShell } from "@/app/components/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { ProgramSroiClient } from "./ProgramSroiClient";
import { MonitoringClient } from "./monitoring/MonitoringClient";
import { SroiRatioTooltip, SroiPvTooltip } from "@/app/components/SroiRatioTooltip";
import {
  EditProgramDialog,
  AddWaveDialog,
  AssignMemberDialog,
} from "./ProgramActionsDialogs";
import { LpTjslStagesPanel } from "./LpTjslStagesPanel";

type ProgramTab = "overview" | "monitoring" | "reports" | "sroi";

const TAB_ITEMS: Array<{
  key: ProgramTab;
  label: string;
  icon: typeof Users;
}> = [
  { key: "overview", label: "Ringkasan & Anggota", icon: Users },
  { key: "monitoring", label: "Performa & Catatan", icon: Activity },
  { key: "reports", label: "Dokumentasi & Laporan", icon: FileText },
  { key: "sroi", label: "Analisis & SROI", icon: Calculator },
];

export default async function ProgramDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; wave?: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const sp = await searchParams;

  const activeTab: ProgramTab =
    sp.tab === "monitoring" ||
    sp.tab === "reports" ||
    sp.tab === "sroi" ||
    sp.tab === "overview"
      ? sp.tab
      : "overview";

  const canWriteProgram = hasPermission(session.role, "program:write");
  const canWriteObject = hasPermission(session.role, "object:write");

  const [program, recentResponses, orgObjects] = await Promise.all([
    prisma.program.findFirst({
      where: { id, orgId: session.orgId },
      include: {
        csrObjects: {
          include: {
            csrObject: { include: { objectType: true } },
          },
        },
        waves: {
          orderBy: { startDate: "asc" },
          include: {
            surveyResponses: { select: { id: true, status: true } },
            sroiResults: {
              orderBy: { calculatedAt: "desc" },
              take: 1,
            },
          },
        },
        sroiModels: { orderBy: { version: "desc" }, take: 1 },
        stakeholderGroups: { orderBy: { name: "asc" } },
        impactItems: {
          include: { stakeholderGroup: { select: { name: true } } },
          orderBy: { createdAt: "asc" },
        },
        sroiResults: {
          orderBy: { calculatedAt: "desc" },
          include: {
            lines: true,
            wave: { select: { id: true, name: true } },
          },
        },
        milestones: { orderBy: { targetDate: "asc" } },
        alerts: {
          orderBy: { createdAt: "desc" },
          include: {
            csrObject: { select: { name: true, respondentCode: true } },
          },
        },
        monitoringLogs: {
          include: {
            csrObject: {
              select: { id: true, name: true, respondentCode: true },
            },
          },
          orderBy: { recordedAt: "desc" },
          take: 25,
        },
        reports: {
          orderBy: { publishedAt: "desc" },
          include: {
            author: { select: { name: true } },
            sroiResult: {
              select: {
                sroiRatio: true,
                totalInvestment: true,
                wave: { select: { name: true } },
              },
            },
          },
        },
      },
    }),
    prisma.surveyResponse.findMany({
      where: { programId: id },
      orderBy: { updatedAt: "desc" },
      take: 20,
      include: {
        csrObject: {
          select: { id: true, name: true, respondentCode: true },
        },
        wave: { select: { name: true } },
        enumerator: { select: { name: true } },
        reviews: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { action: true, reason: true },
        },
      },
    }),
    prisma.csrObject.findMany({
      where: { orgId: session.orgId, isArchived: false },
      select: {
        id: true,
        respondentCode: true,
        name: true,
        objectType: { select: { name: true } },
      },
      orderBy: { respondentCode: "asc" },
    }),
  ]);

  if (!program) notFound();

  const selectedWaveId =
    sp.wave && program.waves.some((w) => w.id === sp.wave) ? sp.wave : "";
  const selectedWave = program.waves.find((w) => w.id === selectedWaveId);

  const model = program.sroiModels[0];
  const latestOverall = program.sroiResults[0];
  const activeSroiResult = selectedWaveId
    ? program.sroiResults.find((r) => r.waveId === selectedWaveId)
    : program.sroiResults.find((r) => !r.waveId) ?? latestOverall;

  const totalAidDistributed = program.csrObjects.reduce(
    (sum, item) => sum + item.aidValue,
    0
  );
  const activeAlertsCount = program.alerts.filter((a) => !a.isResolved).length;
  const completedMilestonesCount = program.milestones.filter(
    (m) => m.status === "COMPLETED"
  ).length;

  const sensitivity = activeSroiResult
    ? (JSON.parse(activeSroiResult.sensitivityJson || "[]") as Array<{
        parameter: string;
        variation: string;
        sroiRatio: number;
        socialValuePv: number;
        deltaPct: number;
      }>)
    : [];
  const recommendations = activeSroiResult
    ? (JSON.parse(activeSroiResult.recommendationsJson || "[]") as string[])
    : [];
  const sdgSummary = activeSroiResult
    ? (JSON.parse(activeSroiResult.sdgSummaryJson || "[]") as Array<{
        sdg: string;
        valuePv: number;
        count: number;
      }>)
    : [];

  return (
    <AppShell user={session}>
      <div className="space-y-6">
        {/* Program Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <Link href="/programs">
              <Button variant="ghost" size="sm" className="-ml-2">
                <ArrowLeft className="size-4 mr-1" />
                Semua Program
              </Button>
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">
                {program.name}
              </h1>
              <Badge variant="outline" className="font-mono text-xs">
                {program.code}
              </Badge>
              <Badge
                variant={program.status === "ACTIVE" ? "default" : "secondary"}
              >
                {program.status}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5 text-primary" />
                {program.region}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="size-3.5 text-primary" />
                {formatDateID(program.startDate)}
                {program.endDate
                  ? ` – ${formatDateID(program.endDate)}`
                  : " – Berjalan"}
              </span>
            </p>
            {program.description && (
              <p className="text-sm text-muted-foreground max-w-3xl pt-1">
                {program.description}
              </p>
            )}
          </div>
          {canWriteProgram && (
            <div className="shrink-0">
              <EditProgramDialog
                program={{
                  id: program.id,
                  name: program.name,
                  code: program.code,
                  description: program.description,
                  region: program.region,
                  startDate: program.startDate.toISOString(),
                  endDate: program.endDate ? program.endDate.toISOString() : null,
                  totalInvestment: program.totalInvestment,
                  status: program.status,
                  seasonsPerYear: program.seasonsPerYear,
                }}
              />
            </div>
          )}
        </div>

        {/* 4 Summary Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="surface-card rounded-2xl">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs">
                Penerima Manfaat &amp; Bantuan
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tabular-nums">
                {program.csrObjects.length} anggota
              </div>
              <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                Bantuan tersalurkan:{" "}
                <span className="font-medium text-foreground">
                  {formatIDRCompact(totalAidDistributed)}
                </span>
              </p>
            </CardContent>
          </Card>

          <Card className="surface-card rounded-2xl">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs">
                Periode / Gelombang Survei
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tabular-nums">
                {program.waves.length} periode
              </div>
              <p className="text-xs text-muted-foreground mt-1 truncate">
                {program.waves.length > 0
                  ? `Terbaru: ${program.waves[program.waves.length - 1].name}`
                  : "Belum ada periode survei"}
              </p>
            </CardContent>
          </Card>

          <Card className="surface-card rounded-2xl">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs">
                Progres Milestone &amp; Alert
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tabular-nums flex items-center gap-2">
                {completedMilestonesCount}/{program.milestones.length}
                {activeAlertsCount > 0 ? (
                  <Badge variant="destructive" className="text-xs">
                    {activeAlertsCount} alert
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="text-xs">
                    Aman
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {program.monitoringLogs.length} catatan monitoring tercatat
              </p>
            </CardContent>
          </Card>

          <Card className="surface-card rounded-2xl">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs inline-flex items-center gap-1">
                Rasio SROI Terbaru
                {latestOverall && (
                  <SroiRatioTooltip
                    pvBenefit={latestOverall.totalSocialValuePv}
                    investment={latestOverall.totalInvestment}
                    ratio={latestOverall.sroiRatio}
                  />
                )}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {latestOverall ? (
                <>
                  <div className="text-2xl font-bold tabular-nums text-primary flex items-center gap-2">
                    {formatSroiRatio(
                      latestOverall.sroiRatio,
                      latestOverall.totalInvestment
                    )}
                    <Badge
                      variant={
                        latestOverall.eligibilityStatus === "WORTH_IT"
                          ? "default"
                          : "destructive"
                      }
                      className="text-xs"
                    >
                      {latestOverall.eligibilityStatus === "WORTH_IT"
                        ? "Layak"
                        : "Di Bawah Ambang"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 truncate">
                    {latestOverall.wave
                      ? `Periode: ${latestOverall.wave.name}`
                      : "Gabungan semua periode"}
                  </p>
                </>
              ) : (
                <>
                  <div className="text-lg font-semibold text-muted-foreground">
                    Belum dihitung
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Buka tab Analisis &amp; SROI untuk menghitung
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Navigation Tabs */}
        <nav
          role="tablist"
          aria-label="Bagian Detail Program"
          className="flex flex-wrap gap-1.5 border-b border-border pb-2"
        >
          {TAB_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            const href =
              item.key === "overview"
                ? `/programs/${program.id}`
                : `/programs/${program.id}?tab=${item.key}`;
            return (
              <Link
                key={item.key}
                href={href}
                role="tab"
                aria-selected={isActive}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium min-h-[44px] transition-colors ${
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Icon className="size-4 shrink-0" />
                {item.label}
                {item.key === "monitoring" && activeAlertsCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                      isActive
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-destructive/15 text-destructive"
                    }`}
                  >
                    {activeAlertsCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* TAB 1: RINGKASAN & ANGGOTA */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* Profil Program */}
            <Card className="surface-card rounded-2xl">
              <CardHeader>
                <CardTitle className="text-base">
                  Informasi &amp; Anggaran Program
                </CardTitle>
                <CardDescription>
                  Detail administratif dan alokasi investasi program CSR.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Total Anggaran / Investasi
                    </dt>
                    <dd className="font-semibold tabular-nums mt-0.5">
                      {formatIDR(program.totalInvestment)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Bantuan Tercatat ke Anggota
                    </dt>
                    <dd className="font-semibold tabular-nums mt-0.5">
                      {formatIDR(totalAidDistributed)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Siklus / Musim per Tahun
                    </dt>
                    <dd className="font-semibold mt-0.5">
                      {program.seasonsPerYear} musim/tahun
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Laporan Resmi Diterbitkan
                    </dt>
                    <dd className="font-semibold mt-0.5">
                      {program.reports.length} laporan
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>

            {/* Periode Bantuan & Riwayat SROI per Periode */}
            <Card className="surface-card rounded-2xl overflow-hidden">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Calendar className="size-4 text-primary" />
                    Periode Bantuan &amp; SROI per Periode
                  </CardTitle>
                  <CardDescription>
                    Pantau survei yang masuk dan hitung/terbitkan SROI untuk
                    masing-masing periode bantuan.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canWriteProgram && <AddWaveDialog programId={program.id} />}
                  <Link href={`/programs/${program.id}?tab=sroi`}>
                    <Button variant="outline" size="sm">
                      <Calculator className="size-4 mr-1.5" />
                      Hitung SROI Gabungan
                    </Button>
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Periode / Gelombang</TableHead>
                      <TableHead>Rentang Waktu</TableHead>
                      <TableHead className="text-right">
                        Survei Terverifikasi
                      </TableHead>
                      <TableHead className="text-right">
                        Rasio SROI Periode
                      </TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {program.waves.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="text-center text-sm text-muted-foreground py-8"
                        >
                          Belum ada periode survei untuk program ini.
                        </TableCell>
                      </TableRow>
                    ) : (
                      program.waves.map((w) => {
                        const verifiedCount = w.surveyResponses.filter(
                          (r) => r.status === "VERIFIED"
                        ).length;
                        const totalResp = w.surveyResponses.length;
                        const waveSroi = w.sroiResults[0];
                        return (
                          <TableRow key={w.id}>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-2">
                                {w.name}
                                <Badge
                                  variant="outline"
                                  className="font-mono text-[10px]"
                                >
                                  {w.code}
                                </Badge>
                              </div>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {formatDateID(w.startDate)}
                              {w.endDate
                                ? ` – ${formatDateID(w.endDate)}`
                                : " – Aktif"}
                            </TableCell>
                            <TableCell className="text-right tabular-nums text-sm">
                              {verifiedCount} / {totalResp} survei
                            </TableCell>
                            <TableCell className="text-right tabular-nums font-semibold text-primary">
                              {waveSroi
                                ? formatSroiRatio(
                                    waveSroi.sroiRatio,
                                    waveSroi.totalInvestment
                                  )
                                : "Belum dihitung"}
                            </TableCell>
                            <TableCell className="text-right">
                              <Link
                                href={`/programs/${program.id}?tab=sroi&wave=${w.id}`}
                              >
                                <Button variant="ghost" size="sm">
                                  {waveSroi ? "Lihat / Terbitkan" : "Hitung SROI"}
                                </Button>
                              </Link>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* Daftar Penerima Manfaat */}
            <Card className="surface-card rounded-2xl overflow-hidden">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Users className="size-4 text-primary" />
                    Daftar Penerima Manfaat ({program.csrObjects.length})
                  </CardTitle>
                  <CardDescription>
                    Anggota yang terdaftar dalam program ini beserta nilai
                    bantuan dan status terkini.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(canWriteProgram || canWriteObject) && (
                    <AssignMemberDialog
                      programId={program.id}
                      availableObjects={orgObjects.map((o) => ({
                        id: o.id,
                        respondentCode: o.respondentCode,
                        name: o.name,
                        typeName: o.objectType.name,
                      }))}
                    />
                  )}
                  <Link href="/objects/register">
                    <Button variant="outline" size="sm">
                      + Daftarkan Anggota Baru
                    </Button>
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kode</TableHead>
                      <TableHead>Nama &amp; Kelompok</TableHead>
                      <TableHead>Tipe</TableHead>
                      <TableHead>Wilayah</TableHead>
                      <TableHead className="text-right">Nilai Bantuan</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Kesehatan</TableHead>
                      <TableHead className="text-right">Detail</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {program.csrObjects.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={8}
                          className="text-center text-sm text-muted-foreground py-8"
                        >
                          Belum ada penerima manfaat yang ditautkan ke program
                          ini.
                        </TableCell>
                      </TableRow>
                    ) : (
                      program.csrObjects.map((link) => {
                        const obj = link.csrObject;
                        return (
                          <TableRow key={link.id}>
                            <TableCell className="font-mono text-xs">
                              {obj.respondentCode}
                            </TableCell>
                            <TableCell>
                              <div className="font-medium">{obj.name}</div>
                              {obj.groupName && (
                                <div className="text-xs text-muted-foreground">
                                  {obj.groupName}
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="text-xs">
                              {obj.objectType.name}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {[obj.village, obj.regency]
                                .filter(Boolean)
                                .join(", ") || "—"}
                            </TableCell>
                            <TableCell className="text-right tabular-nums font-medium">
                              {formatIDR(link.aidValue)}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className="text-xs">
                                {obj.status}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  obj.healthStatus === "ON_TRACK"
                                    ? "default"
                                    : obj.healthStatus === "BERISIKO"
                                      ? "destructive"
                                      : "secondary"
                                }
                                className="text-xs"
                              >
                                {obj.healthStatus}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <Link href={`/objects/${obj.id}`}>
                                <Button variant="ghost" size="sm">
                                  Profil
                                  <ExternalLink className="size-3.5 ml-1" />
                                </Button>
                              </Link>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 2: PERFORMA, MONITORING & CATATAN */}
        {activeTab === "monitoring" && (
          <MonitoringClient
            programId={program.id}
            objects={program.csrObjects.map((o) => ({
              id: o.csrObject.id,
              name: o.csrObject.name,
              respondentCode: o.csrObject.respondentCode,
            }))}
            milestones={program.milestones.map((m) => ({
              id: m.id,
              title: m.title,
              targetDate: m.targetDate.toISOString(),
              criteria: m.criteria,
              status: m.status,
            }))}
            alerts={program.alerts.map((a) => ({
              id: a.id,
              severity: a.severity,
              title: a.title,
              message: a.message,
              isResolved: a.isResolved,
              createdAt: a.createdAt.toISOString(),
            }))}
            recentLogs={program.monitoringLogs.map((l) => ({
              id: l.id,
              objectName: l.csrObject.name,
              metricLabel: l.metricLabel,
              value: l.value,
              unit: l.unit,
              note: l.note,
              recordedAt: l.recordedAt.toISOString(),
            }))}
            canMonitor={hasPermission(session.role, "monitoring:write")}
          />
        )}

        {/* TAB 3: DOKUMENTASI & LAPORAN */}
        {activeTab === "reports" && (
          <div className="space-y-6">
            {/* Laporan SROI Resmi */}
            <Card className="surface-card rounded-2xl overflow-hidden">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <FileText className="size-4 text-primary" />
                    Laporan SROI Resmi yang Diterbitkan ({program.reports.length})
                  </CardTitle>
                  <CardDescription>
                    Arsip snapshot laporan resmi per periode yang siap dicetak
                    atau diunduh sebagai PDF.
                  </CardDescription>
                </div>
                <Link href={`/programs/${program.id}?tab=sroi`}>
                  <Button variant="outline" size="sm">
                    + Terbitkan Laporan Baru
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Judul Laporan</TableHead>
                      <TableHead>Periode</TableHead>
                      <TableHead>Versi</TableHead>
                      <TableHead className="text-right">Rasio SROI</TableHead>
                      <TableHead>Diterbitkan</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {program.reports.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="text-center text-sm text-muted-foreground py-8"
                        >
                          Belum ada laporan resmi yang diterbitkan untuk program
                          ini.
                        </TableCell>
                      </TableRow>
                    ) : (
                      program.reports.map((rep) => (
                        <TableRow key={rep.id}>
                          <TableCell className="font-medium">
                            {rep.title}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {rep.sroiResult.wave?.name ?? "Semua Periode"}
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary">{rep.versionLabel}</Badge>
                          </TableCell>
                          <TableCell className="text-right tabular-nums font-semibold text-primary">
                            {formatSroiRatio(
                              rep.sroiResult.sroiRatio,
                              rep.sroiResult.totalInvestment
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            <div>{formatDateTimeID(rep.publishedAt)}</div>
                            <div>oleh {rep.author.name}</div>
                          </TableCell>
                          <TableCell className="text-right">
                            <Link href={`/reports/${rep.id}`}>
                              <Button variant="outline" size="sm">
                                Buka / PDF
                              </Button>
                            </Link>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* Dokumentasi Survei & Verifikasi Lapangan */}
            <Card className="surface-card rounded-2xl overflow-hidden">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <ClipboardList className="size-4 text-primary" />
                  Dokumentasi Survei &amp; Verifikasi Lapangan (
                  {recentResponses.length})
                </CardTitle>
                <CardDescription>
                  Rekam jejak survei yang masuk, tanda tangan digital responden
                  &amp; enumerator, serta catatan verifikasi reviewer.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Responden</TableHead>
                      <TableHead>Periode</TableHead>
                      <TableHead>Enumerator</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Tanda Tangan</TableHead>
                      <TableHead>Catatan Verifikasi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentResponses.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="text-center text-sm text-muted-foreground py-8"
                        >
                          Belum ada dokumentasi survei pada program ini.
                        </TableCell>
                      </TableRow>
                    ) : (
                      recentResponses.map((resp) => {
                        const latestReview = resp.reviews[0];
                        const hasSignatures = Boolean(
                          resp.respondentSignature || resp.enumeratorSignature
                        );
                        return (
                          <TableRow key={resp.id}>
                            <TableCell>
                              <Link
                                href={`/objects/${resp.csrObject.id}`}
                                className="font-medium hover:underline"
                              >
                                {resp.csrObject.name}
                              </Link>
                              <div className="text-xs font-mono text-muted-foreground">
                                {resp.csrObject.respondentCode}
                              </div>
                            </TableCell>
                            <TableCell className="text-xs">
                              {resp.wave.name}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {resp.enumerator?.name ?? "Import Massal"}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  resp.status === "VERIFIED"
                                    ? "default"
                                    : resp.status === "REJECTED"
                                      ? "destructive"
                                      : "secondary"
                                }
                                className="text-xs"
                              >
                                {resp.status}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs">
                              {hasSignatures ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700">
                                  <PenTool className="size-3" />
                                  Tersimpan
                                </span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground max-w-xs">
                              {latestReview?.reason ?? "—"}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        )}

        {/* TAB 4: ANALISIS & PENERBITAN SROI */}
        {activeTab === "sroi" && (
          <div className="space-y-6">
            <LpTjslStagesPanel
              programId={program.id}
              programInvestment={program.totalInvestment}
              discountRate={model?.discountRate ?? 0.055}
              stakeholders={program.stakeholderGroups.map((sg) => ({
                id: sg.id,
                name: sg.name,
                code: sg.code,
                category: sg.category,
                pic: sg.pic,
                investmentAllocation: sg.investmentAllocation,
              }))}
              impactItems={program.impactItems.map((it) => ({
                id: it.id,
                stakeholderGroupId: it.stakeholderGroupId,
                stakeholderName: it.stakeholderGroup.name,
                roleInProgram: it.roleInProgram,
                impactDescription: it.impactDescription,
                approach: it.approach,
                monetizationType: it.monetizationType,
                monetizationFormula: it.monetizationFormula,
                informationSource: it.informationSource,
                beforeValue: it.beforeValue,
                afterValue: it.afterValue,
                grossOutcome: it.grossOutcome,
                deadweightPct: it.deadweightPct,
                attributionPct: it.attributionPct,
                displacementIdr: it.displacementIdr,
              }))}
              canWrite={canWriteProgram}
            />

            {model && (
              <ProgramSroiClient
                programId={program.id}
                programName={program.name}
                waves={program.waves.map((w) => ({
                  id: w.id,
                  name: w.name,
                  code: w.code,
                }))}
                selectedWaveId={selectedWaveId}
                latestResultId={activeSroiResult?.id}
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

            {!activeSroiResult ? (
              <Card className="surface-card rounded-2xl">
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  {selectedWave
                    ? `Belum ada hasil SROI untuk periode "${selectedWave.name}". Klik "Simpan & Hitung Ulang SROI" di atas untuk menghitung SROI khusus periode ini.`
                    : 'Belum ada hasil SROI untuk program ini. Klik "Simpan & Hitung Ulang SROI" di atas untuk memulai kalkulasi.'}
                </CardContent>
              </Card>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Card className="surface-card rounded-2xl">
                    <CardHeader className="pb-2">
                      <CardDescription className="text-xs inline-flex items-center gap-1">
                        Rasio SROI{" "}
                        {selectedWave ? `(${selectedWave.name})` : "(Gabungan)"}
                        <SroiRatioTooltip
                          pvBenefit={activeSroiResult.totalSocialValuePv}
                          investment={activeSroiResult.totalInvestment}
                          ratio={activeSroiResult.sroiRatio}
                        />
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold tabular-nums text-primary">
                        {formatSroiRatio(
                          activeSroiResult.sroiRatio,
                          activeSroiResult.totalInvestment
                        )}
                      </div>
                      <Badge
                        variant={
                          activeSroiResult.eligibilityStatus === "WORTH_IT"
                            ? "default"
                            : "destructive"
                        }
                        className="mt-2"
                      >
                        {activeSroiResult.eligibilityStatus === "WORTH_IT"
                          ? "LAYAK (Worth It)"
                          : "Di Bawah Ambang"}
                      </Badge>
                    </CardContent>
                  </Card>

                  <Card className="surface-card rounded-2xl">
                    <CardHeader className="pb-2">
                      <CardDescription className="text-xs inline-flex items-center gap-1">
                        Nilai Sosial Diciptakan (PV)
                        <SroiPvTooltip
                          pvBenefit={activeSroiResult.totalSocialValuePv}
                          horizonYears={model?.horizonYears}
                          discountRatePct={
                            model
                              ? Number((model.discountRate * 100).toFixed(1))
                              : undefined
                          }
                        />
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold tabular-nums">
                        {formatIDRCompact(activeSroiResult.totalSocialValuePv)}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                        Net: {formatIDRCompact(activeSroiResult.netSocialValue)}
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
                        {formatIDRCompact(activeSroiResult.totalInvestment)}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Dihitung{" "}
                        {formatDateTimeID(activeSroiResult.calculatedAt)}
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
                        {activeSroiResult.credibilityScore}/100
                        <Badge variant="secondary">
                          {activeSroiResult.credibilityLevel}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        Kelengkapan, verifikasi &amp; kualitas proxy
                      </p>
                    </CardContent>
                  </Card>
                </div>

                {/* Stakeholder Breakdown Table */}
                <Card className="surface-card rounded-2xl overflow-hidden">
                  <CardHeader>
                    <CardTitle className="text-base">
                      Indeks Skor SROI per Kelompok Pemangku Kepentingan
                    </CardTitle>
                    <CardDescription>
                      Distribusi investasi, nilai sosial PV, rasio SROI, dan
                      nilai per IDR 1 investasi.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-0">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Pemangku Kepentingan</TableHead>
                          <TableHead className="text-right">
                            Investasi (IDR)
                          </TableHead>
                          <TableHead className="text-right">
                            Nilai Sosial PV (IDR)
                          </TableHead>
                          <TableHead className="text-right">
                            Rasio SROI
                          </TableHead>
                          <TableHead className="text-right">
                            Nilai / IDR 1
                          </TableHead>
                          <TableHead>Dampak Utama</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {activeSroiResult.lines.map((l) => (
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
                            {formatIDR(activeSroiResult.totalInvestment)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatIDR(activeSroiResult.totalSocialValuePv)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-primary">
                            {formatSroiRatio(
                              activeSroiResult.sroiRatio,
                              activeSroiResult.totalInvestment
                            )}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatIDR(activeSroiResult.sroiRatio)}
                          </TableCell>
                          <TableCell />
                        </TableRow>
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>

                {/* Sensitivity + Recommendations & SDG */}
                <div className="grid gap-4 lg:grid-cols-2">
                  <Card className="surface-card rounded-2xl overflow-hidden">
                    <CardHeader>
                      <CardTitle className="text-base">
                        Analisis Sensitivitas Otomatis
                      </CardTitle>
                      <CardDescription>
                        Dampak variasi asumsi kunci terhadap rasio SROI
                        (R-SROI-8).
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-0">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Parameter</TableHead>
                            <TableHead>Skenario</TableHead>
                            <TableHead className="text-right">
                              Rasio SROI
                            </TableHead>
                            <TableHead className="text-right">
                              Perubahan
                            </TableHead>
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

                      {activeSroiResult.eligibilityStatus !== "WORTH_IT" && (
                        <div className="flex items-center gap-2 rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
                          <AlertTriangle className="size-4 shrink-0" />
                          Rasio SROI saat ini berada di bawah ambang kelayakan.
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
