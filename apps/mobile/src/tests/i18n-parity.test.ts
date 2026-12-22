import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const localesDir = path.resolve(__dirname, "../i18n/locales");

function extractPlaceholders(str: string): string[] {
  const matches = str.match(/\{\{([a-zA-Z0-9_]+)\}\}/g);
  if (!matches) return [];
  return matches.map((m) => m.slice(2, -2)).sort();
}

function getKeysDeep(obj: Record<string, unknown>, prefix = ""): string[] {
  let keys: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const fullPath = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      keys = keys.concat(getKeysDeep(value as Record<string, unknown>, fullPath));
    } else {
      keys.push(fullPath);
    }
  }
  return keys;
}

function getValueDeep(obj: Record<string, unknown>, pathStr: string): string | undefined {
  const parts = pathStr.split(".");
  let curr: any = obj;
  for (const p of parts) {
    if (curr == null) return undefined;
    curr = curr[p];
  }
  return typeof curr === "string" ? curr : undefined;
}

describe("MOB-004: i18n Key & Placeholder Parity (en/hi/mr)", () => {
  const enFiles = fs.readdirSync(path.join(localesDir, "en")).filter((f) => f.endsWith(".json"));

  it("has corresponding namespace files in all supported languages", () => {
    assert.ok(enFiles.length > 0, "English locales must exist");
    for (const lang of ["hi", "mr"]) {
      const langDir = path.join(localesDir, lang);
      assert.ok(fs.existsSync(langDir), `Directory for ${lang} must exist`);
      const langFiles = fs.readdirSync(langDir).filter((f) => f.endsWith(".json"));
      for (const file of enFiles) {
        assert.ok(langFiles.includes(file), `Missing namespace file ${file} in ${lang}`);
      }
    }
  });

  for (const file of enFiles) {
    describe(`Namespace: ${file}`, () => {
      const enJson = JSON.parse(fs.readFileSync(path.join(localesDir, "en", file), "utf-8"));
      const hiJson = JSON.parse(fs.readFileSync(path.join(localesDir, "hi", file), "utf-8"));
      const mrJson = JSON.parse(fs.readFileSync(path.join(localesDir, "mr", file), "utf-8"));

      const enKeys = getKeysDeep(enJson);

      it(`verifies all English keys exist in Hindi (${file})`, () => {
        const hiKeys = new Set(getKeysDeep(hiJson));
        const missing = enKeys.filter((k) => !hiKeys.has(k));
        assert.deepEqual(missing, [], `Missing keys in Hindi for ${file}`);
      });

      it(`verifies all English keys exist in Marathi (${file})`, () => {
        const mrKeys = new Set(getKeysDeep(mrJson));
        const missing = enKeys.filter((k) => !mrKeys.has(k));
        assert.deepEqual(missing, [], `Missing keys in Marathi for ${file}`);
      });

      it(`verifies placeholder parity between English, Hindi and Marathi (${file})`, () => {
        for (const key of enKeys) {
          const enVal = getValueDeep(enJson, key);
          const hiVal = getValueDeep(hiJson, key);
          const mrVal = getValueDeep(mrJson, key);

          if (!enVal) continue;

          const enPlaceholders = extractPlaceholders(enVal);
          if (enPlaceholders.length > 0) {
            if (hiVal) {
              const hiPlaceholders = extractPlaceholders(hiVal);
              assert.deepEqual(
                hiPlaceholders,
                enPlaceholders,
                `Placeholder mismatch for ${key} in hi/${file}`
              );
            }
            if (mrVal) {
              const mrPlaceholders = extractPlaceholders(mrVal);
              assert.deepEqual(
                mrPlaceholders,
                enPlaceholders,
                `Placeholder mismatch for ${key} in mr/${file}`
              );
            }
          }
        }
      });
    });
  }
});
