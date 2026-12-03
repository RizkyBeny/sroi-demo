"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Pencil, CalendarPlus, UserPlus } from "lucide-react";
import { toast } from "sonner";
import {
  assignObjectToProgramAction,
  createWaveAction,
  updateProgramAction,
} from "@/app/actions/program";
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
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function EditProgramDialog({
  program,
}: {
  program: {
    id: string;
    name: string;
    code: string;
    description: string | null;
    region: string;
    startDate: string;
    endDate: string | null;
    totalInvestment: number;
    status: string;
    seasonsPerYear: number;
  };
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [name, setName] = React.useState(program.name);
  const [description, setDescription] = React.useState(
    program.description ?? ""
  );
  const [region, setRegion] = React.useState(program.region);
  const [startDate, setStartDate] = React.useState(
    program.startDate.slice(0, 10)
  );
  const [endDate, setEndDate] = React.useState(
    program.endDate ? program.endDate.slice(0, 10) : ""
  );
  const [totalInvestment, setTotalInvestment] = React.useState(
    String(program.totalInvestment)
  );
  const [status, setStatus] = React.useState(program.status);
  const [seasonsPerYear, setSeasonsPerYear] = React.useState(
    String(program.seasonsPerYear)
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await updateProgramAction({
        programId: program.id,
        name,
        description,
        region,
        startDate,
        endDate: endDate || undefined,
        totalInvestment: Number(totalInvestment || 0),
        status: status as "DRAFT" | "ACTIVE" | "COMPLETED" | "ARCHIVED",
        seasonsPerYear: Number(seasonsPerYear || 2),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Detail program berhasil diperbarui");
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
          <Button variant="outline" size="sm">
            <Pencil className="size-3.5 mr-1.5" />
            Edit Program
          </Button>
        }
      />
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit Detail Program</DialogTitle>
          <DialogDescription>
            Perbarui informasi administratif, anggaran, dan status program{" "}
            <span className="font-mono">{program.code}</span>.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="ep-name">Nama Program</Label>
            <Input
              id="ep-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ep-desc">Deskripsi</Label>
            <Textarea
              id="ep-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ep-region">Wilayah</Label>
              <Input
                id="ep-region"
                required
                value={region}
                onChange={(e) => setRegion(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Status Program</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger>
                  <SelectValue>{status}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="DRAFT">DRAFT</SelectItem>
                  <SelectItem value="ACTIVE">ACTIVE</SelectItem>
                  <SelectItem value="COMPLETED">COMPLETED</SelectItem>
                  <SelectItem value="ARCHIVED">ARCHIVED</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ep-start">Tanggal Mulai</Label>
              <Input
                id="ep-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ep-end">Tanggal Selesai (Opsional)</Label>
              <Input
                id="ep-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ep-inv">Total Investasi / Anggaran (IDR)</Label>
              <Input
                id="ep-inv"
                type="number"
                min={0}
                value={totalInvestment}
                onChange={(e) => setTotalInvestment(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ep-season">Musim / Siklus per Tahun</Label>
              <Input
                id="ep-season"
                type="number"
                min={1}
                max={12}
                value={seasonsPerYear}
                onChange={(e) => setSeasonsPerYear(e.target.value)}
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
              {busy ? "Menyimpan..." : "Simpan Perubahan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AddWaveDialog({ programId }: { programId: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [name, setName] = React.useState("");
  const [code, setCode] = React.useState("");
  const [startDate, setStartDate] = React.useState(
    new Date().toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = React.useState("");
  const [isActive, setIsActive] = React.useState(true);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await createWaveAction({
        programId,
        name,
        code,
        startDate,
        endDate: endDate || undefined,
        isActive,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Periode "${name}" berhasil ditambahkan`);
      setName("");
      setCode("");
      setEndDate("");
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
          <Button variant="outline" size="sm">
            <CalendarPlus className="size-4 mr-1.5" />
            Tambah Periode
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Tambah Periode / Gelombang Bantuan</DialogTitle>
          <DialogDescription>
            Tambahkan periode survei &amp; evaluasi baru (mis. Endline Tahun 2)
            untuk menghitung SROI per periode.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="aw-name">Nama Periode</Label>
            <Input
              id="aw-name"
              required
              placeholder="Mis. Endline Tahun 2"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="aw-code">Kode Periode</Label>
            <Input
              id="aw-code"
              required
              placeholder="Mis. ENDLINE-Y2"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="aw-start">Tanggal Mulai</Label>
              <Input
                id="aw-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="aw-end">Tanggal Selesai (Opsional)</Label>
              <Input
                id="aw-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>
          <label className="flex items-center gap-2.5 cursor-pointer pt-1">
            <Switch checked={isActive} onCheckedChange={setIsActive} />
            <span className="text-xs font-medium">
              Aktif untuk pengumpulan survei
            </span>
          </label>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Menyimpan..." : "Simpan Periode"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AssignMemberDialog({
  programId,
  availableObjects,
}: {
  programId: string;
  availableObjects: Array<{
    id: string;
    respondentCode: string;
    name: string;
    typeName: string;
  }>;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [csrObjectId, setCsrObjectId] = React.useState(
    availableObjects[0]?.id ?? ""
  );
  const [aidValue, setAidValue] = React.useState("3000000");

  React.useEffect(() => {
    if (!csrObjectId && availableObjects.length > 0) {
      setCsrObjectId(availableObjects[0].id);
    }
  }, [availableObjects, csrObjectId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!csrObjectId) {
      toast.error("Pilih anggota terlebih dahulu.");
      return;
    }
    setBusy(true);
    try {
      const res = await assignObjectToProgramAction({
        programId,
        csrObjectId,
        aidValue: Number(aidValue || 0),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Anggota & nilai bantuan berhasil ditautkan ke program");
      setOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const selectedObj = availableObjects.find((o) => o.id === csrObjectId);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="default" size="sm">
            <UserPlus className="size-4 mr-1.5" />
            Tautkan Anggota / Bantuan
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md overflow-hidden">
        <DialogHeader className="min-w-0">
          <DialogTitle>Tautkan Anggota &amp; Salurkan Bantuan</DialogTitle>
          <DialogDescription>
            Pilih anggota yang sudah terdaftar untuk dimasukkan ke program ini
            beserta nilai bantuan yang diterima (atau perbarui nilai bantuan
            anggota yang sudah tergabung).
          </DialogDescription>
        </DialogHeader>
        {availableObjects.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">
            Belum ada anggota terdaftar di organisasi ini.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5 min-w-0">
            <div className="space-y-1.5 min-w-0">
              <Label>Pilih Anggota</Label>
              <Select value={csrObjectId} onValueChange={setCsrObjectId}>
                <SelectTrigger className="w-full min-w-0">
                  <SelectValue>
                    <span className="block truncate">
                      {selectedObj
                        ? `${selectedObj.respondentCode} — ${selectedObj.name} (${selectedObj.typeName})`
                        : "Pilih anggota..."}
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {availableObjects.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.respondentCode} — {o.name} ({o.typeName})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="am-aid">Nilai Bantuan (IDR)</Label>
              <Input
                id="am-aid"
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
