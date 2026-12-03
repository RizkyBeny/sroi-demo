import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { requirePermission } from "@/app/lib/acl";
import { AppShell } from "@/app/components/AppShell";
import { Button } from "@/components/ui/button";
import {
  RegisterBeneficiaryClient,
  type CustomFieldDef,
  type RegisterObjectType,
} from "./RegisterBeneficiaryClient";

const PREFIX_MAP: Record<string, string> = {
  PETANI: "PTN",
  PEDAGANG: "PDG",
  KELOMPOK_TANI: "KLP",
};

export default async function RegisterObjectPage() {
  const session = await requireSession();
  requirePermission(session, "object:write");

  const [objectTypes, existingObjects] = await Promise.all([
    prisma.objectType.findMany({
      where: { orgId: session.orgId },
      orderBy: { name: "asc" },
    }),
    prisma.csrObject.findMany({
      where: { orgId: session.orgId },
      select: {
        objectTypeId: true,
        respondentCode: true,
        name: true,
        village: true,
      },
    }),
  ]);

  const enrichedTypes: RegisterObjectType[] = objectTypes.map((t) => {
    const prefix = PREFIX_MAP[t.code] ?? t.code.slice(0, 3).toUpperCase();
    const sameTypeCount = existingObjects.filter(
      (o) => o.objectTypeId === t.id
    ).length;
    const nextSuggestedCode = `${prefix}-${String(sameTypeCount + 1).padStart(
      3,
      "0"
    )}`;

    let customFields: CustomFieldDef[] = [];
    try {
      customFields = JSON.parse(t.customFieldsJson || "[]");
    } catch {
      customFields = [];
    }

    return {
      id: t.id,
      name: t.name,
      code: t.code,
      customFields,
      nextSuggestedCode,
    };
  });

  return (
    <AppShell user={session}>
      <div className="space-y-6">
        <div>
          <Link href="/objects">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="size-4 mr-1" />
              Daftar Objek CSR
            </Button>
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight mt-2">
            Pendaftaran Penerima Manfaat (Petani / Pedagang)
          </h1>
          <p className="text-sm text-muted-foreground">
            Daftarkan petani, pedagang/pengepul, atau kelompok tani beserta
            profil lahan, bantuan, dan persetujuan UU PDP.
          </p>
        </div>

        <RegisterBeneficiaryClient
          objectTypes={enrichedTypes}
          existingNames={existingObjects.map((o) => ({
            name: o.name,
            village: o.village,
            code: o.respondentCode,
          }))}
        />
      </div>
    </AppShell>
  );
}
