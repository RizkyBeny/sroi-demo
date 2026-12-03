"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { createProgramAction } from "@/app/actions/program";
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

export function ProgramCreateDialog() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  const [name, setName] = React.useState("");
  const [code, setCode] = React.useState("");
  const [region, setRegion] = React.useState("");
  const [totalInvestment, setTotalInvestment] = React.useState("100000000");
  const [seasonsPerYear, setSeasonsPerYear] = React.useState("2");
  const [startDate, setStartDate] = React.useState("2026-01-15");
  const [description, setDescription] = React.useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await createProgramAction({
        name,
        code,
        region,
        description,
        totalInvestment: Number(totalInvestment),
        seasonsPerYear: Number(seasonsPerYear),
        startDate,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Program CSR berhasil dibuat");
      setOpen(false);
      setName("");
      setCode("");
      setRegion("");
      setDescription("");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button size="sm">
            <Plus className="size-4 mr-1.5" />
            Buat Program Baru
          </Button>
        }
      />
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Buat Program CSR Baru</DialogTitle>
          <DialogDescription>
            Sistem otomatis menyiapkan gelombang survei awal, model SROI default,
            dan kelompok pemangku kepentingan dasar.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="prg-name">Nama Program</Label>
              <Input
                id="prg-name"
                required
                placeholder="mis. Bantuan Bibit Kopi Garut 2026"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prg-code">Kode Program</Label>
              <Input
                id="prg-code"
                required
                placeholder="PRG-KOPI-2026"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prg-start">Tanggal Mulai</Label>
              <Input
                id="prg-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="prg-region">Wilayah Sasaran</Label>
              <Input
                id="prg-region"
                required
                placeholder="mis. Kab. Garut, Jawa Barat"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prg-inv">Total Investasi (IDR)</Label>
              <Input
                id="prg-inv"
                type="number"
                min={0}
                required
                value={totalInvestment}
                onChange={(e) => setTotalInvestment(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prg-seasons">Musim Panen / Tahun</Label>
              <Input
                id="prg-seasons"
                type="number"
                min={1}
                max={12}
                required
                value={seasonsPerYear}
                onChange={(e) => setSeasonsPerYear(e.target.value)}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="prg-desc">Deskripsi</Label>
              <Textarea
                id="prg-desc"
                rows={3}
                placeholder="Ringkasan tujuan dan cakupan intervensi program..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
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
            <Button type="submit" disabled={loading}>
              {loading ? "Menyimpan..." : "Simpan Program"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
