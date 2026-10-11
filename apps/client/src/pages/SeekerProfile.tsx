import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft, Pencil, Save, X, MapPin, Mail, Briefcase,
  CheckCircle2, Loader2, Plus, Sparkles, Shield, Clock,
  IndianRupee, Phone, Check, ChevronRight, AlertCircle, Languages,
  GraduationCap, Calendar, Zap, Globe, FileText, Upload, Trash2, Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getUser } from "@/lib/api";
import {
  seekerProfileApi,
  type SeekerProfile,
} from "@/api/seeker-profile.js";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

const CATEGORIES = [
  "Retail & Shop Assistant",
  "Restaurant & Café",
  "Delivery & Driving",
  "Salon & Beauty",
  "Security Guard",
  "Housekeeping & Cleaning",
  "Warehouse & Packing",
  "Electrician & Technician",
  "Sales & Telecalling",
  "Office & Data Entry",
  "Teaching & Tutoring",
  "Healthcare & Care",
  "Construction & Helper",
  "Other",
] as const;

const SKILL_SUGGESTIONS: Record<string, string[]> = {
  "Retail & Shop Assistant": ["Cash Billing", "POS System", "Inventory Counting", "Customer Service", "Barcode Scanning"],
  "Restaurant & Café": ["Food Prep", "Cooking", "Table Service", "Dishwashing", "Beverage Making", "Kitchen Hygiene"],
  "Delivery & Driving": ["Two-Wheeler License", "Four-Wheeler License", "Google Maps Navigation", "Cash on Delivery (COD)"],
  "Salon & Beauty": ["Hair Styling", "Facials & Skin Care", "Waxing", "Makeup", "Nail Art"],
  "Security Guard": ["Gate Entry Log", "CCTV Monitoring", "Night Vigil", "Visitor Verification", "Emergency Response"],
  "Housekeeping & Cleaning": ["Floor Cleaning", "Sanitization", "Laundry", "Waste Disposal", "Office Boy"],
  "Warehouse & Packing": ["Order Packing", "Sorting", "Material Loading", "Inventory Tagging", "Forklift"],
  "Electrician & Technician": ["House Wiring", "Appliance Repair", "AC Servicing", "Switchboard Fixing", "Soldering"],
  "Sales & Telecalling": ["Outbound Calling", "Lead Followup", "Customer Negotiation", "Hindi & English Fluency"],
  "Office & Data Entry": ["MS Excel", "Fast Typing (30+ WPM)", "Document Filing", "Email Drafting"],
};

const COMMON_SKILLS = [
  "Customer Service",
  "Cash Handling",
  "Two-Wheeler License",
  "Smartphone Fluent",
  "Hindi Fluency",
  "English Basic",
  "Punctual & Hardworking",
  "Team Work",
];

const LANGUAGE_OPTIONS = [
  "Hindi",
  "Marathi",
  "English",
  "Gujarati",
  "Bengali",
  "Tamil",
  "Telugu",
  "Kannada",
  "Urdu",
  "Punjabi",
];

const EDUCATION_LABELS: Record<string, string> = {
  none: "No formal schooling",
  "10th": "10th Pass (SSC)",
  "12th": "12th Pass (HSC)",
  diploma: "Diploma / ITI",
  graduate: "Graduate (Bachelor's)",
  postgraduate: "Post Graduate (Master's)",
};

export default function SeekerProfilePage() {
  const { t } = useTranslation(["common", "nav"]);
  const [, navigate] = useLocation();
  const sessionUser = getUser();

  const [profile, setProfile] = useState<SeekerProfile | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Form State
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [categories, setCategories] = useState<string[]>([]);
  const [skills, setSkills] = useState<string[]>([]);
  const [newSkillInput, setNewSkillInput] = useState("");
  const [experienceYears, setExperienceYears] = useState(0);
  const [education, setEducation] = useState<SeekerProfile["education"]>("none");
  const [availabilityType, setAvailabilityType] = useState<SeekerProfile["availability"]["type"]>("full-time");
  const [shifts, setShifts] = useState<string[]>(["morning"]);
  const [immediateJoin, setImmediateJoin] = useState(true);
  const [expectedMinPay, setExpectedMinPay] = useState(15000);
  const [payPeriod, setPayPeriod] = useState<"hour" | "day" | "month">("month");
  const [languages, setLanguages] = useState<string[]>(["Hindi"]);

  useEffect(() => {
    if (!sessionUser) {
      navigate("/auth?mode=login");
      return;
    }

    seekerProfileApi.getMine()
      .then((res) => {
        setProfile(res.profile);
        setSuggestions(res.suggestions);
        populateForm(res.profile);
      })
      .catch((err: Error) => {
        setErrorMsg(err.message || "Could not load profile");
      })
      .finally(() => setLoading(false));
  }, []);

  const populateForm = (p: SeekerProfile) => {
    setHeadline(p.headline || "");
    setBio(p.bio || "");
    setCategories(p.categories || []);
    setSkills(p.skills || []);
    setExperienceYears(p.experienceYears || 0);
    setEducation(p.education || "none");
    setAvailabilityType(p.availability?.type || "full-time");
    setShifts(p.availability?.shifts || ["morning"]);
    setImmediateJoin(p.availability?.immediateJoin ?? true);
    setExpectedMinPay(p.expectedPay?.min || 15000);
    setPayPeriod(p.expectedPay?.period || "month");
    setLanguages(p.languages?.length ? p.languages : ["Hindi"]);
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg("");
    try {
      const payload: Partial<SeekerProfile> = {
        headline: headline.trim(),
        bio: bio.trim(),
        categories,
        skills,
        experienceYears: Number(experienceYears) || 0,
        education,
        availability: {
          type: availabilityType,
          shifts,
          immediateJoin,
        },
        expectedPay: {
          min: Number(expectedMinPay) || 0,
          period: payPeriod,
          currency: "INR",
        },
        languages,
      };

      const res = await seekerProfileApi.updateMine(payload);
      setProfile(res.profile);
      setSuggestions(res.suggestions);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
      setEditing(false);
    } catch (err: unknown) {
      setErrorMsg((err as Error)?.message || "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  // Résumé State (SEEK-004)
  const [uploadingResume, setUploadingResume] = useState(false);
  const [resumeUploadProgress, setResumeUploadProgress] = useState<number | null>(null);
  const [resumeError, setResumeError] = useState("");
  const [downloadingResume, setDownloadingResume] = useState(false);

  const handleResumeFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset errors
    setResumeError("");

    // Validate size (max 5 MB)
    if (file.size > 5 * 1024 * 1024) {
      setResumeError("File exceeds 5 MB limit. Please select a smaller PDF or Word file.");
      return;
    }

    // Validate extension
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "pdf" && ext !== "docx") {
      setResumeError("Only PDF (.pdf) and Word (.docx) files are supported. Legacy .doc files cannot be uploaded.");
      return;
    }

    setUploadingResume(true);
    setResumeUploadProgress(10);

    try {
      // 1. Get presigned POST url
      const { uploadUrl, fields, key } = await seekerProfileApi.getResumeUploadUrl({
        fileName: file.name,
        mimeType: file.type || (ext === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
        fileSizeBytes: file.size,
      });

      setResumeUploadProgress(40);

      // 2. Perform direct storage POST with XHR for progress
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", uploadUrl);

        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable) {
            const pct = Math.round(40 + (evt.loaded / evt.total) * 45);
            setResumeUploadProgress(pct);
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve();
          } else {
            reject(new Error(`Storage upload failed with status ${xhr.status}`));
          }
        };

        xhr.onerror = () => reject(new Error("Network error during file upload"));

        const formData = new FormData();
        Object.entries(fields).forEach(([k, v]) => formData.append(k, v));
        formData.append("file", file);

        xhr.send(formData);
      });

      setResumeUploadProgress(90);

      // 3. Confirm with server
      const confRes = await seekerProfileApi.confirmResume({
        key,
        fileName: file.name,
      });

      setProfile(confRes.profile);
      setResumeUploadProgress(100);
      setTimeout(() => setResumeUploadProgress(null), 1000);
    } catch (err: any) {
      console.error("Resume upload error:", err);
      setResumeError(err?.message || "Failed to upload résumé. Please try again.");
    } finally {
      setUploadingResume(false);
      // Reset input
      e.target.value = "";
    }
  };

  const handleDownloadResume = async () => {
    if (!profile?.resume) return;
    setDownloadingResume(true);
    try {
      const { downloadUrl, fileName } = await seekerProfileApi.getResumeDownloadUrl();
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = fileName;
      a.target = "_blank";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err: any) {
      alert(err?.message || "Could not generate download link");
    } finally {
      setDownloadingResume(false);
    }
  };

  const handleDeleteResume = async () => {
    if (!profile?.resume) return;
    if (!window.confirm("Remove this résumé from your profile? Your previously submitted job applications will remain unaffected.")) {
      return;
    }
    try {
      await seekerProfileApi.deleteResume();
      setProfile((prev) => (prev ? { ...prev, resume: undefined } : null));
    } catch (err: any) {
      alert(err?.message || "Failed to remove résumé");
    }
  };

  const toggleCategory = (cat: string) => {
    if (categories.includes(cat)) {
      setCategories(categories.filter((c) => c !== cat));
    } else {
      setCategories([...categories, cat]);
    }
  };

  const addSkill = (skillName: string) => {
    const s = skillName.trim();
    if (s && !skills.includes(s)) {
      setSkills([...skills, s]);
    }
    setNewSkillInput("");
  };

  const removeSkill = (skillName: string) => {
    setSkills(skills.filter((s) => s !== skillName));
  };

  const toggleShift = (shiftName: string) => {
    if (shifts.includes(shiftName)) {
      if (shifts.length > 1) {
        setShifts(shifts.filter((s) => s !== shiftName));
      }
    } else {
      setShifts([...shifts, shiftName]);
    }
  };

  const toggleLanguage = (lang: string) => {
    if (languages.includes(lang)) {
      if (languages.length > 1) {
        setLanguages(languages.filter((l) => l !== lang));
      }
    } else {
      setLanguages([...languages, lang]);
    }
  };

  if (!sessionUser) return null;

  const completion = profile?.completionPercentage ?? 40;
  const initials = (sessionUser.fullName || "Seeker")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  // Aggregate suggested skills based on active categories
  const relevantSkillSuggestions = Array.from(
    new Set(
      categories.flatMap((cat) => SKILL_SUGGESTIONS[cat] || []).concat(COMMON_SKILLS)
    )
  ).filter((s) => !skills.includes(s));

  return (
    <div className="min-h-screen bg-background font-sans text-foreground pb-20">
      {/* ── Top Header ── */}
      <header className="sticky top-0 z-50 bg-card/95 backdrop-blur-md border-b border-border shadow-2xs">
        <div className="container mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => window.history.back()}
              className="w-8 h-8 rounded-xl bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors"
              title="Go back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2">
              <Link href="/" className="flex items-center gap-1.5 group">
                <div className="w-7 h-7 rounded-lg bg-primary/15 text-primary flex items-center justify-center group-hover:scale-105 transition-transform">
                  <MapPin className="w-4 h-4" strokeWidth={2.5} />
                </div>
                <span className="font-extrabold text-sm tracking-tight text-foreground">
                  JobNearby
                </span>
              </Link>
              <span className="text-muted-foreground/40 text-xs">/</span>
              <span className="text-xs sm:text-sm font-bold text-foreground">
                Seeker Profile
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {editing ? (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (profile) populateForm(profile);
                    setEditing(false);
                  }}
                  className="h-8 text-xs font-bold gap-1 rounded-xl"
                >
                  <X className="w-3.5 h-3.5" /> Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={handleSave}
                  disabled={saving}
                  className="h-8 text-xs font-bold gap-1.5 rounded-xl shadow-xs"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Save Profile
                </Button>
              </>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditing(true)}
                className="h-8 text-xs font-bold gap-1.5 rounded-xl border-border hover:bg-secondary"
              >
                <Pencil className="w-3.5 h-3.5" /> Edit Profile
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* ── Main Container ── */}
      <main className="container mx-auto px-4 pt-6 max-w-3xl">
        {loading ? (
          <div className="py-24 text-center">
            <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto mb-3 opacity-60" />
            <p className="text-sm font-semibold text-muted-foreground">
              Loading your profile details…
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Error banner */}
            {errorMsg && (
              <div className="p-3.5 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Success banner */}
            <AnimatePresence>
              {saveSuccess && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="p-3.5 rounded-2xl bg-primary/15 border border-primary/30 text-foreground text-xs font-bold flex items-center gap-2 shadow-2xs"
                >
                  <CheckCircle2 className="w-4 h-4 text-primary flex-shrink-0" />
                  <span>Profile updated successfully! Nearby employers will see your verified skills.</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* ── Fast Onboarding: No Résumé Banner ── */}
            <div className="rounded-2xl p-4 bg-gradient-to-r from-primary/15 via-primary/5 to-secondary border border-primary/25 flex items-start sm:items-center justify-between gap-3 shadow-2xs">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center font-bold flex-shrink-0 shadow-xs">
                  <Zap className="w-5 h-5 fill-current" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-sm text-foreground">
                      No Résumé Needed!
                    </h3>
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30 uppercase tracking-wider">
                      1-Tap Apply
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                    Verified neighborhood businesses hire based on your selected skills, availability, and shifts — no complicated PDF formatting required.
                  </p>
                </div>
              </div>
            </div>

            {/* ── Profile Completeness Meter ── */}
            <div className="bg-card rounded-2xl p-5 border border-border shadow-2xs">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Profile Completeness
                  </span>
                </div>
                <span className="text-sm font-extrabold text-foreground">
                  {completion}%
                </span>
              </div>

              {/* Progress bar */}
              <div className="w-full h-2.5 bg-secondary rounded-full overflow-hidden mb-3 border border-border/60">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${completion}%` }}
                  transition={{ duration: 0.8, ease: "easeOut" }}
                  className="h-full bg-primary rounded-full"
                />
              </div>

              {/* Suggestions chips */}
              {suggestions.length > 0 ? (
                <div className="flex items-start gap-2 pt-1 text-xs text-muted-foreground">
                  <ChevronRight className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-foreground font-semibold">Tip to reach 100%: </strong>
                    {suggestions[0]}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-xs text-primary font-bold">
                  <CheckCircle2 className="w-4 h-4 text-primary" />
                  <span>Your profile is 100% complete and stands out to local employers!</span>
                </div>
              )}
            </div>

            {/* ── Candidate Identity Card ── */}
            <div className="bg-card rounded-2xl p-5 border border-border shadow-2xs">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/25 to-primary/10 border border-primary/25 text-primary flex items-center justify-center font-black text-xl flex-shrink-0 shadow-2xs">
                  {initials}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg font-black text-foreground">
                      {sessionUser.fullName}
                    </h2>
                    {profile?.availability?.immediateJoin && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/15 text-primary border border-primary/25">
                        ⚡ Immediate Joiner
                      </span>
                    )}
                  </div>

                  {editing ? (
                    <div className="mt-2 space-y-2">
                      <Input
                        value={headline}
                        onChange={(e) => setHeadline(e.target.value)}
                        placeholder="e.g. Retail Cashier / Store Assistant"
                        className="h-9 text-xs font-medium rounded-xl bg-secondary border-transparent focus-visible:bg-card focus-visible:border-border"
                      />
                      <textarea
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder="Write a brief introduction about your work experience and punctuality…"
                        rows={2}
                        className="w-full p-2.5 text-xs font-medium rounded-xl bg-secondary border border-transparent focus:bg-card focus:border-border outline-none transition-all resize-none text-foreground"
                      />
                    </div>
                  ) : (
                    <>
                      <p className="text-xs font-semibold text-primary mt-0.5">
                        {profile?.headline || "Add your job role headline (e.g. Store Assistant)"}
                      </p>
                      {profile?.bio && (
                        <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                          {profile.bio}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Contact meta strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 pt-4 border-t border-border/70 text-xs">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Mail className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                  <span className="truncate">{sessionUser.email}</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Phone className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                  <span className="truncate">{sessionUser.phone || "Phone not added"}</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground" title="Privacy guarantee: exact GPS is never shown to recruiters">
                  <Shield className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                  <span className="truncate">Privacy Shield Active</span>
                </div>
              </div>
            </div>

            {/* ── Résumé Upload Card (SEEK-004) ── */}
            <div className="bg-card rounded-2xl p-5 border border-border shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-primary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Optional Résumé / CV
                  </h3>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">
                  Never required by default
                </span>
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                Most neighborhood jobs don't need a CV. If an employer explicitly asks for one, you can attach it with 1 tap. PDF and DOCX supported (max 5 MB).
              </p>

              {/* Privacy / Address reminder */}
              <div className="p-3 bg-secondary/40 border border-border/60 rounded-xl text-[11px] text-muted-foreground flex items-start gap-2">
                <Shield className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
                <span>
                  <strong>Privacy recommendation:</strong> For your personal safety, do not write your full home address or sensitive identification numbers on your uploaded CV.
                </span>
              </div>

              {resumeError && (
                <div className="p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{resumeError}</span>
                </div>
              )}

              {profile?.resume ? (
                /* Stored Resume Preview & Actions */
                <div className="p-4 rounded-xl border border-primary/25 bg-primary/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold flex-shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-foreground truncate">
                        {profile.resume.fileName}
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {(profile.resume.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB • Verified document
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleDownloadResume}
                      disabled={downloadingResume}
                      className="h-8 rounded-xl text-xs gap-1 font-semibold"
                    >
                      <Download className="w-3 h-3" />
                      {downloadingResume ? "Loading..." : "Download"}
                    </Button>

                    <label className="cursor-pointer">
                      <Button
                        size="sm"
                        variant="outline"
                        asChild
                        disabled={uploadingResume}
                        className="h-8 rounded-xl text-xs gap-1 font-semibold"
                      >
                        <span>
                          <Upload className="w-3 h-3" />
                          Replace
                        </span>
                      </Button>
                      <input
                        type="file"
                        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        onChange={handleResumeFileSelect}
                        className="hidden"
                        disabled={uploadingResume}
                      />
                    </label>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={handleDeleteResume}
                      className="h-8 w-8 p-0 rounded-xl text-destructive hover:bg-destructive/10"
                      title="Remove résumé"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ) : (
                /* Upload Dropzone / Button */
                <div>
                  {uploadingResume ? (
                    <div className="p-6 border-2 border-dashed border-primary/40 rounded-xl text-center space-y-3 bg-primary/5">
                      <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto" />
                      <p className="text-xs font-bold text-foreground">
                        Uploading & verifying résumé... {resumeUploadProgress ? `${resumeUploadProgress}%` : ""}
                      </p>
                      {resumeUploadProgress && (
                        <div className="w-48 h-1.5 bg-secondary rounded-full mx-auto overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all duration-300"
                            style={{ width: `${resumeUploadProgress}%` }}
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <label className="block cursor-pointer">
                      <div className="p-6 border-2 border-dashed border-border hover:border-primary/60 rounded-xl text-center space-y-2 bg-secondary/20 hover:bg-secondary/40 transition-all">
                        <Upload className="w-6 h-6 text-muted-foreground mx-auto" />
                        <div>
                          <span className="text-xs font-bold text-primary hover:underline">
                            Click to upload résumé
                          </span>
                          <span className="text-xs text-muted-foreground"> or drag & drop</span>
                        </div>
                        <p className="text-[10px] text-muted-foreground">
                          PDF or Word (.docx), up to 5 MB
                        </p>
                      </div>
                      <input
                        type="file"
                        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        onChange={handleResumeFileSelect}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              )}
            </div>

            {/* ── Preferred Job Categories ── */}
            <div className="bg-card rounded-2xl p-5 border border-border shadow-2xs">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-primary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Target Job Roles & Categories
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-muted-foreground">
                  {categories.length} selected
                </span>
              </div>

              {editing ? (
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((cat) => {
                    const active = categories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleCategory(cat)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                          active
                            ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                            : "bg-secondary text-muted-foreground hover:bg-secondary/80 hover:text-foreground border-transparent"
                        }`}
                      >
                        {active && <Check className="w-3 h-3 inline mr-1" />}
                        {cat}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {categories.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic">
                      No categories selected yet. Click "Edit Profile" to choose roles you want.
                    </p>
                  ) : (
                    categories.map((cat) => (
                      <span
                        key={cat}
                        className="px-3 py-1 rounded-xl text-xs font-bold bg-primary/10 text-primary border border-primary/20"
                      >
                        {cat}
                      </span>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* ── Skills & Quick Suggestions ── */}
            <div className="bg-card rounded-2xl p-5 border border-border shadow-2xs">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-primary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Your Practical Skills
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-muted-foreground">
                  {skills.length} skills listed
                </span>
              </div>

              {/* Current skills */}
              <div className="flex flex-wrap gap-1.5 mb-3">
                {skills.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">
                    Add skills to help local shop owners discover you faster.
                  </p>
                ) : (
                  skills.map((s) => (
                    <span
                      key={s}
                      className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-secondary text-foreground border border-border/70 flex items-center gap-1.5 shadow-2xs"
                    >
                      {s}
                      {editing && (
                        <button
                          type="button"
                          onClick={() => removeSkill(s)}
                          className="text-muted-foreground hover:text-destructive transition-colors ml-0.5"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))
                )}
              </div>

              {/* Editing controls: custom input + 1-tap suggestions */}
              {editing && (
                <div className="space-y-3 pt-3 border-t border-border/70">
                  <div className="flex gap-2">
                    <Input
                      value={newSkillInput}
                      onChange={(e) => setNewSkillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addSkill(newSkillInput);
                        }
                      }}
                      placeholder="Type a skill (e.g. Tally, POS Billing, Driving) and press Add"
                      className="h-9 text-xs font-medium rounded-xl bg-secondary border-transparent focus-visible:bg-card focus-visible:border-border"
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => addSkill(newSkillInput)}
                      className="h-9 px-4 rounded-xl text-xs font-bold"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1" /> Add
                    </Button>
                  </div>

                  {relevantSkillSuggestions.length > 0 && (
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground mb-1.5 uppercase tracking-wider">
                        ⚡ Quick Add Suggestions for your roles:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {relevantSkillSuggestions.slice(0, 10).map((sugg) => (
                          <button
                            key={sugg}
                            type="button"
                            onClick={() => addSkill(sugg)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 flex items-center gap-1 transition-colors"
                          >
                            <Plus className="w-2.5 h-2.5" />
                            {sugg}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ── Availability, Shifts & Expected Pay ── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Availability Card */}
              <div className="bg-card rounded-2xl p-5 border border-border shadow-2xs">
                <div className="flex items-center gap-2 mb-3">
                  <Clock className="w-4 h-4 text-primary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Work Availability & Shifts
                  </h3>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-[11px] font-bold text-muted-foreground block mb-1">
                      Employment Type
                    </label>
                    {editing ? (
                      <div className="grid grid-cols-2 gap-1.5">
                        {[
                          { id: "full-time", label: "Full-Time" },
                          { id: "part-time", label: "Part-Time" },
                          { id: "daily-wage", label: "Daily Wage" },
                          { id: "weekend", label: "Weekend Only" },
                        ].map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setAvailabilityType(t.id as SeekerProfile["availability"]["type"])}
                            className={`py-1.5 px-2 rounded-xl text-xs font-bold border transition-all text-center ${
                              availabilityType === t.id
                                ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                                : "bg-secondary text-muted-foreground border-transparent hover:bg-secondary/80"
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm font-bold text-foreground capitalize">
                        {profile?.availability?.type?.replace("-", " ") || "Full-time"}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-muted-foreground block mb-1">
                      Preferred Shifts
                    </label>
                    {editing ? (
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { id: "morning", label: "Morning (7 AM - 3 PM)" },
                          { id: "afternoon", label: "Afternoon (2 PM - 10 PM)" },
                          { id: "night", label: "Night (10 PM - 6 AM)" },
                          { id: "flexible", label: "Flexible Hours" },
                        ].map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => toggleShift(s.id)}
                            className={`py-1 px-2.5 rounded-lg text-[11px] font-bold border transition-all ${
                              shifts.includes(s.id)
                                ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                                : "bg-secondary text-muted-foreground border-transparent hover:bg-secondary/80"
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {profile?.availability?.shifts?.map((s) => (
                          <span
                            key={s}
                            className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-secondary text-foreground capitalize"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-border/60 flex items-center justify-between">
                    <span className="text-xs font-medium text-foreground">
                      Ready to join immediately
                    </span>
                    {editing ? (
                      <button
                        type="button"
                        onClick={() => setImmediateJoin(!immediateJoin)}
                        className={`w-10 h-6 rounded-full transition-colors relative flex items-center p-0.5 ${
                          immediateJoin ? "bg-primary" : "bg-secondary border border-border"
                        }`}
                      >
                        <motion.div
                          animate={{ x: immediateJoin ? 16 : 2 }}
                          className="w-4 h-4 rounded-full bg-white shadow-xs"
                        />
                      </button>
                    ) : (
                      <span className="text-xs font-bold text-primary">
                        {profile?.availability?.immediateJoin ? "Yes" : "No"}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Pay & Experience Card */}
              <div className="bg-card rounded-2xl p-5 border border-border shadow-2xs">
                <div className="flex items-center gap-2 mb-3">
                  <IndianRupee className="w-4 h-4 text-primary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Expected Pay & Experience
                  </h3>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-[11px] font-bold text-muted-foreground block mb-1">
                      Minimum Expected Salary (₹)
                    </label>
                    {editing ? (
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <IndianRupee className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-primary" />
                          <Input
                            type="number"
                            min={0}
                            step={500}
                            value={expectedMinPay}
                            onChange={(e) => setExpectedMinPay(Number(e.target.value))}
                            className="pl-8 h-9 text-xs font-bold rounded-xl bg-secondary border-transparent focus-visible:bg-card focus-visible:border-border"
                          />
                        </div>
                        <select
                          value={payPeriod}
                          onChange={(e) => setPayPeriod(e.target.value as "hour" | "day" | "month")}
                          className="h-9 px-3 text-xs font-bold rounded-xl bg-secondary border-border text-foreground outline-none"
                        >
                          <option value="month">Per Month</option>
                          <option value="day">Per Day</option>
                          <option value="hour">Per Hour</option>
                        </select>
                      </div>
                    ) : (
                      <p className="text-base font-black text-foreground flex items-center gap-1">
                        <IndianRupee className="w-4 h-4 text-primary" />
                        <span>{profile?.expectedPay?.min?.toLocaleString("en-IN") || "15,000"}</span>
                        <span className="text-xs font-normal text-muted-foreground">
                          / {profile?.expectedPay?.period || "month"}
                        </span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-muted-foreground block mb-1">
                      Total Experience
                    </label>
                    {editing ? (
                      <div className="grid grid-cols-4 gap-1.5">
                        {[
                          { val: 0, label: "Fresher" },
                          { val: 1, label: "1 Year" },
                          { val: 2, label: "2-3 Yrs" },
                          { val: 5, label: "5+ Yrs" },
                        ].map((exp) => (
                          <button
                            key={exp.val}
                            type="button"
                            onClick={() => setExperienceYears(exp.val)}
                            className={`py-1.5 rounded-xl text-xs font-bold border transition-all text-center ${
                              experienceYears === exp.val
                                ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                                : "bg-secondary text-muted-foreground border-transparent hover:bg-secondary/80"
                            }`}
                          >
                            {exp.label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs font-bold text-foreground">
                        {profile?.experienceYears === 0
                          ? "Fresher (No prior experience)"
                          : `${profile?.experienceYears} year(s) of practical experience`}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-muted-foreground block mb-1">
                      Highest Education
                    </label>
                    {editing ? (
                      <select
                        value={education}
                        onChange={(e) => setEducation(e.target.value as SeekerProfile["education"])}
                        className="w-full h-9 px-3 text-xs font-semibold rounded-xl bg-secondary border-border text-foreground outline-none"
                      >
                        {Object.entries(EDUCATION_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <GraduationCap className="w-3.5 h-3.5 text-primary" />
                        {EDUCATION_LABELS[profile?.education || "none"]}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* ── Languages Spoken ── */}
            <div className="bg-card rounded-2xl p-5 border border-border shadow-2xs">
              <div className="flex items-center gap-2 mb-3">
                <Languages className="w-4 h-4 text-primary" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Languages Spoken
                </h3>
              </div>

              {editing ? (
                <div className="flex flex-wrap gap-1.5">
                  {LANGUAGE_OPTIONS.map((lang) => {
                    const active = languages.includes(lang);
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => toggleLanguage(lang)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                          active
                            ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                            : "bg-secondary text-muted-foreground hover:bg-secondary/80 border-transparent"
                        }`}
                      >
                        {active && <Check className="w-3 h-3 inline mr-1" />}
                        {lang}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {profile?.languages?.map((lang) => (
                    <span
                      key={lang}
                      className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-secondary text-foreground border border-border/70 shadow-2xs"
                    >
                      {lang}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* ── App Language Preference ── */}
            <div className="bg-card rounded-2xl p-5 border border-border shadow-2xs">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-primary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {t("nav:language", { defaultValue: "App Language" })}
                  </h3>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  हिन्दी / मराठी / English
                </span>
              </div>
              <p className="text-xs text-muted-foreground mb-3">
                Choose the display language for JobNearby. Your preference is synced to your profile.
              </p>
              <div className="pt-1 max-w-sm">
                <LanguageSwitcher variant="chips" />
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
