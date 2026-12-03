# UI Specification (Tactile & Accessible): Perbaikan Platform SROI

## 1. Prinsip Desain & Arsitektur Next.js App Router
- **Server vs Client Separation**: Seluruh query Prisma tetap berada di Server Components (`page.tsx`), sedangkan dialog mutasi (`AssignProgramDialog`, `AddWaveDialog`, `EditProgramDialog`, `EditObjectDialog`, `AdminUserDialog`) diisolasi sebagai Client Components (`"use client"`) yang memanggil Server Actions lalu memanggil `router.refresh()`.
- **Tactile Design Rules**:
  - **Satu Aksi Primer per Permukaan**: Setiap dialog/form hanya memiliki 1 tombol primer gelap/aksen utama (`Simpan`), sedangkan tombol `Batal` menggunakan varian sekunder/outline.
  - **Touch Target & Input**: Minimum tinggi tombol & trigger interaktif `44px` (`min-h-[44px]` pada kontrol utama/mobile), font input minimal `16px` pada layar kecil untuk mencegah auto-zoom iOS Safari.
  - **Feedback Tekan**: Tombol interaktif menggunakan respons tekan halus (`active:scale-[0.97]` transisi 150ms) dan status `disabled` + teks loading saat Server Action berjalan.

## 2. Spesifikasi Komponen Baru & Pembaruan UI

### A. `/programs/[id]` — Penambahan Dialog Aksi Operasional
1. **Header Program**:
   - Tambahkan tombol sekunder **"Edit Program"** (`EditProgramDialog`, hanya tampil untuk `program:write`) di sebelah badge status.
   - Isi dialog: Nama, Kode (readonly), Deskripsi (`Textarea`), Wilayah, Tanggal Mulai & Selesai, Total Investasi (`number`), Status (`ACTIVE` | `COMPLETED` | `DRAFT` | `ARCHIVED`).
2. **Tab Ringkasan & Anggota — Seksi Periode**:
   - Tambahkan tombol **"Tambah Periode"** (`AddWaveDialog`) di header kartu *Periode Bantuan & SROI per Periode*.
   - Isi dialog: Nama Periode (mis. `Endline Tahun 2`), Kode (`ENDLINE-Y2`), Tanggal Mulai, Tanggal Selesai (opsional), Switch `Aktif`.
3. **Tab Ringkasan & Anggota — Seksi Daftar Penerima Manfaat**:
   - Tambahkan tombol **"Tautkan Anggota / Bantuan"** (`AssignMemberDialog`) di sebelah tombol `+ Daftarkan Anggota Baru`.
   - Isi dialog: Combobox/Select memilih `CsrObject` yang belum tergabung (atau memperbarui nilai bantuan anggota yang ada) + Input `Nilai Bantuan (IDR)` + tombol simpan.

### B. `/objects/[id]` — Aksi Profil & Penautan Program
1. **Header Profil Anggota**:
   - Tambahkan tombol **"Edit Profil & Alamat"** (`EditObjectDialog`, hanya untuk `object:write`).
   - Isi dialog: Nama, Kelompok Tani/Koperasi, No. HP, Desa/Kelurahan, Kecamatan, Kabupaten/Kota, Provinsi (dengan keterangan: *"Menyimpan alamat akan memperbarui koordinat peta secara otomatis"*).
2. **Kartu Program Terkait**:
   - Tambahkan tombol **"Tautkan ke Program"** (`AssignProgramDialog`) yang memungkinkan memilih `Program` aktif + mengisi `Nilai Bantuan (IDR)`.

### C. `/admin` — Manajemen Pengguna & Peran RBAC
- Tambahkan tombol **"+ Tambah Pengguna"** (`AdminCreateUserDialog`) di header kartu *Pengguna & Peran*.
- Pada setiap baris tabel `Pengguna & Peran`, ganti badge statis menjadi kontrol interaktif bagi Admin:
  - `<Select>` untuk mengubah peran (`ADMIN`, `CSR_MANAGER`, `ENUMERATOR`, `REVIEWER`, `VIEWER`) — tidak mengizinkan admin menurunkan/menonaktifkan dirinya sendiri.
  - `<Switch>` atau tombol status untuk mengaktifkan/menonaktifkan akun.

### D. Konsolidasi Rute Monitoring
- `app/dashboard/page.tsx` & `app/programs/page.tsx`: perbarui `href` dari `/programs/${id}/monitoring` menjadi `/programs/${id}?tab=monitoring`.
- `app/programs/[id]/monitoring/page.tsx`: panggil `redirect(\`/programs/\${id}?tab=monitoring\`)`.
