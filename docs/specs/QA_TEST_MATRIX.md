# QA Test Matrix & Edge-Case Verification

## 1. Interactive States Matrix

| Komponen / Aksi | Default | Loading / Saving | Error / Validation | Empty State | Disabled / RBAC |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Tautkan Anggota ke Program** (`AssignMemberDialog` / `AssignProgramDialog`) | Select anggota/program + input nilai bantuan `>= 0` | Tombol `Menyimpan...` disabled | Toast error jika nilai `< 0` atau target tidak dipilih | Pesan `"Semua anggota sudah terdaftar di program ini"` | Disembunyikan jika tidak punya izin `program:write` / `object:write` |
| **Tambah Periode / Wave** (`AddWaveDialog`) | Input nama, kode, tanggal mulai/selesai | Tombol `Menyimpan...` disabled | Toast error jika kode periode duplikat pada program yang sama | Tabel periode menampilkan ajakan tambah periode | Hanya tampil untuk `program:write` |
| **Edit Program** (`EditProgramDialog`) | Terisi nilai awal program | Tombol `Menyimpan...` disabled | Validasi `totalInvestment >= 0` & nama wajib | N/A | Hanya tampil untuk `program:write` |
| **Edit Profil Anggota** (`EditObjectDialog`) | Terisi nama, kontak, alamat saat ini | Tombol `Menyimpan & Geocode...` disabled | Fallback ke `resolveRegionCoordinates` bila Nominatim timeout | N/A | Hanya tampil untuk `object:write`; nonaktif jika `isAnonymized === true` |
| **Manajemen User Admin** (`/admin`) | Select peran + toggle aktif per baris | Kontrol baris disabled selama mutasi | Cegah admin menonaktifkan/mengubah peran dirinya sendiri; tolak email duplikat | N/A | Halaman dilindungi `requirePermission(session, "admin:manage")` |

---

## 2. WCAG 2.2 AA & Mobile Checklist
- **Touch Targets**: Semua tombol aksi dialog, tab navigasi, dan kontrol tabel memiliki area klik minimal `44px` pada mobile atau padding memadai.
- **Keyboard & Focus**: Seluruh `Dialog` dapat dibuka via `Enter`/`Space`, ditutup via `Escape`, dan menjaga `focus-visible` ring kontras >= 3:1.
- **Accessible Labels**: Setiap `<Input>`, `<Select>`, `<Textarea>`, dan `<Switch>` memiliki `<Label htmlFor=...>` atau `aria-label` yang jelas.
- **Data Integrity & Audit**:
  - Setiap mutasi (`ASSIGN_PROGRAM`, `CREATE_WAVE`, `UPDATE_PROGRAM`, `UPDATE_OBJECT`, `CREATE_USER`, `UPDATE_ROLE`) wajib mencatat `AuditLog` dan memanggil `revalidatePath` untuk semua rute terdampak (`/programs/[id]`, `/objects/[id]`, `/objects`, `/programs`, `/dashboard`, `/admin`).

---

## 3. Verifikasi Otomatis & Manual
- **Automated Checks**:
  - `npx tsc --noEmit` (0 errors).
  - `npm run build` (verifikasi kompilasi seluruh Server & Client Components).
- **Manual End-to-End Flow**:
  1. Daftarkan anggota baru di `/objects/register` dengan alamat lengkap tanpa program → cek anggota muncul di `/objects` & titiknya muncul di peta.
  2. Buka `/programs/[id]` → klik **Tautkan Anggota / Bantuan**, pilih anggota tadi, isi bantuan → cek total bantuan tersalurkan bertambah.
  3. Klik **Tambah Periode** di `/programs/[id]` → tambah periode baru → cek periode muncul di tabel, tab Analisis SROI, dan dropdown `/surveys`.
  4. Buka `/objects/[id]` → klik **Edit Profil & Alamat**, ubah kabupaten/provinsi → cek koordinat peta berubah sesuai alamat baru.
  5. Akses `/programs/[id]/monitoring` → pastikan otomatis redirect ke `/programs/[id]?tab=monitoring`.
  6. Buka `/admin` → tambah user baru & ubah peran user lain → cek tersimpan dan tercatat di Audit Trail.
