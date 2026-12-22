import React, { useEffect, useState } from "react";
import { campaignsApi } from "../api/client.js";
import { Sparkles, CheckCircle2, Clock } from "lucide-react";

export function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("pending_payment");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [upiInputs, setUpiInputs] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await campaignsApi.list(statusFilter || undefined);
      setCampaigns(res.campaigns || []);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load campaigns");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [statusFilter]);

  const handleRecordPayment = async (id: string) => {
    const upiRef = (upiInputs[id] || "").trim();
    if (upiRef.length < 4) {
      setError("Enter a valid UPI reference (min 4 characters).");
      return;
    }
    setSavingId(id);
    setError(null);
    try {
      await campaignsApi.recordPayment(id, upiRef);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to record UPI payment");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            Featured Pack Campaigns (Manual UPI Pilot)
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Verify manual ₹100 / 7-day UPI references and activate gold map pins.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200"
        >
          <option value="pending_payment">Pending UPI</option>
          <option value="active">Active</option>
          <option value="expired">Expired</option>
          <option value="">All Statuses</option>
        </select>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-xs text-slate-400 py-8">Loading campaigns...</div>
      ) : campaigns.length === 0 ? (
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-400">
          No campaigns found for this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {campaigns.map((c) => (
            <div
              key={c._id}
              className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-sm text-slate-100">
                    {c.businessName || c.businessId}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-300 border border-amber-500/20">
                    ₹{c.priceInr} / {c.durationDays}d
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-300">
                    {c.status}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Requested {new Date(c.createdAt).toLocaleString()}
                  </span>
                  {c.manualUpiRef && (
                    <span className="text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> UPI Ref: {c.manualUpiRef}
                    </span>
                  )}
                </div>
              </div>

              {c.status === "pending_payment" && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Enter UPI Ref (e.g. UTR123456)"
                    value={upiInputs[c._id] || ""}
                    onChange={(e) =>
                      setUpiInputs((prev) => ({ ...prev, [c._id]: e.target.value }))
                    }
                    className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 w-52"
                  />
                  <button
                    type="button"
                    disabled={savingId === c._id}
                    onClick={() => handleRecordPayment(c._id)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {savingId === c._id ? "Saving..." : "Record UPI & Activate"}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
