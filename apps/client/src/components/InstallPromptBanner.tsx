import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, Share2, X, RefreshCw } from "lucide-react";
import {
  type BeforeInstallPromptEvent,
  isStandaloneMode,
  isIosDevice,
  isSnoozed,
  snoozePrompt,
  isUserEngaged,
  recordVisit,
} from "../lib/installPrompt.js";
import { onPwaUpdateAvailable, onPwaOfflineReady } from "../lib/pwa.js";
import { useToast } from "@/hooks/use-toast";

export const InstallPromptBanner: React.FC = () => {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [updateReloadFn, setUpdateReloadFn] = useState<(() => void) | null>(null);

  useEffect(() => {
    recordVisit();

    if (isStandaloneMode()) {
      return;
    }

    if (isIosDevice()) {
      setIsIos(true);
      if (isUserEngaged() && !isSnoozed()) {
        setShowBanner(true);
      }
    }

    function handleBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      setDeferredPrompt(promptEvent);

      if (isUserEngaged() && !isSnoozed()) {
        setShowBanner(true);
      }
    }

    function handleAppInstalled() {
      setShowBanner(false);
      setDeferredPrompt(null);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    // Listen to service worker update
    const unsubUpdate = onPwaUpdateAvailable((reload) => {
      setUpdateReloadFn(() => reload);
      toast({
        title: t("pwaUpdateAvailable", "New version available"),
        description: t("pwaUpdateDescription", "A newer version of JobNearby is ready. Reload to update."),
        action: (
          <button
            onClick={() => reload()}
            className="flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <RefreshCw className="h-3 w-3 animate-spin" />
            {t("pwaReload", "Reload")}
          </button>
        ),
        duration: 10000,
      });
    });

    const unsubOfflineReady = onPwaOfflineReady(() => {
      toast({
        title: t("pwaOfflineReady", "Ready to work offline"),
        description: t("pwaOfflineReadyDesc", "Core app shell is saved and can be accessed without internet."),
        duration: 4000,
      });
    });

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
      unsubUpdate();
      unsubOfflineReady();
    };
  }, [t, toast]);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setShowBanner(false);
      } else {
        snoozePrompt();
        setShowBanner(false);
      }
    } catch {
      setShowBanner(false);
    }
  };

  const handleDismiss = () => {
    snoozePrompt();
    setShowBanner(false);
  };

  if (!showBanner || isStandaloneMode()) {
    return null;
  }

  return (
    <div
      role="banner"
      aria-label="Install App"
      data-testid="pwa-install-banner"
      className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-md rounded-xl border border-border/80 bg-background/95 p-3.5 shadow-lg backdrop-blur-md transition-all animate-in slide-in-from-bottom duration-300 sm:left-auto sm:right-6"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          {isIos ? <Share2 className="h-5 w-5" /> : <Download className="h-5 w-5" />}
        </div>
        <div className="flex-1">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-foreground">
              {t("pwaInstallTitle", "Install JobNearby")}
            </h4>
            <button
              onClick={handleDismiss}
              aria-label={t("close", "Close")}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {isIos
              ? t("pwaIosHint", "Tap Share, then Add to Home Screen")
              : t("pwaInstallDescription", "Fast job search and instant apply right from your home screen")}
          </p>

          <div className="mt-2.5 flex items-center gap-2">
            {!isIos && deferredPrompt && (
              <button
                onClick={handleInstallClick}
                data-testid="pwa-install-btn"
                className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-sm hover:bg-primary/90 transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                {t("pwaInstallButton", "Install App")}
              </button>
            )}
            <button
              onClick={handleDismiss}
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted/60 transition-colors"
            >
              {t("pwaDismiss", "Not now")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
