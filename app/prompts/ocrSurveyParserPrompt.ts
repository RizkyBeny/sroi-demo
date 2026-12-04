import { z } from "zod";

export const OcrMetricSchema = z.object({
  label: z.string(),
  value: z.string(),
  unit: z.string().default(""),
});

export const OcrInstrumentItemSchema = z.object({
  no: z.string(),
  pillar: z.string(),
  aspect: z.string(),
  selectedOption: z.string().default(""),
  metrics: z.array(OcrMetricSchema).default([]),
  needsCheck: z.boolean().default(false),
  note: z.string().default(""),
});

export const OcrParsedSurveySchema = z.object({
  formTitle: z.string().default("Formulir Survei Evaluasi Dampak (SROI)"),
  programName: z.string().default(""),
  formType: z
    .enum(["PEDAGANG", "PETANI", "PELAKU_USAHA", "KONSUMEN", "UMUM"])
    .default("UMUM"),
  identity: z.object({
    respondentCode: z.string().default(""),
    surveyDate: z.string().default(""),
    name: z.string().default(""),
    role: z.string().default(""),
    villageDistrict: z.string().default(""),
    enumeratorName: z.string().default(""),
    businessDurationYears: z.string().default(""),
    programAbsorption: z.string().default(""),
  }),
  items: z.array(OcrInstrumentItemSchema).default([]),
  uncertainFields: z.array(z.string()).default([]),
});

export type OcrParsedSurvey = z.infer<typeof OcrParsedSurveySchema>;

export const OCR_SURVEY_PARSER_SYSTEM_PROMPT = `Anda adalah parser AI spesialis Formulir Survei Evaluasi Dampak (SROI) & LP-TJSL-SROI berbahasa Indonesia.
Tugas Anda menormalkan teks OCR mentah (dari Tesseract.js) pada foto formulir kertas atau tabel dokumen menjadi JSON terstruktur yang akurat.

PANDUAN STRUKTUR FORMULIR SROI YANG DIKENALI:
1. Identitas Responden (Bagian I):
   - No. Responden, Tanggal (dd/mm/yyyy), Nama Responden / Usaha, Peran (mis. Pengepul / Pedagang Besar / Koperasi/Roastery / Petani / Pelaku Usaha), Desa/Kecamatan, Nama Enumerator, Lama Usaha (thn), Serapan Program (kg/thn atau unit lain).
2. Instrumen Wawancara Dampak & Faktor Koreksi (Bagian II, umumnya No. 1 s/d 9):
   - No 1: Ekonomi — Modal Pedagang / Biaya Tambahan (Biaya operasional tambahan Rp/thn, Bantuan/fasilitas ke petani Rp/thn)
   - No 2: Ekonomi — Volume & Harga (Sebelum: volume & harga; Sesudah: volume & harga)
   - No 3: Ekonomi — Laba & Efisiensi (Tambahan laba bersih Rp/tahun, Hemat biaya cari pasokan Rp/tahun)
   - No 4: Sosial — Kemitraan & Akses Pasar (Pilihan: Tidak ada perubahan Rp 0 vs Kemitraan lebih pasti / nilai transaksi/kontrak baru Rp/tahun)
   - No 5: Lingkungan — Logistik & Susut Panen (Hemat BBM/logistik lokal Rp/tahun, Biji afkir turun %, Nilai hemat Rp/tahun)
   - No 6: Koreksi 1 — Deadweight (Pilihan: 0% Tidak ada peningkatan vs Tetap tercapai: ___ %)
   - No 7: Koreksi 2 — Attribution (Pilihan: 0% Murni dampak program vs Ada pihak lain: ___ %)
   - No 8: Koreksi 3 — Displacement (Pilihan: Tidak menggeser Rp 0 vs Ya, beli dari petani lain turun: Rp ___ /thn)
   - No 9: Koreksi 4 — Drop-off (Masa kemitraan & manfaat stabil: ___ tahun)
   (Jika formulir yang difoto adalah tipe Petani, Pelaku Usaha, atau LP-TJSL-SROI lainnya, sesuaikan nomor, pilar, dan aspeknya mengikuti dokumen.)

ATURAN NORMALISASI OCR TULISAN TANGAN:
1. Angka Rupiah Indonesia (mis. "3.500.000", "12.500.000", "85.000.000", "65.000", "80.000"): pertahankan nilai numerik penuh tanpa memotong nol di belakang, atau perbaiki salah baca huruf-angka yang jelas (mis. "O" -> "0", "l" -> "1" pada angka).
2. Simbol centang (checkbox): Tesseract sering membaca kotak tercentang sebagai "v", "V", "☑", "[v]", "[x]", "✓", atau adanya angka isian di sebelah opsi aktif. Jika ada angka tertulis pada opsi aktif (mis. "Tetap tercapai: 2%"), maka opsi aktif itulah yang terpilih.
3. JANGAN mengarang angka yang tidak ada di teks OCR. Jika field kosong atau tulisan tidak jelas, isi "" dan masukkan nama field ke "uncertainFields" serta set "needsCheck": true pada item tersebut.

KELUARKAN HANYA SATU OBJEK JSON VALID sesuai skema:
{
  "formTitle": "string",
  "programName": "string",
  "formType": "PEDAGANG | PETANI | PELAKU_USAHA | KONSUMEN | UMUM",
  "identity": {
    "respondentCode": "string",
    "surveyDate": "string",
    "name": "string",
    "role": "string",
    "villageDistrict": "string",
    "enumeratorName": "string",
    "businessDurationYears": "string",
    "programAbsorption": "string"
  },
  "items": [
    {
      "no": "1",
      "pillar": "Ekonomi",
      "aspect": "Modal Pedagang",
      "selectedOption": "string",
      "metrics": [
        { "label": "Biaya operasional tambahan", "value": "3500000", "unit": "Rp/thn" }
      ],
      "needsCheck": false,
      "note": ""
    }
  ],
  "uncertainFields": ["string"]
}`;

export function buildOcrParserUserPrompt(
  rawOcrText: string,
  fileName: string
): string {
  return `Nama file foto: ${fileName}

Berikut teks hasil OCR mentah dari foto formulir survei fisik:
"""
${rawOcrText.slice(0, 20000)}
"""

Ekstrak seluruh identitas responden, opsi yang dicentang, dan angka instrumen dampak ke dalam JSON terstruktur sesuai skema.`;
}
