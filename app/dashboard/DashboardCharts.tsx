"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatIDRCompact } from "@/lib/formatters";

interface StakeholderDatum {
  name: string;
  investment: number;
  socialValuePv: number;
}

interface PillarDatum {
  pillar: string;
  valuePv: number;
}

const stakeholderChartConfig = {
  investment: {
    label: "Investasi",
    color: "var(--chart-4)",
  },
  socialValuePv: {
    label: "Nilai Sosial (PV)",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

const pillarColors: Record<string, string> = {
  EKONOMI: "var(--chart-1)",
  SOSIAL: "var(--chart-2)",
  LINGKUNGAN: "var(--chart-3)",
};

const pillarChartConfig = {
  valuePv: {
    label: "Nilai Sosial (PV)",
  },
  EKONOMI: { label: "Ekonomi", color: "var(--chart-1)" },
  SOSIAL: { label: "Sosial", color: "var(--chart-2)" },
  LINGKUNGAN: { label: "Lingkungan", color: "var(--chart-3)" },
} satisfies ChartConfig;

export function DashboardCharts({
  stakeholderData,
  pillarData,
}: {
  stakeholderData: StakeholderDatum[];
  pillarData: PillarDatum[];
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-7">
      <Card className="surface-card rounded-2xl lg:col-span-4">
        <CardHeader>
          <CardTitle className="text-base">
            Investasi vs Nilai Sosial per Pemangku Kepentingan
          </CardTitle>
          <CardDescription>
            Perbandingan nilai kini manfaat sosial (PV) terhadap investasi
            teralokasi (IDR)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {stakeholderData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-muted-foreground">
              Belum ada hasil perhitungan SROI terverifikasi.
            </div>
          ) : (
            <ChartContainer
              config={stakeholderChartConfig}
              className="h-64 w-full"
            >
              <BarChart
                data={stakeholderData}
                margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  fontSize={12}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  tickFormatter={(v) => formatIDRCompact(v)}
                  width={76}
                />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      formatter={(value) => formatIDRCompact(Number(value))}
                    />
                  }
                />
                <Bar
                  dataKey="investment"
                  fill="var(--color-investment)"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="socialValuePv"
                  fill="var(--color-socialValuePv)"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>

      <Card className="surface-card rounded-2xl lg:col-span-3">
        <CardHeader>
          <CardTitle className="text-base">Distribusi Nilai per Pilar</CardTitle>
          <CardDescription>
            Proporsi nilai sosial (PV) berdasarkan pilar Ekonomi, Sosial, dan
            Lingkungan
          </CardDescription>
        </CardHeader>
        <CardContent>
          {pillarData.every((p) => p.valuePv <= 0) ? (
            <div className="h-64 flex items-center justify-center text-sm text-muted-foreground">
              Belum ada data pilar.
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <ChartContainer
                config={pillarChartConfig}
                className="h-48 w-full max-w-[240px]"
              >
                <PieChart>
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        formatter={(value) => formatIDRCompact(Number(value))}
                      />
                    }
                  />
                  <Pie
                    data={pillarData}
                    dataKey="valuePv"
                    nameKey="pillar"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {pillarData.map((entry) => (
                      <Cell
                        key={entry.pillar}
                        fill={pillarColors[entry.pillar] ?? "var(--chart-1)"}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ChartContainer>
              <div className="w-full grid grid-cols-3 gap-2 text-center">
                {pillarData.map((p) => (
                  <div
                    key={p.pillar}
                    className="rounded-xl bg-muted/50 px-2 py-1.5"
                  >
                    <p className="text-[11px] font-medium text-muted-foreground">
                      {p.pillar}
                    </p>
                    <p className="text-xs font-semibold tabular-nums mt-0.5">
                      {formatIDRCompact(p.valuePv)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
