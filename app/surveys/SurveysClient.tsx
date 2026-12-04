"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import {
  ClipboardPlus,
  Download,
  Upload,
  RotateCcw,
  FileSpreadsheet,
  AlertTriangle,
  CircleX,
  CircleCheck,
} from "lucide-react";
import { toast } from "sonner";
import {
  bulkImportSurveysAction,
  rollbackImportBatchAction,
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
import { formatDateTimeID } from "@/lib/formatters";
import { checkSurveyImport } from "@/app/lib/surveyImportCheck";

interface SurveyRow {
  id: string;
  objectName: string;
  respondentCode: string;
  formName: string;
  waveName: string;
  status: string;
  flagsCount: number;
  updatedAt: string;
}

interface FormOption {
  versionId: string;
  name: string;
  version: number;
  questionCodes: string[];
}

export function SurveysClient({
  responses,
  programs,
  waves,
  forms,
  batches,
  canImport,
  objectCodes,
}: {
  responses: SurveyRow[];
  programs: { id: string; name: string }[];
  waves: { id: string; programId: string; name: string }[];
  forms: FormOption[];
  batches: Array<{
    id: string;
    fileName: string;
    validRows: number;
    errorRows: number;
    status: string;
    createdAt: string;
  }>;
  canImport: boolean;
  objectCodes: string[];
}) {
  const router = useRouter();
  const [importOpen, setImportOpen] = React.useState(false);
  const [programId, setProgramId] = React.useState(programs[0]?.id ?? "");
  const [waveId, setWaveId] = React.useState(waves[0]?.id ?? "");
  const [formVersionId, setFormVersionId] = React.useState(
    forms[0]?.versionId ?? ""
  );
  const [fileName, setFileName] = React.useState("");
  const [parsedRows, setParsedRows] = React.useState<
    Array<{ respondentCode: string; answers: Record<string, unknown> }>
  >([]);
  const [importing, setImporting] = React.useState(false);
  const [fileMeta, setFileMeta] = React.useState<{
    sheetName: string;
    headers: string[];
  } | null>(null);

  const selectedForm = forms.find((f) => f.versionId === formVersionId);
  const registeredCodes = React.useMemo(
    () => new Set(objectCodes.map((c) => c.toUpperCase())),
    [objectCodes]
  );
  const check = React.useMemo(
    () =>
      fileMeta
        ? checkSurveyImport({
            sheetName: fileMeta.sheetName,
            headers: fileMeta.headers,
            rows: parsedRows,
            selectedForm,
            forms,
            registeredCodes,
          })
        : null,
    [fileMeta, parsedRows, selectedForm, forms, registeredCodes]
  );

  function handleDownloadTemplate() {
    if (!selectedForm) return;
    const sampleRow: Record<string, unknown> = {
      respondentCode: "PTN-001",
    };
    for (const code of selectedForm.questionCodes) {
      sampleRow[code] = 0;
    }
    const ws = XLSX.utils.json_to_sheet([sampleRow]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Survei");
    XLSX.writeFile(
      wb,
      `template-${selectedForm.name.toLowerCase().replace(/\s+/g, "-")}-v${
        selectedForm.version
      }.xlsx`
    );
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf);
    const sheetName = wb.SheetNames[0] ?? "";
    const sheet = wb.Sheets[sheetName];
    const headerRow =
      XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 })[0] ?? [];
    setFileMeta({
      sheetName,
      headers: headerRow.map((h) => String(h ?? "").trim()).filter(Boolean),
    });
    const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
    const rows = raw.map((r) => {
      const { respondentCode, ...rest } = r;
      return {
        respondentCode: String(respondentCode ?? "").trim(),
        answers: rest,
      };
    });
    setParsedRows(rows);
  }

  async function handleCommitImport() {
    if (parsedRows.length === 0) return;
    setImporting(true);
    try {
      const res = await bulkImportSurveysAction({
        programId,
        waveId,
        formVersionId,
        fileName,
        rows: parsedRows,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Import selesai: ${res.validRows} valid, ${res.errorRows} error.`
      );
      setImportOpen(false);
      setParsedRows([]);
      setFileMeta(null);
      router.refresh();
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href="/surveys/fill">
            <Button size="sm">
              <ClipboardPlus className="size-4 mr-1.5" />
              Isi Formulir Digital
            </Button>
          </Link>
          {canImport && (
            <Dialog open={importOpen} onOpenChange={setImportOpen}>
              <DialogTrigger
                render={
                  <Button variant="outline" size="sm">
                    <Upload className="size-4 mr-1.5" />
                    Upload Excel/CSV
                  </Button>
                }
              />
              <DialogContent className="sm:max-w-xl">
                <DialogHeader>
                  <DialogTitle>Upload Hasil Survei (Excel/CSV)</DialogTitle>
                  <DialogDescription>
                    Template Excel otomatis disesuaikan dengan versi form yang
                    dipilih (R-IMP-1).
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Program</Label>
                      <Select value={programId} onValueChange={setProgramId}>
                        <SelectTrigger>
                          <SelectValue>
                            {programs.find((p) => p.id === programId)?.name ??
                              "Pilih Program"}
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
                      <Label>Gelombang (Wave)</Label>
                      <Select value={waveId} onValueChange={setWaveId}>
                        <SelectTrigger>
                          <SelectValue>
                            {waves.find((w) => w.id === waveId)?.name ??
                              "Pilih Gelombang"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {waves
                            .filter((w) => w.programId === programId)
                            .map((w) => (
                              <SelectItem key={w.id} value={w.id}>
                                {w.name}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label>Versi Form</Label>
                      <Select
                        value={formVersionId}
                        onValueChange={setFormVersionId}
                      >
                        <SelectTrigger>
                          <SelectValue>
                            {selectedForm
                              ? `${selectedForm.name} (v${selectedForm.version})`
                              : "Pilih Versi Form"}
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
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-muted/50 p-3">
                    <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <FileSpreadsheet className="size-4 text-primary" />
                      Unduh template kolom sesuai versi form
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={handleDownloadTemplate}
                    >
                      <Download className="size-3.5 mr-1" />
                      Template .xlsx
                    </Button>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="srv-file">Pilih File (.xlsx / .csv)</Label>
                    <Input
                      id="srv-file"
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleFileChange}
                    />
                  </div>

                  {check && (
                    <div className="space-y-2">
                      {check.issues.map((issue, idx) => (
                        <div
                          key={idx}
                          className={
                            issue.level === "error"
                              ? "flex gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive"
                              : "flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-400"
                          }
                        >
                          {issue.level === "error" ? (
                            <CircleX className="size-4 shrink-0" />
                          ) : (
                            <AlertTriangle className="size-4 shrink-0" />
                          )}
                          <span>{issue.message}</span>
                        </div>
                      ))}
                      {check.canCommit && (
                        <p className="flex items-center gap-1.5 text-xs text-primary font-medium">
                          <CircleCheck className="size-4" />
                          {check.importableRows} dari {parsedRows.length} baris
                          siap diimpor dari {fileName} (
                          {check.matchedQuestionCodes.length} kolom pertanyaan
                          cocok).
                        </p>
                      )}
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
                    disabled={importing || !check?.canCommit}
                    onClick={handleCommitImport}
                  >
                    {importing ? "Mengimpor..." : "Commit Import"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {/* Responses Table */}
      <Card className="surface-card rounded-2xl overflow-hidden">
        <CardHeader>
          <CardTitle className="text-base">Daftar Respons Survei</CardTitle>
          <CardDescription>
            Seluruh isian formulir digital dan hasil import batch.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Objek CSR</TableHead>
                <TableHead>Formulir</TableHead>
                <TableHead>Gelombang</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Flag QA</TableHead>
                <TableHead>Diperbarui</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {responses.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <div className="font-medium">{r.objectName}</div>
                    <div className="font-mono text-xs text-muted-foreground">
                      {r.respondentCode}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">{r.formName}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {r.waveName}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        r.status === "VERIFIED"
                          ? "default"
                          : r.status === "REJECTED"
                          ? "destructive"
                          : "secondary"
                      }
                    >
                      {r.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {r.flagsCount > 0 ? (
                      <Badge variant="destructive">{r.flagsCount} flag</Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Bersih
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTimeID(r.updatedAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Import Batch History */}
      {batches.length > 0 && (
        <Card className="surface-card rounded-2xl">
          <CardHeader>
            <CardTitle className="text-base">Riwayat Import Batch</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {batches.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-xl border border-border p-3 text-sm"
              >
                <div>
                  <p className="font-medium">{b.fileName}</p>
                  <p className="text-xs text-muted-foreground">
                    {b.validRows} valid • {b.errorRows} error •{" "}
                    {formatDateTimeID(b.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{b.status}</Badge>
                  {b.status === "COMPLETED" && canImport && (
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={async () => {
                        const res = await rollbackImportBatchAction(b.id);
                        if (!res.ok) toast.error(res.error);
                        else {
                          toast.success("Batch berhasil di-rollback");
                          router.refresh();
                        }
                      }}
                    >
                      <RotateCcw className="size-3.5 mr-1" />
                      Rollback
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
