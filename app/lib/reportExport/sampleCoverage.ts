import type { SavedAiAnalysis } from "@/app/ai-analyzer/components/AiReportDocument";
import type { FormulationSpec } from "@/app/lib/aiSroiExecutor";
import type { AnalysisInputs } from "@/app/lib/deepseekSroi";
import { formatInteger } from "@/lib/formatters";

/**
 * Cakupan sampel survei: berapa penerima manfaat yang benar-benar disurvei dibanding
 * total penerima manfaat program. Dihitung deterministik (bukan oleh AI) dan dipakai
 * di laporan ringkas, ekspor .docx/Google Docs, Prompt B, dan Full Report.
 * Nilai SROI tidak pernah diekstrapolasi ke populasi.
 */

export interface StakeholderCoverage {
  id: string;
  name: string;
  consulted: number;
  population: number;
}

export interface SampleCoverage {
  /** Jumlah responden yang datanya masuk. */
  respondents: number;
  /** Total penerima manfaat (null bila tidak diketahui). */
  population: number | null;
  /** true bila responden lebih sedikit dari total penerima manfaat. */
  partial: boolean;
  /** Persentase cakupan (0–100), null bila populasi tidak diketahui. */
  percent: number | null;
  /** Sumber angka populasi. */
  populationSource: "form" | "dokumen" | null;
  /** Stakeholder yang sampelnya lebih kecil dari populasinya. */
  perStakeholder: StakeholderCoverage[];
}

export function computeSampleCoverage(
  spec: Pick<FormulationSpec, "stakeholders" | "program_meta">,
  inputs?: AnalysisInputs
): SampleCoverage {
  // Defensif: laporan lama/tidak lengkap di localStorage bisa tanpa daftar stakeholder.
  const included = (spec.stakeholders ?? []).filter((s) => s.included);
  const sumConsulted = included.reduce((acc, s) => acc + Math.max(0, s.n_consulted), 0);
  const declared = spec.program_meta?.respondent_count ?? 0;
  const respondents = declared > 0 ? declared : sumConsulted;

  const formPop = inputs?.beneficiaryPopulation;
  const docPop = included.reduce((acc, s) => acc + Math.max(0, s.n_population), 0);
  const population = formPop && formPop > 0 ? formPop : docPop > 0 ? docPop : null;
  const populationSource = formPop && formPop > 0 ? "form" : docPop > 0 ? "dokumen" : null;

  const perStakeholder = included
    .filter((s) => s.n_consulted > 0 && s.n_population > s.n_consulted)
    .map((s) => ({ id: s.id, name: s.name, consulted: s.n_consulted, population: s.n_population }));

  const partial = population !== null && population > respondents;
  const percent =
    population !== null && population > 0 ? Math.min(100, Math.round((respondents / population) * 1000) / 10) : null;

  return { respondents, population, partial, percent, populationSource, perStakeholder };
}

export function sampleCoverage(item: SavedAiAnalysis): SampleCoverage {
  return computeSampleCoverage(item.analysis.formulationSpec, item.analysis.analysisInputs);
}

const pct = (p: number) => `${String(p).replace(".", ",")}%`;

/** "10 dari 20 penerima manfaat (50%)" atau "10 responden" bila populasi tidak diketahui. */
export function sampleCoverageShort(c: SampleCoverage): string {
  if (c.population === null) return `${formatInteger(c.respondents)} responden`;
  return `${formatInteger(c.respondents)} dari ${formatInteger(c.population)} penerima manfaat${
    c.percent !== null ? ` (${pct(c.percent)})` : ""
  }`;
}

export const SAMPLE_COVERAGE_HEADING = "Cakupan Sampel Survei";

/**
 * Keterangan cakupan sampel siap tampil. Teks inline memakai **tebal**.
 * Mengembalikan kalimat utama + rincian per stakeholder (bila ada).
 */
export function sampleCoverageNote(c: SampleCoverage): { tone: "warning" | "info"; lines: string[] } {
  if (c.population === null) {
    return {
      tone: "warning",
      lines: [
        `Laporan ini disusun dari data **${formatInteger(c.respondents)} responden**. Jumlah total penerima manfaat tidak diisi, sehingga cakupan sampel tidak dapat dinilai. Nilai SROI hanya mencerminkan responden yang datanya masuk.`,
      ],
    };
  }
  if (!c.partial) {
    return {
      tone: "info",
      lines: [
        `Laporan ini disusun dari data **${sampleCoverageShort(c)}**; seluruh penerima manfaat yang tercatat telah disurvei.`,
      ],
    };
  }
  return {
    tone: "warning",
    lines: [
      `Laporan AI ini disusun berdasarkan data **${sampleCoverageShort(c)}** yang disurvei/diwawancarai. **Tidak semua penerima manfaat disurvei.** Nilai manfaat hanya dihitung dari responden yang datanya masuk dan tidak diekstrapolasi ke seluruh penerima manfaat, sehingga hasil SROI merupakan estimasi berbasis sampel.`,
      ...c.perStakeholder.map(
        (s) => `${s.name}: ${formatInteger(s.consulted)} dari ${formatInteger(s.population)} disurvei.`
      ),
    ],
  };
}

/** Ringkasan untuk Prompt B (tanpa markdown). */
export function sampleCoverageForPrompt(
  spec: Pick<FormulationSpec, "stakeholders" | "program_meta">,
  inputs?: AnalysisInputs
): { respondents: number; population: number | null; partial: boolean; percent: number | null } {
  const c = computeSampleCoverage(spec, inputs);
  return { respondents: c.respondents, population: c.population, partial: c.partial, percent: c.percent };
}
