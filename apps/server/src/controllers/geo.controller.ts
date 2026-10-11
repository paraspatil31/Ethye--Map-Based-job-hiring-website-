import { type Request, type Response, type NextFunction } from "express";

interface GeoCacheEntry {
  data: unknown;
  expiresAt: number;
}

const geoCache = new Map<string, GeoCacheEntry>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export async function geocodeLocation(
  query: string
): Promise<{ lat: number; lng: number; displayName: string } | null> {
  const cacheKey = `search:${query.toLowerCase().trim()}`;
  const cached = geoCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data as { lat: number; lng: number; displayName: string };
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
      query.trim()
    )}&limit=1`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "JobNearby/1.0 (https://jobnearby.local)",
        "Accept-Language": "en",
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) return null;

    const data = (await res.json()) as Array<{
      lat: string;
      lon: string;
      display_name: string;
    }>;

    if (!data.length || !data[0]) return null;

    const result = {
      lat: parseFloat(data[0].lat),
      lng: parseFloat(data[0].lon),
      displayName: data[0].display_name,
    };

    geoCache.set(cacheKey, { data: result, expiresAt: Date.now() + CACHE_TTL_MS });
    return result;
  } catch {
    return null;
  }
}

export async function reverseGeocodeLocation(
  lat: number,
  lng: number
): Promise<{ displayName: string; city?: string } | null> {
  const cacheKey = `rev:${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = geoCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data as { displayName: string; city?: string };
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "JobNearby/1.0 (https://jobnearby.local)",
        "Accept-Language": "en",
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) return null;

    const data = (await res.json()) as {
      display_name?: string;
      address?: {
        city?: string;
        town?: string;
        suburb?: string;
        state?: string;
      };
    };

    const displayName = data.display_name ?? "";
    const city =
      data.address?.city ||
      data.address?.town ||
      data.address?.suburb ||
      data.address?.state;

    const result = { displayName, city };
    geoCache.set(cacheKey, { data: result, expiresAt: Date.now() + CACHE_TTL_MS });
    return result;
  } catch {
    return null;
  }
}

export async function searchGeo(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const q = req.query["q"] as string | undefined;
    if (!q || !q.trim()) {
      res.json({ results: [] });
      return;
    }

    const result = await geocodeLocation(q);
    res.json({ results: result ? [result] : [] });
  } catch (err) {
    next(err);
  }
}

export async function reverseGeo(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { lat, lng } = req.query as Record<string, string>;
    const latitude = parseFloat(lat);
    const longitude = parseFloat(lng);

    if (isNaN(latitude) || isNaN(longitude)) {
      res.status(400).json({ error: "lat and lng must be valid numbers" });
      return;
    }

    const result = await reverseGeocodeLocation(latitude, longitude);
    res.json(result ?? { displayName: "" });
  } catch (err) {
    next(err);
  }
}
