import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  MapPin,
  CheckCircle2,
  Clock,
  ShieldCheck,
  AlertTriangle,
  Activity,
} from "lucide-react";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { hasPermission } from "@/app/lib/acl";
import {
  calculateResponseSroi,
  type ProxyLookup,
  type QuestionAnalyticMeta,
  type SroiModelConfig,
} from "@/app/lib/sroiEngine";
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
import { formatDateTimeID, formatIDR } from "@/lib/formatters";
import { ObjectDetailClient } from "./ObjectDetailClient";
import { ObjectPerformanceCard } from "./ObjectPerformanceCard";
import {
  ObjectSurveyTracker,
  type TrackerFormVersion,
  type TrackerWaveItem,
} from "./ObjectSurveyTracker";
import {
  EditObjectDialog,
  AssignProgramDialog,
} from "./ObjectActionsDialogs";

const STATUS_DISPLAY: Record<string, string> = {
  TERDAFTAR: "Terdaftar",
  TERVERIFIKASI: "Terverifikasi",
  INTERVENSI_BERJALAN: "Intervensi Berjalan",
  DALAM_PEMANTAUAN: "Dalam Pemantauan",
  DIEVALUASI: "Dievaluasi (SROI)",
  SELESAI: "Selesai",
};

export default async function ObjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;

  const canWriteObject = hasPermission(session.role, "object:write");
  const canWriteProgram = hasPermission(session.role, "program:write");

  const [obj, formVersions, proxies, allPrograms] = await Promise.all([
    prisma.csrObject.findFirst({
      where: { id, orgId: session.orgId },
      include: {
        objectType: true,
        programs: {
          include: {
            program: {
              include: {
                waves: { orderBy: { startDate: "desc" } },
                sroiModels: { orderBy: { version: "desc" }, take: 1 },
              },
            },
          },
        },
        statusHistory: { orderBy: { changedAt: "desc" } },
        monitoringLogs: { orderBy: { recordedAt: "desc" } },
        surveyResponses: {
          include: {
            wave: true,
            formVersion: {
              include: {
                formTemplate: true,
                questions: { orderBy: { order: "asc" } },
              },
            },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    }),
    prisma.formVersion.findMany({
      where: {
        status: "PUBLISHED",
        formTemplate: { orgId: session.orgId, targetRole: "SURVEY" },
      },
      include: {
        formTemplate: true,
        questions: { orderBy: { order: "asc" } },
      },
      orderBy: { publishedAt: "desc" },
    }),
    prisma.proxy.findMany({
      where: { orgId: session.orgId },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
    }),
    prisma.program.findMany({
      where: { orgId: session.orgId },
      select: { id: true, name: true, code: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  if (!obj) notFound();

  const proxyLookup: ProxyLookup = {};
  for (const p of proxies) {
    const v = p.versions[0];
    if (v) {
      proxyLookup[p.code] = {
        valueIdr: v.valueIdr,
        unit: v.unit,
        name: p.name,
        source: v.source,
        version: v.version,
      };
    }
  }

  const trackerWaves: TrackerWaveItem[] = [];
  for (const progLink of obj.programs) {
    const prog = progLink.program;
    const model = prog.sroiModels[0];

    for (const w of prog.waves) {
      const resp = obj.surveyResponses.find((r) => r.waveId === w.id);
      let sroiBreakdown:
        | NonNullable<TrackerWaveItem["response"]>["sroiBreakdown"]
        | undefined;

      if (
        resp &&
        model &&
        (resp.status === "VERIFIED" || resp.status === "SUBMITTED")
      ) {
        const answers = JSON.parse(resp.answersJson || "{}") as Record<
          string,
          unknown
        >;
        const qsMeta: QuestionAnalyticMeta[] = resp.formVersion.questions.map(
          (q) => ({
            code: q.code,
            label: q.label,
            type: q.type,
            pillar: q.pillar,
            sroiRole: q.sroiRole,
            correctionType: q.correctionType,
            stakeholderCode: q.stakeholderCode,
            valuationMethod: q.valuationMethod,
            proxyCode: q.proxyCode,
            sdgTags: q.sdgTagsJson ? JSON.parse(q.sdgTagsJson) : [],
            includeInSroi: q.includeInSroi,
          })
        );
        const modelConfig: SroiModelConfig = {
          horizonYears: model.horizonYears,
          discountRate: model.discountRate,
          benefitStartYear: model.benefitStartYear,
          workHoursPerDay: model.workHoursPerDay,
          workWeeksPerYear: model.workWeeksPerYear,
          dropOffPolicy:
            model.dropOffPolicy === "LINEAR" ? "LINEAR" : "CONSTANT",
          eligibilityThreshold: model.eligibilityThreshold,
          seasonsPerYear: prog.seasonsPerYear,
          includeSupporting: model.includeSupporting,
          extrapolateToActive: false,
        };
        const calc = calculateResponseSroi(
          {
            id: resp.id,
            csrObjectId: obj.id,
            stakeholderCode: obj.objectType.code,
            stakeholderName: obj.objectType.name,
            aidValue: obj.aidValue,
            status: resp.status,
            flagsCount: JSON.parse(resp.flagsJson || "[]").length,
            answers,
          },
          qsMeta,
          proxyLookup,
          modelConfig
        );
        sroiBreakdown = {
          grossBenefitAnnual: calc.breakdown.grossBenefitAnnual,
          netBenefitAnnual: calc.breakdown.netBenefitAnnual,
          pvBenefit: calc.breakdown.pvBenefit,
          investment: calc.breakdown.investment,
          sroiRatio: calc.breakdown.sroiRatio,
        };
      }

      trackerWaves.push({
        waveId: w.id,
        waveName: w.name,
        programId: prog.id,
        programName: prog.name,
        response: resp
          ? {
              id: resp.id,
              status: resp.status,
              formVersionId: resp.formVersionId,
              formName: `${resp.formVersion.formTemplate.name} (v${resp.formVersion.version})`,
              answers: JSON.parse(resp.answersJson || "{}"),
              flags: JSON.parse(resp.flagsJson || "[]"),
              consentAccepted: resp.consentAccepted,
              updatedAt: resp.updatedAt.toISOString(),
              sroiBreakdown,
            }
          : null,
      });
    }
  }

  const trackerForms: TrackerFormVersion[] = formVersions
    .map((fv) => ({
      versionId: fv.id,
      name: fv.formTemplate.name,
      version: fv.version,
      sections: JSON.parse(fv.sectionsJson || "[]"),
      questions: fv.questions,
    }))
    .sort((a, b) => {
      const typeLower = obj.objectType.name.toLowerCase();
      const aMatch = a.name.toLowerCase().includes(typeLower) ? -1 : 0;
      const bMatch = b.name.toLowerCase().includes(typeLower) ? -1 : 0;
      return aMatch - bMatch;
    });

  const customData = JSON.parse(obj.customDataJson || "{}") as Record<
    string,
    unknown
  >;

  const locationText =
    [obj.village, obj.district, obj.regency, obj.province]
      .filter(Boolean)
      .join(", ") || "Lokasi belum dilengkapi";

  const dataSignature = [
    obj.updatedAt.toISOString(),
    obj.status,
    obj.healthStatus,
    obj.monitoringLogs[0]?.id ?? "none",
    obj.statusHistory[0]?.id ?? "none",
    obj.surveyResponses
      .map((r) => `${r.id}:${r.status}:${r.updatedAt.toISOString()}`)
      .join(","),
  ].join("|");

  return (
    <AppShell user={session}>
      <div className="space-y-6">
        {/* Breadcrumb Navigation */}
        <nav aria-label="Navigasi kembali">
          <Link href="/objects">
            <Button variant="ghost" size="sm" className="-ml-2">
              <ArrowLeft className="size-4 mr-1.5" aria-hidden="true" />
              Kembali ke Daftar Objek CSR
            </Button>
          </Link>
        </nav>

        {/* Hero Identity & 4-KPI Summary Strip */}
        <section
          aria-labelledby="obj-heading"
          className="surface-card rounded-2xl bg-card p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-medium text-muted-foreground">
                  {obj.respondentCode}
                </span>
                <Badge variant="outline">{obj.objectType.name}</Badge>
                {obj.isAnonymized && (
                  <Badge variant="secondary">
                    <ShieldCheck className="size-3 mr-1" aria-hidden="true" />
                    Dianonimkan (UU PDP)
                  </Badge>
                )}
              </div>
              <h1
                id="obj-heading"
                className="text-2xl font-semibold tracking-tight break-words"
              >
                {obj.name}
              </h1>
              <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{locationText}</span>
              </p>
            </div>

            {/* Redundant icon + text status cues (WCAG 1.4.1) */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {(canWriteObject || canWriteProgram) && (
                <>
                  {canWriteObject && (
                    <EditObjectDialog
                      obj={{
                        id: obj.id,
                        name: obj.name,
                        groupName: obj.groupName,
                        phone: obj.phone,
                        village: obj.village,
                        district: obj.district,
                        regency: obj.regency,
                        province: obj.province,
                        isAnonymized: obj.isAnonymized,
                      }}
                    />
                  )}
                  <AssignProgramDialog
                    objectId={obj.id}
                    objectName={obj.name}
                    programs={allPrograms}
                  />
                </>
              )}
              <Badge variant="secondary" className="gap-1.5 py-1 px-2.5">
                <Activity className="size-3.5 text-primary" aria-hidden="true" />
                {STATUS_DISPLAY[obj.status] ?? obj.status}
              </Badge>
              <Badge
                variant={
                  obj.healthStatus === "BERISIKO"
                    ? "destructive"
                    : obj.healthStatus === "ON_TRACK"
                    ? "default"
                    : "secondary"
                }
                className="gap-1.5 py-1 px-2.5"
              >
                {obj.healthStatus === "BERISIKO" ||
                obj.healthStatus === "PERLU_PERHATIAN" ? (
                  <AlertTriangle className="size-3.5" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                )}
                {obj.healthStatus.replace(/_/g, " ")}
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-border/60">
            <div className="rounded-xl bg-muted/40 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Nilai Bantuan
              </p>
              <p className="text-base sm:text-lg font-bold tabular-nums text-primary mt-0.5">
                {formatIDR(obj.aidValue)}
              </p>
            </div>
            <div className="rounded-xl bg-muted/40 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Kelompok / Mitra
              </p>
              <p className="text-sm font-semibold mt-1 truncate">
                {obj.groupName || "—"}
              </p>
            </div>
            <div className="rounded-xl bg-muted/40 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Program Terhubung
              </p>
              <p className="text-sm font-semibold mt-1 truncate">
                {obj.programs[0]?.program.name ?? "Belum terhubung"}
              </p>
            </div>
            <div className="rounded-xl bg-muted/40 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Persetujuan UU PDP
              </p>
              <p className="text-sm font-semibold mt-1 flex items-center gap-1.5">
                {obj.consentGiven ? (
                  <>
                    <CheckCircle2
                      className="size-3.5 text-primary"
                      aria-hidden="true"
                    />
                    Tercatat
                  </>
                ) : (
                  "Belum tercatat"
                )}
              </p>
            </div>
          </div>
        </section>

        {/* 2-Column Asymmetric Workspace (minmax(0, 1fr) via min-w-0) */}
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Primary Column (8/12): Survey Tracking -> AI Performance -> Profile & Custom Fields */}
          <div className="lg:col-span-8 min-w-0 space-y-6">
            <section aria-label="Tracking Progress Survei">
              <ObjectSurveyTracker
                csrObjectId={obj.id}
                respondentCode={obj.respondentCode}
                objectName={obj.name}
                waves={trackerWaves}
                forms={trackerForms}
                canFill={hasPermission(session.role, "survey:fill")}
                canReview={hasPermission(session.role, "survey:review")}
              />
            </section>

            <section aria-label="Analisis Performa AI">
              <ObjectPerformanceCard
                objectId={obj.id}
                objectName={obj.name}
                dataSignature={dataSignature}
              />
            </section>

            <section aria-labelledby="profil-atribut-heading">
              <Card className="surface-card rounded-2xl">
                <CardHeader>
                  <CardTitle id="profil-atribut-heading" className="text-base">
                    Profil Usaha / Lahan &amp; Indikator Progres
                  </CardTitle>
                  <CardDescription>
                    Data baseline dan catatan pengukuran berkala penerima
                    manfaat.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {Object.keys(customData).length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Belum ada atribut kustom yang dicatat.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {Object.entries(customData).map(([k, v]) => (
                        <div key={k} className="rounded-xl bg-muted/50 p-3">
                          <p className="text-[11px] text-muted-foreground capitalize">
                            {k.replace(/_/g, " ")}
                          </p>
                          <p className="text-sm font-semibold tabular-nums mt-0.5 break-words">
                            {String(v)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {obj.monitoringLogs.length > 0 && (
                    <div className="pt-2 space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Indikator Progres Terkini
                      </h3>
                      <div className="space-y-2">
                        {obj.monitoringLogs.map((log) => (
                          <div
                            key={log.id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5 text-sm"
                          >
                            <div className="min-w-0">
                              <span className="font-medium">
                                {log.metricLabel}
                              </span>
                              {log.note && (
                                <p className="text-xs text-muted-foreground">
                                  {log.note}
                                </p>
                              )}
                            </div>
                            <span className="font-semibold tabular-nums shrink-0">
                              {log.value} {log.unit}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </section>
          </div>

          {/* Secondary Sidebar Column (4/12): Status Management + Activity Timeline */}
          <aside
            aria-label="Kontrol Status dan Timeline"
            className="lg:col-span-4 min-w-0 space-y-6 lg:sticky lg:top-20"
          >
            <Card className="surface-card rounded-2xl">
              <CardHeader>
                <CardTitle className="text-base">
                  Kelola Status &amp; Privasi
                </CardTitle>
                <CardDescription>
                  Perbarui siklus progres atau kelola data pribadi.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ObjectDetailClient
                  objectId={obj.id}
                  objectName={obj.name}
                  currentStatus={obj.status}
                  currentHealth={obj.healthStatus}
                  canMonitor={hasPermission(session.role, "monitoring:write")}
                  canAdmin={hasPermission(session.role, "admin:manage")}
                  isAnonymized={obj.isAnonymized}
                />
              </CardContent>
            </Card>

            <Card className="surface-card rounded-2xl">
              <CardHeader>
                <CardTitle className="text-base">Timeline Aktivitas</CardTitle>
                <CardDescription>
                  Riwayat perubahan status dan pencatatan progres.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 max-h-80 overflow-y-auto overscroll-contain">
                {obj.statusHistory.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Belum ada riwayat aktivitas.
                  </p>
                ) : (
                  obj.statusHistory.map((h) => (
                    <div key={h.id} className="flex items-start gap-2.5 text-xs">
                      {h.toStatus === "DIEVALUASI" ||
                      h.toStatus === "SELESAI" ? (
                        <CheckCircle2
                          className="size-4 text-primary mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <Clock
                          className="size-4 text-muted-foreground mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="font-medium break-words">
                          {h.fromStatus ? `${h.fromStatus} -> ` : ""}
                          {h.toStatus}
                        </p>
                        {h.note && (
                          <p className="text-muted-foreground mt-0.5 break-words">
                            {h.note}
                          </p>
                        )}
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {formatDateTimeID(h.changedAt)}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
