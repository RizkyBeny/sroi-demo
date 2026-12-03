import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { hasPermission } from "@/app/lib/acl";
import { AppShell } from "@/app/components/AppShell";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FormCreateDialog } from "./FormCreateDialog";

export default async function FormsPage() {
  const session = await requireSession();
  const canWrite = hasPermission(session.role, "form:write");

  const templates = await prisma.formTemplate.findMany({
    where: { orgId: session.orgId },
    include: {
      versions: {
        orderBy: { version: "desc" },
        include: {
          _count: { select: { questions: true, surveyResponses: true } },
        },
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

        <Card className="surface-card rounded-2xl overflow-hidden">
          <CardHeader>
            <CardTitle className="text-base">Daftar Template Formulir</CardTitle>
            <CardDescription>
              Total {templates.length} template formulir survei dan monitoring.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Formulir</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Versi &amp; Status</TableHead>
                  <TableHead className="text-right">Pertanyaan</TableHead>
                  <TableHead className="text-right">Respons</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {templates.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="text-center py-8 text-muted-foreground"
                    >
                      Belum ada template formulir. Klik &quot;Buat Form Baru&quot;
                      untuk memulai.
                    </TableCell>
                  </TableRow>
                ) : (
                  templates.map((t) => {
                    const latest = t.versions[0];
                    return (
                      <TableRow key={t.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/forms/${t.id}`}
                              className="font-medium hover:text-primary hover:underline"
                            >
                              {t.name}
                            </Link>
                            {t.isPreset && (
                              <Badge variant="secondary" className="text-[10px]">
                                <Sparkles className="size-3 mr-1 text-primary" />
                                Preset PRD
                              </Badge>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                            {t.description || t.code}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {t.targetRole}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {latest ? (
                            <Badge
                              variant={
                                latest.status === "PUBLISHED"
                                  ? "default"
                                  : "secondary"
                              }
                            >
                              v{latest.version} • {latest.status}
                            </Badge>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-medium">
                          {latest?._count.questions ?? 0}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {latest?._count.surveyResponses ?? 0}
                        </TableCell>
                        <TableCell className="text-right">
                          <Link href={`/forms/${t.id}`}>
                            <Button variant="outline" size="xs">
                              Builder &amp; Pratinjau
                              <ArrowRight className="size-3.5 ml-1" />
                            </Button>
                          </Link>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
