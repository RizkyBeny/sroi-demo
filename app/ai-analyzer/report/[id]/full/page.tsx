import { requireSession } from "@/app/lib/auth";
import { FullReportClient } from "./FullReportClient";

export default async function AiAnalyzerFullReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireSession();
  const { id } = await params;

  return (
    <div className="min-h-screen bg-muted/40 p-4 sm:p-8 print:p-0 print:bg-white">
      <FullReportClient reportId={id} />
    </div>
  );
}
