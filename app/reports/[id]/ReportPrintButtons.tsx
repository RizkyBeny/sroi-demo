"use client";

import * as React from "react";
import * as XLSX from "xlsx";
import { Printer, FileSpreadsheet, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ReportPrintButtons({
  reportId,
  title,
  lines,
  isPrintMode = false,
}: {
  reportId: string;
  title: string;
  lines: Array<{
    stakeholderName: string;
    investment: number;
    socialValuePv: number;
    sroiRatio: number | null;
    valuePerIdr1: number;
    impactSummary: string | null;
  }>;
  isPrintMode?: boolean;
}) {
  function handleExportExcel() {
    const ws = XLSX.utils.json_to_sheet(
      lines.map((l) => ({
        "Kelompok Pemangku Kepentingan": l.stakeholderName,
        "Investasi (IDR)": l.investment,
        "Nilai Sosial PV (IDR)": Math.round(l.socialValuePv),
        "Rasio SROI": l.sroiRatio !== null ? l.sroiRatio.toFixed(2) : "N/A",
        "Nilai per IDR 1": Math.round(l.valuePerIdr1),
        "Deskripsi Dampak": l.impactSummary ?? "",
      }))
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Indeks SROI");
    XLSX.writeFile(
      wb,
      `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.xlsx`
    );
  }

  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onClick={handleExportExcel}>
        <FileSpreadsheet className="size-4 mr-1.5" />
        Ekspor Excel
      </Button>
      {!isPrintMode && (
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            window.open(
              `/reports/${reportId}/print`,
              "_blank",
              "noopener,noreferrer"
            )
          }
        >
          <ExternalLink className="size-4 mr-1.5" />
          Buka Tab Cetak
        </Button>
      )}
      <Button size="sm" onClick={() => window.print()}>
        <Printer className="size-4 mr-1.5" />
        Cetak / Simpan PDF
      </Button>
    </div>
  );
}
