import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  parseIndonesianNumber,
  parseSurveyDocument,
  type ParserQuestionDef,
} from "../app/lib/surveyDocParser";

const sampleQuestions: ParserQuestionDef[] = [
  {
    code: "p1_biaya_tambahan",
    label: "Biaya tambahan tunai petani selama program (pupuk, alat, dll.)",
    type: "currency_idr",
  },
  {
    code: "p3_tambahan_pendapatan",
    label: "Tambahan pendapatan bersih dari program bibit kopi (Rp/tahun)",
    type: "currency_idr",
  },
  {
    code: "p7_deadweight",
    label: "Deadweight: Persentase hasil yang tetap terjadi tanpa program (%)",
    type: "percent",
  },
  {
    code: "p9_displacement",
    label: "Displacement: Pendapatan tanaman lain yang hilang/tergusur (Rp/tahun)",
    type: "conditional_checkbox_currency",
  },
];

describe("Survey Document Parser", () => {
  it("normalizes Indonesian currency and percentage strings", () => {
    expect(parseIndonesianNumber("Rp 6.000.000")).toBe(6000000);
    expect(parseIndonesianNumber("20%")).toBe(20);
    expect(parseIndonesianNumber("0,5")).toBe(0.5);
    expect(parseIndonesianNumber("Tidak ada")).toBe(0);
  });

  it("parses vertical Excel (.xlsx) template into matched answers", async () => {
    const ws = XLSX.utils.json_to_sheet([
      {
        Kode: "p1_biaya_tambahan",
        Pertanyaan: "Biaya tambahan tunai petani",
        Jawaban: "Rp 1.000.000",
      },
      {
        Kode: "p3_tambahan_pendapatan",
        Pertanyaan: "Tambahan pendapatan bersih",
        Jawaban: "Rp 6.000.000",
      },
      {
        Kode: "p7_deadweight",
        Pertanyaan: "Deadweight",
        Jawaban: "20%",
      },
      {
        Kode: "p9_displacement",
        Pertanyaan: "Displacement",
        Jawaban: "Rp 500.000",
      },
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Survei");
    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

    const result = await parseSurveyDocument(
      buffer,
      "survei-ptn-001.xlsx",
      sampleQuestions
    );

    expect(result.fileType).toBe("xlsx");
    expect(result.matchedCount).toBe(4);
    expect(result.matchedAnswers.p1_biaya_tambahan).toBe(1000000);
    expect(result.matchedAnswers.p3_tambahan_pendapatan).toBe(6000000);
    expect(result.matchedAnswers.p7_deadweight).toBe(20);
    expect(result.matchedAnswers.p9_displacement).toEqual({
      selected: true,
      amount: 500000,
    });
  });
});
