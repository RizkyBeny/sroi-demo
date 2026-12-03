"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import {
  CheckCircle2,
  Circle,
  Clock,
  FileSpreadsheet,
  FileUp,
  PencilLine,
  AlertTriangle,
  Check,
  X,
  Download,
  Send,
  Save,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  reviewSurveyResponseAction,
  saveSurveyResponseAction,
} from "@/app/actions/survey";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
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
import {
  formatDateTimeID,
  formatIDR,
  formatIDRCompact,
  formatSroiRatio,
} from "@/lib/formatters";

export interface TrackerQuestion {
  id: string;
  sectionId: string;
  code: string;
  label: string;
  type: string;
  required: boolean;
  unit: string | null;
}

export interface TrackerFormVersion {
  versionId: string;
  name: string;
  version: number;
  sections: { id: string; title: string; order: number }[];
  questions: TrackerQuestion[];
}

export interface TrackerWaveItem {
  waveId: string;
  waveName: string;
  programId: string;
  programName: string;
  response: {
    id: string;
    status: string;
    formVersionId: string;
    formName: string;
    answers: Record<string, unknown>;
    flags: Array<{ code: string; severity: string; message: string }>;
    consentAccepted: boolean;
    updatedAt: string;
    sroiBreakdown?: {
      grossBenefitAnnual: number;
      netBenefitAnnual: number;
      pvBenefit: number;
      investment: number;
      sroiRatio: number | null;
    };
  } | null;
}

interface ParsedFieldMatch {
  code: string;
  label: string;
  type: string;
  rawText: string | null;
  parsedValue: unknown;
  matched: boolean;
}

const STEPS = [
  { key: "NONE", label: "Belum Diisi" },
  { key: "DRAFT", label: "Draft" },
  { key: "SUBMITTED", label: "Menunggu QA" },
  { key: "VERIFIED", label: "Terverifikasi" },
];

function getStepIndex(status?: string): number {
  if (!status) return 0;
  if (status === "DRAFT" || status === "REJECTED") return 1;
  if (status === "SUBMITTED") return 2;
  if (status === "VERIFIED") return 3;
  return 0;
}

export function ObjectSurveyTracker({
  csrObjectId,
  respondentCode,
  objectName,
  waves,
  forms,
  canFill,
  canReview,
}: {
  csrObjectId: string;
  respondentCode: string;
  objectName: string;
  waves: TrackerWaveItem[];
  forms: TrackerFormVersion[];
  canFill: boolean;
  canReview: boolean;
}) {
  const router = useRouter();

  // Manual Fill Dialog State
  const [manualOpen, setManualOpen] = React.useState(false);
  const [activeWave, setActiveWave] = React.useState<TrackerWaveItem | null>(
    null
  );
  const [selectedFormId, setSelectedFormId] = React.useState(
    forms[0]?.versionId ?? ""
  );
  const [answers, setAnswers] = React.useState<Record<string, unknown>>({});
  const [consent, setConsent] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  // Document Upload & Parsing Dialog State
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [parsing, setParsing] = React.useState(false);
  const [parsePreview, setParsePreview] = React.useState<{
    fileType: string;
    matchedCount: number;
    totalQuestions: number;
    warnings: string[];
    fieldMatches: ParsedFieldMatch[];
  } | null>(null);
  const [parsedAnswers, setParsedAnswers] = React.useState<
    Record<string, unknown>
  >({});

  // Inline QA State
  const [qaReason, setQaReason] = React.useState<Record<string, string>>({});
  const [qaBusyId, setQaBusyId] = React.useState<string | null>(null);

  const activeForm =
    forms.find((f) => f.versionId === selectedFormId) ?? forms[0];

  function openManualDialog(wave: TrackerWaveItem) {
    setActiveWave(wave);
    setSelectedFormId(
      wave.response?.formVersionId ?? forms[0]?.versionId ?? ""
    );
    setAnswers(wave.response?.answers ?? {});
    setConsent(wave.response?.consentAccepted ?? true);
    setManualOpen(true);
  }

  function openUploadDialog(wave: TrackerWaveItem) {
    setActiveWave(wave);
    setSelectedFormId(
      wave.response?.formVersionId ?? forms[0]?.versionId ?? ""
    );
    setParsePreview(null);
    setParsedAnswers({});
    setConsent(true);
    setUploadOpen(true);
  }

  async function handleSaveResponse(
    status: "DRAFT" | "SUBMITTED",
    payloadAnswers: Record<string, unknown>
  ) {
    if (!activeWave || !activeForm) return;
    setSaving(true);
    try {
      const res = await saveSurveyResponseAction({
        responseId: activeWave.response?.id,
        programId: activeWave.programId,
        waveId: activeWave.waveId,
        csrObjectId,
        formVersionId: activeForm.versionId,
        status,
        answers: payloadAnswers,
        consentAccepted: consent,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        status === "SUBMITTED"
          ? `Survei dikirim untuk verifikasi (${res.flagsCount} flag QA)`
          : "Draf survei tersimpan"
      );
      setManualOpen(false);
      setUploadOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  function handleDownloadExcelTemplate() {
    if (!activeForm) return;
    const rows = activeForm.questions.map((q) => ({
      Kode: q.code,
      Pertanyaan: q.label,
      Satuan: q.unit ?? "",
      Jawaban: "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Survei");
    XLSX.writeFile(
      wb,
      `survei-${respondentCode.toLowerCase()}-v${activeForm.version}.xlsx`
    );
  }

  async function handleDocumentSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !activeForm) return;
    setParsing(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("formVersionId", activeForm.versionId);

      const res = await fetch("/api/surveys/parse-document", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Gagal mem-parsing dokumen");
        return;
      }
      setParsePreview({
        fileType: data.fileType,
        matchedCount: data.matchedCount,
        totalQuestions: data.totalQuestions,
        warnings: data.warnings ?? [],
        fieldMatches: data.fieldMatches ?? [],
      });
      setParsedAnswers(data.matchedAnswers ?? {});
      toast.success(
        `Dokumen di-parsing: ${data.matchedCount}/${data.totalQuestions} field cocok`
      );
    } catch {
      toast.error("Terjadi kesalahan saat mem-parsing dokumen.");
    } finally {
      setParsing(false);
    }
  }

  async function handleQaAction(
    responseId: string,
    action: "VERIFY" | "REJECT"
  ) {
    setQaBusyId(responseId);
    try {
      const res = await reviewSurveyResponseAction({
        responseId,
        action,
        reason: qaReason[responseId],
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        action === "VERIFY"
          ? "Survei terverifikasi & SROI dihitung ulang!"
          : "Survei ditolak"
      );
      router.refresh();
    } finally {
      setQaBusyId(null);
    }
  }

  return (
    <Card className="surface-card rounded-2xl">
      <CardHeader>
        <CardTitle className="text-base">
          Tracking Progress Survei &amp; Verifikasi Dampak
        </CardTitle>
        <CardDescription>
          Pantau kelengkapan survei per gelombang, isi manual atau unggah
          dokumen (.xlsx/.csv/.docx) untuk di-parsing, dan lakukan verifikasi QA.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {waves.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            Objek ini belum terhubung ke program atau gelombang survei aktif.
          </p>
        ) : (
          waves.map((w) => {
            const resp = w.response;
            const stepIdx = getStepIndex(resp?.status);
            const matchedForm =
              forms.find((f) => f.versionId === resp?.formVersionId) ??
              forms[0];
            const totalQs = matchedForm?.questions.length ?? 0;
            const answeredQs = resp
              ? Object.values(resp.answers).filter(
                  (v) => v !== undefined && v !== null && v !== ""
                ).length
              : 0;
            const completionPct =
              totalQs > 0 ? Math.round((answeredQs / totalQs) * 100) : 0;

            return (
              <div
                key={w.waveId}
                className="rounded-xl border border-border bg-muted/20 p-4 space-y-4"
              >
                {/* Wave Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">
                        {w.waveName}
                      </span>
                      <Badge
                        variant={
                          resp?.status === "VERIFIED"
                            ? "default"
                            : resp?.status === "REJECTED"
                            ? "destructive"
                            : "secondary"
                        }
                      >
                        {resp?.status ?? "BELUM DIISI"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {w.programName}
                      {resp &&
                        ` • ${resp.formName} • Diperbarui ${formatDateTimeID(
                          resp.updatedAt
                        )}`}
                    </p>
                  </div>

                  {canFill && resp?.status !== "VERIFIED" && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openManualDialog(w)}
                      >
                        <PencilLine className="size-3.5 mr-1.5" />
                        {resp ? "Edit / Lanjutkan" : "Isi Manual"}
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => openUploadDialog(w)}
                      >
                        <FileUp className="size-3.5 mr-1.5" />
                        Upload &amp; Parsing
                      </Button>
                    </div>
                  )}
                </div>

                {/* 4-Step Visual Progress Stepper */}
                <div className="grid grid-cols-4 gap-2">
                  {STEPS.map((st, idx) => {
                    const done = idx <= stepIdx;
                    const isRejected =
                      resp?.status === "REJECTED" && idx === 1;
                    return (
                      <div key={st.key} className="space-y-1.5">
                        <div
                          className={cn(
                            "h-1.5 rounded-full transition-colors",
                            isRejected
                              ? "bg-destructive"
                              : done
                              ? "bg-primary"
                              : "bg-muted"
                          )}
                        />
                        <div className="flex items-center gap-1 text-[11px]">
                          {done ? (
                            <CheckCircle2
                              className={cn(
                                "size-3.5 shrink-0",
                                isRejected ? "text-destructive" : "text-primary"
                              )}
                            />
                          ) : (
                            <Circle className="size-3.5 shrink-0 text-muted-foreground" />
                          )}
                          <span
                            className={cn(
                              "truncate",
                              done
                                ? "font-medium text-foreground"
                                : "text-muted-foreground"
                            )}
                          >
                            {isRejected ? "Ditolak" : st.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Completion Bar */}
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-muted-foreground whitespace-nowrap">
                    Kelengkapan: {answeredQs}/{totalQs} field ({completionPct}%)
                  </span>
                  <Progress value={completionPct} className="h-1.5 flex-1" />
                </div>

                {/* Active QA Flags */}
                {resp && resp.flags.length > 0 && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 space-y-1">
                    {resp.flags.map((f, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300"
                      >
                        <AlertTriangle className="size-3.5 shrink-0" />
                        <span>{f.message}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Individual SROI Contribution */}
                {resp?.sroiBreakdown && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl bg-card border border-border p-3 text-xs">
                    <div>
                      <span className="text-muted-foreground">
                        Manfaat Bruto/thn
                      </span>
                      <p className="font-semibold tabular-nums mt-0.5">
                        {formatIDRCompact(resp.sroiBreakdown.grossBenefitAnnual)}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">
                        Manfaat Bersih/thn
                      </span>
                      <p className="font-semibold tabular-nums mt-0.5">
                        {formatIDRCompact(resp.sroiBreakdown.netBenefitAnnual)}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">
                        PV Manfaat Total
                      </span>
                      <p className="font-semibold tabular-nums text-primary mt-0.5">
                        {formatIDRCompact(resp.sroiBreakdown.pvBenefit)}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">
                        Rasio SROI Objek
                      </span>
                      <p className="font-bold tabular-nums text-primary mt-0.5">
                        {formatSroiRatio(
                          resp.sroiBreakdown.sroiRatio,
                          resp.sroiBreakdown.investment
                        )}
                      </p>
                    </div>
                  </div>
                )}

                {/* Inline QA Verification Bar */}
                {canReview && resp?.status === "SUBMITTED" && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-border">
                    <Input
                      placeholder="Catatan verifikator (wajib jika menolak)"
                      value={qaReason[resp.id] ?? ""}
                      onChange={(e) =>
                        setQaReason((r) => ({ ...r, [resp.id]: e.target.value }))
                      }
                      className="flex-1 bg-background"
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={qaBusyId === resp.id}
                        onClick={() => handleQaAction(resp.id, "REJECT")}
                      >
                        <X className="size-4 mr-1" />
                        Tolak
                      </Button>
                      <Button
                        size="sm"
                        disabled={qaBusyId === resp.id}
                        onClick={() => handleQaAction(resp.id, "VERIFY")}
                      >
                        <Check className="size-4 mr-1" />
                        Verifikasi &amp; Hitung SROI
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}

        {/* Dialog 1: Isi Manual */}
        <Dialog open={manualOpen} onOpenChange={setManualOpen}>
          <DialogContent className="sm:max-w-2xl max-h-[85vh]">
            <DialogHeader>
              <DialogTitle>
                Isi Survei Manual — {objectName} ({respondentCode})
              </DialogTitle>
              <DialogDescription>
                {activeWave?.waveName} • Simpan sebagai Draft atau langsung
                Submit untuk verifikasi QA.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-1">
              <div className="space-y-1.5">
                <Label>Formulir Survei</Label>
                <Select
                  value={selectedFormId}
                  onValueChange={setSelectedFormId}
                >
                  <SelectTrigger>
                    <SelectValue>
                      {activeForm
                        ? `${activeForm.name} (v${activeForm.version})`
                        : "Pilih Formulir"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {forms.map((f) => (
                      <SelectItem key={f.versionId} value={f.versionId}>
                        {f.name} (v{f.version})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {activeForm?.sections.map((sec) => {
                const qs = activeForm.questions.filter(
                  (q) => q.sectionId === sec.id
                );
                if (qs.length === 0) return null;
                return (
                  <div key={sec.id} className="space-y-3 pt-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-1">
                      {sec.title}
                    </h4>
                    {qs.map((q) => {
                      const val = answers[q.code];
                      if (q.type === "conditional_checkbox_currency") {
                        const objVal = (val as {
                          selected?: boolean;
                          amount?: number;
                        }) ?? { selected: false, amount: 0 };
                        return (
                          <div
                            key={q.id}
                            className="space-y-2 rounded-lg border border-border p-3"
                          >
                            <Label className="text-xs font-medium">
                              {q.label}
                            </Label>
                            <div className="flex items-center gap-2">
                              <Checkbox
                                id={`m-${q.code}`}
                                checked={Boolean(objVal.selected)}
                                onCheckedChange={(checked) =>
                                  setAnswers((a) => ({
                                    ...a,
                                    [q.code]: {
                                      selected: Boolean(checked),
                                      amount: checked ? objVal.amount ?? 0 : 0,
                                    },
                                  }))
                                }
                              />
                              <Label htmlFor={`m-${q.code}`} className="text-xs">
                                Ya, ada dampak pengurangan/pergeseran
                              </Label>
                            </div>
                            {objVal.selected && (
                              <Input
                                type="number"
                                min={0}
                                placeholder="Nominal Rp/tahun"
                                value={objVal.amount ?? ""}
                                onChange={(e) =>
                                  setAnswers((a) => ({
                                    ...a,
                                    [q.code]: {
                                      selected: true,
                                      amount: Number(e.target.value),
                                    },
                                  }))
                                }
                              />
                            )}
                          </div>
                        );
                      }

                      return (
                        <div key={q.id} className="space-y-1">
                          <Label htmlFor={`m-${q.code}`} className="text-xs">
                            {q.label}
                            {q.required && (
                              <span className="text-destructive ml-1">*</span>
                            )}
                            {q.unit && (
                              <span className="text-muted-foreground ml-1">
                                ({q.unit})
                              </span>
                            )}
                          </Label>
                          <Input
                            id={`m-${q.code}`}
                            type={
                              q.type === "text"
                                ? "text"
                                : q.type === "date"
                                ? "date"
                                : "number"
                            }
                            step="any"
                            value={(val as string | number) ?? ""}
                            onChange={(e) =>
                              setAnswers((a) => ({
                                ...a,
                                [q.code]:
                                  q.type === "text" || q.type === "date"
                                    ? e.target.value
                                    : e.target.value === ""
                                    ? ""
                                    : Number(e.target.value),
                              }))
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              <div className="flex items-start gap-2 rounded-lg bg-muted/50 p-3">
                <Checkbox
                  id="manual-consent"
                  checked={consent}
                  onCheckedChange={(v) => setConsent(Boolean(v))}
                />
                <Label
                  htmlFor="manual-consent"
                  className="text-xs leading-relaxed"
                >
                  Responden menyetujui pengolahan data survei untuk evaluasi
                  SROI (UU PDP).
                </Label>
              </div>
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                disabled={saving}
                onClick={() => handleSaveResponse("DRAFT", answers)}
              >
                <Save className="size-4 mr-1.5" />
                Simpan Draf
              </Button>
              <Button
                disabled={saving}
                onClick={() => handleSaveResponse("SUBMITTED", answers)}
              >
                <Send className="size-4 mr-1.5" />
                {saving ? "Menyimpan..." : "Submit untuk Verifikasi"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Dialog 2: Upload & Parsing Dokumen (.xlsx, .csv, .docx) */}
        <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
          <DialogContent className="sm:max-w-3xl max-h-[85vh]">
            <DialogHeader>
              <DialogTitle>
                Upload &amp; Parsing Dokumen Survei — {objectName}
              </DialogTitle>
              <DialogDescription>
                Unggah dokumen Excel (.xlsx), CSV (.csv), atau Word (.docx).
                Sistem otomatis memetakan isi dokumen ke pertanyaan form untuk
                Anda pratinjau sebelum disimpan.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-1">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Formulir Target</Label>
                  <Select
                    value={selectedFormId}
                    onValueChange={setSelectedFormId}
                  >
                    <SelectTrigger>
                      <SelectValue>
                        {activeForm
                          ? `${activeForm.name} (v${activeForm.version})`
                          : "Pilih Formulir"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {forms.map((f) => (
                        <SelectItem key={f.versionId} value={f.versionId}>
                          {f.name} (v{f.version})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={handleDownloadExcelTemplate}
                  >
                    <Download className="size-4 mr-1.5" />
                    Unduh Template Excel (.xlsx)
                  </Button>
                </div>
              </div>

              <div className="rounded-xl border border-dashed border-border p-4 bg-muted/20 space-y-2">
                <Label
                  htmlFor="doc-upload"
                  className="text-xs font-medium flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="size-4 text-primary" />
                  Pilih Dokumen (.xlsx, .csv, atau .docx)
                </Label>
                <Input
                  id="doc-upload"
                  type="file"
                  accept=".xlsx,.xls,.csv,.docx"
                  onChange={handleDocumentSelect}
                  disabled={parsing}
                />
                {parsing && (
                  <p className="text-xs text-primary flex items-center gap-1.5">
                    <Clock className="size-3.5 animate-spin" />
                    Sedang mem-parsing dokumen...
                  </p>
                )}
              </div>

              {parsePreview && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">
                      Hasil Parsing ({parsePreview.fileType.toUpperCase()}):{" "}
                      <strong className="text-primary">
                        {parsePreview.matchedCount} /{" "}
                        {parsePreview.totalQuestions}
                      </strong>{" "}
                      field berhasil dipetakan
                    </span>
                  </div>

                  {parsePreview.warnings.length > 0 && (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-300 space-y-1">
                      {parsePreview.warnings.map((w, i) => (
                        <p key={i}>• {w}</p>
                      ))}
                    </div>
                  )}

                  <div className="rounded-xl border border-border overflow-hidden max-h-64 overflow-y-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Pertanyaan</TableHead>
                          <TableHead>Teks Dokumen</TableHead>
                          <TableHead>Nilai Ter-parsing (Dapat Diedit)</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {parsePreview.fieldMatches.map((fm) => {
                          const currentVal = parsedAnswers[fm.code];
                          const displayInput =
                            typeof currentVal === "object" && currentVal !== null
                              ? (currentVal as { amount?: number }).amount ?? 0
                              : currentVal ?? "";
                          return (
                            <TableRow key={fm.code}>
                              <TableCell className="text-xs max-w-[200px]">
                                <div className="font-medium line-clamp-2">
                                  {fm.label}
                                </div>
                                <span className="font-mono text-[10px] text-muted-foreground">
                                  {fm.code}
                                </span>
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground">
                                {fm.rawText ?? "—"}
                              </TableCell>
                              <TableCell>
                                <Input
                                  className="h-8 text-xs tabular-nums w-36"
                                  type={
                                    fm.type === "text" || fm.type === "date"
                                      ? "text"
                                      : "number"
                                  }
                                  value={String(displayInput)}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    setParsedAnswers((prev) => ({
                                      ...prev,
                                      [fm.code]:
                                        fm.type ===
                                        "conditional_checkbox_currency"
                                          ? {
                                              selected: Number(raw) > 0,
                                              amount: Number(raw),
                                            }
                                          : fm.type === "text" ||
                                            fm.type === "date"
                                          ? raw
                                          : raw === ""
                                          ? undefined
                                          : Number(raw),
                                    }));
                                  }}
                                />
                              </TableCell>
                              <TableCell>
                                {fm.matched ? (
                                  <Badge variant="default" className="text-[10px]">
                                    Cocok
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-[10px]">
                                    Kosong
                                  </Badge>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                disabled={saving || !parsePreview}
                onClick={() => handleSaveResponse("DRAFT", parsedAnswers)}
              >
                <Save className="size-4 mr-1.5" />
                Simpan Draf
              </Button>
              <Button
                disabled={saving || !parsePreview}
                onClick={() => handleSaveResponse("SUBMITTED", parsedAnswers)}
              >
                <Send className="size-4 mr-1.5" />
                {saving ? "Menyimpan..." : "Submit untuk Verifikasi"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
