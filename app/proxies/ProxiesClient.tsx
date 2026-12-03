"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { createOrVersionProxyAction } from "@/app/actions/sroi";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatIDR } from "@/lib/formatters";

interface ProxyRow {
  id: string;
  code: string;
  name: string;
  category: string;
  version: number;
  valueIdr: number;
  unit: string;
  source: string;
  year: number;
  region: string | null;
}

export function ProxiesClient({
  proxies,
  canWrite,
}: {
  proxies: ProxyRow[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [form, setForm] = React.useState({
    code: "",
    name: "",
    category: "LINGKUNGAN" as "EKONOMI" | "SOSIAL" | "LINGKUNGAN",
    valueIdr: "0",
    unit: "Rp/unit/tahun",
    source: "",
    year: "2026",
    region: "Jawa Barat",
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await createOrVersionProxyAction({
        ...form,
        valueIdr: Number(form.valueIdr),
        year: Number(form.year),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Proxy keuangan disimpan");
      setOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {canWrite && (
        <div className="flex justify-end">
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger
              render={
                <Button size="sm">
                  <Plus className="size-4 mr-1.5" />
                  Tambah / Perbarui Proxy
                </Button>
              }
            />
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Proxy Keuangan (R-SROI-6)</DialogTitle>
                <DialogDescription>
                  Jika kode proxy sudah ada, sistem otomatis membuat versi baru.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="px-code">Kode Proxy</Label>
                    <Input
                      id="px-code"
                      required
                      placeholder="PROXY_KARBON_HA"
                      value={form.code}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, code: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Pilar</Label>
                    <Select
                      value={form.category}
                      onValueChange={(v) =>
                        setForm((f) => ({
                          ...f,
                          category: v as "EKONOMI" | "SOSIAL" | "LINGKUNGAN",
                        }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue>
                          {form.category === "EKONOMI"
                            ? "Ekonomi"
                            : form.category === "SOSIAL"
                            ? "Sosial"
                            : "Lingkungan"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="EKONOMI">Ekonomi</SelectItem>
                        <SelectItem value="SOSIAL">Sosial</SelectItem>
                        <SelectItem value="LINGKUNGAN">Lingkungan</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="px-name">Nama Proxy</Label>
                    <Input
                      id="px-name"
                      required
                      value={form.name}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, name: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="px-val">Nilai (IDR)</Label>
                    <Input
                      id="px-val"
                      type="number"
                      step="any"
                      required
                      value={form.valueIdr}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, valueIdr: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="px-unit">Satuan</Label>
                    <Input
                      id="px-unit"
                      required
                      value={form.unit}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, unit: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="px-src">Sumber Referensi</Label>
                    <Input
                      id="px-src"
                      required
                      placeholder="mis. KLHK / BPS 2025"
                      value={form.source}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, source: e.target.value }))
                      }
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
                  <Button type="submit" disabled={saving}>
                    {saving ? "Menyimpan..." : "Simpan Proxy"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      )}

      <Card className="surface-card rounded-2xl overflow-hidden">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kode</TableHead>
                <TableHead>Nama Proxy</TableHead>
                <TableHead>Pilar</TableHead>
                <TableHead className="text-right">Nilai (IDR)</TableHead>
                <TableHead>Satuan</TableHead>
                <TableHead>Sumber &amp; Tahun</TableHead>
                <TableHead>Versi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {proxies.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-xs">{p.code}</TableCell>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{p.category}</Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums font-semibold">
                    {p.valueIdr < 1 ? p.valueIdr : formatIDR(p.valueIdr)}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {p.unit}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {p.source} ({p.year})
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">v{p.version}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
