"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import {
  Plus,
  Search,
  Upload,
  Eye,
  FileSpreadsheet,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import {
  bulkImportObjectsAction,
  createCsrObjectAction,
} from "@/app/actions/object";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatIDR } from "@/lib/formatters";

export interface CsrObjectRow {
  id: string;
  respondentCode: string;
  name: string;
  typeName: string;
  typeCode: string;
  groupName: string | null;
  village: string | null;
  regency: string | null;
  aidValue: number;
  status: string;
  healthStatus: string;
  isAnonymized: boolean;
}

const STATUS_LABELS: Record<string, string> = {
  TERDAFTAR: "Terdaftar",
  TERVERIFIKASI: "Terverifikasi",
  INTERVENSI_BERJALAN: "Intervensi Berjalan",
  DALAM_PEMANTAUAN: "Dalam Pemantauan",
  DIEVALUASI: "Dievaluasi (SROI)",
  SELESAI: "Selesai",
};

const HEALTH_VARIANT: Record<
  string,
  "default" | "secondary" | "destructive" | "outline"
> = {
  ON_TRACK: "default",
  PERLU_PERHATIAN: "secondary",
  BERISIKO: "destructive",
};

export function ObjectsClient({
  objects,
  objectTypes,
  programs,
  canWrite,
}: {
  objects: CsrObjectRow[];
  objectTypes: { id: string; name: string; code: string }[];
  programs: { id: string; name: string }[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState("ALL");
  const [statusFilter, setStatusFilter] = React.useState("ALL");

  // Create Dialog state
  const [createOpen, setCreateOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [formState, setFormState] = React.useState({
    objectTypeId: objectTypes[0]?.id ?? "",
    programId: programs[0]?.id ?? "",
    respondentCode: "",
    name: "",
    groupName: "",
    village: "",
    district: "",
    regency: "",
    phone: "",
    aidValue: "3000000",
  });

  // Bulk Import Dialog state
  const [importOpen, setImportOpen] = React.useState(false);
  const [importTypeId, setImportTypeId] = React.useState(
    objectTypes[0]?.id ?? ""
  );
  const [importProgramId, setImportProgramId] = React.useState(
    programs[0]?.id ?? ""
  );
  const [previewRows, setPreviewRows] = React.useState<
    Array<{
      respondentCode: string;
      name: string;
      groupName?: string;
      village?: string;
      regency?: string;
      aidValue?: number;
      duplicate: boolean;
    }>
  >([]);
  const [importing, setImporting] = React.useState(false);

  const filtered = objects.filter((o) => {
    const matchesSearch =
      !search ||
      o.name.toLowerCase().includes(search.toLowerCase()) ||
      o.respondentCode.toLowerCase().includes(search.toLowerCase()) ||
      (o.regency ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (o.village ?? "").toLowerCase().includes(search.toLowerCase());
    const matchesType = typeFilter === "ALL" || o.typeCode === typeFilter;
    const matchesStatus = statusFilter === "ALL" || o.status === statusFilter;
    return matchesSearch && matchesType && matchesStatus;
  });

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await createCsrObjectAction({
        ...formState,
        aidValue: Number(formState.aidValue),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Objek CSR berhasil ditambahkan");
      setCreateOpen(false);
      setFormState((s) => ({ ...s, respondentCode: "", name: "" }));
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  function handleDownloadTemplate() {
    const ws = XLSX.utils.json_to_sheet([
      {
        respondentCode: "PTN-101",
        name: "Contoh Nama Petani",
        groupName: "Kelompok Tani Jaya",
        village: "Cisurupan",
        regency: "Kab. Garut",
        aidValue: 3000000,
      },
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "ObjekCSR");
    XLSX.writeFile(wb, "template-import-objek-csr.xlsx");
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
    const existingCodes = new Set(objects.map((o) => o.respondentCode));

    const mapped = raw.map((r) => {
      const code = String(r.respondentCode ?? r["No. Responden"] ?? "")
        .trim()
        .toUpperCase();
      return {
        respondentCode: code,
        name: String(r.name ?? r.Nama ?? "").trim(),
        groupName: r.groupName ? String(r.groupName) : undefined,
        village: r.village ? String(r.village) : undefined,
        regency: r.regency ? String(r.regency) : undefined,
        aidValue: Number(r.aidValue ?? 0),
        duplicate: existingCodes.has(code),
      };
    });
    setPreviewRows(mapped);
  }

  async function handleCommitImport() {
    if (previewRows.length === 0) return;
    setImporting(true);
    try {
      const res = await bulkImportObjectsAction({
        objectTypeId: importTypeId,
        programId: importProgramId,
        rows: previewRows.filter((r) => !r.duplicate),
      });
      toast.success(
        `Import selesai: ${res.inserted} ditambahkan, ${res.skipped} dilewati.`
      );
      setImportOpen(false);
      setPreviewRows([]);
      router.refresh();
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              placeholder="Cari nama, kode responden, desa..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-44">
              <SelectValue>
                {typeFilter === "ALL"
                  ? "Semua Tipe"
                  : objectTypes.find((t) => t.code === typeFilter)?.name ??
                    typeFilter}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua Tipe</SelectItem>
              {objectTypes.map((t) => (
                <SelectItem key={t.id} value={t.code}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-48">
              <SelectValue>
                {statusFilter === "ALL"
                  ? "Semua Status"
                  : STATUS_LABELS[statusFilter] ?? statusFilter}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua Status</SelectItem>
              {Object.entries(STATUS_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {canWrite && (
          <div className="flex items-center gap-2">
            <Dialog open={importOpen} onOpenChange={setImportOpen}>
              <DialogTrigger
                render={
                  <Button variant="outline" size="sm">
                    <Upload className="size-4 mr-1.5" />
                    Import Excel/CSV
                  </Button>
                }
              />
              <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Import Massal Objek CSR</DialogTitle>
                  <DialogDescription>
                    Unggah file .xlsx atau .csv untuk mendaftarkan banyak
                    penerima manfaat sekaligus dengan deteksi duplikat.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-xl bg-muted/50 p-3">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <FileSpreadsheet className="size-4 text-primary" />
                      Gunakan template standar agar pemetaan kolom otomatis.
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={handleDownloadTemplate}
                    >
                      <Download className="size-3.5 mr-1" />
                      Unduh Template
                    </Button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Tipe Objek</Label>
                      <Select
                        value={importTypeId}
                        onValueChange={setImportTypeId}
                      >
                        <SelectTrigger>
                          <SelectValue>
                            {objectTypes.find((t) => t.id === importTypeId)
                              ?.name ?? "Pilih Tipe"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {objectTypes.map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                              {t.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Program</Label>
                      <Select
                        value={importProgramId}
                        onValueChange={setImportProgramId}
                      >
                        <SelectTrigger>
                          <SelectValue>
                            {programs.find((p) => p.id === importProgramId)
                              ?.name ?? "Pilih Program"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {programs.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="obj-import-file">Pilih File (.xlsx / .csv)</Label>
                    <Input
                      id="obj-import-file"
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleFileSelect}
                    />
                  </div>

                  {previewRows.length > 0 && (
                    <div className="max-h-56 overflow-y-auto rounded-lg border border-border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Kode</TableHead>
                            <TableHead>Nama</TableHead>
                            <TableHead>Wilayah</TableHead>
                            <TableHead className="text-right">Bantuan</TableHead>
                            <TableHead>Validasi</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {previewRows.map((row, idx) => (
                            <TableRow key={idx}>
                              <TableCell className="font-mono text-xs">
                                {row.respondentCode}
                              </TableCell>
                              <TableCell>{row.name}</TableCell>
                              <TableCell className="text-xs text-muted-foreground">
                                {row.regency || row.village || "—"}
                              </TableCell>
                              <TableCell className="text-right tabular-nums text-xs">
                                {formatIDR(row.aidValue)}
                              </TableCell>
                              <TableCell>
                                {row.duplicate ? (
                                  <Badge variant="destructive" className="text-[10px]">
                                    Duplikat
                                  </Badge>
                                ) : (
                                  <Badge variant="default" className="text-[10px]">
                                    Valid
                                  </Badge>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </div>
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setImportOpen(false)}
                  >
                    Batal
                  </Button>
                  <Button
                    disabled={importing || previewRows.length === 0}
                    onClick={handleCommitImport}
                  >
                    {importing
                      ? "Mengimpor..."
                      : `Import ${
                          previewRows.filter((r) => !r.duplicate).length
                        } Baris Valid`}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger
                render={
                  <Button size="sm">
                    <Plus className="size-4 mr-1.5" />
                    Tambah Objek
                  </Button>
                }
              />
              <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle>Tambah Objek CSR</DialogTitle>
                  <DialogDescription>
                    Daftarkan penerima manfaat baru (petani, pedagang, atau
                    kelompok).
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleCreate} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Tipe Objek</Label>
                      <Select
                        value={formState.objectTypeId}
                        onValueChange={(v) =>
                          setFormState((s) => ({ ...s, objectTypeId: v }))
                        }
                      >
                        <SelectTrigger>
                          <SelectValue>
                            {objectTypes.find(
                              (t) => t.id === formState.objectTypeId
                            )?.name ?? "Pilih Tipe"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {objectTypes.map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                              {t.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Program</Label>
                      <Select
                        value={formState.programId}
                        onValueChange={(v) =>
                          setFormState((s) => ({ ...s, programId: v }))
                        }
                      >
                        <SelectTrigger>
                          <SelectValue>
                            {programs.find((p) => p.id === formState.programId)
                              ?.name ?? "Pilih Program"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {programs.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="obj-code">No. Responden</Label>
                      <Input
                        id="obj-code"
                        required
                        placeholder="PTN-005"
                        value={formState.respondentCode}
                        onChange={(e) =>
                          setFormState((s) => ({
                            ...s,
                            respondentCode: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="obj-name">Nama Lengkap / Usaha</Label>
                      <Input
                        id="obj-name"
                        required
                        placeholder="Nama penerima manfaat"
                        value={formState.name}
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, name: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="obj-group">Kelompok Tani / Mitra</Label>
                      <Input
                        id="obj-group"
                        value={formState.groupName}
                        onChange={(e) =>
                          setFormState((s) => ({
                            ...s,
                            groupName: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="obj-aid">Nilai Bantuan (IDR)</Label>
                      <Input
                        id="obj-aid"
                        type="number"
                        min={0}
                        value={formState.aidValue}
                        onChange={(e) =>
                          setFormState((s) => ({
                            ...s,
                            aidValue: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="obj-village">Desa</Label>
                      <Input
                        id="obj-village"
                        value={formState.village}
                        onChange={(e) =>
                          setFormState((s) => ({
                            ...s,
                            village: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="obj-regency">Kabupaten/Kota</Label>
                      <Input
                        id="obj-regency"
                        value={formState.regency}
                        onChange={(e) =>
                          setFormState((s) => ({
                            ...s,
                            regency: e.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setCreateOpen(false)}
                    >
                      Batal
                    </Button>
                    <Button type="submit" disabled={saving}>
                      {saving ? "Menyimpan..." : "Simpan Objek"}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        )}
      </div>

      {/* Table */}
      <Card className="surface-card rounded-2xl overflow-hidden">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kode</TableHead>
                <TableHead>Nama &amp; Kelompok</TableHead>
                <TableHead>Tipe</TableHead>
                <TableHead>Wilayah</TableHead>
                <TableHead className="text-right">Nilai Bantuan</TableHead>
                <TableHead>Status Siklus</TableHead>
                <TableHead>Kesehatan</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="text-center py-8 text-muted-foreground"
                  >
                    Tidak ada objek CSR yang cocok dengan filter.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell className="font-mono text-xs font-medium">
                      {o.respondentCode}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{o.name}</div>
                      {o.groupName && (
                        <div className="text-xs text-muted-foreground">
                          {o.groupName}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{o.typeName}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {[o.village, o.regency].filter(Boolean).join(", ") || "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-medium">
                      {formatIDR(o.aidValue)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {STATUS_LABELS[o.status] ?? o.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={HEALTH_VARIANT[o.healthStatus] ?? "outline"}
                      >
                        {o.healthStatus.replace("_", " ")}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Link href={`/objects/${o.id}`}>
                        <Button variant="ghost" size="sm">
                          <Eye className="size-4 mr-1" />
                          Detail
                        </Button>
                      </Link>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
