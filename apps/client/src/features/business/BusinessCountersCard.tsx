import { useEffect, useState } from "react";
import { BarChart3, Eye, Phone, Navigation, MessageSquare, QrCode } from "lucide-react";
import { businessApi, type DailyCounterTotals } from "@/api/business";

/**
 * BIZ-009: Displays 30-day totals-only counters with small-count privacy hiding (< 5).
 */
export function BusinessCountersCard() {
  const [totals, setTotals] = useState<DailyCounterTotals | null>(null);
  const [days, setDays] = useState(30);

  useEffect(() => {
    let active = true;
    businessApi
      .getMyCounters()
      .then((res) => {
        if (!active) return;
        setTotals(res.totals);
        setDays(res.days);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!totals) return null;

  const items = [
    { label: "Page Views", value: totals.views, icon: Eye },
    { label: "Call Taps", value: totals.calls, icon: Phone },
    { label: "WhatsApp Taps", value: totals.whatsappTaps, icon: MessageSquare },
    { label: "Directions", value: totals.directions, icon: Navigation },
    { label: "QR Scans", value: totals.qrScans, icon: QrCode },
  ];

  return (
    <section className="bg-card border border-border rounded-3xl p-6 shadow-sm space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="text-base font-bold flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-amber-700" />
          <span>Last {days} Days Activity (Totals Only)</span>
        </h3>
        {totals.hiddenBelowThreshold && (
          <span className="text-[11px] text-muted-foreground">
            Counts below 5 are shown as &lt; 5 to protect visitor privacy.
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="p-3.5 rounded-2xl border border-border bg-secondary/20 space-y-1"
            >
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </div>
              <p className="text-xl font-black text-foreground">
                {totals.hiddenBelowThreshold && item.value === 0 ? "< 5" : item.value}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
