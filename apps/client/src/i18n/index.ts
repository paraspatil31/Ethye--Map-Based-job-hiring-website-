import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import resourcesToBackend from "i18next-resources-to-backend";
import { loadDevanagariFonts } from "./fonts.js";
import { updateMe } from "../api/me.js";

export const STORAGE_KEY = "jobnearby_locale";
export const SUPPORTED_LANGS = ["en", "hi", "mr"] as const;
export type SupportedLang = (typeof SUPPORTED_LANGS)[number];

export function getInitialLanguage(): SupportedLang {
  if (typeof window === "undefined") return "en";

  // 1. URL search parameter (?lng=hi)
  try {
    const params = new URLSearchParams(window.location.search);
    const queryLng = params.get("lng")?.toLowerCase().slice(0, 2);
    if (queryLng && SUPPORTED_LANGS.includes(queryLng as SupportedLang)) {
      return queryLng as SupportedLang;
    }
  } catch {}

  // 2. Saved preference in localStorage
  try {
    const saved = localStorage.getItem(STORAGE_KEY)?.toLowerCase();
    if (saved && SUPPORTED_LANGS.includes(saved as SupportedLang)) {
      return saved as SupportedLang;
    }
  } catch {}

  // 3. Browser navigator languages (e.g. 'mr-IN' -> 'mr', 'hi-IN' -> 'hi')
  try {
    const navLangs = navigator.languages || [navigator.language];
    for (const l of navLangs) {
      const code = l.toLowerCase().slice(0, 2);
      if (SUPPORTED_LANGS.includes(code as SupportedLang)) {
        return code as SupportedLang;
      }
    }
  } catch {}

  return "en";
}

const initialLang = getInitialLanguage();

// Pre-set html lang and trigger Devanagari font load if needed to prevent font/text flash
if (typeof document !== "undefined") {
  document.documentElement.lang = initialLang;
  if (initialLang === "hi" || initialLang === "mr") {
    loadDevanagariFonts();
  }
}

i18n
  .use(
    resourcesToBackend((language: string, namespace: string) => {
      return import(`./locales/${language}/${namespace}.json`);
    })
  )
  .use(initReactI18next)
  .init({
    lng: initialLang,
    fallbackLng: "en",
    supportedLngs: SUPPORTED_LANGS,
    load: "languageOnly",
    defaultNS: "common",
    ns: ["common", "nav", "categories", "errors"],
    fallbackNS: "common",
    interpolation: {
      escapeValue: false, // React already escapes
    },
    react: {
      useSuspense: true,
    },
  });

// Handle language change synchronization
i18n.on("languageChanged", (lng) => {
  const normLng = lng.slice(0, 2) as SupportedLang;
  if (typeof document !== "undefined") {
    document.documentElement.lang = normLng;
    if (normLng === "hi" || normLng === "mr") {
      loadDevanagariFonts();
    }
  }

  try {
    localStorage.setItem(STORAGE_KEY, normLng);
  } catch {}

  // If user is authenticated, sync preferredLanguage to server
  try {
    updateMe({ preferredLanguage: normLng }).catch(() => {
      // Ignore if unauthenticated or offline
    });
  } catch {}
});

export default i18n;
