/**
 * Client-safe Indonesian regency/district coordinate lookup for CSR partner mapping.
 * Falls back to exact latitude/longitude when recorded on CsrObject.
 */

const REGION_COORDS: Array<{ keywords: string[]; lat: number; lng: number }> = [
  { keywords: ["cisurupan"], lat: -7.2895, lng: 107.7897 },
  { keywords: ["cikajang"], lat: -7.3672, lng: 107.7889 },
  { keywords: ["tarogong"], lat: -7.2065, lng: 107.8875 },
  { keywords: ["garut"], lat: -7.2279, lng: 107.9087 },
  { keywords: ["pangalengan"], lat: -7.1778, lng: 107.5681 },
  { keywords: ["ciwidey"], lat: -7.0936, lng: 107.4453 },
  { keywords: ["ibun"], lat: -7.1211, lng: 107.7525 },
  { keywords: ["bandung"], lat: -6.9175, lng: 107.6191 },
  { keywords: ["sukabumi"], lat: -6.9277, lng: 106.9300 },
  { keywords: ["cianjur"], lat: -6.8226, lng: 107.1422 },
  { keywords: ["tasikmalaya"], lat: -7.3274, lng: 108.2207 },
  { keywords: ["sumedang"], lat: -6.8586, lng: 107.9204 },
  { keywords: ["bogor"], lat: -6.5971, lng: 106.8060 },
  { keywords: ["subang"], lat: -6.5715, lng: 107.7636 },
  { keywords: ["jawa barat"], lat: -6.9147, lng: 107.6098 },
  { keywords: ["jakarta"], lat: -6.2088, lng: 106.8456 },
  { keywords: ["banten", "serang", "tangerang"], lat: -6.1202, lng: 106.1503 },
  { keywords: ["semarang", "jawa tengah", "solo", "surakarta"], lat: -6.9667, lng: 110.4167 },
  { keywords: ["yogyakarta", "sleman", "bantul", "diy"], lat: -7.7956, lng: 110.3695 },
  { keywords: ["malang", "batu"], lat: -7.9666, lng: 112.6326 },
  { keywords: ["surabaya", "jawa timur", "sidoarjo"], lat: -7.2575, lng: 112.7521 },
  { keywords: ["aceh", "banda aceh"], lat: 5.5483, lng: 95.3238 },
  { keywords: ["medan", "sumatera utara"], lat: 3.5952, lng: 98.6722 },
  { keywords: ["padang", "sumatera barat"], lat: -0.9471, lng: 100.4172 },
  { keywords: ["pekanbaru", "riau"], lat: 0.5071, lng: 101.4478 },
  { keywords: ["batam", "kepulauan riau", "tanjungpinang"], lat: 1.0456, lng: 104.0305 },
  { keywords: ["jambi"], lat: -1.6101, lng: 103.6131 },
  { keywords: ["palembang", "sumatera selatan"], lat: -2.9761, lng: 104.7754 },
  { keywords: ["bangka", "belitung", "pangkalpinang"], lat: -2.1316, lng: 106.1169 },
  { keywords: ["bengkulu"], lat: -3.7928, lng: 102.2608 },
  { keywords: ["lampung", "bandar lampung"], lat: -5.4292, lng: 105.2610 },
  { keywords: ["bali", "denpasar", "ubud"], lat: -8.6705, lng: 115.2126 },
  { keywords: ["lombok", "mataram", "nusa tenggara barat", "ntb"], lat: -8.5833, lng: 116.1167 },
  { keywords: ["kupang", "nusa tenggara timur", "ntt", "flores"], lat: -10.1772, lng: 123.6070 },
  { keywords: ["pontianak", "kalimantan barat"], lat: -0.0263, lng: 109.3425 },
  { keywords: ["palangkaraya", "kalimantan tengah"], lat: -2.2136, lng: 113.9108 },
  { keywords: ["banjarmasin", "kalimantan selatan"], lat: -3.3186, lng: 114.5944 },
  { keywords: ["samarinda", "balikpapan", "kalimantan timur"], lat: -0.5022, lng: 117.1536 },
  { keywords: ["kalimantan utara", "tarakan"], lat: 3.3274, lng: 117.5785 },
  { keywords: ["manado", "sulawesi utara"], lat: 1.4748, lng: 124.8421 },
  { keywords: ["palu", "sulawesi tengah"], lat: -0.8917, lng: 119.8707 },
  { keywords: ["makassar", "sulawesi selatan"], lat: -5.1477, lng: 119.4327 },
  { keywords: ["kendari", "sulawesi tenggara"], lat: -3.9985, lng: 122.5130 },
  { keywords: ["gorontalo"], lat: 0.5435, lng: 123.0568 },
  { keywords: ["mamuju", "sulawesi barat"], lat: -2.6772, lng: 118.8878 },
  { keywords: ["ambon", "maluku"], lat: -3.6954, lng: 128.1814 },
  { keywords: ["ternate", "maluku utara"], lat: 0.7893, lng: 127.3871 },
  { keywords: ["manokwari", "sorong", "papua barat"], lat: -0.8615, lng: 134.0620 },
  { keywords: ["jayapura", "papua"], lat: -2.5916, lng: 140.6690 },
];

export function resolveRegionCoordinates(input: {
  latitude?: number | null;
  longitude?: number | null;
  village?: string | null;
  district?: string | null;
  regency?: string | null;
  province?: string | null;
}): { lat: number; lng: number } | null {
  if (
    typeof input.latitude === "number" &&
    typeof input.longitude === "number" &&
    !Number.isNaN(input.latitude) &&
    !Number.isNaN(input.longitude)
  ) {
    return { lat: input.latitude, lng: input.longitude };
  }

  const hay = [input.village, input.district, input.regency, input.province]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (!hay) return null;

  for (const entry of REGION_COORDS) {
    if (entry.keywords.some((kw) => hay.includes(kw))) {
      return { lat: entry.lat, lng: entry.lng };
    }
  }

  // Fallback center of Indonesia
  return { lat: -2.5489, lng: 118.0149 };
}

export interface RegionMapCluster {
  regionKey: string;
  label: string;
  lat: number;
  lng: number;
  partnerCount: number;
  farmerCount: number;
  merchantCount: number;
  atRiskCount: number;
  attentionCount: number;
  alertCount: number;
  totalAidValue: number;
  programNames: string[];
}

export interface ClusterableCsrObject {
  latitude?: number | null;
  longitude?: number | null;
  village?: string | null;
  district?: string | null;
  regency?: string | null;
  province?: string | null;
  healthStatus?: string | null;
  aidValue: number;
  objectType: { code: string };
  programs: Array<{ program: { name: string } }>;
  alerts?: Array<{ id: string }>;
}

/**
 * Groups CSR objects into map clusters by district/village + regency,
 * preferring exact geocoded coordinates on each object when available.
 */
export function buildRegionClusters(
  objects: ClusterableCsrObject[]
): RegionMapCluster[] {
  const clusterMap = new Map<string, RegionMapCluster>();

  for (const obj of objects) {
    const coords = resolveRegionCoordinates({
      latitude: obj.latitude,
      longitude: obj.longitude,
      village: obj.village,
      district: obj.district,
      regency: obj.regency,
      province: obj.province,
    });
    if (!coords) continue;

    const label =
      [obj.district || obj.village, obj.regency].filter(Boolean).join(", ") ||
      obj.province ||
      "Lokasi Belum Diisi";
    const key = label.toLowerCase();

    const existing = clusterMap.get(key) ?? {
      regionKey: key,
      label,
      lat: coords.lat,
      lng: coords.lng,
      partnerCount: 0,
      farmerCount: 0,
      merchantCount: 0,
      atRiskCount: 0,
      attentionCount: 0,
      alertCount: 0,
      totalAidValue: 0,
      programNames: [],
    };

    existing.partnerCount += 1;
    if (obj.objectType.code === "PETANI") existing.farmerCount += 1;
    if (obj.objectType.code === "PEDAGANG") existing.merchantCount += 1;
    if (obj.healthStatus === "BERISIKO") existing.atRiskCount += 1;
    if (obj.healthStatus === "PERLU_PERHATIAN") existing.attentionCount += 1;
    existing.alertCount += obj.alerts?.length ?? 0;
    existing.totalAidValue += obj.aidValue;

    for (const p of obj.programs) {
      if (!existing.programNames.includes(p.program.name)) {
        existing.programNames.push(p.program.name);
      }
    }

    clusterMap.set(key, existing);
  }

  return Array.from(clusterMap.values());
}
