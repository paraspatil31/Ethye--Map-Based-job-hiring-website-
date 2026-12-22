import { useState, useEffect } from "react";
import { auditApi } from "../api/client.js";
import {
  Shield,
  Clock,
  Filter,
  Eye,
  RefreshCw,
  AlertCircle,
  FileCheck2,
} from "lucide-react";

export function AuditLogPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [targetTypeFilter, setTargetTypeFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Snapshot modal
  const [selectedLog, setSelectedLog] = useState<any | null>(null);

  const fetchLogs = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await auditApi.list({
        targetType: targetTypeFilter || undefined,
        action: actionFilter || undefined,
        page,
        limit: 20,
      });
      setLogs(res.logs || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      setError(err.message || "Failed to load audit trail.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [page, targetTypeFilter, actionFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-800/80">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <Shield className="w-5 h-5 text-indigo-400" />
            Append-Only Administrative Audit Log
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Cryptographically sealed and tamper-evident audit history of all administrative moderation actions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchLogs}
            disabled={isLoading}
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition cursor-pointer"
            title="Refresh logs"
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

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 p-4 bg-slate-900/60 border border-slate-800/80 rounded-2xl">
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-500" />
          <span className="text-xs font-semibold text-slate-400">Target Type:</span>
          <select
            value={targetTypeFilter}
            onChange={(e) => {
              setTargetTypeFilter(e.target.value);
              setPage(1);
            }}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="">All Types</option>
            <option value="job">Job</option>
            <option value="user">User</option>
            <option value="report">Report</option>
            <option value="auth">Auth</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-400">Action:</span>
          <input
            type="text"
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            placeholder="e.g. BAN_USER, REMOVE_JOB..."
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div className="ml-auto text-xs text-slate-500">
          Showing {logs.length} of {total} audit records
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
              <tr>
                <th className="py-3.5 px-4">Timestamp</th>
                <th className="py-3.5 px-4">Action</th>
                <th className="py-3.5 px-4">Target Type</th>
                <th className="py-3.5 px-4">Target ID</th>
                <th className="py-3.5 px-4">Reason Code</th>
                <th className="py-3.5 px-4">Actor ID</th>
                <th className="py-3.5 px-4 text-right">Snapshot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium font-mono text-[11px]">
              {isLoading && logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500 font-sans text-xs">
                    Loading audit trail...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500 font-sans text-xs">
                    No audit records match criteria.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l._id} className="hover:bg-slate-800/30 transition">
                    <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap">
                      {new Date(l.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-bold text-white bg-slate-800 px-2 py-0.5 rounded text-[10px]">
                        {l.action}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 uppercase text-indigo-400 text-[10px]">
                      {l.targetType}
                    </td>
                    <td className="py-3.5 px-4 text-slate-400 select-all">
                      {l.targetId?.slice(-8) || "N/A"}
                    </td>
                    <td className="py-3.5 px-4 text-slate-300 font-sans">
                      {l.reasonCode}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">
                      {l.actorId?.slice(-8) || "SYSTEM"}
                    </td>
                    <td className="py-3.5 px-4 text-right font-sans">
                      <button
                        onClick={() => setSelectedLog(l)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
                        title="View allow-listed snapshot diff"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {total > 20 && (
          <div className="p-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span>Page {page} of {Math.ceil(total / 20)}</span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded-lg text-white transition cursor-pointer"
              >
                Previous
              </button>
              <button
                disabled={page >= Math.ceil(total / 20)}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded-lg text-white transition cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Snapshot Diff Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-indigo-400" />
                Audit Snapshot: {selectedLog.action}
              </h3>
              <span className="text-xs text-slate-500 font-mono">
                {new Date(selectedLog.createdAt).toLocaleTimeString()}
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-950/60 rounded-xl border border-slate-800/80">
                <div>
                  <span className="text-slate-500 block">Target:</span>
                  <span className="text-white font-mono text-[11px]">{selectedLog.targetType} / {selectedLog.targetId}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Actor:</span>
                  <span className="text-white font-mono text-[11px]">{selectedLog.actorId}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Reason Code:</span>
                  <span className="text-indigo-400 font-semibold">{selectedLog.reasonCode}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">IP Address:</span>
                  <span className="text-slate-400 font-mono text-[11px]">{selectedLog.ip || "Redacted / Internal"}</span>
                </div>
              </div>

              {selectedLog.note && (
                <div>
                  <span className="text-slate-400 font-semibold block mb-1">Administrative Note:</span>
                  <p className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 text-slate-300">
                    {selectedLog.note}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div>
                  <span className="text-slate-400 font-semibold block mb-1">Before Snapshot:</span>
                  <pre className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-[10px] text-slate-300 font-mono overflow-x-auto max-h-48">
                    {selectedLog.before ? JSON.stringify(selectedLog.before, null, 2) : "null"}
                  </pre>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block mb-1">After Snapshot:</span>
                  <pre className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-[10px] text-emerald-400 font-mono overflow-x-auto max-h-48">
                    {selectedLog.after ? JSON.stringify(selectedLog.after, null, 2) : "null"}
                  </pre>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                onClick={() => setSelectedLog(null)}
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
