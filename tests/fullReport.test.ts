import { strFromU8, unzipSync } from "fflate";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import { buildFullReportDocxBuffer } from "../app/lib/fullReport/buildFullReportDocx";
import { generateFullReportNarrative, type JsonCaller } from "../app/lib/fullReport/generateNarrative";
import { buildFullReportDoc, type FullReportBlock, type FullReportDoc } from "../app/lib/fullReport/model";
import {
  buildPlaceholderMap,
  fillPlaceholders,
  findUngroundedNumbers,
  stripUngroundedNumbers,
} from "../app/lib/fullReport/placeholders";
import { formatIDR } from "../lib/formatters";
import { makeFullReportItem, makeNarrative, makeSavedFullReport } from "./fixtures/fullReport";

function blockText(b: FullReportBlock): string {
  switch (b.kind) {
    case "para":
      return b.text;
    case "label":
      return `${b.marker ?? ""} ${b.text}`;
    case "list":
      return b.items.join("\n");
    case "calc":
      return b.lines.join("\n");
    case "lpTable":
      return [b.table.code, ...b.table.rows.map((r) => `${r.label} ${r.gross ?? ""} ${r.afterDeadweight ?? ""} ${r.net ?? ""}`), ...b.table.summary.map((s) => `${s.label} ${s.value}`)].join("\n");
    default:
      return "";
  }
}

function docText(doc: FullReportDoc): string {
  return doc.chapters
    .flatMap((c) => [c.label, c.title, ...c.sections.flatMap((s) => [`${s.number ?? ""} ${s.title ?? ""}`, ...s.blocks.map(blockText)])])
    .join("\n");
}

describe("placeholders", () => {
  it("mengisi placeholder dari hasil analisis dan melaporkan kunci tak dikenal", () => {
    const map = buildPlaceholderMap(makeFullReportItem());
    const { text, unknownKeys } = fillPlaceholders("PV {{totals.pv}}, rasio {{totals.ratio}}, {{x.y}}", map);
    expect(text).toBe(`PV ${formatIDR(121_516_587.68)}, rasio 2,03 : 1, [data tidak tersedia]`);
    expect(unknownKeys).toEqual(["x.y"]);
    expect(map["insight.b1.share"].value).toBe("4 dari 5 responden (80%)");
    expect(map["sh.s1.n_population"].value).toBe("25");
  });

  it("mendeteksi angka liar tetapi mengizinkan placeholder, tahun, dan 'Rp 1,00'", () => {
    expect(findUngroundedNumbers("Tahun 2025, setiap Rp 1,00 menghasilkan Rp {{totals.ratio_value}}")).toEqual([]);
    expect(findUngroundedNumbers("Omzet naik Rp 5.000.000 atau 67% dari 15 responden, rasio 2,03")).toEqual([
      "Rp 5.000.000",
      "67%",
      "15",
      "2,03",
    ]);
    expect(findUngroundedNumbers("tujuh prinsip SROI dan SDG 8")).toEqual([]);
    expect(stripUngroundedNumbers("naik 67% ({{totals.pv}}) tahun 2025")).toBe(
      "naik [angka dihapus] ({{totals.pv}}) tahun 2025"
    );
  });
});

describe("generateFullReportNarrative", () => {
  const schemaKey = (s: string) =>
    s.includes("C1 —") ? "chapter1" : s.includes("C2 —") ? "chapter2" : "chapter3";

  it("memanggil 3 bagian paralel dan meminta ulang bila AI menulis angka langsung", async () => {
    const good = makeNarrative();
    const calls: string[] = [];
    const call = vi.fn(async (system: string, user: string, schema: z.ZodType<unknown>) => {
      const key = schemaKey(system);
      calls.push(key);
      // C1 pertama kali menulis angka liar, percobaan ulang bersih.
      if (key === "chapter1" && !user.includes("PERBAIKAN WAJIB")) {
        return schema.parse({ ...good.chapter1, latar_belakang: ["Program menjangkau 25 petani dengan dana Rp 60.000.000."] });
      }
      return schema.parse(good[key]);
    }) as unknown as JsonCaller;

    const result = await generateFullReportNarrative(makeFullReportItem(), call);
    expect(calls.sort()).toEqual(["chapter1", "chapter1", "chapter2", "chapter3"]);
    expect(result.narrative.chapter1.latar_belakang[0]).not.toMatch(/\d/);
    expect(result.warnings).toEqual([]);
  });

  it("menghapus angka liar bila AI tetap melanggar setelah percobaan ulang", async () => {
    const good = makeNarrative();
    const call = (async (system: string, _user: string, schema: z.ZodType<unknown>) => {
      const key = schemaKey(system);
      if (key === "chapter3") return schema.parse({ ...good.chapter3, penutup_pembuka: "Rasio SROI 2,03 dengan PV 121 juta." });
      return schema.parse(good[key]);
    }) as unknown as JsonCaller;

    const result = await generateFullReportNarrative(makeFullReportItem(), call);
    expect(result.narrative.chapter3.penutup_pembuka).toBe(
      "Rasio SROI [angka dihapus] dengan PV [angka dihapus] juta."
    );
    expect(result.warnings.some((w) => w.includes("2.5.3 & BAB III"))).toBe(true);
  });
});

describe("buildFullReportDoc", () => {
  const doc = buildFullReportDoc(makeFullReportItem(), makeSavedFullReport());
  const text = docText(doc);

  it("mengikuti struktur bab laporan acuan (laporan.pdf)", () => {
    expect(doc.chapters.map((c) => `${c.label} ${c.title}`.trim())).toEqual([
      "BAB I Pendahuluan",
      "BAB II METODOLOGI",
      "BAB III Penutup",
      "LAMPIRAN DOKUMENTASI KEGIATAN",
    ]);
    const numbers = doc.chapters.flatMap((c) => c.sections.map((s) => s.number).filter(Boolean));
    expect(numbers).toEqual([
      "1.1.", "1.2.", "1.3.",
      "2.1.", "2.2.", "2.3.", "2.4.", "2.4.1.", "2.4.2.", "2.5.", "2.5.1.", "2.5.2.", "2.5.3.", "2.5.4.",
    ]);
    expect(doc.cover.titleLines[0]).toBe("PERHITUNGAN SROI TERHADAP PROGRAM PENDAMPINGAN PETANI KOPI");
    expect(doc.cover.year).toBe("TAHUN 2026");
  });

  it("menyatakan cakupan sampel dan TIDAK mengekstrapolasi ke populasi", () => {
    expect(text).toContain("5 Petani Kopi sebagai sampel dari total 25 penerima manfaat");
    expect(text).toContain(
      "Tidak semua penerima manfaat disurvei: perhitungan nilai manfaat pada laporan ini hanya menggunakan data 6 responden yang masuk (sampel) dari total 26 penerima manfaat program dan tidak diekstrapolasi"
    );
    // Gross outcome tetap nilai sampel, bukan dikali 25/5.
    expect(text).toContain(`Gross Outcome = ${formatIDR(133_200_000)}/tahun`);
    expect(text).not.toContain(formatIDR(133_200_000 * 5));
  });

  it("memakai angka terkunci dari mesin hitung dan mengisi placeholder narasi", () => {
    expect(text).toContain(`PV = ${formatIDR(128_200_000)} / (1 + 5,5%) = ${formatIDR(121_516_587.68)}`);
    expect(text).toContain(`SROI = ${formatIDR(121_516_587.68)} / ${formatIDR(60_000_000)} => 2,03`);
    expect(text).toContain("diperoleh rasio Social Return on Investment (SROI) sebesar 2,03 : 1");
    expect(text).toContain("menghasilkan manfaat sebesar Rp 2,03");
    expect(text).toContain("sebanyak 4 dari 5 responden (80%) belum menerapkan");
    expect(text).toContain(`Displacement = ${formatIDR(5_000_000)}/tahun`);
    expect(text).toContain(`serta Displacement sebesar ${formatIDR(5_000_000)}/tahun, diperoleh Present Value`);
    expect(text).not.toContain("{{");
  });

  it("menyusun tabel LP-TJSL-SROI-04 dan menandai outcome non-moneter", () => {
    expect(text).toContain("LP-TJSL-SROI-04-Pemberian Nilai");
    expect(text).toContain("2.1 Petani Kopi");
    expect(text).toContain("- Kenaikan pendapatan 133.200.000 133.200.000 128.200.000");
    expect(text).toContain("Total Outcome 133.200.000 133.200.000 128.200.000");
    expect(text).toContain("SROI 2,03");
    expect(text).toContain("bersifat non-finansial (intangible) sehingga tidak dimonetisasi");
    expect(text).toContain("Kepercayaan pasar meningkat."); // fallback dari surveyInsights
  });
});

describe("buildFullReportDocx", () => {
  it("menghasilkan .docx Letter dengan Montserrat ter-embed, logo, dan tabel LP", async () => {
    const doc = buildFullReportDoc(makeFullReportItem(), makeSavedFullReport());
    const pub = path.resolve(__dirname, "../public");
    const buffer = await buildFullReportDocxBuffer(doc, {
      logo: new Uint8Array(readFileSync(path.join(pub, "brand/surveyor-indonesia.png"))),
      fontRegular: new Uint8Array(readFileSync(path.join(pub, "fonts/Montserrat-Regular.ttf"))),
      fontBold: new Uint8Array(readFileSync(path.join(pub, "fonts/Montserrat-Bold.ttf"))),
    });
    const files = unzipSync(new Uint8Array(buffer));
    const xml = strFromU8(files["word/document.xml"]);
    const fontTable = strFromU8(files["word/fontTable.xml"]);

    expect(xml).toContain('w:w="12240"');
    expect(xml).toContain('w:h="15840"');
    expect(fontTable).toContain("Montserrat");
    expect(Object.keys(files).some((f) => f.endsWith(".odttf"))).toBe(true);
    expect(Object.keys(files).some((f) => f.startsWith("word/media/"))).toBe(true);
    expect(xml).toContain("PERHITUNGAN SROI TERHADAP PROGRAM");
    expect(xml).toContain("LP-TJSL-SROI-04-Pemberian Nilai");
    expect(xml).toContain('w:fill="6BBFC9"');
  });

  it("tetap valid tanpa aset (fallback Arial, tanpa logo)", async () => {
    const doc = buildFullReportDoc(makeFullReportItem(), makeSavedFullReport());
    const files = unzipSync(new Uint8Array(await buildFullReportDocxBuffer(doc)));
    expect(strFromU8(files["word/styles.xml"])).toContain("Arial");
  });
});
