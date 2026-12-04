import type { SavedAiAnalysis } from "../../app/ai-analyzer/components/AiReportDocument";
import type { FullReportNarrative, SavedFullReport } from "../../app/lib/fullReport/narrative";
import { SurveyInsightsSchema } from "../../app/lib/fullReport/surveyInsights";
import { makeReport } from "./aiReport";

/**
 * Analisis contoh untuk Full Report: Petani Kopi disurvei 5 dari 25 penerima manfaat
 * (sampel lebih kecil dari populasi), satu outcome dimonetisasi dan satu non-moneter.
 */
export function makeFullReportItem(): SavedAiAnalysis {
  const item = makeReport();
  const a = item.analysis as unknown as Record<string, Record<string, unknown>>;
  Object.assign(a.formulationSpec, {
    program_meta: { title: "Pendampingan Petani Kopi Sukowidi", region: "Banyuwangi", respondent_count: 6 },
    scope: { evaluation_type: "evaluative", purpose: "", period: "2025", boundary: "" },
    stakeholders: [
      { id: "s1", name: "Petani Kopi", included: true, rationale: "Penerima manfaat utama.", involvement_method: "survei", n_population: 25, n_consulted: 5 },
      { id: "s2", name: "Pedagang/Pengepul", included: true, rationale: "Mitra pemasaran.", involvement_method: "wawancara", n_population: 1, n_consulted: 1 },
    ],
    outcomes: [
      {
        id: "o1", stakeholder_id: "s1", pillar: "ekonomi", indicator: "Kenaikan pendapatan",
        theory_of_change: { input: "", output: "", outcome: "" }, data_sources: [], unit: "Rp/tahun",
        valuation: { type: "direct", proxy_id: null, annual_gross_idr: 133_200_000, quantity_annual: 0, source_note: "" },
        direction: "positive", included_in_ratio: true, evidence_strength: "sedang", duration_years: 1, sdg_tags: [],
      },
      {
        id: "o2", stakeholder_id: "s2", pillar: "sosial", indicator: "Kepercayaan pasar",
        theory_of_change: { input: "", output: "", outcome: "" }, data_sources: [], unit: "",
        valuation: { type: "non_monetary", proxy_id: null, annual_gross_idr: 0, quantity_annual: 0, source_note: "" },
        direction: "positive", included_in_ratio: false, evidence_strength: "lemah", duration_years: 1, sdg_tags: [],
      },
    ],
    impact_adjustments: [
      {
        stakeholder_id: "s1",
        deadweight: { rate: 0, rationale: "Tanpa kelompok kontrol" },
        attribution: { other_rate: 0, rationale: "Tidak ada program lain" },
        displacement: { annual_idr: 5_000_000, rationale: "Pergeseran pasokan dari petani non-binaan" },
        drop_off: { policy: "cutoff", horizon_years: 1 },
      },
    ],
    investment: { components: [{ id: "i1", stakeholder_id: "", description: "Bantuan program", amount_idr: 60_000_000, timing_year: 0, payer: "Program CSR" }], allocation_rule: "" },
    key_findings: [],
    rule_based_recommendations: [],
  });
  Object.assign(a.sroiResult, {
    investment_lines: [{ id: "i1", description: "Bantuan pendampingan & bibit", amount_idr: 60_000_000, timing_year: 0, payer: "Program CSR", pv_idr: 60_000_000 }],
  });
  (a.sroiResult.outcome_lines as Array<Record<string, unknown>>)[0].stakeholder_name = "Petani Kopi";
  (a.sroiResult.outcome_lines as Array<Record<string, unknown>>)[0].valuation_source = "Nilai langsung dari dokumen/wawancara";
  (a.sroiResult.by_stakeholder as Array<Record<string, unknown>>)[0].name = "Petani Kopi";

  (item.analysis as { surveyInsights?: unknown }).surveyInsights = SurveyInsightsSchema.parse({
    program_context: { background: "Pendampingan budidaya kopi", implementer_partner: "Kelompok Tani" },
    before: [
      { id: "b1", title: "Pengetahuan Budidaya Masih Terbatas", detail: "Petani belum menerapkan teknik pascapanen.", count: 4, total: 5, stakeholder_id: "s1" },
      { id: "b2", title: "Akses Pasar Terbatas", detail: "Penjualan bergantung pada tengkulak.", count: null, total: null },
    ],
    after: [
      { id: "a1", title: "Pendapatan Petani Meningkat", detail: "Harga jual kopi naik.", count: 5, total: 5, sub_items: ["harga jual naik", "kualitas biji membaik"] },
    ],
    stakeholder_roles: [{ stakeholder_id: "s2", role: "Pedagang menyerap hasil panen.", impacts: ["meningkatnya pasokan biji berkualitas"] }],
    outcome_narratives: [{ outcome_id: "o2", before: ["Kepercayaan pasar rendah."], after: ["Kepercayaan pasar meningkat."] }],
  });
  return item;
}

/** Narasi tiruan Prompt C (memakai placeholder, tanpa angka langsung). */
export function makeNarrative(): FullReportNarrative {
  return {
    chapter1: {
      latar_belakang: [
        "Program TJSL merupakan komitmen perusahaan dalam menciptakan nilai bersama.",
        "Program {{program.title}} dilaksanakan di {{program.region}} pada tahun 2025.",
      ],
      tujuan: Array.from({ length: 7 }, (_, i) => ({ title: `Tujuan ${["A", "B", "C", "D", "E", "F", "G"][i]}`, paragraph: "Paragraf tujuan." })),
      manfaat: Array.from({ length: 6 }, (_, i) => ({ title: `Manfaat ${["A", "B", "C", "D", "E", "F"][i]}`, paragraph: "Paragraf manfaat." })),
    },
    chapter2: {
      survey_lapangan: ["Survei lapangan dilakukan untuk memperoleh informasi kondisi penerima manfaat.", "Hasil survei menjadi dasar perhitungan."],
      wawancara: ["Wawancara dilakukan secara terstruktur."],
      sumber_data: { intro: "Data berasal dari data primer dan sekunder.", primer: "diperoleh melalui survei.", sekunder: "diperoleh dari dokumen program." },
      insight_paragraphs: [{ insight_id: "b1", paragraph: "Berdasarkan hasil wawancara, sebanyak {{insight.b1.share}} belum menerapkan teknik pascapanen." }],
      stakeholders: [
        { stakeholder_id: "s1", peran: "Petani merupakan penerima manfaat utama.", dampak_intro: "Perubahan positif antara lain:", dampak_items: ["meningkatnya pendapatan", "membaiknya kualitas biji"], dampak_penutup: "Program meningkatkan daya saing." },
      ],
      pendekatan: [
        { stakeholder_id: "s1", dampak: ["Sebagai penerima pendampingan."], pendekatan: ["Mengukur perubahan pendapatan."], monetisasi: ["Diproksikan dari kenaikan pendapatan."], sumber_informasi: "Wawancara dengan petani." },
      ],
    },
    chapter3: {
      outcomes: [{ outcome_id: "o1", peran_judul: "Sebagai Penerima Pendampingan Budidaya", sebelum: ["Produktivitas rendah."], sesudah: ["Harga jual meningkat."], makna_nilai: "Nilai tersebut menggambarkan tambahan pendapatan petani." }],
      penutup_pembuka: "Program memberikan dampak positif bagi petani dan pedagang.",
      penutup_penegasan: "Setiap investasi sebesar Rp 1,00 menghasilkan manfaat sebesar Rp {{totals.ratio_value}}.",
      aspek_sosial: ["Meningkatnya pengetahuan petani."],
      aspek_ekonomi: ["Meningkatnya pendapatan petani."],
      aspek_lingkungan: ["Terciptanya praktik budidaya yang lebih baik."],
    },
  };
}

export function makeSavedFullReport(): SavedFullReport {
  return { narrative: makeNarrative(), warnings: [], generatedAt: "2026-12-01T03:00:00.000Z" };
}
