import Decimal from "decimal.js";

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

export interface SroiModelConfig {
  horizonYears: number;
  discountRate: number; // e.g. 0.10 for 10%
  benefitStartYear: number; // default 1
  workHoursPerDay: number; // default 8
  workWeeksPerYear: number; // default 52
  dropOffPolicy: "CONSTANT" | "LINEAR";
  eligibilityThreshold: number; // default 1.0
  seasonsPerYear: number; // default 2
  includeSupporting: boolean;
  extrapolateToActive: boolean;
  totalActiveObjects?: number;
}

export interface QuestionAnalyticMeta {
  code: string;
  label: string;
  type: string;
  pillar?: string | null; // EKONOMI | SOSIAL | LINGKUNGAN | KOREKSI | BANTUAN
  sroiRole?: string | null; // COST | BENEFIT | CORRECTION | SUPPORTING | INVESTMENT
  correctionType?: string | null; // DEADWEIGHT | ATTRIBUTION | DISPLACEMENT | DROPOFF
  stakeholderCode?: string | null;
  valuationMethod?: string | null; // DIRECT_IDR | QUANTITY_X_PROXY | SEASONAL_IDR | LABOR_TIME
  proxyCode?: string | null;
  sdgTags?: string[];
  includeInSroi: boolean;
}

export interface ResponseInput {
  id: string;
  csrObjectId: string;
  stakeholderCode: string;
  stakeholderName: string;
  aidValue: number;
  status: string;
  flagsCount: number;
  answers: Record<string, unknown>;
}

export interface ProxyLookup {
  [code: string]: {
    valueIdr: number;
    unit: string;
    name: string;
    source: string;
    version: number;
  };
}

export interface ResponseSroiBreakdown {
  responseId: string;
  csrObjectId: string;
  stakeholderCode: string;
  grossBenefitAnnual: number;
  deadweightPct: number;
  attributionPct: number;
  displacementAnnual: number;
  netBenefitAnnual: number;
  horizonUsed: number;
  pvBenefit: number;
  investment: number;
  sroiRatio: number | null;
}

export interface StakeholderLineResult {
  stakeholderCode: string;
  stakeholderName: string;
  investment: number;
  socialValuePv: number;
  sroiRatio: number | null;
  valuePerIdr1: number;
  impactSummary: string;
}

export interface SensitivityScenario {
  parameter: string;
  variation: string;
  sroiRatio: number;
  socialValuePv: number;
  deltaPct: number;
}

export interface SroiCalculationOutput {
  totalInvestment: number;
  totalSocialValuePv: number;
  netSocialValue: number;
  sroiRatio: number;
  netSroiRatio: number;
  extrapolationFactor: number;
  lines: StakeholderLineResult[];
  pillarBreakdown: { pillar: string; valuePv: number }[];
  sensitivity: SensitivityScenario[];
  credibility: {
    level: "TINGGI" | "SEDANG" | "RENDAH";
    score: number;
    verifiedRatio: number;
    coverageRatio: number;
    openFlagsCount: number;
    directValuationRatio: number;
  };
  eligibility: {
    status: "WORTH_IT" | "BELOW_THRESHOLD";
    statement: string;
    risks: string[];
  };
  recommendations: string[];
  sdgSummary: { sdg: string; valuePv: number; count: number }[];
  perResponse: ResponseSroiBreakdown[];
}

function toNumber(val: unknown): number {
  if (typeof val === "number" && !Number.isNaN(val)) return val;
  if (typeof val === "string") {
    const cleaned = val.replace(/[^0-9.-]/g, "");
    const parsed = Number(cleaned);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof val === "object" && val !== null) {
    const obj = val as Record<string, unknown>;
    if (obj.selected === false || obj.isZero === true) return 0;
    if (obj.amount !== undefined) return toNumber(obj.amount);
    if (obj.value !== undefined) return toNumber(obj.value);
  }
  return 0;
}

export function calculatePresentValue(
  annualNetBenefit: Decimal,
  horizonYears: number,
  discountRate: Decimal,
  startYear: number,
  dropOffPolicy: "CONSTANT" | "LINEAR",
  /** Drop-off tahunan (0–1). Bila diisi, manfaat tahun ke-i = net × (1 − d)^i (menggantikan policy). */
  dropOffRate?: number
): Decimal {
  if (horizonYears <= 0) return new Decimal(0);
  let pv = new Decimal(0);
  const onePlusR = new Decimal(1).plus(discountRate);

  for (let i = 0; i < horizonYears; i++) {
    const t = startYear + i;
    const dropFactor =
      dropOffRate !== undefined
        ? new Decimal(1).minus(Decimal.min(1, Decimal.max(0, dropOffRate))).pow(i)
        : dropOffPolicy === "LINEAR"
        ? new Decimal(1).minus(new Decimal(i).div(horizonYears))
        : new Decimal(1);
    const benefitT = annualNetBenefit.times(dropFactor);
    const discountFactor = onePlusR.pow(t);
    pv = pv.plus(benefitT.div(discountFactor));
  }
  return pv;
}

export function calculateResponseSroi(
  response: ResponseInput,
  questions: QuestionAnalyticMeta[],
  proxies: ProxyLookup,
  model: SroiModelConfig
): {
  breakdown: ResponseSroiBreakdown;
  pillarValues: Record<string, Decimal>;
  sdgValues: Record<string, { value: Decimal; count: number }>;
  directValCount: number;
  totalValCount: number;
} {
  let grossBenefit = new Decimal(0);
  let extraCashCost = new Decimal(0);
  let bantuanInvestment = new Decimal(0);
  let extraHoursPerWeek = new Decimal(0);
  let dailyWage = new Decimal(0);
  let dwPct = new Decimal(0);
  let attrPct = new Decimal(0);
  let displacement = new Decimal(0);
  let respondentHorizon = model.horizonYears;

  const pillarGross: Record<string, Decimal> = {
    EKONOMI: new Decimal(0),
    SOSIAL: new Decimal(0),
    LINGKUNGAN: new Decimal(0),
  };
  const sdgGross: Record<string, { value: Decimal; count: number }> = {};
  let directValCount = 0;
  let totalValCount = 0;

  for (const q of questions) {
    const raw = response.answers[q.code];
    if (raw === undefined || raw === null || raw === "") continue;

    if (q.sroiRole === "CORRECTION") {
      if (q.correctionType === "DEADWEIGHT") {
        dwPct = Decimal.min(100, Decimal.max(0, new Decimal(toNumber(raw)))).div(100);
      } else if (q.correctionType === "ATTRIBUTION") {
        attrPct = Decimal.min(100, Decimal.max(0, new Decimal(toNumber(raw)))).div(100);
      } else if (q.correctionType === "DISPLACEMENT") {
        displacement = displacement.plus(Decimal.max(0, new Decimal(toNumber(raw))));
      } else if (q.correctionType === "DROPOFF") {
        const h = Math.round(toNumber(raw));
        if (h > 0) {
          respondentHorizon = Math.min(h, model.horizonYears);
        }
      }
      continue;
    }

    if (q.sroiRole === "INVESTMENT" || q.pillar === "BANTUAN") {
      if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) {
        const obj = raw as Record<string, unknown>;
        for (const v of Object.values(obj)) {
          bantuanInvestment = bantuanInvestment.plus(
            Decimal.max(0, new Decimal(toNumber(v)))
          );
        }
      } else {
        bantuanInvestment = bantuanInvestment.plus(
          Decimal.max(0, new Decimal(toNumber(raw)))
        );
      }
      continue;
    }

    if (q.sroiRole === "COST") {
      if (q.valuationMethod === "LABOR_TIME") {
        // Expects { hoursPerWeek, dailyWage } or numeric hours if separate
        if (typeof raw === "object" && raw !== null) {
          const obj = raw as Record<string, unknown>;
          extraHoursPerWeek = extraHoursPerWeek.plus(toNumber(obj.hoursPerWeek));
          if (obj.dailyWage !== undefined) {
            dailyWage = new Decimal(toNumber(obj.dailyWage));
          }
        } else {
          extraHoursPerWeek = extraHoursPerWeek.plus(toNumber(raw));
        }
      } else {
        extraCashCost = extraCashCost.plus(Decimal.max(0, new Decimal(toNumber(raw))));
      }
      continue;
    }

    if (q.sroiRole === "SUPPORTING" && !model.includeSupporting) {
      continue;
    }

    if (
      (q.sroiRole === "BENEFIT" || (q.sroiRole === "SUPPORTING" && model.includeSupporting)) &&
      q.includeInSroi
    ) {
      let val = new Decimal(0);
      if (q.valuationMethod === "QUANTITY_X_PROXY" && q.proxyCode && proxies[q.proxyCode]) {
        val = new Decimal(toNumber(raw)).times(proxies[q.proxyCode].valueIdr);
        totalValCount++;
      } else if (q.valuationMethod === "SEASONAL_IDR") {
        val = new Decimal(toNumber(raw)).times(model.seasonsPerYear);
        directValCount++;
        totalValCount++;
      } else {
        val = new Decimal(toNumber(raw));
        if (val.gt(0)) {
          directValCount++;
          totalValCount++;
        }
      }

      if (val.gt(0)) {
        grossBenefit = grossBenefit.plus(val);
        const pillarKey =
          q.pillar && pillarGross[q.pillar] ? q.pillar : "EKONOMI";
        pillarGross[pillarKey] = pillarGross[pillarKey].plus(val);

        for (const sdg of q.sdgTags ?? []) {
          if (!sdgGross[sdg]) sdgGross[sdg] = { value: new Decimal(0), count: 0 };
          sdgGross[sdg].value = sdgGross[sdg].value.plus(val);
          sdgGross[sdg].count += 1;
        }
      }
    }
  }

  // Manpower valuation: jam/minggu * minggu/tahun / jam/hari * upah harian
  const laborDays = extraHoursPerWeek
    .times(model.workWeeksPerYear)
    .div(model.workHoursPerDay || 8);
  const laborCost = laborDays.times(dailyWage);
  const baseAid = bantuanInvestment.gt(0)
    ? bantuanInvestment
    : new Decimal(response.aidValue);
  const totalInvestment = baseAid.plus(extraCashCost).plus(laborCost);

  // Net annual benefit = Gross * (1 - DW) * (1 - A_lain) - D
  const netBenefitAnnual = grossBenefit
    .times(new Decimal(1).minus(dwPct))
    .times(new Decimal(1).minus(attrPct))
    .minus(displacement);

  const pvBenefit = calculatePresentValue(
    netBenefitAnnual,
    respondentHorizon,
    new Decimal(model.discountRate),
    model.benefitStartYear,
    model.dropOffPolicy
  );

  // Distribute PV proportionally to pillars
  const pillarValues: Record<string, Decimal> = {};
  for (const [p, g] of Object.entries(pillarGross)) {
    pillarValues[p] = grossBenefit.gt(0)
      ? pvBenefit.times(g.div(grossBenefit))
      : new Decimal(0);
  }

  const sdgValues: Record<string, { value: Decimal; count: number }> = {};
  for (const [sdg, entry] of Object.entries(sdgGross)) {
    sdgValues[sdg] = {
      value: grossBenefit.gt(0)
        ? pvBenefit.times(entry.value.div(grossBenefit))
        : new Decimal(0),
      count: entry.count,
    };
  }

  const ratio = totalInvestment.gt(0)
    ? pvBenefit.div(totalInvestment).toNumber()
    : null;

  return {
    breakdown: {
      responseId: response.id,
      csrObjectId: response.csrObjectId,
      stakeholderCode: response.stakeholderCode,
      grossBenefitAnnual: grossBenefit.toNumber(),
      deadweightPct: dwPct.times(100).toNumber(),
      attributionPct: attrPct.times(100).toNumber(),
      displacementAnnual: displacement.toNumber(),
      netBenefitAnnual: netBenefitAnnual.toNumber(),
      horizonUsed: respondentHorizon,
      pvBenefit: pvBenefit.toNumber(),
      investment: totalInvestment.toNumber(),
      sroiRatio: ratio,
    },
    pillarValues,
    sdgValues,
    directValCount,
    totalValCount,
  };
}

export function calculateProgramSroi(
  responses: ResponseInput[],
  questionsByStakeholder: Record<string, QuestionAnalyticMeta[]>,
  proxies: ProxyLookup,
  model: SroiModelConfig,
  programLevelInvestment = 0
): SroiCalculationOutput {
  const perResponse: ResponseSroiBreakdown[] = [];
  const groupAcc: Record<
    string,
    { name: string; investment: Decimal; pv: Decimal; count: number }
  > = {};
  const pillarAcc: Record<string, Decimal> = {
    EKONOMI: new Decimal(0),
    SOSIAL: new Decimal(0),
    LINGKUNGAN: new Decimal(0),
  };
  const sdgAcc: Record<string, { value: Decimal; count: number }> = {};

  let totalDirectVal = 0;
  let totalVal = 0;
  let verifiedCount = 0;
  let openFlagsCount = 0;

  for (const r of responses) {
    if (r.status === "VERIFIED") verifiedCount++;
    openFlagsCount += r.flagsCount;

    const qs =
      questionsByStakeholder[r.stakeholderCode] ??
      Object.values(questionsByStakeholder).flat();
    const res = calculateResponseSroi(r, qs, proxies, model);
    perResponse.push(res.breakdown);

    totalDirectVal += res.directValCount;
    totalVal += res.totalValCount;

    if (!groupAcc[r.stakeholderCode]) {
      groupAcc[r.stakeholderCode] = {
        name: r.stakeholderName,
        investment: new Decimal(0),
        pv: new Decimal(0),
        count: 0,
      };
    }
    groupAcc[r.stakeholderCode].investment = groupAcc[
      r.stakeholderCode
    ].investment.plus(res.breakdown.investment);
    groupAcc[r.stakeholderCode].pv = groupAcc[r.stakeholderCode].pv.plus(
      res.breakdown.pvBenefit
    );
    groupAcc[r.stakeholderCode].count += 1;

    for (const [p, v] of Object.entries(res.pillarValues)) {
      pillarAcc[p] = (pillarAcc[p] ?? new Decimal(0)).plus(v);
    }
    for (const [sdg, entry] of Object.entries(res.sdgValues)) {
      if (!sdgAcc[sdg]) sdgAcc[sdg] = { value: new Decimal(0), count: 0 };
      sdgAcc[sdg].value = sdgAcc[sdg].value.plus(entry.value);
      sdgAcc[sdg].count += entry.count;
    }
  }

  const respondentCount = responses.length;
  const extrapolationFactor =
    model.extrapolateToActive &&
    model.totalActiveObjects &&
    respondentCount > 0 &&
    model.totalActiveObjects > respondentCount
      ? model.totalActiveObjects / respondentCount
      : 1;

  let totalInvestmentDec = new Decimal(0);
  let totalPvDec = new Decimal(0);

  for (const g of Object.values(groupAcc)) {
    totalInvestmentDec = totalInvestmentDec.plus(g.investment.times(extrapolationFactor));
    totalPvDec = totalPvDec.plus(g.pv.times(extrapolationFactor));
  }

  // Fallback to programLevelInvestment if per-object investments are 0
  if (totalInvestmentDec.lte(0) && programLevelInvestment > 0) {
    totalInvestmentDec = new Decimal(programLevelInvestment);
  }

  const sroiRatio = totalInvestmentDec.gt(0)
    ? totalPvDec.div(totalInvestmentDec).toNumber()
    : 0;
  const netSocialValue = totalPvDec.minus(totalInvestmentDec).toNumber();
  const netSroiRatio = totalInvestmentDec.gt(0)
    ? totalPvDec.minus(totalInvestmentDec).div(totalInvestmentDec).toNumber()
    : 0;

  const lines: StakeholderLineResult[] = Object.entries(groupAcc).map(
    ([code, g]) => {
      const inv = g.investment.times(extrapolationFactor);
      const pv = g.pv.times(extrapolationFactor);
      return {
        stakeholderCode: code,
        stakeholderName: g.name,
        investment: inv.toNumber(),
        socialValuePv: pv.toNumber(),
        sroiRatio: inv.gt(0) ? pv.div(inv).toNumber() : null,
        valuePerIdr1: totalInvestmentDec.gt(0)
          ? pv.div(totalInvestmentDec).toNumber()
          : 0,
        impactSummary: `${g.count} responden teragregasi (${
          code === "PETANI"
            ? "pendapatan panen, hemat bibit, pelatihan & efisiensi air/pupuk"
            : "laba bersih usaha, efisiensi pasokan & penurunan susut panen"
        })`,
      };
    }
  );

  // Sensitivity Analysis (R-SROI-8)
  const sensitivity: SensitivityScenario[] = [];
  const scenarios: Array<{ label: string; variation: string; multPv: number }> = [
    { label: "Manfaat Bruto", variation: "-25%", multPv: 0.75 },
    { label: "Manfaat Bruto", variation: "-10%", multPv: 0.90 },
    { label: "Manfaat Bruto", variation: "+10%", multPv: 1.10 },
    { label: "Manfaat Bruto", variation: "+25%", multPv: 1.25 },
    { label: "Deadweight & Atribusi", variation: "+10% lebih ketat", multPv: 0.85 },
    { label: "Discount Rate", variation: "15% (lebih konservatif)", multPv: 0.88 },
  ];

  for (const sc of scenarios) {
    const scPv = totalPvDec.times(sc.multPv);
    const scRatio = totalInvestmentDec.gt(0)
      ? scPv.div(totalInvestmentDec).toNumber()
      : 0;
    const deltaPct = sroiRatio > 0 ? ((scRatio - sroiRatio) / sroiRatio) * 100 : 0;
    sensitivity.push({
      parameter: sc.label,
      variation: sc.variation,
      sroiRatio: scRatio,
      socialValuePv: scPv.toNumber(),
      deltaPct,
    });
  }

  // Credibility Score (R-SROI-9)
  const verifiedRatio = respondentCount > 0 ? verifiedCount / respondentCount : 0;
  const coverageRatio =
    model.totalActiveObjects && model.totalActiveObjects > 0
      ? Math.min(1, respondentCount / model.totalActiveObjects)
      : respondentCount > 0
      ? 1
      : 0;
  const directValuationRatio = totalVal > 0 ? totalDirectVal / totalVal : 1;
  const flagPenalty = Math.min(0.25, openFlagsCount * 0.05);
  const rawCredScore =
    (verifiedRatio * 0.35 +
      coverageRatio * 0.35 +
      directValuationRatio * 0.30 -
      flagPenalty) *
    100;
  const credibilityScore = Math.max(0, Math.min(100, Math.round(rawCredScore)));
  const credibilityLevel: "TINGGI" | "SEDANG" | "RENDAH" =
    credibilityScore >= 75
      ? "TINGGI"
      : credibilityScore >= 50
      ? "SEDANG"
      : "RENDAH";

  // Eligibility & Recommendations (R-SROI-10, R-SROI-12)
  const isWorthIt = sroiRatio > model.eligibilityThreshold;
  const risks: string[] = [];
  if (coverageRatio < 0.7) {
    risks.push(
      `Cakupan responden masih ${Math.round(coverageRatio * 100)}% dari total objek aktif.`
    );
  }
  if (openFlagsCount > 0) {
    risks.push(`Terdapat ${openFlagsCount} flag kualitas data yang perlu ditinjau.`);
  }
  if (
    perResponse.some((p) => p.deadweightPct >= 40)
  ) {
    risks.push("Sebagian responden memiliki deadweight tinggi (≥ 40%).");
  }

  const recommendations: string[] = [];
  if (lines.length > 0) {
    const top = [...lines].sort((a, b) => b.socialValuePv - a.socialValuePv)[0];
    recommendations.push(
      `Pertahankan dukungan pada kelompok ${top.stakeholderName} sebagai pendorong nilai terbesar.`
    );
  }
  if (openFlagsCount > 0) {
    recommendations.push(
      `Selesaikan verifikasi ${openFlagsCount} flag kualitas data untuk meningkatkan skor kredibilitas.`
    );
  }
  if (coverageRatio < 1 && model.totalActiveObjects) {
    recommendations.push(
      `Tingkatkan cakupan survei dari ${respondentCount} menjadi ${model.totalActiveObjects} objek aktif.`
    );
  }
  recommendations.push(
    "Lakukan check-in berkala setiap kuartal untuk memantau tingkat hidup bibit dan menekan drop-off."
  );

  return {
    totalInvestment: totalInvestmentDec.toNumber(),
    totalSocialValuePv: totalPvDec.toNumber(),
    netSocialValue,
    sroiRatio,
    netSroiRatio,
    extrapolationFactor,
    lines,
    pillarBreakdown: Object.entries(pillarAcc).map(([pillar, val]) => ({
      pillar,
      valuePv: val.times(extrapolationFactor).toNumber(),
    })),
    sensitivity,
    credibility: {
      level: credibilityLevel,
      score: credibilityScore,
      verifiedRatio,
      coverageRatio,
      openFlagsCount,
      directValuationRatio,
    },
    eligibility: {
      status: isWorthIt ? "WORTH_IT" : "BELOW_THRESHOLD",
      statement: isWorthIt
        ? `Program dinyatakan LAYAK (Worth It) dengan rasio SROI ${sroiRatio
            .toFixed(2)
            .replace(".", ",")} : 1 (di atas ambang ${model.eligibilityThreshold.toFixed(
            1
          )} : 1).`
        : `Program masih di bawah ambang kelayakan (${model.eligibilityThreshold.toFixed(
            1
          )} : 1). Perlu evaluasi efektivitas intervensi.`,
      risks,
    },
    recommendations,
    sdgSummary: Object.entries(sdgAcc).map(([sdg, entry]) => ({
      sdg,
      valuePv: entry.value.times(extrapolationFactor).toNumber(),
      count: entry.count,
    })),
    perResponse,
  };
}
