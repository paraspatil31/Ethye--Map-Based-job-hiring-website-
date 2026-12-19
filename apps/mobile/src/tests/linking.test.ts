import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  parseDeepLink,
  shouldBypassHeroOnLaunch,
  hasSeenHeroInSession,
  markHeroSeenInSession,
  resetHeroSeenForTesting,
} from "../services/linking.js";

describe("MOB-006: Deep Linking & Decision D6 Fresh Launch Rule", () => {
  beforeEach(() => {
    resetHeroSeenForTesting();
  });

  /* ─────────────────────────────────────────────────────────────
   * 1. URL Parsing & Route Extraction
   * ───────────────────────────────────────────────────────────── */
  describe("1. parseDeepLink", () => {
    it("parses custom scheme job detail URL (jobnearby://jobs/:id)", () => {
      const parsed = parseDeepLink("jobnearby://jobs/65f1a2b3c4d5e6f7a8b9c0d1");
      assert.equal(parsed.isDeepLink, true);
      assert.equal(parsed.route, "/jobs/65f1a2b3c4d5e6f7a8b9c0d1");
      assert.equal(parsed.params["id"], "65f1a2b3c4d5e6f7a8b9c0d1");
    });

    it("parses universal link job detail URL (https://jobnearby.app/jobs/:id)", () => {
      const parsed = parseDeepLink("https://jobnearby.app/jobs/job_pune_retail_42");
      assert.equal(parsed.isDeepLink, true);
      assert.equal(parsed.route, "/jobs/job_pune_retail_42");
      assert.equal(parsed.params["id"], "job_pune_retail_42");
    });

    it("parses business profile deep link (jobnearby://businesses/:id)", () => {
      const parsed = parseDeepLink("jobnearby://businesses/cafe_goodluck_pune");
      assert.equal(parsed.isDeepLink, true);
      assert.equal(parsed.route, "/businesses/cafe_goodluck_pune");
      assert.equal(parsed.params["id"], "cafe_goodluck_pune");
    });

    it("parses email verification deep link with token param", () => {
      const parsed = parseDeepLink("jobnearby://verify-email?token=verif_token_abc_123");
      assert.equal(parsed.isDeepLink, true);
      assert.equal(parsed.route, "/verify-email");
      assert.equal(parsed.params["token"], "verif_token_abc_123");
    });

    it("parses password reset deep link with token param", () => {
      const parsed = parseDeepLink("jobnearby://reset-password?token=reset_token_xyz_789");
      assert.equal(parsed.isDeepLink, true);
      assert.equal(parsed.route, "/(auth)/forgot-password");
      assert.equal(parsed.params["token"], "reset_token_xyz_789");
    });

    it("treats root and empty URLs as standard app entry", () => {
      const empty = parseDeepLink(null);
      assert.equal(empty.isDeepLink, false);
      assert.equal(empty.route, "/(tabs)");

      const root = parseDeepLink("jobnearby://");
      assert.equal(root.isDeepLink, false);
      assert.equal(root.route, "/(tabs)");

      const explore = parseDeepLink("https://jobnearby.app/explore");
      assert.equal(explore.isDeepLink, false);
      assert.equal(explore.route, "/(tabs)");
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 2. Decision D6 Launch Rule (Fresh process vs Deep link bypass)
   * ───────────────────────────────────────────────────────────── */
  describe("2. Decision D6: shouldBypassHeroOnLaunch", () => {
    it("bypasses hero when launched with an actionable job deep link", () => {
      const shouldBypass = shouldBypassHeroOnLaunch("jobnearby://jobs/65f1a2b3c4d5e6f7a8b9c0d1");
      assert.equal(shouldBypass, true, "Deep link targeting job detail must bypass hero");
    });

    it("bypasses hero when launched with email verification link", () => {
      const shouldBypass = shouldBypassHeroOnLaunch("jobnearby://verify-email?token=abc");
      assert.equal(shouldBypass, true, "Email verification link must bypass hero");
    });

    it("does NOT bypass hero on cold standard process boot without deep link", () => {
      assert.equal(shouldBypassHeroOnLaunch(null), false);
      assert.equal(shouldBypassHeroOnLaunch(""), false);
      assert.equal(shouldBypassHeroOnLaunch("jobnearby://"), false);
      assert.equal(shouldBypassHeroOnLaunch("https://jobnearby.app/"), false);
    });

    it("manages hero-seen session state", () => {
      assert.equal(hasSeenHeroInSession(), false, "Fresh boot must start with heroSeen = false");
      markHeroSeenInSession();
      assert.equal(hasSeenHeroInSession(), true, "After dismissing hero, heroSeen must be true");
    });
  });
});
