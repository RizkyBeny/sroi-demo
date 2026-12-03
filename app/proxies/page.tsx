import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { hasPermission } from "@/app/lib/acl";
import { AppShell } from "@/app/components/AppShell";
import { ProxiesClient } from "./ProxiesClient";

export default async function ProxiesPage() {
  const session = await requireSession();

  const proxies = await prisma.proxy.findMany({
    where: { orgId: session.orgId },
    include: {
      versions: { orderBy: { version: "desc" }, take: 1 },
    },
    orderBy: { code: "asc" },
  });

  const rows = proxies
    .map((p) => {
      const v = p.versions[0];
      if (!v) return null;
      return {
        id: p.id,
        code: p.code,
        name: p.name,
        category: p.category,
        version: v.version,
        valueIdr: v.valueIdr,
        unit: v.unit,
        source: v.source,
        year: v.year,
        region: v.region,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  return (
    <AppShell user={session}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Proxy Library Keuangan
          </h1>
          <p className="text-sm text-muted-foreground">
            Referensi nilai moneter bersumber untuk valuasi indikator non-kas
            dalam mesin SROI.
          </p>
        </div>
        <ProxiesClient
          proxies={rows}
          canWrite={hasPermission(session.role, "proxy:write")}
        />
      </div>
    </AppShell>
  );
}
