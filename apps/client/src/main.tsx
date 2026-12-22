import { Suspense } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/sora/latin-400.css";
import "@fontsource/sora/latin-500.css";
import "@fontsource/sora/latin-600.css";
import "@fontsource/sora/latin-700.css";
import "leaflet/dist/leaflet.css";
import "./i18n/index.js";
import App from "./App.js";
import "./index.css";
import { registerPwa, initChunkErrorAutoReload } from "./lib/pwa.js";
import { initClientSentry } from "./lib/sentry.js";

initClientSentry();

initChunkErrorAutoReload();
registerPwa();

createRoot(document.getElementById("root")!).render(
  <Suspense fallback={<div className="min-h-screen bg-slate-50 flex items-center justify-center text-muted-foreground text-sm">Loading Ethye...</div>}>
    <App />
  </Suspense>
);
