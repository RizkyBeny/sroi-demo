import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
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
import { formatDateTimeID, formatSroiRatio } from "@/lib/formatters";

export default async function ReportsPage() {
  const session = await requireSession();

  const reports = await prisma.report.findMany({
    where: { program: { orgId: session.orgId } },
    include: {
      program: true,
      sroiResult: true,
      author: { select: { name: true } },
    },
    orderBy: { publishedAt: "desc" },
  });

  return (
    <AppShell user={session}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Laporan SROI Terbit
          </h1>
          <p className="text-sm text-muted-foreground">
            Arsip laporan resmi (immutable) yang siap dicetak ke PDF atau
            diekspor ke Excel.
          </p>
        </div>

        {reports.length === 0 ? (
          <Card className="surface-card rounded-2xl">
            <CardContent className="py-12 text-center space-y-3">
              <FileText className="size-8 mx-auto text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Belum ada laporan yang diterbitkan. Buka halaman detail program
                untuk menerbitkan laporan SROI.
              </p>
              <Link href="/programs">
                <Button variant="outline" size="sm">
                  Buka Daftar Program
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {reports.map((r) => (
              <Card key={r.id} className="surface-card rounded-2xl">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="secondary">{r.versionLabel}</Badge>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTimeID(r.publishedAt)}
                    </span>
                  </div>
                  <CardTitle className="text-base mt-1">{r.title}</CardTitle>
                  <CardDescription>
                    {r.program.name} • Oleh {r.author.name}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex items-center justify-between pt-0">
                  <span className="text-sm font-semibold tabular-nums text-primary">
                    Rasio:{" "}
                    {formatSroiRatio(
                      r.sroiResult.sroiRatio,
                      r.sroiResult.totalInvestment
                    )}
                  </span>
                  <Link href={`/reports/${r.id}`}>
                    <Button variant="outline" size="sm">
                      Buka &amp; Cetak PDF
                      <ArrowRight className="size-4 ml-1" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
