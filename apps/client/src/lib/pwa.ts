import type { Workbox as WorkboxClass } from "workbox-window";

export type WorkboxType = WorkboxClass;

type PwaUpdateCallback = (reload: () => void) => void;
type PwaOfflineReadyCallback = () => void;

let wb: WorkboxType | null = null;
let wbInitPromise: Promise<WorkboxType | null> | null = null;
const updateCallbacks = new Set<PwaUpdateCallback>();
const offlineReadyCallbacks = new Set<PwaOfflineReadyCallback>();

/**
 * Register service worker and wire update & offline ready callbacks.
 */
export function registerPwa(): Promise<WorkboxType | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return Promise.resolve(null);
  }

  // Only run in production unless explicitly enabled for testing/dev
  const isDev = import.meta.env.DEV;
  const isPwaDevEnabled = import.meta.env.VITE_PWA_DEV === "true";

  if (isDev && !isPwaDevEnabled) {
    return Promise.resolve(null);
  }

  if (wb) {
    return Promise.resolve(wb);
  }

  if (!wbInitPromise) {
    // Dynamic import keeps workbox-window out of Node/tsx tests (which load its UMD main entry)
    // and out of the initial JS bundle while using the named ESM export in Vite builds.
    wbInitPromise = import("workbox-window")
      .then(({ Workbox }) => {
        const instance = new Workbox("/sw.js", { scope: "/" });

        instance.addEventListener("waiting", () => {
          for (const cb of updateCallbacks) {
            cb(() => {
              instance.messageSkipWaiting();
              instance.addEventListener("controlling", () => {
                window.location.reload();
              });
            });
          }
        });

        instance.addEventListener("activated", (event: any) => {
          if (!event.isUpdate) {
            for (const cb of offlineReadyCallbacks) {
              cb();
            }
          }
        });

        return instance.register().then(() => {
          wb = instance;
          return instance;
        });
      })
      .catch((err: unknown) => {
        wbInitPromise = null;
        console.warn("[PWA] Service worker registration failed:", err);
        return null;
      });
  }

  return wbInitPromise;
}

/**
 * Subscribe to service worker update notification.
 */
export function onPwaUpdateAvailable(callback: PwaUpdateCallback): () => void {
  updateCallbacks.add(callback);
  return () => {
    updateCallbacks.delete(callback);
  };
}

/**
 * Subscribe to offline ready notification.
 */
export function onPwaOfflineReady(callback: PwaOfflineReadyCallback): () => void {
  offlineReadyCallbacks.add(callback);
  return () => {
    offlineReadyCallbacks.delete(callback);
  };
}

/**
 * Clear application location, nearby jobs, geo, and map caches.
 * Invoked on logout and logout-all to protect privacy on shared devices.
 */
export async function clearAppCaches(): Promise<void> {
  const cacheNamesToPurge = [
    "nearby-jobs-cache-v1",
    "geo-cache-v1",
    "map-tiles-cache-v1",
    "public-job-detail-cache-v1",
    "public-business-detail-cache-v1",
  ];

  try {
    if (typeof window !== "undefined" && "caches" in window) {
      const keys = await window.caches.keys();
      for (const key of keys) {
        if (cacheNamesToPurge.includes(key)) {
          await window.caches.delete(key);
        }
      }
    }

    if (navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: "CLEAR_APP_CACHES",
      });
    }
  } catch (err) {
    console.warn("[PWA] Failed to clear application caches on logout:", err);
  }
}

/**
 * Global handler for chunk loading errors (e.g. after a new deployment)
 * Prevents white screen by doing a one-time clean reload.
 */
export function initChunkErrorAutoReload(): void {
  if (typeof window === "undefined") return;

  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    const hasReloaded = sessionStorage.getItem("pwa_chunk_reload_done");
    if (!hasReloaded) {
      sessionStorage.setItem("pwa_chunk_reload_done", "true");
      window.location.reload();
    } else {
      console.error("[PWA] Chunk preload failed after auto-reload:", event);
    }
  });

  // Clear session flag when page successfully loads without errors
  window.addEventListener("load", () => {
    setTimeout(() => {
      sessionStorage.removeItem("pwa_chunk_reload_done");
    }, 5000);
  });
}
