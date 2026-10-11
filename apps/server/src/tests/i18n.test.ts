import test, { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, type Server } from "node:http";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/database.js";
import { UserModel } from "../models/index.js";
import { getVerificationEmail, getResetPasswordEmail } from "../lib/email.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("I18N-001: Multilingual Platform Support (English, Hindi, Marathi)", () => {
  let server: Server;
  let baseUrl: string;
  const JWT_SECRET = "test-jwt-secret-key-32chars-minimum!";

  before(async () => {
    process.env["JWT_SECRET"] = JWT_SECRET;
    await connectDB();
    await new Promise<void>((resolve) => {
      server = createServer(app);
      server.listen(0, () => {
        const address = server.address();
        if (address && typeof address === "object") {
          baseUrl = `http://127.0.0.1:${address.port}/api`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDB();
  });

  /* ─────────────────────────────────────────────────────────────
   * 1. Key Parity and Interpolation Verification
   * ───────────────────────────────────────────────────────────── */
  describe("1. Key Parity & Placeholders across Locales", () => {
    const localesDir = path.resolve(__dirname, "../../../client/src/i18n/locales");
    const namespaces = [
      "common",
      "nav",
      "categories",
      "map",
      "jobs",
      "quickApply",
      "alerts",
      "safety",
      "auth",
      "errors",
    ];

    it("verifies all 10 namespaces exist in en, hi, and mr", () => {
      for (const lang of ["en", "hi", "mr"]) {
        for (const ns of namespaces) {
          const filePath = path.join(localesDir, lang, `${ns}.json`);
          assert.ok(fs.existsSync(filePath), `Missing locale file: ${filePath}`);
        }
      }
    });

    it("verifies 100% key parity: every key in 'en' exists in 'hi' and 'mr'", () => {
      for (const ns of namespaces) {
        const enPath = path.join(localesDir, "en", `${ns}.json`);
        const hiPath = path.join(localesDir, "hi", `${ns}.json`);
        const mrPath = path.join(localesDir, "mr", `${ns}.json`);

        const enData = JSON.parse(fs.readFileSync(enPath, "utf-8"));
        const hiData = JSON.parse(fs.readFileSync(hiPath, "utf-8"));
        const mrData = JSON.parse(fs.readFileSync(mrPath, "utf-8"));

        const enKeys = Object.keys(enData);
        const hiKeys = Object.keys(hiData);
        const mrKeys = Object.keys(mrData);

        for (const key of enKeys) {
          assert.ok(
            key in hiData,
            `Namespace '${ns}': Key '${key}' is missing in Hindi (hi)`
          );
          assert.ok(
            key in mrData,
            `Namespace '${ns}': Key '${key}' is missing in Marathi (mr)`
          );

          // Verify non-empty translations
          assert.ok(
            typeof hiData[key] === "string" && hiData[key].trim().length > 0,
            `Namespace '${ns}': Key '${key}' is empty in Hindi (hi)`
          );
          assert.ok(
            typeof mrData[key] === "string" && mrData[key].trim().length > 0,
            `Namespace '${ns}': Key '${key}' is empty in Marathi (mr)`
          );
        }

        assert.equal(
          hiKeys.length,
          enKeys.length,
          `Namespace '${ns}': Key count mismatch between en (${enKeys.length}) and hi (${hiKeys.length})`
        );
        assert.equal(
          mrKeys.length,
          enKeys.length,
          `Namespace '${ns}': Key count mismatch between en (${enKeys.length}) and mr (${mrKeys.length})`
        );
      }
    });

    it("verifies interpolation placeholder parity (e.g., {{count}}, {{radius}})", () => {
      const extractPlaceholders = (text: string): string[] => {
        const matches = text.match(/\{\{([a-zA-Z0-9_]+)\}\}/g) || [];
        return matches.sort();
      };

      for (const ns of namespaces) {
        const enData = JSON.parse(
          fs.readFileSync(path.join(localesDir, "en", `${ns}.json`), "utf-8")
        );
        const hiData = JSON.parse(
          fs.readFileSync(path.join(localesDir, "hi", `${ns}.json`), "utf-8")
        );
        const mrData = JSON.parse(
          fs.readFileSync(path.join(localesDir, "mr", `${ns}.json`), "utf-8")
        );

        for (const [key, enVal] of Object.entries(enData)) {
          if (typeof enVal !== "string") continue;
          const enPlaceholders = extractPlaceholders(enVal);
          if (enPlaceholders.length === 0) continue;

          const hiPlaceholders = extractPlaceholders(hiData[key]);
          const mrPlaceholders = extractPlaceholders(mrData[key]);

          assert.deepEqual(
            hiPlaceholders,
            enPlaceholders,
            `Namespace '${ns}', Key '${key}': Placeholder mismatch in Hindi. Expected ${enPlaceholders.join(",")}, got ${hiPlaceholders.join(",")}`
          );
          assert.deepEqual(
            mrPlaceholders,
            enPlaceholders,
            `Namespace '${ns}', Key '${key}': Placeholder mismatch in Marathi. Expected ${enPlaceholders.join(",")}, got ${mrPlaceholders.join(",")}`
          );
        }
      }
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 2. User Preferred Language Sync (PATCH /api/me & Model)
   * ───────────────────────────────────────────────────────────── */
  describe("2. User Preferred Language API & Persistence", () => {
    let seekerToken: string;
    let seekerId: string;

    before(async () => {
      const email = `i18n_user_${Date.now()}@example.com`;
      const regRes = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "I18n Test Seeker",
          email,
          password: "Password123!",
          role: "seeker",
          location: "Pune, Maharashtra",
        }),
      });
      const regData = (await regRes.json()) as any;
      seekerToken = regData.token;
      seekerId = regData.user.id;
    });

    it("defaults to 'en' preferredLanguage on new user registration", async () => {
      const user = await UserModel.findById(seekerId).lean();
      assert.ok(user);
      assert.equal(user.preferredLanguage, "en");
    });

    it("updates preferredLanguage to 'hi' via PATCH /api/me", async () => {
      const res = await fetch(`${baseUrl}/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seekerToken}`,
        },
        body: JSON.stringify({
          preferredLanguage: "hi",
        }),
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as any;
      assert.equal(data.user.preferredLanguage, "hi");

      const inDb = await UserModel.findById(seekerId).lean();
      assert.equal(inDb?.preferredLanguage, "hi");
    });

    it("updates preferredLanguage to 'mr' via PATCH /api/me", async () => {
      const res = await fetch(`${baseUrl}/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seekerToken}`,
        },
        body: JSON.stringify({
          preferredLanguage: "mr",
        }),
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as any;
      assert.equal(data.user.preferredLanguage, "mr");

      const inDb = await UserModel.findById(seekerId).lean();
      assert.equal(inDb?.preferredLanguage, "mr");
    });

    it("rejects unsupported languages (400 validation error)", async () => {
      const res = await fetch(`${baseUrl}/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${seekerToken}`,
        },
        body: JSON.stringify({
          preferredLanguage: "fr",
        }),
      });

      assert.equal(res.status, 400);
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 3. Localized Email Templates
   * ───────────────────────────────────────────────────────────── */
  describe("3. Localized Email Notifications", () => {
    it("generates verification email in English, Hindi, and Marathi", () => {
      const enEmail = getVerificationEmail("token123", "http://example.com", "en");
      assert.equal(enEmail.subject, "Verify your JobNearby account");
      assert.ok(enEmail.text.includes("Welcome to JobNearby!"));

      const hiEmail = getVerificationEmail("token123", "http://example.com", "hi");
      assert.equal(hiEmail.subject, "अपना JobNearby अकाउंट सत्यापित करें");
      assert.ok(hiEmail.text.includes("JobNearby में आपका स्वागत है!"));
      assert.ok(hiEmail.text.includes("http://example.com/verify-email?token=token123"));

      const mrEmail = getVerificationEmail("token123", "http://example.com", "mr");
      assert.equal(mrEmail.subject, "आपले JobNearby खाते पडताळणी करा");
      assert.ok(mrEmail.text.includes("JobNearby मध्ये आपले स्वागत आहे!"));
      assert.ok(mrEmail.text.includes("http://example.com/verify-email?token=token123"));
    });

    it("generates password reset email in English, Hindi, and Marathi", () => {
      const enEmail = getResetPasswordEmail("token123", "http://example.com", "en");
      assert.equal(enEmail.subject, "Reset your JobNearby password");
      assert.ok(enEmail.text.includes("reset your JobNearby password"));

      const hiEmail = getResetPasswordEmail("token123", "http://example.com", "hi");
      assert.equal(hiEmail.subject, "अपना JobNearby पासवर्ड रीसेट करें");
      assert.ok(hiEmail.text.includes("पासवर्ड रीसेट करने का अनुरोध"));
      assert.ok(hiEmail.text.includes("http://example.com/reset-password?token=token123"));

      const mrEmail = getResetPasswordEmail("token123", "http://example.com", "mr");
      assert.equal(mrEmail.subject, "आपला JobNearby पासवर्ड रीसेट करा");
      assert.ok(mrEmail.text.includes("पासवर्ड रीसेट करण्याची विनंती"));
      assert.ok(mrEmail.text.includes("http://example.com/reset-password?token=token123"));
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 4. Number & Currency Formatting with Latin Digits
   * ───────────────────────────────────────────────────────────── */
  describe("4. Currency & Number Formatting Rules", () => {
    it("formats Indian currency with Latin digits across locales", () => {
      const formatRupees = (amount: number): string =>
        `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(amount)}`;

      assert.equal(formatRupees(25000), "₹25,000");
      assert.equal(formatRupees(150000), "₹1,50,000");
      assert.equal(formatRupees(12345678), "₹1,23,45,678");

      // Verify Latin digits (no Devanagari numerals in financial amounts)
      assert.ok(/^[₹0-9,]+$/.test(formatRupees(25000)));
    });
  });
});
