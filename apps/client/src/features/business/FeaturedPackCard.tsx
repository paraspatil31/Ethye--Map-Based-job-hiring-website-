import React, { useEffect, useState } from "react";
import { Sparkles, CheckCircle2, Clock, IndianRupee, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { campaignsApi, type Campaign, type CampaignPack } from "@/api/business";

export function FeaturedPackCard() {
  const [pack, setPack] = useState<CampaignPack | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [packsRes, mineRes] = await Promise.all([
        campaignsApi.listPacks(),
        campaignsApi.listMine(),
      ]);
      setPack(packsRes.packs[0] || null);
      setCampaigns(mineRes.campaigns || []);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load featured packs");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleRequestPack = async () => {
    if (!pack) return;
    setRequesting(true);
    setError(null);
    try {
      await campaignsApi.create(pack.id);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not request featured pack");
    } finally {
      setRequesting(false);
    }
  };

  if (loading) {
    return (
      <div className="mt-6 bg-card border border-border rounded-3xl p-6 text-xs text-muted-foreground">
        Loading Featured Local Pack...
      </div>
    );
  }

  if (!pack) return null;

  const activeCampaign = campaigns.find((c) => c.status === "active");
  const pendingCampaign = campaigns.find((c) => c.status === "pending_payment");
  const latestWithResults = campaigns.find((c) => c.results);

  return (
    <div className="mt-6 bg-gradient-to-br from-amber-500/10 via-card to-card border border-amber-500/30 rounded-3xl p-6 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300 mb-1.5">
            <Sparkles className="w-3.5 h-3.5" /> Optional Boost
          </div>
          <h3 className="text-base font-extrabold text-foreground flex items-center gap-1.5">
            {pack.name} — <IndianRupee className="w-4 h-4 inline" />
            {pack.priceInr} / {pack.durationDays} days
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">{pack.summary}</p>
        </div>

        {!activeCampaign && !pendingCampaign && (
          <Button
            type="button"
            onClick={handleRequestPack}
            disabled={requesting}
            className="rounded-xl font-bold text-xs shrink-0 bg-amber-500 hover:bg-amber-600 text-slate-950"
          >
            {requesting ? "Requesting..." : `Request ₹${pack.priceInr} Pack`}
          </Button>
        )}
      </div>

      <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-foreground">
        {pack.features.map((feat, idx) => (
          <li key={idx} className="flex items-start gap-1.5 bg-background/60 border border-border/60 rounded-xl p-2.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
            <span>{feat}</span>
          </li>
        ))}
      </ul>

      {error && (
        <p className="text-xs text-red-600 font-medium">{error}</p>
      )}

      {pendingCampaign && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs space-y-1">
          <div className="font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" /> Pending Manual UPI Verification (₹{pendingCampaign.priceInr})
          </div>
          <p className="text-muted-foreground">
            Your featured pack request is recorded. Once our team verifies your manual UPI transfer, your shop pin will turn gold for {pendingCampaign.durationDays} days.
          </p>
        </div>
      )}

      {activeCampaign && (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 text-xs space-y-1">
          <div className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> Featured Active until{" "}
            {activeCampaign.endsAt
              ? new Date(activeCampaign.endsAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })
              : "—"}
          </div>
          {activeCampaign.manualUpiRef && (
            <p className="text-muted-foreground">UPI Ref: {activeCampaign.manualUpiRef}</p>
          )}
        </div>
      )}

      {latestWithResults?.results && (
        <div className="rounded-2xl bg-secondary/40 border border-border p-3.5 space-y-2">
          <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-primary" /> 7-Day Campaign Results (Totals Only)
          </div>
          <div className="grid grid-cols-5 gap-2 text-center text-xs">
            <div className="bg-background rounded-xl p-2 border border-border/60">
              <div className="font-black text-sm">{latestWithResults.results.views}</div>
              <div className="text-[10px] text-muted-foreground">Views</div>
            </div>
            <div className="bg-background rounded-xl p-2 border border-border/60">
              <div className="font-black text-sm">{latestWithResults.results.calls}</div>
              <div className="text-[10px] text-muted-foreground">Calls</div>
            </div>
            <div className="bg-background rounded-xl p-2 border border-border/60">
              <div className="font-black text-sm">{latestWithResults.results.directions}</div>
              <div className="text-[10px] text-muted-foreground">Directions</div>
            </div>
            <div className="bg-background rounded-xl p-2 border border-border/60">
              <div className="font-black text-sm">{latestWithResults.results.whatsappTaps}</div>
              <div className="text-[10px] text-muted-foreground">WhatsApp</div>
            </div>
            <div className="bg-background rounded-xl p-2 border border-border/60">
              <div className="font-black text-sm">{latestWithResults.results.qrScans}</div>
              <div className="text-[10px] text-muted-foreground">QR Scans</div>
            </div>
          </div>
          {latestWithResults.results.hiddenBelowThreshold && (
            <p className="text-[11px] text-muted-foreground">
              Note: Metrics below 5 are shown as 0 to protect visitor privacy.
            </p>
          )}
        </div>
      )}

      <p className="text-[11px] text-muted-foreground">{pack.gstStatus}</p>
    </div>
  );
}
