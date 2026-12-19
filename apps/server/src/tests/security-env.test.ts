import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { validateEnv } from "../config/env.js";

describe("SEC-006 Workstream 1: Environment & Secret Hardening", () => {
  it("passes validation with standard valid test environment", () => {
    const validTestEnv = {
      NODE_ENV: "test",
      JWT_SECRET: "this-is-a-secure-development-jwt-secret-key-32-chars-long",
      MONGODB_URI: "mongodb://127.0.0.1:27017/jobnearby_test",
    };
    const validated = validateEnv(validTestEnv);
    assert.equal(validated.NODE_ENV, "test");
  });

  it("fails startup in production if JWT_SECRET is missing", () => {
    const invalidProdEnv = {
      NODE_ENV: "production",
      MONGODB_URI: "mongodb://mongo:27017/prod",
    };
    assert.throws(
      () => validateEnv(invalidProdEnv),
      /JWT_SECRET/
    );
  });

  it("fails startup in production if JWT_SECRET is shorter than 32 characters", () => {
    const invalidProdEnv = {
      NODE_ENV: "production",
      JWT_SECRET: "too-short",
      MONGODB_URI: "mongodb://mongo:27017/prod",
    };
    assert.throws(
      () => validateEnv(invalidProdEnv),
      /32 characters/
    );
  });

  it("fails startup in production if JWT_SECRET uses known insecure placeholders", () => {
    const invalidProdEnv = {
      NODE_ENV: "production",
      JWT_SECRET: "changeme-placeholder-secret-needs-to-be-32-chars",
      MONGODB_URI: "mongodb://mongo:27017/prod",
    };
    assert.throws(
      () => validateEnv(invalidProdEnv),
      /placeholder/
    );
  });

  it("fails startup in production if E2E_MODE=true", () => {
    const invalidProdEnv = {
      NODE_ENV: "production",
      JWT_SECRET: "a-very-strong-production-jwt-secret-at-least-32-chars-long",
      MONGODB_URI: "mongodb://mongo:27017/prod",
      E2E_MODE: "true",
    };
    assert.throws(
      () => validateEnv(invalidProdEnv),
      /E2E_MODE must NOT be enabled in production/
    );
  });

  it("fails startup if server-only secrets are prefixed with VITE_", () => {
    const leakyEnv = {
      NODE_ENV: "test",
      JWT_SECRET: "this-is-a-secure-development-jwt-secret-key-32-chars-long",
      MONGODB_URI: "mongodb://127.0.0.1:27017/jobnearby_test",
      VITE_JWT_SECRET: "leaked-secret",
    };
    assert.throws(
      () => validateEnv(leakyEnv),
      /VITE_JWT_SECRET.*must NOT be prefixed with VITE_/
    );
  });

  it("validates TOTP_ENCRYPTION_KEY length and rejects placeholders in production", () => {
    assert.throws(
      () =>
        validateEnv({
          NODE_ENV: "production",
          JWT_SECRET: "a-very-strong-production-jwt-secret-at-least-32-chars-long",
          TOTP_ENCRYPTION_KEY: "changeme-placeholder-totp-key-32-characters-long",
          MONGODB_URI: "mongodb://mongo:27017/prod",
        }),
      /TOTP_ENCRYPTION_KEY.*placeholder/
    );

    const ok = validateEnv({
      NODE_ENV: "production",
      JWT_SECRET: "a-very-strong-production-jwt-secret-at-least-32-chars-long",
      TOTP_ENCRYPTION_KEY: "a-separate-32-char-plus-totp-encryption-key-prod",
      MONGODB_URI: "mongodb://mongo:27017/prod",
    });
    assert.equal(ok.TOTP_ENCRYPTION_KEY, "a-separate-32-char-plus-totp-encryption-key-prod");
  });
});
