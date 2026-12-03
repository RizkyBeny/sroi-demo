import { requireSession } from "@/app/lib/auth";
import { AppShell } from "@/app/components/AppShell";
import { Badge } from "@/components/ui/badge";
import { AiAnalyzerClient } from "./AiAnalyzerClient";

export default async function AiAnalyzerPage() {
  const session = await requireSession();

  return (
    <AppShell user={session}>
      <div className="space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">
                AI SROI Document Analyzer
              </h1>
              <Badge variant="secondary">MVP • Terisolasi</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Unggah dokumen survei (.xlsx, .csv, .docx, .pdf) untuk dianalisis
              menjadi laporan SROI standar oleh DeepSeek AI tanpa mengubah data
              utama.
            </p>
          </div>
        </div>

        <AiAnalyzerClient />
      </div>
    </AppShell>
  );
}
