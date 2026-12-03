# PRD: Audit Menyeluruh & Fix Plan Platform SROI CSR

## 1. Executive Summary & Hasil Audit Codebase

Dokumen ini merangkum hasil audit menyeluruh terhadap seluruh rute, komponen UI, Server Actions, dan relasi skema Prisma (`prisma/schema.prisma`) pada aplikasi SROI CSR, sekaligus menetapkan rencana perbaikan terstruktur.

### A. Temuan Fitur Redundant (Tumpang Tindih)
| No | Fitur / Rute | Kondisi Saat Ini | Keputusan Arsitektur |
| :--- | :--- | :--- | :--- |
| R-1 | `app/programs/[id]/monitoring/page.tsx` | Sub-halaman terpisah yang kini duplikat dengan Tab **Performa & Catatan** (`?tab=monitoring`) di `app/programs/[id]/page.tsx`. Masih ditautkan dari `app/dashboard/page.tsx` (baris 455, 509) dan `app/programs/page.tsx` (baris 211). | **Konsolidasi**: Ubah rute `/programs/[id]/monitoring` menjadi `redirect('/programs/[id]?tab=monitoring')` dan perbarui semua tautan di Dashboard & Programs. |
| R-2 | `app/ai-analyzer/*` (`/ai-analyzer`) | Berjalan sebagai sandbox terisolasi (DeepSeek two-stage SROI) tanpa menulis ke model `Program` / `SroiResult`. | **Dipertahankan (By Design)**: Tetap dipertahankan sebagai entry point POC sesuai keputusan produk; tidak dimodifikasi pada sprint perbaikan inti. |

### B. Temuan Relasi Data Terputus (Missing Data Relations)
| No | Masalah Relasi | Dampak ke Pengguna | Solusi |
| :--- | :--- | :--- | :--- |
| D-1 | **Anggota tanpa Program tidak bisa ditautkan belakangan** | Setelah dropdown Program CSR dihapus dari `/objects/register`, tidak ada action maupun UI (`assignObjectToProgramAction`) untuk menautkan `CsrObject` yang sudah terdaftar ke `Program` (`CsrObjectProgram` + `aidValue`). | Tambahkan alur **dua arah**: tombol **"Tautkan Anggota / Salurkan Bantuan"** di `/programs/[id]` (Tab Ringkasan & Anggota) dan tombol **"Tautkan ke Program"** di `/objects/[id]`. |
| D-2 | **Tidak bisa menambah Periode (`Wave`) baru** | `Wave` hanya dibuat saat program pertama kali dibuat (`createProgramAction`). Tidak ada `createWaveAction` atau UI untuk menambah periode baru (mis. *Endline Tahun 2*) pada program yang sudah berjalan. | Tambahkan `createWaveAction` dan dialog **"Tambah Periode"** di `/programs/[id]` (Tab Ringkasan & Anggota). |
| D-3 | **Check-in Monitoring tidak terhubung ke Periode (`Wave`)** | `MonitoringIndicator` hanya memiliki `programId` dan `csrObjectId`, belum memiliki `waveId` opsional. | Tambahkan field opsional `waveId` pada `MonitoringIndicator` (atau filter periode di UI) agar catatan lapangan bisa dikelompokkan per periode bantuan. |

### C. Temuan Alur Rusak / Belum Lengkap (Broken / Incomplete CRUD & UX)
| No | Area | Kondisi Saat Ini | Dampak |
| :--- | :--- | :--- | :--- |
| B-1 | **Edit Program** (`/programs/[id]`) | Tidak ada `updateProgramAction` maupun UI edit deskripsi, anggaran (`totalInvestment`), tanggal selesai, atau status (`ACTIVE` → `COMPLETED`). | Kesalahan input anggaran/deskripsi program tidak bisa diperbaiki tanpa edit DB manual. |
| B-2 | **Edit Profil & Alamat Anggota** (`/objects/[id]`) | Tidak ada `updateCsrObjectAction` untuk mengubah nama, kelompok, no HP, atau alamat (`village`, `district`, `regency`, `province`) sekaligus memicu ulang geocoding ke peta. | Anggota lama atau yang salah ketik alamat tetap memiliki koordinat kosong/keliru di peta sebaran. |
| B-3 | **Manajemen User & RBAC** (`/admin`) | Halaman `/admin` bersifat *read-only*; admin tidak dapat menambah akun baru, mengubah peran RBAC, atau menonaktifkan akun. | Penambahan enumerator/reviewer baru tidak bisa dilakukan melalui UI. |

---

## 2. Scope & Prioritas (MoSCoW)

- **Must Have (P0 — Relasi Data & Alur Kritis)**:
  - Penautan dua arah Anggota ↔ Program + Nilai Bantuan (`assignObjectToProgramAction`, `removeObjectFromProgramAction`).
  - Penambahan Periode / Wave baru pada Program (`createWaveAction`).
- **Should Have (P1 — Konsolidasi Redundansi & Edit Operasional)**:
  - Konsolidasi `/programs/[id]/monitoring` → redirect ke `/programs/[id]?tab=monitoring` & update link di Dashboard/Programs.
  - Edit Profil Program (`updateProgramAction`) & Edit Profil Anggota + re-geocode otomatis (`updateCsrObjectAction`).
- **Could Have (P2 — Admin RBAC & Monitoring per Periode)**:
  - Manajemen User & Peran RBAC di `/admin` (`createUserAction`, `updateMembershipRoleAction`, `toggleUserActiveAction`).
  - Relasi opsional `waveId` pada `MonitoringIndicator`.
- **Won't Have (Out of Scope)**:
  - Integrasi `/ai-analyzer` ke database utama (tetap terisolasi untuk POC).

---

## 3. User Stories & Gherkin Acceptance Criteria

### Story 1: Penyaluran Bantuan & Penautan Anggota ke Program (P0)
- **Given** pengguna dengan izin `program:write` atau `object:write` membuka `/programs/[id]` atau `/objects/[id]`
- **When** pengguna memilih anggota/program dan memasukkan nilai bantuan (`aidValue >= 0`) lalu menyimpan
- **Then** record `CsrObjectProgram` tersimpan (atau nilai bantuan diperbarui jika sudah tertaut), total bantuan tersalurkan pada kartu ringkasan program langsung bertambah, dan anggota muncul di tabel Penerima Manfaat program tersebut.

### Story 2: Penambahan Periode / Wave Baru pada Program (P0)
- **Given** pengguna dengan izin `program:write` membuka Tab Ringkasan & Anggota di `/programs/[id]`
- **When** pengguna menekan **"Tambah Periode"**, mengisi nama, kode unik, dan tanggal mulai
- **Then** `Wave` baru tersimpan di database dan langsung tersedia di tabel Periode, pemilih periode SROI (`?tab=sroi`), serta form pengumpulan survei (`/surveys`).

### Story 3: Edit Profil Anggota & Re-Geocode Peta Otomatis (P1)
- **Given** pengguna dengan izin `object:write` membuka `/objects/[id]`
- **When** pengguna memperbarui alamat (`village`, `district`, `regency`, `province`) dan menyimpan
- **Then** server melakukan geocoding ulang via `geocodeIndonesianAddress`, memperbarui `latitude` & `longitude`, dan titik persebaran di peta `/objects` serta `/programs` langsung menyesuaikan.

### Story 4: Konsolidasi Rute Monitoring (P1)
- **Given** pengguna mengklik tautan monitoring dari Dashboard atau daftar Program, atau mengakses `/programs/[id]/monitoring` secara langsung
- **When** rute diakses
- **Then** pengguna diarahkan ke `/programs/[id]?tab=monitoring` dengan seluruh fitur check-in, milestone, dan alert tersedia dalam satu konteks program.

### Story 5: Manajemen Pengguna & RBAC di Admin (P2)
- **Given** pengguna dengan peran `ADMIN` membuka `/admin`
- **When** admin menambahkan pengguna baru, mengubah peran RBAC, atau menonaktifkan akun
- **Then** perubahan tersimpan di `User` / `Membership`, tercatat di `AuditLog`, dan tabel pengguna langsung terbarui.
