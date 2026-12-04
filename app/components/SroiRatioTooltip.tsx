"use client";

import type * as React from "react";
import { HelpCircle } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatIDRCompact } from "@/lib/formatters";

export function FormulaTooltip({
  ariaLabel,
  children,
}: {
  ariaLabel: string;
  children: React.ReactNode;
}) {
  return (
    <TooltipProvider delay={150}>
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              aria-label={ariaLabel}
              className="no-print inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring p-0.5 align-middle"
            >
              <HelpCircle className="size-3.5" aria-hidden="true" />
            </button>
          }
        />
        <TooltipContent className="max-w-sm p-3.5 text-xs leading-relaxed">
          <div className="space-y-2 text-left">{children}</div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export function SroiRatioTooltip({
  pvBenefit,
  investment,
  ratio,
}: {
  pvBenefit?: number;
  investment?: number;
  ratio?: number;
}) {
  const hasNumbers =
    typeof pvBenefit === "number" &&
    typeof investment === "number" &&
    investment > 0;

  return (
    <FormulaTooltip ariaLabel="Penjelasan cara hitung Rasio SROI">
      <p className="font-semibold">Rumus Penghitungan SROI</p>
      <div className="font-mono text-[11px] bg-background/15 rounded-md p-2 space-y-1">
        <div>Rasio SROI = PV Manfaat Total ÷ Total Investasi</div>
        <div>PV Manfaat Total = ∑ PV_outcome − ∑ PV_displacement</div>
      </div>
      {hasNumbers && (
        <p className="font-mono text-[11px] bg-background/15 rounded-md px-2 py-1 whitespace-nowrap">
          {formatIDRCompact(pvBenefit)} ÷ {formatIDRCompact(investment)} ={" "}
          {(ratio ?? pvBenefit / investment).toFixed(2).replace(".", ",")} : 1
        </p>
      )}
      <p className="opacity-90 text-[11px]">
        <strong>PV_outcome</strong> adalah nilai kini manfaat bersih per outcome
        setelah koreksi (Deadweight, Atribusi, Drop-off) &amp; diskonto selama
        horizon program.
      </p>
    </FormulaTooltip>
  );
}

export function FormulaInfoTooltip({
  ariaLabel,
  title,
  formula,
  substitution,
  sourceNote,
  description,
}: {
  ariaLabel: string;
  title: string;
  formula: string;
  substitution?: string;
  sourceNote?: string;
  description?: string;
}) {
  return (
    <FormulaTooltip ariaLabel={ariaLabel}>
      <p className="font-semibold">{title}</p>
      <div className="font-mono text-[11px] bg-background/15 rounded-md p-2 break-words">
        {formula}
      </div>
      {substitution && (
        <p className="font-mono text-[11px] bg-background/15 rounded-md px-2 py-1 break-words">
          {substitution}
        </p>
      )}
      {sourceNote && (
        <p className="opacity-90 text-[11px]">
          <strong>Sumber:</strong> {sourceNote}
        </p>
      )}
      {description && <p className="opacity-90 text-[11px]">{description}</p>}
    </FormulaTooltip>
  );
}

export function SroiPvTooltip({
  pvBenefit,
  netOutcome,
  horizonYears,
  discountRatePct,
}: {
  pvBenefit?: number;
  netOutcome?: number;
  horizonYears?: number;
  discountRatePct?: number;
}) {
  const isSingleYear = horizonYears === 1;
  return (
    <FormulaTooltip ariaLabel="Penjelasan cara hitung PV Manfaat">
      <p className="font-semibold">Rumus PV Manfaat Total</p>
      <div className="font-mono text-[11px] bg-background/15 rounded-md p-2 space-y-1">
        {isSingleYear ? (
          <div>PV = Net Outcome ÷ (1 + r)</div>
        ) : (
          <div>PV = ∑ [ Net_t ÷ (1 + r)^t ] − ∑ PV_displacement</div>
        )}
      </div>
      {typeof pvBenefit === "number" && (
        <p className="font-mono text-[11px] bg-background/15 rounded-md px-2 py-1 break-words">
          {typeof netOutcome === "number" &&
          typeof discountRatePct === "number" &&
          isSingleYear
            ? `${formatIDRCompact(netOutcome)} ÷ (1 + ${String(discountRatePct).replace(".", ",")}%) = ${formatIDRCompact(pvBenefit)}`
            : `PV = ${formatIDRCompact(pvBenefit)}${
                typeof horizonYears === "number" ? ` (${horizonYears} thn` : ""
              }${
                typeof discountRatePct === "number"
                  ? `, r=${String(discountRatePct).replace(".", ",")}%)`
                  : typeof horizonYears === "number"
                    ? ")"
                    : ""
              }`}
        </p>
      )}
      <p className="opacity-90 text-[11px]">
        <strong>Net Outcome</strong> = Gross Outcome × (1 − Deadweight) × (1 −
        Atribusi), didiskontokan dengan tingkat <strong>r</strong> (standar
        LP-TJSL-SROI-04: 5,5%).
      </p>
    </FormulaTooltip>
  );
}

export function SroiInvestmentTooltip({
  investment,
  components,
}: {
  investment?: number;
  components?: Array<{
    description: string;
    amount_idr: number;
    payer?: string;
  }>;
}) {
  return (
    <FormulaTooltip ariaLabel="Penjelasan asal Total Investasi (Input)">
      <p className="font-semibold">Asal Nilai Investasi (Input)</p>
      <div className="font-mono text-[11px] bg-background/15 rounded-md p-2 space-y-1">
        <div>Total Input = ∑ Biaya Investasi Program (PV_I)</div>
        {typeof investment === "number" && (
          <div>Total = {formatIDRCompact(investment)}</div>
        )}
      </div>
      {components && components.length > 0 ? (
        <ul className="space-y-1 text-[11px] opacity-90">
          {components.slice(0, 4).map((c, idx) => (
            <li key={idx}>
              • {c.description}: {formatIDRCompact(c.amount_idr)}
              {c.payer ? ` (${c.payer})` : ""}
            </li>
          ))}
        </ul>
      ) : (
        <p className="opacity-90 text-[11px]">
          Diambil dari komponen Input/Investasi pada dokumen atau parameter
          analis.
        </p>
      )}
    </FormulaTooltip>
  );
}
