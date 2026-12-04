/**
 * Pre-commit checks for the bulk survey upload (Excel/CSV).
 * Runs in the browser before the rows are sent, so the user sees why a file
 * will fail instead of discovering it from the import batch error count.
 */

export interface SurveyImportForm {
  versionId: string;
  name: string;
  version: number;
  questionCodes: string[];
}

export interface SurveyImportIssue {
  level: "error" | "warning";
  message: string;
}

export interface SurveyImportCheck {
  issues: SurveyImportIssue[];
  /** False when an error-level issue means no row could be imported. */
  canCommit: boolean;
  matchedQuestionCodes: string[];
  unregisteredCodes: string[];
  emptyCodeRows: number;
  importableRows: number;
}

/** Columns of the "Import Objek CSR" template; their presence means an object list. */
const OBJECT_FILE_COLUMNS = ["name", "groupname", "village", "regency", "aidvalue"];

const SAMPLE_SIZE = 5;

function sample(codes: string[]): string {
  const shown = codes.slice(0, SAMPLE_SIZE).join(", ");
  return codes.length > SAMPLE_SIZE
    ? `${shown}, dan ${codes.length - SAMPLE_SIZE} lainnya`
    : shown;
}

export function checkSurveyImport(input: {
  sheetName: string;
  headers: string[];
  rows: Array<{ respondentCode: string }>;
  selectedForm: SurveyImportForm | undefined;
  forms: SurveyImportForm[];
  registeredCodes: Set<string>;
}): SurveyImportCheck {
  const { sheetName, headers, rows, selectedForm, forms, registeredCodes } =
    input;
  const issues: SurveyImportIssue[] = [];
  const headerSet = new Set(headers.map((h) => h.trim()));
  const lowerHeaders = new Set(headers.map((h) => h.trim().toLowerCase()));

  const matchedQuestionCodes = selectedForm
    ? selectedForm.questionCodes.filter((c) => headerSet.has(c))
    : [];
  const anyQuestionColumn = forms.some((f) =>
    f.questionCodes.some((c) => headerSet.has(c))
  );
  const objectColumns = OBJECT_FILE_COLUMNS.filter((c) => lowerHeaders.has(c));

  if (objectColumns.length >= 2 && !anyQuestionColumn) {
    issues.push({
      level: "error",
      message:
        "File ini sepertinya daftar Objek CSR (ada kolom " +
        objectColumns.join(", ") +
        "), bukan hasil survei. Upload lewat menu Objek CSR → Import Excel/CSV, lalu upload file survei di sini.",
    });
  }

  if (!headerSet.has("respondentCode")) {
    issues.push({
      level: "error",
      message: `Kolom "respondentCode" tidak ditemukan di sheet pertama ("${sheetName}"). Hanya sheet pertama yang dibaca; pindahkan sheet data ke urutan pertama dan beri nama kolom kode responden "respondentCode".`,
    });
  }

  if (selectedForm && matchedQuestionCodes.length === 0 && anyQuestionColumn) {
    const better = forms
      .map((f) => ({
        f,
        hits: f.questionCodes.filter((c) => headerSet.has(c)).length,
      }))
      .filter((x) => x.hits > 0)
      .sort((a, b) => b.hits - a.hits)[0];
    issues.push({
      level: "error",
      message: `Kolom file tidak cocok dengan form "${selectedForm.name}". File ini cocok dengan form "${better.f.name} (v${better.f.version})"; ganti pilihan Versi Form.`,
    });
  } else if (
    selectedForm &&
    matchedQuestionCodes.length === 0 &&
    objectColumns.length < 2
  ) {
    issues.push({
      level: "error",
      message: `Tidak ada kolom yang cocok dengan kode pertanyaan form "${selectedForm.name}" (mis. ${selectedForm.questionCodes.slice(0, 3).join(", ")}). Gunakan tombol Template .xlsx untuk melihat nama kolom yang benar.`,
    });
  } else if (
    selectedForm &&
    matchedQuestionCodes.length > 0 &&
    matchedQuestionCodes.length < selectedForm.questionCodes.length
  ) {
    const missing = selectedForm.questionCodes.filter(
      (c) => !headerSet.has(c)
    );
    issues.push({
      level: "warning",
      message: `${missing.length} kode pertanyaan tidak ada di file dan akan kosong: ${sample(missing)}.`,
    });
  }

  let emptyCodeRows = 0;
  const unregistered: string[] = [];
  let importableRows = 0;
  if (headerSet.has("respondentCode")) {
    for (const r of rows) {
      const code = r.respondentCode.trim().toUpperCase();
      if (!code) emptyCodeRows++;
      else if (!registeredCodes.has(code)) unregistered.push(code);
      else importableRows++;
    }
  }
  const unregisteredCodes = [...new Set(unregistered)];

  if (emptyCodeRows > 0) {
    issues.push({
      level: "warning",
      message: `${emptyCodeRows} baris tidak punya respondentCode dan akan gagal.`,
    });
  }
  if (unregisteredCodes.length > 0) {
    const all = importableRows === 0;
    issues.push({
      level: all ? "error" : "warning",
      message: `${all ? "Semua" : unregisteredCodes.length} kode responden belum terdaftar sebagai Objek CSR (${sample(unregisteredCodes)}). Daftarkan dulu lewat menu Objek CSR → Import Excel/CSV.`,
    });
  }
  if (
    headerSet.has("respondentCode") &&
    rows.length > 0 &&
    importableRows === 0 &&
    unregisteredCodes.length === 0
  ) {
    issues.push({
      level: "error",
      message: "Tidak ada baris dengan respondentCode yang bisa diimpor.",
    });
  }

  return {
    issues,
    canCommit: !issues.some((i) => i.level === "error") && importableRows > 0,
    matchedQuestionCodes,
    unregisteredCodes,
    emptyCodeRows,
    importableRows,
  };
}
