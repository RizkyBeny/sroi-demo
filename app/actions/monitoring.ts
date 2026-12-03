"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/app/lib/prisma";
import { requireSession } from "@/app/lib/auth";
import { assertPermission } from "@/app/lib/acl";
import { recordAuditLog } from "@/app/lib/auditLog";
import { emitRealtimeEvent } from "@/app/lib/realtime";

export async function addMilestoneAction(input: {
  programId: string;
  title: string;
  targetDate: string;
  criteria?: string;
}) {
  const session = await requireSession();
  assertPermission(session, "monitoring:write");

  await prisma.milestone.create({
    data: {
      programId: input.programId,
      title: input.title,
      targetDate: new Date(input.targetDate),
      criteria: input.criteria || null,
      status: "IN_PROGRESS",
    },
  });

  revalidatePath(`/programs/${input.programId}`);
  revalidatePath(`/programs/${input.programId}/monitoring`);
  return { ok: true };
}

export async function toggleMilestoneStatusAction(
  milestoneId: string,
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "DELAYED"
) {
  const session = await requireSession();
  assertPermission(session, "monitoring:write");

  const m = await prisma.milestone.update({
    where: { id: milestoneId },
    data: {
      status,
      completedAt: status === "COMPLETED" ? new Date() : null,
    },
  });

  revalidatePath(`/programs/${m.programId}`);
  revalidatePath(`/programs/${m.programId}/monitoring`);
  return { ok: true };
}

export async function recordCheckinIndicatorAction(input: {
  programId: string;
  csrObjectId: string;
  metricCode: string;
  metricLabel: string;
  value: number;
  unit: string;
  note?: string;
}) {
  const session = await requireSession();
  assertPermission(session, "monitoring:write");

  await prisma.monitoringIndicator.create({
    data: {
      programId: input.programId,
      csrObjectId: input.csrObjectId,
      metricCode: input.metricCode,
      metricLabel: input.metricLabel,
      value: input.value,
      unit: input.unit,
      note: input.note || null,
    },
  });

  // Rule-based alert: survival_rate < 75%
  if (input.metricCode === "survival_rate" && input.value < 75) {
    const obj = await prisma.csrObject.findUnique({
      where: { id: input.csrObjectId },
    });
    await prisma.alert.create({
      data: {
        programId: input.programId,
        csrObjectId: input.csrObjectId,
        severity: "HIGH",
        code: "LOW_SURVIVAL_RATE",
        title: `Tingkat Hidup Bibit Rendah (${input.value}%)`,
        message: `${obj?.name ?? "Objek"} mencatat tingkat hidup ${input.value}%, di bawah ambang 75%.`,
      },
    });
    await prisma.csrObject.update({
      where: { id: input.csrObjectId },
      data: { healthStatus: "BERISIKO" },
    });
  }

  emitRealtimeEvent({
    type: "OBJECT_UPDATED",
    orgId: session.orgId,
    programId: input.programId,
    message: `Check-in monitoring ${input.metricLabel}: ${input.value} ${input.unit}`,
  });

  revalidatePath(`/programs/${input.programId}`);
  revalidatePath(`/programs/${input.programId}/monitoring`);
  revalidatePath(`/objects/${input.csrObjectId}`);
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function resolveAlertAction(alertId: string) {
  const session = await requireSession();
  assertPermission(session, "monitoring:write");

  const alert = await prisma.alert.update({
    where: { id: alertId },
    data: { isResolved: true, resolvedAt: new Date() },
  });

  revalidatePath(`/programs/${alert.programId}`);
  revalidatePath(`/programs/${alert.programId}/monitoring`);
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function publishReportAction(input: {
  programId: string;
  sroiResultId: string;
  title: string;
}) {
  const session = await requireSession();
  assertPermission(session, "report:publish");

  const result = await prisma.sroiResult.findFirst({
    where: { id: input.sroiResultId, programId: input.programId },
    include: {
      program: {
        include: { organization: true, stakeholderGroups: true, csrObjects: true },
      },
      sroiModel: true,
      lines: true,
    },
  });
  if (!result) return { ok: false, error: "Hasil SROI tidak ditemukan" };

  const existingCount = await prisma.report.count({
    where: { programId: input.programId },
  });

  const snapshot = {
    organization: {
      name: result.program.organization.name,
      address: result.program.organization.address,
    },
    program: {
      name: result.program.name,
      code: result.program.code,
      region: result.program.region,
      description: result.program.description,
      startDate: result.program.startDate,
      totalObjects: result.program.csrObjects.length,
    },
    model: result.sroiModel,
    result: {
      id: result.id,
      totalInvestment: result.totalInvestment,
      totalSocialValuePv: result.totalSocialValuePv,
      netSocialValue: result.netSocialValue,
      sroiRatio: result.sroiRatio,
      netSroiRatio: result.netSroiRatio,
      credibilityLevel: result.credibilityLevel,
      credibilityScore: result.credibilityScore,
      credibility: JSON.parse(result.credibilityJson || "{}"),
      eligibilityStatus: result.eligibilityStatus,
      sensitivity: JSON.parse(result.sensitivityJson || "[]"),
      recommendations: JSON.parse(result.recommendationsJson || "[]"),
      sdgSummary: JSON.parse(result.sdgSummaryJson || "[]"),
      lines: result.lines,
      calculatedAt: result.calculatedAt,
    },
  };

  const report = await prisma.report.create({
    data: {
      programId: input.programId,
      sroiResultId: result.id,
      title: input.title,
      versionLabel: `v1.${existingCount + 1}`,
      publishedBy: session.userId,
      snapshotJson: JSON.stringify(snapshot),
    },
  });

  await recordAuditLog({
    orgId: session.orgId,
    userId: session.userId,
    entityType: "Report",
    entityId: report.id,
    action: "PUBLISH_IMMUTABLE",
    newValue: { title: report.title, versionLabel: report.versionLabel },
  });

  emitRealtimeEvent({
    type: "REPORT_PUBLISHED",
    orgId: session.orgId,
    programId: input.programId,
    message: `Laporan "${report.title}" diterbitkan`,
  });

  revalidatePath(`/programs/${input.programId}`);
  revalidatePath("/reports");
  return { ok: true, reportId: report.id };
}
