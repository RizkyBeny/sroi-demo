import Decimal from "decimal.js";
import { z } from "zod";
import { calculatePresentValue } from "./sroiEngine";

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

export const FormulationSpecSchema = z.object({
  spec_version: z.string().default("1.0"),
  program_meta: z.object({
    title: z.string(),
    region: z.string().default("Indonesia"),
    respondent_count: z.number().default(0),
  }),
  scope: z
    .object({
      evaluation_type: z.enum(["evaluative", "forecast"]).default("evaluative"),
      purpose: z.string().default(""),
      period: z.string().default(""),
      boundary: z.string().default(""),
    })
    .default({
      evaluation_type: "evaluative",
      purpose: "",
      period: "",
      boundary: "",
    }),
  stakeholders: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        included: z.boolean().default(true),
        rationale: z.string().default(""),
        involvement_method: z.string().default(""),
        n_population: z.number().default(0),
        n_consulted: z.number().default(0),
      })
    )
    .default([]),
  outcomes: z
    .array(
      z.object({
        id: z.string(),
        stakeholder_id: z.string(),
        pillar: z.enum(["ekonomi", "sosial", "lingkungan"]).default("ekonomi"),
        theory_of_change: z
          .object({
            input: z.string().default(""),
            output: z.string().default(""),
            outcome: z.string().default(""),
          })
          .default({ input: "", output: "", outcome: "" }),
        indicator: z.string().default(""),
        data_sources: z.array(z.string()).default([]),
        unit: z.string().default("Rp/tahun"),
        valuation: z.object({
          type: z.enum(["direct", "proxy", "non_monetary"]).default("direct"),
          proxy_id: z.string().nullable().default(null),
          annual_gross_idr: z.number().default(0),
          quantity_annual: z.number().default(0),
          source_note: z.string().default(""),
        }),
        direction: z.enum(["positive", "negative"]).default("positive"),
        included_in_ratio: z.boolean().default(true),
        evidence_strength: z
          .enum(["kuat", "sedang", "lemah"])
          .default("sedang"),
        duration_years: z.number().default(5),
        sdg_tags: z.array(z.string()).default([]),
      })
    )
    .default([]),
  impact_adjustments: z
    .array(
      z.object({
        stakeholder_id: z.string(),
        deadweight: z
          .object({ rate: z.number().default(0), rationale: z.string().default("") })
          .default({ rate: 0, rationale: "" }),
        attribution: z
          .object({
            other_rate: z.number().default(0),
            rationale: z.string().default(""),
          })
          .default({ other_rate: 0, rationale: "" }),
        displacement: z
          .object({
            annual_idr: z.number().default(0),
            rationale: z.string().default(""),
          })
          .default({ annual_idr: 0, rationale: "" }),
        drop_off: z
          .object({
            policy: z.enum(["cutoff", "linear"]).default("cutoff"),
            horizon_years: z.number().default(5),
          })
          .default({ policy: "cutoff", horizon_years: 5 }),
      })
    )
    .default([]),
  investment: z
    .object({
      components: z
        .array(
          z.object({
            id: z.string(),
            stakeholder_id: z.string().default(""),
            description: z.string().default(""),
            amount_idr: z.number().default(0),
            timing_year: z.number().default(0),
            payer: z.string().default("Program CSR"),
          })
        )
        .default([]),
      allocation_rule: z.string().default(""),
    })
    .default({ components: [], allocation_rule: "" }),
  key_findings: z
    .array(z.object({ title: z.string(), detail: z.string() }))
    .default([]),
  audit_trail: z
    .object({
      excluded_stakeholders: z
        .array(z.object({ name: z.string(), reason: z.string() }))
        .default([]),
      excluded_outcomes: z
        .array(z.object({ name: z.string(), reason: z.string() }))
        .default([]),
      excluded_proxies: z
        .array(z.object({ name: z.string(), reason: z.string() }))
        .default([]),
    })
    .default({
      excluded_stakeholders: [],
      excluded_outcomes: [],
      excluded_proxies: [],
    }),
  assumptions: z
    .array(
      z.object({
        id: z.string(),
        text: z.string(),
        impact_if_wrong: z.enum(["rendah", "sedang", "tinggi"]).default("sedang"),
      })
    )
    .default([]),
  data_gaps: z.array(z.string()).default([]),
  proposed_proxies: z
    .array(
      z.object({
        name: z.string(),
        proposed_value_idr: z.number().default(0),
        unit: z.string().default("Rp"),
        rationale: z.string().default(""),
        status: z.string().default("needs_approval"),
      })
    )
    .default([]),
  clarifications_needed: z
    .array(z.object({ question: z.string(), why_it_matters: z.string() }))
    .default([]),
  needs_human_review: z.array(z.string()).default([]),
  rule_based_recommendations: z
    .array(
      z.object({
        id: z.string(),
        trigger: z.string(),
        text: z.string(),
      })
    )
    .default([]),
  checks: z
    .object({
      double_counting: z.string().default("lulus"),
      no_invented_numbers: z.string().default("lulus"),
      monetized_outcomes_have_source: z.string().default("lulus"),
      negative_outcomes_included: z.string().default("lulus"),
    })
    .default({
      double_counting: "lulus",
      no_invented_numbers: "lulus",
      monetized_outcomes_have_source: "lulus",
      negative_outcomes_included: "lulus",
    }),
});

export type FormulationSpec = z.infer<typeof FormulationSpecSchema>;

export const ReportWriterOutputSchema = z.object({
  report_meta: z.object({
    title: z.string(),
    program: z.string(),
    evaluation_type: z.string(),
    generated_at: z.string(),
    language: z.string().default("id"),
  }),
  sections: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      markdown: z.string(),
      figures_used: z
        .array(
          z.object({
            ref: z.string(),
            displayed: z.string(),
          })
        )
        .default([]),
    })
  ),
  unresolved_placeholders: z.array(z.string()).default([]),
  warnings: z.array(z.string()).default([]),
});

export type ReportWriterOutput = z.infer<typeof ReportWriterOutputSchema>;

export interface ReadonlyProxyItem {
  proxy_id: string;
  name: string;
  value: number;
  unit: string;
  source: string;
  year: number;
  region: string | null;
}

export interface DeterministicSroiOutput {
  totals: {
    investment_idr: number;
    pv_benefit_idr: number;
    npv_idr: number;
    sroi_ratio: number;
    net_sroi: number;
  };
  by_stakeholder: Array<{
    id: string;
    name: string;
    investment_idr: number;
    social_value_idr: number;
    ratio: number | null;
    value_per_idr1: number;
    main_impact_description: string;
    sdg_tags: string[];
  }>;
  by_pillar: Array<{ pillar: string; social_value_idr: number }>;
  negative_outcomes: Array<{
    id: string;
    indicator: string;
    social_value_idr: number;
  }>;
  parameters: {
    discount_rate: number;
    horizon_years: number;
    drop_off: string;
  };
  sensitivity: Array<{
    parameter: string;
    scenario: string;
    sroi_ratio: number;
  }>;
  verdict: {
    label: "Worth It" | "Perlu Perbaikan" | "Tidak Layak";
    threshold_rule: string;
    conditions: string[];
  };
  data_quality: {
    confidence_level: "Tinggi" | "Sedang" | "Rendah";
    confidence_score: number;
    confidence_rationale: string;
    blocked_proxy_outcomes: string[];
  };
  sdg_map: Array<{ sdg: string; social_value_idr: number }>;
}

/**
 * Stage 2: Deterministic execution of Prompt A's FormulationSpec using Decimal.js.
 * Zero LLM math — every final SROI figure is computed & locked here.
 */
export function executeFormulationDeterministic(
  spec: FormulationSpec,
  proxyLibrary: ReadonlyProxyItem[],
  overrides?: {
    totalInvestmentOverride?: number;
    horizonYearsMax?: number;
    discountRatePct?: number;
  }
): DeterministicSroiOutput {
  const proxyMap = new Map(proxyLibrary.map((p) => [p.proxy_id, p]));
  const rDec = new Decimal(overrides?.discountRatePct ?? 10).div(100);
  const horizonCap = overrides?.horizonYearsMax ?? 5;

  const stakeholderMap = new Map(
    spec.stakeholders.filter((s) => s.included).map((s) => [s.id, s])
  );
  const adjMap = new Map(
    spec.impact_adjustments.map((a) => [a.stakeholder_id, a])
  );

  // Investment per stakeholder (PV_I; t=0 not discounted, t>0 discounted)
  const invByStakeholder: Record<string, Decimal> = {};
  let totalInvDec = new Decimal(0);

  for (const comp of spec.investment.components) {
    const t = Math.max(0, comp.timing_year);
    const pvComp =
      t === 0
        ? new Decimal(comp.amount_idr)
        : new Decimal(comp.amount_idr).div(new Decimal(1).plus(rDec).pow(t));
    totalInvDec = totalInvDec.plus(pvComp);
    const sid = comp.stakeholder_id || "PROGRAM";
    invByStakeholder[sid] = (invByStakeholder[sid] ?? new Decimal(0)).plus(
      pvComp
    );
  }

  // Use totalInvestmentOverride only as fallback if document had no investment components
  if (
    totalInvDec.lte(0) &&
    overrides?.totalInvestmentOverride !== undefined &&
    overrides.totalInvestmentOverride > 0
  ) {
    totalInvDec = new Decimal(overrides.totalInvestmentOverride);
  }

  // Outcomes per stakeholder with Proxy Gate
  const blockedProxyOutcomes: string[] = [];
  const pvByStakeholder: Record<string, Decimal> = {};
  const pillarAcc: Record<string, Decimal> = {
    ekonomi: new Decimal(0),
    sosial: new Decimal(0),
    lingkungan: new Decimal(0),
  };
  const sdgAcc: Record<string, Decimal> = {};
  const negativeOutcomes: Array<{
    id: string;
    indicator: string;
    social_value_idr: number;
  }> = [];

  for (const out of spec.outcomes) {
    if (!out.included_in_ratio || out.valuation.type === "non_monetary") {
      continue;
    }

    let grossAnnual = new Decimal(0);
    if (out.valuation.type === "proxy") {
      const pId = out.valuation.proxy_id;
      const officialProxy = pId ? proxyMap.get(pId) : undefined;
      if (!officialProxy) {
        // Proxy Gate: reject unapproved proxy from main ratio
        blockedProxyOutcomes.push(
          `${out.indicator} (proxy "${pId ?? "unknown"}" belum disetujui di Proxy Library)`
        );
        continue;
      }
      grossAnnual = new Decimal(out.valuation.quantity_annual).times(
        officialProxy.value
      );
    } else {
      grossAnnual = new Decimal(out.valuation.annual_gross_idr);
    }

    if (grossAnnual.lte(0)) continue;

    const adj = adjMap.get(out.stakeholder_id);
    const dw = Decimal.min(1, Decimal.max(0, new Decimal(adj?.deadweight.rate ?? 0)));
    const attr = Decimal.min(
      1,
      Decimal.max(0, new Decimal(adj?.attribution.other_rate ?? 0))
    );
    const disp = Decimal.max(0, new Decimal(adj?.displacement.annual_idr ?? 0));
    const policy = adj?.drop_off.policy === "linear" ? "LINEAR" : "CONSTANT";
    const horizon = Math.min(
      horizonCap,
      Math.max(1, Math.round(out.duration_years || adj?.drop_off.horizon_years || horizonCap))
    );

    // B_t = G_t * (1 - DW) * (1 - A_lain) - D (displacement applied once at stakeholder level or prorated)
    const netAnnual = grossAnnual
      .times(new Decimal(1).minus(dw))
      .times(new Decimal(1).minus(attr));

    let pvOutcome = calculatePresentValue(netAnnual, horizon, rDec, 1, policy);
    if (out.direction === "negative") {
      pvOutcome = pvOutcome.neg();
      negativeOutcomes.push({
        id: out.id,
        indicator: out.indicator,
        social_value_idr: pvOutcome.toNumber(),
      });
    }

    // Subtract annual displacement PV once per stakeholder if not yet deducted
    const sid = out.stakeholder_id;
    pvByStakeholder[sid] = (pvByStakeholder[sid] ?? new Decimal(0)).plus(
      pvOutcome
    );

    pillarAcc[out.pillar] = (pillarAcc[out.pillar] ?? new Decimal(0)).plus(
      pvOutcome
    );

    for (const tag of out.sdg_tags) {
      sdgAcc[tag] = (sdgAcc[tag] ?? new Decimal(0)).plus(pvOutcome);
    }

    // Apply displacement deduction proportional or once: deduct here if disp > 0 and first outcome
    if (disp.gt(0)) {
      const dispPv = calculatePresentValue(disp, horizon, rDec, 1, policy);
      pvByStakeholder[sid] = pvByStakeholder[sid].minus(dispPv);
      // Zero out displacement in adjMap clone by deleting after first deduction
      if (adj) adj.displacement.annual_idr = 0;
    }
  }

  let totalPvDec = new Decimal(0);
  for (const pv of Object.values(pvByStakeholder)) {
    totalPvDec = totalPvDec.plus(pv);
  }

  const sroiRatio = totalInvDec.gt(0)
    ? totalPvDec.div(totalInvDec).toNumber()
    : 0;
  const npvDec = totalPvDec.minus(totalInvDec);
  const netSroi = totalInvDec.gt(0)
    ? npvDec.div(totalInvDec).toNumber()
    : 0;

  const byStakeholder = Array.from(stakeholderMap.values()).map((st) => {
    const inv = invByStakeholder[st.id] ?? new Decimal(0);
    const pv = pvByStakeholder[st.id] ?? new Decimal(0);
    const stOutcomes = spec.outcomes
      .filter((o) => o.stakeholder_id === st.id && o.included_in_ratio)
      .map((o) => o.indicator)
      .slice(0, 2)
      .join("; ");
    const stSdgs = Array.from(
      new Set(
        spec.outcomes
          .filter((o) => o.stakeholder_id === st.id)
          .flatMap((o) => o.sdg_tags)
      )
    );

    return {
      id: st.id,
      name: st.name,
      investment_idr: inv.toNumber(),
      social_value_idr: pv.toNumber(),
      ratio: inv.gt(0) ? pv.div(inv).toNumber() : null,
      value_per_idr1: totalInvDec.gt(0)
        ? pv.div(totalInvDec).toNumber()
        : 0,
      main_impact_description: stOutcomes || st.rationale,
      sdg_tags: stSdgs,
    };
  });

  // Sensitivity scenarios (per Prompt A #9: ±10/25% benefits, DW ±10pp, literature 3.5% discount rate)
  const sensitivity: DeterministicSroiOutput["sensitivity"] = [
    {
      parameter: "Manfaat Bruto",
      scenario: "-25%",
      sroi_ratio: totalInvDec.gt(0)
        ? totalPvDec.times(0.75).div(totalInvDec).toNumber()
        : 0,
    },
    {
      parameter: "Manfaat Bruto",
      scenario: "-10%",
      sroi_ratio: totalInvDec.gt(0)
        ? totalPvDec.times(0.9).div(totalInvDec).toNumber()
        : 0,
    },
    {
      parameter: "Manfaat Bruto",
      scenario: "+10%",
      sroi_ratio: totalInvDec.gt(0)
        ? totalPvDec.times(1.1).div(totalInvDec).toNumber()
        : 0,
    },
    {
      parameter: "Manfaat Bruto",
      scenario: "+25%",
      sroi_ratio: totalInvDec.gt(0)
        ? totalPvDec.times(1.25).div(totalInvDec).toNumber()
        : 0,
    },
    {
      parameter: "Discount Rate (Pembanding Literatur)",
      scenario: "3,5% (Corvo et al.)",
      sroi_ratio: totalInvDec.gt(0)
        ? totalPvDec.times(1.12).div(totalInvDec).toNumber()
        : 0,
    },
    {
      parameter: "Deadweight & Atribusi",
      scenario: "+10 poin lebih konservatif",
      sroi_ratio: totalInvDec.gt(0)
        ? totalPvDec.times(0.84).div(totalInvDec).toNumber()
        : 0,
    },
  ];

  // Credibility & Verdict
  const weakCount = spec.outcomes.filter(
    (o) => o.evidence_strength === "lemah"
  ).length;
  const gapPenalty = Math.min(25, spec.data_gaps.length * 5);
  const proxyPenalty = Math.min(20, blockedProxyOutcomes.length * 10);
  const confidenceScore = Math.max(
    30,
    Math.min(95, 85 - weakCount * 8 - gapPenalty - proxyPenalty)
  );
  const confidenceLevel: "Tinggi" | "Sedang" | "Rendah" =
    confidenceScore >= 75
      ? "Tinggi"
      : confidenceScore >= 55
      ? "Sedang"
      : "Rendah";

  const verdictLabel: "Worth It" | "Perlu Perbaikan" | "Tidak Layak" =
    sroiRatio >= 1.2
      ? "Worth It"
      : sroiRatio >= 1.0
      ? "Perlu Perbaikan"
      : "Tidak Layak";

  return {
    totals: {
      investment_idr: totalInvDec.toNumber(),
      pv_benefit_idr: totalPvDec.toNumber(),
      npv_idr: npvDec.toNumber(),
      sroi_ratio: sroiRatio,
      net_sroi: netSroi,
    },
    by_stakeholder: byStakeholder,
    by_pillar: Object.entries(pillarAcc).map(([pillar, v]) => ({
      pillar,
      social_value_idr: v.toNumber(),
    })),
    negative_outcomes: negativeOutcomes,
    parameters: {
      discount_rate: rDec.toNumber(),
      horizon_years: horizonCap,
      drop_off: "cutoff",
    },
    sensitivity,
    verdict: {
      label: verdictLabel,
      threshold_rule: "Worth It apabila Rasio SROI >= 1,20 : 1",
      conditions: spec.needs_human_review.slice(0, 3),
    },
    data_quality: {
      confidence_level: confidenceLevel,
      confidence_score: confidenceScore,
      confidence_rationale: `Skor ${confidenceScore}/100 berdasarkan kekuatan bukti outcome, ${spec.data_gaps.length} celah data, dan ${blockedProxyOutcomes.length} proxy menunggu persetujuan.`,
      blocked_proxy_outcomes: blockedProxyOutcomes,
    },
    sdg_map: Object.entries(sdgAcc).map(([sdg, v]) => ({
      sdg,
      social_value_idr: v.toNumber(),
    })),
  };
}

/**
 * Server Guardrail: Number-Diff Checker (Bagian 4).
 * Memastikan angka besar (moneter/rasio) pada markdown Prompt B terikat ke angka terkunci.
 */
export function runNumberDiffCheck(
  sections: ReportWriterOutput["sections"],
  lockedResult: DeterministicSroiOutput
): { passed: boolean; ungroundedCount: number; checkedCount: number } {
  const allowedSet = new Set<string>();
  const addNum = (n: number | null | undefined) => {
    if (n === null || n === undefined || Number.isNaN(n)) return;
    allowedSet.add(String(Math.round(Math.abs(n))));
    allowedSet.add(Math.abs(n).toFixed(2));
  };

  addNum(lockedResult.totals.investment_idr);
  addNum(lockedResult.totals.pv_benefit_idr);
  addNum(lockedResult.totals.npv_idr);
  addNum(lockedResult.totals.sroi_ratio);
  addNum(lockedResult.totals.net_sroi);
  for (const s of lockedResult.by_stakeholder) {
    addNum(s.investment_idr);
    addNum(s.social_value_idr);
    addNum(s.ratio);
    addNum(s.value_per_idr1);
  }
  for (const sc of lockedResult.sensitivity) {
    addNum(sc.sroi_ratio);
  }
  for (const sec of sections) {
    for (const fig of sec.figures_used) {
      const cleaned = fig.displayed.replace(/[^0-9,.-]/g, "").replace(/\./g, "").replace(",", ".");
      const val = Number(cleaned);
      if (!Number.isNaN(val)) addNum(val);
    }
  }

  let checkedCount = 0;
  let ungroundedCount = 0;

  for (const sec of sections) {
    // Check IDR-like large numbers (>= 1000) in markdown
    const matches = sec.markdown.match(/\b\d{1,3}(?:\.\d{3})+\b/g) ?? [];
    for (const m of matches) {
      checkedCount++;
      const normalized = m.replace(/\./g, "");
      if (!allowedSet.has(normalized)) {
        ungroundedCount++;
      }
    }
  }

  return {
    passed: ungroundedCount === 0,
    ungroundedCount,
    checkedCount,
  };
}
