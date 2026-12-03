"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Trash2,
  CheckCircle2,
  Copy,
  Eye,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import {
  addQuestionToVersionAction,
  cloneFormVersionAction,
  deleteQuestionAction,
  publishFormVersionAction,
} from "@/app/actions/form";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export interface FormQuestionItem {
  id: string;
  sectionId: string;
  order: number;
  code: string;
  label: string;
  type: string;
  required: boolean;
  pillar: string | null;
  sroiRole: string | null;
  correctionType: string | null;
  stakeholderCode: string | null;
  unit: string | null;
  valuationMethod: string | null;
  proxyCode: string | null;
}

export function FormBuilderClient({
  templateId,
  versionId,
  versionNumber,
  status,
  sections,
  questions,
  proxies,
  canWrite,
}: {
  templateId: string;
  versionId: string;
  versionNumber: number;
  status: string;
  sections: { id: string; title: string; order: number }[];
  questions: FormQuestionItem[];
  proxies: { code: string; name: string }[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const isEditable = status === "DRAFT" && canWrite;
  const [addOpen, setAddOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const [newQ, setNewQ] = React.useState({
    sectionId: sections[0]?.id ?? "sec_1",
    code: "",
    label: "",
    type: "currency_idr",
    required: true,
    pillar: "EKONOMI",
    sroiRole: "BENEFIT",
    correctionType: "NONE",
    stakeholderCode: "PETANI",
    unit: "Rp/tahun",
    valuationMethod: "DIRECT_IDR",
    proxyCode: "NONE",
  });

  async function handleAddQuestion(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await addQuestionToVersionAction({
        formVersionId: versionId,
        sectionId: newQ.sectionId,
        code: newQ.code,
        label: newQ.label,
        type: newQ.type,
        required: newQ.required,
        pillar: newQ.pillar,
        sroiRole: newQ.sroiRole,
        correctionType:
          newQ.correctionType === "NONE" ? undefined : newQ.correctionType,
        stakeholderCode: newQ.stakeholderCode,
        unit: newQ.unit,
        valuationMethod: newQ.valuationMethod,
        proxyCode: newQ.proxyCode === "NONE" ? undefined : newQ.proxyCode,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Pertanyaan ditambahkan");
      setAddOpen(false);
      setNewQ((q) => ({ ...q, code: "", label: "" }));
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handlePublish() {
    if (
      !window.confirm(
        `Publikasikan Versi ${versionNumber}? Setelah dipublikasikan, struktur pertanyaan terkunci (immutable).`
      )
    ) {
      return;
    }
    const res = await publishFormVersionAction(versionId);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`Versi ${versionNumber} berhasil dipublikasikan`);
    router.refresh();
  }

  async function handleClone() {
    const res = await cloneFormVersionAction(templateId);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`Versi baru (v${res.version}) dibuat sebagai Draft`);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center gap-2.5">
          <Badge variant={status === "PUBLISHED" ? "default" : "secondary"}>
            Versi {versionNumber} • {status}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {status === "PUBLISHED"
              ? "Terkunci (immutable). Clone ke versi baru untuk mengubah."
              : "Mode Draft: Anda dapat menambah atau menghapus pertanyaan."}
          </span>
        </div>

        {canWrite && (
          <div className="flex items-center gap-2">
            {isEditable ? (
              <>
                <Dialog open={addOpen} onOpenChange={setAddOpen}>
                  <DialogTrigger
                    render={
                      <Button variant="outline" size="sm">
                        <Plus className="size-4 mr-1.5" />
                        Tambah Pertanyaan
                      </Button>
                    }
                  />
                  <DialogContent className="sm:max-w-xl">
                    <DialogHeader>
                      <DialogTitle>Tambah Pertanyaan &amp; Pemetaan SROI</DialogTitle>
                      <DialogDescription>
                        Tentukan tipe isian dan metadata analitik (R-FORM-1 &amp;
                        R-FORM-2).
                      </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleAddQuestion} className="space-y-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label>Bagian / Section</Label>
                          <Select
                            value={newQ.sectionId}
                            onValueChange={(v) =>
                              setNewQ((q) => ({ ...q, sectionId: v }))
                            }
                          >
                            <SelectTrigger>
                              <SelectValue>
                                {sections.find((s) => s.id === newQ.sectionId)
                                  ?.title ?? newQ.sectionId}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              {sections.map((s) => (
                                <SelectItem key={s.id} value={s.id}>
                                  {s.title}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="q-code">Kode Field</Label>
                          <Input
                            id="q-code"
                            required
                            placeholder="mis. hemat_pupuk"
                            value={newQ.code}
                            onChange={(e) =>
                              setNewQ((q) => ({ ...q, code: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5 sm:col-span-2">
                          <Label htmlFor="q-label">Label Pertanyaan</Label>
                          <Input
                            id="q-label"
                            required
                            placeholder="Teks pertanyaan yang tampil ke enumerator..."
                            value={newQ.label}
                            onChange={(e) =>
                              setNewQ((q) => ({ ...q, label: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Tipe Isian</Label>
                          <Select
                            value={newQ.type}
                            onValueChange={(v) =>
                              setNewQ((q) => ({ ...q, type: v }))
                            }
                          >
                            <SelectTrigger>
                              <SelectValue>
                                {newQ.type === "currency_idr"
                                  ? "Mata Uang (IDR)"
                                  : newQ.type === "number"
                                  ? "Angka"
                                  : newQ.type === "percent"
                                  ? "Persen (0–100)"
                                  : newQ.type === "text"
                                  ? "Teks"
                                  : newQ.type === "date"
                                  ? "Tanggal"
                                  : newQ.type === "conditional_checkbox_currency"
                                  ? "Checkbox + Rupiah Bersyarat"
                                  : 'Pilihan "Tidak ada (Rp 0)" + Nilai'}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="currency_idr">
                                Mata Uang (IDR)
                              </SelectItem>
                              <SelectItem value="number">Angka</SelectItem>
                              <SelectItem value="percent">
                                Persen (0–100)
                              </SelectItem>
                              <SelectItem value="text">Teks</SelectItem>
                              <SelectItem value="date">Tanggal</SelectItem>
                              <SelectItem value="conditional_checkbox_currency">
                                Checkbox + Rupiah Bersyarat
                              </SelectItem>
                              <SelectItem value="zero_option">
                                Pilihan &quot;Tidak ada (Rp 0)&quot; + Nilai
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label>Pilar SROI</Label>
                          <Select
                            value={newQ.pillar}
                            onValueChange={(v) =>
                              setNewQ((q) => ({ ...q, pillar: v }))
                            }
                          >
                            <SelectTrigger>
                              <SelectValue>
                                {newQ.pillar === "EKONOMI"
                                  ? "Ekonomi"
                                  : newQ.pillar === "SOSIAL"
                                  ? "Sosial"
                                  : newQ.pillar === "LINGKUNGAN"
                                  ? "Lingkungan"
                                  : "Koreksi"}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="EKONOMI">Ekonomi</SelectItem>
                              <SelectItem value="SOSIAL">Sosial</SelectItem>
                              <SelectItem value="LINGKUNGAN">
                                Lingkungan
                              </SelectItem>
                              <SelectItem value="KOREKSI">Koreksi</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label>Peran SROI</Label>
                          <Select
                            value={newQ.sroiRole}
                            onValueChange={(v) =>
                              setNewQ((q) => ({ ...q, sroiRole: v }))
                            }
                          >
                            <SelectTrigger>
                              <SelectValue>
                                {newQ.sroiRole === "BENEFIT"
                                  ? "Manfaat"
                                  : newQ.sroiRole === "COST"
                                  ? "Biaya / Investasi"
                                  : newQ.sroiRole === "CORRECTION"
                                  ? "Faktor Koreksi"
                                  : "Pendukung (Non-SROI)"}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="BENEFIT">Manfaat</SelectItem>
                              <SelectItem value="COST">
                                Biaya / Investasi
                              </SelectItem>
                              <SelectItem value="CORRECTION">
                                Faktor Koreksi
                              </SelectItem>
                              <SelectItem value="SUPPORTING">
                                Pendukung (Non-SROI)
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label>Proxy Keuangan (Opsional)</Label>
                          <Select
                            value={newQ.proxyCode}
                            onValueChange={(v) =>
                              setNewQ((q) => ({
                                ...q,
                                proxyCode: v,
                                valuationMethod:
                                  v === "NONE"
                                    ? "DIRECT_IDR"
                                    : "QUANTITY_X_PROXY",
                              }))
                            }
                          >
                            <SelectTrigger>
                              <SelectValue>
                                {newQ.proxyCode === "NONE"
                                  ? "Nilai Langsung (IDR)"
                                  : proxies.find(
                                      (p) => p.code === newQ.proxyCode
                                    )?.name ?? newQ.proxyCode}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="NONE">
                                Nilai Langsung (IDR)
                              </SelectItem>
                              {proxies.map((p) => (
                                <SelectItem key={p.code} value={p.code}>
                                  {p.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <Switch
                          id="q-req"
                          checked={newQ.required}
                          onCheckedChange={(v) =>
                            setNewQ((q) => ({ ...q, required: v }))
                          }
                        />
                        <Label htmlFor="q-req">Wajib diisi</Label>
                      </div>

                      <DialogFooter>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setAddOpen(false)}
                        >
                          Batal
                        </Button>
                        <Button type="submit" disabled={saving}>
                          {saving ? "Menyimpan..." : "Simpan Pertanyaan"}
                        </Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>

                <Button size="sm" onClick={handlePublish}>
                  <CheckCircle2 className="size-4 mr-1.5" />
                  Publikasikan Versi {versionNumber}
                </Button>
              </>
            ) : (
              <Button variant="outline" size="sm" onClick={handleClone}>
                <Copy className="size-4 mr-1.5" />
                Clone ke Versi {versionNumber + 1} (Draft)
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Builder vs Preview Tabs */}
      <Tabs defaultValue="builder">
        <TabsList>
          <TabsTrigger value="builder">
            <Wrench className="size-3.5 mr-1.5" />
            Struktur &amp; Pemetaan SROI ({questions.length})
          </TabsTrigger>
          <TabsTrigger value="preview">
            <Eye className="size-3.5 mr-1.5" />
            Pratinjau Formulir
          </TabsTrigger>
        </TabsList>

        <TabsContent value="builder" className="space-y-4 mt-4">
          {sections.map((sec) => {
            const secQs = questions.filter((q) => q.sectionId === sec.id);
            return (
              <Card key={sec.id} className="surface-card rounded-2xl">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">{sec.title}</CardTitle>
                  <CardDescription>
                    {secQs.length} pertanyaan terpetakan
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {secQs.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-3">
                      Belum ada pertanyaan di bagian ini.
                    </p>
                  ) : (
                    secQs.map((q) => (
                      <div
                        key={q.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-border bg-muted/20 p-3"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {q.code}
                            </span>
                            <Badge variant="outline" className="text-[10px]">
                              {q.type}
                            </Badge>
                            {q.pillar && (
                              <Badge variant="secondary" className="text-[10px]">
                                {q.pillar}
                              </Badge>
                            )}
                            {q.sroiRole && (
                              <Badge className="text-[10px]">
                                {q.sroiRole}
                              </Badge>
                            )}
                            {q.proxyCode && (
                              <Badge variant="outline" className="text-[10px]">
                                Proxy: {q.proxyCode}
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm font-medium">{q.label}</p>
                        </div>
                        {isEditable && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Hapus pertanyaan"
                            onClick={async () => {
                              await deleteQuestionAction(q.id);
                              toast.success("Pertanyaan dihapus");
                              router.refresh();
                            }}
                          >
                            <Trash2 className="size-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            );
          })}
        </TabsContent>

        <TabsContent value="preview" className="mt-4">
          <Card className="surface-card rounded-2xl max-w-2xl">
            <CardHeader>
              <CardTitle className="text-base">
                Pratinjau Tampilan Enumerator
              </CardTitle>
              <CardDescription>
                Simulasi tampilan form di lapangan (read-only preview).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {sections.map((sec) => {
                const secQs = questions.filter((q) => q.sectionId === sec.id);
                if (secQs.length === 0) return null;
                return (
                  <div key={sec.id} className="space-y-3">
                    <h3 className="text-sm font-semibold border-b border-border pb-1.5">
                      {sec.title}
                    </h3>
                    {secQs.map((q) => (
                      <div key={q.id} className="space-y-1.5">
                        <Label className="text-sm">
                          {q.label}
                          {q.required && (
                            <span className="text-destructive ml-1">*</span>
                          )}
                        </Label>
                        <Input
                          disabled
                          placeholder={`[${q.type}] ${q.unit ? `(${q.unit})` : ""}`}
                        />
                      </div>
                    ))}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
