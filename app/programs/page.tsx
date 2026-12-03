import Link from "next/link";
import { Activity, ArrowRight, MapPin, AlertTriangle, CheckCircle2 } from "lucide-react";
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
  formatIDRCompact,
  formatSroiRatio,
} from "@/lib/formatters";
import { buildRegionClusters } from "@/lib/regionCoordinates";
import {
  ProgramCreateDialog,
  type SelectableMember,
} from "./ProgramCreateDialog";
import { PartnerMap } from "./PartnerMap";

export default async function ProgramsPage() {
  const session = await requireSession();
  const canWrite = hasPermission(session.role, "program:write");

  const [programs, allObjects] = await Promise.all([
    prisma.program.findMany({
      where: { orgId: session.orgId },
      include: {
        sroiResults: {
          orderBy: { calculatedAt: "desc" },
          take: 1,
        },
        alerts: {
          where: { isResolved: false },
          orderBy: { createdAt: "desc" },
        },
        csrObjects: {
          include: {
            csrObject: {
              include: { objectType: true },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.csrObject.findMany({
      where: { orgId: session.orgId, isArchived: false },
      include: {
        objectType: true,
        programs: { include: { program: { select: { name: true } } } },
        alerts: { where: { isResolved: false }, select: { id: true } },
      },
      orderBy: { respondentCode: "asc" },
    }),
  ]);

  const clusters = buildRegionClusters(allObjects);

  const selectableMembers: SelectableMember[] = allObjects.map((o) => ({
    id: o.id,
    respondentCode: o.respondentCode,
    name: o.name,
    typeCode: o.objectType.code,
    typeName: o.objectType.name,
    village: o.village,
    regency: o.regency,
    aidValue: o.aidValue,
  }));

  return (
    <AppShell user={session}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Program CSR &amp; Sebaran Mitra
            </h1>
            <p className="text-sm text-muted-foreground">
              Pantau portofolio program CSR, tautan penerima manfaat, serta peta
              sebaran lokasi mitra per daerah.
            </p>
          </div>
          {canWrite && <ProgramCreateDialog members={selectableMembers} />}
        </div>

        {/* Interactive Leaflet Map */}
        <PartnerMap clusters={clusters} />

        {/* Programs Table */}
        <Card className="surface-card rounded-2xl overflow-hidden">
          <CardHeader>
            <CardTitle className="text-base">Daftar Program CSR</CardTitle>
            <CardDescription>
              Total {programs.length} program terdaftar beserta rasio SROI dan
              kondisi pemantauan.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Program &amp; Wilayah</TableHead>
                  <TableHead className="text-right">Investasi</TableHead>
                  <TableHead className="text-right">Mitra</TableHead>
                  <TableHead className="text-right">Rasio SROI</TableHead>
                  <TableHead>Kondisi</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {programs.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="text-center py-8 text-muted-foreground"
                    >
                      Belum ada program CSR. Klik &quot;Buat Program Baru&quot;
                      untuk memulai.
                    </TableCell>
                  </TableRow>
                ) : (
                  programs.map((p) => {
                    const latest = p.sroiResults[0];
                    const farmerCount = p.csrObjects.filter(
                      (co) => co.csrObject.objectType.code === "PETANI"
                    ).length;
                    const merchantCount = p.csrObjects.filter(
                      (co) => co.csrObject.objectType.code === "PEDAGANG"
                    ).length;
                    const activeAlerts = p.alerts.length;
                    const atRiskCount = p.csrObjects.filter(
                      (co) => co.csrObject.healthStatus === "BERISIKO"
                    ).length;
                    const attentionCount = p.csrObjects.filter(
                      (co) => co.csrObject.healthStatus === "PERLU_PERHATIAN"
                    ).length;
                    const belowThreshold =
                      latest && latest.eligibilityStatus !== "WORTH_IT";

                    return (
                      <TableRow key={p.id}>
                        <TableCell className="py-3.5">
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/programs/${p.id}`}
                              className="font-medium text-sm hover:text-primary hover:underline"
                            >
                              {p.name}
                            </Link>
                            {p.status !== "ACTIVE" && (
                              <Badge
                                variant="secondary"
                                className="text-[10px]"
                              >
                                {p.status}
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground mt-0.5">
                            <span className="font-mono text-[11px]">
                              {p.code}
                            </span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-3 text-primary shrink-0" />
                              {p.region}
                            </span>
                            <span>•</span>
                            <span>Mulai {formatDateID(p.startDate)}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-medium py-3.5 whitespace-nowrap">
                          {formatIDRCompact(p.totalInvestment)}
                        </TableCell>
                        <TableCell className="text-right py-3.5 whitespace-nowrap">
                          <div className="font-semibold tabular-nums text-sm">
                            {p.csrObjects.length} mitra
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {farmerCount} Petani · {merchantCount} Pedagang
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-primary py-3.5 whitespace-nowrap">
                          {latest
                            ? formatSroiRatio(
                                latest.sroiRatio,
                                latest.totalInvestment
                              )
                            : "—"}
                        </TableCell>
                        <TableCell className="py-3.5">
                          {activeAlerts > 0 ||
                          atRiskCount > 0 ||
                          belowThreshold ? (
                            <Link
                              href={`/programs/${p.id}?tab=monitoring`}
                              className="inline-flex flex-col gap-0.5 group"
                            >
                              <Badge
                                variant="destructive"
                                className="gap-1 text-[11px] w-fit"
                              >
                                <AlertTriangle className="size-3" />
                                Butuh Tindakan
                              </Badge>
                              <span className="text-[11px] text-muted-foreground group-hover:underline">
                                {[
                                  activeAlerts > 0
                                    ? `${activeAlerts} alert`
                                    : null,
                                  atRiskCount > 0
                                    ? `${atRiskCount} berisiko`
                                    : null,
                                  belowThreshold ? "SROI rendah" : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            </Link>
                          ) : attentionCount > 0 ? (
                            <Link
                              href={`/programs/${p.id}?tab=monitoring`}
                              className="inline-flex flex-col gap-0.5 group"
                            >
                              <Badge
                                variant="secondary"
                                className="gap-1 text-[11px] w-fit text-amber-700 dark:text-amber-300"
                              >
                                <AlertTriangle className="size-3" />
                                Perlu Perhatian
                              </Badge>
                              <span className="text-[11px] text-muted-foreground">
                                {attentionCount} mitra
                              </span>
                            </Link>
                          ) : (
                            <Badge
                              variant="outline"
                              className="gap-1 text-[11px] text-emerald-700 border-emerald-500/30 bg-emerald-500/10"
                            >
                              <CheckCircle2 className="size-3" />
                              Aman
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right py-3.5 whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Link href={`/programs/${p.id}?tab=monitoring`}>
                              <Button variant="ghost" size="xs">
                                <Activity className="size-3.5 mr-1" />
                                Pantau
                              </Button>
                            </Link>
                            <Link href={`/programs/${p.id}`}>
                              <Button variant="outline" size="xs">
                                Detail
                                <ArrowRight className="size-3.5 ml-1" />
                              </Button>
                            </Link>
                          </div>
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
    </AppShell>
  );
}
