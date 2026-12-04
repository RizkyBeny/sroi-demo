import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/app/lib/auth";
import {
  buildGoogleDocName,
  buildReportHtml,
} from "@/app/lib/gdocExport/buildReportHtml";
import {
  GoogleDriveApiError,
  GoogleDriveConfigError,
  uploadHtmlAsGoogleDoc,
} from "@/app/lib/gdocExport/driveClient";
import { parseReportRequest } from "@/app/lib/reportExport/requestSchema";

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = await parseReportRequest(request);
  if ("error" in parsed) return parsed.error;
  const { item } = parsed;

  try {
    const html = buildReportHtml(item);
    const { fileId, url } = await uploadHtmlAsGoogleDoc(buildGoogleDocName(item), html);
    return NextResponse.json({ fileId, url });
  } catch (error) {
    if (error instanceof GoogleDriveConfigError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof GoogleDriveApiError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    console.error("[gdocExport] unexpected error", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat mengekspor laporan ke Google Docs." },
      { status: 500 }
    );
  }
}
