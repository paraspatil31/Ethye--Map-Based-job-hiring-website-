import { useState, useEffect } from "react";
import { metricsApi } from "../api/client.js";
import {
  Users,
  Briefcase,
  AlertTriangle,
  FileText,
  ShieldAlert,
  Clock,
  RefreshCw,
  ArrowUpRight,
} from "lucide-react";

interface MetricsData {
  usersByRole: {
    seeker: number;
    recruiter: number;
    admin: number;
    note: string;
  };
  activeJobs: number;
  flaggedJobs: number;
  openReports: number;
  scamDetectionCount: number;
  cachedAt: string;
}

interface DashboardPageProps {
  onNavigate: (tab: string) => void;
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const [metrics, setMetrics] = useState<MetricsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchMetrics = async () => {
    setIsRefreshing(true);
    try {
      const data = await metricsApi.get();
      setMetrics(data);
      setError(null);
    } catch (err: any) {
      setError(err.message || "Failed to load admin metrics.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
    // Refresh every 60 seconds
    const interval = setInterval(fetchMetrics, 60000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-6">
      {/* Top Banner / Info */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-800/80">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">System Overview</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time platform metrics, moderation queues, and threat monitoring.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {metrics && (
            <span className="text-[11px] text-slate-400 flex items-center gap-1.5 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-lg">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              Cached at: {new Date(metrics.cachedAt).toLocaleTimeString()}
            </span>
          )}
          <button
            onClick={fetchMetrics}
            disabled={isRefreshing}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition cursor-pointer"
            title="Refresh metrics"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm">
          {error}
        </div>
      )}

      {isLoading && !metrics ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 bg-slate-900/50 border border-slate-800/80 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : metrics ? (
        <>
          {/* Key Moderation Metrics Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Open Reports */}
            <div
              onClick={() => onNavigate("reports")}
              className="group p-5 bg-slate-900/80 hover:bg-slate-900 border border-slate-800/80 hover:border-amber-500/40 rounded-2xl shadow-lg transition cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Open Reports
                </span>
                <span className="p-2 rounded-xl bg-amber-500/10 text-amber-400 group-hover:scale-105 transition">
                  <FileText className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between">
                <span className="text-3xl font-extrabold text-white tracking-tight">
                  {metrics.openReports}
                </span>
                <span className="text-xs text-amber-400 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                  View queue <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">TRUST-001 User submitted complaints</p>
            </div>

            {/* Flagged Jobs */}
            <div
              onClick={() => onNavigate("jobs")}
              className="group p-5 bg-slate-900/80 hover:bg-slate-900 border border-slate-800/80 hover:border-rose-500/40 rounded-2xl shadow-lg transition cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Flagged Jobs
                </span>
                <span className="p-2 rounded-xl bg-rose-500/10 text-rose-400 group-hover:scale-105 transition">
                  <AlertTriangle className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between">
                <span className="text-3xl font-extrabold text-white tracking-tight">
                  {metrics.flaggedJobs}
                </span>
                <span className="text-xs text-rose-400 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                  Review <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">TRUST-002 Flagged for moderation review</p>
            </div>

            {/* Active Jobs */}
            <div
              onClick={() => onNavigate("jobs")}
              className="group p-5 bg-slate-900/80 hover:bg-slate-900 border border-slate-800/80 hover:border-emerald-500/40 rounded-2xl shadow-lg transition cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Active Listings
                </span>
                <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 group-hover:scale-105 transition">
                  <Briefcase className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between">
                <span className="text-3xl font-extrabold text-white tracking-tight">
                  {metrics.activeJobs}
                </span>
                <span className="text-xs text-emerald-400 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                  View all <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">Publicly visible job postings</p>
            </div>

            {/* Scam Detections */}
            <div className="p-5 bg-slate-900/80 border border-slate-800/80 rounded-2xl shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Scam Detections
                </span>
                <span className="p-2 rounded-xl bg-purple-500/10 text-purple-400">
                  <ShieldAlert className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-3">
                <span className="text-3xl font-extrabold text-white tracking-tight">
                  {metrics.scamDetectionCount}
                </span>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">Automated keyword & pattern triggers</p>
            </div>
          </div>

          {/* User Distribution Card */}
          <div className="p-6 bg-slate-900/80 border border-slate-800/80 rounded-2xl shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400">
                  <Users className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-white">Users by Canonical Role</h2>
                  <p className="text-[11px] text-slate-400">Aggregate platform accounts breakdown</p>
                </div>
              </div>
              <button
                onClick={() => onNavigate("users")}
                className="text-xs text-indigo-400 hover:text-indigo-300 font-medium flex items-center gap-1 cursor-pointer"
              >
                Lookup Users <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/80">
                <span className="text-xs text-slate-400 font-medium">Job Seekers</span>
                <p className="text-2xl font-bold text-white mt-1">
                  {metrics.usersByRole.seeker.toLocaleString()}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/80">
                <span className="text-xs text-slate-400 font-medium">Recruiters / Employers</span>
                <p className="text-2xl font-bold text-white mt-1">
                  {metrics.usersByRole.recruiter.toLocaleString()}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/80">
                <span className="text-xs text-slate-400 font-medium">Platform Administrators</span>
                <p className="text-2xl font-bold text-indigo-400 mt-1">
                  {metrics.usersByRole.admin.toLocaleString()}
                </p>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-800/60 text-[11px] text-slate-500">
              ℹ️ {metrics.usersByRole.note}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
