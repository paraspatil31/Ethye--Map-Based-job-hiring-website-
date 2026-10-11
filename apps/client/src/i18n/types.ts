import "i18next";
import type common from "./locales/en/common.json";
import type nav from "./locales/en/nav.json";
import type categories from "./locales/en/categories.json";
import type map from "./locales/en/map.json";
import type jobs from "./locales/en/jobs.json";
import type quickApply from "./locales/en/quickApply.json";
import type alerts from "./locales/en/alerts.json";
import type safety from "./locales/en/safety.json";
import type auth from "./locales/en/auth.json";
import type errors from "./locales/en/errors.json";

export interface CustomTypeOptions {
  defaultNS: "common";
  resources: {
    common: typeof common;
    nav: typeof nav;
    categories: typeof categories;
    map: typeof map;
    jobs: typeof jobs;
    quickApply: typeof quickApply;
    alerts: typeof alerts;
    safety: typeof safety;
    auth: typeof auth;
    errors: typeof errors;
  };
}

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "common";
    resources: {
      common: typeof common;
      nav: typeof nav;
      categories: typeof categories;
      map: typeof map;
      jobs: typeof jobs;
      quickApply: typeof quickApply;
      alerts: typeof alerts;
      safety: typeof safety;
      auth: typeof auth;
      errors: typeof errors;
    };
  }
}

export type SupportedLanguage = "en" | "hi" | "mr";
export const SUPPORTED_LANGUAGES: { code: SupportedLanguage; label: string; nativeName: string }[] = [
  { code: "en", label: "English", nativeName: "English" },
  { code: "hi", label: "Hindi", nativeName: "हिन्दी" },
  { code: "mr", label: "Marathi", nativeName: "मराठी" },
];
