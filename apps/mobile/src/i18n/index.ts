import i18n from "i18next";
import { initReactI18next } from "react-i18next";

// English namespaces
import enCommon from "./locales/en/common.json";
import enAuth from "./locales/en/auth.json";
import enJobs from "./locales/en/jobs.json";
import enMap from "./locales/en/map.json";
import enNav from "./locales/en/nav.json";
import enCategories from "./locales/en/categories.json";
import enAlerts from "./locales/en/alerts.json";
import enErrors from "./locales/en/errors.json";
import enQuickApply from "./locales/en/quickApply.json";
import enSafety from "./locales/en/safety.json";

// Hindi namespaces
import hiCommon from "./locales/hi/common.json";
import hiAuth from "./locales/hi/auth.json";
import hiJobs from "./locales/hi/jobs.json";
import hiMap from "./locales/hi/map.json";
import hiNav from "./locales/hi/nav.json";
import hiCategories from "./locales/hi/categories.json";
import hiAlerts from "./locales/hi/alerts.json";
import hiErrors from "./locales/hi/errors.json";
import hiQuickApply from "./locales/hi/quickApply.json";
import hiSafety from "./locales/hi/safety.json";

// Marathi namespaces
import mrCommon from "./locales/mr/common.json";
import mrAuth from "./locales/mr/auth.json";
import mrJobs from "./locales/mr/jobs.json";
import mrMap from "./locales/mr/map.json";
import mrNav from "./locales/mr/nav.json";
import mrCategories from "./locales/mr/categories.json";
import mrAlerts from "./locales/mr/alerts.json";
import mrErrors from "./locales/mr/errors.json";
import mrQuickApply from "./locales/mr/quickApply.json";
import mrSafety from "./locales/mr/safety.json";

export const resources = {
  en: {
    common: enCommon,
    auth: enAuth,
    jobs: enJobs,
    map: enMap,
    nav: enNav,
    categories: enCategories,
    alerts: enAlerts,
    errors: enErrors,
    quickApply: enQuickApply,
    safety: enSafety,
  },
  hi: {
    common: hiCommon,
    auth: hiAuth,
    jobs: hiJobs,
    map: hiMap,
    nav: hiNav,
    categories: hiCategories,
    alerts: hiAlerts,
    errors: hiErrors,
    quickApply: hiQuickApply,
    safety: hiSafety,
  },
  mr: {
    common: mrCommon,
    auth: mrAuth,
    jobs: mrJobs,
    map: mrMap,
    nav: mrNav,
    categories: mrCategories,
    alerts: mrAlerts,
    errors: mrErrors,
    quickApply: mrQuickApply,
    safety: mrSafety,
  },
} as const;

export type SupportedLanguage = "en" | "hi" | "mr";

i18n.use(initReactI18next).init({
  resources,
  lng: "en",
  fallbackLng: "en",
  ns: ["common", "auth", "jobs", "map", "nav", "categories", "alerts", "errors", "quickApply", "safety"],
  defaultNS: "common",
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
