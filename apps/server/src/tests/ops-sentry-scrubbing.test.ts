import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { ErrorEvent } from "@sentry/node";
import { scrubSentryEvent } from "../lib/sentry.js";

describe("OPS-007: Server Sentry Privacy Scrubbing", () => {
  it("strips tokens, cookies, request bodies, query tokens, PII, and coordinates", () => {
    const rawEvent: ErrorEvent = {
      type: undefined,
      event_id: "test-event-1",
      request: {
        url: "https://api.ethye.com/api/notify/stream?token=secret-jwt-123&lat=18.52&lng=73.85",
        query_string: "token=secret-jwt-123&lat=18.52",
        cookies: { refreshToken: "rt-secret-cookie" },
        data: { password: "my-password-123", email: "user@ethye.com" },
        headers: {
          authorization: "Bearer eyJhbGciOiJIUzI1NiJ9.secret",
          cookie: "refreshToken=rt-secret-cookie",
          "x-admin-reauth": "reauth-secret",
          "user-agent": "Mozilla/5.0",
        },
      },
      user: {
        id: "user_123",
        email: "seeker@ethye.com",
        ip_address: "103.1.2.3",
        username: "seeker1",
      },
      extra: {
        homeLocation: { type: "Point", coordinates: [73.8567, 18.5204] },
        geoLocation: { coordinates: [73.85, 18.52] },
        safeNote: "non-sensitive",
      },
    };

    const scrubbed = scrubSentryEvent(rawEvent);

    assert.equal(scrubbed.request?.cookies, undefined);
    assert.equal(scrubbed.request?.data, undefined);
    assert.equal(
      scrubbed.request?.url,
      "https://api.ethye.com/api/notify/stream?token=[Filtered]&lat=[Filtered]&lng=[Filtered]"
    );
    assert.equal(scrubbed.request?.query_string, "token=[Filtered]&lat=[Filtered]");
    assert.equal(scrubbed.request?.headers?.["authorization"], "[Filtered]");
    assert.equal(scrubbed.request?.headers?.["cookie"], "[Filtered]");
    assert.equal(scrubbed.request?.headers?.["x-admin-reauth"], "[Filtered]");
    assert.equal(scrubbed.request?.headers?.["user-agent"], "Mozilla/5.0");

    assert.equal(scrubbed.user?.id, "user_123");
    assert.equal(scrubbed.user?.email, undefined);
    assert.equal(scrubbed.user?.ip_address, undefined);
    assert.equal(scrubbed.user?.username, undefined);

    assert.equal(scrubbed.extra?.["homeLocation"], "[Filtered]");
    assert.equal(scrubbed.extra?.["geoLocation"], "[Filtered]");
    assert.equal(scrubbed.extra?.["safeNote"], "non-sensitive");
  });
});
