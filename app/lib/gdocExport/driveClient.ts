import { SignJWT, importPKCS8 } from "jose";

/**
 * Klien Google Drive minimal (server-only) untuk mengunggah HTML sebagai Google Docs.
 * Tanpa dependency `googleapis`. Dua mode autentikasi (OAuth diprioritaskan bila lengkap):
 *
 * 1. OAuth refresh token — file dimiliki akun Google pengguna (memakai kuota akun itu).
 *    Cocok untuk akun Gmail pribadi / folder di My Drive.
 *    - GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REFRESH_TOKEN
 * 2. Service account — hanya bisa menulis ke Shared Drive (service account tidak punya kuota).
 *    - GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY (PEM PKCS#8; "\n" boleh di-escape)
 *
 * Keduanya butuh GOOGLE_DRIVE_FOLDER_ID (folder tujuan).
 */

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const UPLOAD_URL =
  "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink";
const GOOGLE_DOC_MIME = "application/vnd.google-apps.document";

export class GoogleDriveConfigError extends Error {}
export class GoogleDriveApiError extends Error {}

export type DriveConfig =
  | {
      mode: "oauth";
      clientId: string;
      clientSecret: string;
      refreshToken: string;
      folderId: string;
    }
  | {
      mode: "service_account";
      clientEmail: string;
      privateKey: string;
      folderId: string;
    };

function clean(value: string | undefined): string | undefined {
  const v = value?.trim().replace(/^"|"$/g, "").trim();
  return v ? v : undefined;
}

export function readDriveConfig(env: NodeJS.ProcessEnv = process.env): DriveConfig {
  const folderId = clean(env.GOOGLE_DRIVE_FOLDER_ID);
  const clientId = clean(env.GOOGLE_OAUTH_CLIENT_ID);
  const clientSecret = clean(env.GOOGLE_OAUTH_CLIENT_SECRET);
  const refreshToken = clean(env.GOOGLE_OAUTH_REFRESH_TOKEN);
  const clientEmail = clean(env.GOOGLE_SERVICE_ACCOUNT_EMAIL);
  const privateKey = clean(env.GOOGLE_PRIVATE_KEY)?.replace(/\\n/g, "\n").trim();

  const notConfigured = (names: Array<string | false>) =>
    new GoogleDriveConfigError(
      `Ekspor Google Docs belum dikonfigurasi. Tambahkan ${names.filter(Boolean).join(", ")} di file .env.`
    );

  const anyOauth = Boolean(clientId || clientSecret || refreshToken);
  if (anyOauth) {
    const missing = [
      !clientId && "GOOGLE_OAUTH_CLIENT_ID",
      !clientSecret && "GOOGLE_OAUTH_CLIENT_SECRET",
      !refreshToken && "GOOGLE_OAUTH_REFRESH_TOKEN",
      !folderId && "GOOGLE_DRIVE_FOLDER_ID",
    ];
    if (missing.some(Boolean)) throw notConfigured(missing);
    return {
      mode: "oauth",
      clientId: clientId!,
      clientSecret: clientSecret!,
      refreshToken: refreshToken!,
      folderId: folderId!,
    };
  }

  const missing = [
    !clientEmail && "GOOGLE_SERVICE_ACCOUNT_EMAIL",
    !privateKey && "GOOGLE_PRIVATE_KEY",
    !folderId && "GOOGLE_DRIVE_FOLDER_ID",
  ];
  if (missing.some(Boolean)) throw notConfigured(missing);
  return {
    mode: "service_account",
    clientEmail: clientEmail!,
    privateKey: privateKey!,
    folderId: folderId!,
  };
}

/** True bila env ekspor Google Docs lengkap (OAuth atau service account). */
export function isDriveExportConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  try {
    readDriveConfig(env);
    return true;
  } catch {
    return false;
  }
}

let cachedToken:{ identity: string; token: string; expiresAt: number } | null = null;

/** Hanya untuk test. */
export function resetDriveTokenCache() {
  cachedToken = null;
}

function identityOf(config: DriveConfig): string {
  return config.mode === "oauth"
    ? `oauth:${config.clientId}`
    : `sa:${config.clientEmail}`;
}

async function buildTokenRequest(config: DriveConfig, now: number): Promise<URLSearchParams> {
  if (config.mode === "oauth") {
    return new URLSearchParams({
      grant_type: "refresh_token",
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: config.refreshToken,
    });
  }

  let key: CryptoKey;
  try {
    key = await importPKCS8(config.privateKey, "RS256");
  } catch {
    throw new GoogleDriveConfigError(
      "GOOGLE_PRIVATE_KEY tidak valid. Salin nilai private_key dari file JSON service account (format PEM PKCS#8), tanpa tanda koma di akhir."
    );
  }
  const assertion = await new SignJWT({ scope: DRIVE_SCOPE })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(config.clientEmail)
    .setAudience(TOKEN_URL)
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);
  return new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });
}

export async function getDriveAccessToken(config: DriveConfig): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const identity = identityOf(config);
  if (cachedToken && cachedToken.identity === identity && cachedToken.expiresAt - 60 > now) {
    return cachedToken.token;
  }

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: await buildTokenRequest(config, now),
  });

  if (!response.ok) {
    const detail = (await response.json().catch(() => ({}))) as { error?: string };
    console.error("[gdocExport] token error", response.status, detail.error ?? "");
    if (config.mode === "oauth" && detail.error === "invalid_grant") {
      throw new GoogleDriveConfigError(
        "GOOGLE_OAUTH_REFRESH_TOKEN tidak valid atau kedaluwarsa. Ambil refresh token baru di OAuth Playground (aplikasi OAuth berstatus 'Testing' membuat token kedaluwarsa setiap 7 hari)."
      );
    }
    throw new GoogleDriveApiError(
      `Gagal autentikasi ke Google (HTTP ${response.status}${detail.error ? `, ${detail.error}` : ""}). Periksa kredensial ${config.mode === "oauth" ? "OAuth" : "service account"}.`
    );
  }

  const data = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new GoogleDriveApiError("Respons token Google tidak berisi access_token.");
  }
  cachedToken = {
    identity,
    token: data.access_token,
    expiresAt: now + (data.expires_in ?? 3600),
  };
  return data.access_token;
}

/** Menyusun body multipart/related (metadata JSON + konten HTML). */
export function buildMultipartBody(
  metadata: Record<string, unknown>,
  html: string,
  boundary: string
): string {
  return [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    JSON.stringify(metadata),
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "",
    html,
    `--${boundary}--`,
    "",
  ].join("\r\n");
}

export interface UploadedGoogleDoc {
  fileId: string;
  url: string;
}

/**
 * Mengunggah HTML ke folder Drive dan meminta Drive mengonversinya menjadi Google Docs.
 */
export async function uploadHtmlAsGoogleDoc(
  name: string,
  html: string,
  config: DriveConfig = readDriveConfig()
): Promise<UploadedGoogleDoc> {
  const token = await getDriveAccessToken(config);
  const boundary = `sroi-gdoc-${crypto.randomUUID()}`;
  const body = buildMultipartBody(
    { name, parents: [config.folderId], mimeType: GOOGLE_DOC_MIME },
    html,
    boundary
  );

  const response = await fetch(UPLOAD_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    console.error("[gdocExport] upload error", response.status, detail);
    const hint = /storage quota/i.test(detail)
      ? " Service account tidak punya kuota penyimpanan untuk folder di My Drive. Gunakan mode OAuth (GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REFRESH_TOKEN) atau folder di Shared Drive."
      : response.status === 404
        ? " Pastikan GOOGLE_DRIVE_FOLDER_ID benar dan akun yang dipakai punya akses Editor ke folder tersebut."
        : response.status === 403
          ? " Pastikan Google Drive API aktif dan akun yang dipakai punya akses Editor ke folder."
          : "";
    throw new GoogleDriveApiError(
      `Gagal mengunggah ke Google Drive (HTTP ${response.status}).${hint}`
    );
  }

  const data = (await response.json()) as { id?: string; webViewLink?: string };
  if (!data.id) {
    throw new GoogleDriveApiError("Respons Google Drive tidak berisi ID file.");
  }
  return {
    fileId: data.id,
    url: data.webViewLink ?? `https://docs.google.com/document/d/${data.id}/edit`,
  };
}
