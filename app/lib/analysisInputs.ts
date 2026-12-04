import { applyAdjustmentOverrides, type AdjustmentOverrides, type FormulationSpec } from "@/app/lib/aiSroiExecutor";
import type { AnalysisInputs } from "@/app/lib/deepseekSroi";

/**
 * Input analis dari form unggah: total penerima manfaat (populasi) dan nilai koreksi
 * manual (Deadweight, Attribution, Displacement, Drop-off). Field kosong = "Otomatis"
 * (memakai nilai dari survei/AI).
 */

const FIELDS = {
  deadweightPct: "Deadweight",
  attributionPct: "Attribution",
  dropOffPct: "Drop-off",
} as const;

function readNumber(formData: FormData, key: string): number | undefined | "invalid" {
  const raw = String(formData.get(key) ?? "").trim().replace(",", ".");
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : "invalid";
}

export function parseAnalysisInputs(formData: FormData): { inputs: AnalysisInputs } | { error: string } {
  const pop = readNumber(formData, "beneficiaryPopulation");
  if (pop === "invalid" || (pop !== undefined && (pop < 1 || !Number.isInteger(pop)))) {
    return { error: "Total Penerima Manfaat harus bilangan bulat ≥ 1." };
  }
  const resp = readNumber(formData, "respondentCount");
  if (resp === "invalid" || (resp !== undefined && (resp < 1 || !Number.isInteger(resp)))) {
    return { error: "Total Responden yang Disurvei harus bilangan bulat ≥ 1." };
  }
  if (pop !== undefined && resp !== undefined && resp > pop) {
    return { error: "Total Responden yang Disurvei tidak boleh melebihi Total Penerima Manfaat." };
  }
  const items = parseInvestmentItems(String(formData.get("investmentItems") ?? ""));
  if (items === "invalid") return { error: "Komponen Nilai Total Investasi tidak valid." };

  const overrides: AdjustmentOverrides = {};
  for (const [key, label] of Object.entries(FIELDS)) {
    const v = readNumber(formData, key);
    if (v === undefined) continue;
    if (v === "invalid" || v < 0 || v > 100) return { error: `${label} harus di antara 0–100%.` };
    const rate = v / 100;
    if (key === "deadweightPct") overrides.deadweightRate = rate;
    else if (key === "attributionPct") overrides.attributionRate = rate;
    else overrides.dropOffRate = rate;
  }
  const disp = readNumber(formData, "displacementIdr");
  if (disp === "invalid" || (disp !== undefined && disp < 0)) {
    return { error: "Displacement harus berupa nilai Rupiah ≥ 0." };
  }
  if (disp !== undefined) overrides.displacementIdr = disp;

  return {
    inputs: {
      ...(pop !== undefined ? { beneficiaryPopulation: pop } : {}),
      ...(resp !== undefined ? { respondentCount: resp } : {}),
      ...(items && items.length > 0 ? { investmentItems: items } : {}),
      ...(Object.keys(overrides).length > 0 ? { adjustmentOverrides: overrides } : {}),
    },
  };
}

function parseInvestmentItems(raw: string): Array<{ label: string; value: number }> | undefined | "invalid" {
  if (!raw.trim()) return undefined;
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data) || data.length > 50) return "invalid";
    const items = data.map((d) => {
      const label = String((d as { label?: unknown })?.label ?? "").trim().slice(0, 200) || "Nilai Investasi";
      const value = Number((d as { value?: unknown })?.value);
      if (!Number.isFinite(value) || value < 0) throw new Error("invalid");
      return { label, value };
    });
    return items.filter((it) => it.value > 0);
  } catch {
    return "invalid";
  }
}

export function hasAnalysisInputs(inputs: AnalysisInputs): boolean {
  return Object.values(inputs).some((v) => v !== undefined);
}

/**
 * Kunci input analis ke spesifikasi hasil Prompt A:
 * - koreksi manual menggantikan nilai AI untuk semua stakeholder;
 * - total responden dari form menjadi respondent_count program;
 * - bila hanya satu stakeholder disertakan, populasi & responden form menjadi
 *   n_population / n_consulted-nya.
 *   (Untuk banyak stakeholder, populasi disimpan di tingkat program, tidak dibagi.)
 */
export function applyAnalysisInputs(spec: FormulationSpec, inputs: AnalysisInputs): FormulationSpec {
  const impact_adjustments = applyAdjustmentOverrides(spec, inputs.adjustmentOverrides);
  const pop = inputs.beneficiaryPopulation;
  const included = spec.stakeholders.filter((s) => s.included);
  const resp = inputs.respondentCount;
  const stakeholders =
    included.length === 1 && (pop || resp)
      ? spec.stakeholders.map((s) =>
          s.id === included[0].id
            ? {
                ...s,
                ...(pop && s.n_population < pop ? { n_population: pop } : {}),
                ...(resp ? { n_consulted: resp } : {}),
              }
            : s
        )
      : spec.stakeholders;
  const program_meta = resp ? { ...spec.program_meta, respondent_count: resp } : spec.program_meta;
  return { ...spec, impact_adjustments, stakeholders, program_meta };
}
