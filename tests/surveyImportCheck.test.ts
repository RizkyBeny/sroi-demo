import { describe, it, expect } from "vitest";
import { checkSurveyImport, type SurveyImportForm } from "@/app/lib/surveyImportCheck";

const petani: SurveyImportForm = {
  versionId: "v-ptn",
  name: "Bibit Kopi — Petani",
  version: 1,
  questionCodes: ["p1_biaya_tambahan", "p2_produksi_sesudah", "p7_deadweight"],
};
const pedagang: SurveyImportForm = {
  versionId: "v-pdg",
  name: "Bibit Kopi — Pedagang / Pengepul",
  version: 1,
  questionCodes: ["d1_biaya_operasional", "d3_tambahan_laba"],
};
const forms = [petani, pedagang];
const registered = new Set(["PT-001", "PT-002"]);
const errors = (r: ReturnType<typeof checkSurveyImport>) =>
  r.issues.filter((i) => i.level === "error").map((i) => i.message);

describe("checkSurveyImport", () => {
  it("accepts a correct survey file", () => {
    const r = checkSurveyImport({
      sheetName: "Survei",
      headers: ["respondentCode", ...petani.questionCodes],
      rows: [{ respondentCode: "PT-001" }, { respondentCode: "pt-002" }],
      selectedForm: petani,
      forms,
      registeredCodes: registered,
    });
    expect(r.issues).toEqual([]);
    expect(r.canCommit).toBe(true);
    expect(r.importableRows).toBe(2);
  });

  it("flags an object list uploaded as survey", () => {
    const r = checkSurveyImport({
      sheetName: "ObjekCSR",
      headers: ["respondentCode", "name", "groupName", "village", "regency", "aidValue"],
      rows: [{ respondentCode: "PT-009" }],
      selectedForm: petani,
      forms,
      registeredCodes: registered,
    });
    expect(r.canCommit).toBe(false);
    expect(errors(r).some((m) => m.includes("daftar Objek CSR"))).toBe(true);
  });

  it("flags an instruction sheet without respondentCode", () => {
    const r = checkSurveyImport({
      sheetName: "Petunjuk",
      headers: ["TEMPLATE INPUT ENGINE SROI"],
      rows: [{ respondentCode: "" }],
      selectedForm: petani,
      forms,
      registeredCodes: registered,
    });
    expect(r.canCommit).toBe(false);
    expect(errors(r).some((m) => m.includes('"Petunjuk"'))).toBe(true);
  });

  it("suggests the matching form when the wrong one is selected", () => {
    const r = checkSurveyImport({
      sheetName: "Survei",
      headers: ["respondentCode", ...pedagang.questionCodes],
      rows: [{ respondentCode: "PT-001" }],
      selectedForm: petani,
      forms,
      registeredCodes: registered,
    });
    expect(r.canCommit).toBe(false);
    expect(errors(r).some((m) => m.includes(pedagang.name))).toBe(true);
  });

  it("blocks when no code is registered and warns when some are", () => {
    const none = checkSurveyImport({
      sheetName: "Survei",
      headers: ["respondentCode", ...petani.questionCodes],
      rows: [{ respondentCode: "PT-100" }, { respondentCode: "PT-101" }],
      selectedForm: petani,
      forms,
      registeredCodes: registered,
    });
    expect(none.canCommit).toBe(false);
    expect(none.unregisteredCodes).toEqual(["PT-100", "PT-101"]);

    const some = checkSurveyImport({
      sheetName: "Survei",
      headers: ["respondentCode", ...petani.questionCodes],
      rows: [{ respondentCode: "PT-001" }, { respondentCode: "PT-100" }],
      selectedForm: petani,
      forms,
      registeredCodes: registered,
    });
    expect(some.canCommit).toBe(true);
    expect(some.issues.map((i) => i.level)).toEqual(["warning"]);
  });
});
