import { useState, useEffect } from "react";
import { useRoute, useLocation, Link } from "wouter";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import {
  MapPin,
  ArrowLeft,
  Share2,
  Bookmark,
  Check,
  Building2,
  Clock,
  Briefcase,
  IndianRupee,
  Users,
  Phone,
  MessageCircle,
  ExternalLink,
  Loader2,
  Copy,
  AlertCircle,
  FileText,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getUser } from "@/lib/api";
import { jobsApi, type Job, formatJobSalary } from "@/api/jobs";
import { applicationsApi } from "@/api/applications";
import { QuickApplyModal } from "@/components/QuickApplyModal";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { categoryLabel } from "@/lib/categories";
import { useToast } from "@/hooks/use-toast";

const TYPE_COLORS: Record<string, string> = {
  "full-time": "bg-green-100 text-green-700 border-green-200",
  "part-time": "bg-blue-100 text-blue-700 border-blue-200",
  contract: "bg-orange-100 text-orange-700 border-orange-200",
  freelance: "bg-purple-100 text-purple-700 border-purple-200",
  internship: "bg-teal-100 text-teal-700 border-teal-200",
  "daily-wage": "bg-amber-100 text-amber-700 border-amber-200",
};

export default function JobDetail() {
  const { t, i18n } = useTranslation(["jobs", "common", "safety", "categories"]);
  const [, params] = useRoute("/jobs/:id");
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const user = getUser();

  const jobId = params?.id;

  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isSaved, setIsSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const [isApplied, setIsApplied] = useState(false);
  const [showApplyModal, setShowApplyModal] = useState(false);

  useEffect(() => {
    if (!jobId) return;
    setLoading(true);
    jobsApi
      .get(jobId)
      .then((data) => {
        setJob(data);
        setError(null);
      })
      .catch((err) => {
        setError(err.message || "Job not found");
      })
      .finally(() => setLoading(false));
  }, [jobId]);

  const isSeeker =
    !user ||
    user.activeRole === "seeker" ||
    user.role === "seeker" ||
    user.roles?.includes("seeker");

  // Check saved and applied state for logged in seekers
  useEffect(() => {
    if (!jobId || !user || !isSeeker) return;

    applicationsApi
      .getMySavedJobs()
      .then((res: { savedJobs: Array<{ jobId?: { _id: string } }> }) => {
        const found = res.savedJobs.some((s) => s.jobId?._id === jobId);
        setIsSaved(found);
      })
      .catch(() => {});

    applicationsApi
      .getMyApplications()
      .then((res) => {
        const found = res.applications.some((a) =>
          typeof a.jobId === "object" ? a.jobId?._id === jobId : a.jobId === jobId
        );
        setIsApplied(found);
      })
      .catch(() => {});
  }, [jobId, user?.id]);

  const handleShare = async () => {
    const url = window.location.href;
    const title = job ? `${job.title} at ${job.company}` : "Job on JobNearby";
    if (navigator.share) {
      try {
        await navigator.share({ title, text: `Check out this opening: ${title}`, url });
        return;
      } catch {
        // user cancelled or share failed, fallback to copy
      }
    }
    await navigator.clipboard.writeText(url);
    toast({
      title: "Link Copied! 📋",
      description: "Job posting URL copied to clipboard.",
    });
  };

  const handleWhatsAppShare = () => {
    if (!job) return;
    const currentLng = i18n.language || "en";
    const url = `${window.location.origin}/jobs/${job._id || jobId}?lng=${currentLng}`;
    let text = `Check out this job opening on JobNearby!\n*${job.title}* at *${job.company}*\nLocation: ${job.location}\nPay: ${formatJobSalary(job)}\n\nApply here: ${url}`;
    if (currentLng === "hi") {
      text = `JobNearby पर यह नई नौकरी देखें!\n*${job.title}* (${job.company})\nस्थान: ${job.location}\nवेतन: ${formatJobSalary(job)}\n\nअप्लाई करें: ${url}`;
    } else if (currentLng === "mr") {
      text = `JobNearby वर ही नवीन नोकरी पहा!\n*${job.title}* (${job.company})\nठिकाण: ${job.location}\nपगार: ${formatJobSalary(job)}\n\nअप्लाय करा: ${url}`;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };

  const handleToggleSave = async () => {
    if (!user) {
      navigate("/auth?mode=login");
      return;
    }
    if (!jobId || saving) return;
    setSaving(true);
    try {
      if (isSaved) {
        await applicationsApi.unsaveJob(jobId);
        setIsSaved(false);
        toast({ title: "Bookmark Removed", description: "Job removed from saved list." });
      } else {
        await applicationsApi.saveJob(jobId);
        setIsSaved(true);
        toast({ title: "Job Saved! 🔖", description: "You can view this job anytime under Saved Jobs." });
      }
    } catch (err: unknown) {
      toast({
        title: "Action Failed",
        description: (err as Error)?.message || "Could not update bookmark",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const isOwner = user && job && String(job.recruiter) === user.id;

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50">
        <Loader2 className="w-10 h-10 animate-spin text-primary opacity-50 mb-3" />
        <p className="text-sm font-medium text-muted-foreground">{t("common:loading")}</p>
      </div>
    );
  }

  if (error || !job) {
    const isOffline = typeof navigator !== "undefined" && !navigator.onLine;

    return (
      <div data-testid="job-detail-offline-fallback" className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <div className={`w-14 h-14 rounded-full flex items-center justify-center mb-4 ${isOffline ? "bg-amber-100 text-amber-600" : "bg-rose-100 text-rose-600"}`}>
          {isOffline ? <WifiOff className="w-7 h-7" /> : <AlertCircle className="w-7 h-7" />}
        </div>
        <h2 className="text-xl font-bold text-slate-900 mb-2">
          {isOffline ? t("common:offlineBanner", "You're offline") : t("jobs:closedJob")}
        </h2>
        <p className="text-sm text-muted-foreground max-w-sm mb-6">
          {isOffline
            ? "This job has not been cached on your device yet. Reconnect to the internet to view details, or browse saved jobs."
            : "This job may have been filled, removed, or expired."}
        </p>
        <div className="flex items-center gap-3">
          {isOffline && (
            <Button
              onClick={() => {
                if (jobId) {
                  setLoading(true);
                  jobsApi.get(jobId).then(setJob).catch(() => {}).finally(() => setLoading(false));
                }
              }}
              variant="outline"
              className="rounded-xl font-bold gap-2"
            >
              {t("common:retry", "Retry")}
            </Button>
          )}
          <Link href="/explore">
            <Button className="rounded-xl font-bold gap-2">
              <ArrowLeft className="w-4 h-4" /> {t("common:back")}
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const companyInitials = job.company
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="min-h-screen bg-slate-50/70 font-sans pb-16">
      {/* ── Top Bar ── */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-border/50 px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => window.history.back()}
            className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-muted-foreground hover:bg-secondary/80 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <Link href="/" className="flex items-center gap-1.5">
            <div className="w-6 h-6 rounded-md bg-primary/15 flex items-center justify-center text-primary">
              <MapPin className="w-3.5 h-3.5" strokeWidth={2.5} />
            </div>
            <span className="font-extrabold text-sm tracking-tight">JobNearby</span>
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <LanguageSwitcher variant="pill" />
          <button
            onClick={handleShare}
            title={t("jobs:shareJob")}
            className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-muted-foreground hover:bg-secondary/80 transition-colors"
          >
            <Share2 className="w-4 h-4" />
          </button>
          {isSeeker && (
            <button
              onClick={handleToggleSave}
              disabled={saving}
              title={isSaved ? "Saved" : "Save Job"}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                isSaved
                  ? "bg-amber-100 text-amber-600"
                  : "bg-secondary text-muted-foreground hover:bg-secondary/80"
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isSaved ? "fill-amber-600" : ""}`} />
            </button>
          )}
        </div>
      </header>

      {/* ── Main Container ── */}
      <main className="max-w-4xl mx-auto px-4 pt-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Left 2 Cols: Main Job Details */}
          <div className="md:col-span-2 space-y-6">
            {/* Header Card */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-3xl border border-border/50 p-6 shadow-sm"
            >
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-primary/90 to-primary/60 text-white flex items-center justify-center text-lg font-black shadow-md shadow-primary/20 flex-shrink-0">
                  {companyInitials || "JN"}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full font-bold border ${
                        TYPE_COLORS[job.type] ?? "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                    >
                      {job.type.toUpperCase()}
                    </span>
                    <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-slate-100 text-slate-600">
                      {categoryLabel(job.category, t)}
                    </span>
                    {(job as any).resumePolicy === "required" && (
                      <span className="flex items-center gap-1 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
                        <FileText className="w-3 h-3" /> CV Required
                      </span>
                    )}
                    {(job as any).resumePolicy === "optional" && (
                      <span className="flex items-center gap-1 text-xs font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-full">
                        <FileText className="w-3 h-3" /> CV Optional
                      </span>
                    )}
                    {job.status === "paused" && (
                      <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-amber-100 text-amber-700">
                        PAUSED
                      </span>
                    )}
                  </div>
                  <h1 className="text-xl md:text-2xl font-black text-slate-900 leading-tight">
                    {job.title}
                  </h1>
                  <div className="flex items-center gap-2 flex-wrap mt-1">
                    <p className="text-sm font-semibold text-primary flex items-center gap-1.5">
                      <Building2 className="w-4 h-4" /> {job.company}
                    </p>
                    {job.businessId && (
                      <Link
                        href={`/businesses/${job.businessId}`}
                        className="text-xs font-semibold text-primary/80 hover:text-primary underline flex items-center gap-1"
                      >
                        View Shop Profile & Openings →
                      </Link>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" /> {job.location}
                    {job.address ? ` · ${job.address}` : ""}
                  </p>
                </div>
              </div>

              {/* Quick Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-slate-100">
                <div className="bg-slate-50/80 rounded-2xl p-3">
                  <span className="text-[11px] font-semibold text-slate-400 block mb-0.5 uppercase">
                    {t("jobs:experienceRequired", { defaultValue: "Compensation" })}
                  </span>
                  <p className="text-sm font-bold text-slate-900 flex items-center gap-0.5">
                    <IndianRupee className="w-3.5 h-3.5 text-primary" />
                    {formatJobSalary(job).replace(/^₹\s*/, "")}
                  </p>
                </div>
                <div className="bg-slate-50/80 rounded-2xl p-3">
                  <span className="text-[11px] font-semibold text-slate-400 block mb-0.5 uppercase">
                    {t("jobs:vacancies", { count: job.openings ?? 1 })}
                  </span>
                  <p className="text-sm font-bold text-slate-900 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-primary" /> {job.openings ?? 1} Position
                    {(job.openings ?? 1) > 1 ? "s" : ""}
                  </p>
                </div>
                <div className="bg-slate-50/80 rounded-2xl p-3">
                  <span className="text-[11px] font-semibold text-slate-400 block mb-0.5 uppercase">
                    CONTACT
                  </span>
                  <p className="text-sm font-bold text-slate-900 capitalize flex items-center gap-1">
                    {job.contactPreference === "call" ? (
                      <Phone className="w-3.5 h-3.5 text-primary" />
                    ) : job.contactPreference === "whatsapp" ? (
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Briefcase className="w-3.5 h-3.5 text-primary" />
                    )}
                    {job.contactPreference ?? "In-app"}
                  </p>
                </div>
                <div className="bg-slate-50/80 rounded-2xl p-3">
                  <span className="text-[11px] font-semibold text-slate-400 block mb-0.5 uppercase">
                    {t("jobs:postedAt", { time: "" })}
                  </span>
                  <p className="text-sm font-bold text-slate-900 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-primary" />{" "}
                    {new Date(job.createdAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                    })}
                  </p>
                </div>
              </div>
            </motion.div>

            {/* Description Card */}
            <div className="bg-white rounded-3xl border border-border/50 p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 mb-3">{t("jobs:jobDescription")}</h2>
              <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {job.description}
              </div>
            </div>

            {/* Skills & Requirements */}
            {job.skills && job.skills.length > 0 && (
              <div className="bg-white rounded-3xl border border-border/50 p-6 shadow-sm">
                <h2 className="text-base font-bold text-slate-900 mb-3">{t("jobs:requirements")}</h2>
                <div className="flex flex-wrap gap-2">
                  {job.skills.map((skill) => (
                    <span
                      key={skill}
                      className="px-3 py-1.5 rounded-xl bg-primary/10 text-primary font-semibold text-xs"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Safety Tips (TRUST-003) */}
            <div className="bg-amber-50/80 border border-amber-200/60 rounded-3xl p-5 text-amber-900">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800 mb-1 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600" /> {t("safety:badge")}
              </h3>
              <p className="text-xs text-amber-800/90 leading-relaxed">
                {t("safety:warning")}
              </p>
            </div>
          </div>

          {/* Right Col: Action & Employer Card */}
          <div className="space-y-6">
            {/* Quick Actions Card */}
            <div className="bg-white rounded-3xl border border-border/50 p-6 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-900">Application Status</h3>

              {isOwner ? (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    You posted this listing. Manage applicants from your dashboard.
                  </p>
                  <Link href="/dashboard/recruiter">
                    <Button className="w-full rounded-xl font-bold gap-2">
                      <Briefcase className="w-4 h-4" /> Recruiter Pipeline
                    </Button>
                  </Link>
                </div>
              ) : isApplied ? (
                <div className="rounded-2xl bg-green-50 border border-green-200 p-4 text-center">
                  <div className="w-10 h-10 rounded-full bg-green-500/10 text-green-600 flex items-center justify-center mx-auto mb-2">
                    <Check className="w-5 h-5 stroke-[2.5]" />
                  </div>
                  <p className="text-sm font-extrabold text-green-900">Application Submitted</p>
                  <p className="text-xs text-green-700 mt-0.5 mb-3">
                    Track the progress in your applications dashboard.
                  </p>
                  <Link href="/applied-jobs">
                    <Button variant="outline" size="sm" className="w-full text-xs font-bold rounded-lg">
                      View My Applications
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  <Button
                    onClick={() => setShowApplyModal(true)}
                    className="w-full h-11 rounded-xl font-bold text-sm shadow-md shadow-primary/20"
                  >
                    {t("jobs:applyNow", { defaultValue: "Apply for this Job" })}
                  </Button>
                  <Button
                    onClick={handleToggleSave}
                    variant="outline"
                    className="w-full h-10 rounded-xl font-semibold text-xs gap-1.5"
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${isSaved ? "fill-current" : ""}`} />
                    {isSaved ? t("jobs:bookmarked", { defaultValue: "Saved in Bookmarks" }) : t("jobs:bookmark", { defaultValue: "Save for Later" })}
                  </Button>
                </div>
              )}

              {/* WhatsApp Share Button */}
              <button
                onClick={handleWhatsAppShare}
                className="w-full py-2.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center gap-2 transition-colors border border-emerald-200/60"
              >
                <MessageCircle className="w-4 h-4 text-emerald-600" /> {t("jobs:whatsappEmployer")}
              </button>

              <button
                onClick={handleShare}
                className="w-full py-2 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Copy className="w-3.5 h-3.5 text-slate-400" /> {t("jobs:shareJob")}
              </button>
            </div>

            {/* Location & Map Shortcut */}
            <div className="bg-white rounded-3xl border border-border/50 p-6 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-2">Location</h3>
              <p className="text-xs text-slate-600 font-medium leading-relaxed mb-3">
                {job.location}
                {job.address ? `\n${job.address}` : ""}
              </p>

              {job.latitude && job.longitude ? (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${job.latitude},${job.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open in Google Maps
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </main>

      {/* ── 1-Tap Quick Apply Modal with Profile Snapshot (APP-005) ── */}
      <QuickApplyModal
        isOpen={showApplyModal}
        onClose={() => setShowApplyModal(false)}
        job={
          job && jobId
            ? {
                id: jobId,
                title: job.title,
                company: job.company,
                category: job.category,
                salary: formatJobSalary(job),
                type: job.type,
                skills: job.skills,
                location: job.location,
                resumePolicy: (job as any).resumePolicy,
              }
            : null
        }
        onSuccess={() => {
          setIsApplied(true);
        }}
      />
    </div>
  );
}
