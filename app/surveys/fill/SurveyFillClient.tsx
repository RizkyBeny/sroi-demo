"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Save, Send, Eraser } from "lucide-react";
import { toast } from "sonner";
import { saveSurveyResponseAction } from "@/app/actions/survey";
import { parseCompoundConfig } from "@/app/forms/compoundFieldPresets";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface QuestionDto {
  id: string;
  sectionId: string;
  code: string;
  label: string;
  helpText?: string | null;
  type: string;
  optionsJson?: string | null;
  required: boolean;
  unit: string | null;
}

interface FormOptionDto {
  versionId: string;
  name: string;
  version: number;
  sections: { id: string; title: string; order: number }[];
  questions: QuestionDto[];
}

function SignaturePad({
  label,
  onSave,
}: {
  label: string;
  onSave: (dataUrl: string) => void;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const drawing = React.useRef(false);

  function getPos(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function handleDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    drawing.current = true;
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function handleMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#09090b";
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function handleUp() {
    if (!drawing.current) return;
    drawing.current = false;
    if (canvasRef.current) {
      onSave(canvasRef.current.toDataURL("image/png"));
    }
  }

  function clear() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    onSave("");
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label className="text-xs font-medium">{label}</Label>
        <Button type="button" variant="ghost" size="xs" onClick={clear}>
          <Eraser className="size-3 mr-1" />
          Hapus
        </Button>
      </div>
      <canvas
        ref={canvasRef}
        width={320}
        height={110}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerLeave={handleUp}
        className="w-full h-28 rounded-xl border border-input bg-white touch-none cursor-crosshair"
      />
    </div>
  );
}

export function SurveyFillClient({
  programs,
  waves,
  objects,
  forms,
}: {
  programs: { id: string; name: string }[];
  waves: { id: string; programId: string; name: string }[];
  objects: Array<{
    id: string;
    respondentCode: string;
    name: string;
    groupName: string | null;
    village: string | null;
    regency: string | null;
  }>;
  forms: FormOptionDto[];
}) {
  const router = useRouter();
  const [programId, setProgramId] = React.useState(programs[0]?.id ?? "");
  const [waveId, setWaveId] = React.useState(waves[0]?.id ?? "");
  const [csrObjectId, setCsrObjectId] = React.useState(objects[0]?.id ?? "");
  const [formVersionId, setFormVersionId] = React.useState(
    forms[0]?.versionId ?? ""
  );
  const [answers, setAnswers] = React.useState<Record<string, unknown>>({});
  const [respondentSig, setRespondentSig] = React.useState("");
  const [enumeratorSig, setEnumeratorSig] = React.useState("");
  const [consent, setConsent] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const selectedObj = objects.find((o) => o.id === csrObjectId);
  const selectedForm = forms.find((f) => f.versionId === formVersionId);

  function setAnswer(code: string, value: unknown) {
    setAnswers((prev) => ({ ...prev, [code]: value }));
  }

  async function submitForm(status: "DRAFT" | "SUBMITTED") {
    setSaving(true);
    try {
      const res = await saveSurveyResponseAction({
        programId,
        waveId,
        csrObjectId,
        formVersionId,
        status,
        answers,
        respondentSignature: respondentSig || undefined,
        enumeratorSignature: enumeratorSig || undefined,
        consentAccepted: consent,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        status === "SUBMITTED"
          ? `Survei dikirim (${res.flagsCount} flag QA terdeteksi)`
          : "Draf survei tersimpan"
      );
      router.push("/surveys");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Context Selection & Auto-fill Identity */}
      <Card className="surface-card rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base">Identitas &amp; Penugasan</CardTitle>
          <CardDescription>
            Data profil objek otomatis terisi dari master data (R-SRV-1).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Program</Label>
              <Select value={programId} onValueChange={setProgramId}>
                <SelectTrigger className="h-11 sm:h-9">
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
                <SelectTrigger className="h-11 sm:h-9">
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
            <div className="space-y-1.5">
              <Label>Objek CSR / Responden</Label>
              <Select value={csrObjectId} onValueChange={setCsrObjectId}>
                <SelectTrigger className="h-11 sm:h-9">
                  <SelectValue>
                    {selectedObj
                      ? `${selectedObj.respondentCode} — ${selectedObj.name}`
                      : "Pilih Objek CSR"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {objects.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.respondentCode} — {o.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Formulir Survei</Label>
              <Select value={formVersionId} onValueChange={setFormVersionId}>
                <SelectTrigger className="h-11 sm:h-9">
                  <SelectValue>
                    {selectedForm
                      ? `${selectedForm.name} (v${selectedForm.version})`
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
          </div>

          {selectedObj && (
            <div className="rounded-xl bg-muted/50 p-3 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              <div>
                <span className="text-muted-foreground">No. Responden:</span>
                <p className="font-mono font-medium">
                  {selectedObj.respondentCode}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">Kelompok:</span>
                <p className="font-medium">{selectedObj.groupName || "—"}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Lokasi:</span>
                <p className="font-medium">
                  {[selectedObj.village, selectedObj.regency]
                    .filter(Boolean)
                    .join(", ") || "—"}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dynamic Sections */}
      {selectedForm?.sections.map((sec) => {
        const qs = selectedForm.questions.filter(
          (q) => q.sectionId === sec.id
        );
        if (qs.length === 0) return null;
        return (
          <Card key={sec.id} className="surface-card rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">{sec.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {qs.map((q) => {
                const val = answers[q.code];

                const compound = parseCompoundConfig(q.optionsJson);
                if (
                  compound &&
                  (q.type === "multi_numeric" ||
                    q.type === "before_after" ||
                    q.type === "checkbox_with_inputs")
                ) {
                  const objVal =
                    (val as Record<string, unknown> | undefined) ?? {};
                  const isActive =
                    q.type !== "checkbox_with_inputs" ||
                    Boolean(objVal.selected);
                  return (
                    <div
                      key={q.id}
                      className="space-y-2.5 rounded-xl border border-border p-3.5"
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

                      {q.type === "checkbox_with_inputs" && (
                        <div className="flex flex-wrap items-center gap-4 pt-1">
                          <label className="flex items-center gap-2 text-xs cursor-pointer">
                            <Checkbox
                              checked={!objVal.selected}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setAnswer(q.code, { selected: false });
                                }
                              }}
                            />
                            <span>
                              {compound.zeroOptionLabel || "Tidak ada (Rp 0)"}
                            </span>
                          </label>
                          <label className="flex items-center gap-2 text-xs cursor-pointer font-medium">
                            <Checkbox
                              checked={Boolean(objVal.selected)}
                              onCheckedChange={(checked) =>
                                setAnswer(q.code, {
                                  ...objVal,
                                  selected: Boolean(checked),
                                })
                              }
                            />
                            <span>
                              {compound.activeOptionLabel || "Ya, ada dampak"}
                            </span>
                          </label>
                        </div>
                      )}

                      {isActive && (
                        <div className="grid gap-2.5 sm:grid-cols-2 pt-1">
                          {compound.subFields.map((sf) => (
                            <div key={sf.key} className="space-y-1">
                              <Label className="text-xs text-muted-foreground">
                                {sf.label} {sf.unit ? `(${sf.unit})` : ""}
                              </Label>
                              <Input
                                type={sf.inputType === "text" ? "text" : "number"}
                                step="any"
                                className="h-10 text-sm"
                                placeholder={sf.unit || sf.label}
                                value={String(objVal[sf.key] ?? "")}
                                onChange={(e) =>
                                  setAnswer(q.code, {
                                    ...objVal,
                                    selected:
                                      q.type === "checkbox_with_inputs"
                                        ? true
                                        : objVal.selected,
                                    [sf.key]:
                                      sf.inputType === "text"
                                        ? e.target.value
                                        : e.target.value === ""
                                          ? ""
                                          : Number(e.target.value),
                                  })
                                }
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }

                if (q.type === "conditional_checkbox_currency") {
                  const objVal = (val as {
                    selected?: boolean;
                    amount?: number;
                  }) ?? { selected: false, amount: 0 };
                  return (
                    <div
                      key={q.id}
                      className="space-y-2 rounded-xl border border-border p-3"
                    >
                      <Label className="text-sm font-medium">{q.label}</Label>
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id={q.code}
                          checked={Boolean(objVal.selected)}
                          onCheckedChange={(checked) =>
                            setAnswer(q.code, {
                              selected: Boolean(checked),
                              amount: checked ? objVal.amount ?? 0 : 0,
                            })
                          }
                        />
                        <Label htmlFor={q.code} className="text-xs">
                          Ya, ada dampak pengurangan/pergeseran pendapatan
                        </Label>
                      </div>
                      {objVal.selected && (
                        <Input
                          type="number"
                          min={0}
                          placeholder="Nominal Rp/tahun"
                          className="h-11 sm:h-9 text-base sm:text-sm"
                          value={objVal.amount ?? ""}
                          onChange={(e) =>
                            setAnswer(q.code, {
                              selected: true,
                              amount: Number(e.target.value),
                            })
                          }
                        />
                      )}
                    </div>
                  );
                }

                return (
                  <div key={q.id} className="space-y-1.5">
                    <Label htmlFor={q.code} className="text-sm">
                      {q.label}
                      {q.required && (
                        <span className="text-destructive ml-1">*</span>
                      )}
                      {q.unit && (
                        <span className="text-xs text-muted-foreground ml-1.5">
                          ({q.unit})
                        </span>
                      )}
                    </Label>
                    <Input
                      id={q.code}
                      type={
                        q.type === "text"
                          ? "text"
                          : q.type === "date"
                          ? "date"
                          : "number"
                      }
                      min={q.type === "percent" ? 0 : undefined}
                      max={q.type === "percent" ? 100 : undefined}
                      step="any"
                      className="h-11 sm:h-9 text-base sm:text-sm"
                      placeholder={
                        q.type === "zero_option"
                          ? "Isi 0 jika tidak ada (Rp 0)"
                          : undefined
                      }
                      value={(val as string | number) ?? ""}
                      onChange={(e) =>
                        setAnswer(
                          q.code,
                          q.type === "text" || q.type === "date"
                            ? e.target.value
                            : e.target.value === ""
                            ? ""
                            : Number(e.target.value)
                        )
                      }
                    />
                  </div>
                );
              })}
            </CardContent>
          </Card>
        );
      })}

      {/* Signatures & UU PDP Consent */}
      <Card className="surface-card rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base">
            Pengesahan &amp; Persetujuan Responden (UU PDP)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <SignaturePad
              label="Tanda Tangan Responden"
              onSave={setRespondentSig}
            />
            <SignaturePad
              label="Tanda Tangan Enumerator"
              onSave={setEnumeratorSig}
            />
          </div>

          <div className="flex items-start gap-2.5 rounded-xl bg-muted/50 p-3">
            <Checkbox
              id="consent"
              checked={consent}
              onCheckedChange={(v) => setConsent(Boolean(v))}
              className="mt-0.5"
            />
            <Label htmlFor="consent" className="text-xs leading-relaxed">
              Responden menyatakan setuju datanya dikumpulkan dan diolah secara
              agregat untuk keperluan evaluasi dampak sosial (SROI) sesuai
              ketentuan perlindungan data pribadi.
            </Label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => submitForm("DRAFT")}
            >
              <Save className="size-4 mr-1.5" />
              Simpan Draf
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={() => submitForm("SUBMITTED")}
            >
              <Send className="size-4 mr-1.5" />
              {saving ? "Mengirim..." : "Submit untuk Verifikasi"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
