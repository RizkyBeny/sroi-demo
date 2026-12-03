import { notFound } from "next/navigation";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { AppShell } from "@/app/components/AppShell";
import { ReportPaperView, type ReportSnapshotData } from "./ReportPaperView";

export default async function ReportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;

  const report = await prisma.report.findFirst({
    where: { id, program: { orgId: session.orgId } },
    include: {
      author: { select: { name: true } },
      sroiResult: {
        select: {
          waveId: true,
          wave: { select: { name: true } },
          snapshotJson: true,
        },
      },
    },
  });

  if (!report) notFound();

  const snap = JSON.parse(report.snapshotJson) as ReportSnapshotData;
  const resultSnap = JSON.parse(report.sroiResult.snapshotJson || "{}") as {
    responseIds?: string[];
  };
  const responseIds = Array.isArray(resultSnap.responseIds)
    ? resultSnap.responseIds
    : [];

  const surveyInputs =
    responseIds.length > 0
      ? await prisma.surveyResponse.findMany({
          where: { id: { in: responseIds } },
          select: {
            id: true,
            status: true,
            verifiedAt: true,
            csrObject: {
              select: { id: true, respondentCode: true, name: true },
            },
            enumerator: { select: { name: true } },
            wave: { select: { name: true } },
          },
          orderBy: { updatedAt: "desc" },
        })
      : [];

  return (
    <AppShell user={session}>
      <ReportPaperView
        reportId={report.id}
        title={report.title}
        versionLabel={report.versionLabel}
        authorName={report.author.name}
        publishedAt={report.publishedAt}
        snap={snap}
        auditContext={{
          programId: report.programId,
          waveId: report.sroiResult.waveId,
          waveName: report.sroiResult.wave?.name ?? null,
          surveyInputs: surveyInputs.map((s) => ({
            id: s.id,
            objectId: s.csrObject.id,
            respondentCode: s.csrObject.respondentCode,
            objectName: s.csrObject.name,
            enumeratorName: s.enumerator?.name ?? "Import Massal",
            waveName: s.wave.name,
            status: s.status,
            verifiedAt: s.verifiedAt ? s.verifiedAt.toISOString() : null,
          })),
        }}
      />
    </AppShell>
  );
}
