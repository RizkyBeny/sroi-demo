import { requireSession } from "@/app/lib/auth";
import { AppShell } from "@/app/components/AppShell";
import { AiReportDocument } from "@/app/ai-analyzer/components/AiReportDocument";

export default async function AiAnalyzerReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;

  return (
    <AppShell user={session}>
      <AiReportDocument reportId={id} />
    </AppShell>
  );
}
