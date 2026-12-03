import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { hasPermission } from "@/app/lib/acl";
import { AppShell } from "@/app/components/AppShell";
import { ReviewQueueClient } from "./ReviewQueueClient";

export default async function SurveyReviewPage() {
  const session = await requireSession();
  const canReview = hasPermission(session.role, "survey:review");

  const pending = await prisma.surveyResponse.findMany({
    where: {
      status: "SUBMITTED",
      wave: { program: { orgId: session.orgId } },
    },
    include: {
      csrObject: true,
      formVersion: { include: { formTemplate: true } },
    },
    orderBy: { submittedAt: "asc" },
  });

  const firstProgramId = pending[0]?.programId ?? "";

  return (
    <AppShell user={session}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Verifikasi &amp; Kualitas Data (QA)
          </h1>
          <p className="text-sm text-muted-foreground">
            Periksa flag kualitas data otomatis sebelum respons masuk ke mesin
            perhitungan SROI.
          </p>
        </div>

        <ReviewQueueClient
          programId={firstProgramId}
          canReview={canReview}
          items={pending.map((p) => ({
            id: p.id,
            programId: p.programId,
            objectName: p.csrObject.name,
            respondentCode: p.csrObject.respondentCode,
            formName: `${p.formVersion.formTemplate.name} (v${p.formVersion.version})`,
            status: p.status,
            flags: JSON.parse(p.flagsJson || "[]"),
            answers: JSON.parse(p.answersJson || "{}"),
            submittedAt: p.submittedAt?.toISOString() ?? null,
          }))}
        />
      </div>
    </AppShell>
  );
}
