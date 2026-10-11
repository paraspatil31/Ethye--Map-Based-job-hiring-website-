let fontsLoaded = false;

/**
 * Lazily loads self-hosted subsetted Noto Sans Devanagari weights (400, 500, 700).
 * English users never trigger this, keeping English bundle transfer minimal.
 */
export async function loadDevanagariFonts(): Promise<void> {
  if (fontsLoaded || typeof window === "undefined") return;
  fontsLoaded = true;
  try {
    await Promise.all([
      import("@fontsource/noto-sans-devanagari/devanagari-400.css"),
      import("@fontsource/noto-sans-devanagari/devanagari-500.css"),
      import("@fontsource/noto-sans-devanagari/devanagari-700.css"),
    ]);
  } catch (err) {
    console.warn("Failed to dynamically load Devanagari fonts:", err);
  }
}
