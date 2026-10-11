import type { Page } from "@playwright/test";

// 1x1 empty tile in transparent SVG
const TILE_PLACEHOLDER = Buffer.from(
  `<svg width="256" height="256" xmlns="http://www.w3.org/2000/svg"><rect width="256" height="256" fill="#f8fafc"/></svg>`
);

// Cloudflare Turnstile mock script for always-passing or controlled tests
const TURNSTILE_MOCK_SCRIPT = `
window.turnstile = {
  render: function(container, options) {
    var widgetId = "cf_mock_" + Math.random().toString(36).substring(7);
    setTimeout(function() {
      if (window.__TURNSTILE_FAIL__) {
        if (options["error-callback"]) options["error-callback"]("Verification failed");
      } else {
        if (options.callback) options.callback("1x00000000000000000000AA");
      }
    }, 50);
    return widgetId;
  },
  reset: function() {},
  remove: function() {}
};
if (window.onloadTurnstileCallback) window.onloadTurnstileCallback();
`;

// Deterministic geocoding results for known test locations
const GEO_SEARCH_RESPONSES: Record<string, { lat: number; lng: number; displayName: string }> = {
  kothrud: {
    lat: 18.5074,
    lng: 73.8077,
    displayName: "Kothrud, Pune, Maharashtra, 411038, India",
  },
  andheri: {
    lat: 19.1363,
    lng: 72.8277,
    displayName: "Andheri West, Mumbai, Maharashtra, 400058, India",
  },
  baner: {
    lat: 18.5590,
    lng: 73.7868,
    displayName: "Baner, Pune, Maharashtra, 411045, India",
  },
};

export async function setupNetworkGuardsAndStubs(page: Page, allowedOrigins: string[]): Promise<void> {
  // Inject Turnstile mock directly into page before any scripts load
  await page.addInitScript(TURNSTILE_MOCK_SCRIPT);

  // 1. Intercept OpenStreetMap tile requests and return SVG placeholder
  await page.route(/(tile\.openstreetmap\.org|cartocdn\.com)/, (route) => {
    route.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      body: TILE_PLACEHOLDER,
    });
  });

  // 2. Intercept Cloudflare Turnstile script
  await page.route(/challenges\.cloudflare\.com\/turnstile/, (route) => {
    route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: TURNSTILE_MOCK_SCRIPT,
    });
  });

  // 3. Intercept Google Fonts requests to avoid external network requests
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => {
    route.fulfill({
      status: 200,
      contentType: "text/css",
      body: "",
    });
  });

  // 3. Intercept geocoding proxy search requests for deterministic locality lookup
  await page.route(/\/api\/geo\/search\?/, (route) => {
    const url = new URL(route.request().url());
    const q = (url.searchParams.get("q") || "").toLowerCase();

    for (const [key, val] of Object.entries(GEO_SEARCH_RESPONSES)) {
      if (q.includes(key)) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            results: [
              {
                latitude: val.lat,
                longitude: val.lng,
                displayName: val.displayName,
                address: { city: "Pune", state: "Maharashtra", country: "India" },
              },
            ],
          }),
        });
      }
    }

    // Default fallback geocoding result
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        results: [
          {
            latitude: 18.5074,
            longitude: 73.8077,
            displayName: "Kothrud, Pune, Maharashtra, India",
            address: { city: "Pune", state: "Maharashtra", country: "India" },
          },
        ],
      }),
    });
  });

  // 4. Intercept geocoding reverse lookup
  await page.route(/\/api\/geo\/reverse\?/, (route) => {
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        displayName: "Kothrud, Pune, Maharashtra, India",
        address: { city: "Pune", state: "Maharashtra", country: "India" },
      }),
    });
  });

  // 5. External request firewall: Abort any external network traffic
  await page.route("**/*", (route) => {
    const reqUrl = route.request().url();
    // Allow data URLs and blob URLs
    if (reqUrl.startsWith("data:") || reqUrl.startsWith("blob:")) {
      return route.continue();
    }

    const parsed = new URL(reqUrl);
    const isAllowedOrigin = allowedOrigins.some((orig) => {
      try {
        const o = new URL(orig);
        return o.host === parsed.host;
      } catch {
        return false;
      }
    });

    if (
      isAllowedOrigin ||
      parsed.host.includes("openstreetmap.org") ||
      parsed.host.includes("cloudflare.com") ||
      parsed.host === "localhost" ||
      parsed.host === "127.0.0.1"
    ) {
      return route.continue();
    }

    // Violating external request detected
    console.error(`[E2E EXTERNAL NETWORK BLOCKED] Unexpected request to: ${reqUrl}`);
    return route.abort("blockedbyclient");
  });
}
