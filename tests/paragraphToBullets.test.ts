import { describe, expect, it } from "vitest";
import {
  paragraphToBullets,
  splitEnumeration,
  splitSentences,
} from "../app/lib/reportText/paragraphToBullets";
import { parseMarkdownBlocks, reportMarkdownToBlocks } from "../app/lib/reportText/markdownBlocks";

const RINGKASAN =
  "Laporan ini menyajikan evaluasi Social Return on Investment (SROI) atas program pendampingan petani kopi Sukowidi oleh PT Kopi Nusantara Berkelanjutan. Evaluasi bersifat evaluatif, menghitung outcome yang telah terukur dari survei terhadap 6 responden (1 pedagang/pengepul dan 5 petani kopi) dalam horizon manfaat 1 tahun. Investasi program sebesar Rp 60.000.000 menghasilkan manfaat bruto Rp 133.200.000. Setelah penyesuaian deadweight, atribusi, dan displacement, nilai kini manfaat (PV) adalah Rp 121.516.587,68, dengan NPV Rp 61.516.587,68. Rasio SROI sebesar 2,03 : 1, yang berarti setiap Rp 1 investasi menghasilkan Rp 2,03 nilai sosial. Net SROI sebesar 1,03 : 1. Verdict: Worth It (ambang batas 1,20 : 1). Namun, tingkat keyakinan data Rendah (skor 30/100) karena keterbatasan bukti, terutama hanya 1 responden pedagang dan tidak adanya kelompok kontrol. Angka ini harus dibaca dengan hati-hati mengingat subjektivitas asumsi dan perlunya validasi lebih lanjut.";

const LINGKUP =
  "Evaluasi ini mencakup dua kelompok pemangku kepentingan yang disurvei: (1) Pedagang/Pengepul (1 responden) yang menunjukkan perubahan ekonomi langsung dari program, dan (2) Petani Kopi (5 responden) yang menerima pendampingan budidaya dan bantuan bibit. Pemangku kepentingan lain seperti petani non-binaan tidak disurvei dan hanya muncul sebagai potensi displacement. Batas analisis adalah outcome terverifikasi dari dokumen survei; investasi program Rp 60.000.000 dan biaya tambahan/kerja ekstra responden dimasukkan sebagai komponen investasi. Populasi sebenarnya tidak diketahui, sehingga n_population menggunakan jumlah responden.";

const METODOLOGI =
  "Metodologi mengikuti tujuh prinsip SROI: melibatkan pemangku kepentingan (hanya data survei terverifikasi), memahami perubahan (rantai input-output-outcome per outcome), tidak overclaim (menerapkan deadweight, atribusi, displacement, drop-off), hanya yang material, monetisasi dengan proxy keuangan bersumber, transparan (setiap angka memiliki rujukan), dan verifikasi (analisis sensitivitas dan tinjauan manusia). Perhitungan dilakukan oleh mesin deterministik berdasarkan spesifikasi formulasi. Deadweight dan atribusi ditetapkan 0% sesuai dokumen, namun karena tanpa kelompok kontrol, nilai ini diuji sensitivitasnya. Displacement Rp 5.000.000/tahun dikurangkan dari manfaat pedagang. Drop-off menggunakan cutoff 1 tahun sesuai data survei. Discount rate 5,5%.";

describe("splitSentences", () => {
  it("tidak memecah angka rupiah, rasio, persen, atau singkatan PT", () => {
    const sentences = splitSentences(RINGKASAN);
    expect(sentences).toHaveLength(9);
    expect(sentences[0]).toContain("PT Kopi Nusantara Berkelanjutan.");
    expect(sentences.some((s) => s.includes("Rp 121.516.587,68"))).toBe(true);
    expect(sentences.some((s) => s.includes("Rp 61.516.587,68."))).toBe(true);
    expect(sentences.some((s) => s.includes("2,03 : 1"))).toBe(true);
    expect(sentences).toContain("Verdict: Worth It (ambang batas 1,20 : 1).");
  });

  it("tidak memecah di dalam **bold** atau setelah singkatan", () => {
    expect(splitSentences("Nilai **Rp 1. Juta** tercatat. Lalu dll. Selesai.")).toEqual([
      "Nilai **Rp 1. Juta** tercatat.",
      "Lalu dll. Selesai.",
    ]);
  });

  it("menjaga persen di akhir kalimat", () => {
    const sentences = splitSentences(METODOLOGI);
    expect(sentences[sentences.length - 1]).toBe("Discount rate 5,5%.");
  });
});

describe("splitEnumeration", () => {
  it("memecah pola (1) ... dan (2) ... menjadi daftar bernomor", () => {
    const first = splitSentences(LINGKUP)[0];
    expect(splitEnumeration(first)).toEqual({
      lead: "Evaluasi ini mencakup dua kelompok pemangku kepentingan yang disurvei:",
      items: [
        "Pedagang/Pengepul (1 responden) yang menunjukkan perubahan ekonomi langsung dari program",
        "Petani Kopi (5 responden) yang menerima pendampingan budidaya dan bantuan bibit.",
      ],
    });
  });

  it("mengabaikan kurung angka yang bukan penomoran berurutan", () => {
    expect(splitEnumeration("Ada (1 responden) dan (5 responden) di sini.")).toBeNull();
    expect(splitEnumeration("Hanya (2) satu penanda (3) acak.")).toBeNull();
  });
});

describe("paragraphToBullets", () => {
  it("mengubah Ringkasan Eksekutif menjadi bullet per kalimat", () => {
    const out = paragraphToBullets(RINGKASAN);
    const lines = out.split("\n").filter(Boolean);
    expect(lines.every((l) => l.startsWith("- "))).toBe(true);
    expect(lines).toHaveLength(9);
  });

  it("mengubah Lingkup menjadi bullet + daftar bernomor", () => {
    const blocks = reportMarkdownToBlocks(LINGKUP);
    expect(blocks.map((b) => b.type)).toEqual(["ul", "ol", "ul"]);
    expect(blocks[1]).toMatchObject({ type: "ol", items: expect.arrayContaining([expect.stringContaining("Petani Kopi")]) });
  });

  it("mengubah Metodologi menjadi bullet", () => {
    const blocks = reportMarkdownToBlocks(METODOLOGI);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ type: "ul" });
    expect((blocks[0] as { items: string[] }).items).toHaveLength(6);
  });

  it("idempoten dan tidak mengubah teks yang sudah berupa list / paragraf pendek", () => {
    const already = "Pengantar singkat.\n\n### Temuan\n- Satu. Dua.\n- **Rp 60.000.000**\n1. Langkah";
    expect(paragraphToBullets(already)).toBe(already);
    const once = paragraphToBullets(RINGKASAN);
    expect(paragraphToBullets(once)).toBe(once);
  });

  it("parseMarkdownBlocks mengenali heading, paragraf, ul, dan ol", () => {
    expect(parseMarkdownBlocks("## Judul **x**\nTeks\n- a\n- b\n1. c")).toEqual([
      { type: "heading", text: "Judul x" },
      { type: "paragraph", text: "Teks" },
      { type: "ul", items: ["a", "b"] },
      { type: "ol", items: ["c"] },
    ]);
  });
});
