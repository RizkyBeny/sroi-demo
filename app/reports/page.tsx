import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { AppShell } from "@/app/components/AppShell";
import { Card, CardContent } from "@/components/ui/card";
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
import { formatDateTimeID, formatSroiRatio } from "@/lib/formatters";

export default async function ReportsPage() {
  const session = await requireSession();

  const reports = await prisma.report.findMany({
    where: { program: { orgId: session.orgId } },
    include: {
      program: true,
      sroiResult: {
        include: { wave: { select: { name: true } } },
      },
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
          <Card className="surface-card rounded-2xl overflow-hidden">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Judul Laporan</TableHead>
                    <TableHead>Periode</TableHead>
                    <TableHead>Versi</TableHead>
                    <TableHead className="text-right">Rasio SROI</TableHead>
                    <TableHead>Diterbitkan</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reports.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="py-3.5">
                        <Link
                          href={`/reports/${r.id}`}
                          className="font-medium hover:text-primary hover:underline"
                        >
                          {r.title}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {r.program.name}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground py-3.5">
                        {r.sroiResult.wave?.name ?? "Semua Periode"}
                      </TableCell>
                      <TableCell className="py-3.5">
                        <Badge variant="secondary">{r.versionLabel}</Badge>
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-primary py-3.5">
                        {formatSroiRatio(
                          r.sroiResult.sroiRatio,
                          r.sroiResult.totalInvestment
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground py-3.5">
                        <div>{formatDateTimeID(r.publishedAt)}</div>
                        <div>oleh {r.author.name}</div>
                      </TableCell>
                      <TableCell className="text-right py-3.5">
                        <Link href={`/reports/${r.id}`}>
                          <Button variant="outline" size="sm">
                            Buka / PDF
                            <ArrowRight className="size-3.5 ml-1" />
                          </Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
