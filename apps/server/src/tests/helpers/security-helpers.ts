import assert from "node:assert/strict";

/**
 * Forbidden keys that must never appear in customer data responses.
 */
export const FORBIDDEN_SENSITIVE_KEYS = [
  "password",
  "passwordhash",
  "tokenhash",
  "verificationtoken",
  "resetpasswordtoken",
  "resettoken",
  "filekey",
  "refreshtoken",
  "tokenversion",
] as const;

export const FORBIDDEN_SEEKER_GEO_KEYS = [
  "geolocation",
  "coordinates",
] as const;

/**
 * Recursively inspects any JSON response object and throws an assertion error
 * if any forbidden sensitive key is found.
 */
export function expectNoSensitiveKeys(
  data: unknown,
  forbiddenList: readonly string[] = FORBIDDEN_SENSITIVE_KEYS,
  path = ""
): void {
  if (data === null || data === undefined) return;

  if (Array.isArray(data)) {
    data.forEach((item, idx) => expectNoSensitiveKeys(item, forbiddenList, `${path}[${idx}]`));
    return;
  }

  if (typeof data === "object") {
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      const lowerKey = key.toLowerCase();
      for (const forbidden of forbiddenList) {
        if (lowerKey === forbidden || lowerKey.includes(forbidden)) {
          // Allow harmless exceptions like 'token' in token types or message text
          if (key === "type" || key === "message" || key === "title") continue;
          assert.fail(`Sensitive key "${key}" detected at path "${path}.${key}" in response payload!`);
        }
      }
      expectNoSensitiveKeys(value, forbiddenList, `${path}.${key}`);
    }
  }
}
