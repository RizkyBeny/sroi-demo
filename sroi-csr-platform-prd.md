# Platform Analisis SROI & Monitoring Objek CSR — PRD

**Status:** Draft v0.1
**Author:** Bensan
**Date:** 3 Desember 2026

---

## Problem

Analisis Social Return on Investment (SROI) untuk program CSR (contoh: bantuan bibit kopi untuk petani dan pedagang/pengepul) saat ini dikerjakan manual: formulir survei diisi di lapangan (kertas/Word), data direkap ke spreadsheet, lalu dihitung dan disusun menjadi laporan secara terpisah. Akibatnya:

- Proses dari survei ke laporan lambat dan rawan salah hitung (faktor koreksi deadweight, attribution, displacement, drop-off mudah terlewat).
- Metodologi dan asumsi tidak terdokumentasi konsisten antar program, sehingga hasil sulit direproduksi dan diaudit.
- Penerima manfaat (petani, pedagang, dll.) tidak terpantau sebagai satu portofolio; progres pengembangan mereka tidak terlihat secara berkelanjutan, hanya saat evaluasi.
- Laporan SROI contoh (laporan "Screening SROI — Portofolio Petani Jawa Barat") bersifat prediktif dan dibuat otomatis dari data lain; belum ada pipeline yang menghasilkan laporan serupa dari data survei dampak aktual.

## Goals

- Pengguna dapat memasukkan hasil survei (upload Excel/CSV atau isi formulir digital) dan **otomatis** mendapat hasil evaluasi SROI per responden, per kelompok pemangku kepentingan, dan per program.
- Menghasilkan laporan SROI dengan struktur dan isi setara dokumen PDF acuan (ringkasan eksekutif, rasio SROI, rincian per pemangku kepentingan, metodologi, sensitivitas, kredibilitas, rekomendasi) dalam bentuk dashboard dan ekspor PDF.
- Mendukung banyak program CSR dengan **form builder dinamis**, dengan formulir Bibit Kopi (Petani & Pedagang/Pengepul) sebagai template awal.
- Mengelola petani, pedagang, dan tipe penerima manfaat lain sebagai **objek/target CSR** dan memantau progresnya secara realtime.
- Semua perhitungan transparan, dapat diaudit, dan dapat direproduksi (konfigurasi dan asumsi tersimpan sebagai snapshot per hasil).

## Users

*Asumsi (belum dikonfirmasi): peran berikut diturunkan dari alur pada formulir dan laporan acuan.*

| Peran | Deskripsi |
|---|---|
| **Admin Platform** | Mengelola organisasi, pengguna, peran, dan konfigurasi global (proxy library, parameter SROI default). |
| **CSR Manager / Analis Dampak** | Membuat program, mendaftarkan objek CSR, mengatur form dan model SROI, menelaah hasil, menerbitkan laporan. |
| **Enumerator Lapangan** | Mengisi survei digital atau mengunggah hasil survei untuk objek yang ditugaskan. |
| **Reviewer / Verifikator** | Memeriksa kualitas data survei dan menyetujui/menolak sebelum masuk perhitungan. |
| **Viewer (Pemangku Kepentingan)** | Akses baca ke dashboard dan laporan yang dibagikan (mis. manajemen, mitra, auditor). |

## User Stories

- Sebagai **CSR Manager**, saya ingin membuat program baru dan memilih/menyusun formulir survei per kelompok pemangku kepentingan, agar program berbeda bisa dievaluasi dengan instrumen yang sesuai.
- Sebagai **CSR Manager**, saya ingin menambahkan petani, pedagang, dan penerima manfaat lain (satuan atau massal) sebagai objek CSR pada sebuah program, agar progres mereka dapat dipantau.
- Sebagai **Enumerator**, saya ingin mengisi formulir survei langsung di sistem (dengan validasi dan tanda tangan digital), agar tidak perlu menulis ulang dari kertas.
- Sebagai **Analis**, saya ingin mengunggah file Excel/CSV berisi hasil survei dan melihat pratinjau serta error validasi sebelum data masuk, agar data massal cepat dan bersih.
- Sebagai **CSR Manager**, saya ingin begitu data survei terverifikasi, rasio SROI program ter-update otomatis beserta rincian per pemangku kepentingan, agar saya tidak menghitung manual.
- Sebagai **CSR Manager**, saya ingin mengubah asumsi (discount rate, proxy keuangan, horizon tahun) dan melihat dampaknya pada rasio, agar saya bisa menguji sensitivitas.
- Sebagai **CSR Manager**, saya ingin melihat status dan progres setiap objek CSR secara realtime di dashboard, agar saya cepat mengetahui mana yang tertinggal atau berisiko.
- Sebagai **Viewer**, saya ingin mengunduh laporan SROI dalam PDF, agar bisa dibagikan ke pihak lain.

## Scope

### In Scope (v1)

- Autentikasi, RBAC, multi-organisasi (tenant).
- Manajemen program CSR, kelompok pemangku kepentingan, dan objek CSR (petani, pedagang/pengepul, dan tipe lain yang dapat dikonfigurasi).
- Form builder dinamis dengan versioning, serta template preset Bibit Kopi (Petani, Pedagang/Pengepul).
- Pengumpulan data: formulir digital dan upload Excel/CSV (template dihasilkan otomatis dari form), validasi, alur verifikasi.
- Mesin SROI: perhitungan evaluatif berbasis data survei dengan faktor koreksi, discounting, proxy library, agregasi per pemangku kepentingan, sensitivitas, skor kredibilitas.
- Dashboard portofolio, program, dan objek; pembaruan realtime.
- Monitoring progres objek CSR (status, milestone, check-in berkala, alert).
- Laporan SROI (tampilan dan ekspor PDF), ekspor data Excel/CSV.
- Audit trail, manajemen persetujuan responden, perlindungan data pribadi.

### Out of Scope (v1)

- SROI **prediktif/ex-ante** dari data kelayakan/KYC seperti pada PDF acuan (modul Kelayakan 71,82/100 dan KYC risiko kredit/NPWP). Pada v1 data tersebut hanya bisa disimpan sebagai atribut kustom objek, tanpa perhitungan skor.
- Aplikasi mobile native dan mode offline penuh (formulir digital berbasis web responsif dengan simpan draf otomatis).
- OCR untuk scan/foto formulir kertas.
- Integrasi dengan sistem eksternal (ERP, bank, DJP, e-signature tersertifikasi).
- Narasi laporan yang ditulis AI (dicatat sebagai opsi v1.1, lihat R-RPT-8).
- Pembayaran, billing, dan kuota langganan.

## Konsep & Model Domain

| Entitas | Keterangan |
|---|---|
| **Organisasi** | Tenant pemilik data. |
| **Program** | Inisiatif CSR (mis. Bantuan Bibit Kopi 2026): periode, wilayah, total investasi, konfigurasi model SROI. |
| **Kelompok Pemangku Kepentingan** | Petani, Pedagang/Pengepul, Ekonomi Lokal, Komunitas, Pemerintah, Lingkungan, dll. (dikonfigurasi per program). |
| **Objek CSR** | Penerima manfaat/target: tipe (petani, pedagang, dll.), profil, lokasi, kelompok tani, nilai bantuan, status, riwayat progres. |
| **Template Form / Versi Form** | Definisi formulir dinamis (section, pertanyaan, aturan) dengan versi yang tidak dapat diubah setelah dipublikasikan. |
| **Gelombang Survei (Wave)** | Siklus pengumpulan data (mis. baseline, endline, tahun ke-1). |
| **Respons Survei** | Satu isian untuk satu objek pada satu wave; status Draft/Submitted/Verified/Rejected. |
| **Indikator** | Pemetaan jawaban ke komponen SROI: pilar, kelompok pemangku kepentingan, jenis (manfaat, biaya, koreksi), proxy keuangan. |
| **Proxy Keuangan** | Nilai moneter + sumber + tahun referensi, dapat diversi. |
| **Model SROI** | Parameter perhitungan: horizon, discount rate, aturan koreksi, alokasi investasi, ambang kelayakan. |
| **Hasil SROI** | Snapshot hasil hitung (nilai, rasio, rincian) beserta snapshot model dan versi form yang dipakai. |
| **Laporan** | Dokumen terbit yang dibuat dari satu Hasil SROI. |

## Requirements

Prioritas: **M** = Must (v1), **S** = Should (v1 jika memungkinkan), **C** = Could (setelah v1).

### A. Akun, Peran, dan Organisasi

- **R-AUTH-1 (M)** Login email + password; reset password; sesi dengan masa berlaku dan logout.
- **R-AUTH-2 (M)** RBAC dengan peran: Admin Platform, CSR Manager, Enumerator, Reviewer, Viewer. Izin dapat dibatasi per program.
- **R-AUTH-3 (M)** Isolasi data antar organisasi (multi-tenant) pada level query.
- **R-AUTH-4 (S)** Undang pengguna via email; penonaktifan pengguna tanpa menghapus jejak audit.
- **R-AUTH-5 (C)** SSO (Google/Microsoft) dan 2FA.

### B. Program dan Objek CSR

- **R-OBJ-1 (M)** CRUD Program: nama, deskripsi, periode, wilayah, total investasi, kelompok pemangku kepentingan, form yang dipakai, model SROI.
- **R-OBJ-2 (M)** CRUD Objek CSR dengan field baku: tipe, nama, identitas (nomor responden), kelompok/organisasi, desa/kecamatan/kabupaten/provinsi, koordinat (opsional), kontak, nilai bantuan/investasi untuk objek, tanggal masuk program, status.
- **R-OBJ-3 (M)** Tipe objek dapat dikonfigurasi (Petani, Pedagang/Pengepul, dan tipe lain, mis. UMKM, kelompok tani) dengan **field kustom** per tipe (teks, angka, tanggal, pilihan, file).
- **R-OBJ-4 (M)** Penambahan objek satuan lewat form dan massal lewat import Excel/CSV (template tersedia, pratinjau, laporan error per baris, deteksi duplikat berdasarkan nomor responden/nama+lokasi).
- **R-OBJ-5 (M)** Relasi: satu objek dapat terhubung ke objek lain (mis. petani ↔ kelompok tani, pedagang ↔ petani binaan) dan ke lebih dari satu program.
- **R-OBJ-6 (M)** Pencarian, filter (program, tipe, wilayah, status, wave), pengurutan, dan paginasi pada daftar objek.
- **R-OBJ-7 (M)** Halaman detail objek: profil, riwayat status, respons survei, indikator progres, kontribusi terhadap hasil SROI, dokumen/lampiran.
- **R-OBJ-8 (S)** Arsip objek (soft delete) dan pemulihan.

### C. Form Builder Dinamis

- **R-FORM-1 (M)** Pembuatan template form dengan section dan pertanyaan dengan tipe: teks, angka, mata uang (IDR), persen (0–100), tanggal, pilihan tunggal, pilihan ganda, **checkbox dengan isian angka bersyarat** (mis. "☐ Ya, hilang pendapatan: Rp ___"), pilihan "Tidak ada (Rp 0)", tanda tangan, foto/lampiran, lokasi GPS.
- **R-FORM-2 (M)** Setiap pertanyaan dapat diberi metadata analitik: **pilar** (Ekonomi, Sosial, Lingkungan), **peran** (Biaya/Input, Manfaat, Koreksi), **jenis koreksi** (Deadweight, Attribution, Displacement, Drop-off), **kelompok pemangku kepentingan**, dan **satuan**.
- **R-FORM-3 (M)** Pemetaan pertanyaan ke **Indikator** dan ke aturan valuasi (nilai langsung dalam Rp, atau kuantitas × proxy keuangan; lihat bagian Spesifikasi Perhitungan).
- **R-FORM-4 (M)** Aturan validasi per pertanyaan: wajib, rentang min/maks, format, antar-field (mis. bibit hidup ≤ bibit diterima), dan logika kondisional (tampil/sembunyi, wajib bila).
- **R-FORM-5 (M)** Versioning: form harus dipublikasikan sebelum dipakai; versi yang sudah punya respons tidak dapat diubah, hanya dapat di-clone menjadi versi baru. Setiap respons menyimpan referensi versi form.
- **R-FORM-6 (M)** Template preset **Bibit Kopi — Petani** dan **Bibit Kopi — Pedagang/Pengepul** (10 dan 9 pertanyaan, lihat Lampiran A) tersedia saat instalasi dan dapat di-clone.
- **R-FORM-7 (M)** Satu program dapat memakai beberapa form (satu per kelompok pemangku kepentingan) dan beberapa wave.
- **R-FORM-8 (S)** Impor/ekspor definisi form sebagai JSON untuk dipakai ulang antar organisasi.
- **R-FORM-9 (S)** Pratinjau form dan uji aturan validasi sebelum publikasi.

### D. Pengumpulan Data Survei

**D1. Formulir digital**

- **R-SRV-1 (M)** Enumerator mengisi form untuk objek yang ditugaskan; bagian identitas (No. responden, tanggal, enumerator, nama, kelompok, desa/kec., profil lahan/usaha) terisi otomatis dari data objek bila tersedia.
- **R-SRV-2 (M)** Simpan draf otomatis; lanjutkan nanti; status Draft → Submitted.
- **R-SRV-3 (M)** Pengesahan: tanda tangan digital responden dan enumerator (gambar tanda tangan + nama terang + timestamp), serta pernyataan persetujuan (consent) responden.
- **R-SRV-4 (S)** Penugasan survei: CSR Manager menugaskan daftar objek ke enumerator; enumerator melihat daftar tugas dan progres.

**D2. Upload Excel/CSV**

- **R-IMP-1 (M)** Sistem menghasilkan **template Excel/CSV per versi form** (satu baris per responden; kolom sesuai pertanyaan dan sub-isian; petunjuk kolom dan contoh).
- **R-IMP-2 (M)** Upload file (.xlsx, .csv, UTF-8); pemetaan kolom otomatis berdasarkan template, dengan opsi pemetaan manual bila header berbeda.
- **R-IMP-3 (M)** Pratinjau sebelum commit: jumlah baris valid/error/peringatan; daftar error per baris dan kolom (tipe data, rentang, wajib, objek tidak ditemukan, duplikat respons pada wave yang sama).
- **R-IMP-4 (M)** Commit bersifat atomik per batch atau "hanya baris valid" (pilihan pengguna); riwayat batch import (siapa, kapan, file asal, hasil) dan **rollback** satu batch selama belum diverifikasi.
- **R-IMP-5 (M)** Proses import berjalan **asinkron** untuk file besar, dengan indikator progres dan notifikasi selesai.
- **R-IMP-6 (S)** Objek yang belum terdaftar dapat dibuat otomatis dari file survei bila opsi diaktifkan.

**D3. Verifikasi dan kualitas data**

- **R-QA-1 (M)** Alur status respons: Draft → Submitted → (Verified | Rejected + alasan) → dapat di-resubmit. Hanya respons **Verified** masuk perhitungan SROI (dapat diubah per program menjadi "Submitted juga dihitung").
- **R-QA-2 (M)** Pemeriksaan otomatis dan penandaan (flag): nilai ekstrem (outlier vs. median kelompok), inkonsistensi (mis. harga jual sesudah ≠ konsisten dengan tambahan pendapatan), persentase di luar 0–100, field wajib kosong, atribusi + deadweight ekstrem.
- **R-QA-3 (M)** Reviewer dapat mengedit nilai dengan alasan wajib; semua perubahan tercatat (nilai lama, nilai baru, pengguna, waktu).
- **R-QA-4 (S)** Reviewer dapat memverifikasi massal (bulk approve) untuk respons tanpa flag.

### E. Mesin SROI

- **R-SROI-1 (M)** Setiap kali respons berstatus Verified bertambah/berubah, mesin menghitung ulang secara otomatis (asinkron) dan menyimpan **Hasil SROI** baru; hasil sebelumnya tetap tersimpan sebagai riwayat.
- **R-SROI-2 (M)** Perhitungan per respons mengikuti Spesifikasi Perhitungan di bawah, menghasilkan: total manfaat bruto, penyesuaian koreksi, manfaat bersih per tahun, nilai kini (PV) manfaat, total investasi/biaya, rasio SROI, dan SROI bersih.
- **R-SROI-3 (M)** Agregasi hasil di level **kelompok pemangku kepentingan** (Petani, Pedagang, Ekonomi Lokal, Komunitas, Pemerintah, Lingkungan), **pilar** (Ekonomi, Sosial, Lingkungan), **program**, dan **wilayah**.
- **R-SROI-4 (M)** Menghasilkan tabel seperti pada PDF acuan: per kelompok → Investasi (IDR), Nilai Sosial Diciptakan (IDR), Rasio SROI (x : 1), deskripsi dampak utama; plus baris total dan **distribusi nilai sosial per IDR 1** investasi (termasuk nilai negatif untuk dampak negatif).
- **R-SROI-5 (M)** **Parameter Model SROI** per program (dapat diubah CSR Manager dan di-versi): horizon (tahun), discount rate, tahun mulai manfaat (lag produksi), jam kerja per hari dan minggu per tahun untuk valuasi tenaga kerja, kebijakan drop-off (konstan/linear), aturan alokasi investasi ke kelompok, ambang rasio untuk pernyataan kelayakan.
- **R-SROI-6 (M)** **Proxy Library**: daftar proxy keuangan (nama, nilai, satuan, sumber, tahun, wilayah) yang bisa dirujuk indikator; perubahan proxy membuat versi baru dan dapat memicu hitung ulang.
- **R-SROI-7 (M)** **Snapshot reproduksibilitas**: setiap Hasil SROI menyimpan parameter model, versi proxy, versi form, dan daftar ID respons yang dipakai.
- **R-SROI-8 (M)** **Analisis sensitivitas otomatis**: rasio SROI ketika parameter kunci divariasikan (mis. manfaat ±10/25/50%, deadweight, attribution, discount rate, horizon), ditampilkan sebagai tabel skenario (setara temuan "peningkatan 10% → ±2,15 : 1" pada PDF).
- **R-SROI-9 (M)** **Skor kredibilitas** (Tinggi/Sedang/Rendah) dengan komponen: kualitas data (kelengkapan, persen respons terverifikasi, jumlah flag terbuka, cakupan responden terhadap populasi objek), kredibilitas valuasi (persen nilai yang berasal dari nilai langsung/proxy bersumber vs. asumsi). Aturan skor tampil transparan dan bisa dikonfigurasi.
- **R-SROI-10 (M)** **Pernyataan kelayakan** otomatis berdasarkan ambang yang dapat dikonfigurasi (default: *Worth It* bila rasio > 1; ambang lain TBD) dan daftar syarat/risiko yang dihasilkan dari aturan.
- **R-SROI-11 (M)** **Ekstrapolasi sampel ke populasi (opsional)**: bila hanya sebagian objek disurvei, CSR Manager dapat memilih menampilkan hasil "sampel" atau "diekstrapolasi ke seluruh objek aktif" dengan metode yang dicantumkan di laporan.
- **R-SROI-12 (M)** **Rekomendasi berbasis aturan**: sistem menghasilkan daftar rekomendasi dari pola data (mis. pendorong nilai terbesar, indikator bernilai negatif, persentase deadweight tinggi, objek tanpa respons terverifikasi).
- **R-SROI-13 (S)** Pembanding antar wave/program (perubahan rasio dari waktu ke waktu).
- **R-SROI-14 (S)** Tagging indikator ke SDG (mis. SDG 1, 8, 12, 13, 15) dan ringkasan kontribusi SDG pada hasil.
- **R-SROI-15 (C)** Mode **prediktif (ex-ante)** dari asumsi + data kelayakan (seperti PDF acuan).

### F. Dashboard

- **R-DASH-1 (M)** **Dashboard portofolio** (semua program): jumlah objek per tipe dan status, total investasi, rasio SROI agregat, cakupan survei (disurvei / terverifikasi / total objek), daftar program dengan rasio dan tren.
- **R-DASH-2 (M)** **Dashboard program**: rasio SROI total, rincian per kelompok pemangku kepentingan, distribusi nilai per IDR 1, indikator per pilar, status pengumpulan data, flag kualitas data.
- **R-DASH-3 (M)** **Detail hasil SROI** yang memuat seluruh bagian pada PDF acuan (lihat Lampiran B) sebagai tampilan di sistem, dengan akses ke metodologi rinci dan konfigurasi yang dipakai.
- **R-DASH-4 (M)** **Pembaruan realtime**: perubahan data (respons baru, verifikasi, status objek, hasil SROI baru) tercermin di dashboard tanpa reload, dengan latensi target ≤ 5 detik (SSE/WebSocket).
- **R-DASH-5 (M)** Filter global (program, wave, tipe objek, wilayah, rentang tanggal) yang berlaku konsisten pada seluruh widget.
- **R-DASH-6 (S)** Tampilan peta sebaran objek CSR (berdasarkan koordinat/desa) dengan agregat per wilayah.
- **R-DASH-7 (S)** Drill-down dari angka agregat ke daftar objek/respons pembentuknya.

### G. Monitoring Progres Objek CSR (Realtime)

- **R-MON-1 (M)** **Siklus status** objek (dapat dikonfigurasi, default): Terdaftar → Terverifikasi → Intervensi Berjalan → Dalam Pemantauan → Dievaluasi (SROI) → Selesai/Keluar. Perubahan status tercatat di riwayat.
- **R-MON-2 (M)** **Indikator progres** per objek yang dapat dikonfigurasi per program (contoh program bibit kopi: bibit diterima, bibit hidup, tingkat hidup %, luas lahan, hasil panen, tambahan pendapatan), nilai diambil dari respons survei atau check-in.
- **R-MON-3 (M)** **Check-in/monitoring berkala**: form bertipe "monitoring" (memakai form builder) yang dapat dijadwalkan per periode dan diisi enumerator; hasilnya memperbarui indikator progres dan timeline objek.
- **R-MON-4 (M)** **Milestone** per program (nama, target tanggal, kriteria) dan pelacakan penyelesaian per objek.
- **R-MON-5 (M)** **Alert berbasis aturan** (mis. survei terlambat, tingkat hidup di bawah ambang, tidak ada check-in dalam N hari, flag kualitas data terbuka), tampil di dashboard dan notifikasi in-app.
- **R-MON-6 (S)** Notifikasi email untuk alert dan tugas; preferensi notifikasi per pengguna.
- **R-MON-7 (S)** Skor/penanda kesehatan objek (on-track / perlu perhatian / berisiko) berdasarkan aturan yang dikonfigurasi.
- **R-MON-8 (M)** Timeline aktivitas per objek (status, survei, check-in, catatan, lampiran) dengan pencatat dan waktu.

### H. Laporan dan Ekspor

- **R-RPT-1 (M)** Generate **laporan SROI PDF** dari satu Hasil SROI dengan struktur bagian sesuai Lampiran B, bahasa Indonesia, nilai dalam IDR, dan mencantumkan tanggal/versi hasil, parameter model, serta cakupan data.
- **R-RPT-2 (M)** Laporan yang diterbitkan bersifat tetap (immutable) dan merujuk Hasil SROI tertentu; perubahan data setelahnya tidak mengubah laporan yang sudah terbit, tetapi sistem menandai bila ada hasil yang lebih baru.
- **R-RPT-3 (M)** Ekspor data mentah dan hasil hitung ke Excel/CSV (respons, indikator, hasil per respons/kelompok/program).
- **R-RPT-4 (M)** Ekspor laporan memuat seluruh tabel dan angka identik dengan tampilan sistem (satu sumber data).
- **R-RPT-5 (S)** Tautan baca-saja (read-only) untuk laporan dengan masa berlaku dan opsi cabut akses.
- **R-RPT-6 (S)** Ringkasan eksekutif per kelompok pemangku kepentingan.
- **R-RPT-7 (C)** Laporan gabungan beberapa program.
- **R-RPT-8 (C)** Narasi laporan (ringkasan eksekutif, kesimpulan) dapat dibantu AI **dengan angka dikunci dari mesin SROI** (AI tidak boleh mengubah angka), dan wajib ditinjau manusia sebelum terbit.

### I. Keamanan, Privasi, dan Audit

- **R-SEC-1 (M)** **Audit trail** untuk semua perubahan data penting (objek, respons, parameter model, proxy, status, laporan): pengguna, waktu, nilai lama/baru.
- **R-SEC-2 (M)** Perlindungan data pribadi sesuai UU PDP: enkripsi saat transit dan saat disimpan untuk data pribadi (nama, kontak, tanda tangan, koordinat), consent responden tercatat, pembatasan akses berdasarkan peran.
- **R-SEC-3 (M)** Penyimpanan file (tanda tangan, lampiran) di object storage dengan akses terotorisasi (URL bertanda tangan/berumur pendek).
- **R-SEC-4 (M)** Permintaan penghapusan/anonimisasi data pribadi objek/responden tanpa merusak agregat hasil yang sudah terbit.
- **R-SEC-5 (S)** Kebijakan retensi data per organisasi.

### J. Persyaratan Non-Fungsional

- **R-NFR-1 (M)** Kinerja: halaman dashboard utama termuat ≤ 3 detik (p95) untuk 100.000 respons; import 5.000 baris selesai ≤ 60 detik; hitung ulang SROI program berisi 5.000 respons ≤ 60 detik.
- **R-NFR-2 (M)** Ketepatan numerik: perhitungan moneter memakai tipe desimal (bukan floating point); pembulatan hanya pada tampilan.
- **R-NFR-3 (M)** Ketersediaan target 99,5%; backup harian dan uji pemulihan.
- **R-NFR-4 (M)** Lokalisasi: bahasa Indonesia default, mata uang IDR, zona waktu WIB, format angka Indonesia.
- **R-NFR-5 (M)** Pengujian: unit test mesin SROI dengan kasus acuan (termasuk worked example di bawah), uji integrasi alur import → verifikasi → hitung.
- **R-NFR-6 (S)** Observabilitas: logging terstruktur, metrik antrean job, dan pelacakan error.
- **R-NFR-7 (M)** Aksesibilitas dasar dan responsif untuk penggunaan di ponsel oleh enumerator (fungsional, tanpa ketentuan visual).

## Spesifikasi Perhitungan SROI

*Asumsi: dirancang dari formulir Bibit Kopi (data evaluatif/ex-post) dan metodologi pada PDF acuan (SROI = Total Nilai Sosial / Investasi; faktor deadweight dan atribusi). Rumus berikut adalah usulan dan harus divalidasi (lihat Risiko & Pertanyaan Terbuka).*

**1. Manfaat bruto per tahun per respons**

`Manfaat_bruto = Σ (nilai indikator manfaat bernilai Rp)` , dengan indikator berupa nilai langsung (Rp/tahun) atau `kuantitas × proxy`. Nilai berbasis musim dikonversi ke per tahun (mis. hemat air Rp/musim × jumlah musim per tahun, parameter program).

**2. Koreksi**

- Deadweight (DW): persentase yang tetap terjadi tanpa program (mis. pertanyaan "tetap tanam X%").
- Atribusi: persentase kontribusi pihak lain (A_lain). Kontribusi program = `1 − A_lain`.
- Displacement (D): nilai Rp/tahun yang hilang/bergeser (pendapatan tanaman lain yang tergusur; pembelian dari petani lain yang turun).

`Manfaat_bersih_tahunan = Manfaat_bruto × (1 − DW) × (1 − A_lain) − D`

**3. Horizon dan drop-off**

- Horizon `N` = masa panen optimal/masa kemitraan stabil dari responden (dibatasi maksimum horizon program).
- Manfaat dihitung mulai tahun ke-`s` (default `s = 1`, dapat diubah untuk lag produksi) sampai tahun `s + N − 1`; setelah itu 0 (drop-off konstan, default) atau menurun linear (opsi).

**4. Nilai kini**

`PV_manfaat = Σ_t [ Manfaat_bersih_t / (1 + r)^t ]`

**5. Investasi/biaya**

`Investasi = nilai bantuan program untuk objek + biaya tambahan responden (biaya tunai + waktu kerja ekstra × upah)`

Valuasi waktu kerja: `jam/minggu × minggu per tahun ÷ jam kerja per hari × upah harian` (parameter program: default 52 minggu, 8 jam/hari). Alokasi investasi ke kelompok pemangku kepentingan mengikuti aturan di Model SROI (default: investasi tercatat pada objek asalnya; investasi kelompok tanpa objek, mis. Lingkungan, bernilai 0).

**6. Rasio**

- `Rasio SROI = PV_manfaat_total ÷ Investasi_total`
- `SROI bersih = (PV_manfaat_total − Investasi_total) ÷ Investasi_total`
- Rasio kelompok pemangku kepentingan dihitung terpisah; kelompok dengan investasi 0 menampilkan "N/A" dan kontribusinya tetap masuk total.
- "Nilai per IDR 1" = `PV_manfaat_kelompok ÷ Investasi_total`.

**7. Contoh hitung (ilustrasi, angka fiktif)**

| Parameter | Nilai |
|---|---|
| Tambahan pendapatan bersih + hemat beli bibit | Rp 6.000.000 + Rp 1.000.000 = Rp 7.000.000/tahun |
| Deadweight / pihak lain / displacement | 20% / 10% / Rp 500.000 per tahun |
| Horizon / discount rate | 8 tahun / 10% |
| Investasi (bantuan + biaya tambahan) | Rp 3.000.000 + Rp 1.000.000 = Rp 4.000.000 |

Manfaat bersih per tahun = 7.000.000 × 0,8 × 0,9 − 500.000 = **Rp 4.540.000**.
Faktor anuitas 8 tahun @10% ≈ 5,3349 → PV ≈ **Rp 24,22 juta**.
Rasio SROI ≈ 24,22 ÷ 4,00 ≈ **6,06 : 1**.

## Success Metrics

*Target berikut adalah placeholder, perlu disepakati.*

| Metrik | Target |
|---|---|
| Waktu dari data survei terverifikasi ke hasil SROI | ≤ 5 menit (otomatis) — [TBD] |
| Waktu penyusunan laporan SROI per program | Turun dari [baseline TBD] hari menjadi ≤ 1 jam |
| Persentase baris import yang lolos validasi pada upload pertama | ≥ 80% — [TBD] |
| Selisih hasil mesin vs. perhitungan manual pada kasus acuan | 0 (setelah pembulatan) |
| Cakupan survei terverifikasi terhadap objek CSR aktif | ≥ [TBD]% |
| Latensi pembaruan dashboard setelah perubahan data | ≤ 5 detik (p95) |
| Jumlah program yang dievaluasi memakai platform pada 6 bulan pertama | [TBD] |

## Risiko & Pertanyaan Terbuka

**Risiko metodologi**

1. **Double counting**: Pertanyaan "tambahan pendapatan bersih" (ekonomi) dan "penggunaan tambahan penghasilan untuk sekolah/kesehatan/rumah/tabungan" (sosial) menggunakan sumber uang yang sama. Default usulan: nilai penggunaan pendapatan **tidak** dijumlahkan ke manfaat, hanya sebagai indikator pendukung (dapat diaktifkan per model). Perlu keputusan.
2. **Indikator tanpa nilai Rp**: "Erosi berkurang di lahan X Ha", "kelompok tani lebih aktif", "kemitraan lebih pasti" belum bernilai moneter. Perlu proxy dari Proxy Library atau dicatat sebagai indikator non-moneter.
3. **Nilai pelatihan (kesediaan membayar)** adalah proxy, bukan arus kas; perlu aturan apakah dihitung penuh atau dengan bobot.
4. **Lag produksi tanaman kopi**: bibit baru berproduksi beberapa tahun kemudian; pengisian "sebelum/sesudah" bergantung pada waktu survei. Perlu aturan tahun mulai manfaat dan penanganan wave.
5. **Alokasi investasi per kelompok**: PDF acuan membagi investasi ke kelompok (mis. Petani IDR 1,05 M, Ekonomi Lokal IDR 225 jt) tanpa penjelasan dasar alokasi. Perlu aturan baku.
6. **Kelompok non-survei**: nilai Pemerintah (pajak), Komunitas (risiko kredit) dan Lingkungan pada PDF diturunkan dari data KYC/kelayakan, bukan dari kedua formulir. Pada v1 kelompok ini hanya dapat terisi dari indikator yang dipetakan dari form (mis. Ekonomi Lokal dari form Pedagang) atau input manual terkonfigurasi.
7. **Bias recall dan self-report**: jawaban responden mengenai pendapatan dan persentase koreksi rawan bias; mitigasi lewat flag outlier dan skor kredibilitas.
8. **Representativitas sampel** saat ekstrapolasi ke seluruh objek.

**Risiko produk/teknis**

9. Kualitas data upload Excel/CSV yang bervariasi; mitigasi lewat template terikat versi form dan pratinjau error.
10. Perubahan form/proxy di tengah program menyebabkan hasil tidak sebanding antar wave; mitigasi lewat versioning dan snapshot.
11. Beban hitung ulang saat proxy/parameter berubah pada program besar; mitigasi lewat job asinkron dan hitung ulang bertahap.
12. Data pribadi petani (identitas, lokasi); wajib kepatuhan UU PDP dan consent.

**Pertanyaan terbuka (belum dijawab, dengan asumsi sementara)**

| # | Pertanyaan | Asumsi sementara dalam PRD ini |
|---|---|---|
| 1 | Siapa saja peran pengguna? | 5 peran: Admin Platform, CSR Manager, Enumerator, Reviewer, Viewer |
| 2 | Arti "realtime"? | Dashboard ter-update saat data berubah **dan** ada monitoring berkala (check-in, milestone, alert) |
| 3 | Metode SROI: 1 tahun tanpa diskonto (PDF) atau multi-tahun? | Multi-tahun dengan discount rate dapat diatur (default 10%, TBD) dan horizon dari jawaban drop-off; mode 1 tahun tanpa diskonto tersedia dengan menyetel horizon = 1 dan r = 0 |
| 4 | Nilai default discount rate, proxy keuangan, dan ambang kelayakan? | TBD, diisi tim analis; proxy awal diambil dari sumber yang dapat dicantumkan |
| 5 | Apakah modul KYC/kelayakan (PDF acuan) akan dimasukkan di fase berikutnya? | Di luar v1 |
| 6 | Apakah satu organisasi dapat memiliki banyak enumerator eksternal (lembaga lain)? | Ya, melalui peran dan penugasan per program |
| 7 | Apakah laporan perlu logo/identitas organisasi? | Pengaturan identitas organisasi pada laporan (nama, logo) disediakan; gaya visual mengikuti design system tim |

## Timeline

*Usulan fase (durasi TBD).*

| Fase | Cakupan | Durasi |
|---|---|---|
| 1. Fondasi | Auth, RBAC, multi-tenant, Program, Objek CSR (CRUD + import), audit trail | TBD |
| 2. Form Builder & Pengumpulan Data | Form builder + versioning, template preset Bibit Kopi, formulir digital, upload Excel/CSV, verifikasi | TBD |
| 3. Mesin SROI | Model SROI, Proxy Library, hitung per respons, agregasi, sensitivitas, kredibilitas, kelayakan | TBD |
| 4. Dashboard & Monitoring | Dashboard portofolio/program/objek, realtime, check-in, milestone, alert | TBD |
| 5. Laporan & Hardening | Laporan PDF, ekspor, tautan baca-saja, uji kinerja dan keamanan, UAT | TBD |

---

## Lampiran A — Pemetaan Formulir Bibit Kopi ke Indikator SROI

### A1. Formulir Petani

**Identitas & profil lahan**: No. responden, tanggal, nama enumerator, nama petani, kelompok tani, desa/kec., bibit diterima (btg), bibit hidup (btg), luas lahan (Ha). *Aturan: bibit hidup ≤ bibit diterima; tingkat hidup % dihitung otomatis dan menjadi indikator progres.*

| No | Pilar / Aspek | Isian | Peran dalam perhitungan |
|---|---|---|---|
| 1 | Ekonomi — Modal Petani | Biaya tambahan (Rp); kerja ekstra (jam/minggu); upah lokal (Rp/hari) | **Biaya/Investasi** petani (tunai + waktu × upah) |
| 2 | Ekonomi — Hasil & Harga | Sebelum: kg/tahun, harga Rp/kg; Sesudah: kg/tahun, harga Rp/kg | Indikator pendukung & validasi silang terhadap no. 3 (selisih pendapatan kotor) |
| 3 | Ekonomi — Pendapatan | Tambahan pendapatan bersih (Rp/tahun); hemat beli bibit (Rp) | **Manfaat** utama (Kelompok: Petani) |
| 4 | Sosial — Pelatihan | Tidak dapat (Rp 0) / Ya, sanggup bayar setara (Rp) | **Manfaat** berbasis proxy kesediaan membayar |
| 5 | Sosial — Kesejahteraan & Kelompok | Sekolah/Kesehatan (Rp/tahun); perbaikan rumah/tabungan (Rp/tahun); kelompok tani lebih aktif & jual bersama | Indikator pendukung (default tidak dijumlahkan, lihat risiko double counting); status kelompok non-moneter |
| 6 | Lingkungan — Lahan, Air & Bahan Kimia | Erosi berkurang (Ha); hemat air irigasi (Rp/musim); hemat pupuk kimia (Rp/tahun) | **Manfaat** (hemat air, pupuk bernilai Rp); erosi: Ha × proxy atau non-moneter |
| 7 | Koreksi 1 — Deadweight | 0% / tetap tanam X% | **DW** |
| 8 | Koreksi 2 — Attribution | 0% / pihak lain (nama): X% | **A_lain** |
| 9 | Koreksi 3 — Displacement | Tidak (Rp 0) / hilang pendapatan (Rp/tahun) | **D** |
| 10 | Koreksi 4 — Drop-off | Masa panen optimal (tahun) | **Horizon N** |

**Pengesahan**: tanda tangan responden dan enumerator (nama terang, waktu).

### A2. Formulir Pedagang / Pengepul

**Identitas & profil usaha**: No. responden, tanggal, enumerator, nama pedagang/usaha, peran (Pengepul / Pedagang Besar / Koperasi-Roastery), desa/kec., lama usaha (tahun), serapan program (kg/tahun).

| No | Pilar / Aspek | Isian | Peran dalam perhitungan |
|---|---|---|---|
| 1 | Ekonomi — Modal Pedagang | Biaya operasional tambahan (Rp/tahun); bantuan/fasilitas ke petani (Rp/tahun) | **Biaya/Investasi** pedagang |
| 2 | Ekonomi — Volume & Harga | Sebelum/sesudah: kg/tahun, harga Rp/kg | Indikator pendukung & validasi silang |
| 3 | Ekonomi — Laba & Efisiensi | Tambahan laba bersih (Rp/tahun); hemat biaya cari pasokan (Rp/tahun) | **Manfaat** utama (Kelompok: Pedagang / Ekonomi Lokal) |
| 4 | Sosial — Kemitraan & Akses Pasar | Tidak ada perubahan / kemitraan lebih pasti; nilai transaksi/kontrak baru (Rp/tahun) | **Manfaat** (default: nilai transaksi baru tidak dihitung penuh sebagai manfaat; perlu proxy margin — TBD) |
| 5 | Lingkungan — Logistik & Susut Panen | Hemat BBM/logistik (Rp/tahun); biji afkir turun (%) dan nilai hemat (Rp/tahun) | **Manfaat** |
| 6 | Koreksi 1 — Deadweight | 0% / tetap tercapai X% | **DW** |
| 7 | Koreksi 2 — Attribution | 0% / pihak lain: X% | **A_lain** |
| 8 | Koreksi 3 — Displacement | Tidak menggeser / beli dari petani lain turun (Rp/tahun) | **D** |
| 9 | Koreksi 4 — Drop-off | Masa kemitraan & manfaat stabil (tahun) | **Horizon N** |

## Lampiran B — Struktur Laporan SROI (Mengacu pada PDF Acuan)

1. Ringkasan Eksekutif: rasio SROI (IDR X per IDR 1), pendorong nilai utama per kelompok, tiga area penciptaan nilai teratas, dampak negatif, tingkat keyakinan, pernyataan kelayakan.
2. Proses Metodologi Riset: tahapan analisis yang dipakai pada program (pada v1: pengumpulan survei → verifikasi → perhitungan SROI).
3. Ringkasan Temuan Kunci (dari data survei: cakupan responden, profil, indikator utama).
4. Indeks Skor SROI: tabel per kelompok pemangku kepentingan (Investasi, Nilai Sosial, Rasio, Deskripsi Dampak) + total; distribusi nilai sosial per IDR 1 investasi.
5. Metodologi Kalkulasi Rinci: rumus, investasi awal, deadweight, atribusi, displacement, drop-off, discount rate, horizon.
6. Analisis Dampak per Pemangku Kepentingan: hasil sosial spesifik, metode valuasi, validasi, atribusi, kontribusi SROI, keterkaitan SDG.
7. Kualitas SROI & Penilaian Kredibilitas: kualitas data, kredibilitas valuasi, batasan utama, analisis sensitivitas.
8. Rekomendasi Strategis untuk Peningkatan Dampak.
9. Kesimpulan.
10. Lampiran: parameter model, proxy yang dipakai, daftar form/versi, daftar objek/respons yang diperhitungkan, riwayat verifikasi.

## Lampiran C — Arsitektur & Data (Usulan Teknis, Perlu Konfirmasi Tim)

*Asumsi: dapat disesuaikan dengan stack tim.*

- **Frontend**: aplikasi web responsif; koneksi realtime via SSE/WebSocket.
- **Backend**: REST API (JSON); antrean job untuk import, hitung ulang SROI, dan generate PDF; mesin SROI sebagai modul/service terpisah dengan test suite sendiri.
- **Database**: relasional (mis. PostgreSQL) dengan tipe numerik desimal; kolom JSON untuk jawaban dinamis dan snapshot; indeks pada (org_id, program_id, wave_id, status).
- **Penyimpanan file**: object storage untuk tanda tangan, lampiran, file import, dan PDF laporan.
- **Tabel utama**: `organizations`, `users`, `memberships`, `programs`, `stakeholder_groups`, `csr_objects`, `object_types`, `object_custom_fields`, `object_status_history`, `form_templates`, `form_versions`, `form_questions`, `indicators`, `waves`, `survey_responses`, `response_answers`, `response_reviews`, `import_batches`, `proxies`, `proxy_versions`, `sroi_models`, `sroi_results`, `sroi_result_lines`, `monitoring_indicators`, `milestones`, `alerts`, `reports`, `audit_logs`.
- **Endpoint (garis besar)**: `/programs`, `/objects` (+ `/import`), `/forms` (+ `/versions`, `/template.xlsx`), `/responses` (+ `/import`, `/verify`), `/sroi/models`, `/sroi/results` (+ `/recalculate`, `/sensitivity`), `/proxies`, `/monitoring`, `/reports` (+ `/pdf`), `/stream` (realtime).
