import React, { useEffect, useState } from "react";
import { offersAdminApi, businessesAdminApi } from "../api/client.js";
import { Store, Tag, ShieldAlert, CheckCircle2, Ban, RotateCcw } from "lucide-react";

export function ModerationPage() {
  const [subTab, setSubTab] = useState<"offers" | "businesses">("offers");
  const [statusFilter, setStatusFilter] = useState<string>("flagged");
  const [offers, setOffers] = useState<any[]>([]);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const filterVal = statusFilter || undefined;
      if (subTab === "offers") {
        const res = await offersAdminApi.list(filterVal);
        setOffers(res.offers || []);
      } else {
        const res = await businessesAdminApi.list(filterVal);
        setBusinesses(res.businesses || []);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load moderation queue");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [subTab, statusFilter]);

  const handleModerateOffer = async (id: string, action: "clear" | "remove" | "restore") => {
    setBusyId(id);
    setError(null);
    try {
      const reasonCode =
        action === "remove" ? "MISLEADING_OR_SPAM_OFFER" : "ADMIN_REVIEW_PASSED";
      await offersAdminApi.moderate(id, action, reasonCode);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update offer moderation");
    } finally {
      setBusyId(null);
    }
  };

  const handleModerateBusiness = async (id: string, action: "suspend" | "restore") => {
    setBusyId(id);
    setError(null);
    try {
      const reasonCode =
        action === "suspend" ? "POLICY_VIOLATION_SUSPENDED" : "ADMIN_RESTORED";
      await businessesAdminApi.moderate(id, action, reasonCode);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update business moderation");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-400" />
            Shops &amp; Offers Moderation
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Review flagged live offers and business profiles. Removed or suspended items are immediately hidden from ethye.com.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-900 border border-slate-800 p-1">
            <button
              type="button"
              onClick={() => setSubTab("offers")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold ${
                subTab === "offers"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Tag className="w-3.5 h-3.5" /> Offers
            </button>
            <button
              type="button"
              onClick={() => setSubTab("businesses")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold ${
                subTab === "businesses"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Store className="w-3.5 h-3.5" /> Businesses
            </button>
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200"
          >
            <option value="flagged">Flagged</option>
            <option value="under_review">Under Review</option>
            <option value="actioned">Actioned / Suspended</option>
            <option value="clean">Clean</option>
            <option value="">All</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-xs text-slate-400 py-8">Loading moderation queue...</div>
      ) : subTab === "offers" ? (
        offers.length === 0 ? (
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-400">
            No offers found for this filter.
          </div>
        ) : (
          <div className="space-y-3">
            {offers.map((o) => (
              <div
                key={o._id}
                className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-slate-100">{o.title}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-300">
                      {o.moderationStatus}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-300">
                      {o.status}
                    </span>
                  </div>
                  {o.description && (
                    <p className="text-xs text-slate-400">{o.description}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {o.moderationStatus !== "clean" && (
                    <button
                      type="button"
                      disabled={busyId === o._id}
                      onClick={() => handleModerateOffer(o._id, "clear")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Clear
                    </button>
                  )}
                  {o.moderationStatus !== "actioned" ? (
                    <button
                      type="button"
                      disabled={busyId === o._id}
                      onClick={() => handleModerateOffer(o._id, "remove")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      <Ban className="w-3.5 h-3.5" /> Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === o._id}
                      onClick={() => handleModerateOffer(o._id, "restore")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Restore
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : businesses.length === 0 ? (
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-400">
          No businesses found for this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {businesses.map((b) => (
            <div
              key={b._id}
              className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-sm text-slate-100">{b.name}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-300">
                    {b.moderationStatus}
                  </span>
                </div>
                <p className="text-xs text-slate-400">{b.address}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {b.moderationStatus !== "actioned" ? (
                  <button
                    type="button"
                    disabled={busyId === b._id}
                    onClick={() => handleModerateBusiness(b._id, "suspend")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <Ban className="w-3.5 h-3.5" /> Suspend
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === b._id}
                    onClick={() => handleModerateBusiness(b._id, "restore")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Restore
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
