"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, X, AlertTriangle, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import {
  bulkVerifyCleanSurveysAction,
  reviewSurveyResponseAction,
} from "@/app/actions/survey";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatDateTimeID } from "@/lib/formatters";

interface ReviewItem {
  id: string;
  programId: string;
  objectName: string;
  respondentCode: string;
  formName: string;
  status: string;
  flags: Array<{ code: string; severity: string; field: string; message: string }>;
  answers: Record<string, unknown>;
  submittedAt: string | null;
}

export function ReviewQueueClient({
  items,
  programId,
  canReview,
}: {
  items: ReviewItem[];
  programId: string;
  canReview: boolean;
}) {
  const router = useRouter();
  const [reasons, setReasons] = React.useState<Record<string, string>>({});
  const [busyId, setBusyId] = React.useState<string | null>(null);

  async function handleAction(
    id: string,
    action: "VERIFY" | "REJECT"
  ) {
    setBusyId(id);
    try {
      const res = await reviewSurveyResponseAction({
        responseId: id,
        action,
        reason: reasons[id],
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        action === "VERIFY"
          ? "Respons diverifikasi & SROI dihitung ulang otomatis!"
          : "Respons ditolak"
      );
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkApprove() {
    const res = await bulkVerifyCleanSurveysAction(programId);
    toast.success(`${res.count} respons bersih disetujui & SROI diperbarui.`);
    router.refresh();
  }

  const cleanCount = items.filter(
    (i) => i.status === "SUBMITTED" && i.flags.length === 0
  ).length;

  return (
    <div className="space-y-4">
      {canReview && cleanCount > 0 && (
        <div className="flex items-center justify-between rounded-2xl border border-primary/20 bg-primary/5 p-4">
          <p className="text-sm">
            Terdapat <strong>{cleanCount}</strong> respons tanpa flag QA yang
            siap disetujui sekaligus.
          </p>
          <Button size="sm" onClick={handleBulkApprove}>
            <CheckCheck className="size-4 mr-1.5" />
            Bulk Approve ({cleanCount})
          </Button>
        </div>
      )}

      {items.length === 0 ? (
        <Card className="surface-card rounded-2xl">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Antrean verifikasi kosong. Semua respons sudah ditinjau.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <Card key={item.id} className="surface-card rounded-2xl">
              <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      {item.respondentCode}
                    </span>
                    <Badge variant="secondary">{item.status}</Badge>
                  </div>
                  <CardTitle className="text-base mt-1">
                    {item.objectName}
                  </CardTitle>
                  <CardDescription>
                    {item.formName} • Dikirim{" "}
                    {formatDateTimeID(item.submittedAt)}
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {item.flags.length > 0 && (
                  <div className="space-y-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                    {item.flags.map((f, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300"
                      >
                        <AlertTriangle className="size-3.5 shrink-0" />
                        <span>{f.message}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  {Object.entries(item.answers).map(([k, v]) => (
                    <div key={k} className="rounded-lg bg-muted/50 px-2.5 py-2">
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {k}
                      </span>
                      <p className="font-medium tabular-nums mt-0.5 truncate">
                        {typeof v === "object" && v !== null
                          ? JSON.stringify(v)
                          : String(v)}
                      </p>
                    </div>
                  ))}
                </div>

                {canReview && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-border">
                    <Input
                      placeholder="Catatan / alasan (wajib jika menolak)"
                      value={reasons[item.id] ?? ""}
                      onChange={(e) =>
                        setReasons((r) => ({ ...r, [item.id]: e.target.value }))
                      }
                      className="flex-1"
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={busyId === item.id}
                        onClick={() => handleAction(item.id, "REJECT")}
                      >
                        <X className="size-4 mr-1" />
                        Tolak
                      </Button>
                      <Button
                        size="sm"
                        disabled={busyId === item.id}
                        onClick={() => handleAction(item.id, "VERIFY")}
                      >
                        <Check className="size-4 mr-1" />
                        Verifikasi &amp; Hitung SROI
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
