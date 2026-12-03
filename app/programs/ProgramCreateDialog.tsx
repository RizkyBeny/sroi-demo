"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, MapPin, Users } from "lucide-react";
import { toast } from "sonner";
import { createProgramAction } from "@/app/actions/program";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Textarea } from "@/components/ui/textarea";
import { formatIDRCompact } from "@/lib/formatters";

export interface SelectableMember {
  id: string;
  respondentCode: string;
  name: string;
  typeCode: string;
  typeName: string;
  village: string | null;
  regency: string | null;
  aidValue: number;
}

export function ProgramCreateDialog({
  members,
}: {
  members: SelectableMember[];
}) {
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

  const [memberSearch, setMemberSearch] = React.useState("");
  const [memberTypeFilter, setMemberTypeFilter] = React.useState("ALL");
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());

  const filteredMembers = members.filter((m) => {
    const matchText =
      !memberSearch ||
      m.name.toLowerCase().includes(memberSearch.toLowerCase()) ||
      m.respondentCode.toLowerCase().includes(memberSearch.toLowerCase()) ||
      (m.regency ?? "").toLowerCase().includes(memberSearch.toLowerCase()) ||
      (m.village ?? "").toLowerCase().includes(memberSearch.toLowerCase());
    const matchType =
      memberTypeFilter === "ALL" || m.typeCode === memberTypeFilter;
    return matchText && matchType;
  });

  const selectedMembers = members.filter((m) => selectedIds.has(m.id));
  const regionSummary = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of selectedMembers) {
      const reg = m.regency || m.village || "Lainnya";
      counts[reg] = (counts[reg] ?? 0) + 1;
    }
    return Object.entries(counts);
  }, [selectedMembers]);

  function toggleMember(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAllFiltered() {
    const allSelected =
      filteredMembers.length > 0 &&
      filteredMembers.every((m) => selectedIds.has(m.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        for (const m of filteredMembers) next.delete(m.id);
      } else {
        for (const m of filteredMembers) next.add(m.id);
      }
      return next;
    });
  }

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
        memberObjectIds: Array.from(selectedIds),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Program CSR berhasil dibuat dengan ${selectedIds.size} penerima manfaat terhubung`
      );
      setOpen(false);
      setName("");
      setCode("");
      setRegion("");
      setDescription("");
      setSelectedIds(new Set());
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
      <DialogContent className="sm:max-w-2xl max-h-[88vh]">
        <DialogHeader>
          <DialogTitle>Buat Program CSR Baru</DialogTitle>
          <DialogDescription>
            Tentukan detail program sekaligus pilih petani/pedagang penerima
            manfaat agar sebaran wilayah langsung terpetakan.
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
                placeholder="mis. Kab. Garut & Kab. Bandung, Jawa Barat"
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
                rows={2}
                placeholder="Ringkasan tujuan dan cakupan intervensi program..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          {/* Member Petani / Penerima Manfaat Assignment */}
          <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <Users className="size-3.5 text-primary" />
                  Tautkan Member Petani / Penerima Manfaat ({selectedIds.size}{" "}
                  dipilih)
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Pilih objek CSR yang menjadi sasaran program ini.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={toggleSelectAllFiltered}
              >
                {filteredMembers.length > 0 &&
                filteredMembers.every((m) => selectedIds.has(m.id))
                  ? "Batal Pilih Semua"
                  : "Pilih Semua"}
              </Button>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <div className="relative sm:col-span-2">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  placeholder="Cari nama, kode, desa, kabupaten..."
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  className="pl-8 h-8 text-xs"
                />
              </div>
              <Select
                value={memberTypeFilter}
                onValueChange={setMemberTypeFilter}
              >
                <SelectTrigger size="sm">
                  <SelectValue>
                    {memberTypeFilter === "ALL"
                      ? "Semua Tipe"
                      : memberTypeFilter === "PETANI"
                      ? "Petani"
                      : memberTypeFilter === "PEDAGANG"
                      ? "Pedagang"
                      : memberTypeFilter}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Tipe</SelectItem>
                  <SelectItem value="PETANI">Petani</SelectItem>
                  <SelectItem value="PEDAGANG">Pedagang / Pengepul</SelectItem>
                  <SelectItem value="KELOMPOK_TANI">Kelompok Tani</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="max-h-44 overflow-y-auto rounded-lg border border-border bg-card divide-y divide-border">
              {filteredMembers.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">
                  Tidak ada member yang cocok.
                </p>
              ) : (
                filteredMembers.map((m) => {
                  const checked = selectedIds.has(m.id);
                  return (
                    <label
                      key={m.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-muted/40"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => toggleMember(m.id)}
                        />
                        <div className="min-w-0">
                          <p className="font-medium truncate">
                            <span className="font-mono text-[11px] text-muted-foreground mr-1.5">
                              {m.respondentCode}
                            </span>
                            {m.name}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {m.typeName} •{" "}
                            {[m.village, m.regency]
                              .filter(Boolean)
                              .join(", ") || "Lokasi belum diisi"}
                          </p>
                        </div>
                      </div>
                      <span className="tabular-nums font-medium text-muted-foreground shrink-0">
                        {formatIDRCompact(m.aidValue)}
                      </span>
                    </label>
                  );
                })
              )}
            </div>

            {regionSummary.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                <span className="text-muted-foreground flex items-center gap-1">
                  <MapPin className="size-3 text-primary" />
                  Sebaran daerah terpilih:
                </span>
                {regionSummary.map(([reg, count]) => (
                  <Badge key={reg} variant="secondary" className="text-[10px]">
                    {reg} ({count})
                  </Badge>
                ))}
              </div>
            )}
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
