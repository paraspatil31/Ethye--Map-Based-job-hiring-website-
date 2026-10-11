import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  MapPin,
  Briefcase,
  Clock,
  CheckCircle2,
  XCircle,
  Hourglass,
  CalendarClock,
  Search,
  Loader2,
  Ban,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { getUser } from "@/lib/api";
import {
  applicationsApi,
  type Application,
  type ApplicationStatus,
} from "@/api/applications";

const STATUS_CONFIG: Record<
  ApplicationStatus,
  { label: string; icon: typeof CheckCircle2; className: string }
> = {
  applied: {
    label: "Applied",
    icon: Hourglass,
    className: "bg-slate-50 text-slate-700 border-slate-200",
  },
  reviewing: {
    label: "Under Review",
    icon: Clock,
    className: "bg-blue-50 text-blue-700 border-blue-200",
  },
  interview: {
    label: "Interview",
    icon: CalendarClock,
    className: "bg-amber-50 text-amber-700 border-amber-200",
  },
  offer: {
    label: "Offer Received!",
    icon: CheckCircle2,
    className: "bg-green-50 text-green-700 border-green-200",
  },
  rejected: {
    label: "Not Selected",
    icon: XCircle,
    className: "bg-red-50 text-red-600 border-red-200",
  },
  withdrawn: {
    label: "Withdrawn",
    icon: Ban,
    className: "bg-gray-100 text-gray-500 border-gray-200",
  },
};

export default function AppliedJobs() {
  const [, navigate] = useLocation();
  const user = getUser();
  const [search, setSearch] = useState("");
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      navigate("/auth");
      return;
    }

    let active = true;
    (async () => {
      try {
        setLoading(true);
        const res = await applicationsApi.getMyApplications();
        if (active) {
          setApplications(res.applications ?? []);
        }
      } catch (err) {
        console.error("Failed to load applications:", err);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [user?.id]);

  const handleWithdraw = async (applicationId: string) => {
    try {
      setWithdrawingId(applicationId);
      const res = await applicationsApi.withdraw(applicationId);
      setApplications((prev) =>
        prev.map((app) =>
          app._id === applicationId ? { ...app, status: res.application.status } : app
        )
      );
    } catch (err) {
      console.error("Failed to withdraw application:", err);
    } finally {
      setWithdrawingId(null);
    }
  };

  const filtered = applications.filter((app) => {
    const job = typeof app.jobId === "object" && app.jobId !== null ? app.jobId : null;
    const title = job?.title ?? "";
    const company = job?.company ?? "";
    const q = search.toLowerCase();
    return !search || title.toLowerCase().includes(q) || company.toLowerCase().includes(q);
  });

  return (
    <div className="min-h-screen bg-[#f8fafc] font-sans">
      {/* Top bar */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-border/40 shadow-sm">
        <div className="container mx-auto px-4 h-14 flex items-center gap-3">
          <button
            onClick={() => window.history.back()}
            className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-muted-foreground hover:bg-secondary/80 transition-colors flex-shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            <Link href="/" className="flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-primary" />
              <span className="font-extrabold text-sm tracking-tight">JobNearby</span>
            </Link>
            <span className="text-muted-foreground/40 text-sm">/</span>
            <span className="text-sm font-semibold">Applied Jobs</span>
          </div>
          {applications.length > 0 && (
            <div className="ml-auto relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search applications…"
                className="pl-8 h-8 w-48 rounded-full bg-secondary border-0 text-xs"
              />
            </div>
          )}
        </div>
      </header>

      <div className="container mx-auto px-4 py-8 max-w-2xl">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-muted-foreground gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm">Loading your applications…</p>
          </div>
        ) : applications.length === 0 ? (
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="flex flex-col items-center justify-center py-24 text-center"
          >
            <div className="w-20 h-20 rounded-3xl bg-primary/10 flex items-center justify-center mb-6">
              <Briefcase className="w-10 h-10 text-primary/50" />
            </div>
            <h2 className="text-xl font-extrabold mb-2">No applications yet</h2>
            <p className="text-muted-foreground text-sm max-w-xs leading-relaxed mb-8">
              Jobs you apply to will appear here with live hiring status. Browse available positions and start applying!
            </p>
            <button
              onClick={() => navigate("/explore")}
              className="flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-full font-semibold text-sm hover:bg-primary/90 transition-colors shadow-sm"
            >
              <MapPin className="w-4 h-4" /> Browse Jobs on Map
            </button>
          </motion.div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-extrabold text-lg">Your Applications</h2>
              <span className="px-3 py-0.5 rounded-full bg-primary/10 text-primary text-sm font-bold">
                {filtered.length}
              </span>
            </div>
            <AnimatePresence>
              {filtered.map((app, i) => {
                const job = typeof app.jobId === "object" && app.jobId !== null ? app.jobId : null;
                const statusConfig = STATUS_CONFIG[app.status] ?? STATUS_CONFIG.applied;
                const Icon = statusConfig.icon;
                const appliedDate = app.createdAt
                  ? new Date(app.createdAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })
                  : "Recently";

                return (
                  <motion.div
                    key={app._id}
                    initial={{ y: 12, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ delay: i * 0.05 }}
                    className="bg-white/80 backdrop-blur-sm border border-white/60 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all group"
                  >
                    <div className="flex items-start gap-4">
                      <div className="w-11 h-11 rounded-xl bg-primary/15 text-primary flex items-center justify-center text-sm font-extrabold flex-shrink-0">
                        {(job?.company || "JN").slice(0, 2).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-sm group-hover:text-primary transition-colors">
                              {job?.title || "Job Listing"}
                            </p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {job?.company || "Company"}
                            </p>
                          </div>
                          <span
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${statusConfig.className}`}
                          >
                            <Icon className="w-3 h-3" />
                            {statusConfig.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-2 flex-wrap text-[10px] text-muted-foreground">
                          {job?.location && (
                            <span className="flex items-center gap-1">
                              <MapPin className="w-2.5 h-2.5" />
                              {job.location}
                            </span>
                          )}
                          {job?.type && (
                            <>
                              <span>·</span>
                              <span>{job.type}</span>
                            </>
                          )}
                          {job?.salary && (
                            <>
                              <span>·</span>
                              <span>💰 {job.salary}</span>
                            </>
                          )}
                        </div>
                        {app.note && (
                          <p className="mt-2 text-xs text-muted-foreground bg-secondary/50 p-2 rounded-lg">
                            Note: {app.note}
                          </p>
                        )}
                        <div className="flex items-center justify-between mt-3 pt-3 border-t border-border/30">
                          <span className="text-[10px] text-muted-foreground/60">
                            Applied {appliedDate}
                          </span>
                          {app.status !== "withdrawn" && app.status !== "rejected" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleWithdraw(app._id)}
                              disabled={withdrawingId === app._id}
                              className="h-7 text-xs text-red-500 hover:text-red-600 hover:bg-red-50 rounded-lg px-2.5"
                            >
                              {withdrawingId === app._id ? (
                                <Loader2 className="w-3 h-3 animate-spin mr-1" />
                              ) : null}
                              Withdraw
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}
