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
    include: { author: { select: { name: true } } },
  });

  if (!report) notFound();

  const snap = JSON.parse(report.snapshotJson) as ReportSnapshotData;

  return (
    <AppShell user={session}>
      <ReportPaperView
        reportId={report.id}
        title={report.title}
        versionLabel={report.versionLabel}
        authorName={report.author.name}
        publishedAt={report.publishedAt}
        snap={snap}
      />
    </AppShell>
  );
}
