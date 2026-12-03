"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Sprout,
  Store,
  Users,
  UserPlus,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { createCsrObjectAction } from "@/app/actions/object";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface CustomFieldDef {
  key: string;
  label: string;
  type: "number" | "text" | "select";
  required?: boolean;
  options?: string[];
}

export interface RegisterObjectType {
  id: string;
  name: string;
  code: string;
  customFields: CustomFieldDef[];
  nextSuggestedCode: string;
}

const TYPE_META: Record<
  string,
  {
    icon: React.ComponentType<{ className?: string }>;
    desc: string;
  }
> = {
  PETANI: {
    icon: Sprout,
    desc: "Penerima bantuan bibit, pendampingan budidaya, & evaluasi panen",
  },
  PEDAGANG: {
    icon: Store,
    desc: "Pengepul, pedagang besar, atau koperasi/roastery mitra serapan",
  },
  KELOMPOK_TANI: {
    icon: Users,
    desc: "Gabungan kelompok tani atau lembaga komunitas binaan",
  },
};

export function RegisterBeneficiaryClient({
  objectTypes,
  existingNames,
}: {
  objectTypes: RegisterObjectType[];
  existingNames: Array<{ name: string; village: string | null; code: string }>;
}) {
  const router = useRouter();
  const [selectedTypeId, setSelectedTypeId] = React.useState(
    objectTypes[0]?.id ?? ""
  );
  const selectedType =
    objectTypes.find((t) => t.id === selectedTypeId) ?? objectTypes[0];

  const [respondentCode, setRespondentCode] = React.useState(
    selectedType?.nextSuggestedCode ?? "PTN-001"
  );
  const [name, setName] = React.useState("");
  const [groupName, setGroupName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [village, setVillage] = React.useState("");
  const [district, setDistrict] = React.useState("");
  const [regency, setRegency] = React.useState("");
  const [province, setProvince] = React.useState("Jawa Barat");
  const [aidValue, setAidValue] = React.useState("0");
  const [customData, setCustomData] = React.useState<Record<string, unknown>>(
    {}
  );
  const [consentGiven, setConsentGiven] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  // Track counters locally when using "Simpan & Daftarkan Lagi"
  const [extraCounts, setExtraCounts] = React.useState<Record<string, number>>(
    {}
  );

  function computeNextCode(type: RegisterObjectType, offset = 0): string {
    const match = type.nextSuggestedCode.match(/^([A-Z]+)-(\d+)$/);
    if (!match) return type.nextSuggestedCode;
    const prefix = match[1];
    const num = Number(match[2]) + offset;
    return `${prefix}-${String(num).padStart(3, "0")}`;
  }

  function handleSelectType(type: RegisterObjectType) {
    setSelectedTypeId(type.id);
    setRespondentCode(computeNextCode(type, extraCounts[type.code] ?? 0));
    setCustomData({});
  }

  const duplicateMatch = name.trim().length >= 3
    ? existingNames.find(
        (e) =>
          e.name.toLowerCase() === name.trim().toLowerCase() &&
          (!village.trim() ||
            (e.village ?? "").toLowerCase() === village.trim().toLowerCase())
      )
    : undefined;

  const bibitDiterima = Number(customData.bibit_diterima ?? 0);
  const bibitHidup = Number(customData.bibit_hidup ?? 0);
  const liveSurvivalRate =
    bibitDiterima > 0 && bibitHidup >= 0
      ? Math.round((bibitHidup / bibitDiterima) * 100)
      : null;

  async function handleSave(mode: "PROFILE" | "ANOTHER") {
    if (!selectedType) return;
    if (!name.trim() || !respondentCode.trim()) {
      toast.error("Nomor responden dan nama wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      const res = await createCsrObjectAction({
        objectTypeId: selectedType.id,
        respondentCode,
        name,
        groupName,
        phone,
        village,
        district,
        regency,
        province,
        aidValue: Number(aidValue || 0),
        customData,
        consentGiven,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(`${name} (${respondentCode}) berhasil didaftarkan!`);

      if (mode === "PROFILE" && res.id) {
        router.push(`/objects/${res.id}`);
        router.refresh();
      } else {
        const nextOffset = (extraCounts[selectedType.code] ?? 0) + 1;
        setExtraCounts((prev) => ({
          ...prev,
          [selectedType.code]: nextOffset,
        }));
        setRespondentCode(computeNextCode(selectedType, nextOffset));
        setName("");
        setPhone("");
        setCustomData({});
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Step 1: Pilih Tipe Penerima Manfaat */}
      <Card className="surface-card rounded-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            1. Pilih Jenis Penerima Manfaat
          </CardTitle>
          <CardDescription>
            Formulir profil usaha/lahan akan menyesuaikan tipe yang dipilih.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-3">
            {objectTypes.map((t) => {
              const meta = TYPE_META[t.code] ?? {
                icon: Users,
                desc: "Penerima manfaat CSR",
              };
              const Icon = meta.icon;
              const active = t.id === selectedTypeId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectType(t)}
                  className={cn(
                    "flex flex-col items-start text-left rounded-xl border p-3.5 transition-[border-color,background-color] duration-150",
                    active
                      ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                      : "border-border hover:bg-muted/40"
                  )}
                >
                  <div className="flex items-center justify-between w-full">
                    <div
                      className={cn(
                        "size-8 rounded-lg flex items-center justify-center",
                        active
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      <Icon className="size-4" />
                    </div>
                    {active && (
                      <Badge variant="default" className="text-[10px]">
                        Dipilih
                      </Badge>
                    )}
                  </div>
                  <p className="font-semibold text-sm mt-2.5">{t.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
                    {meta.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Step 2: Identitas & Wilayah */}
      <Card className="surface-card rounded-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            2. Identitas &amp; Wilayah
          </CardTitle>
          <CardDescription>
            Anggota terdaftar dapat ditautkan ke program CSR saat pembuatan atau
            pengelolaan program.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {duplicateMatch && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
              <AlertTriangle className="size-4 shrink-0" />
              <span>
                Peringatan potensi duplikat: <strong>{duplicateMatch.name}</strong>{" "}
                ({duplicateMatch.code}) sudah terdaftar di wilayah ini.
              </span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="reg-code">No. Responden (Otomatis)</Label>
              <Input
                id="reg-code"
                required
                className="font-mono"
                value={respondentCode}
                onChange={(e) => setRespondentCode(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-name">
                Nama Lengkap / Nama Usaha{" "}
                <span className="text-destructive">*</span>
              </Label>
              <Input
                id="reg-name"
                required
                placeholder={
                  selectedType?.code === "PEDAGANG"
                    ? "mis. CV Kopi Mandiri"
                    : "mis. Asep Sunandar"
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-group">Kelompok Tani / Koperasi Mitra</Label>
              <Input
                id="reg-group"
                placeholder="mis. Kelompok Tani Harapan Jaya"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-phone">No. HP / WhatsApp</Label>
              <Input
                id="reg-phone"
                placeholder="08xxxxxxxxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="reg-aid">
                Nilai Bantuan Awal (IDR, isi 0 jika belum ada bantuan)
              </Label>
              <Input
                id="reg-aid"
                type="number"
                min={0}
                value={aidValue}
                onChange={(e) => setAidValue(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-village">Desa / Kelurahan</Label>
              <Input
                id="reg-village"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-district">Kecamatan</Label>
              <Input
                id="reg-district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-regency">Kabupaten / Kota</Label>
              <Input
                id="reg-regency"
                value={regency}
                onChange={(e) => setRegency(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-province">Provinsi</Label>
              <Input
                id="reg-province"
                value={province}
                onChange={(e) => setProvince(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Step 3: Profil Khusus Tipe (Dynamic Custom Fields) */}
      {selectedType && selectedType.customFields.length > 0 && (
        <Card className="surface-card rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              3. Profil Khusus {selectedType.name}
            </CardTitle>
            <CardDescription>
              Data baseline untuk pemantauan progres dan validasi silang survei.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              {selectedType.customFields.map((field) => (
                <div key={field.key} className="space-y-1.5 min-w-0">
                  <Label htmlFor={`cf-${field.key}`} className="text-xs">
                    {field.label}
                    {field.required && (
                      <span className="text-destructive ml-1">*</span>
                    )}
                  </Label>
                  {field.type === "select" && field.options ? (
                    <Select
                      value={String(customData[field.key] ?? "")}
                      onValueChange={(v) =>
                        setCustomData((prev) => ({ ...prev, [field.key]: v }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue>
                          {String(customData[field.key] || "Pilih opsi")}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {field.options.map((opt) => (
                          <SelectItem key={opt} value={opt}>
                            {opt}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      id={`cf-${field.key}`}
                      type={field.type === "number" ? "number" : "text"}
                      step="any"
                      value={String(customData[field.key] ?? "")}
                      onChange={(e) =>
                        setCustomData((prev) => ({
                          ...prev,
                          [field.key]:
                            field.type === "number"
                              ? e.target.value === ""
                                ? ""
                                : Number(e.target.value)
                              : e.target.value,
                        }))
                      }
                    />
                  )}
                </div>
              ))}
            </div>

            {selectedType.code === "PETANI" && liveSurvivalRate !== null && (
              <div className="flex items-center justify-between rounded-xl bg-muted/50 px-3.5 py-2.5 text-xs">
                <span>Estimasi Tingkat Hidup Bibit Awal:</span>
                <Badge
                  variant={
                    liveSurvivalRate >= 75 ? "default" : "destructive"
                  }
                  className="tabular-nums"
                >
                  {liveSurvivalRate}% ({bibitHidup} / {bibitDiterima} btg)
                </Badge>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Step 4: Consent & Submit Actions */}
      <Card className="surface-card rounded-2xl">
        <CardContent className="pt-6 space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl bg-muted/50 p-3">
            <Checkbox
              id="reg-consent"
              checked={consentGiven}
              onCheckedChange={(v) => setConsentGiven(Boolean(v))}
              className="mt-0.5"
            />
            <Label htmlFor="reg-consent" className="text-xs leading-relaxed">
              Penerima manfaat telah menyetujui pencatatan data identitas &amp;
              profil usaha untuk keperluan pemantauan program CSR dan analisis
              SROI sesuai UU PDP.
            </Label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => handleSave("ANOTHER")}
            >
              <UserPlus className="size-4 mr-1.5" />
              Simpan &amp; Daftarkan Lagi
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={() => handleSave("PROFILE")}
            >
              <CheckCircle2 className="size-4 mr-1.5" />
              {saving ? "Menyimpan..." : "Simpan & Lihat Profil"}
              {!saving && <ArrowRight className="size-4 ml-1" />}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
