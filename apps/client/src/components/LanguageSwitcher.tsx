import React, { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Globe, Check, ChevronDown } from "lucide-react";
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from "../i18n/types.js";
import { getToken } from "../lib/api.js";
import { updateMe } from "../api/me.js";

interface LanguageSwitcherProps {
  variant?: "pill" | "chips" | "compact";
  className?: string;
  onLanguageChange?: (lang: SupportedLanguage) => void;
}

export function LanguageSwitcher({
  variant = "pill",
  className = "",
  onLanguageChange,
}: LanguageSwitcherProps) {
  const { i18n, t } = useTranslation("nav");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentLang = (i18n.language?.slice(0, 2) || "en") as SupportedLanguage;

  const handleSelect = (lang: SupportedLanguage) => {
    i18n.changeLanguage(lang);
    setOpen(false);
    onLanguageChange?.(lang);
    if (getToken()) {
      updateMe({ preferredLanguage: lang }).catch(() => {
        // Silently preserve in localStorage if backend unreachable
      });
    }
  };

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  // Variant: Chips (ideal for mobile menu drawer, modals, profile)
  if (variant === "chips") {
    return (
      <div className={`flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl ${className}`} role="radiogroup" aria-label={t("switchLanguage")}>
        {SUPPORTED_LANGUAGES.map((lang) => {
          const isSelected = currentLang === lang.code;
          return (
            <button
              key={lang.code}
              type="button"
              data-testid={`language-option-${lang.code}`}
              role="radio"
              aria-checked={isSelected}
              lang={lang.code}
              aria-label={lang.label}
              onClick={() => handleSelect(lang.code)}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                isSelected
                  ? "bg-white text-primary shadow-sm ring-1 ring-black/5"
                  : "text-slate-600 hover:text-slate-900 hover:bg-white/50"
              }`}
            >
              {lang.nativeName}
            </button>
          );
        })}
      </div>
    );
  }

  // Variant: Compact badge/pill for desktop navbar
  return (
    <div className={`relative inline-block ${className}`} ref={containerRef}>
      <button
        type="button"
        data-testid="language-switcher-btn"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={t("switchLanguage")}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border border-border bg-card hover:bg-slate-50 text-foreground transition-all shadow-xs"
      >
        <Globe className="w-3.5 h-3.5 text-primary" />
        <span className="font-semibold">
          {currentLang === "hi" ? "हिन्दी" : currentLang === "mr" ? "मराठी" : "English"}
        </span>
        <ChevronDown className={`w-3 h-3 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          role="menu"
          aria-orientation="vertical"
          className="absolute right-0 mt-1.5 w-44 rounded-xl bg-white border border-border/80 shadow-lg py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100"
        >
          <div className="px-3 py-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            {t("language")}
          </div>
          {SUPPORTED_LANGUAGES.map((lang) => {
            const isSelected = currentLang === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                data-testid={`language-option-${lang.code}`}
                role="menuitem"
                lang={lang.code}
                aria-label={`${lang.label} (${lang.nativeName})`}
                onClick={() => handleSelect(lang.code)}
                className={`w-full flex items-center justify-between px-3 py-2 text-xs text-left transition-colors ${
                  isSelected
                    ? "bg-primary/5 text-primary font-semibold"
                    : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                <div className="flex flex-col">
                  <span className="text-sm font-medium">{lang.nativeName}</span>
                  <span className="text-[10px] text-muted-foreground">{lang.label}</span>
                </div>
                {isSelected && <Check className="w-4 h-4 text-primary" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
