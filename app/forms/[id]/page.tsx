import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { hasPermission } from "@/app/lib/acl";
import { AppShell } from "@/app/components/AppShell";
import { Button } from "@/components/ui/button";
import { FormBuilderClient } from "./FormBuilderClient";

export default async function FormDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;

  const [template, proxies] = await Promise.all([
    prisma.formTemplate.findFirst({
      where: { id, orgId: session.orgId },
      include: {
        versions: {
          orderBy: { version: "desc" },
          take: 1,
          include: { questions: { orderBy: { order: "asc" } } },
        },
      },
    }),
    prisma.proxy.findMany({
      where: { orgId: session.orgId },
      select: { code: true, name: true },
    }),
  ]);

  if (!template || template.versions.length === 0) notFound();

  const latest = template.versions[0];
  const sections = JSON.parse(latest.sectionsJson || "[]");

  return (
    <AppShell user={session}>
      <div className="space-y-5">
        <div>
          <Link href="/forms">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="size-4 mr-1" />
              Daftar Form
            </Button>
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight mt-2">
            {template.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            {template.description || template.code}
          </p>
        </div>

        <FormBuilderClient
          templateId={template.id}
          versionId={latest.id}
          versionNumber={latest.version}
          status={latest.status}
          sections={sections}
          questions={latest.questions}
          proxies={proxies}
          canWrite={hasPermission(session.role, "form:write")}
        />
      </div>
    </AppShell>
  );
}
