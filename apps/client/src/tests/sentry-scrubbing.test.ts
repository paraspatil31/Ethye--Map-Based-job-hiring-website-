import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { ErrorEvent } from "@sentry/react";
import { scrubClientSentryEvent } from "../lib/sentry.js";

describe("OPS-007: Client Sentry Privacy Scrubbing", () => {
  it("strips tokens, cookies, request bodies, query tokens, and coordinates", () => {
    const rawEvent: ErrorEvent = {
      type: undefined,
      event_id: "client-event-1",
      request: {
        url: "https://ethye.com/explore?lat=18.5074&lng=73.8077&token=abc123",
        cookies: { refreshToken: "rt-123" },
        data: { password: "secret" },
        headers: { authorization: "Bearer secret" },
      },
      user: {
        id: "u1",
        email: "user@ethye.com",
        ip_address: "1.2.3.4",
      },
      breadcrumbs: [
        {
          category: "fetch",
          message: "GET /api/jobs/nearby?lat=18.52&lng=73.85",
          data: { url: "https://api.ethye.com/api/notify/stream?token=xyz" },
        },
      ],
    };

    const scrubbed = scrubClientSentryEvent(rawEvent);

    assert.equal(scrubbed.request?.cookies, undefined);
    assert.equal(scrubbed.request?.data, undefined);
    assert.equal(
      scrubbed.request?.url,
      "https://ethye.com/explore?lat=[Filtered]&lng=[Filtered]&token=[Filtered]"
    );
    assert.equal(scrubbed.request?.headers?.["authorization"], "[Filtered]");
    assert.equal(scrubbed.user?.email, undefined);
    assert.equal(scrubbed.user?.ip_address, undefined);
    assert.equal(
      scrubbed.breadcrumbs?.[0]?.message,
      "GET /api/jobs/nearby?lat=[Filtered]&lng=[Filtered]"
    );
    assert.equal(
      scrubbed.breadcrumbs?.[0]?.data?.["url"],
      "https://api.ethye.com/api/notify/stream?token=[Filtered]"
    );
  });
});
