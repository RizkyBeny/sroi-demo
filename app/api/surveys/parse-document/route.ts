import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { getSession } from "@/app/lib/auth";
import { hasPermission } from "@/app/lib/acl";
import { parseSurveyDocument } from "@/app/lib/surveyDocParser";

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (
    !hasPermission(session.role, "survey:fill") &&
    !hasPermission(session.role, "survey:import")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const formVersionId = String(formData.get("formVersionId") ?? "");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "File dokumen wajib diunggah." },
        { status: 400 }
      );
    }

    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!["xlsx", "xls", "csv", "docx"].includes(ext)) {
      return NextResponse.json(
        { error: "Format file tidak didukung. Gunakan .xlsx, .csv, atau .docx." },
        { status: 400 }
      );
    }

    const formVersion = await prisma.formVersion.findFirst({
      where: { id: formVersionId, formTemplate: { orgId: session.orgId } },
      include: { questions: { orderBy: { order: "asc" } } },
    });
    if (!formVersion) {
      return NextResponse.json(
        { error: "Versi formulir tidak ditemukan." },
        { status: 404 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const parsed = await parseSurveyDocument(
      buffer,
      file.name,
      formVersion.questions.map((q) => ({
        code: q.code,
        label: q.label,
        type: q.type,
        unit: q.unit,
      }))
    );

    return NextResponse.json({ ok: true, ...parsed });
  } catch (err) {
    console.error("[parse-document]", err);
    return NextResponse.json(
      { error: "Gagal mem-parsing dokumen survei." },
      { status: 500 }
    );
  }
}
