import { useState, useCallback } from "react";

export interface UserLocation {
  lat: number;
  lng: number;
  name: string;
  isGps: boolean;
}

// Default regional center: Pune, Maharashtra (Decision MAP-006)
export const DEFAULT_LOCATION: UserLocation = {
  lat: 18.5204,
  lng: 73.8567,
  name: "Pune, Maharashtra",
  isGps: false,
};

export function useLocation() {
  const [location, setLocation] = useState<UserLocation>(DEFAULT_LOCATION);
  const [isLocating, setIsLocating] = useState(false);

  const setManualLocation = useCallback((loc: { lat: number; lng: number; name: string }) => {
    setLocation({
      lat: loc.lat,
      lng: loc.lng,
      name: loc.name,
      isGps: false,
    });
  }, []);

  const requestGpsLocation = useCallback(async () => {
    setIsLocating(true);
    try {
      // In native environments without invasive permission prompts,
      // or if browser geolocation API is present
      if (typeof navigator !== "undefined" && "geolocation" in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setLocation({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              name: "Current Location",
              isGps: true,
            });
            setIsLocating(false);
          },
          () => {
            // Permission denied or timed out — fallback gracefully
            setIsLocating(false);
          },
          { timeout: 8000 }
        );
      } else {
        // Fallback for non-browser mobile environments
        setIsLocating(false);
      }
    } catch {
      setIsLocating(false);
    }
  }, []);

  return {
    location,
    isLocating,
    setManualLocation,
    requestGpsLocation,
  };
}
