import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin, CheckCircle2, Clock } from "lucide-react";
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
import {
  ObjectSurveyTracker,
  type TrackerFormVersion,
  type TrackerWaveItem,
} from "./ObjectSurveyTracker";

export default async function ObjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;

  const [obj, formVersions, proxies] = await Promise.all([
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

  // Build wave tracking items across all programs this object belongs to
  const trackerWaves: TrackerWaveItem[] = [];
  for (const progLink of obj.programs) {
    const prog = progLink.program;
    const model = prog.sroiModels[0];

    for (const w of prog.waves) {
      const resp = obj.surveyResponses.find((r) => r.waveId === w.id);
      let sroiBreakdown:
        | NonNullable<TrackerWaveItem["response"]>["sroiBreakdown"]
        | undefined;

      if (resp && model && (resp.status === "VERIFIED" || resp.status === "SUBMITTED")) {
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

  // Sort forms so matching object type appears first (e.g., PETANI -> Bibit Kopi Petani)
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

  return (
    <AppShell user={session}>
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Link href="/objects">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="size-4 mr-1" />
              Kembali
            </Button>
          </Link>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">
                {obj.respondentCode}
              </span>
              <Badge variant="outline">{obj.objectType.name}</Badge>
              {obj.isAnonymized && (
                <Badge variant="secondary">Dianonimkan (UU PDP)</Badge>
              )}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight mt-1">
              {obj.name}
            </h1>
            <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-0.5">
              <MapPin className="size-3.5" />
              {[obj.village, obj.district, obj.regency, obj.province]
                .filter(Boolean)
                .join(", ") || "Lokasi belum dilengkapi"}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs text-muted-foreground">Nilai Bantuan</p>
            <p className="text-xl font-bold tabular-nums text-primary">
              {formatIDR(obj.aidValue)}
            </p>
          </div>
        </div>

        {/* Tracking Progress Survei, Isi Manual, Upload & Parsing, Verifikasi QA */}
        <ObjectSurveyTracker
          csrObjectId={obj.id}
          respondentCode={obj.respondentCode}
          objectName={obj.name}
          waves={trackerWaves}
          forms={trackerForms}
          canFill={hasPermission(session.role, "survey:fill")}
          canReview={hasPermission(session.role, "survey:review")}
        />

        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="surface-card rounded-2xl lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">
                Profil &amp; Atribut Kustom
              </CardTitle>
              <CardDescription>
                Kelompok: {obj.groupName || "—"} • Persetujuan Responden:{" "}
                {obj.consentGiven ? "Tercatat" : "Belum"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {Object.entries(customData).map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-muted/50 p-3">
                    <p className="text-[11px] text-muted-foreground capitalize">
                      {k.replace(/_/g, " ")}
                    </p>
                    <p className="text-sm font-semibold tabular-nums mt-0.5">
                      {String(v)}
                    </p>
                  </div>
                ))}
              </div>

              {obj.monitoringLogs.length > 0 && (
                <div className="pt-2">
                  <h3 className="text-sm font-medium mb-2">
                    Indikator Progres Terkini
                  </h3>
                  <div className="space-y-2">
                    {obj.monitoringLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex items-center justify-between rounded-xl border border-border px-3 py-2 text-sm"
                      >
                        <div>
                          <span className="font-medium">{log.metricLabel}</span>
                          {log.note && (
                            <p className="text-xs text-muted-foreground">
                              {log.note}
                            </p>
                          )}
                        </div>
                        <span className="font-semibold tabular-nums">
                          {log.value} {log.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="surface-card rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">
                Kelola Status &amp; Privasi
              </CardTitle>
              <CardDescription>
                Perbarui siklus progres atau kelola data pribadi
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ObjectDetailClient
                objectId={obj.id}
                currentStatus={obj.status}
                currentHealth={obj.healthStatus}
                canMonitor={hasPermission(session.role, "monitoring:write")}
                canAdmin={hasPermission(session.role, "admin:manage")}
                isAnonymized={obj.isAnonymized}
              />
            </CardContent>
          </Card>
        </div>

        <Card className="surface-card rounded-2xl">
          <CardHeader>
            <CardTitle className="text-base">Timeline Aktivitas</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {obj.statusHistory.map((h) => (
              <div key={h.id} className="flex items-start gap-2.5 text-sm">
                {h.toStatus === "DIEVALUASI" || h.toStatus === "SELESAI" ? (
                  <CheckCircle2 className="size-4 text-primary mt-0.5 shrink-0" />
                ) : (
                  <Clock className="size-4 text-muted-foreground mt-0.5 shrink-0" />
                )}
                <div>
                  <p className="font-medium">
                    {h.fromStatus ? `${h.fromStatus} → ` : ""}
                    {h.toStatus}
                  </p>
                  {h.note && (
                    <p className="text-xs text-muted-foreground">{h.note}</p>
                  )}
                  <p className="text-[11px] text-muted-foreground">
                    {formatDateTimeID(h.changedAt)}
                  </p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
