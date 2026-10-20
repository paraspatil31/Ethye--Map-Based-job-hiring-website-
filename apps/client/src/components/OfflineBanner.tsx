import React, { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { WifiOff, Wifi } from "lucide-react";
import { useOnlineStatus } from "../hooks/useOnlineStatus.js";
import { useToast } from "@/hooks/use-toast";

export const OfflineBanner: React.FC = () => {
  const { t } = useTranslation();
  const { online } = useOnlineStatus();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const wasOfflineRef = useRef(false);

  useEffect(() => {
    if (!online) {
      wasOfflineRef.current = true;
    } else if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      // Show "Back online" toast on recovery
      toast({
        title: t("backOnlineToast", "Back online"),
        description: t("backOnlineDescription", "Connection restored. Refetching latest updates..."),
        duration: 3000,
      });

      // Refetch active queries automatically
      queryClient.refetchQueries({ type: "active" });
    }
  }, [online, t, toast, queryClient]);

  if (online) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-banner"
      className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-amber-500 px-4 py-1.5 text-xs font-medium text-slate-950 shadow-sm transition-all animate-in slide-in-from-top duration-200"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>{t("offlineBanner", "You're offline. Showing saved results")}</span>
    </div>
  );
};
