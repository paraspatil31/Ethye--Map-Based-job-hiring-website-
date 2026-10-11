/**
 * Decision D2 Privacy Assertion Helper
 * Employers NEVER see seeker location, area, coordinates, or distance.
 * Recursively scans any payload (JSON object, array, or string) and asserts
 * no seeker location-related keys or [lng, lat] coordinate pairs exist.
 */

const FORBIDDEN_KEYS = new Set([
  "geolocation",
  "coordinates",
  "lat",
  "lng",
  "latitude",
  "longitude",
  "distance",
  "distancem",
  "address",
  "location",
  "homelocation",
  "postalcode",
  "pincode",
]);

export function expectNoSeekerLocation(data: unknown, path = "root"): void {
  if (data === null || data === undefined) return;

  if (typeof data === "number" || typeof data === "boolean") return;

  if (typeof data === "string") {
    // Check for comma-separated coordinate pair e.g. "18.5204, 73.8567"
    if (/\b\d{1,3}\.\d{4,},\s*\d{1,3}\.\d{4,}\b/.test(data)) {
      throw new Error(`[PRIV-001/D2 VIOLATION] Found coordinate string "${data}" at path "${path}"`);
    }
    return;
  }

  if (Array.isArray(data)) {
    // Check if array is a [lng, lat] or [lat, lng] coordinate pair: 2 numbers in valid geographic ranges
    if (
      data.length === 2 &&
      typeof data[0] === "number" &&
      typeof data[1] === "number" &&
      Math.abs(data[0]) <= 180 &&
      Math.abs(data[1]) <= 180 &&
      (Math.abs(data[0]) > 1 || Math.abs(data[1]) > 1) // exclude [0, 0] or [1, 1] integer flags
    ) {
      throw new Error(
        `[PRIV-001/D2 VIOLATION] Found [lng, lat]-shaped coordinate pair [${data[0]}, ${data[1]}] at path "${path}"`
      );
    }

    data.forEach((item, index) => expectNoSeekerLocation(item, `${path}[${index}]`));
    return;
  }

  if (typeof data === "object") {
    for (const [key, val] of Object.entries(data as Record<string, unknown>)) {
      const lowerKey = key.toLowerCase();
      if (FORBIDDEN_KEYS.has(lowerKey)) {
        throw new Error(
          `[PRIV-001/D2 VIOLATION] Payload contains forbidden location key "${key}" at path "${path}.${key}"`
        );
      }
      expectNoSeekerLocation(val, `${path}.${key}`);
    }
  }
}
