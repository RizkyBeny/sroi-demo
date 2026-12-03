import Link from "next/link";
import { ArrowRight, Sparkles, Layers } from "lucide-react";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { hasPermission } from "@/app/lib/acl";
import { AppShell } from "@/app/components/AppShell";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormCreateDialog } from "./FormCreateDialog";

export default async function FormsPage() {
  const session = await requireSession();
  const canWrite = hasPermission(session.role, "form:write");

  const templates = await prisma.formTemplate.findMany({
    where: { orgId: session.orgId },
    include: {
      versions: {
        orderBy: { version: "desc" },
        include: { _count: { select: { questions: true, surveyResponses: true } } },
      },
    },
    orderBy: [{ isPreset: "desc" }, { createdAt: "desc" }],
  });

  return (
    <AppShell user={session}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Form Builder Dinamis
            </h1>
            <p className="text-sm text-muted-foreground">
              Kelola instrumen survei, pemetaan pilar &amp; peran SROI, serta
              versioning formulir.
            </p>
          </div>
          {canWrite && (
            <FormCreateDialog
              presets={templates.map((t) => ({ id: t.id, name: t.name }))}
            />
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {templates.map((t) => {
            const latest = t.versions[0];
            return (
              <Card
                key={t.id}
                className="surface-card rounded-2xl flex flex-col justify-between"
              >
                <CardHeader className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {t.isPreset && (
                        <Badge variant="secondary" className="text-[10px]">
                          <Sparkles className="size-3 mr-1 text-primary" />
                          Preset PRD
                        </Badge>
                      )}
                      <Badge variant="outline" className="text-[10px]">
                        {t.targetRole}
                      </Badge>
                    </div>
                    {latest && (
                      <Badge
                        variant={
                          latest.status === "PUBLISHED" ? "default" : "secondary"
                        }
                      >
                        v{latest.version} • {latest.status}
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="text-base">{t.name}</CardTitle>
                  <CardDescription className="line-clamp-2">
                    {t.description || t.code}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between text-xs text-muted-foreground rounded-xl bg-muted/50 px-3 py-2">
                    <span className="flex items-center gap-1.5">
                      <Layers className="size-3.5" />
                      {latest?._count.questions ?? 0} pertanyaan
                    </span>
                    <span className="tabular-nums">
                      {latest?._count.surveyResponses ?? 0} respons
                    </span>
                  </div>
                </CardContent>
                <CardFooter className="border-t border-border/60 pt-3">
                  <Link href={`/forms/${t.id}`} className="w-full">
                    <Button variant="outline" size="sm" className="w-full">
                      Buka Builder &amp; Pratinjau
                      <ArrowRight className="size-4 ml-1" />
                    </Button>
                  </Link>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
