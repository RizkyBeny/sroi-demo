/**
 * Client-safe Indonesian locale formatters (R-NFR-2, R-NFR-4).
 * All financial values are rounded only at display time.
 */

const idrFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 2,
});

const integerFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

const dateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

export function formatIDR(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "Rp 0";
  const num = typeof value === "string" ? Number(value) : value;
  if (Number.isNaN(num)) return "Rp 0";
  return idrFormatter.format(Math.round(num));
}

export function formatIDRCompact(value: number | string | null | undefined): string {
  const num = typeof value === "string" ? Number(value) : Number(value ?? 0);
  if (Number.isNaN(num)) return "Rp 0";
  const abs = Math.abs(num);
  const sign = num < 0 ? "-" : "";
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(2).replace(".", ",")} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(2).replace(".", ",")} jt`;
  }
  return formatIDR(num);
}

export function formatNumber(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "0";
  const num = typeof value === "string" ? Number(value) : value;
  if (Number.isNaN(num)) return "0";
  return numberFormatter.format(num);
}

export function formatInteger(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "0";
  const num = typeof value === "string" ? Number(value) : value;
  if (Number.isNaN(num)) return "0";
  return integerFormatter.format(Math.round(num));
}

export function formatSroiRatio(
  ratio: number | string | null | undefined,
  investment?: number
): string {
  if (investment !== undefined && investment <= 0) return "N/A";
  if (ratio === null || ratio === undefined) return "N/A";
  const num = typeof ratio === "string" ? Number(ratio) : ratio;
  if (Number.isNaN(num)) return "N/A";
  return `${num.toFixed(2).replace(".", ",")} : 1`;
}

export function formatPercent(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return "0%";
  const num = typeof value === "string" ? Number(value) : value;
  if (Number.isNaN(num)) return "0%";
  return `${numberFormatter.format(num)}%`;
}

export function formatDateID(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return dateFormatter.format(date);
}

export function formatDateTimeID(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return `${dateTimeFormatter.format(date)} WIB`;
}
