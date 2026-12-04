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
  addSectionToVersionAction,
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
import { Textarea } from "@/components/ui/textarea";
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
import {
  PARAM_KIND_OPTIONS,
  PILLAR_ASPECTS,
  parseCompoundConfig,
  type ParamKind,
  type PillarKey,
} from "../compoundFieldPresets";

export interface FormQuestionItem {
  id: string;
  sectionId: string;
  order: number;
  code: string;
  label: string;
  helpText?: string | null;
  type: string;
  optionsJson?: string | null;
  required: boolean;
  pillar: string | null;
  sroiRole: string | null;
  correctionType: string | null;
  stakeholderCode: string | null;
  unit: string | null;
  valuationMethod: string | null;
  proxyCode: string | null;
}

interface BuilderParamRow {
  label: string;
  kind: ParamKind;
}

const PILLAR_LABELS: Record<PillarKey, string> = {
  EKONOMI: "Ekonomi",
  SOSIAL: "Sosial",
  LINGKUNGAN: "Lingkungan",
  KOREKSI: "Koreksi",
  BANTUAN: "Bantuan (Input SROI)",
};

export function FormBuilderClient({
  templateId,
  versionId,
  versionNumber,
  status,
  sections,
  questions,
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
  const hasBantuanPillar = questions.some(
    (q) => q.pillar === "BANTUAN" || q.sroiRole === "INVESTMENT"
  );
  const [addOpen, setAddOpen] = React.useState(false);
  const [secOpen, setSecOpen] = React.useState(false);
  const [newSecTitle, setNewSecTitle] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const [sectionId, setSectionId] = React.useState(sections[0]?.id ?? "sec_1");
  const [pillar, setPillar] = React.useState<PillarKey>("EKONOMI");
  const [aspectChoice, setAspectChoice] = React.useState(
    PILLAR_ASPECTS.EKONOMI[0].label
  );
  const [customAspect, setCustomAspect] = React.useState("");
  const [questionText, setQuestionText] = React.useState("");
  const [required, setRequired] = React.useState(true);
  const [params, setParams] = React.useState<BuilderParamRow[]>([
    { label: "", kind: "NOMINAL" },
  ]);

  function handlePillarChange(nextPillar: PillarKey) {
    setPillar(nextPillar);
    const firstAspect = PILLAR_ASPECTS[nextPillar][0]?.label ?? "__CUSTOM__";
    setAspectChoice(firstAspect);
    setCustomAspect("");
  }

  function openAddForSection(targetSecId: string) {
    setSectionId(targetSecId);
    setAddOpen(true);
  }

  async function handleAddSection(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await addSectionToVersionAction({
        formVersionId: versionId,
        title: newSecTitle,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Kategori "${newSecTitle}" ditambahkan`);
      setNewSecTitle("");
      setSecOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleAddQuestion(e: React.FormEvent) {
    e.preventDefault();
    const resolvedAspect =
      aspectChoice === "__CUSTOM__" ? customAspect.trim() : aspectChoice;
    if (!resolvedAspect) {
      toast.error("Pilih atau isi nama Aspek terlebih dahulu.");
      return;
    }
    if (!questionText.trim()) {
      toast.error("Teks pertanyaan wawancara wajib diisi.");
      return;
    }
    const validParams = params.filter((p) => p.label.trim());
    if (validParams.length === 0) {
      toast.error("Tambahkan minimal 1 parameter jawaban.");
      return;
    }

    setSaving(true);
    try {
      const aspectMeta = PILLAR_ASPECTS[pillar].find(
        (a) => a.label === resolvedAspect
      );
      const sroiRole =
        aspectMeta?.defaultRole ??
        (pillar === "KOREKSI"
          ? "CORRECTION"
          : pillar === "BANTUAN"
            ? "INVESTMENT"
            : "BENEFIT");
      const correctionType = aspectMeta?.correctionType;

      const slug = resolvedAspect
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "");
      const autoCode = `${pillar.toLowerCase()}_${slug}_${Date.now()
        .toString()
        .slice(-4)}`;

      const isSingle = validParams.length === 1;
      const firstKindMeta =
        PARAM_KIND_OPTIONS.find((k) => k.value === validParams[0].kind) ??
        PARAM_KIND_OPTIONS[0];

      const questionType = isSingle
        ? firstKindMeta.questionType
        : "multi_numeric";

      const optionsJson = !isSingle
        ? JSON.stringify({
            subFields: validParams.map((p, idx) => {
              const km =
                PARAM_KIND_OPTIONS.find((o) => o.value === p.kind) ??
                PARAM_KIND_OPTIONS[0];
              return {
                key:
                  p.label
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "_")
                    .replace(/^_|_$/g, "") || `param_${idx + 1}`,
                label: p.label.trim(),
                unit: km.unit,
                inputType: km.inputType,
              };
            }),
          })
        : undefined;

      const labelDisplay = isSingle
        ? `${PILLAR_LABELS[pillar]} (${resolvedAspect}) — ${validParams[0].label.trim()}`
        : `${PILLAR_LABELS[pillar]} (${resolvedAspect})`;

      const res = await addQuestionToVersionAction({
        formVersionId: versionId,
        sectionId,
        code: autoCode,
        label: labelDisplay,
        helpText: questionText.trim(),
        type: questionType,
        optionsJson,
        required,
        pillar,
        sroiRole,
        correctionType,
        unit: isSingle ? firstKindMeta.unit : "multi",
        valuationMethod: "DIRECT_IDR",
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success("Pertanyaan & parameter berhasil ditambahkan");
      setQuestionText("");
      setCustomAspect("");
      setParams([{ label: "", kind: "NOMINAL" }]);
      setAddOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleBantuanPillar(checked: boolean) {
    if (!isEditable) return;
    setSaving(true);
    try {
      if (checked) {
        if (!hasBantuanPillar) {
          const targetSec = sections[0]?.id ?? "sec_1";
          const res = await addQuestionToVersionAction({
            formVersionId: versionId,
            sectionId: targetSec,
            code: `bantuan_nilai_bantuan_${Date.now().toString().slice(-4)}`,
            label: "Bantuan (Nilai Bantuan Program) — Nilai Bantuan",
            helpText:
              "Total nilai bantuan/fasilitasi program yang diterima (otomatis menjadi pembagi SROI = PV ÷ Nilai Bantuan).",
            type: "currency_idr",
            required: true,
            pillar: "BANTUAN",
            sroiRole: "INVESTMENT",
            unit: "Rp",
            valuationMethod: "DIRECT_IDR",
          });
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          toast.success(
            "Pilar Khusus Bantuan diaktifkan — nilainya otomatis menjadi pembagi SROI (PV ÷ Nilai Bantuan)"
          );
          router.refresh();
        }
      } else {
        const bantuanQs = questions.filter(
          (q) => q.pillar === "BANTUAN" || q.sroiRole === "INVESTMENT"
        );
        for (const bq of bantuanQs) {
          await deleteQuestionAction(bq.id);
        }
        if (bantuanQs.length > 0) {
          toast.success("Pilar Khusus Bantuan dinonaktifkan dari formulir");
          router.refresh();
        }
      }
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
              : "Mode Draft: Tambah Pilar/Aspek, Pertanyaan, dan Parameter."}
          </span>
        </div>

        {canWrite && (
          <div className="flex flex-wrap items-center gap-2">
            {isEditable ? (
              <>
                <Dialog open={secOpen} onOpenChange={setSecOpen}>
                  <DialogTrigger
                    render={
                      <Button variant="outline" size="sm">
                        <Plus className="size-4 mr-1.5" />
                        Tambah Kategori
                      </Button>
                    }
                  />
                  <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                      <DialogTitle>Tambah Kategori / Bagian Form</DialogTitle>
                      <DialogDescription>
                        Misalnya: I. Identitas Responden, II. Instrumen
                        Wawancara Dampak, atau III. Validasi.
                      </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleAddSection} className="space-y-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="sec-title">Judul Kategori</Label>
                        <Input
                          id="sec-title"
                          required
                          placeholder="Mis. II. Instrumen Wawancara Dampak"
                          value={newSecTitle}
                          onChange={(e) => setNewSecTitle(e.target.value)}
                        />
                      </div>
                      <DialogFooter>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setSecOpen(false)}
                        >
                          Batal
                        </Button>
                        <Button type="submit" disabled={saving}>
                          {saving ? "Menyimpan..." : "Simpan Kategori"}
                        </Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>

                <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-2.5 py-1.5">
                  <Switch
                    id="toggle-bantuan-pillar"
                    checked={hasBantuanPillar}
                    disabled={saving}
                    onCheckedChange={(checked) =>
                      void handleToggleBantuanPillar(checked)
                    }
                  />
                  <Label
                    htmlFor="toggle-bantuan-pillar"
                    className="text-xs font-medium cursor-pointer"
                  >
                    Pilar Bantuan (Pembagi SROI)
                  </Label>
                </div>

                <Dialog open={addOpen} onOpenChange={setAddOpen}>
                  <DialogTrigger
                    render={
                      <Button variant="outline" size="sm">
                        <Plus className="size-4 mr-1.5" />
                        Tambah Pertanyaan
                      </Button>
                    }
                  />
                  <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>Buat Pertanyaan &amp; Parameter</DialogTitle>
                      <DialogDescription>
                        Ikuti 3 langkah: Pilih Pilar &amp; Aspek → Tulis
                        Pertanyaan → Tambah Parameter Jawaban.
                      </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleAddQuestion} className="space-y-4">
                      {/* Langkah 1: Pilar & Aspek */}
                      <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-3">
                        <p className="text-xs font-semibold text-primary">
                          1. Pilih Bagian, Pilar &amp; Aspek
                        </p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1.5 sm:col-span-2">
                            <Label className="text-xs">Bagian Formulir</Label>
                            <Select
                              value={sectionId}
                              onValueChange={setSectionId}
                            >
                              <SelectTrigger>
                                <SelectValue>
                                  {sections.find((s) => s.id === sectionId)
                                    ?.title ?? sectionId}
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
                            <Label className="text-xs">Pilar</Label>
                            <Select
                              value={pillar}
                              onValueChange={(v) =>
                                handlePillarChange(v as PillarKey)
                              }
                            >
                              <SelectTrigger>
                                <SelectValue>
                                  {PILLAR_LABELS[pillar]}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="EKONOMI">Ekonomi</SelectItem>
                                <SelectItem value="SOSIAL">Sosial</SelectItem>
                                <SelectItem value="LINGKUNGAN">
                                  Lingkungan
                                </SelectItem>
                                <SelectItem value="KOREKSI">Koreksi</SelectItem>
                                <SelectItem value="BANTUAN">
                                  Bantuan (Input SROI)
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-1.5">
                            <Label className="text-xs">Aspek</Label>
                            <Select
                              value={aspectChoice}
                              onValueChange={setAspectChoice}
                            >
                              <SelectTrigger>
                                <SelectValue>
                                  {aspectChoice === "__CUSTOM__"
                                    ? "Tulis Aspek Lainnya..."
                                    : aspectChoice}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                {PILLAR_ASPECTS[pillar].map((asp) => (
                                  <SelectItem
                                    key={asp.label}
                                    value={asp.label}
                                  >
                                    {asp.label}
                                  </SelectItem>
                                ))}
                                <SelectItem value="__CUSTOM__">
                                  Tulis Aspek Lainnya...
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          {aspectChoice === "__CUSTOM__" && (
                            <div className="space-y-1.5 sm:col-span-2">
                              <Label className="text-xs">Nama Aspek Baru</Label>
                              <Input
                                required
                                placeholder="Mis. Kepastian Pasar / Efisiensi Pupuk"
                                value={customAspect}
                                onChange={(e) =>
                                  setCustomAspect(e.target.value)
                                }
                              />
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Langkah 2: Buat Pertanyaan */}
                      <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-2">
                        <Label
                          htmlFor="q-text"
                          className="text-xs font-semibold text-primary"
                        >
                          2. Buat Pertanyaan Wawancara
                        </Label>
                        <Textarea
                          id="q-text"
                          rows={2}
                          required
                          placeholder="Mis. Berapa biaya tambahan (modal kerja, karung, ongkos angkut, sortasi, atau fasilitas ke petani)?"
                          value={questionText}
                          onChange={(e) => setQuestionText(e.target.value)}
                        />
                      </div>

                      {/* Langkah 3: Tambah Parameter */}
                      <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-primary">
                            3. Tambah Parameter Jawaban
                          </p>
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() =>
                              setParams((prev) => [
                                ...prev,
                                { label: "", kind: "NOMINAL" },
                              ])
                            }
                          >
                            <Plus className="size-3.5 mr-1" />
                            Tambah Parameter
                          </Button>
                        </div>

                        <div className="space-y-2">
                          {params.map((pm, idx) => {
                            const kindLabel =
                              PARAM_KIND_OPTIONS.find(
                                (o) => o.value === pm.kind
                              )?.label ?? pm.kind;
                            return (
                              <div
                                key={idx}
                                className="grid grid-cols-12 gap-2 items-center"
                              >
                                <Input
                                  required
                                  className="col-span-7 h-9 text-xs"
                                  placeholder={`Nama parameter ${idx + 1} (mis. Biaya operasional tambahan)`}
                                  value={pm.label}
                                  onChange={(e) =>
                                    setParams((prev) => {
                                      const next = [...prev];
                                      next[idx] = {
                                        ...next[idx],
                                        label: e.target.value,
                                      };
                                      return next;
                                    })
                                  }
                                />
                                <div className="col-span-4">
                                  <Select
                                    value={pm.kind}
                                    onValueChange={(v) =>
                                      setParams((prev) => {
                                        const next = [...prev];
                                        next[idx] = {
                                          ...next[idx],
                                          kind: v as ParamKind,
                                        };
                                        return next;
                                      })
                                    }
                                  >
                                    <SelectTrigger className="h-9 text-xs">
                                      <SelectValue>{kindLabel}</SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                      {PARAM_KIND_OPTIONS.map((opt) => (
                                        <SelectItem
                                          key={opt.value}
                                          value={opt.value}
                                        >
                                          {opt.label}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  disabled={params.length <= 1}
                                  className="col-span-1"
                                  aria-label="Hapus parameter"
                                  onClick={() =>
                                    setParams((prev) =>
                                      prev.filter((_, i) => i !== idx)
                                    )
                                  }
                                >
                                  <Trash2 className="size-3.5 text-destructive" />
                                </Button>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Switch
                          id="q-req"
                          checked={required}
                          onCheckedChange={setRequired}
                        />
                        <Label htmlFor="q-req" className="text-xs">
                          Wajib diisi oleh enumerator
                        </Label>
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
                <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{sec.title}</CardTitle>
                    <CardDescription>
                      {secQs.length} pertanyaan terpetakan
                    </CardDescription>
                  </div>
                  {isEditable && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => openAddForSection(sec.id)}
                    >
                      <Plus className="size-3.5 mr-1" />
                      Tambah Pertanyaan
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="space-y-2">
                  {secQs.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-3">
                      Belum ada pertanyaan di bagian ini.
                    </p>
                  ) : (
                    secQs.map((q) => {
                      const compound = parseCompoundConfig(q.optionsJson);
                      return (
                        <div
                          key={q.id}
                          className="flex items-start justify-between gap-3 rounded-xl border border-border bg-muted/20 p-3"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {q.pillar && (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px]"
                                >
                                  {q.pillar}
                                </Badge>
                              )}
                              {q.correctionType && (
                                <Badge variant="outline" className="text-[10px]">
                                  {q.correctionType}
                                </Badge>
                              )}
                              {q.unit && q.unit !== "multi" && (
                                <Badge variant="outline" className="text-[10px]">
                                  {q.unit}
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm font-medium">{q.label}</p>
                            {q.helpText && (
                              <p className="text-xs text-muted-foreground">
                                {q.helpText}
                              </p>
                            )}
                            {compound && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {compound.subFields.map((sf) => (
                                  <Badge
                                    key={sf.key}
                                    variant="outline"
                                    className="text-[10px]"
                                  >
                                    {sf.label}
                                    {sf.unit ? ` (${sf.unit})` : ""}
                                  </Badge>
                                ))}
                              </div>
                            )}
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
                      );
                    })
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
                    {secQs.map((q) => {
                      const compound = parseCompoundConfig(q.optionsJson);
                      return (
                        <div
                          key={q.id}
                          className="space-y-2 rounded-xl border border-border/70 p-3"
                        >
                          <div>
                            <Label className="text-sm font-medium">
                              {q.label}
                              {q.required && (
                                <span className="text-destructive ml-1">*</span>
                              )}
                            </Label>
                            {q.helpText && (
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {q.helpText}
                              </p>
                            )}
                          </div>
                          {compound ? (
                            <div className="grid gap-2 sm:grid-cols-2">
                              {compound.subFields.map((sf) => (
                                <div key={sf.key} className="space-y-1">
                                  <span className="text-[11px] text-muted-foreground">
                                    {sf.label}{" "}
                                    {sf.unit ? `(${sf.unit})` : ""}
                                  </span>
                                  <Input
                                    disabled
                                    className="h-8 text-xs"
                                    placeholder={sf.unit || sf.label}
                                  />
                                </div>
                              ))}
                            </div>
                          ) : (
                            <Input
                              disabled
                              placeholder={q.unit ? `Isian (${q.unit})` : "Isian"}
                            />
                          )}
                        </div>
                      );
                    })}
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
