"use client";

import * as React from "react";
import {
  Camera,
  Loader2,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  ZoomIn,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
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
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import type { OcrParsedSurvey } from "@/app/prompts/ocrSurveyParserPrompt";
import { preprocessSurveyPhoto } from "../lib/imagePreprocess";

export function formatParsedSurveyToDocument(
  parsed: OcrParsedSurvey,
  bantuanItems?: Array<{ label: string; value: number }>
): string {
  const lines: string[] = [
    `=== HASIL OCR FORMULIR SURVEI SROI (TERVERIFIKASI PENGGUNA) ===`,
    `Judul Formulir: ${parsed.formTitle}`,
    `Nama Program: ${parsed.programName || "-"}`,
    `Tipe Responden: ${parsed.formType}`,
    ``,
    `[I. IDENTITAS RESPONDEN]`,
    `- No. Responden: ${parsed.identity.respondentCode || "-"}`,
    `- Tanggal Survei: ${parsed.identity.surveyDate || "-"}`,
    `- Nama Responden / Usaha: ${parsed.identity.name || "-"}`,
    `- Peran: ${parsed.identity.role || "-"}`,
    `- Desa / Kecamatan: ${parsed.identity.villageDistrict || "-"}`,
    `- Nama Enumerator: ${parsed.identity.enumeratorName || "-"}`,
    `- Lama Usaha (tahun): ${parsed.identity.businessDurationYears || "-"}`,
    `- Serapan Program: ${parsed.identity.programAbsorption || "-"}`,
    ``,
    `[II. INSTRUMEN DAMPAK & FAKTOR KOREKSI]`,
  ];

  for (const item of parsed.items) {
    const metricsText = item.metrics
      .map((m) => `${m.label}: ${m.value} ${m.unit}`.trim())
      .join(" | ");
    lines.push(
      `${item.no}. [${item.pillar} - ${item.aspect}]${
        item.selectedOption ? ` Pilihan: ${item.selectedOption}.` : ""
      } ${metricsText}${item.note ? ` (Catatan: ${item.note})` : ""}`
    );
  }

  if (bantuanItems && bantuanItems.length > 0) {
    const totalBantuan = bantuanItems.reduce((acc, b) => acc + b.value, 0);
    if (totalBantuan > 0) {
      lines.push(``);
      lines.push(`[ASPEK KHUSUS: PILAR BANTUAN (PEMBAGI SROI)]`);
      for (const b of bantuanItems) {
        lines.push(`- ${b.label}: Rp ${b.value.toLocaleString("id-ID")}`);
      }
      lines.push(
        `- Total Nilai Bantuan (Input SROI): Rp ${totalBantuan.toLocaleString("id-ID")}`
      );
    }
  }

  return lines.join("\n");
}

export function OcrPhotoPanel({
  disabled,
  onRunSroiAnalysis,
}: {
  disabled: boolean;
  onRunSroiAnalysis: (
    file: File,
    suggestedProgramName?: string,
    bantuanInvestmentIdr?: number
  ) => void;
}) {
  const [photoFile, setPhotoFile] = React.useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = React.useState<string | null>(null);
  const [zoomed, setZoomed] = React.useState(false);

  const [ocrRunning, setOcrRunning] = React.useState(false);
  const [ocrProgress, setOcrProgress] = React.useState(0);
  const [ocrStatusLabel, setOcrStatusLabel] = React.useState("");

  const [rawOcrText, setRawOcrText] = React.useState("");
  const [showRawText, setShowRawText] = React.useState(false);
  const [parsed, setParsed] = React.useState<OcrParsedSurvey | null>(null);
  const [bantuanEnabled, setBantuanEnabled] = React.useState(false);
  const [bantuanItems, setBantuanItems] = React.useState<
    Array<{ label: string; value: string }>
  >([{ label: "Nilai Bantuan Program", value: "" }]);

  const totalBantuanIdr = React.useMemo(() => {
    if (!bantuanEnabled) return 0;
    return bantuanItems.reduce((sum, item) => {
      const cleaned = Number(item.value.replace(/[^0-9.-]/g, ""));
      return sum + (Number.isFinite(cleaned) && cleaned > 0 ? cleaned : 0);
    }, 0);
  }, [bantuanEnabled, bantuanItems]);

  React.useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  async function runOcrAndParse(file: File) {
    setOcrRunning(true);
    setOcrProgress(5);
    setOcrStatusLabel("Mempersiapkan & meningkatkan kontras foto...");
    setParsed(null);
    setRawOcrText("");

    try {
      const processedBlob = await preprocessSurveyPhoto(file);
      setOcrProgress(15);
      setOcrStatusLabel("Memuat mesin OCR lokal (Tesseract.js ind+eng)...");

      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("ind+eng", 1, {
        logger: (m) => {
          if (m.status === "recognizing text" && typeof m.progress === "number") {
            const pct = Math.round(20 + m.progress * 55);
            setOcrProgress(pct);
            setOcrStatusLabel(`Membaca teks dari foto (${Math.round(m.progress * 100)}%)...`);
          }
        },
      });
      await worker.setParameters({
        preserve_interword_spaces: "1",
      });

      const {
        data: { text },
      } = await worker.recognize(processedBlob);
      await worker.terminate();

      const cleanedText = text.trim();
      setRawOcrText(cleanedText);

      if (cleanedText.length < 15) {
        toast.error(
          "Teks pada foto terlalu samar untuk dibaca. Coba foto ulang dengan cahaya lebih terang."
        );
        return;
      }

      setOcrProgress(80);
      setOcrStatusLabel("Merapikan hasil OCR dengan DeepSeek AI...");

      const res = await fetch("/api/ai-analyzer/ocr-parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawOcrText: cleanedText,
          fileName: file.name,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        parsed?: OcrParsedSurvey;
        error?: string;
      };

      if (!res.ok || !json.ok || !json.parsed) {
        throw new Error(json.error || "Gagal memparsing hasil OCR.");
      }

      setOcrProgress(100);
      setParsed(json.parsed);
      toast.success(
        "Foto berhasil dibaca! Silakan periksa & koreksi angka sebelum analisis SROI."
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal memproses OCR foto."
      );
    } finally {
      setOcrRunning(false);
    }
  }

  function handleSelectPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Pilih file gambar (.jpg, .jpeg, .png, .webp).");
      return;
    }
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoFile(file);
    setPhotoUrl(URL.createObjectURL(file));
    void runOcrAndParse(file);
    e.target.value = "";
  }

  function handleReset() {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoFile(null);
    setPhotoUrl(null);
    setParsed(null);
    setRawOcrText("");
    setOcrProgress(0);
    setZoomed(false);
  }

  function updateIdentity(
    key: keyof OcrParsedSurvey["identity"],
    val: string
  ) {
    setParsed((prev) =>
      prev ? { ...prev, identity: { ...prev.identity, [key]: val } } : prev
    );
  }

  function updateMetricValue(
    itemIdx: number,
    metricIdx: number,
    val: string
  ) {
    setParsed((prev) => {
      if (!prev) return prev;
      const items = [...prev.items];
      const item = { ...items[itemIdx] };
      const metrics = [...item.metrics];
      metrics[metricIdx] = { ...metrics[metricIdx], value: val };
      item.metrics = metrics;
      item.needsCheck = false;
      items[itemIdx] = item;
      return { ...prev, items };
    });
  }

  function updateSelectedOption(itemIdx: number, val: string) {
    setParsed((prev) => {
      if (!prev) return prev;
      const items = [...prev.items];
      items[itemIdx] = { ...items[itemIdx], selectedOption: val };
      return { ...prev, items };
    });
  }

  function addMetricToItem(itemIdx: number) {
    setParsed((prev) => {
      if (!prev) return prev;
      const items = [...prev.items];
      const item = { ...items[itemIdx] };
      item.metrics = [
        ...item.metrics,
        { label: "Parameter tambahan", value: "", unit: "Rp/thn" },
      ];
      items[itemIdx] = item;
      return { ...prev, items };
    });
  }

  function updateMetricField(
    itemIdx: number,
    metricIdx: number,
    field: "label" | "value" | "unit",
    val: string
  ) {
    setParsed((prev) => {
      if (!prev) return prev;
      const items = [...prev.items];
      const item = { ...items[itemIdx] };
      const metrics = [...item.metrics];
      metrics[metricIdx] = { ...metrics[metricIdx], [field]: val };
      item.metrics = metrics;
      items[itemIdx] = item;
      return { ...prev, items };
    });
  }

  function removeMetricFromItem(itemIdx: number, metricIdx: number) {
    setParsed((prev) => {
      if (!prev) return prev;
      const items = [...prev.items];
      const item = { ...items[itemIdx] };
      item.metrics = item.metrics.filter((_, i) => i !== metricIdx);
      items[itemIdx] = item;
      return { ...prev, items };
    });
  }

  function addNewInstrumentItem() {
    setParsed((prev) => {
      if (!prev) return prev;
      const nextNo = String(prev.items.length + 1);
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            no: nextNo,
            pillar: "Ekonomi",
            aspect: "Parameter Tambahan",
            selectedOption: "",
            metrics: [{ label: "Nilai manfaat / biaya", value: "", unit: "Rp/thn" }],
            needsCheck: false,
            note: "",
          },
        ],
      };
    });
  }

  function handleConfirmAndAnalyze() {
    if (!parsed) return;
    const validBantuan = bantuanEnabled
      ? bantuanItems
          .map((b) => ({
            label: b.label.trim() || "Nilai Bantuan",
            value: Number(b.value.replace(/[^0-9.-]/g, "")) || 0,
          }))
          .filter((b) => b.value > 0)
      : [];
    const content = formatParsedSurveyToDocument(parsed, validBantuan);
    const baseName =
      photoFile?.name.replace(/\.[^.]+$/, "") || "hasil-ocr-formulir";
    const virtualFile = new File([content], `${baseName}-ocr.txt`, {
      type: "text/plain",
    });
    onRunSroiAnalysis(
      virtualFile,
      parsed.programName || undefined,
      totalBantuanIdr > 0 ? totalBantuanIdr : undefined
    );
  }

  return (
    <div className="space-y-5">
      {/* Upload Dropzone (1 Foto) */}
      {!photoUrl && (
        <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border hover:border-primary/50 bg-muted/30 px-6 py-10 text-center cursor-pointer transition-colors">
          <Camera className="size-9 text-primary mb-2.5" />
          <p className="text-sm font-semibold">
            Klik untuk memilih 1 foto formulir survei kertas
          </p>
          <p className="text-xs text-muted-foreground mt-1 max-w-md">
            Mendukung JPG, PNG, WEBP. Teks dibaca secara lokal via{" "}
            <strong>Tesseract.js</strong> lalu dirapikan oleh{" "}
            <strong>DeepSeek</strong> untuk Anda verifikasi sebelum analisis SROI.
          </p>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/jpg"
            className="hidden"
            disabled={disabled || ocrRunning}
            onChange={handleSelectPhoto}
          />
        </label>
      )}

      {/* Progress Bar saat OCR berjalan */}
      {ocrRunning && (
        <Card className="surface-card rounded-2xl">
          <CardContent className="py-5 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 font-medium">
                <Loader2 className="size-4 animate-spin text-primary" />
                {ocrStatusLabel}
              </span>
              <span className="font-mono text-xs text-muted-foreground">
                {ocrProgress}%
              </span>
            </div>
            <Progress value={ocrProgress} className="h-2" />
          </CardContent>
        </Card>
      )}

      {/* Side-by-Side Photo & Editable Parsed Form */}
      {photoUrl && !ocrRunning && (
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Kiri: Foto Asli */}
          <Card className="surface-card rounded-2xl overflow-hidden lg:col-span-5 lg:sticky lg:top-20">
            <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm">Foto Formulir Asli</CardTitle>
                <CardDescription className="text-xs truncate max-w-[220px]">
                  {photoFile?.name}
                </CardDescription>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => setZoomed((z) => !z)}
                >
                  <ZoomIn className="size-3.5 mr-1" />
                  {zoomed ? "Normal" : "Perbesar"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={handleReset}
                  disabled={disabled}
                >
                  <RotateCcw className="size-3.5 mr-1" />
                  Ganti Foto
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-3 pt-0">
              <div
                className={`rounded-xl border border-border overflow-auto bg-muted/20 ${
                  zoomed ? "max-h-[75vh]" : "max-h-[540px]"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoUrl}
                  alt="Foto formulir survei"
                  className={
                    zoomed
                      ? "w-[160%] max-w-none cursor-zoom-out"
                      : "w-full h-auto object-contain cursor-zoom-in"
                  }
                  onClick={() => setZoomed((z) => !z)}
                />
              </div>
            </CardContent>
          </Card>

          {/* Kanan: Hasil Parsing Editable */}
          <Card className="surface-card rounded-2xl lg:col-span-7">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-primary" />
                    Pratinjau &amp; Koreksi Hasil OCR
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Bandingkan dengan foto di samping, perbaiki angka tulisan
                    tangan jika perlu, lalu jalankan analisis SROI.
                  </CardDescription>
                </div>
                {parsed && (
                  <Badge variant="secondary">{parsed.formType}</Badge>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              {!parsed ? (
                <div className="py-6 text-center space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Parsing JSON belum tersedia. Anda dapat mencoba membaca ulang
                    foto ini.
                  </p>
                  {photoFile && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void runOcrAndParse(photoFile)}
                    >
                      Coba Baca Ulang OCR
                    </Button>
                  )}
                </div>
              ) : (
                <>
                  {parsed.uncertainFields.length > 0 && (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs space-y-1">
                      <p className="font-semibold flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                        <AlertTriangle className="size-3.5 shrink-0" />
                        Periksa Field Berikut (Tulisan Tangan Kurang Jelas):
                      </p>
                      <p className="text-muted-foreground">
                        {parsed.uncertainFields.join(", ")}
                      </p>
                    </div>
                  )}

                  {/* Identitas */}
                  <div className="space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      I. Identitas Responden
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Nama / Usaha</Label>
                        <Input
                          value={parsed.identity.name}
                          onChange={(e) =>
                            updateIdentity("name", e.target.value)
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">No. Responden</Label>
                        <Input
                          value={parsed.identity.respondentCode}
                          onChange={(e) =>
                            updateIdentity("respondentCode", e.target.value)
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Peran</Label>
                        <Input
                          value={parsed.identity.role}
                          onChange={(e) =>
                            updateIdentity("role", e.target.value)
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Tanggal Survei</Label>
                        <Input
                          value={parsed.identity.surveyDate}
                          onChange={(e) =>
                            updateIdentity("surveyDate", e.target.value)
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Desa / Kecamatan</Label>
                        <Input
                          value={parsed.identity.villageDistrict}
                          onChange={(e) =>
                            updateIdentity("villageDistrict", e.target.value)
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Serapan Program</Label>
                        <Input
                          value={parsed.identity.programAbsorption}
                          onChange={(e) =>
                            updateIdentity("programAbsorption", e.target.value)
                          }
                        />
                      </div>
                    </div>
                  </div>

                  {/* Instrumen 1..9 */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        II. Instrumen Dampak &amp; Faktor Koreksi ({parsed.items.length})
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-2.5 py-1">
                          <Switch
                            id="ocr-toggle-bantuan"
                            checked={bantuanEnabled}
                            onCheckedChange={setBantuanEnabled}
                          />
                          <Label
                            htmlFor="ocr-toggle-bantuan"
                            className="text-[11px] font-medium cursor-pointer"
                          >
                            Aspek Khusus: Nilai Bantuan (Pembagi SROI)
                          </Label>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={addNewInstrumentItem}
                        >
                          <Plus className="size-3.5 mr-1" />
                          Tambah Poin Dampak
                        </Button>
                      </div>
                    </div>

                    {bantuanEnabled && (
                      <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-primary">
                              Pilar / Aspek Khusus: Bantuan (Pembagi SROI = PV ÷ Nilai Bantuan)
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              Total nilai bantuan di sini otomatis menggantikan pembagi Investasi saat menjalankan analisis SROI.
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() =>
                              setBantuanItems((prev) => [
                                ...prev,
                                { label: `Komponen Bantuan ${prev.length + 1}`, value: "" },
                              ])
                            }
                          >
                            <Plus className="size-3 mr-1" />
                            Tambah Sub-Bantuan
                          </Button>
                        </div>
                        <div className="space-y-2">
                          {bantuanItems.map((b, bIdx) => (
                            <div
                              key={bIdx}
                              className="grid gap-2 sm:grid-cols-[1fr_180px_auto] items-center"
                            >
                              <Input
                                value={b.label}
                                onChange={(e) =>
                                  setBantuanItems((prev) =>
                                    prev.map((row, idx) =>
                                      idx === bIdx ? { ...row, label: e.target.value } : row
                                    )
                                  )
                                }
                                placeholder="Nama komponen bantuan (mis. Bibit Kopi)"
                                className="h-8 text-xs"
                              />
                              <Input
                                type="number"
                                min={0}
                                value={b.value}
                                onChange={(e) =>
                                  setBantuanItems((prev) =>
                                    prev.map((row, idx) =>
                                      idx === bIdx ? { ...row, value: e.target.value } : row
                                    )
                                  )
                                }
                                placeholder="Nominal (Rp)"
                                className="h-8 text-xs tabular-nums"
                              />
                              {bantuanItems.length > 1 && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="xs"
                                  onClick={() =>
                                    setBantuanItems((prev) =>
                                      prev.filter((_, idx) => idx !== bIdx)
                                    )
                                  }
                                  className="h-8 px-2 text-destructive"
                                  aria-label="Hapus komponen bantuan"
                                >
                                  <Trash2 className="size-3.5" />
                                </Button>
                              )}
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center justify-between border-t border-primary/20 pt-2 text-xs font-semibold">
                          <span>Total Nilai Bantuan (Pembagi SROI)</span>
                          <span className="tabular-nums text-primary">
                            Rp {totalBantuanIdr.toLocaleString("id-ID")}
                          </span>
                        </div>
                      </div>
                    )}
                    <div className="space-y-2.5">
                      {parsed.items.map((item, idx) => (
                        <div
                          key={`${item.no}-${idx}`}
                          className={`rounded-xl border p-3 space-y-2.5 ${
                            item.needsCheck
                              ? "border-amber-500/50 bg-amber-500/5"
                              : "border-border bg-muted/20"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold">
                              {item.no}. {item.pillar} — {item.aspect}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {item.needsCheck && (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] text-amber-700"
                                >
                                  Cek Angka
                                </Badge>
                              )}
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                onClick={() => addMetricToItem(idx)}
                                className="h-6 px-2 text-[11px]"
                              >
                                <Plus className="size-3 mr-1" />
                                Parameter
                              </Button>
                            </div>
                          </div>

                          {item.selectedOption !== undefined && (
                            <div className="space-y-1">
                              <Label className="text-[11px] text-muted-foreground">
                                Pilihan / Centang
                              </Label>
                              <Input
                                className="h-8 text-xs"
                                value={item.selectedOption}
                                onChange={(e) =>
                                  updateSelectedOption(idx, e.target.value)
                                }
                              />
                            </div>
                          )}

                          {item.metrics.length > 0 && (
                            <div className="space-y-2">
                              {item.metrics.map((m, mIdx) => (
                                <div
                                  key={mIdx}
                                  className="grid grid-cols-12 gap-1.5 items-end"
                                >
                                  <div className="col-span-5 space-y-0.5">
                                    <Label className="text-[10px] text-muted-foreground">
                                      Parameter
                                    </Label>
                                    <Input
                                      className="h-8 text-xs"
                                      value={m.label}
                                      onChange={(e) =>
                                        updateMetricField(
                                          idx,
                                          mIdx,
                                          "label",
                                          e.target.value
                                        )
                                      }
                                    />
                                  </div>
                                  <div className="col-span-4 space-y-0.5">
                                    <Label className="text-[10px] text-muted-foreground">
                                      Nilai
                                    </Label>
                                    <Input
                                      className="h-8 text-xs font-mono"
                                      value={m.value}
                                      onChange={(e) => {
                                        updateMetricValue(
                                          idx,
                                          mIdx,
                                          e.target.value
                                        );
                                      }}
                                    />
                                  </div>
                                  <div className="col-span-2 space-y-0.5">
                                    <Label className="text-[10px] text-muted-foreground">
                                      Satuan
                                    </Label>
                                    <Input
                                      className="h-8 text-xs"
                                      value={m.unit}
                                      onChange={(e) =>
                                        updateMetricField(
                                          idx,
                                          mIdx,
                                          "unit",
                                          e.target.value
                                        )
                                      }
                                    />
                                  </div>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label="Hapus parameter"
                                    onClick={() =>
                                      removeMetricFromItem(idx, mIdx)
                                    }
                                    className="col-span-1 h-8"
                                  >
                                    <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                                  </Button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Collapsible Raw OCR Text */}
                  {rawOcrText && (
                    <div className="border-t border-border pt-3">
                      <button
                        type="button"
                        onClick={() => setShowRawText((s) => !s)}
                        className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                      >
                        {showRawText ? (
                          <ChevronUp className="size-3.5" />
                        ) : (
                          <ChevronDown className="size-3.5" />
                        )}
                        Lihat Teks OCR Mentah (Tesseract.js)
                      </button>
                      {showRawText && (
                        <pre className="mt-2 max-h-48 overflow-auto rounded-xl bg-muted p-3 text-[11px] whitespace-pre-wrap font-mono">
                          {rawOcrText}
                        </pre>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
                    <Button
                      type="button"
                      onClick={handleConfirmAndAnalyze}
                      disabled={disabled}
                      className="min-h-[44px]"
                    >
                      <Sparkles className="size-4 mr-2" />
                      Gunakan Data Ini &amp; Analisis SROI
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
