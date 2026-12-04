import type { SavedAiAnalysis } from "../../app/ai-analyzer/components/AiReportDocument";

export const SECTION_TITLES = [
  "Ringkasan Eksekutif",
  "Lingkup dan Pemangku Kepentingan",
  "Proses Metodologi",
  "Ringkasan Temuan Kunci dari Data Survei",
  "Indeks Skor SROI",
  "Metodologi Kalkulasi Rinci",
  "Analisis Dampak per Pemangku Kepentingan",
  "Analisis Sensitivitas",
  "Kualitas Data, Kredibilitas, dan Keterbatasan",
  "Rekomendasi Strategis",
  "Kesimpulan",
  "Jejak Audit",
  "Lampiran",
];

export const LONG_PARAGRAPH =
  "Investasi program sebesar Rp 60.000.000 menghasilkan manfaat bruto Rp 133.200.000. Setelah penyesuaian deadweight, atribusi, dan displacement, nilai kini manfaat (PV) adalah Rp 121.516.587,68, dengan NPV Rp 61.516.587,68. Rasio SROI sebesar 2,03 : 1.";

export function makeReport(): SavedAiAnalysis {
  return {
    id: "rep-1",
    createdAt: "2026-12-01T03:00:00.000Z",
    fileNames: ["survei.xlsx"],
    analysis: {
      formulationSpec: {
        scope: { evaluation_type: "evaluatif" },
        program_meta: { region: "Magetan", respondent_count: 6 },
        proposed_proxies: [],
        data_gaps: ["Tidak ada kelompok kontrol"],
        needs_human_review: [],
      },
      sroiResult: {
        totals: {
          investment_idr: 60_000_000,
          gross_outcome_idr: 133_200_000,
          after_deadweight_idr: 133_200_000,
          net_outcome_idr: 128_200_000,
          pv_benefit_idr: 121_516_587.68,
          npv_idr: 61_516_587.68,
          sroi_ratio: 2.0253,
          net_sroi: 1.0253,
        },
        by_stakeholder: [
          {
            id: "s1",
            name: "Petani <Kopi>",
            investment_idr: 50_000_000,
            social_value_idr: 100_000_000,
            ratio: 2,
            value_per_idr1: 2,
            main_impact_description: "Pendapatan naik",
            sdg_tags: [],
          },
        ],
        outcome_lines: [
          {
            id: "o1",
            stakeholder_id: "s1",
            stakeholder_name: "Petani <Kopi>",
            pillar: "Ekonomi",
            indicator: "Kenaikan pendapatan",
            valuation_source: "survei",
            source_note: "",
            gross_outcome_idr: 133_200_000,
            deadweight_rate: 0,
            after_deadweight_idr: 133_200_000,
            attribution_rate: 0,
            net_outcome_idr: 128_200_000,
            displacement_idr: 5_000_000,
            horizon_years: 1,
            discount_rate: 0.055,
            pv_idr: 121_516_587.68,
            direction: "positive",
          },
        ],
        by_pillar: [],
        negative_outcomes: [],
        parameters: { discount_rate: 0.055, horizon_years: 1, drop_off: "cutoff" },
        sensitivity: [{ parameter: "Deadweight", scenario: "+20%", sroi_ratio: 1.6 }],
        verdict: { label: "Worth It", threshold_rule: "1,20 : 1", conditions: [] },
        data_quality: {
          confidence_level: "Rendah",
          confidence_score: 30,
          confidence_rationale: "",
          blocked_proxy_outcomes: [],
        },
        sdg_map: [],
      },
      writerOutput: {
        report_meta: {
          title: "Laporan SROI Kopi Sukowidi",
          program: "Pendampingan Petani Kopi",
          evaluation_type: "evaluatif",
          generated_at: "2026-12-01",
          language: "id",
        },
        sections: SECTION_TITLES.map((title, i) => ({
          id: String(i + 1),
          title,
          markdown: i === 0 ? LONG_PARAGRAPH : i === 1 ? "Catatan <script>alert(1)</script> **penting**" : "- Poin",
          figures_used: [],
        })),
        unresolved_placeholders: [],
        warnings: [],
      },
      guardrails: {
        numberDiffCheck: { passed: true, ungroundedCount: 0, checkedCount: 12 },
        blockedProxiesCount: 0,
        hasFailedChecks: false,
      },
    },
  } as unknown as SavedAiAnalysis;
}

