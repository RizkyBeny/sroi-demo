export interface CompoundSubField {
  key: string;
  label: string;
  unit?: string;
  inputType?: "number" | "text";
}

export interface CompoundQuestionConfig {
  zeroOptionLabel?: string;
  activeOptionLabel?: string;
  subFields: CompoundSubField[];
}

export type PillarKey =
  | "EKONOMI"
  | "SOSIAL"
  | "LINGKUNGAN"
  | "KOREKSI"
  | "BANTUAN";

export interface AspectOption {
  label: string;
  defaultRole: "COST" | "BENEFIT" | "CORRECTION" | "INVESTMENT";
  correctionType?: "DEADWEIGHT" | "ATTRIBUTION" | "DISPLACEMENT" | "DROPOFF";
}

export const PILLAR_ASPECTS: Record<PillarKey, AspectOption[]> = {
  EKONOMI: [
    { label: "Modal Pedagang", defaultRole: "COST" },
    { label: "Volume & Harga", defaultRole: "BENEFIT" },
    { label: "Laba & Efisiensi", defaultRole: "BENEFIT" },
  ],
  SOSIAL: [{ label: "Kemitraan & Akses Pasar", defaultRole: "BENEFIT" }],
  LINGKUNGAN: [{ label: "Logistik & Susut Panen", defaultRole: "BENEFIT" }],
  KOREKSI: [
    {
      label: "Koreksi 1 (Deadweight)",
      defaultRole: "CORRECTION",
      correctionType: "DEADWEIGHT",
    },
    {
      label: "Koreksi 2 (Attribution)",
      defaultRole: "CORRECTION",
      correctionType: "ATTRIBUTION",
    },
    {
      label: "Koreksi 3 (Displacement)",
      defaultRole: "CORRECTION",
      correctionType: "DISPLACEMENT",
    },
    {
      label: "Koreksi 4 (Drop-off)",
      defaultRole: "CORRECTION",
      correctionType: "DROPOFF",
    },
  ],
  BANTUAN: [
    {
      label: "Nilai Bantuan Program",
      defaultRole: "INVESTMENT",
    },
    {
      label: "Bantuan Bibit / Alat / Sarana",
      defaultRole: "INVESTMENT",
    },
    {
      label: "Bantuan Pelatihan & Pendampingan",
      defaultRole: "INVESTMENT",
    },
  ],
};

export const PARAM_KIND_OPTIONS = [
  {
    value: "NOMINAL",
    label: "Nominal (Rp)",
    unit: "Rp/tahun",
    questionType: "currency_idr",
    inputType: "number" as const,
  },
  {
    value: "PERSEN",
    label: "Persentase (%)",
    unit: "%",
    questionType: "percent",
    inputType: "number" as const,
  },
  {
    value: "TAHUN",
    label: "Tahun",
    unit: "tahun",
    questionType: "number",
    inputType: "number" as const,
  },
  {
    value: "ANGKA",
    label: "Angka / Volume (kg, dll)",
    unit: "kg/thn",
    questionType: "number",
    inputType: "number" as const,
  },
  {
    value: "TEKS",
    label: "Teks Bebas",
    unit: "",
    questionType: "text",
    inputType: "text" as const,
  },
] as const;

export type ParamKind = (typeof PARAM_KIND_OPTIONS)[number]["value"];

export function parseCompoundConfig(
  optionsJson?: string | null
): CompoundQuestionConfig | null {
  if (!optionsJson) return null;
  try {
    const parsed = JSON.parse(optionsJson);
    if (parsed && !Array.isArray(parsed) && Array.isArray(parsed.subFields)) {
      return parsed as CompoundQuestionConfig;
    }
  } catch {
    // ignore
  }
  return null;
}
