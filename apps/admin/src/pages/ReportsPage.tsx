import { useState, useEffect } from "react";
import { reportsApi } from "../api/client.js";
import { StatusBadge } from "../components/StatusBadge.js";
import {
  FileText,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  Clock,
  Eye,
  RefreshCw,
} from "lucide-react";

export function ReportsPage() {
  const [reports, setReports] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [reasonFilter, setReasonFilter] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Detail Modal
  const [selectedReport, setSelectedReport] = useState<any | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  // Resolve Modal
  const [resolveTarget, setResolveTarget] = useState<any | null>(null);
  const [resolveAction, setResolveAction] = useState("actioned");
  const [resolveReasonCode, setResolveReasonCode] = useState("SCAM_CONFIRMED");
  const [resolveNote, setResolveNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchReports = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await reportsApi.list({
        status: statusFilter || undefined,
        reason: reasonFilter || undefined,
        page,
        limit: 15,
      });
      setReports(res.reports || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      setError(err.message || "Failed to load reports queue.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [page, statusFilter, reasonFilter]);

  const handleClaim = async (reportId: string) => {
    setError(null);
    try {
      await reportsApi.claim(reportId);
      await fetchReports();
      if (selectedReport && selectedReport._id === reportId) {
        const updated = await reportsApi.get(reportId);
        setSelectedReport(updated.report);
      }
    } catch (err: any) {
      setError(err.message || "Failed to claim report.");
    }
  };

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveTarget) return;

    setIsSubmitting(true);
    setError(null);
    try {
      await reportsApi.resolve(
        resolveTarget._id,
        resolveAction,
        resolveReasonCode,
        resolveNote.trim() || undefined
      );
      setResolveTarget(null);
      setResolveNote("");
      await fetchReports();
    } catch (err: any) {
      setError(err.message || "Failed to resolve report.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleViewDetail = async (reportId: string) => {
    try {
      const res = await reportsApi.get(reportId);
      setSelectedReport(res.report);
      setIsDetailOpen(true);
    } catch (err: any) {
      setError(err.message || "Failed to fetch report details.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-800/80">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <FileText className="w-5 h-5 text-amber-400" />
            Report Moderation Queue
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Review user-submitted complaints, investigate policy violations, and take resolution actions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchReports}
            disabled={isLoading}
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition cursor-pointer"
            title="Refresh list"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center gap-3 p-4 bg-slate-900/60 border border-slate-800/80 rounded-2xl">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-400">Status:</span>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="">All Statuses</option>
            <option value="open">Open</option>
            <option value="reviewed">Reviewed</option>
            <option value="dismissed">Dismissed</option>
            <option value="actioned">Actioned</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-400">Reason:</span>
          <select
            value={reasonFilter}
            onChange={(e) => {
              setReasonFilter(e.target.value);
              setPage(1);
            }}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="">All Reasons</option>
            <option value="spam">Spam</option>
            <option value="scam">Scam</option>
            <option value="harassment">Harassment</option>
            <option value="inappropriate">Inappropriate</option>
            <option value="misleading">Misleading</option>
            <option value="other">Other</option>
          </select>
        </div>

        <div className="ml-auto text-xs text-slate-500">
          Showing {reports.length} of {total} reports
        </div>
      </div>

      {/* Reports Table */}
      <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
              <tr>
                <th className="py-3.5 px-4">Report ID</th>
                <th className="py-3.5 px-4">Reason</th>
                <th className="py-3.5 px-4">Job Target</th>
                <th className="py-3.5 px-4">Claimed By</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Date</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {isLoading && reports.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    Loading reports queue...
                  </td>
                </tr>
              ) : reports.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No reports match the selected filters.
                  </td>
                </tr>
              ) : (
                reports.map((r) => (
                  <tr key={r._id} className="hover:bg-slate-800/30 transition">
                    <td className="py-3.5 px-4 font-mono text-[11px] text-slate-400">
                      {r._id?.slice(-8)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-semibold text-white capitalize">{r.reason}</span>
                      {r.details && (
                        <p className="text-[11px] text-slate-400 truncate max-w-xs mt-0.5">
                          {r.details}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="text-white font-medium">{r.job?.title || "Listing"}</span>
                      {r.job?.company && (
                        <span className="block text-[11px] text-slate-500">{r.job.company}</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      {r.claimedBy ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-indigo-400 bg-indigo-950/40 px-2 py-0.5 rounded border border-indigo-900/40">
                          <UserCheck className="w-3 h-3" />
                          Claimed
                        </span>
                      ) : (
                        <span className="text-slate-600">Unclaimed</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="py-3.5 px-4 text-slate-400 text-[11px]">
                      {new Date(r.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleViewDetail(r._id)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
                          title="View details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {!r.claimedBy && r.status === "open" && (
                          <button
                            onClick={() => handleClaim(r._id)}
                            className="px-2.5 py-1 rounded-lg bg-indigo-600/80 hover:bg-indigo-600 text-white text-[11px] font-semibold transition cursor-pointer"
                          >
                            Claim
                          </button>
                        )}
                        {r.status === "open" && (
                          <button
                            onClick={() => {
                              setResolveTarget(r);
                              setResolveAction("actioned");
                              setResolveReasonCode("SCAM_CONFIRMED");
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600/80 hover:bg-emerald-600 text-white text-[11px] font-semibold transition cursor-pointer"
                          >
                            Resolve
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {total > 15 && (
          <div className="p-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span>Page {page} of {Math.ceil(total / 15)}</span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded-lg text-white transition cursor-pointer"
              >
                Previous
              </button>
              <button
                disabled={page >= Math.ceil(total / 15)}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded-lg text-white transition cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Resolve Modal */}
      {resolveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              Resolve Report {resolveTarget._id?.slice(-8)}
            </h3>

            <form onSubmit={handleResolveSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
                  Resolution Action
                </label>
                <select
                  value={resolveAction}
                  onChange={(e) => setResolveAction(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="actioned">Actioned (Take Down / Penalized)</option>
                  <option value="reviewed">Reviewed (No Violation Found)</option>
                  <option value="dismissed">Dismissed (Invalid / Spurious)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
                  Reason Code
                </label>
                <select
                  value={resolveReasonCode}
                  onChange={(e) => setResolveReasonCode(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="SCAM_CONFIRMED">SCAM_CONFIRMED</option>
                  <option value="POLICY_VIOLATION">POLICY_VIOLATION</option>
                  <option value="FALSE_POSITIVE">FALSE_POSITIVE</option>
                  <option value="DUPLICATE_REPORT">DUPLICATE_REPORT</option>
                  <option value="INVESTIGATION_COMPLETE">INVESTIGATION_COMPLETE</option>
                  <option value="NO_ACTION_REQUIRED">NO_ACTION_REQUIRED</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
                  Resolution Note (Optional)
                </label>
                <textarea
                  rows={3}
                  value={resolveNote}
                  onChange={(e) => setResolveNote(e.target.value)}
                  placeholder="Details on findings or steps taken..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResolveTarget(null)}
                  className="w-1/2 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-medium transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-1/2 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-lg shadow-emerald-600/20 transition cursor-pointer"
                >
                  {isSubmitting ? "Submitting..." : "Confirm Resolution"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Drawer / Modal */}
      {isDetailOpen && selectedReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-400" />
                Report Details: {selectedReport._id}
              </h3>
              <StatusBadge status={selectedReport.status} />
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-950/60 rounded-xl border border-slate-800/80">
                <div>
                  <span className="text-slate-500 block">Reason:</span>
                  <span className="text-white font-semibold uppercase">{selectedReport.reason}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Submitted At:</span>
                  <span className="text-white">
                    {new Date(selectedReport.createdAt).toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Claim Status:</span>
                  <span className="text-white">
                    {selectedReport.claimedBy ? `Claimed at ${new Date(selectedReport.claimedAt).toLocaleTimeString()}` : "Unclaimed"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Reporter Privacy:</span>
                  <span className="text-emerald-400 font-medium">Redacted (Allow-list DTO)</span>
                </div>
              </div>

              <div>
                <span className="text-slate-400 font-semibold block mb-1">Report Details:</span>
                <p className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 text-slate-300 leading-relaxed">
                  {selectedReport.details || "No details provided by reporter."}
                </p>
              </div>

              {selectedReport.resolution && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
                  <span className="text-emerald-400 font-semibold block mb-1">Resolution:</span>
                  <div className="text-[11px] text-slate-300 space-y-1">
                    <p>Action: <strong className="text-white uppercase">{selectedReport.resolution.action}</strong></p>
                    <p>Reason Code: <strong className="text-white">{selectedReport.resolution.reasonCode}</strong></p>
                    {selectedReport.resolution.note && (
                      <p>Note: {selectedReport.resolution.note}</p>
                    )}
                    <p className="text-slate-400">Resolved at: {new Date(selectedReport.resolution.at).toLocaleString()}</p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                onClick={() => setIsDetailOpen(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-medium transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
