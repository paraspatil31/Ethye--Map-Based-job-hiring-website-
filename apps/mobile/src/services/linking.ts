export interface ParsedDeepLink {
  isDeepLink: boolean;
  route: string;
  params: Record<string, string>;
}

// In-memory flag for session hero display (Decision D6: fresh process launch only)
let heroSeenInCurrentSession = false;

export function markHeroSeenInSession(): void {
  heroSeenInCurrentSession = true;
}

export function hasSeenHeroInSession(): boolean {
  return heroSeenInCurrentSession;
}

export function resetHeroSeenForTesting(): void {
  heroSeenInCurrentSession = false;
}

/**
 * Parse an incoming URL string (custom scheme or universal link)
 * into a structured internal route and query parameters.
 */
export function parseDeepLink(rawUrl: string | null | undefined): ParsedDeepLink {
  if (!rawUrl || typeof rawUrl !== "string") {
    return { isDeepLink: false, route: "/(tabs)", params: {} };
  }

  try {
    // Standardize URL protocol for consistent parsing
    let urlToParse = rawUrl.trim();
    if (urlToParse.startsWith("jobnearby://")) {
      urlToParse = urlToParse.replace("jobnearby://", "https://jobnearby.app/");
    }

    const parsed = new URL(urlToParse);
    const path = parsed.pathname.replace(/\/+$/, "");
    const searchParams = parsed.searchParams;
    const params: Record<string, string> = {};

    searchParams.forEach((val, key) => {
      params[key] = val;
    });

    // Check known deep link routes
    // 1. Job details: /jobs/:id
    const jobMatch = path.match(/^\/jobs\/([a-zA-Z0-9_-]+)$/);
    if (jobMatch && jobMatch[1]) {
      return {
        isDeepLink: true,
        route: `/jobs/${jobMatch[1]}`,
        params: { id: jobMatch[1], ...params },
      };
    }

    // 2. Business profile: /businesses/:id
    const businessMatch = path.match(/^\/businesses\/([a-zA-Z0-9_-]+)$/);
    if (businessMatch && businessMatch[1]) {
      return {
        isDeepLink: true,
        route: `/businesses/${businessMatch[1]}`,
        params: { id: businessMatch[1], ...params },
      };
    }

    // 3. Email verification: /verify-email?token=...
    if (path === "/verify-email") {
      return {
        isDeepLink: true,
        route: "/verify-email",
        params,
      };
    }

    // 4. Password reset: /reset-password?token=...
    if (path === "/reset-password") {
      return {
        isDeepLink: true,
        route: "/(auth)/forgot-password",
        params,
      };
    }

    // 5. Saved jobs: /saved
    if (path === "/saved") {
      return {
        isDeepLink: true,
        route: "/(tabs)/saved",
        params,
      };
    }

    // 6. Job alerts: /alerts
    if (path === "/alerts") {
      return {
        isDeepLink: true,
        route: "/(tabs)/alerts",
        params,
      };
    }

    // Normal path or root
    if (path === "" || path === "/" || path === "/explore") {
      return { isDeepLink: false, route: "/(tabs)", params };
    }

    return { isDeepLink: true, route: path, params };
  } catch {
    return { isDeepLink: false, route: "/(tabs)", params: {} };
  }
}

/**
 * Determine if the incoming launch context should bypass the hero screen (Decision D6).
 * Returns true if the launch URL is a specific deep link targeting content (e.g. /jobs/:id).
 */
export function shouldBypassHeroOnLaunch(initialUrl: string | null | undefined): boolean {
  if (!initialUrl) return false;
  const parsed = parseDeepLink(initialUrl);
  return parsed.isDeepLink;
}
