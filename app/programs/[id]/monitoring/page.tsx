import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { hasPermission } from "@/app/lib/acl";
import { AppShell } from "@/app/components/AppShell";
import { Button } from "@/components/ui/button";
import { MonitoringClient } from "./MonitoringClient";

export default async function ProgramMonitoringPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;

  const program = await prisma.program.findFirst({
    where: { id, orgId: session.orgId },
    include: {
      csrObjects: { include: { csrObject: true } },
      milestones: { orderBy: { targetDate: "asc" } },
      alerts: { orderBy: { createdAt: "desc" } },
      monitoringLogs: {
        include: { csrObject: true },
        orderBy: { recordedAt: "desc" },
        take: 10,
      },
    },
  });

  if (!program) notFound();

  return (
    <AppShell user={session}>
      <div className="space-y-6">
        <div>
          <Link href={`/programs/${program.id}`}>
            <Button variant="ghost" size="sm">
              <ArrowLeft className="size-4 mr-1" />
              Kembali ke Program
            </Button>
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight mt-2">
            Monitoring Progres — {program.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            Check-in berkala, pelacakan milestone, dan peringatan berbasis
            aturan.
          </p>
        </div>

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
      </div>
    </AppShell>
  );
}
