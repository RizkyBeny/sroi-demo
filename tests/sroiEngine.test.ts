import { describe, expect, it } from "vitest";
import {
  calculateProgramSroi,
  calculateResponseSroi,
  type QuestionAnalyticMeta,
  type SroiModelConfig,
} from "../app/lib/sroiEngine";

const baseModel: SroiModelConfig = {
  horizonYears: 8,
  discountRate: 0.1,
  benefitStartYear: 1,
  workHoursPerDay: 8,
  workWeeksPerYear: 52,
  dropOffPolicy: "CONSTANT",
  eligibilityThreshold: 1.0,
  seasonsPerYear: 2,
  includeSupporting: false,
  extrapolateToActive: false,
};

const workedQuestions: QuestionAnalyticMeta[] = [
  {
    code: "biaya_tambahan",
    label: "Biaya Tambahan",
    type: "currency_idr",
    pillar: "EKONOMI",
    sroiRole: "COST",
    valuationMethod: "DIRECT_IDR",
    includeInSroi: true,
  },
  {
    code: "tambahan_pendapatan",
    label: "Tambahan Pendapatan Bersih",
    type: "currency_idr",
    pillar: "EKONOMI",
    sroiRole: "BENEFIT",
    valuationMethod: "DIRECT_IDR",
    sdgTags: ["SDG 1", "SDG 8"],
    includeInSroi: true,
  },
  {
    code: "hemat_bibit",
    label: "Hemat Beli Bibit",
    type: "currency_idr",
    pillar: "EKONOMI",
    sroiRole: "BENEFIT",
    valuationMethod: "DIRECT_IDR",
    includeInSroi: true,
  },
  {
    code: "deadweight",
    label: "Deadweight",
    type: "percent",
    pillar: "KOREKSI",
    sroiRole: "CORRECTION",
    correctionType: "DEADWEIGHT",
    includeInSroi: true,
  },
  {
    code: "attribution",
    label: "Attribution",
    type: "percent",
    pillar: "KOREKSI",
    sroiRole: "CORRECTION",
    correctionType: "ATTRIBUTION",
    includeInSroi: true,
  },
  {
    code: "displacement",
    label: "Displacement",
    type: "currency_idr",
    pillar: "KOREKSI",
    sroiRole: "CORRECTION",
    correctionType: "DISPLACEMENT",
    includeInSroi: true,
  },
  {
    code: "horizon",
    label: "Masa Panen Optimal",
    type: "number",
    pillar: "KOREKSI",
    sroiRole: "CORRECTION",
    correctionType: "DROPOFF",
    includeInSroi: true,
  },
];

describe("SROI Engine (PRD Spesifikasi Perhitungan)", () => {
  it("matches PRD worked example (6,06 : 1)", () => {
    const res = calculateResponseSroi(
      {
        id: "resp-1",
        csrObjectId: "obj-1",
        stakeholderCode: "PETANI",
        stakeholderName: "Petani",
        aidValue: 3_000_000,
        status: "VERIFIED",
        flagsCount: 0,
        answers: {
          biaya_tambahan: 1_000_000,
          tambahan_pendapatan: 6_000_000,
          hemat_bibit: 1_000_000,
          deadweight: 20,
          attribution: 10,
          displacement: 500_000,
          horizon: 8,
        },
      },
      workedQuestions,
      {},
      baseModel
    );

    expect(res.breakdown.grossBenefitAnnual).toBe(7_000_000);
    expect(res.breakdown.netBenefitAnnual).toBe(4_540_000);
    expect(res.breakdown.investment).toBe(4_000_000);
    expect(res.breakdown.pvBenefit).toBeCloseTo(24_220_564.94, 1);
    expect(res.breakdown.sroiRatio).toBeCloseTo(6.055, 2);
  });

  it("handles zero investment stakeholder group as null ratio (N/A) while contributing to total", () => {
    const output = calculateProgramSroi(
      [
        {
          id: "r1",
          csrObjectId: "o1",
          stakeholderCode: "PETANI",
          stakeholderName: "Petani",
          aidValue: 4_000_000,
          status: "VERIFIED",
          flagsCount: 0,
          answers: {
            tambahan_pendapatan: 7_000_000,
            deadweight: 20,
            attribution: 10,
            displacement: 500_000,
            horizon: 8,
          },
        },
        {
          id: "r2",
          csrObjectId: "o2",
          stakeholderCode: "LINGKUNGAN",
          stakeholderName: "Lingkungan",
          aidValue: 0,
          status: "VERIFIED",
          flagsCount: 0,
          answers: {
            tambahan_pendapatan: 1_000_000,
            horizon: 5,
          },
        },
      ],
      {
        PETANI: workedQuestions,
        LINGKUNGAN: workedQuestions,
      },
      {},
      baseModel
    );

    const envLine = output.lines.find((l) => l.stakeholderCode === "LINGKUNGAN");
    expect(envLine?.sroiRatio).toBeNull();
    expect(envLine?.socialValuePv).toBeGreaterThan(0);
    expect(output.sroiRatio).toBeGreaterThan(6.05);
    expect(output.eligibility.status).toBe("WORTH_IT");
    expect(output.sensitivity.length).toBe(6);
  });
});
