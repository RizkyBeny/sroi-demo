import { describe, expect, it } from "vitest";
import {
  formatLpTjslSummaryForAi,
  parseLpTjslSheets,
} from "../lpTjslParser";

describe("lpTjslParser", () => {
  it("parses LP-TJSL-SROI-01..04 and transposes Penerima Ke-N respondent columns", () => {
    const sampleGrid: unknown[][] = [
      ["", "LP-TJSL-SROI-01-Identifikasi Stakeholder", "", "", "", ""],
      ["", "Bantuan Jasa Konsultasi & Pendampingan Sertifikasi Halal Kantin UNSOED"],
      ["", "NO", "STAKEHOLDER", "PERAN DALAM PROGRAM", "DAMPAK YANG DITIMBULKAN", "PIC"],
      ["", "1", "Halal Center Unsoed", "Sebagai pendamping pelaku usaha", "Meningkatkan kapasitas pelaku usaha", ""],
      ["", "LP-TJSL-SROI-02-Pendekatan Perhitungan Dampak", "", "", "", ""],
      ["", "NO", "DAMPAK", "PENDEKATAN", "MONETISASI", "SUMBER INFORMASI"],
      ["", "1", "Halal Center Unsoed", "", "", ""],
      ["", "", "Sebagai pendamping pelaku usaha", "Pendekatan kualitatif", "Tidak dimonetisasi langsung", "Wawancara"],
      ["", "", "Pelaku usaha dampingan", "Estimasi biaya mandiri", "21 x Rp3.000.000", "Wawancara"],
      ["", "A", "Identitas Responden", "", "Penerima Ke-1", "Penerima Ke-2"],
      ["", "1", "Nama Responden", "", "Neneng Rusmiati", "Erlin Nurhayati"],
      ["", "2", "Nama Usaha", "", "Kedai Q-ta bersama", "Kantin Mba Es"],
      ["", "LP-TJSL-SROI-04-Pemberian Nilai", "", "", "", ""],
      ["", "NO", "URAIAN", "Gross Outcome (Rp)", "Setelah Deadweight (10%)", "Net Outcome"],
      ["", "", "Bantuan Sertifikasi Halal", "122370500", "", ""],
      ["", "", "- Penerima fasilitasi", "529200000", "476280000", "238140000"],
    ];

    const parsed = parseLpTjslSheets([{ name: "Sheet1", grid: sampleGrid }]);
    expect(parsed.isLpTjsl).toBe(true);
    expect(parsed.stakeholders).toHaveLength(1);
    expect(parsed.approaches).toHaveLength(2);
    expect(parsed.approaches[0].monetized).toBe(false);
    expect(parsed.approaches[1].monetized).toBe(true);
    expect(parsed.transposedRespondents).toHaveLength(2);
    expect(parsed.transposedRespondents[0].fields["1 Nama Responden"]).toBe(
      "Neneng Rusmiati"
    );
    expect(parsed.transposedRespondents[1].fields["2 Nama Usaha"]).toBe(
      "Kantin Mba Es"
    );
    expect(parsed.valuations.length).toBeGreaterThanOrEqual(2);

    const summary = formatLpTjslSummaryForAi(parsed);
    expect(summary).toContain("TIDAK DIMONETISASI LANGSUNG");
    expect(summary).toContain("Penerima Ke-1");
  });
});
