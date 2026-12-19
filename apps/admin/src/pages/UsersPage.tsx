import { useState } from "react";
import { usersApi } from "../api/client.js";
import { useAdminAuth } from "../context/AuthContext.js";
import { StatusBadge } from "../components/StatusBadge.js";
import {
  Users,
  Search,
  ShieldAlert,
  UserX,
  UserCheck,
  AlertCircle,
  Briefcase,
  FileText,
  Calendar,
  ShieldCheck,
  Check,
} from "lucide-react";

export function UsersPage() {
  const { promptReauth, user: currentAdmin } = useAdminAuth();
  const [query, setQuery] = useState("");
  const [searchedUser, setSearchedUser] = useState<any | null>(null);
  const [jobCount, setJobCount] = useState(0);
  const [reportCount, setReportCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Dialogs
  const [suspendModalOpen, setSuspendModalOpen] = useState(false);
  const [banModalOpen, setBanModalOpen] = useState(false);
  const [unbanModalOpen, setUnbanModalOpen] = useState(false);
  const [reasonCode, setReasonCode] = useState("POLICY_VIOLATION");
  const [note, setNote] = useState("");
  const [suspendUntil, setSuspendUntil] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [banResults, setBanResults] = useState<Record<string, boolean> | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setIsLoading(true);
    setError(null);
    setSearchedUser(null);
    setBanResults(null);

    try {
      const searchRes = await usersApi.search(query.trim());
      if (searchRes.users && searchRes.users.length > 0) {
        const found = searchRes.users[0];
        const detail = await usersApi.get(found._id);
        setSearchedUser(detail.user);
        setJobCount(detail.jobCount);
        setReportCount(detail.reportCount);
      } else {
        setError(`No user found matching "${query.trim()}".`);
      }
    } catch (err: any) {
      setError(err.message || "Failed to search user.");
    } finally {
      setIsLoading(false);
    }
  };

  const reloadUser = async () => {
    if (!searchedUser) return;
    try {
      const detail = await usersApi.get(searchedUser._id);
      setSearchedUser(detail.user);
      setJobCount(detail.jobCount);
      setReportCount(detail.reportCount);
    } catch {
      // ignore
    }
  };

  const handleSuspend = async () => {
    if (!searchedUser) return;
    setIsSubmitting(true);
    setError(null);

    const runCall = async () => {
      await usersApi.suspend(
        searchedUser._id,
        reasonCode,
        note.trim() || undefined,
        suspendUntil || undefined
      );
      setSuspendModalOpen(false);
      setNote("");
      setSuspendUntil("");
      await reloadUser();
    };

    try {
      promptReauth(runCall);
    } catch (err: any) {
      setError(err.message || "Failed to suspend user.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBan = async () => {
    if (!searchedUser) return;
    setIsSubmitting(true);
    setError(null);

    const runCall = async () => {
      const res = await usersApi.ban(searchedUser._id, reasonCode, note.trim() || undefined);
      setBanResults(res.steps);
      setBanModalOpen(false);
      setNote("");
      await reloadUser();
    };

    try {
      promptReauth(runCall);
    } catch (err: any) {
      setError(err.message || "Failed to ban user.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUnban = async () => {
    if (!searchedUser) return;
    setIsSubmitting(true);
    setError(null);

    const runCall = async () => {
      await usersApi.unban(searchedUser._id, reasonCode, note.trim() || undefined);
      setUnbanModalOpen(false);
      setNote("");
      setBanResults(null);
      await reloadUser();
    };

    try {
      promptReauth(runCall);
    } catch (err: any) {
      setError(err.message || "Failed to unban user.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isSelf = searchedUser && currentAdmin && searchedUser._id === currentAdmin.id;
  const isTargetAdmin = searchedUser?.roles?.includes("admin");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-800/80">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-400" />
            User Identity & Account Moderation
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Audit user accounts, execute suspensions, or enforce platform bans with peppered identity blocklisting.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Search Input */}
      <form onSubmit={handleSearch} className="flex gap-2 max-w-xl">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            required
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by exact email or User ID..."
            className="w-full pl-10 pr-4 py-2.5 bg-slate-900/80 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition"
          />
        </div>
        <button
          type="submit"
          disabled={isLoading}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-2 shadow-lg shadow-indigo-600/20 transition cursor-pointer"
        >
          {isLoading ? "Searching..." : "Lookup"}
        </button>
      </form>

      {/* Ban Steps Result Box (if recently executed) */}
      {banResults && (
        <div className="p-5 bg-slate-900/90 border border-rose-500/30 rounded-2xl space-y-3">
          <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
            <ShieldAlert className="w-4 h-4" />
            Ban Procedure Execution Summary (Idempotent 8-Step Cascade)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {Object.entries(banResults).map(([step, ok]) => (
              <div
                key={step}
                className="flex items-center gap-2 p-2 rounded-lg bg-slate-950/60 border border-slate-800"
              >
                <span className="p-0.5 rounded bg-emerald-500/20 text-emerald-400">
                  <Check className="w-3.5 h-3.5" />
                </span>
                <span className="text-slate-300 font-mono text-[11px] capitalize">
                  {step.replace(/([A-Z])/g, " $1")}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* User Summary Card */}
      {searchedUser && (
        <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl p-6 shadow-xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-lg">
                {searchedUser.fullName?.charAt(0) || "U"}
              </div>
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  {searchedUser.fullName}
                  <StatusBadge status={searchedUser.status || "active"} />
                </h2>
                <p className="text-xs text-slate-400 font-mono">{searchedUser.email}</p>
              </div>
            </div>

            {/* Moderation Action Buttons */}
            <div className="flex items-center gap-2">
              {searchedUser.status === "active" && (
                <>
                  <button
                    disabled={isSelf || isTargetAdmin}
                    onClick={() => {
                      setReasonCode("POLICY_VIOLATION");
                      setSuspendModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-600/80 hover:bg-amber-600 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                    title={isSelf ? "Cannot moderate yourself" : isTargetAdmin ? "Cannot moderate admin" : "Suspend user"}
                  >
                    <UserX className="w-3.5 h-3.5" />
                    Suspend
                  </button>
                  <button
                    disabled={isSelf || isTargetAdmin}
                    onClick={() => {
                      setReasonCode("FRAUD_SCAM_CONFIRMED");
                      setBanModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-600/80 hover:bg-rose-600 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                    title={isSelf ? "Cannot ban yourself" : isTargetAdmin ? "Cannot ban admin" : "Ban user"}
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Ban Account
                  </button>
                </>
              )}

              {(searchedUser.status === "suspended" || searchedUser.status === "banned") && (
                <button
                  disabled={isSelf || isTargetAdmin}
                  onClick={() => {
                    setReasonCode("APPEAL_APPROVED");
                    setUnbanModalOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600/80 hover:bg-emerald-600 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Restore / Unban
                </button>
              )}
            </div>
          </div>

          {/* User Safe Attributes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-3.5 bg-slate-950/60 rounded-xl border border-slate-800">
              <span className="text-slate-500 block mb-1">User ID:</span>
              <span className="text-white font-mono text-[11px] select-all">{searchedUser._id}</span>
            </div>

            <div className="p-3.5 bg-slate-950/60 rounded-xl border border-slate-800">
              <span className="text-slate-500 block mb-1">Assigned Roles:</span>
              <div className="flex gap-1">
                {searchedUser.roles?.map((r: string) => (
                  <span
                    key={r}
                    className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px] uppercase font-semibold"
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>

            <div className="p-3.5 bg-slate-950/60 rounded-xl border border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-slate-500 block mb-1">Active Job Listings:</span>
                <span className="text-base font-bold text-white">{jobCount}</span>
              </div>
              <Briefcase className="w-4 h-4 text-slate-600" />
            </div>

            <div className="p-3.5 bg-slate-950/60 rounded-xl border border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-slate-500 block mb-1">Reports Involving User:</span>
                <span className="text-base font-bold text-white">{reportCount}</span>
              </div>
              <FileText className="w-4 h-4 text-slate-600" />
            </div>
          </div>

          {/* Privacy Notice Banner */}
          <div className="p-3 bg-indigo-950/30 border border-indigo-900/40 rounded-xl flex items-center gap-2.5 text-[11px] text-indigo-300">
            <ShieldCheck className="w-4 h-4 shrink-0 text-indigo-400" />
            <span>
              DPDP & D2 Privacy Compliance: Seeker GPS coordinates, physical street addresses, and résumé files are never exposed in administrative serialization.
            </span>
          </div>

          {/* Moderation History if suspended or banned */}
          {searchedUser.moderation && (
            <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl space-y-2 text-xs">
              <span className="font-semibold text-slate-300 block">Moderation Record:</span>
              <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400">
                <div>Reason Code: <strong className="text-white">{searchedUser.moderation.reasonCode}</strong></div>
                <div>Action Date: <span className="text-white">{new Date(searchedUser.moderation.at).toLocaleString()}</span></div>
                {searchedUser.moderation.until && (
                  <div>Suspended Until: <strong className="text-amber-400">{new Date(searchedUser.moderation.until).toLocaleDateString()}</strong></div>
                )}
                {searchedUser.moderation.note && (
                  <div className="col-span-2">Note: <span className="text-slate-300">{searchedUser.moderation.note}</span></div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Suspend Modal */}
      {suspendModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <UserX className="w-5 h-5 text-amber-400" />
              Suspend User: {searchedUser?.fullName}
            </h3>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
                  Reason Code (Required)
                </label>
                <select
                  value={reasonCode}
                  onChange={(e) => setReasonCode(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="POLICY_VIOLATION">POLICY_VIOLATION</option>
                  <option value="INVESTIGATION_PENDING">INVESTIGATION_PENDING</option>
                  <option value="ABUSE_SUSPECTED">ABUSE_SUSPECTED</option>
                  <option value="SPAM_ACTIVITY">SPAM_ACTIVITY</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
                  Suspend Until (Optional Expiration)
                </label>
                <input
                  type="date"
                  value={suspendUntil}
                  onChange={(e) => setSuspendUntil(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
                  Internal Note (Optional)
                </label>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Details for administrative audit..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSuspendModalOpen(false)}
                  className="w-1/2 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-medium transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSuspend}
                  className="w-1/2 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-lg shadow-amber-600/20 transition cursor-pointer"
                >
                  Confirm Suspension
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Ban Modal */}
      {banModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-500" />
              Permanently Ban User: {searchedUser?.fullName}
            </h3>

            <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-400 leading-relaxed">
              ⚠️ <strong>Warning:</strong> Banning is an irreversible administrative sanction. The user will be revoked from all active web & mobile sessions, their jobs will be paused and actioned, SSE streams disconnected, and their email & Google ID hashes placed on the peppered blocklist.
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
                  Reason Code (Required)
                </label>
                <select
                  value={reasonCode}
                  onChange={(e) => setReasonCode(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="FRAUD_SCAM_CONFIRMED">FRAUD_SCAM_CONFIRMED</option>
                  <option value="SEVERE_POLICY_VIOLATION">SEVERE_POLICY_VIOLATION</option>
                  <option value="MALICIOUS_ACTIVITY">MALICIOUS_ACTIVITY</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
                  Reason Note (Optional)
                </label>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Audit details for the ban..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBanModalOpen(false)}
                  className="w-1/2 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-medium transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleBan}
                  className="w-1/2 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-lg shadow-rose-600/20 transition cursor-pointer"
                >
                  Execute Ban
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unban Modal */}
      {unbanModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-emerald-400" />
              Restore User: {searchedUser?.fullName}
            </h3>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
                  Reason Code (Required)
                </label>
                <select
                  value={reasonCode}
                  onChange={(e) => setReasonCode(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="APPEAL_APPROVED">APPEAL_APPROVED</option>
                  <option value="MISTAKEN_IDENTITY">MISTAKEN_IDENTITY</option>
                  <option value="SUSPENSION_EXPIRED">SUSPENSION_EXPIRED</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
                  Reason Note (Optional)
                </label>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Justification or appeal ticket reference..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUnbanModalOpen(false)}
                  className="w-1/2 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-medium transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleUnban}
                  className="w-1/2 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-lg shadow-emerald-600/20 transition cursor-pointer"
                >
                  Confirm Restore
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
