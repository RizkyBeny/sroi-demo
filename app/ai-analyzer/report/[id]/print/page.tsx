import { requireSession } from "@/app/lib/auth";
import { AiReportDocument } from "@/app/ai-analyzer/components/AiReportDocument";

export default async function AiAnalyzerPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireSession();
  const { id } = await params;

  return (
    <div className="min-h-screen bg-background p-4 sm:p-8 print:p-0 print:bg-white">
      <AiReportDocument reportId={id} isPrintMode />
    </div>
  );
}
