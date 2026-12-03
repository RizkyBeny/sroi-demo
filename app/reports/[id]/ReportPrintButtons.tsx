"use client";

import * as React from "react";
import * as XLSX from "xlsx";
import { Printer, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ReportPrintButtons({
  title,
  lines,
}: {
  title: string;
  lines: Array<{
    stakeholderName: string;
    investment: number;
    socialValuePv: number;
    sroiRatio: number | null;
    valuePerIdr1: number;
    impactSummary: string | null;
  }>;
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
    <div className="no-print flex items-center gap-2">
      <Button variant="outline" size="sm" onClick={handleExportExcel}>
        <FileSpreadsheet className="size-4 mr-1.5" />
        Ekspor Excel
      </Button>
      <Button size="sm" onClick={() => window.print()}>
        <Printer className="size-4 mr-1.5" />
        Cetak / Simpan PDF
      </Button>
    </div>
  );
}
