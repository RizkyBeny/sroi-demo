import Link from "next/link";
import { Calendar, MapPin, ArrowRight, Activity } from "lucide-react";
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
import {
  formatDateID,
  formatIDRCompact,
  formatSroiRatio,
} from "@/lib/formatters";
import { ProgramCreateDialog } from "./ProgramCreateDialog";

export default async function ProgramsPage() {
  const session = await requireSession();
  const canWrite = hasPermission(session.role, "program:write");

  const programs = await prisma.program.findMany({
    where: { orgId: session.orgId },
    include: {
      stakeholderGroups: true,
      sroiResults: {
        orderBy: { calculatedAt: "desc" },
        take: 1,
      },
      _count: {
        select: { csrObjects: true, waves: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <AppShell user={session}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Program CSR
            </h1>
            <p className="text-sm text-muted-foreground">
              Kelola inisiatif CSR, kelompok pemangku kepentingan, dan model
              perhitungan SROI.
            </p>
          </div>
          {canWrite && <ProgramCreateDialog />}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {programs.map((p) => {
            const latest = p.sroiResults[0];
            return (
              <Card
                key={p.id}
                className="surface-card rounded-2xl flex flex-col justify-between"
              >
                <CardHeader className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <span className="text-xs font-mono text-muted-foreground">
                        {p.code}
                      </span>
                      <CardTitle className="text-lg">{p.name}</CardTitle>
                    </div>
                    <Badge
                      variant={p.status === "ACTIVE" ? "default" : "secondary"}
                    >
                      {p.status}
                    </Badge>
                  </div>
                  <CardDescription className="line-clamp-2">
                    {p.description || "Tidak ada deskripsi."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <MapPin className="size-3.5" />
                      {p.region}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="size-3.5" />
                      Mulai {formatDateID(p.startDate)}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted/50 p-3">
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        Investasi
                      </p>
                      <p className="text-sm font-semibold tabular-nums mt-0.5">
                        {formatIDRCompact(p.totalInvestment)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        Objek CSR
                      </p>
                      <p className="text-sm font-semibold tabular-nums mt-0.5">
                        {p._count.csrObjects} objek
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        Rasio SROI
                      </p>
                      <p className="text-sm font-semibold tabular-nums text-primary mt-0.5">
                        {latest
                          ? formatSroiRatio(
                              latest.sroiRatio,
                              latest.totalInvestment
                            )
                          : "—"}
                      </p>
                    </div>
                  </div>
                </CardContent>
                <CardFooter className="flex items-center justify-between border-t border-border/60 pt-4">
                  <Link href={`/programs/${p.id}/monitoring`}>
                    <Button variant="ghost" size="sm">
                      <Activity className="size-4 mr-1.5" />
                      Monitoring
                    </Button>
                  </Link>
                  <Link href={`/programs/${p.id}`}>
                    <Button variant="outline" size="sm">
                      Dashboard &amp; SROI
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
