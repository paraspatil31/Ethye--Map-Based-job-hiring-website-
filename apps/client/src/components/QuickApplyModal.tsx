import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import { useTranslation } from "react-i18next";
import {
  Zap,
  Building2,
  Briefcase,
  IndianRupee,
  Clock,
  CheckCircle2,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  Loader2,
  X,
  Phone,
  Mail,
  User,
  Check,
  WifiOff,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getUser } from "@/lib/api";
import { applicationsApi } from "@/api/applications";
import { seekerProfileApi, type SeekerProfile } from "@/api/seeker-profile";
import { useToast } from "@/hooks/use-toast";
import { formatMoney } from "@/lib/format";
import { useOnlineStatus } from "@/hooks/useOnlineStatus.js";
import { markUserEngaged } from "@/lib/installPrompt.js";

export interface QuickApplyJob {
  id: string;
  title: string;
  company: string;
  category?: string;
  salary?: string;
  type?: string;
  skills?: string[];
  location?: string;
  resumePolicy?: "none" | "optional" | "required";
}

interface QuickApplyModalProps {
  isOpen: boolean;
  onClose: () => void;
  job: QuickApplyJob | null;
  onSuccess?: (jobId: string) => void;
}

export function QuickApplyModal({ isOpen, onClose, job, onSuccess }: QuickApplyModalProps) {
  const { t } = useTranslation(["quickApply", "common"]);
  const { toast } = useToast();
  const [user, setUser] = useState<ReturnType<typeof getUser>>(null);
  const [profile, setProfile] = useState<SeekerProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [coverNote, setCoverNote] = useState("");
  const [includeResume, setIncludeResume] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [appliedSuccess, setAppliedSuccess] = useState(false);
  const { online } = useOnlineStatus();

  const quickMessageChips = [
    { label: `⚡ ${t("quickApply:noteImmediate")}`, text: t("quickApply:noteImmediate") },
    { label: `🎯 ${t("quickApply:noteExperienced")}`, text: t("quickApply:noteExperienced") },
    { label: `⏱️ ${t("quickApply:noteFlexible")}`, text: t("quickApply:noteFlexible") },
    { label: `📍 ${t("quickApply:noteNear")}`, text: t("quickApply:noteNear") },
    { label: `🛵 ${t("quickApply:noteVehicle")}`, text: t("quickApply:noteVehicle") },
  ];

  useEffect(() => {
    if (isOpen) {
      setAppliedSuccess(false);
      setCoverNote("");
      const currentUser = getUser();
      setUser(currentUser);

      if (currentUser) {
        setLoadingProfile(true);
        seekerProfileApi
          .getMine()
          .then((res) => {
            if (res?.profile) {
              setProfile(res.profile);
              // If job requires resume or is optional and seeker has a resume, default includeResume
              if (job?.resumePolicy === "required" || (job?.resumePolicy === "optional" && res.profile.resume)) {
                setIncludeResume(true);
              } else {
                setIncludeResume(false);
              }
            }
          })
          .catch(() => {
            // Profile may not be initialized yet; fallback gracefully
          })
          .finally(() => {
            setLoadingProfile(false);
          });
      }
    }
  }, [isOpen, job?.id, job?.resumePolicy]);

  if (!isOpen || !job) return null;

  const isUserSeeker =
    user &&
    (user.activeRole === "seeker" ||
      user.role === "seeker" ||
      user.roles?.includes("seeker"));

  const handleChipClick = (chipText: string) => {
    if (!coverNote.trim()) {
      setCoverNote(chipText);
    } else if (!coverNote.includes(chipText)) {
      setCoverNote((prev) => `${prev.trim()}\n• ${chipText}`);
    }
  };

  const handleApply = async () => {
    if (!user) {
      toast({
        title: "Sign in required",
        description: "Please sign in to your job seeker account to apply.",
      });
      return;
    }

    if (!isUserSeeker) {
      toast({
        title: "Job Seeker Mode Required",
        description: "Please sign in with a Job Seeker account to apply for jobs.",
        variant: "destructive",
      });
      return;
    }

    // SEEK-004: Resume Required Policy Check
    if (job.resumePolicy === "required" && !profile?.resume) {
      toast({
        title: "Résumé Required",
        description: "This job listing requires a résumé. Please upload a résumé to your profile before applying.",
        variant: "destructive",
      });
      return;
    }

    if (!online) {
      toast({
        title: t("common:connectionRequired", "Connection required to submit"),
        description: "You appear to be offline. Your typed note has been preserved.",
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    try {
      await applicationsApi.apply(job.id, coverNote.trim() || undefined, includeResume);
      setAppliedSuccess(true);
      markUserEngaged();
      toast({
        title: "Application Sent! 🎉",
        description: `Your profile snapshot has been sent to ${job.company}.`,
      });
      onSuccess?.(job.id);
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err: unknown) {
      const msg = (err as Error)?.message || "Failed to submit application";
      toast({
        title: "Application Failed",
        description: msg,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Matched skills calculation
  const candidateSkills: string[] = profile?.skills || [];
  const jobSkills: string[] = job.skills || [];
  const matchedSkills = candidateSkills.filter((cs: string) =>
    jobSkills.some((js: string) => js.toLowerCase() === cs.toLowerCase())
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="quick-apply-modal"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden my-auto max-h-[85vh] flex flex-col"
      >
        {/* Modal Top Header */}
        <div className="bg-gradient-to-r from-emerald-600 to-teal-700 p-5 text-white relative flex-shrink-0">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4 text-white" />
          </button>

          <div className="flex items-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-[11px] font-bold text-white uppercase tracking-wider">
              <Zap className="w-3 h-3 fill-white" /> {t("quickApply:title")}
            </span>
            <span className="text-emerald-100 text-xs font-medium">{t("quickApply:oneTapApplication")}</span>
          </div>

          <h3 className="text-xl font-extrabold text-white leading-tight pr-8">{job.title}</h3>
          <p className="text-sm font-semibold text-emerald-100 flex items-center gap-1.5 mt-0.5">
            <Building2 className="w-3.5 h-3.5 opacity-80" /> {job.company}
            {job.location && (
              <>
                <span className="opacity-50">·</span>
                <span className="opacity-90">{job.location}</span>
              </>
            )}
          </p>

          {job.salary && (
            <div className="mt-3 inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-white/15 backdrop-blur-sm text-xs font-bold text-white">
              <IndianRupee className="w-3.5 h-3.5" />
              <span>{job.salary}</span>
            </div>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 flex-1 overflow-y-auto">
          {appliedSuccess ? (
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="py-8 text-center space-y-3"
            >
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <h4 className="text-xl font-extrabold text-slate-900">{t("quickApply:appliedSuccess")}</h4>
              <p className="text-sm text-muted-foreground max-w-xs mx-auto">
                {t("quickApply:applicationSentDesc", { company: job.company })}
              </p>
            </motion.div>
          ) : !user ? (
            /* Logged-out state */
            <div className="py-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
                <User className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-bold text-slate-900">{t("quickApply:signInToApply")}</h4>
                <p className="text-xs text-muted-foreground mt-1 max-w-xs mx-auto">
                  {t("quickApply:signInToApplyDesc")}
                </p>
              </div>
              <div className="flex gap-2 justify-center pt-2">
                <Link href={`/auth?tab=login&redirect=${encodeURIComponent(window.location.pathname)}`}>
                  <Button className="rounded-xl font-bold text-xs gap-1.5 px-5">
                    {t("quickApply:signInBtn")}
                  </Button>
                </Link>
                <Link href={`/auth?tab=register&role=seeker`}>
                  <Button variant="outline" className="rounded-xl font-semibold text-xs px-5">
                    {t("quickApply:registerSeeker")}
                  </Button>
                </Link>
              </div>
            </div>
          ) : !isUserSeeker ? (
            /* Recruiter state */
            <div className="py-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-slate-900">{t("quickApply:seekerModeRequired")}</h4>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                {t("quickApply:seekerModeRequiredDesc")}
              </p>
              <div className="pt-2">
                <Button variant="outline" onClick={onClose} className="rounded-xl font-semibold text-xs">
                  {t("common:cancel")}
                </Button>
              </div>
            </div>
          ) : (
            /* Authenticated Seeker state */
            <>
              {/* Profile Snapshot Preview Box */}
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-primary" /> {t("quickApply:profileSnapshot")}
                    </span>
                    <span className="text-[10px] bg-slate-200 text-slate-700 font-bold px-2 py-0.5 rounded-full">
                      D2 Privacy Guaranteed
                    </span>
                  </div>
                  <Link href="/profile">
                    <span className="text-[11px] text-primary hover:underline font-semibold flex items-center gap-0.5 cursor-pointer">
                      {t("quickApply:editProfile")} <ExternalLink className="w-3 h-3" />
                    </span>
                  </Link>
                </div>

                {loadingProfile ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> {t("common:loading")}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {user.fullName || "Candidate"}
                        </p>
                        <p className="text-xs text-muted-foreground font-medium">
                          {profile?.headline || "Job Seeker"}
                        </p>
                      </div>
                      {profile?.availability?.immediateJoin && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex-shrink-0">
                          <Check className="w-3 h-3 stroke-[3]" /> {t("quickApply:immediateJoiner")}
                        </span>
                      )}
                    </div>

                    {/* Qualifications badges */}
                    <div className="flex flex-wrap gap-2 text-xs pt-1">
                      <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200/70 text-slate-700 font-medium">
                        <Briefcase className="w-3 h-3 text-slate-500" />
                        <span>
                          {profile?.experienceYears
                            ? `${profile.experienceYears} yr${profile.experienceYears > 1 ? "s" : ""} exp`
                            : t("quickApply:fresher")}
                        </span>
                      </div>

                      {profile?.availability?.type && (
                        <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200/70 text-slate-700 font-medium capitalize">
                          <Clock className="w-3 h-3 text-slate-500" />
                          <span>{profile.availability.type}</span>
                        </div>
                      )}

                      {profile?.expectedPay?.min && (
                        <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200/70 text-slate-700 font-medium">
                          <IndianRupee className="w-3 h-3 text-slate-500" />
                          <span>
                            {formatMoney(profile.expectedPay.min)}
                            {profile.expectedPay.max ? `–${formatMoney(profile.expectedPay.max)}` : ""} / {profile.expectedPay.period}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Candidate Skills & Match Indicator */}
                    {candidateSkills.length > 0 && (
                      <div className="pt-1.5">
                        <p className="text-[11px] font-bold text-slate-600 mb-1.5 flex items-center justify-between">
                          <span>Skills Snapshot:</span>
                          {matchedSkills.length > 0 && (
                            <span className="text-emerald-700 font-semibold">
                              ✨ {matchedSkills.length} matching requirement{matchedSkills.length > 1 ? "s" : ""}
                            </span>
                          )}
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {candidateSkills.slice(0, 7).map((skill: string) => {
                            const isMatch = jobSkills.some(
                              (js) => js.toLowerCase() === skill.toLowerCase()
                            );
                            return (
                              <span
                                key={skill}
                                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                                  isMatch
                                    ? "bg-emerald-100 text-emerald-800 border border-emerald-300 font-semibold"
                                    : "bg-white text-slate-600 border border-slate-200"
                                }`}
                              >
                                {isMatch && "✓ "}
                                {skill}
                              </span>
                            );
                          })}
                          {candidateSkills.length > 7 && (
                            <span className="px-1.5 py-0.5 text-[10px] text-muted-foreground self-center">
                              +{candidateSkills.length - 7} more
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Contact preview */}
                    <div className="flex items-center gap-3 text-[11px] text-muted-foreground pt-1 border-t border-slate-200/60">
                      <span className="flex items-center gap-1">
                        <Mail className="w-3 h-3" /> {user.email}
                      </span>
                      {user.phone && (
                        <span className="flex items-center gap-1 text-slate-700 font-medium">
                          <Phone className="w-3 h-3 text-emerald-600" /> {user.phone}
                        </span>
                      )}
                    </div>

                    {/* SEEK-004: Résumé Policy & Attachment Section */}
                    {job.resumePolicy === "required" && (
                      <div className="pt-2 border-t border-slate-200/60">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            📄 Résumé Required
                          </span>
                          {profile?.resume ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              <Check className="w-3 h-3" /> {profile.resume.fileName} attached
                            </span>
                          ) : (
                            <Link href="/profile">
                              <span className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer">
                                + Upload CV to profile
                              </span>
                            </Link>
                          )}
                        </div>
                        {!profile?.resume && (
                          <p className="text-[11px] text-rose-600 mt-1">
                            This employer requires a résumé to be submitted. Please upload your résumé in your profile settings before continuing.
                          </p>
                        )}
                      </div>
                    )}

                    {job.resumePolicy === "optional" && profile?.resume && (
                      <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between">
                        <div className="text-xs">
                          <span className="font-bold text-slate-800">Attach saved résumé</span>
                          <span className="text-[11px] text-muted-foreground block">
                            {profile.resume.fileName} (Optional)
                          </span>
                        </div>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={includeResume}
                            onChange={(e) => setIncludeResume(e.target.checked)}
                            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                          />
                          <span className="text-xs font-semibold text-slate-700">Attach</span>
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 1-Tap Quick Note Chips */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                  <span>{t("quickApply:noteSuggestions")}</span>
                  <span className="text-[11px] font-normal text-muted-foreground">{t("quickApply:clickToAttach")}</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {quickMessageChips.map((chip, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleChipClick(chip.text)}
                      className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 border border-slate-200/70 text-xs font-medium text-slate-700 transition-all text-left"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Cover Note Textarea */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                  <span>{t("quickApply:messageToEmployer")}</span>
                  <span className="text-[11px] text-muted-foreground font-normal">
                    {coverNote.length}/500
                  </span>
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={coverNote}
                  onChange={(e) => setCoverNote(e.target.value)}
                  placeholder={t("quickApply:messagePlaceholder")}
                  className="w-full rounded-2xl border border-slate-200 bg-white p-3 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none shadow-sm"
                />
              </div>

              {/* TRUST-003 Safety Guarantee Callout */}
              <div className="rounded-xl bg-blue-50/70 border border-blue-200/60 p-3 flex items-start gap-2.5 text-blue-900">
                <ShieldCheck className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                <div className="text-[11px] leading-relaxed">
                  <p className="font-bold">{t("quickApply:freeApplyTitle")}</p>
                  <p className="text-blue-800/90 mt-0.5">
                    {t("quickApply:freeApplyDesc")}
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-2">
                <Button
                  variant="outline"
                  onClick={onClose}
                  disabled={submitting}
                  className="flex-1 rounded-xl text-xs font-semibold h-11"
                >
                  {t("common:cancel")}
                </Button>
                <Button
                  data-testid="submit-quick-apply-btn"
                  onClick={handleApply}
                  disabled={submitting || !online}
                  className="flex-[2] rounded-xl text-xs font-bold h-11 bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-600/20 gap-1.5 disabled:opacity-70"
                >
                  {!online ? (
                    <>
                      <WifiOff className="w-3.5 h-3.5" />
                      {t("common:connectionRequired", "Connection required to submit")}
                    </>
                  ) : submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {t("quickApply:submitSnapshot")}
                    </>
                  ) : (
                    <>
                      <Zap className="w-3.5 h-3.5 fill-white" />
                      {t("quickApply:oneTapApplyBtn")}
                    </>
                  )}
                </Button>
              </div>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
