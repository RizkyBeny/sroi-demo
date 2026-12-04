export interface LpTjslStakeholder {
  no: string;
  stakeholder: string;
  role: string;
  impact: string;
  pic: string;
}

export interface LpTjslApproach {
  stakeholder: string;
  roleOrImpact: string;
  approach: string;
  monetization: string;
  monetized: boolean;
  source: string;
}

export interface LpTjslValuationRow {
  label: string;
  grossOutcome: string;
  afterDeadweight: string;
  netOutcome: string;
}

export interface LpTjslTransposedRespondent {
  columnLabel: string;
  fields: Record<string, string>;
}

export interface LpTjslParsedWorkbook {
  isLpTjsl: boolean;
  programTitle: string;
  stakeholders: LpTjslStakeholder[];
  approaches: LpTjslApproach[];
  valuations: LpTjslValuationRow[];
  sroiSummaryNotes: string[];
  transposedRespondents: LpTjslTransposedRespondent[];
}

function cleanCell(v: unknown): string {
  return String(v ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

export function detectLpTjslGrid(grid: unknown[][]): boolean {
  for (const row of grid.slice(0, 200)) {
    const joined = row.map(cleanCell).join(" ");
    if (
      /LP-TJSL-SROI-(01|02|03|04)/i.test(joined) ||
      /Penerima\s+Ke-1/i.test(joined)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Parses LP-TJSL-SROI multi-section CSV/XLSX grids (01..04 + 02.1 column-per-respondent matrices).
 */
export function parseLpTjslSheets(
  sheets: Array<{ name: string; grid: unknown[][] }>
): LpTjslParsedWorkbook {
  const stakeholders: LpTjslStakeholder[] = [];
  const approaches: LpTjslApproach[] = [];
  const valuations: LpTjslValuationRow[] = [];
  const sroiSummaryNotes: string[] = [];
  const transposedRespondents: LpTjslTransposedRespondent[] = [];

  let programTitle = "";
  let isLpTjsl = false;

  for (const sheet of sheets) {
    const grid = sheet.grid.map((r) => r.map(cleanCell));
    if (detectLpTjslGrid(grid)) isLpTjsl = true;

    let currentSection = "";
    let currentStakeholder = "";

    for (let rIdx = 0; rIdx < grid.length; rIdx++) {
      const row = grid[rIdx];
      const joined = row.filter(Boolean).join(" | ");
      if (!joined) continue;

      if (/LP-TJSL-SROI-01/i.test(joined)) {
        currentSection = "01";
        continue;
      }
      if (/LP-TJSL-SROI-02\.1/i.test(joined)) {
        currentSection = "02.1";
        continue;
      }
      if (/LP-TJSL-SROI-02/i.test(joined)) {
        currentSection = "02";
        continue;
      }
      if (/LP-TJSL-SROI-03/i.test(joined)) {
        currentSection = "03";
        continue;
      }
      if (/LP-TJSL-SROI-04/i.test(joined)) {
        currentSection = "04";
        continue;
      }

      if (
        !programTitle &&
        currentSection &&
        row.some((c) => /^Bantuan\s+/i.test(c))
      ) {
        programTitle = row.find((c) => /^Bantuan\s+/i.test(c)) ?? "";
      }

      // Detect column-per-respondent header: "Penerima Ke-1", "Penerima Ke-2", ...
      const penerimaCols: Array<{ colIdx: number; label: string }> = [];
      row.forEach((cell, idx) => {
        if (/^Penerima\s+Ke-\d+/i.test(cell)) {
          penerimaCols.push({ colIdx: idx, label: cell });
        }
      });

      if (penerimaCols.length >= 2) {
        // Transpose subsequent rows until an empty block or next LP-TJSL marker
        const respBuckets = penerimaCols.map((pc) => ({
          columnLabel: pc.label,
          fields: {} as Record<string, string>,
        }));

        for (let j = rIdx + 1; j < grid.length; j++) {
          const sub = grid[j];
          const subJoined = sub.filter(Boolean).join(" ");
          if (/LP-TJSL-SROI-/i.test(subJoined)) {
            rIdx = j - 1;
            break;
          }
          // Find question label (first non-empty cell before penerimaCols[0])
          const labelParts = sub
            .slice(0, penerimaCols[0].colIdx)
            .filter(Boolean);
          const qLabel = labelParts.join(" ").trim();
          if (!qLabel) continue;

          penerimaCols.forEach((pc, bIdx) => {
            const val = sub[pc.colIdx] ?? "";
            if (val) {
              respBuckets[bIdx].fields[qLabel] = val;
            }
          });
        }

        for (const b of respBuckets) {
          if (Object.keys(b.fields).length > 0) {
            transposedRespondents.push(b);
          }
        }
        continue;
      }

      // Parse 01-Identifikasi Stakeholder rows
      if (currentSection === "01") {
        const no = row[1] ?? "";
        const st = row[2] ?? "";
        const role = row[3] ?? "";
        const impact = row[4] ?? "";
        const pic = row[5] ?? "";
        if (
          st &&
          !/^(STAKEHOLDER|Identifikasi Stakeholder|Bantuan )/i.test(st) &&
          role
        ) {
          currentStakeholder = st;
          stakeholders.push({ no, stakeholder: st, role, impact, pic });
        } else if (!st && role && impact && currentStakeholder) {
          stakeholders.push({
            no: "",
            stakeholder: currentStakeholder,
            role,
            impact,
            pic,
          });
        }
      }

      // Parse 02-Pendekatan Perhitungan Dampak rows
      if (currentSection === "02") {
        const colNo = row[1] ?? "";
        const colDampak = row[2] ?? "";
        const colPendekatan = row[3] ?? "";
        const colMonetisasi = row[4] ?? "";
        const colSumber = row[5] ?? "";
        if (colNo && colDampak && !/^(DAMPAK|NO)$/i.test(colDampak)) {
          currentStakeholder = colDampak;
        } else if (!colNo && colDampak && (colPendekatan || colMonetisasi)) {
          const monetized = !/tidak\s+dimonetisasi/i.test(colMonetisasi);
          approaches.push({
            stakeholder: currentStakeholder,
            roleOrImpact: colDampak,
            approach: colPendekatan,
            monetization: colMonetisasi,
            monetized,
            source: colSumber,
          });
        }
      }

      // Parse 04-Pemberian Nilai rows
      if (currentSection === "04") {
        const uraian = row[2] ?? "";
        const gross = row[3] ?? "";
        const afterDw = row[4] ?? "";
        const net = row[5] ?? "";
        if (
          uraian &&
          !/^(URAIAN|Pemberian Nilai)$/i.test(uraian) &&
          (gross || afterDw || net)
        ) {
          valuations.push({
            label: uraian,
            grossOutcome: gross,
            afterDeadweight: afterDw,
            netOutcome: net,
          });
        }
        const pvIdx = row.findIndex((c) => /^(PV|SROI)$/i.test(c));
        if (pvIdx >= 0 && row[pvIdx + 1]) {
          sroiSummaryNotes.push(
            `${row[pvIdx]}: ${row[pvIdx + 1]}${row[pvIdx + 3] ? ` (${row[pvIdx + 3]})` : ""}`
          );
        }
      }
    }
  }

  return {
    isLpTjsl,
    programTitle,
    stakeholders,
    approaches,
    valuations,
    sroiSummaryNotes,
    transposedRespondents,
  };
}

export function formatLpTjslSummaryForAi(parsed: LpTjslParsedWorkbook): string {
  const parts: string[] = [
    `[DETEKSI FORMAT RESMI LP-TJSL-SROI]`,
    parsed.programTitle ? `Program: ${parsed.programTitle}` : "",
  ];

  if (parsed.stakeholders.length > 0) {
    parts.push(`\n[LP-TJSL-SROI-01: IDENTIFIKASI STAKEHOLDER]`);
    for (const s of parsed.stakeholders) {
      parts.push(
        `- ${s.stakeholder} | Peran: ${s.role} | Dampak: ${s.impact}${s.pic ? ` | PIC: ${s.pic}` : ""}`
      );
    }
  }

  if (parsed.approaches.length > 0) {
    parts.push(`\n[LP-TJSL-SROI-02: PENDEKATAN & MONETISASI]`);
    for (const a of parsed.approaches) {
      parts.push(
        `- [${a.monetized ? "DIMONETISASI" : "TIDAK DIMONETISASI LANGSUNG"}] ${a.stakeholder} (${a.roleOrImpact}) | Pendekatan: ${a.approach} | Monetisasi: ${a.monetization}`
      );
    }
  }

  if (parsed.valuations.length > 0) {
    parts.push(`\n[LP-TJSL-SROI-04: PEMBERIAN NILAI]`);
    for (const v of parsed.valuations) {
      parts.push(
        `- ${v.label}: Gross=${v.grossOutcome || "-"}, Setelah DW=${v.afterDeadweight || "-"}, Net=${v.netOutcome || "-"}`
      );
    }
  }

  if (parsed.sroiSummaryNotes.length > 0) {
    parts.push(`Ringkasan Sheet 04: ${parsed.sroiSummaryNotes.join(" | ")}`);
  }

  if (parsed.transposedRespondents.length > 0) {
    parts.push(
      `\n[LP-TJSL-SROI-02.1: TRANSPOSE MATRIKS RESPONDEN (${parsed.transposedRespondents.length} responden)]`
    );
    for (const r of parsed.transposedRespondents.slice(0, 30)) {
      const entries = Object.entries(r.fields)
        .slice(0, 25)
        .map(([k, v]) => `${k}=${v}`)
        .join("; ");
      parts.push(`- ${r.columnLabel}: ${entries}`);
    }
  }

  return parts.filter(Boolean).join("\n");
}
