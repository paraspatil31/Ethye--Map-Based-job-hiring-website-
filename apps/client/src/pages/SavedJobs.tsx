import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  MapPin,
  Bookmark,
  DollarSign,
  Trash2,
  Search,
  ExternalLink,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { getUser } from "@/lib/api";
import { applicationsApi, type SavedJob } from "@/api/applications";
import { useToast } from "@/hooks/use-toast";

const BG_COLORS = [
  "bg-blue-500",
  "bg-purple-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-cyan-500",
];

export default function SavedJobs() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const user = getUser();
  const [search, setSearch] = useState("");
  const [savedList, setSavedList] = useState<SavedJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [appliedIds, setAppliedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!user) {
      navigate("/auth");
      return;
    }

    let active = true;
    (async () => {
      try {
        setLoading(true);
        const [savedRes, appsRes] = await Promise.all([
          applicationsApi.getMySavedJobs(),
          applicationsApi.getMyApplications().catch(() => ({ applications: [] })),
        ]);
        if (active) {
          setSavedList(savedRes.savedJobs ?? []);
          const applied = new Set(
            (appsRes.applications ?? []).map((app) =>
              typeof app.jobId === "object" ? app.jobId._id : app.jobId
            )
          );
          setAppliedIds(applied);
        }
      } catch (err) {
        console.error("Failed to load saved jobs:", err);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [user?.id]);

  const remove = async (jobId: string) => {
    try {
      setRemovingId(jobId);
      await applicationsApi.unsaveJob(jobId);
      setSavedList((p) => p.filter((item) => item.jobId?._id !== jobId));
      toast({
        title: "Job Removed",
        description: "Removed from your saved jobs list.",
      });
    } catch (err) {
      console.error("Failed to unsave job:", err);
    } finally {
      setRemovingId(null);
    }
  };

  const handleApply = async (jobId: string) => {
    try {
      setApplyingId(jobId);
      await applicationsApi.apply(jobId);
      setAppliedIds((prev) => new Set([...prev, jobId]));
      toast({
        title: "Application Sent! 🎉",
        description: "Your application has been submitted successfully.",
      });
    } catch (err: any) {
      console.error("Failed to apply to job:", err);
      toast({
        title: "Application Failed",
        description: err?.message || "Could not apply for this job",
        variant: "destructive",
      });
    } finally {
      setApplyingId(null);
    }
  };

  const filtered = savedList.filter((item) => {
    const job = item.jobId;
    if (!job) return false;
    const q = search.toLowerCase();
    return (
      !search ||
      (job.title && job.title.toLowerCase().includes(q)) ||
      (job.company && job.company.toLowerCase().includes(q)) ||
      (job.location && job.location.toLowerCase().includes(q))
    );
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
            <span className="text-sm font-semibold">Saved Jobs</span>
          </div>
          {savedList.length > 0 && (
            <div className="ml-auto relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search saved jobs…"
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
            <p className="text-sm">Loading your saved jobs…</p>
          </div>
        ) : savedList.length === 0 ? (
          /* Empty state */
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="flex flex-col items-center justify-center py-24 text-center"
          >
            <div className="w-20 h-20 rounded-3xl bg-amber-50 flex items-center justify-center mb-6">
              <Bookmark className="w-10 h-10 text-amber-400" />
            </div>
            <h2 className="text-xl font-extrabold mb-2">No saved jobs yet</h2>
            <p className="text-muted-foreground text-sm max-w-xs leading-relaxed mb-8">
              Bookmark jobs you're interested in and come back to apply when you're ready.
            </p>
            <button
              onClick={() => navigate("/explore")}
              className="flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-full font-semibold text-sm hover:bg-primary/90 transition-colors shadow-sm"
            >
              <MapPin className="w-4 h-4" /> Find Jobs to Save
            </button>
          </motion.div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-extrabold text-lg">Saved Jobs</h2>
              <span className="px-3 py-0.5 rounded-full bg-amber-50 text-amber-700 text-sm font-bold border border-amber-200">
                {filtered.length} saved
              </span>
            </div>
            <AnimatePresence>
              {filtered.map((item, i) => {
                const job = item.jobId;
                if (!job) return null;
                const isApplied = appliedIds.has(job._id);
                const color = BG_COLORS[i % BG_COLORS.length];
                const savedDate = item.createdAt
                  ? new Date(item.createdAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })
                  : "Recently";

                return (
                  <motion.div
                    key={item._id}
                    initial={{ y: 12, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ delay: i * 0.05 }}
                    className="bg-white/80 backdrop-blur-sm border border-white/60 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all group"
                  >
                    <div className="flex items-start gap-4">
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center text-white text-sm font-extrabold flex-shrink-0 ${color}`}
                      >
                        {(job.company || "JN").slice(0, 2).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm group-hover:text-primary transition-colors">
                          {job.title}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">{job.company}</p>
                        <div className="flex items-center gap-2 mt-2 flex-wrap">
                          {job.location && (
                            <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                              <MapPin className="w-2.5 h-2.5" />
                              {job.location}
                            </span>
                          )}
                          {job.salary && (
                            <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                              <DollarSign className="w-2.5 h-2.5" />
                              {job.salary}
                            </span>
                          )}
                          {job.type && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-secondary text-muted-foreground">
                              {job.type}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-muted-foreground/60 mt-2">
                          Saved {savedDate}
                        </p>
                      </div>
                      <div className="flex flex-col gap-1.5 ml-2">
                        <button
                          title="Remove from saved"
                          onClick={() => remove(job._id)}
                          disabled={removingId === job._id}
                          className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors disabled:opacity-50"
                        >
                          {removingId === job._id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          title="View on Map"
                          onClick={() => navigate(`/explore?job=${job._id}`)}
                          className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-muted-foreground hover:bg-primary/10 hover:text-primary transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {isApplied ? (
                      <div className="w-full h-8 text-xs font-semibold mt-3 rounded-lg bg-green-50 text-green-700 flex items-center justify-center gap-1.5 border border-green-200">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Applied
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        onClick={() => handleApply(job._id)}
                        disabled={applyingId === job._id}
                        className="w-full h-8 text-xs font-semibold mt-3"
                      >
                        {applyingId === job._id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
                        ) : null}
                        Apply Now
                      </Button>
                    )}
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
