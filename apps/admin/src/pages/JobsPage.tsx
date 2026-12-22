import { useState, useEffect } from "react";
import { jobsApi } from "../api/client.js";
import { useAdminAuth } from "../context/AuthContext.js";
import { StatusBadge } from "../components/StatusBadge.js";
import {
  Briefcase,
  AlertTriangle,
  CheckCircle2,
  PauseCircle,
  Trash2,
  RotateCcw,
  UserCheck,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

export function JobsPage() {
  const { promptReauth } = useAdminAuth();
  const [jobs, setJobs] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [moderationStatusFilter, setModerationStatusFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Action Dialog
  const [targetJob, setTargetJob] = useState<any | null>(null);
  const [actionType, setActionType] = useState<string>("");
  const [reasonCode, setReasonCode] = useState<string>("SCAM_PREVENTION");
  const [actionNote, setActionNote] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchJobs = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await jobsApi.list({
        moderationStatus: moderationStatusFilter || undefined,
        status: statusFilter || undefined,
        page,
        limit: 15,
      });
      setJobs(res.jobs || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      setError(err.message || "Failed to load jobs list.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, [page, moderationStatusFilter, statusFilter]);

  const handleActionClick = (job: any, action: string) => {
    setTargetJob(job);
    setActionType(action);
    setActionNote("");

    // Set sensible default reason code
    if (action === "suspend" || action === "remove") {
      setReasonCode("SCAM_PREVENTION");
    } else if (action === "clear" || action === "restore") {
      setReasonCode("LEGITIMATE_JOB_VERIFIED");
    } else {
      setReasonCode("UNDER_INVESTIGATION");
    }
  };

  const executeJobAction = async () => {
    if (!targetJob || !actionType) return;
    setIsSubmitting(true);
    setError(null);

    const runCall = async () => {
      await jobsApi.moderate(
        targetJob._id,
        actionType,
        reasonCode,
        actionNote.trim() || undefined
      );
      setTargetJob(null);
      await fetchJobs();
    };

    try {
      // Destructive actions require reauth elevation (remove, suspend, restore)
      if (["remove", "suspend", "restore"].includes(actionType)) {
        promptReauth(runCall);
      } else {
        await runCall();
      }
    } catch (err: any) {
      setError(err.message || `Failed to ${actionType} job.`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-800/80">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-indigo-400" />
            Job Listings & Content Moderation
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Audit job listings, process flagged items, and enforce platform takedown actions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchJobs}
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
          <span className="text-xs font-semibold text-slate-400">Moderation:</span>
          <select
            value={moderationStatusFilter}
            onChange={(e) => {
              setModerationStatusFilter(e.target.value);
              setPage(1);
            }}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="">All Moderation</option>
            <option value="clean">Clean</option>
            <option value="flagged">Flagged</option>
            <option value="under_review">Under Review</option>
            <option value="actioned">Actioned</option>
          </select>
        </div>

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
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="filled">Filled</option>
            <option value="removed">Removed</option>
          </select>
        </div>

        <div className="ml-auto text-xs text-slate-500">
          Showing {jobs.length} of {total} jobs
        </div>
      </div>

      {/* Jobs Table */}
      <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
              <tr>
                <th className="py-3.5 px-4">Title & Company</th>
                <th className="py-3.5 px-4">Location</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Moderation Status</th>
                <th className="py-3.5 px-4">Moderation Log</th>
                <th className="py-3.5 px-4 text-right">Moderation Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {isLoading && jobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    Loading jobs list...
                  </td>
                </tr>
              ) : jobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    No jobs match the selected filters.
                  </td>
                </tr>
              ) : (
                jobs.map((j) => (
                  <tr key={j._id} className="hover:bg-slate-800/30 transition">
                    <td className="py-3.5 px-4">
                      <span className="font-semibold text-white block">{j.title}</span>
                      <span className="text-[11px] text-slate-400">{j.company || "Independent Employer"}</span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-400">
                      {j.location?.city ? `${j.location.city}, ${j.location.state || ""}` : "Remote / Area"}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={j.status} />
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={j.moderationStatus} />
                    </td>
                    <td className="py-3.5 px-4 text-[11px] text-slate-400">
                      {j.moderation?.reasonCode ? (
                        <div>
                          <span className="font-semibold text-indigo-300">{j.moderation.reasonCode}</span>
                          {j.moderation.note && (
                            <span className="block text-slate-500 truncate max-w-xs">{j.moderation.note}</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-600">None</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {/* Transition Table Actions */}
                        {(j.moderationStatus === "clean" || j.moderationStatus === "flagged") && (
                          <button
                            onClick={() => handleActionClick(j, "claim")}
                            className="px-2 py-1 rounded-lg bg-indigo-600/80 hover:bg-indigo-600 text-white text-[11px] font-semibold transition cursor-pointer"
                            title="Claim listing for review"
                          >
                            <UserCheck className="w-3.5 h-3.5 inline mr-1" />
                            Claim
                          </button>
                        )}

                        {j.moderationStatus === "under_review" && (
                          <button
                            onClick={() => handleActionClick(j, "clear")}
                            className="px-2 py-1 rounded-lg bg-emerald-600/80 hover:bg-emerald-600 text-white text-[11px] font-semibold transition cursor-pointer"
                            title="Clear flag and mark clean"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />
                            Clear
                          </button>
                        )}

                        {(j.moderationStatus === "under_review" || j.moderationStatus === "flagged") && (
                          <>
                            <button
                              onClick={() => handleActionClick(j, "suspend")}
                              className="px-2 py-1 rounded-lg bg-amber-600/80 hover:bg-amber-600 text-white text-[11px] font-semibold transition cursor-pointer"
                              title="Temporarily pause job"
                            >
                              <PauseCircle className="w-3.5 h-3.5 inline mr-1" />
                              Suspend
                            </button>
                            <button
                              onClick={() => handleActionClick(j, "remove")}
                              className="px-2 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white text-[11px] font-semibold transition cursor-pointer"
                              title="Permanently remove job"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline mr-1" />
                              Remove
                            </button>
                          </>
                        )}

                        {j.moderationStatus === "actioned" && (
                          <button
                            onClick={() => handleActionClick(j, "restore")}
                            className="px-2 py-1 rounded-lg bg-purple-600/80 hover:bg-purple-600 text-white text-[11px] font-semibold transition cursor-pointer"
                            title="Restore removed/paused listing"
                          >
                            <RotateCcw className="w-3.5 h-3.5 inline mr-1" />
                            Restore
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

      {/* Action Dialog */}
      {targetJob && actionType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-400" />
              Confirm {actionType.toUpperCase()}: {targetJob.title}
            </h3>

            <p className="text-xs text-slate-400 leading-relaxed">
              Applying <strong>{actionType}</strong> will enforce status transitions per ADMIN-001 policy rules and notify the recruiter.
            </p>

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
                  <option value="SCAM_PREVENTION">SCAM_PREVENTION</option>
                  <option value="POLICY_VIOLATION">POLICY_VIOLATION</option>
                  <option value="MISLEADING_INFORMATION">MISLEADING_INFORMATION</option>
                  <option value="DISCRIMINATORY_CONTENT">DISCRIMINATORY_CONTENT</option>
                  <option value="LEGITIMATE_JOB_VERIFIED">LEGITIMATE_JOB_VERIFIED</option>
                  <option value="UNDER_INVESTIGATION">UNDER_INVESTIGATION</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
                  Moderator Note (Optional)
                </label>
                <textarea
                  rows={3}
                  value={actionNote}
                  onChange={(e) => setActionNote(e.target.value)}
                  placeholder="Reasoning, ticket reference, or investigation details..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTargetJob(null)}
                  className="w-1/2 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-medium transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={executeJobAction}
                  disabled={isSubmitting}
                  className="w-1/2 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-lg shadow-indigo-600/20 transition cursor-pointer"
                >
                  {isSubmitting ? "Processing..." : `Execute ${actionType}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
