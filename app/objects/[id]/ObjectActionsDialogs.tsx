"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Pencil, FolderPlus } from "lucide-react";
import { toast } from "sonner";
import { updateCsrObjectAction } from "@/app/actions/object";
import { assignObjectToProgramAction } from "@/app/actions/program";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function EditObjectDialog({
  obj,
}: {
  obj: {
    id: string;
    name: string;
    groupName: string | null;
    phone: string | null;
    village: string | null;
    district: string | null;
    regency: string | null;
    province: string | null;
    isAnonymized: boolean;
  };
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [name, setName] = React.useState(obj.name);
  const [groupName, setGroupName] = React.useState(obj.groupName ?? "");
  const [phone, setPhone] = React.useState(obj.phone ?? "");
  const [village, setVillage] = React.useState(obj.village ?? "");
  const [district, setDistrict] = React.useState(obj.district ?? "");
  const [regency, setRegency] = React.useState(obj.regency ?? "");
  const [province, setProvince] = React.useState(obj.province ?? "");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await updateCsrObjectAction({
        objectId: obj.id,
        name,
        groupName,
        phone,
        village,
        district,
        regency,
        province,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Profil & koordinat peta anggota diperbarui");
      setOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm" disabled={obj.isAnonymized}>
            <Pencil className="size-3.5 mr-1.5" />
            Edit Profil &amp; Alamat
          </Button>
        }
      />
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit Profil &amp; Alamat Anggota</DialogTitle>
          <DialogDescription>
            Menyimpan perubahan alamat akan memperbarui titik koordinat di peta
            persebaran secara otomatis.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="eo-name">Nama Lengkap / Usaha</Label>
              <Input
                id="eo-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="eo-group">Kelompok / Mitra</Label>
              <Input
                id="eo-group"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="eo-phone">No. HP / WhatsApp</Label>
            <Input
              id="eo-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="eo-village">Desa / Kelurahan</Label>
              <Input
                id="eo-village"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="eo-district">Kecamatan</Label>
              <Input
                id="eo-district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="eo-regency">Kabupaten / Kota</Label>
              <Input
                id="eo-regency"
                value={regency}
                onChange={(e) => setRegency(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="eo-province">Provinsi</Label>
              <Input
                id="eo-province"
                value={province}
                onChange={(e) => setProvince(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Menyimpan & Geocode..." : "Simpan Perubahan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AssignProgramDialog({
  objectId,
  objectName,
  programs,
}: {
  objectId: string;
  objectName: string;
  programs: Array<{ id: string; name: string; code: string }>;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [programId, setProgramId] = React.useState(programs[0]?.id ?? "");
  const [aidValue, setAidValue] = React.useState("3000000");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!programId) {
      toast.error("Pilih program CSR terlebih dahulu.");
      return;
    }
    setBusy(true);
    try {
      const res = await assignObjectToProgramAction({
        programId,
        csrObjectId: objectId,
        aidValue: Number(aidValue || 0),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${objectName} ditautkan ke program CSR`);
      setOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const selectedProg = programs.find((p) => p.id === programId);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm">
            <FolderPlus className="size-3.5 mr-1.5" />
            Tautkan ke Program
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md overflow-hidden">
        <DialogHeader className="min-w-0">
          <DialogTitle>Tautkan ke Program CSR</DialogTitle>
          <DialogDescription>
            Salurkan bantuan atau masukkan <strong>{objectName}</strong> ke
            dalam program CSR aktif.
          </DialogDescription>
        </DialogHeader>
        {programs.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">
            Belum ada program CSR tersedia.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5 min-w-0">
            <div className="space-y-1.5 min-w-0">
              <Label>Program CSR</Label>
              <Select value={programId} onValueChange={setProgramId}>
                <SelectTrigger className="w-full min-w-0">
                  <SelectValue>
                    <span className="block truncate">
                      {selectedProg
                        ? `${selectedProg.code} — ${selectedProg.name}`
                        : "Pilih Program..."}
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {programs.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ap-aid">Nilai Bantuan (IDR)</Label>
              <Input
                id="ap-aid"
                type="number"
                min={0}
                required
                value={aidValue}
                onChange={(e) => setAidValue(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Menyimpan..." : "Simpan Penautan"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
