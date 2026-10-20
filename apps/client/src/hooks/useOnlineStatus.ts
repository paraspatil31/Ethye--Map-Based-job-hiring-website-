import { useState, useEffect, useRef } from "react";
import { subscribeNetworkActivity } from "../lib/networkEvents.js";

export interface OnlineStatus {
  online: boolean;
  lastOnlineAt: number | null;
}

const DEBOUNCE_MS = 2000;

/**
 * Robust hook for tracking online/offline status.
 * Combines browser window online/offline events with real API request failure/success signals.
 * Debounced by ~2s to avoid UI flickering on unstable cellular (3G/4G) connections.
 */
export function useOnlineStatus(): OnlineStatus {
  const [online, setOnline] = useState<boolean>(() => {
    return typeof navigator !== "undefined" ? navigator.onLine : true;
  });

  const [lastOnlineAt, setLastOnlineAt] = useState<number | null>(() => {
    return typeof navigator !== "undefined" && navigator.onLine ? Date.now() : null;
  });

  const pendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const targetStateRef = useRef<boolean>(online);

  useEffect(() => {
    function scheduleStateChange(nextOnline: boolean) {
      targetStateRef.current = nextOnline;

      if (pendingTimerRef.current) {
        clearTimeout(pendingTimerRef.current);
      }

      // If going offline, transition after debounce to avoid flickers
      // If coming back online, verify connection
      pendingTimerRef.current = setTimeout(() => {
        setOnline(nextOnline);
        if (nextOnline) {
          setLastOnlineAt(Date.now());
        }
      }, DEBOUNCE_MS);
    }

    function handleBrowserOnline() {
      scheduleStateChange(true);
    }

    function handleBrowserOffline() {
      scheduleStateChange(false);
    }

    if (typeof window !== "undefined") {
      window.addEventListener("online", handleBrowserOnline);
      window.addEventListener("offline", handleBrowserOffline);
    }

    // Subscribe to real API client network errors / successes
    const unsubscribeApiActivity = subscribeNetworkActivity((isSuccess) => {
      if (!isSuccess) {
        scheduleStateChange(false);
      } else {
        scheduleStateChange(true);
      }
    });

    return () => {
      if (pendingTimerRef.current) {
        clearTimeout(pendingTimerRef.current);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("online", handleBrowserOnline);
        window.removeEventListener("offline", handleBrowserOffline);
      }
      unsubscribeApiActivity();
    };
  }, []);

  return { online, lastOnlineAt };
}
