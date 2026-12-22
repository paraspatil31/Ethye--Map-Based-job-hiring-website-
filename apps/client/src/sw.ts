/// <reference lib="webworker" />
declare const self: ServiceWorkerGlobalScope;

import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from "workbox-precaching";
import { registerRoute, NavigationRoute, Route } from "workbox-routing";
import { CacheFirst, NetworkFirst, StaleWhileRevalidate, NetworkOnly } from "workbox-strategies";
import { ExpirationPlugin } from "workbox-expiration";
import { CacheableResponsePlugin } from "workbox-cacheable-response";

// ============================================================================
// 1. Kill Switch Mechanism (Section 4.3)
// ============================================================================
// If SW_KILL is set to true at build time, immediately unregister and clear all caches
if (import.meta.env.VITE_SW_KILL === "true") {
  self.addEventListener("install", () => {
    void self.skipWaiting();
  });
  self.addEventListener("activate", (event) => {
    event.waitUntil(
      (async () => {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
        const registration = await self.registration.unregister();
        console.warn("[PWA SW] Kill switch active: unregistered and caches purged.", registration);
      })()
    );
  });
} else {
  // ============================================================================
  // 2. Precache & Navigation Fallback (Section 4.1)
  // ============================================================================
  // Precache shell and critical assets injected by VitePWA
  precacheAndRoute(self.__WB_MANIFEST || []);
  cleanupOutdatedCaches();

  // Navigation route to index.html with strict API denylist
  const navigationHandler = createHandlerBoundToURL("/index.html");
  const navigationRoute = new NavigationRoute(navigationHandler, {
    denylist: [/^\/api\//, /^\/healthz/, /^\/sitemap/],
  });
  registerRoute(navigationRoute);

  // ============================================================================
  // 3. Strict NetworkOnly for Private & Live Endpoints (Section 2 & 4.2)
  // ============================================================================
  // NEVER cache private, live, or user-specific data under any circumstances
  const privateEndpointsRegex = /^\/api\/(auth|me|applications|notifications|saved-jobs|job-alerts|storage)(\/.*)?$/;
  registerRoute(
    ({ url, request }) => request.method !== "GET" || privateEndpointsRegex.test(url.pathname),
    new NetworkOnly()
  );

  // ============================================================================
  // 4. Runtime Caching for Public GET Endpoints
  // ============================================================================

  // A. Self-hosted Fonts (Devanagari, Inter) & Immutable Assets (CacheFirst)
  registerRoute(
    ({ request, url }) =>
      request.destination === "font" ||
      url.pathname.endsWith(".woff2") ||
      url.pathname.endsWith(".woff") ||
      url.pathname.endsWith(".ttf"),
    new CacheFirst({
      cacheName: "fonts-cache-v1",
      plugins: [
        new CacheableResponsePlugin({ statuses: [0, 200] }),
        new ExpirationPlugin({
          maxEntries: 30,
          maxAgeSeconds: 365 * 24 * 60 * 60, // 1 year
          purgeOnQuotaError: true,
        }),
      ],
    })
  );

  // A2. Runtime-loaded Locale Chunks (CacheFirst with 30-day expiration)
  registerRoute(
    ({ url }) => url.pathname.includes("/assets/locales/"),
    new CacheFirst({
      cacheName: "locales-cache-v1",
      plugins: [
        new CacheableResponsePlugin({ statuses: [0, 200] }),
        new ExpirationPlugin({
          maxEntries: 50,
          maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
          purgeOnQuotaError: true,
        }),
      ],
    })
  );

  // B. Images and SVGs (StaleWhileRevalidate)
  registerRoute(
    ({ request, url }) =>
      request.destination === "image" ||
      url.pathname.endsWith(".svg") ||
      url.pathname.endsWith(".png") ||
      url.pathname.endsWith(".jpg") ||
      url.pathname.endsWith(".webp"),
    new StaleWhileRevalidate({
      cacheName: "images-cache-v1",
      plugins: [
        new CacheableResponsePlugin({ statuses: [0, 200] }),
        new ExpirationPlugin({
          maxEntries: 60,
          maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
          purgeOnQuotaError: true,
        }),
      ],
    })
  );

  // C. Map Tiles (CacheFirst — only tiles explicitly viewed, compliant with OSM policy)
  registerRoute(
    ({ url }) =>
      url.hostname === "tile.openstreetmap.org" ||
      url.hostname.endsWith(".tile.openstreetmap.org") ||
      url.hostname === "cartocdn.com" ||
      url.hostname.endsWith(".cartocdn.com"),
    new CacheFirst({
      cacheName: "map-tiles-cache-v1",
      plugins: [
        new CacheableResponsePlugin({ statuses: [0, 200] }),
        new ExpirationPlugin({
          maxEntries: 150,
          maxAgeSeconds: 7 * 24 * 60 * 60, // 7 days
          purgeOnQuotaError: true,
        }),
      ],
    })
  );

  // D. Geocoding Search & Reverse Proxy (StaleWhileRevalidate)
  registerRoute(
    ({ url }) => url.pathname === "/api/geo/search" || url.pathname === "/api/geo/reverse",
    new StaleWhileRevalidate({
      cacheName: "geo-cache-v1",
      plugins: [
        new CacheableResponsePlugin({ statuses: [200] }),
        new ExpirationPlugin({
          maxEntries: 50,
          maxAgeSeconds: 7 * 24 * 60 * 60, // 7 days
          purgeOnQuotaError: true,
        }),
      ],
    })
  );

  // Helper to normalize nearby job query params (round coordinates to 2 decimals)
  function getNormalizedNearbyRequest(request: Request): Request {
    try {
      const url = new URL(request.url);
      const lat = url.searchParams.get("lat");
      const lng = url.searchParams.get("lng");
      if (lat && lng) {
        url.searchParams.set("lat", Number(lat).toFixed(2));
        url.searchParams.set("lng", Number(lng).toFixed(2));
      }
      return new Request(url.toString(), { headers: request.headers });
    } catch {
      return request;
    }
  }

  // E. Nearby Jobs (NetworkFirst with 5s timeout & normalized cache key)
  const nearbyStrategy = new NetworkFirst({
    cacheName: "nearby-jobs-cache-v1",
    networkTimeoutSeconds: 5,
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({
        maxEntries: 20,
        maxAgeSeconds: 12 * 60 * 60, // 12 hours
        purgeOnQuotaError: true,
      }),
    ],
  });

  registerRoute(
    ({ url, request }) => url.pathname === "/api/jobs/nearby" && request.method === "GET",
    async ({ event, request }) => {
      const normalizedReq = getNormalizedNearbyRequest(request);
      return nearbyStrategy.handle({ event, request: normalizedReq });
    }
  );

  // F. Public Single Job Detail (/api/jobs/:id) (StaleWhileRevalidate)
  registerRoute(
    ({ url, request }) =>
      /^\/api\/jobs\/[a-f0-9]{24}$/.test(url.pathname) && request.method === "GET",
    new StaleWhileRevalidate({
      cacheName: "public-job-detail-cache-v1",
      plugins: [
        new CacheableResponsePlugin({ statuses: [200] }),
        new ExpirationPlugin({
          maxEntries: 50,
          maxAgeSeconds: 24 * 60 * 60, // 24 hours
          purgeOnQuotaError: true,
        }),
      ],
    })
  );

  // G. Public Business Showcase (/api/businesses/:id) (StaleWhileRevalidate)
  registerRoute(
    ({ url, request }) =>
      /^\/api\/businesses\/[a-f0-9]{24}$/.test(url.pathname) && request.method === "GET",
    new StaleWhileRevalidate({
      cacheName: "public-business-detail-cache-v1",
      plugins: [
        new CacheableResponsePlugin({ statuses: [200] }),
        new ExpirationPlugin({
          maxEntries: 30,
          maxAgeSeconds: 48 * 60 * 60, // 48 hours
          purgeOnQuotaError: true,
        }),
      ],
    })
  );

  // ============================================================================
  // 5. Lifecycle & Cache Maintenance (Section 4.3 & 4.4)
  // ============================================================================
  self.addEventListener("message", (event) => {
    if (!event.data) return;

    // A. Skip waiting when user accepts update prompt
    if (event.data.type === "SKIP_WAITING") {
      void self.skipWaiting();
    }

    // B. Clear location-bearing & public caches on logout
    if (event.data.type === "CLEAR_APP_CACHES") {
      event.waitUntil(
        (async () => {
          const cacheNamesToPurge = [
            "nearby-jobs-cache-v1",
            "geo-cache-v1",
            "map-tiles-cache-v1",
            "public-job-detail-cache-v1",
            "public-business-detail-cache-v1",
          ];
          await Promise.all(cacheNamesToPurge.map((name) => caches.delete(name)));
          console.info("[PWA SW] Cleared location & query caches on logout.");
        })()
      );
    }
  });

  // Activate event: claim clients immediately when new service worker takes over
  self.addEventListener("activate", (event) => {
    event.waitUntil(self.clients.claim());
  });

  // ============================================================================
  // 6. Push Notification Placeholders (NOTIF-002 Readiness - Section 4.5)
  // ============================================================================
  self.addEventListener("push", (event) => {
    // Additive placeholder for future Web Push (NOTIF-002)
    if (!event.data) return;
    try {
      const data = event.data.json();
      const title = data.title || "Ethye";
      const options: NotificationOptions = {
        body: data.body || "New update available",
        icon: "/pwa-192x192.png",
        badge: "/pwa-192x192.png",
        data: data.url ? { url: data.url } : undefined,
      };
      event.waitUntil(self.registration.showNotification(title, options));
    } catch {
      // Ignored for v1
    }
  });

  self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    const targetUrl = event.notification.data?.url || "/";
    event.waitUntil(
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.includes(targetUrl) && "focus" in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
    );
  });
}
