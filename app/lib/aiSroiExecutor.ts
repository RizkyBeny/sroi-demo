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
        duration_years: z.number().default(1),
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
            horizon_years: z.number().default(1),
          })
          .default({ policy: "cutoff", horizon_years: 1 }),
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

export interface DeterministicOutcomeLine {
  id: string;
  stakeholder_id: string;
  stakeholder_name: string;
  pillar: string;
  indicator: string;
  valuation_source: string;
  source_note: string;
  gross_outcome_idr: number;
  deadweight_rate: number;
  after_deadweight_idr: number;
  attribution_rate: number;
  net_outcome_idr: number;
  displacement_idr: number;
  horizon_years: number;
  discount_rate: number;
  pv_idr: number;
  direction: "positive" | "negative";
}

export interface DeterministicInvestmentLine {
  id: string;
  description: string;
  amount_idr: number;
  timing_year: number;
  payer: string;
  pv_idr: number;
}

export interface DeterministicSroiOutput {
  totals: {
    investment_idr: number;
    gross_outcome_idr?: number;
    after_deadweight_idr?: number;
    net_outcome_idr?: number;
    pv_benefit_idr: number;
    npv_idr: number;
    sroi_ratio: number;
    net_sroi: number;
  };
  by_stakeholder: Array<{
    id: string;
    name: string;
    investment_idr: number;
    gross_outcome_idr?: number;
    after_deadweight_idr?: number;
    net_outcome_idr?: number;
    deadweight_rate?: number;
    attribution_rate?: number;
    displacement_idr?: number;
    social_value_idr: number;
    ratio: number | null;
    value_per_idr1: number;
    main_impact_description: string;
    sdg_tags: string[];
  }>;
  outcome_lines?: DeterministicOutcomeLine[];
  investment_lines?: DeterministicInvestmentLine[];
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

export interface AdjustmentOverrides {
  /** 0–1 */
  deadweightRate?: number;
  /** 0–1 */
  attributionRate?: number;
  /** Rp/tahun per stakeholder */
  displacementIdr?: number;
  /** 0–1 per tahun */
  dropOffRate?: number;
}

export const MANUAL_OVERRIDE_RATIONALE = "Ditetapkan manual oleh analis";

/**
 * Terapkan nilai koreksi dari form ke setiap stakeholder yang disertakan.
 * Field yang tidak diisi tetap memakai nilai dari AI/survei.
 */
export function applyAdjustmentOverrides(
  spec: FormulationSpec,
  o: AdjustmentOverrides | undefined
): FormulationSpec["impact_adjustments"] {
  const base = spec.impact_adjustments;
  if (!o || Object.values(o).every((v) => v === undefined)) return base;
  const byId = new Map(base.map((a) => [a.stakeholder_id, a]));
  const ids = [
    ...new Set([...spec.stakeholders.filter((s) => s.included).map((s) => s.id), ...byId.keys()]),
  ];
  return ids.map((id) => {
    const a = byId.get(id) ?? {
      stakeholder_id: id,
      deadweight: { rate: 0, rationale: "" },
      attribution: { other_rate: 0, rationale: "" },
      displacement: { annual_idr: 0, rationale: "" },
      drop_off: { policy: "cutoff" as const, horizon_years: 1 },
    };
    return {
      ...a,
      deadweight:
        o.deadweightRate !== undefined
          ? { rate: o.deadweightRate, rationale: MANUAL_OVERRIDE_RATIONALE }
          : a.deadweight,
      attribution:
        o.attributionRate !== undefined
          ? { other_rate: o.attributionRate, rationale: MANUAL_OVERRIDE_RATIONALE }
          : a.attribution,
      displacement:
        o.displacementIdr !== undefined
          ? { annual_idr: o.displacementIdr, rationale: MANUAL_OVERRIDE_RATIONALE }
          : a.displacement,
    };
  });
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
    /** Komponen investasi dari form; bila ada, tiap komponen menjadi baris investasi. */
    investmentItems?: Array<{ label: string; value: number }>;
    horizonYearsMax?: number;
    discountRatePct?: number;
    /** Nilai koreksi yang diisi analis di form; menggantikan nilai AI/survei untuk semua stakeholder. */
    adjustmentOverrides?: AdjustmentOverrides;
  }
): DeterministicSroiOutput {
  const proxyMap = new Map(proxyLibrary.map((p) => [p.proxy_id, p]));
  // Default mengikuti standar LP-TJSL-SROI-04: Discount Rate 5,5% & Horizon 1 tahun (PV = Net Outcome / (1 + 5,5%))
  const rDec = new Decimal(overrides?.discountRatePct ?? 5.5).div(100);
  const horizonCap = overrides?.horizonYearsMax ?? 1;

  const stakeholderMap = new Map(
    spec.stakeholders.filter((s) => s.included).map((s) => [s.id, s])
  );
  const dropOffRate = overrides?.adjustmentOverrides?.dropOffRate;
  const adjMap = new Map(
    applyAdjustmentOverrides(spec, overrides?.adjustmentOverrides).map((a) => [
      a.stakeholder_id,
      {
        ...a,
        deadweight: { ...a.deadweight },
        attribution: { ...a.attribution },
        displacement: { ...a.displacement },
        drop_off: { ...a.drop_off },
      },
    ])
  );

  // Investment per stakeholder (PV_I; t=0 not discounted, t>0 discounted)
  const invByStakeholder: Record<string, Decimal> = {};
  const investmentLines: DeterministicInvestmentLine[] = [];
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
    investmentLines.push({
      id: comp.id,
      description: comp.description || "Input / Investasi Program",
      amount_idr: comp.amount_idr,
      timing_year: t,
      payer: comp.payer || "Program CSR",
      pv_idr: pvComp.toNumber(),
    });
  }

  // Jika user mengisi Pilar Bantuan / Total Investasi secara eksplisit (> 0), gunakan sebagai pembagi utama (PV ÷ Nilai Bantuan)
  if (
    overrides?.totalInvestmentOverride !== undefined &&
    overrides.totalInvestmentOverride > 0
  ) {
    totalInvDec = new Decimal(overrides.totalInvestmentOverride);
    investmentLines.length = 0;
    const items = (overrides.investmentItems ?? []).filter((it) => it.value > 0);
    const itemsTotal = items.reduce((acc, it) => acc.plus(it.value), new Decimal(0));
    if (items.length > 0 && itemsTotal.equals(totalInvDec)) {
      items.forEach((it, i) =>
        investmentLines.push({
          id: `INV_FORM_${i + 1}`,
          description: it.label,
          amount_idr: it.value,
          timing_year: 0,
          payer: "Program CSR / Bantuan",
          pv_idr: it.value,
        })
      );
    } else {
      investmentLines.push({
        id: "INV_BANTUAN_OVERRIDE",
        description: "Nilai Bantuan / Total Investasi (Aspek Bantuan)",
        amount_idr: overrides.totalInvestmentOverride,
        timing_year: 0,
        payer: "Program CSR / Bantuan",
        pv_idr: overrides.totalInvestmentOverride,
      });
    }
  }

  // Outcomes per stakeholder — izinkan nilai langsung/wawancara dari dokumen/Excel tanpa terblokir Proxy Library
  const blockedProxyOutcomes: string[] = [];
  const pvByStakeholder: Record<string, Decimal> = {};
  const grossByStakeholder: Record<string, Decimal> = {};
  const afterDwByStakeholder: Record<string, Decimal> = {};
  const netByStakeholder: Record<string, Decimal> = {};
  const dispByStakeholder: Record<string, Decimal> = {};
  const outcomeLines: DeterministicOutcomeLine[] = [];
  let totalGrossDec = new Decimal(0);
  let totalAfterDwDec = new Decimal(0);
  let totalNetDec = new Decimal(0);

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
    let valuationSource = "Nilai langsung dari dokumen/wawancara";

    if (out.valuation.type === "proxy") {
      const pId = out.valuation.proxy_id;
      const officialProxy = pId ? proxyMap.get(pId) : undefined;
      if (officialProxy) {
        if (out.valuation.quantity_annual > 0) {
          grossAnnual = new Decimal(out.valuation.quantity_annual).times(
            officialProxy.value
          );
          valuationSource = `Proxy Library (${officialProxy.name}: ${out.valuation.quantity_annual} × Rp ${officialProxy.value.toLocaleString("id-ID")})`;
        } else {
          grossAnnual = new Decimal(out.valuation.annual_gross_idr);
          valuationSource = `Proxy Library (${officialProxy.name})`;
        }
      } else if (out.valuation.annual_gross_idr > 0) {
        // Dokumen/Excel menggunakan perkalian unit wawancara (mis. 21 x Rp3 jt) atau selisih Sebelum-Sesudah
        grossAnnual = new Decimal(out.valuation.annual_gross_idr);
        valuationSource = "Nilai langsung dari dokumen/wawancara";
      } else {
        blockedProxyOutcomes.push(
          `${out.indicator} (proxy "${pId ?? "unknown"}" tidak memiliki nilai nominal pada dokumen)`
        );
        continue;
      }
    } else {
      grossAnnual = new Decimal(out.valuation.annual_gross_idr);
      valuationSource = "Nilai langsung dari dokumen/wawancara";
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

    // LP-TJSL-SROI-04: Gross Outcome -> Setelah Deadweight -> Net Outcome (Setelah Attribution) -> PV = Net / (1 + r)^t
    const afterDwAnnual = grossAnnual.times(new Decimal(1).minus(dw));
    const netAnnual = afterDwAnnual.times(new Decimal(1).minus(attr));

    let pvOutcome = calculatePresentValue(netAnnual, horizon, rDec, 1, policy, dropOffRate);
    const signMultiplier = out.direction === "negative" ? -1 : 1;
    if (out.direction === "negative") {
      pvOutcome = pvOutcome.neg();
      negativeOutcomes.push({
        id: out.id,
        indicator: out.indicator,
        social_value_idr: pvOutcome.toNumber(),
      });
    }

    const sid = out.stakeholder_id;
    const stName = stakeholderMap.get(sid)?.name ?? sid;

    const signedGross = grossAnnual.times(signMultiplier);
    const signedAfterDw = afterDwAnnual.times(signMultiplier);
    const signedNet = netAnnual.times(signMultiplier);

    totalGrossDec = totalGrossDec.plus(signedGross);
    totalAfterDwDec = totalAfterDwDec.plus(signedAfterDw);
    totalNetDec = totalNetDec.plus(signedNet);

    grossByStakeholder[sid] = (grossByStakeholder[sid] ?? new Decimal(0)).plus(signedGross);
    afterDwByStakeholder[sid] = (afterDwByStakeholder[sid] ?? new Decimal(0)).plus(signedAfterDw);
    netByStakeholder[sid] = (netByStakeholder[sid] ?? new Decimal(0)).plus(signedNet);
    pvByStakeholder[sid] = (pvByStakeholder[sid] ?? new Decimal(0)).plus(pvOutcome);

    pillarAcc[out.pillar] = (pillarAcc[out.pillar] ?? new Decimal(0)).plus(pvOutcome);

    for (const tag of out.sdg_tags) {
      sdgAcc[tag] = (sdgAcc[tag] ?? new Decimal(0)).plus(pvOutcome);
    }

    let appliedDisp = new Decimal(0);
    if (disp.gt(0)) {
      const dispPv = calculatePresentValue(disp, horizon, rDec, 1, policy, dropOffRate);
      pvByStakeholder[sid] = pvByStakeholder[sid].minus(dispPv);
      dispByStakeholder[sid] = (dispByStakeholder[sid] ?? new Decimal(0)).plus(disp);
      appliedDisp = disp;
      if (adj) adj.displacement.annual_idr = 0;
    }

    outcomeLines.push({
      id: out.id,
      stakeholder_id: sid,
      stakeholder_name: stName,
      pillar: out.pillar,
      indicator: out.indicator,
      valuation_source: valuationSource,
      source_note: out.valuation.source_note || out.data_sources.join(", "),
      gross_outcome_idr: signedGross.toNumber(),
      deadweight_rate: dw.toNumber(),
      after_deadweight_idr: signedAfterDw.toNumber(),
      attribution_rate: attr.toNumber(),
      net_outcome_idr: signedNet.toNumber(),
      displacement_idr: appliedDisp.toNumber(),
      horizon_years: horizon,
      discount_rate: rDec.toNumber(),
      pv_idr: pvOutcome.toNumber(),
      direction: out.direction,
    });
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
    const gross = grossByStakeholder[st.id] ?? new Decimal(0);
    const afterDw = afterDwByStakeholder[st.id] ?? new Decimal(0);
    const net = netByStakeholder[st.id] ?? new Decimal(0);
    const disp = dispByStakeholder[st.id] ?? new Decimal(0);
    const stAdj = adjMap.get(st.id);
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
      gross_outcome_idr: gross.toNumber(),
      after_deadweight_idr: afterDw.toNumber(),
      net_outcome_idr: net.toNumber(),
      deadweight_rate: stAdj?.deadweight.rate ?? 0,
      attribution_rate: stAdj?.attribution.other_rate ?? 0,
      displacement_idr: disp.toNumber(),
      social_value_idr: pv.toNumber(),
      ratio: inv.gt(0) ? pv.div(inv).toNumber() : null,
      value_per_idr1: totalInvDec.gt(0)
        ? pv.div(totalInvDec).toNumber()
        : 0,
      main_impact_description: stOutcomes || st.rationale,
      sdg_tags: stSdgs,
    };
  });

  // Deterministic sensitivity calculation (including 3.5% discount rate & +10pp DW/Attribution)
  const r35 = new Decimal(0.035);
  let pvAt35 = new Decimal(0);
  let pvConservativeDwAttr = new Decimal(0);
  for (const line of outcomeLines) {
    const netDec = new Decimal(line.net_outcome_idr);
    pvAt35 = pvAt35.plus(
      calculatePresentValue(netDec, line.horizon_years, r35, 1, "CONSTANT")
    );
    const dwPlus10 = Math.min(1, line.deadweight_rate + 0.1);
    const attrPlus10 = Math.min(1, line.attribution_rate + 0.1);
    const conservativeNet = new Decimal(line.gross_outcome_idr)
      .times(1 - dwPlus10)
      .times(1 - attrPlus10);
    pvConservativeDwAttr = pvConservativeDwAttr.plus(
      calculatePresentValue(conservativeNet, line.horizon_years, rDec, 1, "CONSTANT")
    );
  }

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
        ? pvAt35.div(totalInvDec).toNumber()
        : 0,
    },
    {
      parameter: "Deadweight & Atribusi",
      scenario: "+10 poin lebih konservatif",
      sroi_ratio: totalInvDec.gt(0)
        ? pvConservativeDwAttr.div(totalInvDec).toNumber()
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
      gross_outcome_idr: totalGrossDec.toNumber(),
      after_deadweight_idr: totalAfterDwDec.toNumber(),
      net_outcome_idr: totalNetDec.toNumber(),
      pv_benefit_idr: totalPvDec.toNumber(),
      npv_idr: npvDec.toNumber(),
      sroi_ratio: sroiRatio,
      net_sroi: netSroi,
    },
    by_stakeholder: byStakeholder,
    outcome_lines: outcomeLines,
    investment_lines: investmentLines,
    by_pillar: Object.entries(pillarAcc).map(([pillar, v]) => ({
      pillar,
      social_value_idr: v.toNumber(),
    })),
    negative_outcomes: negativeOutcomes,
    parameters: {
      discount_rate: rDec.toNumber(),
      horizon_years: horizonCap,
      drop_off:
        dropOffRate !== undefined
          ? `${new Decimal(dropOffRate).times(100).toDecimalPlaces(2).toString().replace(".", ",")}%/tahun`
          : "cutoff",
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
