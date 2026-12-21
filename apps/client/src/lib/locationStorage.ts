/**
 * locationStorage.ts — Location persistence, permission helpers & neighbourhood presets
 * Ticket: MAP-006 (Location UX: permission, fallback, area search)
 */

export interface StoredLocation {
  lat: number;
  lng: number;
  label: string;
  source: "gps" | "search" | "neighbourhood" | "default";
  timestamp: number;
}

export interface NeighbourhoodHub {
  id: string;
  name: string;
  city: "Pune" | "Mumbai";
  lat: number;
  lng: number;
  description: string;
}

const STORAGE_KEY = "jobnearby_last_location";
const MAX_PERSISTED_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// Keep full-precision coordinates strictly in memory for the current session.
let inMemoryLocation: StoredLocation | null = null;

function roundCoarse(coord: number): number {
  return Math.round(coord * 100) / 100; // ~1.1 km precision for persisted area
}

/**
 * Format coordinates for shareable /explore URLs.
 * Rounds live GPS positions to 2 decimals (~1.1 km) while preserving 4 decimals
 * (~11 m) for explicitly chosen neighborhoods, city hubs, or panned map centers.
 */
export function formatShareUrlCoords(
  center: { lat: number; lng: number },
  userPos: { lat: number; lng: number } | null
): { lat: string; lng: string } {
  const isLiveGps =
    userPos !== null &&
    Math.abs(center.lat - userPos.lat) < 0.0001 &&
    Math.abs(center.lng - userPos.lng) < 0.0001;
  const precision = isLiveGps ? 2 : 4;
  return {
    lat: center.lat.toFixed(precision),
    lng: center.lng.toFixed(precision),
  };
}

export const DEFAULT_FALLBACK_LOCATION: StoredLocation = {
  lat: 18.5204,
  lng: 73.8567,
  label: "Pune Central",
  source: "default",
  timestamp: 0,
};

export const POPULAR_NEIGHBOURHOODS: NeighbourhoodHub[] = [
  // Pune Hubs
  {
    id: "pune-central",
    name: "Pune Central / Shivajinagar",
    city: "Pune",
    lat: 18.5314,
    lng: 73.8446,
    description: "FC Road, JM Road, Shivajinagar",
  },
  {
    id: "pune-kothrud",
    name: "Kothrud & Karve Nagar",
    city: "Pune",
    lat: 18.5074,
    lng: 73.8077,
    description: "Paud Rd, MIT College, Vanaz",
  },
  {
    id: "pune-hinjewadi",
    name: "Hinjewadi IT Park",
    city: "Pune",
    lat: 18.5913,
    lng: 73.7389,
    description: "Phase 1, 2 & 3, Wakad",
  },
  {
    id: "pune-viman-nagar",
    name: "Viman Nagar & Kharadi",
    city: "Pune",
    lat: 18.5679,
    lng: 73.9143,
    description: "Phoenix Marketcity, EON Free Zone",
  },
  {
    id: "pune-baner",
    name: "Baner & Balewadi",
    city: "Pune",
    lat: 18.559,
    lng: 73.7868,
    description: "High Street, Balewadi Stadium",
  },
  {
    id: "pune-hadapsar",
    name: "Hadapsar & Magarpatta",
    city: "Pune",
    lat: 18.5089,
    lng: 73.926,
    description: "Cybercity, Amanora Town",
  },
  {
    id: "pune-swargate",
    name: "Swargate & Camp",
    city: "Pune",
    lat: 18.5018,
    lng: 73.8636,
    description: "MG Road, Pune Station, Swargate",
  },
  // Mumbai Hubs
  {
    id: "mum-andheri",
    name: "Andheri (East & West)",
    city: "Mumbai",
    lat: 19.1136,
    lng: 72.8697,
    description: "MIDC, Lokhandwala, Metro Line 1",
  },
  {
    id: "mum-bandra",
    name: "Bandra & BKC",
    city: "Mumbai",
    lat: 19.0596,
    lng: 72.8295,
    description: "Bandra Kurla Complex, Linking Rd",
  },
  {
    id: "mum-dadar",
    name: "Dadar & Lower Parel",
    city: "Mumbai",
    lat: 19.0178,
    lng: 72.8478,
    description: "High Street Phoenix, Central Hub",
  },
  {
    id: "mum-powai",
    name: "Powai & Kanjurmarg",
    city: "Mumbai",
    lat: 19.1176,
    lng: 72.906,
    description: "Hiranandani Gardens, IIT Bombay",
  },
  {
    id: "mum-thane",
    name: "Thane West",
    city: "Mumbai",
    lat: 19.2183,
    lng: 72.9781,
    description: "Ghodbunder Rd, Viviana Mall",
  },
  {
    id: "mum-vashi",
    name: "Navi Mumbai (Vashi)",
    city: "Mumbai",
    lat: 19.077,
    lng: 72.9986,
    description: "Sector 17, Inorbit Mall, APMC Market",
  },
];

/**
 * Retrieve the remembered location (in-memory exact session value first,
 * otherwise coarse ~1.1 km persisted area from localStorage if not expired).
 * Returns null if not stored, expired, or corrupt.
 */
export function getLastLocation(): StoredLocation | null {
  if (inMemoryLocation) {
    return inMemoryLocation;
  }
  if (typeof window === "undefined" || !window.localStorage) {
    return null;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLocation>;
    if (
      typeof parsed?.lat === "number" &&
      !isNaN(parsed.lat) &&
      typeof parsed?.lng === "number" &&
      !isNaN(parsed.lng)
    ) {
      const ts = typeof parsed.timestamp === "number" ? parsed.timestamp : 0;
      if (ts > 0 && Date.now() - ts > MAX_PERSISTED_AGE_MS) {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {}
        return null;
      }
      return {
        lat: roundCoarse(parsed.lat),
        lng: roundCoarse(parsed.lng),
        label: parsed.label || "Saved Location",
        source: parsed.source || "search",
        timestamp: ts || Date.now(),
      };
    }
  } catch {
    // Malformed JSON; clear key
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  }
  return null;
}

/**
 * Save exact location only in memory for the current session, and persist only
 * a coarse (~1.1 km) rounded area + label to localStorage with a 7-day TTL.
 */
export function saveLastLocation(
  loc: Omit<StoredLocation, "timestamp"> & { timestamp?: number }
): void {
  const timestamp = loc.timestamp ?? Date.now();
  inMemoryLocation = {
    lat: loc.lat,
    lng: loc.lng,
    label: loc.label || "Last Searched Area",
    source: loc.source,
    timestamp,
  };
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    const coarseData: StoredLocation = {
      lat: roundCoarse(loc.lat),
      lng: roundCoarse(loc.lng),
      label: loc.label || "Last Searched Area",
      source: loc.source,
      timestamp,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(coarseData));
  } catch {}
}

/**
 * Clear the remembered location from both memory and localStorage.
 */
export function clearLastLocation(): void {
  inMemoryLocation = null;
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {}
}

/**
 * Non-intrusively queries the browser permissions API for geolocation status.
 * Returns: 'granted' | 'prompt' | 'denied' | null (if unsupported).
 * Never triggers a browser popup!
 */
export async function checkGeolocationPermission(): Promise<PermissionState | null> {
  if (
    typeof navigator === "undefined" ||
    !navigator.permissions ||
    !navigator.permissions.query
  ) {
    return null;
  }
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status.state;
  } catch {
    return null;
  }
}
