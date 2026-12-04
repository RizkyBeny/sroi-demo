import { generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildGoogleDocName,
  buildReportHtml,
  escapeHtml,
} from "../app/lib/gdocExport/buildReportHtml";
import {
  GoogleDriveApiError,
  GoogleDriveConfigError,
  buildMultipartBody,
  readDriveConfig,
  resetDriveTokenCache,
  uploadHtmlAsGoogleDoc,
} from "../app/lib/gdocExport/driveClient";
import { formatIDR } from "../lib/formatters";

import { SECTION_TITLES, makeReport } from "./fixtures/aiReport";

describe("buildReportHtml", () => {
  it("menulis 13 bagian berurutan sebagai <h2>", () => {
    const html = buildReportHtml(makeReport());
    const headings = [...html.matchAll(/<h2[^>]*>(\d+)\. ([^<]+)<\/h2>/g)].map(
      (m) => `${m[1]}. ${m[2]}`
    );
    expect(headings).toEqual(SECTION_TITLES.map((t, i) => `${i + 1}. ${t}`));
  });

  it("mengubah paragraf panjang menjadi <ul><li> dan **bold** menjadi <strong>", () => {
    const html = buildReportHtml(makeReport());
    const section1 = html.split("<h2")[1];
    expect((section1.match(/<li /g) ?? []).length).toBe(3);
    expect(html).toContain("<strong>penting</strong>");
  });

  it("meng-escape HTML dari narasi dan data", () => {
    const html = buildReportHtml(makeReport());
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("Petani &lt;Kopi&gt;");
  });

  it("memakai angka terkunci dari sroiResult", () => {
    const report = makeReport();
    const html = buildReportHtml(report);
    const t = report.analysis.sroiResult.totals;
    expect(html).toContain(escapeHtml(formatIDR(t.pv_benefit_idr)));
    expect(html).toContain(escapeHtml(formatIDR(t.npv_idr)));
    expect(html).toContain(escapeHtml(formatIDR(t.investment_idr)));
    expect(html).toContain("2,03 : 1");
    expect(html).toContain("1,60 : 1"); // tabel sensitivitas (bagian 8)
    expect(html).toContain("Rendah (skor 30/100)");
  });

  it("membuat nama dokumen dari program dan tanggal", () => {
    expect(buildGoogleDocName(makeReport())).toBe("SROI – Pendampingan Petani Kopi – 2026-12-01");
  });
});

describe("driveClient", () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const config = {
    mode: "service_account" as const,
    clientEmail: "sa@test.iam.gserviceaccount.com",
    privateKey: pem,
    folderId: "folder-123",
  };
  const oauthConfig = {
    mode: "oauth" as const,
    clientId: "cid.apps.googleusercontent.com",
    clientSecret: "secret",
    refreshToken: "1//refresh",
    folderId: "folder-123",
  };

  beforeEach(() => resetDriveTokenCache());
  afterEach(() => vi.unstubAllGlobals());

  it("melaporkan env yang belum diisi", () => {
    expect(() => readDriveConfig({} as NodeJS.ProcessEnv)).toThrow(GoogleDriveConfigError);
    expect(() => readDriveConfig({} as NodeJS.ProcessEnv)).toThrow(/GOOGLE_DRIVE_FOLDER_ID/);
  });

  it("membaca private key dengan \\n ter-escape", () => {
    const cfg = readDriveConfig({
      GOOGLE_SERVICE_ACCOUNT_EMAIL: "sa@x",
      GOOGLE_PRIVATE_KEY: `"${pem.replace(/\n/g, "\\n")}"`,
      GOOGLE_DRIVE_FOLDER_ID: "f",
    } as unknown as NodeJS.ProcessEnv);
    expect(cfg.mode).toBe("service_account");
    expect(cfg.mode === "service_account" && cfg.privateKey).toBe(pem.trim());
  });

  it("memprioritaskan mode OAuth bila variabel OAuth diisi", () => {
    const cfg = readDriveConfig({
      GOOGLE_SERVICE_ACCOUNT_EMAIL: "sa@x",
      GOOGLE_PRIVATE_KEY: pem,
      GOOGLE_OAUTH_CLIENT_ID: "cid",
      GOOGLE_OAUTH_CLIENT_SECRET: "sec",
      GOOGLE_OAUTH_REFRESH_TOKEN: "rt",
      GOOGLE_DRIVE_FOLDER_ID: "f",
    } as unknown as NodeJS.ProcessEnv);
    expect(cfg).toEqual({ mode: "oauth", clientId: "cid", clientSecret: "sec", refreshToken: "rt", folderId: "f" });
  });

  it("melaporkan variabel OAuth yang kurang", () => {
    expect(() =>
      readDriveConfig({
        GOOGLE_OAUTH_CLIENT_ID: "cid",
        GOOGLE_DRIVE_FOLDER_ID: "f",
      } as unknown as NodeJS.ProcessEnv)
    ).toThrow(/GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REFRESH_TOKEN/);
  });

  it("mode OAuth menukar refresh token lalu mengunggah", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ access_token: "user-tok", expires_in: 3600 }))
      .mockResolvedValueOnce(Response.json({ id: "doc-9" }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await uploadHtmlAsGoogleDoc("x", "<p/>", oauthConfig);
    expect(result.fileId).toBe("doc-9");
    const tokenBody = String(fetchMock.mock.calls[0][1].body);
    expect(tokenBody).toContain("grant_type=refresh_token");
    expect(tokenBody).toContain("refresh_token=1%2F%2Frefresh");
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer user-tok");
  });

  it("refresh token kedaluwarsa memberi pesan yang jelas", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(Response.json({ error: "invalid_grant" }, { status: 400 }))
    );
    await expect(uploadHtmlAsGoogleDoc("x", "<p/>", oauthConfig)).rejects.toThrow(
      /GOOGLE_OAUTH_REFRESH_TOKEN tidak valid/
    );
  });

  it("menjelaskan error kuota service account", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ access_token: "tok", expires_in: 3600 }))
        .mockResolvedValueOnce(
          new Response('{"error":{"message":"Service Accounts do not have storage quota."}}', { status: 403 })
        )
    );
    await expect(uploadHtmlAsGoogleDoc("a", "<p/>", config)).rejects.toThrow(/mode OAuth/);
  });

  it("menyusun body multipart dengan metadata dan HTML", () => {
    const body = buildMultipartBody({ name: "x" }, "<p>hai</p>", "B");
    expect(body).toBe(
      '--B\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{"name":"x"}\r\n--B\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n<p>hai</p>\r\n--B--\r\n'
    );
  });

  it("mengambil token lalu mengunggah sebagai Google Docs ke folder", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ access_token: "tok", expires_in: 3600 }))
      .mockResolvedValueOnce(
        Response.json({ id: "doc-1", webViewLink: "https://docs.google.com/document/d/doc-1/edit" })
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await uploadHtmlAsGoogleDoc("SROI – Test", "<p>hai</p>", config);
    expect(result).toEqual({ fileId: "doc-1", url: "https://docs.google.com/document/d/doc-1/edit" });

    const [tokenUrl, tokenInit] = fetchMock.mock.calls[0];
    expect(tokenUrl).toBe("https://oauth2.googleapis.com/token");
    expect(String(tokenInit.body)).toContain("grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer");

    const [uploadUrl, uploadInit] = fetchMock.mock.calls[1];
    expect(uploadUrl).toContain("uploadType=multipart");
    expect(uploadInit.headers.Authorization).toBe("Bearer tok");
    expect(uploadInit.body).toContain('"mimeType":"application/vnd.google-apps.document"');
    expect(uploadInit.body).toContain('"parents":["folder-123"]');
    expect(uploadInit.body).toContain("<p>hai</p>");
  });

  it("memakai ulang token yang masih berlaku", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ access_token: "tok", expires_in: 3600 }))
      .mockResolvedValue(Response.json({ id: "doc" }));
    vi.stubGlobal("fetch", fetchMock);
    await uploadHtmlAsGoogleDoc("a", "<p/>", config);
    fetchMock.mockResolvedValueOnce(Response.json({ id: "doc2" }));
    const second = await uploadHtmlAsGoogleDoc("b", "<p/>", config);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(second.url).toBe("https://docs.google.com/document/d/doc2/edit");
  });

  it("memberi petunjuk saat folder tidak ditemukan (404)", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ access_token: "tok", expires_in: 3600 }))
        .mockResolvedValueOnce(new Response("not found", { status: 404 }))
    );
    await expect(uploadHtmlAsGoogleDoc("a", "<p/>", config)).rejects.toThrow(GoogleDriveApiError);
  });
});
