This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Konfigurasi Environment

Salin `.env.example` menjadi `.env` lalu isi nilainya.

### Unduh Laporan AI Analyzer sebagai .docx

Tombol **Unduh .docx** di halaman laporan AI Analyzer membuat file Microsoft Word langsung di browser, tanpa konfigurasi apa pun. Isinya sama dengan ekspor Google Docs: judul, tabel ringkasan, 13 bagian dengan bullet point, tabel stakeholder, rincian outcome, sensitivitas, dan catatan guardrail. File ini juga bisa diunggah ke Google Drive lalu dibuka dengan Google Docs.

### Cakupan Survei & Parameter Koreksi (form unggah AI Analyzer)

- **Total Responden yang Disurvei**: jumlah responden yang datanya masuk (mis. 10). Angka ini dipakai di laporan dan menggantikan jumlah yang dibaca AI dari dokumen; tidak boleh melebihi Total Penerima Manfaat.
- **Nilai Total Investasi Program**: pembagi SROI (PV ÷ Investasi). Bisa terdiri dari beberapa komponen (mis. Bibit Kopi, Pelatihan), dan tiap komponen tampil sebagai baris tersendiri di tabel LP-TJSL-SROI-04. Kosongkan untuk memakai investasi yang tertulis di dokumen. Isian ini menggantikan field lama "Investasi Cadangan" dan form Nilai Bantuan yang sebelumnya ada di halaman pratinjau matriks.
- **Total Penerima Manfaat**: isi bila responden yang disurvei lebih sedikit dari total penerima manfaat (mis. 10 dari 20). Laporan ringkas, ekspor .docx/Google Docs, dan Full Report akan menampilkan keterangan **Cakupan Sampel Survei**, mis. "10 dari 20 penerima manfaat (50%) … tidak semua penerima manfaat disurvei". Nilai SROI tetap dihitung dari responden yang datanya masuk dan tidak diekstrapolasi.
- **Deadweight / Attribution / Displacement / Drop-off**: kosong berarti "Otomatis" (nilai dari survei/AI). Nilai yang diisi, termasuk 0, menggantikan nilai tersebut untuk semua pemangku kepentingan di mesin hitung. Laporan mencatatnya sebagai *Parameter Manual*.
- **Drop-off** diterapkan per tahun: manfaat tahun ke-i = net × (1 − drop-off)^i. Pada horizon 1 tahun, drop-off tidak berpengaruh.
- Pada pratinjau matriks survei, parameter setiap stakeholder ditampilkan per responden dalam tab `[Semua] [R1] … [Rn]`.

### Full Report (format laporan SROI resmi)

Tombol **Full Report** di halaman laporan AI Analyzer membuka `/ai-analyzer/report/<id>/full`. Di halaman ini laporan lengkap disusun dengan tata letak laporan SROI resmi: sampul, BAB I Pendahuluan, BAB II Metodologi (2.1–2.5.4 dengan tabel LP-TJSL-SROI-04), BAB III Penutup, dan Lampiran. Ukurannya Letter, memakai font Montserrat, dan logo diambil dari `public/brand/`.

- **Generate Full Report** memanggil DeepSeek (3 bagian paralel, sekitar 1–2 menit). Hasilnya disimpan di riwayat browser (localStorage), jadi tidak perlu digenerate ulang setiap kali dibuka.
- **Angka tidak ditulis oleh AI.** Narasi AI hanya memakai placeholder `{{...}}`, yang diisi dari hasil perhitungan analisis. Angka yang ditulis AI sendiri ditolak lalu diminta ulang. Jika AI tetap menulis angka, angka itu diganti `[angka dihapus]` dan muncul sebagai catatan di atas laporan.
- **Sampel, bukan populasi.** Jika jumlah responden lebih kecil dari total penerima manfaat (mis. 5 dari 25), laporan menyebutkan hal ini dan perhitungannya hanya memakai data yang masuk, tanpa ekstrapolasi.
- **Data sebelum/sesudah** (mis. "4 dari 5 responden (80%)") berasal dari tahap analisis tambahan *Survey Insight*. Laporan yang dianalisis sebelum fitur ini ada tetap bisa dibuat, tetapi bagian 2.4 akan kosong. Jalankan ulang analisis untuk mengisinya.
- **Cetak / Simpan PDF** menggunakan dialog cetak browser (ukuran Letter). **Unduh .docx** membuat file Word dengan font Montserrat ter-embed (lisensi OFL, `public/fonts/Montserrat-OFL.txt`).

### Ekspor Laporan AI Analyzer ke Google Docs

Tombol ini hanya muncul bila variabel Google Drive di bawah sudah diisi.

Tombol **Ekspor ke Google Docs** di halaman laporan AI Analyzer (`/ai-analyzer/report/[id]`) mengunggah laporan sebagai Google Docs asli (heading, bullet point, tabel) ke folder Google Drive. Konversi bersifat deterministik: angka diambil langsung dari hasil mesin hitung, tanpa panggilan AI tambahan.

Isi `GOOGLE_DRIVE_FOLDER_ID` dengan ID folder tujuan (bagian terakhir URL `drive.google.com/drive/folders/<ID>`), lalu pilih **salah satu** mode autentikasi.

#### Mode 1: OAuth refresh token (akun Gmail / folder di My Drive)

File dibuat atas nama akun Google Anda dan memakai kuota akun tersebut.

1. Di [Google Cloud Console](https://console.cloud.google.com/), aktifkan **Google Drive API**.
2. **APIs & Services → OAuth consent screen**: tipe **External**, tambahkan email Anda sebagai *test user*, lalu **Publish app** (bila tetap berstatus *Testing*, refresh token kedaluwarsa setiap 7 hari). Scope `drive.file` tidak memerlukan verifikasi Google.
3. **Credentials → Create credentials → OAuth client ID**, tipe **Web application**, redirect URI `https://developers.google.com/oauthplayground`. Catat Client ID & Client Secret.
4. Buka [OAuth Playground](https://developers.google.com/oauthplayground): ⚙️ → centang **Use your own OAuth credentials** → isi Client ID/Secret. Step 1: scope `https://www.googleapis.com/auth/drive.file` → **Authorize APIs** (login dengan akun pemilik folder). Step 2: **Exchange authorization code for tokens** → salin **Refresh token**.
5. Isi `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN` di `.env`. Bila ketiganya terisi, mode ini dipakai.

#### Mode 2: Service account (Google Workspace + Shared Drive)

Service account **tidak punya kuota penyimpanan**, sehingga upload ke folder di My Drive akan ditolak (`Service Accounts do not have storage quota`), walaupun folder sudah di-share. Mode ini hanya untuk folder di **Shared Drive**.

1. Aktifkan **Google Drive API**, buat **Service Account**, lalu buat key **JSON**.
2. Isi `GOOGLE_SERVICE_ACCOUNT_EMAIL` (`client_email`) dan `GOOGLE_PRIVATE_KEY` (`private_key`, satu baris dengan `\n`, diapit tanda kutip, tanpa koma di akhir).
3. Tambahkan email service account ke Shared Drive sebagai **Content manager**.

Folder tujuan tidak perlu di-share publik ("Anyone with the link"); biarkan **Restricted**.

Setelah mengubah `.env`, restart `npm run dev`. Endpoint: `POST /api/ai-analyzer/export-gdoc` (butuh sesi login), body = objek laporan dari riwayat AI Analyzer, respons `{ fileId, url }`.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
