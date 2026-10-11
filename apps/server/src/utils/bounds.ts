import { AppError } from "../middlewares/error.middleware.js";

export interface ParsedBounds {
  swLat: number;
  swLng: number;
  neLat: number;
  neLng: number;
  polygon: {
    type: "Polygon";
    coordinates: number[][][];
  };
  boundsArray: [number, number, number, number];
}

export const MAX_SPAN_DEGREES = 20;
export const MAX_VIEWPORT_JOBS = 2000;

export function parseBounds(boundsParam?: string | string[]): ParsedBounds {
  const raw = Array.isArray(boundsParam) ? boundsParam[0] : boundsParam;
  if (!raw || typeof raw !== "string") {
    throw new AppError(400, "Missing bounds parameter. Expected format: bounds=swLat,swLng,neLat,neLng");
  }

  const parts = raw.split(",").map((s) => s.trim());
  if (parts.length !== 4) {
    throw new AppError(
      400,
      `Invalid bounds format: expected 4 values (swLat,swLng,neLat,neLng), received ${parts.length}`
    );
  }

  const [swLat, swLng, neLat, neLng] = parts.map(Number);

  if (
    isNaN(swLat) ||
    isNaN(swLng) ||
    isNaN(neLat) ||
    isNaN(neLng) ||
    !isFinite(swLat) ||
    !isFinite(swLng) ||
    !isFinite(neLat) ||
    !isFinite(neLng)
  ) {
    throw new AppError(400, "Invalid bounds: all coordinates must be finite numeric values");
  }

  if (swLat < -90 || swLat > 90 || neLat < -90 || neLat > 90) {
    throw new AppError(400, "Invalid bounds: latitude must be between -90 and 90 degrees");
  }

  if (swLng < -180 || swLng > 180 || neLng < -180 || neLng > 180) {
    throw new AppError(400, "Invalid bounds: longitude must be between -180 and 180 degrees");
  }

  if (swLat >= neLat) {
    throw new AppError(400, "Invalid bounds: swLat must be strictly less than neLat");
  }

  if (swLng >= neLng) {
    throw new AppError(
      400,
      "Invalid bounds: swLng must be strictly less than neLng (antimeridian crossing is not supported)"
    );
  }

  const latSpan = neLat - swLat;
  const lngSpan = neLng - swLng;
  if (latSpan > MAX_SPAN_DEGREES || lngSpan > MAX_SPAN_DEGREES) {
    throw new AppError(
      400,
      `Invalid bounds: span exceeds maximum allowed of ${MAX_SPAN_DEGREES}° (lat span: ${latSpan.toFixed(
        2
      )}°, lng span: ${lngSpan.toFixed(2)}°)`
    );
  }

  // GeoJSON Polygon coordinates are strictly [longitude, latitude] with closed loop
  const polygon = {
    type: "Polygon" as const,
    coordinates: [
      [
        [swLng, swLat],
        [neLng, swLat],
        [neLng, neLat],
        [swLng, neLat],
        [swLng, swLat],
      ],
    ],
  };

  return {
    swLat,
    swLng,
    neLat,
    neLng,
    polygon,
    boundsArray: [swLat, swLng, neLat, neLng],
  };
}
