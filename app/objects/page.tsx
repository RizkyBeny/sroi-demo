import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { hasPermission } from "@/app/lib/acl";
import { AppShell } from "@/app/components/AppShell";
import { PartnerMap } from "@/app/programs/PartnerMap";
import { buildRegionClusters } from "@/lib/regionCoordinates";
import { ObjectsClient, type CsrObjectRow } from "./ObjectsClient";

export default async function ObjectsPage() {
  const session = await requireSession();
  const canWrite = hasPermission(session.role, "object:write");

  const [objects, objectTypes, programs] = await Promise.all([
    prisma.csrObject.findMany({
      where: { orgId: session.orgId, isArchived: false },
      include: {
        objectType: true,
        programs: { include: { program: { select: { name: true } } } },
        alerts: { where: { isResolved: false }, select: { id: true } },
      },
      orderBy: { respondentCode: "asc" },
    }),
    prisma.objectType.findMany({
      where: { orgId: session.orgId },
      select: { id: true, name: true, code: true },
    }),
    prisma.program.findMany({
      where: { orgId: session.orgId },
      select: { id: true, name: true },
    }),
  ]);

  const rows: CsrObjectRow[] = objects.map((o) => ({
    id: o.id,
    respondentCode: o.respondentCode,
    name: o.name,
    typeName: o.objectType.name,
    typeCode: o.objectType.code,
    groupName: o.groupName,
    village: o.village,
    regency: o.regency,
    aidValue: o.aidValue,
    status: o.status,
    healthStatus: o.healthStatus,
    isAnonymized: o.isAnonymized,
  }));

  const clusters = buildRegionClusters(objects);

  return (
    <AppShell user={session}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Objek CSR &amp; Penerima Manfaat
          </h1>
          <p className="text-sm text-muted-foreground">
            Portofolio petani, pedagang/pengepul, dan kelompok binaan lintas
            program.
          </p>
        </div>

        <PartnerMap clusters={clusters} />

        <ObjectsClient
          objects={rows}
          objectTypes={objectTypes}
          programs={programs}
          canWrite={canWrite}
        />
      </div>
    </AppShell>
  );
}
