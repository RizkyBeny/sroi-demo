import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  buildDocxFileName,
  buildReportDocxBuffer,
} from "../app/lib/docxExport/buildReportDocx";
import { formatIDR } from "../lib/formatters";
import { SECTION_TITLES, makeReport } from "./fixtures/aiReport";

async function readDocx(report = makeReport()) {
  const buffer = await buildReportDocxBuffer(report);
  const files = unzipSync(new Uint8Array(buffer));
  const xml = strFromU8(files["word/document.xml"]);
  // Teks yang terlihat, digabung per paragraf (<w:p>).
  const paragraphs = [...xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].map((m) =>
    [...m[0].matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((t) => t[1]).join("")
  );
  return { buffer, files, xml, paragraphs };
}

const decode = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

describe("buildReportDocx", () => {
  it("menghasilkan file .docx (zip) yang valid", async () => {
    const { buffer, files } = await readDocx();
    expect(buffer.subarray(0, 2).toString()).toBe("PK");
    expect(files["word/document.xml"]).toBeDefined();
    expect(files["word/numbering.xml"]).toBeDefined();
    // Daftar bernomor memakai format desimal (1., 2., ...).
    expect(strFromU8(files["word/numbering.xml"])).toContain('<w:numFmt w:val="decimal"/>');
  });

  it("memuat 13 judul bagian berurutan", async () => {
    const { paragraphs } = await readDocx();
    const headings = paragraphs.filter((p) => /^\d+\. /.test(p) && SECTION_TITLES.some((t) => p.endsWith(t)));
    expect(headings).toEqual(SECTION_TITLES.map((t, i) => `${i + 1}. ${t}`));
  });

  it("menulis narasi paragraf panjang sebagai bullet Word asli", async () => {
    const { xml, paragraphs } = await readDocx();
    // Bagian 1 (paragraf 3 kalimat) -> 3 paragraf ber-numbering (bullet).
    const bulletParas = [...xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].filter((m) =>
      m[0].includes("<w:numPr>")
    );
    expect(bulletParas.length).toBeGreaterThanOrEqual(3);
    expect(paragraphs).toContain(
      "Investasi program sebesar Rp 60.000.000 menghasilkan manfaat bruto Rp 133.200.000."
    );
  });

  it("menebalkan **bold** tanpa menampilkan tanda bintang", async () => {
    const { xml, paragraphs } = await readDocx();
    expect(paragraphs.some((p) => p.includes("**"))).toBe(false);
    expect(xml).toMatch(/<w:b\/>[\s\S]*?<w:t[^>]*>penting<\/w:t>/);
  });

  it("memakai angka terkunci dan tabel yang sama dengan laporan web", async () => {
    const report = makeReport();
    const { paragraphs } = await readDocx(report);
    const text = decode(paragraphs.join("\n"));
    const t = report.analysis.sroiResult.totals;
    expect(text).toContain(formatIDR(t.pv_benefit_idr));
    expect(text).toContain(formatIDR(t.npv_idr));
    expect(text).toContain("2,03 : 1");
    expect(text).toContain("1,60 : 1"); // tabel sensitivitas (bagian 8)
    expect(text).toContain("Rincian Pemberian Nilai & Sumber Perhitungan (LP-TJSL-SROI-04)");
    expect(text).toContain("Petani <Kopi>"); // teks di-escape oleh XML, bukan hilang
    expect(text).toContain("Catatan Guardrail & Kualitas Data");
  });

  it("membuat nama file .docx yang aman", () => {
    const report = makeReport();
    report.analysis.writerOutput.report_meta.program = "Kopi/Sukowidi: Tahap 1";
    expect(buildDocxFileName(report)).toBe("SROI – Kopi-Sukowidi- Tahap 1 – 2026-12-01.docx");
  });
});
