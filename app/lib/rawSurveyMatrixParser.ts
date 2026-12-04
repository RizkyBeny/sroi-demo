export type MatrixMetricCategory =
  | "COST"
  | "BENEFIT"
  | "DEADWEIGHT"
  | "ATTRIBUTION"
  | "DISPLACEMENT"
  | "DROPOFF"
  | "INFO";

export interface MatrixExtractedMetric {
  id: string;
  stakeholder: string;
  respondentIndex: number;
  respondentName: string;
  pillar: string; // Ekonomi | Sosial | Lingkungan | Koreksi
  question: string;
  rawText: string;
  label: string;
  category: MatrixMetricCategory;
  value: number; // IDR/thn for BENEFIT/COST/DISPLACEMENT, % (0-100) for DW/ATTR, years for DROPOFF
  unit: string;
  included: boolean;
  overlapNote?: string;
  warningNote?: string;
}

export interface MatrixStakeholderSummary {
  stakeholder: string;
  respondentCount: number;
  respondents: Array<{
    index: number;
    name: string;
    role: string;
    location: string;
  }>;
}

export interface RawSurveyMatrixResult {
  isMatrix: boolean;
  detectedProgramName?: string;
  stakeholders: MatrixStakeholderSummary[];
  metrics: MatrixExtractedMetric[];
  warnings: string[];
}

function cleanCell(v: unknown): string {
  return String(v ?? "").trim();
}

/**
 * Parse angka rupiah/desimal Indonesia dari substring seperti "3.500.000", "85.0000.000", "0,8", "12%"
 * Mengembalikan { value, hasTypoWarning }.
 */
function parseIdrToken(rawToken: string): { value: number; suspicious: boolean } {
  const cleaned = rawToken.replace(/\s+/g, "").replace(/^rp\.?/i, "");
  // Deteksi pola ribuan janggal seperti 85.0000.000 (grup 4 digit di tengah)
  const suspicious = /\.\d{4}\./.test(cleaned);

  // Jika ada koma desimal (mis. 0,8 atau 12,5)
  if (/^\d{1,3}(\.\d{3})*,\d+$/.test(cleaned) || /^\d+,\d+$/.test(cleaned)) {
    const normalized = cleaned.replace(/\./g, "").replace(",", ".");
    const num = Number(normalized);
    return { value: Number.isFinite(num) ? num : 0, suspicious };
  }

  // Hapus semua pemisah ribuan titik
  const digitsOnly = cleaned.replace(/\./g, "");
  const num = Number(digitsOnly);
  return { value: Number.isFinite(num) ? num : 0, suspicious };
}

function extractAllRupiahTokens(text: string): Array<{
  value: number;
  suspicious: boolean;
  index: number;
  raw: string;
}> {
  const results: Array<{
    value: number;
    suspicious: boolean;
    index: number;
    raw: string;
  }> = [];
  // Match angka dengan titik ribuan atau Rp prefix, minimal 4 digit atau punya titik ribuan
  const regex = /(?:rp\.?\s*)?(\d{1,3}(?:\.\d{3,4})+|\d{4,})(?:,\d+)?/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const full = m[0];
    const token = m[1];
    const parsed = parseIdrToken(token);
    if (parsed.value > 0) {
      results.push({
        value: parsed.value,
        suspicious: parsed.suspicious,
        index: m.index,
        raw: full.trim(),
      });
    }
  }
  return results;
}

function extractPercentToken(text: string): number | null {
  const m = text.match(/(\d+(?:[.,]\d+)?)\s*%/);
  if (!m) return null;
  const val = Number(m[1].replace(",", "."));
  return Number.isFinite(val) ? val : null;
}

function extractYearsToken(text: string): number | null {
  const m = text.match(/(\d+(?:[.,]\d+)?)\s*(?:tahun|thn)/i);
  if (!m) return null;
  const val = Number(m[1].replace(",", "."));
  return Number.isFinite(val) ? val : null;
}

/**
 * Parse pola "sebelum ... X kg ... harga Y" vs "sesudah ... A kg ... harga B"
 */
function parseBeforeAfterQtyPrice(text: string): {
  beforeVal: number;
  afterVal: number;
  diff: number;
  detail: string;
} | null {
  const lower = text.toLowerCase();
  if (!lower.includes("sebelum") || !lower.includes("sesudah")) return null;
  if (!lower.includes("kg") || !lower.includes("harga")) return null;

  const beforeMatch = text.match(
    /sebelum\s*:?\s*(\d+(?:[.,]\d+)?)\s*kg[^\n]*?harga\s*(?:rp\.?\s*)?([\d.]+)/i
  );
  const afterMatch = text.match(
    /sesudah\s*:?\s*(\d+(?:[.,]\d+)?)\s*kg[^\n]*?harga\s*(?:rp\.?\s*)?([\d.]+)/i
  );
  if (!beforeMatch || !afterMatch) return null;

  const qBefore = Number(beforeMatch[1].replace(",", "."));
  const pBefore = parseIdrToken(beforeMatch[2]).value;
  const qAfter = Number(afterMatch[1].replace(",", "."));
  const pAfter = parseIdrToken(afterMatch[2]).value;

  const beforeVal = qBefore * pBefore;
  const afterVal = qAfter * pAfter;
  return {
    beforeVal,
    afterVal,
    diff: Math.max(0, afterVal - beforeVal),
    detail: `(${qAfter}×${pAfter.toLocaleString("id-ID")}) − (${qBefore}×${pBefore.toLocaleString("id-ID")})`,
  };
}

/**
 * Parse pola kerja ekstra: "Kerja Extra 8 jam/minggu (upah lokal Rp 75.000/hr)"
 */
function parseExtraLabor(text: string): {
  hoursPerWeek: number;
  dailyWage: number;
  annualCost: number;
} | null {
  const hoursMatch = text.match(/(\d+(?:[.,]\d+)?)\s*jam\s*\/\s*(?:minggu|mgg)/i);
  const wageMatch = text.match(/upah[^\d]*?(?:rp\.?\s*)?([\d.]+)/i);
  if (!hoursMatch || !wageMatch) return null;

  const hoursPerWeek = Number(hoursMatch[1].replace(",", "."));
  const dailyWage = parseIdrToken(wageMatch[1]).value;
  if (hoursPerWeek <= 0 || dailyWage <= 0) return null;

  // Rumus standar sroiEngine: (jam/minggu * 52 minggu / 8 jam/hari) * upah harian
  const annualCost = Math.round(((hoursPerWeek * 52) / 8) * dailyWage);
  return { hoursPerWeek, dailyWage, annualCost };
}

/**
 * Parse satu cell jawaban responden berdasarkan pilar & pertanyaan
 */
function parseRespondentCell(params: {
  idPrefix: string;
  stakeholder: string;
  respondentIndex: number;
  respondentName: string;
  pillar: string;
  question: string;
  rawText: string;
}): MatrixExtractedMetric[] {
  const {
    idPrefix,
    stakeholder,
    respondentIndex,
    respondentName,
    pillar,
    question,
    rawText,
  } = params;
  const qLower = question.toLowerCase();
  const pUpper = pillar.toUpperCase();
  const textLower = rawText.toLowerCase();

  if (!rawText || rawText === "-" || textLower === "tidak") {
    // Jika koreksi eksplisit "tidak", tetap kembalikan 0 untuk displacement jika relevan
    if (pUpper.includes("KOREKSI") && qLower.includes("displacement") || pUpper.includes("DISPLACEMENT")) {
      return [
        {
          id: `${idPrefix}_disp`,
          stakeholder,
          respondentIndex,
          respondentName,
          pillar: "Koreksi",
          question,
          rawText,
          label: "Displacement",
          category: "DISPLACEMENT",
          value: 0,
          unit: "Rp/thn",
          included: true,
        },
      ];
    }
    return [];
  }

  // 1. KOREKSI 1..4
  if (pUpper.includes("KOREKSI") || qLower.includes("deadweight") || qLower.includes("attribution") || qLower.includes("displacement") || qLower.includes("drop-off")) {
    if (pUpper.includes("1") || pUpper.includes("DEADWEIGHT") || qLower.includes("tetap") && qLower.includes("persen")) {
      const pct = extractPercentToken(rawText) ?? 0;
      return [
        {
          id: `${idPrefix}_dw`,
          stakeholder,
          respondentIndex,
          respondentName,
          pillar: "Koreksi",
          question,
          rawText,
          label: "Koreksi 1 — Deadweight (%)",
          category: "DEADWEIGHT",
          value: pct,
          unit: "%",
          included: true,
        },
      ];
    }
    if (pUpper.includes("2") || pUpper.includes("ATTRIBUTION") || qLower.includes("pihak lain")) {
      const pct = extractPercentToken(rawText) ?? 0;
      return [
        {
          id: `${idPrefix}_attr`,
          stakeholder,
          respondentIndex,
          respondentName,
          pillar: "Koreksi",
          question,
          rawText,
          label: "Koreksi 2 — Attribution (%)",
          category: "ATTRIBUTION",
          value: pct,
          unit: "%",
          included: true,
        },
      ];
    }
    if (pUpper.includes("3") || pUpper.includes("DISPLACEMENT") || qLower.includes("menggeser") || qLower.includes("menggusur")) {
      const tokens = extractAllRupiahTokens(rawText);
      const val = tokens.reduce((acc, t) => acc + t.value, 0);
      return [
        {
          id: `${idPrefix}_disp`,
          stakeholder,
          respondentIndex,
          respondentName,
          pillar: "Koreksi",
          question,
          rawText,
          label: "Koreksi 3 — Displacement (Rp/thn)",
          category: "DISPLACEMENT",
          value: val,
          unit: "Rp/thn",
          included: true,
        },
      ];
    }
    if (pUpper.includes("4") || pUpper.includes("DROP") || qLower.includes("bertahan") || qLower.includes("tahun")) {
      const yrs = extractYearsToken(rawText) ?? 1;
      return [
        {
          id: `${idPrefix}_drop`,
          stakeholder,
          respondentIndex,
          respondentName,
          pillar: "Koreksi",
          question,
          rawText,
          label: "Koreksi 4 — Masa Manfaat (Tahun)",
          category: "DROPOFF",
          value: yrs,
          unit: "tahun",
          included: true,
        },
      ];
    }
  }

  // 2. VOLUME & HARGA (Sebelum vs Sesudah qty * price)
  const qtyPrice = parseBeforeAfterQtyPrice(rawText);
  if (qtyPrice) {
    return [
      {
        id: `${idPrefix}_qtyprice`,
        stakeholder,
        respondentIndex,
        respondentName,
        pillar,
        question,
        rawText,
        label: `Selisih Nilai Panen/Pembelian ${qtyPrice.detail}`,
        category: "BENEFIT",
        value: qtyPrice.diff,
        unit: "Rp/thn",
        included: true,
      },
    ];
  }

  // 3. BIAYA TAMBAHAN + KERJA EKSTRA
  if (qLower.includes("biaya tambahan") || textLower.includes("kerja extra") || textLower.includes("biaya ops")) {
    const out: MatrixExtractedMetric[] = [];
    const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    lines.forEach((line, lIdx) => {
      const labor = parseExtraLabor(line);
      if (labor) {
        out.push({
          id: `${idPrefix}_labor_${lIdx}`,
          stakeholder,
          respondentIndex,
          respondentName,
          pillar,
          question,
          rawText: line,
          label: `Kerja Ekstra (${labor.hoursPerWeek} jam/mgg × 52 ÷ 8 × Rp ${labor.dailyWage.toLocaleString("id-ID")})`,
          category: "COST",
          value: labor.annualCost,
          unit: "Rp/thn",
          included: true,
        });
        return;
      }
      const tokens = extractAllRupiahTokens(line);
      if (tokens.length > 0) {
        const lineLabel = line.replace(/^\d+\.\s*/, "").split(":")[0]?.trim() || "Biaya Tambahan";
        out.push({
          id: `${idPrefix}_cost_${lIdx}`,
          stakeholder,
          respondentIndex,
          respondentName,
          pillar,
          question,
          rawText: line,
          label: lineLabel,
          category: "COST",
          value: tokens[0].value,
          unit: "Rp/thn",
          included: true,
          warningNote: tokens[0].suspicious
            ? `Periksa format angka "${tokens[0].raw}"`
            : undefined,
        });
      }
    });
    if (out.length > 0) return out;
  }

  // 4. UMUM: Pisahkan per baris jika multi-line (mis. sebelum/sesudah laba, hemat BBM, biji afkir, perbaikan rumah, dll.)
  const out: MatrixExtractedMetric[] = [];
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  lines.forEach((line, lIdx) => {
    const lineLower = line.toLowerCase();
    // Cek pola "sebelum : X sesudah : Y" dalam satu baris
    const beforeAfterSameLine = line.match(
      /sebelum\s*:?\s*(?:rp\.?\s*)?([\d.]+)[^\n]*?sesudah\s*:?\s*(?:hemat\s*)?(?:rp\.?\s*)?([\d.]+)/i
    );
    if (beforeAfterSameLine) {
      const bParsed = parseIdrToken(beforeAfterSameLine[1]);
      const aParsed = parseIdrToken(beforeAfterSameLine[2]);
      const isHemat = lineLower.includes("hemat");
      const val = isHemat ? aParsed.value : Math.max(0, aParsed.value - bParsed.value);
      out.push({
        id: `${idPrefix}_ba_${lIdx}`,
        stakeholder,
        respondentIndex,
        respondentName,
        pillar,
        question,
        rawText: line,
        label: isHemat
          ? `Penghematan (${aParsed.value.toLocaleString("id-ID")})`
          : `Selisih Sesudah − Sebelum (${aParsed.value.toLocaleString("id-ID")} − ${bParsed.value.toLocaleString("id-ID")})`,
        category: "BENEFIT",
        value: val,
        unit: "Rp/thn",
        included: true,
      });
      return;
    }

    const tokens = extractAllRupiahTokens(line);
    if (tokens.length > 0) {
      // Ambil angka terakhir jika ada persentase di depan (mis. "biji afkir turun 12% (nilai hemat 8.000.000/thn)")
      const picked = tokens[tokens.length - 1];
      const cleanLabel = line
        .replace(/^\d+\.\s*/, "")
        .replace(/\(.*?\)/g, "")
        .split(":")[0]
        ?.trim();
      out.push({
        id: `${idPrefix}_ben_${lIdx}`,
        stakeholder,
        respondentIndex,
        respondentName,
        pillar,
        question,
        rawText: line,
        label: cleanLabel || question.slice(0, 45),
        category: "BENEFIT",
        value: picked.value,
        unit: "Rp/thn",
        included: true,
        warningNote: picked.suspicious
          ? `Format angka mencurigakan (${picked.raw}) — periksa jumlah nol`
          : undefined,
      });
    } else if (lineLower.includes("ha") || lineLower.includes("erosi") || lineLower.includes("aktif")) {
      // Non-moneter / kuantitatif lingkungan/sosial (ditampilkan sebagai INFO agar user bisa beri nilai proxy jika mau)
      out.push({
        id: `${idPrefix}_info_${lIdx}`,
        stakeholder,
        respondentIndex,
        respondentName,
        pillar,
        question,
        rawText: line,
        label: line.slice(0, 60),
        category: "INFO",
        value: 0,
        unit: "non-moneter",
        included: false,
      });
    }
  });

  return out;
}

/**
 * Parse multi-sheet atau single-sheet matriks kuesioner horizontal
 * (pola: baris header berisi "Kesimpulan" + nama stakeholder, diikuti "Identitas Responden" + "Penerima Ke-1..N")
 */
export function parseRawSurveyMatrix(
  sheets: Array<{ name: string; grid: unknown[][] }>
): RawSurveyMatrixResult {
  const stakeholders: MatrixStakeholderSummary[] = [];
  const metrics: MatrixExtractedMetric[] = [];
  const warnings: string[] = [];

  let blockCounter = 0;

  for (const sheet of sheets) {
    const grid = sheet.grid;
    let r = 0;
    while (r < grid.length) {
      const row = grid[r].map(cleanCell);
      const kesimpulanCol = row.findIndex((c) => /^kesimpulan$/i.test(c));

      // Deteksi awal blok stakeholder horizontal
      if (kesimpulanCol >= 0) {
        const stakeholderCols: number[] = [];
        let stakeholderName = "";
        for (let c = kesimpulanCol + 1; c < row.length; c++) {
          if (row[c]) {
            stakeholderCols.push(c);
            if (!stakeholderName) stakeholderName = row[c];
          }
        }

        if (stakeholderCols.length > 0 && stakeholderName) {
          blockCounter++;
          const respondents = stakeholderCols.map((colIdx, idx) => ({
            colIdx,
            index: idx + 1,
            name: `Responden ${idx + 1}`,
            role: stakeholderName,
            location: "",
          }));

          let currentPillar = "Ekonomi";
          let inIdentity = false;
          let ptr = r + 1;

          while (ptr < grid.length) {
            const curRow = grid[ptr].map(cleanCell);
            // Berhenti jika bertemu blok Kesimpulan berikutnya
            const nextKesimpulan = curRow.findIndex((c) =>
              /^kesimpulan$/i.test(c)
            );
            if (nextKesimpulan >= 0) break;

            const colNo = curRow[1] ?? "";
            const colLabel = curRow[2] ?? "";
            const firstRespVal = curRow[stakeholderCols[0]] ?? "";

            // Deteksi Identitas Responden
            if (/identitas\s*responden/i.test(colLabel)) {
              inIdentity = true;
              ptr++;
              continue;
            }

            if (inIdentity) {
              if (/^(ekonomi|sosial\.?|lingkungan\.?|koreksi)/i.test(colLabel)) {
                inIdentity = false;
              } else {
                if (/nama\s*responden/i.test(colLabel)) {
                  respondents.forEach((resp) => {
                    const val = curRow[resp.colIdx];
                    if (val) resp.name = val;
                  });
                } else if (/jabatan/i.test(colLabel)) {
                  respondents.forEach((resp) => {
                    const val = curRow[resp.colIdx];
                    if (val) resp.role = val;
                  });
                } else if (/alamat|lokasi/i.test(colLabel)) {
                  respondents.forEach((resp) => {
                    const val = curRow[resp.colIdx];
                    if (val) resp.location = val;
                  });
                  inIdentity = false;
                }
                ptr++;
                continue;
              }
            }

            // Deteksi heading Pilar (Ekonomi, Sosial, Lingkungan, Koreksi)
            const combinedHeader = `${colNo} ${colLabel}`.trim();
            if (/^ekonomi$/i.test(colLabel)) {
              currentPillar = "Ekonomi";
              ptr++;
              continue;
            }
            if (/^sosial\.?$/i.test(colLabel)) {
              currentPillar = "Sosial";
              ptr++;
              continue;
            }
            if (/^lingkungan\.?$/i.test(colLabel) || /^lingkungan\.?$/i.test(firstRespVal)) {
              currentPillar = "Lingkungan";
              ptr++;
              continue;
            }
            if (/koreksi\s*[1-4]/i.test(combinedHeader)) {
              currentPillar = combinedHeader;
            }

            // Jika baris memiliki pertanyaan + jawaban responden
            const questionText = colLabel || colNo;
            const hasAnyRespAnswer = respondents.some(
              (resp) => Boolean(curRow[resp.colIdx])
            );
            if (questionText && hasAnyRespAnswer && !/^penerima\s*ke-/i.test(firstRespVal)) {
              for (const resp of respondents) {
                const rawAns = curRow[resp.colIdx] ?? "";
                const extracted = parseRespondentCell({
                  idPrefix: `b${blockCounter}_r${ptr}_c${resp.index}`,
                  stakeholder: stakeholderName,
                  respondentIndex: resp.index,
                  respondentName: resp.name,
                  pillar: currentPillar,
                  question: questionText,
                  rawText: rawAns,
                });
                metrics.push(...extracted);
              }
            }

            ptr++;
          }

          stakeholders.push({
            stakeholder: stakeholderName,
            respondentCount: respondents.length,
            respondents: respondents.map((rp) => ({
              index: rp.index,
              name: rp.name,
              role: rp.role,
              location: rp.location,
            })),
          });

          r = ptr;
          continue;
        }
      }
      r++;
    }
  }

  // Deteksi potensi double-counting per responden:
  // Jika dalam 1 responden ada BENEFIT dari "Selisih Nilai Panen/Pembelian" DAN "tambahan bersih" yang nilainya sama/mirip,
  // nonaktifkan otomatis "Selisih Nilai Panen/Pembelian" agar tidak double-counting.
  for (const st of stakeholders) {
    for (const resp of st.respondents) {
      const respBenefits = metrics.filter(
        (m) =>
          m.stakeholder === st.stakeholder &&
          m.respondentIndex === resp.index &&
          m.category === "BENEFIT"
      );
      const qtyPriceItems = respBenefits.filter((m) =>
        m.label.startsWith("Selisih Nilai Panen/Pembelian")
      );
      const netAddItems = respBenefits.filter((m) =>
        /tambahan\s*(laba\s*)?bersih/i.test(m.label)
      );
      if (qtyPriceItems.length > 0 && netAddItems.length > 0) {
        for (const qp of qtyPriceItems) {
          qp.included = false;
          qp.overlapNote =
            "Dinonaktifkan otomatis (potensi double-counting dengan Tambahan Bersih)";
        }
      }
    }
  }

  for (const m of metrics) {
    if (m.warningNote) {
      warnings.push(`${m.stakeholder} (${m.respondentName}): ${m.warningNote}`);
    }
  }

  return {
    isMatrix: stakeholders.length > 0 && metrics.length > 0,
    stakeholders,
    metrics,
    warnings,
  };
}

/**
 * Format hasil pratinjau matriks yang sudah diverifikasi user menjadi dokumen ringkas terstruktur untuk /api/ai-analyzer
 */
export function formatMatrixPreviewToDocument(params: {
  fileName: string;
  stakeholders: MatrixStakeholderSummary[];
  metrics: MatrixExtractedMetric[];
  bantuanItems?: Array<{ label: string; value: number }>;
}): string {
  const { fileName, stakeholders, metrics, bantuanItems } = params;
  const lines: string[] = [
    `=== RINGKASAN DATA SURVEI TERVERIFIKASI (${fileName}) ===`,
    `Jumlah Kelompok Stakeholder: ${stakeholders.length}`,
    ``,
  ];

  for (const st of stakeholders) {
    const stMetrics = metrics.filter((m) => m.stakeholder === st.stakeholder);
    const activeBenefits = stMetrics.filter(
      (m) => m.category === "BENEFIT" && m.included && m.value > 0
    );
    const activeCosts = stMetrics.filter(
      (m) => m.category === "COST" && m.included && m.value > 0
    );
    const dwItems = stMetrics.filter(
      (m) => m.category === "DEADWEIGHT" && m.included
    );
    const attrItems = stMetrics.filter(
      (m) => m.category === "ATTRIBUTION" && m.included
    );
    const dispItems = stMetrics.filter(
      (m) => m.category === "DISPLACEMENT" && m.included && m.value > 0
    );
    const dropItems = stMetrics.filter(
      (m) => m.category === "DROPOFF" && m.included && m.value > 0
    );

    const totalBenefit = activeBenefits.reduce((s, m) => s + m.value, 0);
    const totalCost = activeCosts.reduce((s, m) => s + m.value, 0);
    const avgDw =
      dwItems.length > 0
        ? dwItems.reduce((s, m) => s + m.value, 0) / dwItems.length
        : 0;
    const avgAttr =
      attrItems.length > 0
        ? attrItems.reduce((s, m) => s + m.value, 0) / attrItems.length
        : 0;
    const totalDisp = dispItems.reduce((s, m) => s + m.value, 0);
    const avgHorizon =
      dropItems.length > 0
        ? Math.round(
            dropItems.reduce((s, m) => s + m.value, 0) / dropItems.length
          )
        : 1;

    lines.push(
      `[STAKEHOLDER: ${st.stakeholder} (${st.respondentCount} Responden: ${st.respondents.map((r) => r.name).join(", ")})]`
    );
    lines.push(
      `- Total Manfaat Bruto Tahunan (Gross Outcome): Rp ${totalBenefit.toLocaleString("id-ID")}/tahun`
    );
    if (totalCost > 0) {
      lines.push(
        `- Total Biaya Tambahan / Kerja Ekstra Tahunan: Rp ${totalCost.toLocaleString("id-ID")}/tahun`
      );
    }
    lines.push(`- Rata-rata Deadweight: ${avgDw.toFixed(1)}%`);
    lines.push(`- Rata-rata Attribution Pihak Lain: ${avgAttr.toFixed(1)}%`);
    lines.push(`- Total Displacement: Rp ${totalDisp.toLocaleString("id-ID")}/tahun`);
    lines.push(`- Rata-rata Horizon / Drop-off: ${avgHorizon} tahun`);
    lines.push(`Rincian Indikator Terverifikasi:`);
    for (const m of activeBenefits) {
      lines.push(
        `  * [${m.pillar}] ${m.respondentName} — ${m.label}: Rp ${m.value.toLocaleString("id-ID")}/thn`
      );
    }
    for (const m of activeCosts) {
      lines.push(
        `  * [Biaya/Cost] ${m.respondentName} — ${m.label}: Rp ${m.value.toLocaleString("id-ID")}/thn`
      );
    }
    lines.push(``);
  }

  if (bantuanItems && bantuanItems.length > 0) {
    const totalBantuan = bantuanItems.reduce((s, b) => s + b.value, 0);
    if (totalBantuan > 0) {
      lines.push(`[ASPEK KHUSUS: PILAR BANTUAN / INVESTASI (PEMBAGI SROI)]`);
      for (const b of bantuanItems) {
        lines.push(`- ${b.label}: Rp ${b.value.toLocaleString("id-ID")}`);
      }
      lines.push(
        `- Total Nilai Bantuan (Input SROI): Rp ${totalBantuan.toLocaleString("id-ID")}`
      );
    }
  }

  return lines.join("\n");
}
