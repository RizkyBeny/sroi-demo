import { prisma } from "./prisma";
import {
  calculateProgramSroi,
  type ProxyLookup,
  type QuestionAnalyticMeta,
  type ResponseInput,
  type SroiModelConfig,
} from "./sroiEngine";
import { emitRealtimeEvent } from "./realtime";

export async function recalculateProgramSroi(
  programId: string,
  waveId?: string
) {
  const program = await prisma.program.findUnique({
    where: { id: programId },
    include: {
      sroiModels: { orderBy: { version: "desc" }, take: 1 },
      stakeholderGroups: true,
      csrObjects: true,
    },
  });

  if (!program || program.sroiModels.length === 0) return null;
  const model = program.sroiModels[0];

  const allowedStatuses = model.includeSubmitted
    ? ["VERIFIED", "SUBMITTED"]
    : ["VERIFIED"];

  const responses = await prisma.surveyResponse.findMany({
    where: {
      programId,
      ...(waveId ? { waveId } : {}),
      status: { in: allowedStatuses },
    },
    include: {
      csrObject: { include: { objectType: true } },
      formVersion: { include: { questions: true } },
    },
  });

  // Build proxy lookup (latest version of each proxy in org)
  const proxies = await prisma.proxy.findMany({
    where: { orgId: program.orgId },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });

  const proxyLookup: ProxyLookup = {};
  for (const p of proxies) {
    const v = p.versions[0];
    if (v) {
      proxyLookup[p.code] = {
        valueIdr: v.valueIdr,
        unit: v.unit,
        name: p.name,
        source: v.source,
        version: v.version,
      };
    }
  }

  const questionsByStakeholder: Record<string, QuestionAnalyticMeta[]> = {};
  const engineInputs: ResponseInput[] = [];

  for (const r of responses) {
    const stakeholderCode = r.csrObject.objectType.code;
    const stakeholderName =
      program.stakeholderGroups.find((g) => g.code === stakeholderCode)?.name ??
      r.csrObject.objectType.name;

    if (!questionsByStakeholder[stakeholderCode]) {
      questionsByStakeholder[stakeholderCode] = r.formVersion.questions.map(
        (q) => ({
          code: q.code,
          label: q.label,
          type: q.type,
          pillar: q.pillar,
          sroiRole: q.sroiRole,
          correctionType: q.correctionType,
          stakeholderCode: q.stakeholderCode,
          valuationMethod: q.valuationMethod,
          proxyCode: q.proxyCode,
          sdgTags: q.sdgTagsJson ? JSON.parse(q.sdgTagsJson) : [],
          includeInSroi: q.includeInSroi,
        })
      );
    }

    const flags = JSON.parse(r.flagsJson || "[]") as unknown[];
    const answers = JSON.parse(r.answersJson || "{}") as Record<
      string,
      unknown
    >;

    engineInputs.push({
      id: r.id,
      csrObjectId: r.csrObjectId,
      stakeholderCode,
      stakeholderName,
      aidValue: r.csrObject.aidValue,
      status: r.status,
      flagsCount: flags.length,
      answers,
    });
  }

  const modelConfig: SroiModelConfig = {
    horizonYears: model.horizonYears,
    discountRate: model.discountRate,
    benefitStartYear: model.benefitStartYear,
    workHoursPerDay: model.workHoursPerDay,
    workWeeksPerYear: model.workWeeksPerYear,
    dropOffPolicy:
      model.dropOffPolicy === "LINEAR" ? "LINEAR" : "CONSTANT",
    eligibilityThreshold: model.eligibilityThreshold,
    seasonsPerYear: program.seasonsPerYear,
    includeSupporting: model.includeSupporting,
    extrapolateToActive: model.extrapolateToActive,
    totalActiveObjects: program.csrObjects.length,
  };

  const output = calculateProgramSroi(
    engineInputs,
    questionsByStakeholder,
    proxyLookup,
    modelConfig,
    program.totalInvestment
  );

  const saved = await prisma.sroiResult.create({
    data: {
      programId: program.id,
      waveId: waveId ?? null,
      sroiModelId: model.id,
      totalInvestment: output.totalInvestment,
      totalSocialValuePv: output.totalSocialValuePv,
      netSocialValue: output.netSocialValue,
      sroiRatio: output.sroiRatio,
      netSroiRatio: output.netSroiRatio,
      credibilityLevel: output.credibility.level,
      credibilityScore: output.credibility.score,
      credibilityJson: JSON.stringify(output.credibility),
      eligibilityStatus: output.eligibility.status,
      sensitivityJson: JSON.stringify(output.sensitivity),
      recommendationsJson: JSON.stringify(output.recommendations),
      sdgSummaryJson: JSON.stringify(output.sdgSummary),
      snapshotJson: JSON.stringify({
        model: modelConfig,
        responseIds: engineInputs.map((i) => i.id),
        pillarBreakdown: output.pillarBreakdown,
        extrapolationFactor: output.extrapolationFactor,
      }),
      lines: {
        create: output.lines.map((l) => ({
          stakeholderCode: l.stakeholderCode,
          stakeholderName: l.stakeholderName,
          investment: l.investment,
          socialValuePv: l.socialValuePv,
          sroiRatio: l.sroiRatio,
          valuePerIdr1: l.valuePerIdr1,
          impactSummary: l.impactSummary,
        })),
      },
    },
  });

  emitRealtimeEvent({
    type: "SROI_RECALCULATED",
    orgId: program.orgId,
    programId: program.id,
    message: `SROI ${program.name} dihitung ulang: ${output.sroiRatio
      .toFixed(2)
      .replace(".", ",")} : 1`,
  });

  return saved;
}
