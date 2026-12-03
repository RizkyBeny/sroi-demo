import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  calculateProgramSroi,
  type ProxyLookup,
  type QuestionAnalyticMeta,
  type ResponseInput,
  type SroiModelConfig,
} from "../app/lib/sroiEngine";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding SROI & CSR Monitoring Platform...");

  // Clean existing data in reverse dependency order
  await prisma.auditLog.deleteMany();
  await prisma.report.deleteMany();
  await prisma.alert.deleteMany();
  await prisma.milestone.deleteMany();
  await prisma.monitoringIndicator.deleteMany();
  await prisma.sroiResultLine.deleteMany();
  await prisma.sroiResult.deleteMany();
  await prisma.sroiModel.deleteMany();
  await prisma.responseReview.deleteMany();
  await prisma.surveyResponse.deleteMany();
  await prisma.importBatch.deleteMany();
  await prisma.wave.deleteMany();
  await prisma.formQuestion.deleteMany();
  await prisma.formVersion.deleteMany();
  await prisma.stakeholderGroup.deleteMany();
  await prisma.formTemplate.deleteMany();
  await prisma.proxyVersion.deleteMany();
  await prisma.proxy.deleteMany();
  await prisma.objectStatusHistory.deleteMany();
  await prisma.objectRelation.deleteMany();
  await prisma.csrObjectProgram.deleteMany();
  await prisma.csrObject.deleteMany();
  await prisma.objectType.deleteMany();
  await prisma.program.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.user.deleteMany();
  await prisma.organization.deleteMany();

  // 1. Organization
  const org = await prisma.organization.create({
    data: {
      name: "PT Kopi Nusantara Berkelanjutan",
      slug: "kopi-nusantara",
      address: "Jl. Asia Afrika No. 88, Bandung, Jawa Barat",
    },
  });

  // 2. Users (5 roles per PRD)
  const passwordHash = await bcrypt.hash("password123", 10);
  const usersData = [
    { email: "admin@sroi.id", name: "Raka Pratama (Admin)", role: "ADMIN" },
    { email: "manager@sroi.id", name: "Sari Wulandari (CSR Manager)", role: "CSR_MANAGER" },
    { email: "enumerator@sroi.id", name: "Budi Santoso (Enumerator)", role: "ENUMERATOR" },
    { email: "reviewer@sroi.id", name: "Dewi Lestari (Reviewer)", role: "REVIEWER" },
    { email: "viewer@sroi.id", name: "Hendra Wijaya (Viewer)", role: "VIEWER" },
  ];

  const users: Record<string, string> = {};
  for (const u of usersData) {
    const created = await prisma.user.create({
      data: {
        email: u.email,
        name: u.name,
        passwordHash,
        isActive: true,
        memberships: {
          create: {
            orgId: org.id,
            role: u.role,
          },
        },
      },
    });
    users[u.role] = created.id;
  }

  // 3. Object Types
  const typePetani = await prisma.objectType.create({
    data: {
      orgId: org.id,
      name: "Petani",
      code: "PETANI",
      customFieldsJson: JSON.stringify([
        { key: "luas_lahan_ha", label: "Luas Lahan (Ha)", type: "number", required: true },
        { key: "bibit_diterima", label: "Bibit Diterima (btg)", type: "number", required: true },
        { key: "bibit_hidup", label: "Bibit Hidup (btg)", type: "number", required: false },
      ]),
    },
  });

  const typePedagang = await prisma.objectType.create({
    data: {
      orgId: org.id,
      name: "Pedagang / Pengepul",
      code: "PEDAGANG",
      customFieldsJson: JSON.stringify([
        { key: "peran_usaha", label: "Peran Usaha", type: "select", options: ["Pengepul", "Pedagang Besar", "Koperasi-Roastery"], required: true },
        { key: "lama_usaha_tahun", label: "Lama Usaha (Tahun)", type: "number", required: true },
        { key: "serapan_kg_tahun", label: "Serapan Program (kg/tahun)", type: "number", required: false },
      ]),
    },
  });

  await prisma.objectType.create({
    data: {
      orgId: org.id,
      name: "Kelompok Tani",
      code: "KELOMPOK_TANI",
      customFieldsJson: JSON.stringify([
        { key: "jumlah_anggota", label: "Jumlah Anggota", type: "number", required: true },
      ]),
    },
  });

  // 4. Proxy Library
  const proxyDefinitions = [
    {
      code: "PROXY_EROSI_HA",
      name: "Nilai Pencegahan Erosi Lahan Kopi",
      category: "LINGKUNGAN",
      valueIdr: 2400000,
      unit: "Rp/Ha/tahun",
      source: "KLHK & Studi Valuasi Agroforestri Jawa Barat",
      year: 2025,
      region: "Jawa Barat",
    },
    {
      code: "PROXY_PELATIHAN_WTP",
      name: "Nilai Pelatihan Budidaya Kopi (WTP)",
      category: "SOSIAL",
      valueIdr: 750000,
      unit: "Rp/orang/tahun",
      source: "Survei Kesediaan Membayar Petani Binaan",
      year: 2025,
      region: "Jawa Barat",
    },
    {
      code: "PROXY_MARGIN_KONTRAK",
      name: "Margin Nilai Tambah Kontrak Kemitraan",
      category: "EKONOMI",
      valueIdr: 0.08,
      unit: "rasio per Rp transaksi",
      source: "Asumsi Analis CSR (8% margin bersih)",
      year: 2026,
      region: "Jawa Barat",
    },
  ];

  const proxyLookup: ProxyLookup = {};
  for (const p of proxyDefinitions) {
    const created = await prisma.proxy.create({
      data: {
        orgId: org.id,
        code: p.code,
        name: p.name,
        category: p.category,
        versions: {
          create: {
            version: 1,
            valueIdr: p.valueIdr,
            unit: p.unit,
            source: p.source,
            year: p.year,
            region: p.region,
          },
        },
      },
    });
    proxyLookup[created.code] = {
      valueIdr: p.valueIdr,
      unit: p.unit,
      name: p.name,
      source: p.source,
      version: 1,
    };
  }

  // 5. Preset Form Templates (Bibit Kopi - Petani & Pedagang)
  const formPetani = await prisma.formTemplate.create({
    data: {
      orgId: org.id,
      name: "Bibit Kopi — Petani",
      code: "PRESET_BIBIT_KOPI_PETANI",
      description: "Formulir evaluasi dampak SROI untuk petani penerima bantuan bibit kopi (Lampiran A1 PRD).",
      targetRole: "SURVEY",
      isPreset: true,
    },
  });

  const petaniSections = [
    { id: "sec_modal", title: "1. Ekonomi — Modal & Biaya Petani", order: 1 },
    { id: "sec_hasil", title: "2. Ekonomi — Hasil, Harga & Pendapatan", order: 2 },
    { id: "sec_sosial", title: "3. Sosial — Pelatihan & Kesejahteraan", order: 3 },
    { id: "sec_lingkungan", title: "4. Lingkungan — Lahan, Air & Bahan Kimia", order: 4 },
    { id: "sec_koreksi", title: "5. Faktor Koreksi SROI", order: 5 },
  ];

  const petaniVersion = await prisma.formVersion.create({
    data: {
      formTemplateId: formPetani.id,
      version: 1,
      status: "PUBLISHED",
      publishedAt: new Date(),
      sectionsJson: JSON.stringify(petaniSections),
    },
  });

  const petaniQuestionsData = [
    {
      sectionId: "sec_modal",
      order: 1,
      code: "p1_biaya_tambahan",
      label: "Biaya tambahan tunai petani selama program (pupuk, alat, dll.)",
      type: "currency_idr",
      required: true,
      pillar: "EKONOMI",
      sroiRole: "COST",
      stakeholderCode: "PETANI",
      unit: "Rp",
      valuationMethod: "DIRECT_IDR",
      includeInSroi: true,
    },
    {
      sectionId: "sec_modal",
      order: 2,
      code: "p1b_kerja_ekstra",
      label: "Kerja ekstra (jam/minggu) dan upah lokal (Rp/hari)",
      type: "number",
      required: false,
      pillar: "EKONOMI",
      sroiRole: "COST",
      stakeholderCode: "PETANI",
      unit: "jam/minggu",
      valuationMethod: "LABOR_TIME",
      includeInSroi: true,
    },
    {
      sectionId: "sec_hasil",
      order: 3,
      code: "p2_produksi_sesudah",
      label: "Volume panen kopi sesudah program (kg/tahun)",
      type: "number",
      required: true,
      pillar: "EKONOMI",
      sroiRole: "SUPPORTING",
      stakeholderCode: "PETANI",
      unit: "kg/tahun",
      includeInSroi: false,
    },
    {
      sectionId: "sec_hasil",
      order: 4,
      code: "p3_tambahan_pendapatan",
      label: "Tambahan pendapatan bersih dari program bibit kopi (Rp/tahun)",
      type: "currency_idr",
      required: true,
      pillar: "EKONOMI",
      sroiRole: "BENEFIT",
      stakeholderCode: "PETANI",
      unit: "Rp/tahun",
      valuationMethod: "DIRECT_IDR",
      sdgTagsJson: JSON.stringify(["SDG 1", "SDG 8"]),
      includeInSroi: true,
    },
    {
      sectionId: "sec_hasil",
      order: 5,
      code: "p3b_hemat_bibit",
      label: "Penghematan biaya pembelian bibit mandiri (Rp/tahun)",
      type: "currency_idr",
      required: true,
      pillar: "EKONOMI",
      sroiRole: "BENEFIT",
      stakeholderCode: "PETANI",
      unit: "Rp/tahun",
      valuationMethod: "DIRECT_IDR",
      sdgTagsJson: JSON.stringify(["SDG 1"]),
      includeInSroi: true,
    },
    {
      sectionId: "sec_sosial",
      order: 6,
      code: "p4_nilai_pelatihan",
      label: "Nilai kesediaan membayar untuk pelatihan budidaya yang diterima (Rp)",
      type: "zero_option",
      required: true,
      pillar: "SOSIAL",
      sroiRole: "BENEFIT",
      stakeholderCode: "PETANI",
      unit: "Rp/tahun",
      valuationMethod: "DIRECT_IDR",
      sdgTagsJson: JSON.stringify(["SDG 4", "SDG 8"]),
      includeInSroi: true,
    },
    {
      sectionId: "sec_sosial",
      order: 7,
      code: "p5_penggunaan_kesejahteraan",
      label: "Alokasi tambahan penghasilan untuk sekolah, kesehatan & tabungan (indikator pendukung, tidak dijumlahkan untuk hindari double counting)",
      type: "currency_idr",
      required: false,
      pillar: "SOSIAL",
      sroiRole: "SUPPORTING",
      stakeholderCode: "PETANI",
      unit: "Rp/tahun",
      includeInSroi: false,
    },
    {
      sectionId: "sec_lingkungan",
      order: 8,
      code: "p6_erosi_berkurang",
      label: "Luas lahan dengan penurunan erosi berkat tutupan kopi (Ha)",
      type: "number",
      required: false,
      pillar: "LINGKUNGAN",
      sroiRole: "BENEFIT",
      stakeholderCode: "PETANI",
      unit: "Ha",
      valuationMethod: "QUANTITY_X_PROXY",
      proxyCode: "PROXY_EROSI_HA",
      sdgTagsJson: JSON.stringify(["SDG 13", "SDG 15"]),
      includeInSroi: true,
    },
    {
      sectionId: "sec_lingkungan",
      order: 9,
      code: "p6b_hemat_air",
      label: "Penghematan biaya air irigasi per musim (Rp/musim)",
      type: "currency_idr",
      required: false,
      pillar: "LINGKUNGAN",
      sroiRole: "BENEFIT",
      stakeholderCode: "PETANI",
      unit: "Rp/musim",
      valuationMethod: "SEASONAL_IDR",
      sdgTagsJson: JSON.stringify(["SDG 12", "SDG 15"]),
      includeInSroi: true,
    },
    {
      sectionId: "sec_lingkungan",
      order: 10,
      code: "p6c_hemat_pupuk",
      label: "Penghematan biaya pupuk kimia per tahun (Rp/tahun)",
      type: "currency_idr",
      required: false,
      pillar: "LINGKUNGAN",
      sroiRole: "BENEFIT",
      stakeholderCode: "PETANI",
      unit: "Rp/tahun",
      valuationMethod: "DIRECT_IDR",
      sdgTagsJson: JSON.stringify(["SDG 12"]),
      includeInSroi: true,
    },
    {
      sectionId: "sec_koreksi",
      order: 11,
      code: "p7_deadweight",
      label: "Deadweight: Persentase hasil yang tetap terjadi tanpa program (%)",
      type: "percent",
      required: true,
      pillar: "KOREKSI",
      sroiRole: "CORRECTION",
      correctionType: "DEADWEIGHT",
      unit: "%",
      validationJson: JSON.stringify({ min: 0, max: 100 }),
      includeInSroi: true,
    },
    {
      sectionId: "sec_koreksi",
      order: 12,
      code: "p8_attribution",
      label: "Atribusi: Persentase kontribusi pihak lain di luar program (%)",
      type: "percent",
      required: true,
      pillar: "KOREKSI",
      sroiRole: "CORRECTION",
      correctionType: "ATTRIBUTION",
      unit: "%",
      validationJson: JSON.stringify({ min: 0, max: 100 }),
      includeInSroi: true,
    },
    {
      sectionId: "sec_koreksi",
      order: 13,
      code: "p9_displacement",
      label: "Displacement: Pendapatan tanaman lain yang hilang/tergusur (Rp/tahun)",
      type: "conditional_checkbox_currency",
      required: true,
      pillar: "KOREKSI",
      sroiRole: "CORRECTION",
      correctionType: "DISPLACEMENT",
      unit: "Rp/tahun",
      includeInSroi: true,
    },
    {
      sectionId: "sec_koreksi",
      order: 14,
      code: "p10_horizon",
      label: "Drop-off: Perkiraan masa panen optimal (tahun)",
      type: "number",
      required: true,
      pillar: "KOREKSI",
      sroiRole: "CORRECTION",
      correctionType: "DROPOFF",
      unit: "tahun",
      validationJson: JSON.stringify({ min: 1, max: 20 }),
      includeInSroi: true,
    },
  ];

  for (const q of petaniQuestionsData) {
    await prisma.formQuestion.create({
      data: {
        formVersionId: petaniVersion.id,
        ...q,
      },
    });
  }

  // Preset 2: Pedagang / Pengepul
  const formPedagang = await prisma.formTemplate.create({
    data: {
      orgId: org.id,
      name: "Bibit Kopi — Pedagang / Pengepul",
      code: "PRESET_BIBIT_KOPI_PEDAGANG",
      description: "Formulir evaluasi dampak SROI untuk pedagang, pengepul, dan koperasi mitra (Lampiran A2 PRD).",
      targetRole: "SURVEY",
      isPreset: true,
    },
  });

  const pedagangSections = [
    { id: "sec_modal_p", title: "1. Ekonomi — Modal & Efisiensi Pedagang", order: 1 },
    { id: "sec_sosial_p", title: "2. Sosial & Lingkungan — Kemitraan & Susut Panen", order: 2 },
    { id: "sec_koreksi_p", title: "3. Faktor Koreksi SROI", order: 3 },
  ];

  const pedagangVersion = await prisma.formVersion.create({
    data: {
      formTemplateId: formPedagang.id,
      version: 1,
      status: "PUBLISHED",
      publishedAt: new Date(),
      sectionsJson: JSON.stringify(pedagangSections),
    },
  });

  const pedagangQuestionsData = [
    {
      sectionId: "sec_modal_p",
      order: 1,
      code: "d1_biaya_operasional",
      label: "Biaya operasional tambahan & fasilitas ke petani (Rp/tahun)",
      type: "currency_idr",
      required: true,
      pillar: "EKONOMI",
      sroiRole: "COST",
      stakeholderCode: "PEDAGANG",
      unit: "Rp",
      valuationMethod: "DIRECT_IDR",
      includeInSroi: true,
    },
    {
      sectionId: "sec_modal_p",
      order: 2,
      code: "d3_tambahan_laba",
      label: "Tambahan laba bersih usaha dari pasokan program (Rp/tahun)",
      type: "currency_idr",
      required: true,
      pillar: "EKONOMI",
      sroiRole: "BENEFIT",
      stakeholderCode: "PEDAGANG",
      unit: "Rp/tahun",
      valuationMethod: "DIRECT_IDR",
      sdgTagsJson: JSON.stringify(["SDG 8"]),
      includeInSroi: true,
    },
    {
      sectionId: "sec_modal_p",
      order: 3,
      code: "d3b_hemat_pasokan",
      label: "Penghematan biaya pencarian & pengumpulan pasokan (Rp/tahun)",
      type: "currency_idr",
      required: false,
      pillar: "EKONOMI",
      sroiRole: "BENEFIT",
      stakeholderCode: "PEDAGANG",
      unit: "Rp/tahun",
      valuationMethod: "DIRECT_IDR",
      includeInSroi: true,
    },
    {
      sectionId: "sec_sosial_p",
      order: 4,
      code: "d4_nilai_kontrak",
      label: "Nilai kontrak kemitraan baru yang lebih pasti (Rp/tahun)",
      type: "currency_idr",
      required: false,
      pillar: "SOSIAL",
      sroiRole: "BENEFIT",
      stakeholderCode: "PEDAGANG",
      unit: "Rp/tahun",
      valuationMethod: "QUANTITY_X_PROXY",
      proxyCode: "PROXY_MARGIN_KONTRAK",
      sdgTagsJson: JSON.stringify(["SDG 8", "SDG 12"]),
      includeInSroi: true,
    },
    {
      sectionId: "sec_sosial_p",
      order: 5,
      code: "d5_hemat_logistik_afkir",
      label: "Penghematan BBM/logistik & penurunan biji afkir (Rp/tahun)",
      type: "currency_idr",
      required: false,
      pillar: "LINGKUNGAN",
      sroiRole: "BENEFIT",
      stakeholderCode: "PEDAGANG",
      unit: "Rp/tahun",
      valuationMethod: "DIRECT_IDR",
      sdgTagsJson: JSON.stringify(["SDG 12"]),
      includeInSroi: true,
    },
    {
      sectionId: "sec_koreksi_p",
      order: 6,
      code: "d6_deadweight",
      label: "Deadweight: Persentase tetap tercapai tanpa program (%)",
      type: "percent",
      required: true,
      pillar: "KOREKSI",
      sroiRole: "CORRECTION",
      correctionType: "DEADWEIGHT",
      unit: "%",
      includeInSroi: true,
    },
    {
      sectionId: "sec_koreksi_p",
      order: 7,
      code: "d7_attribution",
      label: "Atribusi: Kontribusi pihak lain (%)",
      type: "percent",
      required: true,
      pillar: "KOREKSI",
      sroiRole: "CORRECTION",
      correctionType: "ATTRIBUTION",
      unit: "%",
      includeInSroi: true,
    },
    {
      sectionId: "sec_koreksi_p",
      order: 8,
      code: "d8_displacement",
      label: "Displacement: Penurunan pembelian dari petani non-program (Rp/tahun)",
      type: "conditional_checkbox_currency",
      required: true,
      pillar: "KOREKSI",
      sroiRole: "CORRECTION",
      correctionType: "DISPLACEMENT",
      unit: "Rp/tahun",
      includeInSroi: true,
    },
    {
      sectionId: "sec_koreksi_p",
      order: 9,
      code: "d9_horizon",
      label: "Drop-off: Masa kemitraan stabil (tahun)",
      type: "number",
      required: true,
      pillar: "KOREKSI",
      sroiRole: "CORRECTION",
      correctionType: "DROPOFF",
      unit: "tahun",
      includeInSroi: true,
    },
  ];

  for (const q of pedagangQuestionsData) {
    await prisma.formQuestion.create({
      data: {
        formVersionId: pedagangVersion.id,
        ...q,
      },
    });
  }

  // 6. Program CSR
  const program = await prisma.program.create({
    data: {
      orgId: org.id,
      name: "Bantuan Bibit Kopi Arabika Jawa Barat 2026",
      code: "PRG-KOPI-JBR-2026",
      description:
        "Program pemberdayaan petani kopi dan penguatan rantai pasok pengepul melalui penyaluran bibit unggul Arabika, pendampingan budidaya, dan kemitraan pasar.",
      region: "Kab. Garut & Kab. Bandung, Jawa Barat",
      startDate: new Date("2026-01-15"),
      endDate: new Date("2026-12-31"),
      totalInvestment: 120_000_000,
      status: "ACTIVE",
      seasonsPerYear: 2,
      stakeholderGroups: {
        create: [
          {
            name: "Petani Kopi",
            code: "PETANI",
            investmentAllocation: 95_000_000,
            description: "Petani penerima bibit kopi dan pelatihan agronomi",
            formTemplateId: formPetani.id,
          },
          {
            name: "Pedagang / Pengepul",
            code: "PEDAGANG",
            investmentAllocation: 25_000_000,
            description: "Pengepul dan koperasi mitra penyerap hasil panen",
            formTemplateId: formPedagang.id,
          },
        ],
      },
    },
  });

  // 7. Wave & SROI Model
  const wave = await prisma.wave.create({
    data: {
      programId: program.id,
      name: "Endline Tahun ke-1 (2026)",
      code: "WAVE-2026-END",
      startDate: new Date("2026-10-01"),
      endDate: new Date("2026-12-15"),
      isActive: true,
    },
  });

  const sroiModel = await prisma.sroiModel.create({
    data: {
      programId: program.id,
      version: 1,
      name: "Model Evaluatif Standar Kopi v1",
      horizonYears: 8,
      discountRate: 0.1,
      benefitStartYear: 1,
      workHoursPerDay: 8,
      workWeeksPerYear: 52,
      dropOffPolicy: "CONSTANT",
      eligibilityThreshold: 1.0,
      includeSubmitted: false,
      includeSupporting: false,
      extrapolateToActive: false,
    },
  });

  // 8. CSR Objects
  const objectsSeed = [
    {
      objectTypeId: typePetani.id,
      respondentCode: "PTN-001",
      name: "Asep Sunandar",
      groupName: "Kelompok Tani Harapan Jaya",
      village: "Cisurupan",
      district: "Cisurupan",
      regency: "Kab. Garut",
      province: "Jawa Barat",
      aidValue: 3_000_000,
      status: "DIEVALUASI",
      healthStatus: "ON_TRACK",
      customDataJson: JSON.stringify({ luas_lahan_ha: 1.2, bibit_diterima: 1200, bibit_hidup: 1140 }),
      consentGiven: true,
    },
    {
      objectTypeId: typePetani.id,
      respondentCode: "PTN-002",
      name: "Entin Kartini",
      groupName: "Kelompok Tani Harapan Jaya",
      village: "Pangalengan",
      district: "Pangalengan",
      regency: "Kab. Bandung",
      province: "Jawa Barat",
      aidValue: 3_500_000,
      status: "DIEVALUASI",
      healthStatus: "ON_TRACK",
      customDataJson: JSON.stringify({ luas_lahan_ha: 1.5, bibit_diterima: 1400, bibit_hidup: 1310 }),
      consentGiven: true,
    },
    {
      objectTypeId: typePetani.id,
      respondentCode: "PTN-003",
      name: "Ujang Mulyana",
      groupName: "Kelompok Tani Mekar Sari",
      village: "Cikajang",
      district: "Cikajang",
      regency: "Kab. Garut",
      province: "Jawa Barat",
      aidValue: 2_800_000,
      status: "DALAM_PEMANTAUAN",
      healthStatus: "PERLU_PERHATIAN",
      customDataJson: JSON.stringify({ luas_lahan_ha: 0.9, bibit_diterima: 1000, bibit_hidup: 740 }),
      consentGiven: true,
    },
    {
      objectTypeId: typePetani.id,
      respondentCode: "PTN-004",
      name: "Dadang Kosasih",
      groupName: "Kelompok Tani Mekar Sari",
      village: "Ibun",
      district: "Ibun",
      regency: "Kab. Bandung",
      province: "Jawa Barat",
      aidValue: 3_000_000,
      status: "INTERVENSI_BERJALAN",
      healthStatus: "BERISIKO",
      customDataJson: JSON.stringify({ luas_lahan_ha: 0.8, bibit_diterima: 900, bibit_hidup: 540 }),
      consentGiven: true,
    },
    {
      objectTypeId: typePedagang.id,
      respondentCode: "PDG-001",
      name: "CV Priangan Kopi Mandiri",
      groupName: "Mitra Pengepul Garut",
      village: "Tarogong",
      district: "Tarogong Kidul",
      regency: "Kab. Garut",
      province: "Jawa Barat",
      aidValue: 5_000_000,
      status: "DIEVALUASI",
      healthStatus: "ON_TRACK",
      customDataJson: JSON.stringify({ peran_usaha: "Pengepul", lama_usaha_tahun: 7, serapan_kg_tahun: 18500 }),
      consentGiven: true,
    },
    {
      objectTypeId: typePedagang.id,
      respondentCode: "PDG-002",
      name: "Koperasi Tani Pasundan",
      groupName: "Koperasi Roastery Bandung",
      village: "Ciwidey",
      district: "Ciwidey",
      regency: "Kab. Bandung",
      province: "Jawa Barat",
      aidValue: 6_000_000,
      status: "DIEVALUASI",
      healthStatus: "ON_TRACK",
      customDataJson: JSON.stringify({ peran_usaha: "Koperasi-Roastery", lama_usaha_tahun: 5, serapan_kg_tahun: 24000 }),
      consentGiven: true,
    },
  ];

  const createdObjects: Record<string, { id: string; aidValue: number; code: string }> = {};
  for (const obj of objectsSeed) {
    const created = await prisma.csrObject.create({
      data: {
        orgId: org.id,
        ...obj,
        consentAt: new Date(),
        programs: {
          create: {
            programId: program.id,
            aidValue: obj.aidValue,
          },
        },
        statusHistory: {
          create: {
            fromStatus: "TERDAFTAR",
            toStatus: obj.status,
            note: "Status awal hasil sinkronisasi data program",
            changedBy: users.CSR_MANAGER,
          },
        },
      },
    });
    createdObjects[obj.respondentCode] = {
      id: created.id,
      aidValue: created.aidValue,
      code: obj.respondentCode,
    };

    // Monitoring indicator for survival rate on farmers
    const custom = JSON.parse(obj.customDataJson) as Record<string, number>;
    if (custom.bibit_diterima && custom.bibit_hidup) {
      const rate = Math.round((custom.bibit_hidup / custom.bibit_diterima) * 100);
      await prisma.monitoringIndicator.create({
        data: {
          programId: program.id,
          csrObjectId: created.id,
          metricCode: "survival_rate",
          metricLabel: "Tingkat Hidup Bibit",
          value: rate,
          unit: "%",
          note: `${custom.bibit_hidup} dari ${custom.bibit_diterima} bibit hidup`,
        },
      });
    }
  }

  // 9. Survey Responses
  const verifiedResponsesSeed = [
    {
      code: "PTN-001",
      formVersionId: petaniVersion.id,
      stakeholderCode: "PETANI",
      stakeholderName: "Petani Kopi",
      status: "VERIFIED",
      flags: [],
      answers: {
        p1_biaya_tambahan: 1_000_000,
        p2_produksi_sesudah: 1450,
        p3_tambahan_pendapatan: 6_000_000,
        p3b_hemat_bibit: 1_000_000,
        p4_nilai_pelatihan: 750_000,
        p5_penggunaan_kesejahteraan: 2_500_000,
        p6_erosi_berkurang: 0.5,
        p6b_hemat_air: 250_000,
        p6c_hemat_pupuk: 400_000,
        p7_deadweight: 20,
        p8_attribution: 10,
        p9_displacement: { selected: true, amount: 500_000 },
        p10_horizon: 8,
      },
    },
    {
      code: "PTN-002",
      formVersionId: petaniVersion.id,
      stakeholderCode: "PETANI",
      stakeholderName: "Petani Kopi",
      status: "VERIFIED",
      flags: [],
      answers: {
        p1_biaya_tambahan: 1_200_000,
        p2_produksi_sesudah: 1680,
        p3_tambahan_pendapatan: 7_500_000,
        p3b_hemat_bibit: 1_200_000,
        p4_nilai_pelatihan: 750_000,
        p6_erosi_berkurang: 0.8,
        p6b_hemat_air: 300_000,
        p6c_hemat_pupuk: 500_000,
        p7_deadweight: 15,
        p8_attribution: 10,
        p9_displacement: { selected: false, amount: 0 },
        p10_horizon: 8,
      },
    },
    {
      code: "PDG-001",
      formVersionId: pedagangVersion.id,
      stakeholderCode: "PEDAGANG",
      stakeholderName: "Pedagang / Pengepul",
      status: "VERIFIED",
      flags: [],
      answers: {
        d1_biaya_operasional: 2_000_000,
        d3_tambahan_laba: 12_000_000,
        d3b_hemat_pasokan: 1_800_000,
        d4_nilai_kontrak: 35_000_000,
        d5_hemat_logistik_afkir: 1_400_000,
        d6_deadweight: 20,
        d7_attribution: 15,
        d8_displacement: { selected: true, amount: 800_000 },
        d9_horizon: 6,
      },
    },
    {
      code: "PDG-002",
      formVersionId: pedagangVersion.id,
      stakeholderCode: "PEDAGANG",
      stakeholderName: "Pedagang / Pengepul",
      status: "VERIFIED",
      flags: [],
      answers: {
        d1_biaya_operasional: 2_500_000,
        d3_tambahan_laba: 15_000_000,
        d3b_hemat_pasokan: 2_200_000,
        d4_nilai_kontrak: 45_000_000,
        d5_hemat_logistik_afkir: 1_900_000,
        d6_deadweight: 15,
        d7_attribution: 10,
        d8_displacement: { selected: false, amount: 0 },
        d9_horizon: 6,
      },
    },
    {
      code: "PTN-003",
      formVersionId: petaniVersion.id,
      stakeholderCode: "PETANI",
      stakeholderName: "Petani Kopi",
      status: "SUBMITTED",
      flags: [
        {
          code: "EXTREME_CORRECTION",
          severity: "MEDIUM",
          field: "p7_deadweight",
          message: "Deadweight (45%) cukup tinggi dibanding median kelompok (18%).",
        },
      ],
      answers: {
        p1_biaya_tambahan: 800_000,
        p2_produksi_sesudah: 900,
        p3_tambahan_pendapatan: 4_200_000,
        p3b_hemat_bibit: 800_000,
        p4_nilai_pelatihan: 0,
        p7_deadweight: 45,
        p8_attribution: 15,
        p9_displacement: { selected: false, amount: 0 },
        p10_horizon: 7,
      },
    },
  ];

  const engineInputs: ResponseInput[] = [];
  for (const r of verifiedResponsesSeed) {
    const obj = createdObjects[r.code];
    const createdResp = await prisma.surveyResponse.create({
      data: {
        programId: program.id,
        waveId: wave.id,
        csrObjectId: obj.id,
        formVersionId: r.formVersionId,
        enumeratorId: users.ENUMERATOR,
        status: r.status,
        answersJson: JSON.stringify(r.answers),
        consentAccepted: true,
        flagsJson: JSON.stringify(r.flags),
        submittedAt: new Date(),
        verifiedAt: r.status === "VERIFIED" ? new Date() : null,
      },
    });

    if (r.status === "VERIFIED") {
      engineInputs.push({
        id: createdResp.id,
        csrObjectId: obj.id,
        stakeholderCode: r.stakeholderCode,
        stakeholderName: r.stakeholderName,
        aidValue: obj.aidValue,
        status: r.status,
        flagsCount: r.flags.length,
        answers: r.answers,
      });
    }
  }

  // 10. Compute initial SROI Result
  const petaniMeta: QuestionAnalyticMeta[] = petaniQuestionsData.map((q) => ({
    code: q.code,
    label: q.label,
    type: q.type,
    pillar: q.pillar,
    sroiRole: q.sroiRole,
    correctionType: q.correctionType,
    stakeholderCode: q.stakeholderCode,
    valuationMethod: q.valuationMethod,
    proxyCode: q.proxyCode,
    sdgTags: q.sdgTagsJson ? JSON.parse(q.sdgTagsJson) : [],
    includeInSroi: q.includeInSroi,
  }));

  const pedagangMeta: QuestionAnalyticMeta[] = pedagangQuestionsData.map((q) => ({
    code: q.code,
    label: q.label,
    type: q.type,
    pillar: q.pillar,
    sroiRole: q.sroiRole,
    correctionType: q.correctionType,
    stakeholderCode: q.stakeholderCode,
    valuationMethod: q.valuationMethod,
    proxyCode: q.proxyCode,
    sdgTags: q.sdgTagsJson ? JSON.parse(q.sdgTagsJson) : [],
    includeInSroi: q.includeInSroi,
  }));

  const modelConfig: SroiModelConfig = {
    horizonYears: sroiModel.horizonYears,
    discountRate: sroiModel.discountRate,
    benefitStartYear: sroiModel.benefitStartYear,
    workHoursPerDay: sroiModel.workHoursPerDay,
    workWeeksPerYear: sroiModel.workWeeksPerYear,
    dropOffPolicy: "CONSTANT",
    eligibilityThreshold: sroiModel.eligibilityThreshold,
    seasonsPerYear: program.seasonsPerYear,
    includeSupporting: false,
    extrapolateToActive: false,
    totalActiveObjects: objectsSeed.length,
  };

  const sroiOutput = calculateProgramSroi(
    engineInputs,
    { PETANI: petaniMeta, PEDAGANG: pedagangMeta },
    proxyLookup,
    modelConfig,
    program.totalInvestment
  );

  await prisma.sroiResult.create({
    data: {
      programId: program.id,
      waveId: wave.id,
      sroiModelId: sroiModel.id,
      totalInvestment: sroiOutput.totalInvestment,
      totalSocialValuePv: sroiOutput.totalSocialValuePv,
      netSocialValue: sroiOutput.netSocialValue,
      sroiRatio: sroiOutput.sroiRatio,
      netSroiRatio: sroiOutput.netSroiRatio,
      credibilityLevel: sroiOutput.credibility.level,
      credibilityScore: sroiOutput.credibility.score,
      credibilityJson: JSON.stringify(sroiOutput.credibility),
      eligibilityStatus: sroiOutput.eligibility.status,
      sensitivityJson: JSON.stringify(sroiOutput.sensitivity),
      recommendationsJson: JSON.stringify(sroiOutput.recommendations),
      sdgSummaryJson: JSON.stringify(sroiOutput.sdgSummary),
      snapshotJson: JSON.stringify({
        model: modelConfig,
        responseIds: engineInputs.map((i) => i.id),
        pillarBreakdown: sroiOutput.pillarBreakdown,
      }),
      lines: {
        create: sroiOutput.lines.map((l) => ({
          stakeholderCode: l.stakeholderCode,
          stakeholderName: l.stakeholderName,
          investment: l.investment,
          socialValuePv: l.socialValuePv,
          sroiRatio: l.sroiRatio,
          valuePerIdr1: l.valuePerIdr1,
          impactSummary: l.impactSummary,
        })),
      },
    },
  });

  // 11. Milestones & Alerts
  await prisma.milestone.createMany({
    data: [
      {
        programId: program.id,
        title: "Distribusi 100% Bibit Kopi Arabika ke Kelompok Tani",
        targetDate: new Date("2026-03-01"),
        criteria: "Seluruh petani terdaftar menerima minimal 900 bibit",
        status: "COMPLETED",
        completedAt: new Date("2026-02-26"),
      },
      {
        programId: program.id,
        title: "Check-in Tingkat Hidup Bibit Q2 (Target ≥ 85%)",
        targetDate: new Date("2026-06-30"),
        criteria: "Rata-rata tingkat hidup bibit mencapai ≥ 85%",
        status: "IN_PROGRESS",
      },
      {
        programId: program.id,
        title: "Verifikasi Survei Endline & Penerbitan Laporan SROI",
        targetDate: new Date("2026-12-20"),
        criteria: "Minimal 80% objek aktif memiliki respons Verified",
        status: "PENDING",
      },
    ],
  });

  await prisma.alert.createMany({
    data: [
      {
        programId: program.id,
        csrObjectId: createdObjects["PTN-004"].id,
        severity: "HIGH",
        code: "LOW_SURVIVAL_RATE",
        title: "Tingkat Hidup Bibit di Bawah Ambang (60%)",
        message: "Dadang Kosasih (PTN-004) mencatat tingkat hidup bibit 60%, di bawah ambang minimum 75%.",
      },
      {
        programId: program.id,
        csrObjectId: createdObjects["PTN-003"].id,
        severity: "MEDIUM",
        code: "QA_FLAG_OPEN",
        title: "Flag Kualitas Data Survei Menunggu Review",
        message: "Respons survei Ujang Mulyana (PTN-003) memiliki deadweight 45% dan perlu verifikasi Reviewer.",
      },
    ],
  });

  console.log("Seed completed! SROI Ratio:", sroiOutput.sroiRatio.toFixed(2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
