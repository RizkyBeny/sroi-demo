import { resolveRegionCoordinates } from "@/lib/regionCoordinates";

export interface AddressInput {
  village?: string | null;
  district?: string | null;
  regency?: string | null;
  province?: string | null;
}

/**
 * Server-side geocoder for Indonesian beneficiary addresses.
 * Queries OpenStreetMap Nominatim from most specific (desa/kecamatan/kabupaten/provinsi)
 * to broadest, falling back to the local coordinate table if offline or unmatched.
 */
export async function geocodeIndonesianAddress(
  input: AddressInput
): Promise<{ lat: number; lng: number } | null> {
  const parts = [input.village, input.district, input.regency, input.province]
    .map((v) => v?.trim() ?? "")
    .filter(Boolean);

  if (parts.length === 0) return null;

  const queries: string[] = [];
  if (parts.length >= 2) {
    queries.push([...parts, "Indonesia"].join(", "));
  }
  const districtUp = [input.district, input.regency, input.province]
    .map((v) => v?.trim() ?? "")
    .filter(Boolean);
  if (districtUp.length >= 1) {
    const q = [...districtUp, "Indonesia"].join(", ");
    if (!queries.includes(q)) queries.push(q);
  }
  const regencyUp = [input.regency, input.province]
    .map((v) => v?.trim() ?? "")
    .filter(Boolean);
  if (regencyUp.length >= 1) {
    const q = [...regencyUp, "Indonesia"].join(", ");
    if (!queries.includes(q)) queries.push(q);
  }

  for (const q of queries) {
    try {
      const url = new URL("https://nominatim.openstreetmap.org/search");
      url.searchParams.set("format", "json");
      url.searchParams.set("limit", "1");
      url.searchParams.set("countrycodes", "id");
      url.searchParams.set("q", q);

      const res = await fetch(url.toString(), {
        headers: { "User-Agent": "SROI-CSR-Platform/1.0" },
        signal: AbortSignal.timeout(2500),
      });
      if (!res.ok) continue;

      const data = (await res.json()) as Array<{ lat?: string; lon?: string }>;
      const first = data[0];
      if (first?.lat && first?.lon) {
        const lat = Number.parseFloat(first.lat);
        const lng = Number.parseFloat(first.lon);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          return { lat, lng };
        }
      }
    } catch {
      // Network timeout or error — try broader query or local fallback
    }
  }

  return resolveRegionCoordinates(input);
}
