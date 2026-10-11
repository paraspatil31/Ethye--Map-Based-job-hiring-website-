import React, { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { X, Languages } from "lucide-react";
import { STORAGE_KEY } from "../i18n/index.js";

const PROMPT_DISMISSED_KEY = "jobnearby_lang_prompt_dismissed";

export function LanguagePromptBanner() {
  const { i18n } = useTranslation();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Only show if user has not explicitly saved a choice or dismissed the prompt
    try {
      const hasSavedLocale = localStorage.getItem(STORAGE_KEY);
      const isDismissed = localStorage.getItem(PROMPT_DISMISSED_KEY);
      if (hasSavedLocale || isDismissed) return;

      // Check if browser suggests Indian languages
      const navLangs = (navigator.languages || [navigator.language]).map((l) => l.toLowerCase());
      const suggestsIndian = navLangs.some(
        (l) => l.startsWith("hi") || l.startsWith("mr") || l.includes("in")
      );

      if (suggestsIndian) {
        setVisible(true);
      }
    } catch {}
  }, []);

  const chooseLanguage = (lang: "hi" | "mr") => {
    i18n.changeLanguage(lang);
    dismiss();
  };

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(PROMPT_DISMISSED_KEY, "true");
    } catch {}
  };

  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Language selection banner"
      className="fixed bottom-4 left-4 right-4 md:left-auto md:right-4 md:w-96 bg-white border border-border/80 rounded-2xl shadow-xl p-3.5 z-50 animate-in slide-in-from-bottom-4 duration-300"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0 text-primary">
          <Languages className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-slate-900 leading-snug">
            JobNearby अपनी भाषा में इस्तेमाल करें
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            JobNearby आपल्या आवडीच्या भाषेत वापरा
          </p>
          <div className="flex items-center gap-2 mt-2.5">
            <button
              type="button"
              onClick={() => chooseLanguage("hi")}
              className="py-1 px-2.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 transition-colors shadow-xs"
            >
              हिन्दी
            </button>
            <button
              type="button"
              onClick={() => chooseLanguage("mr")}
              className="py-1 px-2.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 transition-colors shadow-xs"
            >
              मराठी
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="py-1 px-2 text-slate-500 hover:text-slate-800 text-xs font-medium ml-auto"
            >
              English
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss language suggestion"
          className="text-muted-foreground hover:text-slate-800 p-1 -mt-1 -mr-1"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
