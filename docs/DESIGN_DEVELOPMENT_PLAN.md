# Master Design & Development Plan: Audit & Perbaikan Platform SROI

Dokumen ini menyatukan hasil audit [PRD.md](file:///Users/beny/Documents/Project-self/sroi-project/docs/specs/PRD.md), spesifikasi antarmuka [UI_SPEC_TACTILE.md](file:///Users/beny/Documents/Project-self/sroi-project/docs/specs/UI_SPEC_TACTILE.md), dan matriks uji [QA_TEST_MATRIX.md](file:///Users/beny/Documents/Project-self/sroi-project/docs/specs/QA_TEST_MATRIX.md) ke dalam roadmap eksekusi bertahap.

## Arsitektur Alur Data Setelah Perbaikan

```mermaid
flowchart LR
  Reg["/objects/register (Daftar Anggota + Auto-Geocode)"] --> Obj["CsrObject (Peta & Profil)"]
  Obj <-->|"Tautkan Dua Arah (aidValue)"| Prog["/programs/[id] (Program CSR)"]
  Prog -->|"Tambah Periode"| Wave["Wave (Periode Bantuan)"]
  Wave --> Survey["/surveys (Survei & Upload Massal)"]
  Survey -->|"Verified"| SROI["/programs/[id]?tab=sroi (Hitung & Terbitkan SROI per Periode)"]
  Prog -->|"Monitoring & Catatan"| Mon["/programs/[id]?tab=monitoring"]
  MonLegacy["/programs/[id]/monitoring (Legacy)"] -.->|"Redirect"| Mon
```

## Sprint Checklist Eksekusi

### Sprint 1 (P0): Pemulihan Relasi Data Inti
- [ ] **Server Actions** (`app/actions/program.ts`, `app/actions/object.ts`):
  - `assignObjectToProgramAction({ programId, csrObjectId, aidValue })` (upsert `CsrObjectProgram` + `AuditLog` + `revalidatePath`).
  - `createWaveAction({ programId, name, code, startDate, endDate, isActive })`.
- [ ] **UI Dialog Dua Arah**:
  - `AssignMemberDialog` & `AddWaveDialog` di `app/programs/[id]/`.
  - `AssignProgramDialog` di `app/objects/[id]/`.

### Sprint 2 (P1): Konsolidasi Redundansi & Edit Operasional
- [ ] **Konsolidasi Rute Monitoring**:
  - Ubah `app/programs/[id]/monitoring/page.tsx` menjadi `redirect('/programs/${id}?tab=monitoring')`.
  - Perbarui tautan di `app/dashboard/page.tsx` dan `app/programs/page.tsx`.
- [ ] **Edit Program & Edit Profil Anggota**:
  - `updateProgramAction` + `EditProgramDialog` di `app/programs/[id]/`.
  - `updateCsrObjectAction` (dengan re-geocode otomatis via `geocodeIndonesianAddress`) + `EditObjectDialog` di `app/objects/[id]/`.

### Sprint 3 (P2): Admin RBAC & Monitoring per Periode
- [ ] **Manajemen User & RBAC (`/admin`)**:
  - `createUserAction`, `updateMembershipRoleAction`, `toggleUserActiveAction` di `app/actions/admin.ts`.
  - `AdminUsersClient.tsx` di `app/admin/` untuk tambah akun, ubah peran, dan toggle aktif/nonaktif.
- [ ] **Opsional `waveId` pada `MonitoringIndicator`** (jika diperlukan pengelompokan check-in per periode).

### Sprint 4: Verifikasi Akhir
- [ ] Jalankan `npx tsc --noEmit` (0 errors).
- [ ] Jalankan `npm run build` (sukses).
- [ ] Uji manual seluruh skenario di `QA_TEST_MATRIX.md`.
