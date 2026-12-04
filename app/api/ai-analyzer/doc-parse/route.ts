import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getSession } from "@/app/lib/auth";
import { parseRawSurveyMatrix } from "@/app/lib/rawSurveyMatrixParser";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const files = formData.getAll("files").filter((f): f is File => f instanceof File);

    if (files.length === 0) {
      return NextResponse.json(
        { error: "Pilih minimal 1 file Excel (.xlsx/.xls) atau CSV (.csv)." },
        { status: 400 }
      );
    }

    const allSheets: Array<{ name: string; grid: unknown[][] }> = [];
    for (const f of files) {
      const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
      if (!["xlsx", "xls", "csv"].includes(ext)) continue;
      const buf = Buffer.from(await f.arrayBuffer());
      const wb = XLSX.read(buf, { type: "buffer" });
      for (const sheetName of wb.SheetNames) {
        const sheet = wb.Sheets[sheetName];
        const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
          header: 1,
          defval: "",
        });
        allSheets.push({ name: `${f.name}:${sheetName}`, grid });
      }
    }

    if (allSheets.length === 0) {
      return NextResponse.json({
        isMatrix: false,
        stakeholders: [],
        metrics: [],
        warnings: [],
      });
    }

    const parsed = parseRawSurveyMatrix(allSheets);
    return NextResponse.json(parsed);
  } catch (err) {
    console.error("[/api/ai-analyzer/doc-parse] error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal mengekstrak matriks survei dari file.",
      },
      { status: 500 }
    );
  }
}
