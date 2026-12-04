"use client";

import * as React from "react";
import * as XLSX from "xlsx";
import { Printer, FileSpreadsheet, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ReportPrintButtons({
  reportId,
  title,
  programName,
  totalInvestment,
  totalSocialValuePv,
  sroiRatio,
  discountRate,
  lines,
  isPrintMode = false,
}: {
  reportId: string;
  title: string;
  programName: string;
  totalInvestment: number;
  totalSocialValuePv: number;
  sroiRatio: number;
  discountRate: number;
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
    const wb = XLSX.utils.book_new();

    // Sheet 01: Identifikasi Stakeholder
    const ws01 = XLSX.utils.json_to_sheet(
      lines.map((l, idx) => ({
        NO: idx + 1,
        STAKEHOLDER: l.stakeholderName,
        "PERAN DALAM PROGRAM": "Penerima Manfaat / Mitra Program",
        "DAMPAK YANG DITIMBULKAN": l.impactSummary ?? "",
        PIC: "",
      }))
    );
    XLSX.utils.book_append_sheet(wb, ws01, "01-Identifikasi Stakeholder");

    // Sheet 02: Pendekatan Perhitungan Dampak
    const ws02 = XLSX.utils.json_to_sheet(
      lines.map((l, idx) => ({
        NO: idx + 1,
        STAKEHOLDER: l.stakeholderName,
        DAMPAK: l.impactSummary ?? "",
        PENDEKATAN: "Survei Lapangan & Valuasi SROI",
        MONETISASI:
          l.socialValuePv > 0
            ? "Dimonetisasi (Nilai Sosial PV)"
            : "Tidak dimonetisasi langsung",
        "SUMBER INFORMASI": "Wawancara / Survei Terverifikasi",
      }))
    );
    XLSX.utils.book_append_sheet(wb, ws02, "02-Pendekatan Dampak");

    // Sheet 03: Menghitung Dampak
    const ws03 = XLSX.utils.json_to_sheet(
      lines.map((l, idx) => ({
        NO: idx + 1,
        STAKEHOLDER: l.stakeholderName,
        DAMPAK: l.impactSummary ?? "",
        "INVESTASI TERALOKASI (IDR)": Math.round(l.investment),
        "NILAI SOSIAL PV (IDR)": Math.round(l.socialValuePv),
        "NILAI PER IDR 1": Number(l.valuePerIdr1.toFixed(2)),
      }))
    );
    XLSX.utils.book_append_sheet(wb, ws03, "03-Menghitung Dampak");

    // Sheet 04: Pemberian Nilai
    const sheet04Rows = [
      {
        NO: 1,
        URAIAN: `Input — ${programName}`,
        "NILAI (IDR)": Math.round(totalInvestment),
        KETERANGAN: "Total Investasi Program",
      },
      ...lines.map((l, idx) => ({
        NO: idx + 2,
        URAIAN: `Outcome — ${l.stakeholderName}`,
        "NILAI (IDR)": Math.round(l.socialValuePv),
        KETERANGAN: l.impactSummary ?? "",
      })),
      {
        NO: lines.length + 2,
        URAIAN: "Total Nilai Sosial (PV)",
        "NILAI (IDR)": Math.round(totalSocialValuePv),
        KETERANGAN: `Discount Rate ${(discountRate * 100).toFixed(1)}%`,
      },
      {
        NO: lines.length + 3,
        URAIAN: "Rasio SROI",
        "NILAI (IDR)": Number(sroiRatio.toFixed(2)),
        KETERANGAN: `${sroiRatio.toFixed(2).replace(".", ",")} : 1`,
      },
    ];
    const ws04 = XLSX.utils.json_to_sheet(sheet04Rows);
    XLSX.utils.book_append_sheet(wb, ws04, "04-Pemberian Nilai");

    XLSX.writeFile(
      wb,
      `LP-TJSL-SROI-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.xlsx`
    );
  }

  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onClick={handleExportExcel}>
        <FileSpreadsheet className="size-4 mr-1.5" />
        Ekspor LP-TJSL-SROI (.xlsx)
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
