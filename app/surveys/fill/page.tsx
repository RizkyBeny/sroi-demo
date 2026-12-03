import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { requirePermission } from "@/app/lib/acl";
import { AppShell } from "@/app/components/AppShell";
import { Button } from "@/components/ui/button";
import { SurveyFillClient } from "./SurveyFillClient";

export default async function SurveyFillPage() {
  const session = await requireSession();
  requirePermission(session, "survey:fill");

  const [programs, waves, objects, formVersions] = await Promise.all([
    prisma.program.findMany({
      where: { orgId: session.orgId },
      select: { id: true, name: true },
    }),
    prisma.wave.findMany({
      where: { program: { orgId: session.orgId } },
      select: { id: true, programId: true, name: true },
    }),
    prisma.csrObject.findMany({
      where: { orgId: session.orgId, isArchived: false },
      orderBy: { respondentCode: "asc" },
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
  ]);

  return (
    <AppShell user={session}>
      <div className="space-y-5">
        <div>
          <Link href="/surveys">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="size-4 mr-1" />
              Daftar Survei
            </Button>
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight mt-2">
            Formulir Survei Digital
          </h1>
          <p className="text-sm text-muted-foreground">
            Isi data lapangan langsung dengan validasi otomatis dan tanda tangan
            digital.
          </p>
        </div>

        <SurveyFillClient
          programs={programs}
          waves={waves}
          objects={objects}
          forms={formVersions.map((fv) => ({
            versionId: fv.id,
            name: fv.formTemplate.name,
            version: fv.version,
            sections: JSON.parse(fv.sectionsJson || "[]"),
            questions: fv.questions,
          }))}
        />
      </div>
    </AppShell>
  );
}
