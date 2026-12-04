import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { hasPermission } from "@/app/lib/acl";
import { AppShell } from "@/app/components/AppShell";
import { SurveysClient } from "./SurveysClient";

export default async function SurveysPage() {
  const session = await requireSession();

  const [responses, programs, waves, formVersions, batches, objects] =
    await Promise.all([
    prisma.surveyResponse.findMany({
      where: { wave: { program: { orgId: session.orgId } } },
      include: {
        csrObject: true,
        wave: true,
        formVersion: { include: { formTemplate: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.program.findMany({
      where: { orgId: session.orgId },
      select: { id: true, name: true },
    }),
    prisma.wave.findMany({
      where: { program: { orgId: session.orgId } },
      select: { id: true, programId: true, name: true },
    }),
    prisma.formVersion.findMany({
      where: {
        status: "PUBLISHED",
        formTemplate: { orgId: session.orgId },
      },
      include: {
        formTemplate: true,
        questions: { orderBy: { order: "asc" } },
      },
    }),
    prisma.importBatch.findMany({
      where: { orgId: session.orgId },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.csrObject.findMany({
      where: { orgId: session.orgId },
      select: { respondentCode: true },
    }),
  ]);

  return (
    <AppShell user={session}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Pengumpulan Data Survei
          </h1>
          <p className="text-sm text-muted-foreground">
            Isi formulir digital di lapangan atau unggah data massal Excel/CSV.
          </p>
        </div>

        <SurveysClient
          responses={responses.map((r) => ({
            id: r.id,
            objectName: r.csrObject.name,
            respondentCode: r.csrObject.respondentCode,
            formName: `${r.formVersion.formTemplate.name} (v${r.formVersion.version})`,
            waveName: r.wave.name,
            status: r.status,
            flagsCount: JSON.parse(r.flagsJson || "[]").length,
            updatedAt: r.updatedAt.toISOString(),
          }))}
          programs={programs}
          waves={waves}
          forms={formVersions.map((fv) => ({
            versionId: fv.id,
            name: fv.formTemplate.name,
            version: fv.version,
            questionCodes: fv.questions.map((q) => q.code),
          }))}
          batches={batches.map((b) => ({
            id: b.id,
            fileName: b.fileName,
            validRows: b.validRows,
            errorRows: b.errorRows,
            status: b.status,
            createdAt: b.createdAt.toISOString(),
          }))}
          canImport={hasPermission(session.role, "survey:import")}
          objectCodes={objects.map((o) => o.respondentCode)}
        />
      </div>
    </AppShell>
  );
}
