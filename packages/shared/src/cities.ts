export interface CityConfig {
  slug: "navi_mumbai" | "pune" | "thane" | "mumbai";
  name: string;
  state: string;
  lat: number;
  lng: number;
  defaultRadiusKm: number;
  enabled: boolean;
  safetyNote: string;
}

export const CITY_SLUGS = ["navi_mumbai", "pune", "thane", "mumbai"] as const;
export type CitySlug = (typeof CITY_SLUGS)[number];

export const SUPPORTED_CITIES: Record<CitySlug, CityConfig> = {
  navi_mumbai: {
    slug: "navi_mumbai",
    name: "Navi Mumbai",
    state: "Maharashtra",
    lat: 19.033,
    lng: 73.0297,
    defaultRadiusKm: 15,
    enabled: true,
    safetyNote:
      "Only verified employers appear in cross-city listings. Never pay registration, training, or travel deposit fees.",
  },
  pune: {
    slug: "pune",
    name: "Pune",
    state: "Maharashtra",
    lat: 18.5204,
    lng: 73.8567,
    defaultRadiusKm: 15,
    enabled: true,
    safetyNote:
      "Only verified employers appear in cross-city listings. Confirm workplace address and pay terms before travelling.",
  },
  thane: {
    slug: "thane",
    name: "Thane",
    state: "Maharashtra",
    lat: 19.2183,
    lng: 72.9781,
    defaultRadiusKm: 15,
    enabled: true,
    safetyNote:
      "Only verified employers appear in cross-city listings. Never share OTPs or pay upfront interview fees.",
  },
  mumbai: {
    slug: "mumbai",
    name: "Mumbai",
    state: "Maharashtra",
    lat: 19.076,
    lng: 72.8777,
    defaultRadiusKm: 15,
    enabled: false,
    safetyNote: "Cross-city hiring for Mumbai is currently staged behind a city rollout flag.",
  },
};

export function getEnabledCities(): CityConfig[] {
  return Object.values(SUPPORTED_CITIES).filter((c) => c.enabled);
}

export function getCityBySlug(slug: string): CityConfig | undefined {
  return SUPPORTED_CITIES[slug as CitySlug];
}
