import { notFound } from "next/navigation";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import {
  ReportPaperView,
  type ReportSnapshotData,
} from "../ReportPaperView";

export default async function ReportPrintPage({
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
    <div className="min-h-screen bg-background p-4 sm:p-8 print:p-0 print:bg-white">
      <ReportPaperView
        reportId={report.id}
        title={report.title}
        versionLabel={report.versionLabel}
        authorName={report.author.name}
        publishedAt={report.publishedAt}
        snap={snap}
        isPrintMode
      />
    </div>
  );
}
