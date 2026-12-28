import { useState, useEffect, useCallback, useMemo } from "react";
import { Link, useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslation } from "react-i18next";
import {
  MapPin, Search, Briefcase, Clock,
  BellRing, BellOff, Radar, SlidersHorizontal, X, Zap,
  CheckCircle2, XCircle, CalendarClock, Send,
  Eye, MoreHorizontal, ChevronRight, Inbox,
  Plus, Edit3, Trash2, AlertTriangle, Loader2,
  Star, ShieldCheck, Bookmark, Sparkles, ArrowRight,
  Navigation,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getUser, getToken } from "@/lib/api";
import { NotificationBell } from "@/components/NotificationBell";
import { notificationsApi, type ApiNotification } from "@/api/notifications";
import { RoleSwitcherDropdown } from "@/components/RoleSwitcherDropdown";
import { jobAlertsApi, type JobAlert } from "@/api/job-alerts";
import { JobAlertModal } from "@/components/JobAlertModal";
import { QuickApplyModal, type QuickApplyJob } from "@/components/QuickApplyModal";
import { jobsApi } from "@/api/jobs";
import { applicationsApi, type Application as ApiApplication } from "@/api/applications";
import { seekerProfileApi, type SeekerProfile } from "@/api/seeker-profile";
import { formatMoney } from "@/lib/format";
import { MapContainer, TileLayer, Marker, Circle } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { getLastLocation, DEFAULT_FALLBACK_LOCATION } from "@/lib/locationStorage";

/* ─── Types ─────────────────────────────────────────────────── */
type AppStatus = "applied" | "reviewing" | "interview" | "offer" | "rejected";
type Tab = "browse" | "applications" | "alerts" | "saved";
type LangCode = "en" | "hi" | "mr";

export interface SeekerDashboardProps {
  onOpenAlertModal?: () => void;
  onOpenProfileDrawer?: () => void;
  onQuickApply?: (jobId: string) => void;
  onLanguageChange?: (lang: LangCode) => void;
}

interface DashboardJob {
  id: string;
  title: string;
  company: string;
  category: string;
  type: string;
  location: string;
  salary: string;
  distanceKm: number;
  distance: string;
  driveMinutes: number;
  posted: string;
  verified: boolean;
  skills: string[];
  chips: string[];
  resumePolicy?: "none" | "optional" | "required";
  logo: string;
  logoColor: string;
  lat: number;
  lng: number;
  pinX: number; // percentage for stylized map card
  pinY: number;
}

interface Application {
  id: string;
  title: string;
  company: string;
  location: string;
  salary: string;
  type: string;
  logo: string;
  logoColor: string;
  appliedDate: string;
  createdAtMs: number;
  status: AppStatus;
  timeline: { label: string; date: string; done: boolean }[];
  note?: string;
}

/* ─── Constants & Helpers ───────────────────────────────────── */
const GLASS_SURFACE =
  "bg-white/45 hover:bg-white/80 backdrop-blur-sm backdrop-saturate-150 border border-[#18181B]/20 shadow-[inset_0_1px_2px_rgba(15,23,42,0.12),0_2px_8px_rgba(15,23,42,0.06)] transition-all duration-200";
const GLASS_CARD =
  "bg-white/[0.35] backdrop-blur-[2px] backdrop-saturate-150 border border-[#18181B]/20 shadow-[0_8px_28px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.65)]";
const CATEGORY_PILLS = ["All", "Retail", "Café", "Delivery", "Salon", "Security"] as const;

const FALLBACK_JOBS: DashboardJob[] = [
  {
    id: "fallback-1",
    title: "Barista / Café Associate",
    company: "Bean & Brew",
    category: "Café",
    type: "full-time",
    location: "FC Road, Pune",
    salary: "₹15,000 – ₹18,000 / mo",
    distanceKm: 1.4,
    distance: "1.4 km away",
    driveMinutes: 8,
    posted: "Today",
    verified: true,
    skills: ["Espresso", "POS Billing", "Hospitality"],
    chips: ["Morning Shift", "Immediate Join", "Hindi, English"],
    resumePolicy: "optional",
    logo: "BB",
    logoColor: "bg-amber-500",
    lat: 18.5236,
    lng: 73.8414,
    pinX: 54,
    pinY: 42,
  },
  {
    id: "fallback-2",
    title: "Retail Store Supervisor",
    company: "Metro Mart",
    category: "Retail",
    type: "full-time",
    location: "Kothrud, Pune",
    salary: "₹22,000 – ₹28,000 / mo",
    distanceKm: 2.1,
    distance: "2.1 km away",
    driveMinutes: 11,
    posted: "1 day ago",
    verified: true,
    skills: ["Inventory", "Customer Service", "Billing"],
    chips: ["Flexible Shift", "Resume Optional", "Hindi, Marathi"],
    resumePolicy: "optional",
    logo: "MM",
    logoColor: "bg-zinc-900",
    lat: 18.5074,
    lng: 73.8077,
    pinX: 36,
    pinY: 56,
  },
  {
    id: "fallback-3",
    title: "Local Delivery Executive",
    company: "SwiftLogistics",
    category: "Delivery",
    type: "full-time",
    location: "Shivaji Nagar, Pune",
    salary: "₹18,000 – ₹25,000 / mo",
    distanceKm: 3.4,
    distance: "3.4 km away",
    driveMinutes: 15,
    posted: "Today",
    verified: true,
    skills: ["Navigation", "COD Handling"],
    chips: ["Flexible Shift", "Has Vehicle Required", "Immediate Join"],
    resumePolicy: "none",
    logo: "SL",
    logoColor: "bg-emerald-600",
    lat: 18.5308,
    lng: 73.8475,
    pinX: 68,
    pinY: 63,
  },
  {
    id: "fallback-4",
    title: "Salon Stylist & Beautician",
    company: "Glow & Style",
    category: "Salon",
    type: "contract",
    location: "Baner, Pune",
    salary: "₹20,000 – ₹30,000 / mo",
    distanceKm: 4.2,
    distance: "4.2 km away",
    driveMinutes: 17,
    posted: "2 days ago",
    verified: true,
    skills: ["Hair Styling", "Skincare", "Client Care"],
    chips: ["Afternoon Shift", "Resume Optional", "Marathi, English"],
    resumePolicy: "optional",
    logo: "GS",
    logoColor: "bg-amber-600",
    lat: 18.559,
    lng: 73.7868,
    pinX: 29,
    pinY: 32,
  },
  {
    id: "fallback-5",
    title: "Night Security Supervisor",
    company: "Aegis Guard Services",
    category: "Security",
    type: "full-time",
    location: "Deccan, Pune",
    salary: "₹16,500 – ₹20,000 / mo",
    distanceKm: 2.8,
    distance: "2.8 km away",
    driveMinutes: 12,
    posted: "3 days ago",
    verified: true,
    skills: ["CCTV Monitoring", "Gate Log"],
    chips: ["Night Shift", "Immediate Join", "Hindi, Marathi"],
    resumePolicy: "none",
    logo: "AG",
    logoColor: "bg-slate-800",
    lat: 18.5167,
    lng: 73.8411,
    pinX: 62,
    pinY: 28,
  },
];

const LOGO_COLORS = [
  "bg-amber-500",
  "bg-zinc-900",
  "bg-emerald-600",
  "bg-amber-600",
  "bg-slate-800",
];

const TYPE_LABELS: Record<string, string> = {
  "full-time": "Full-time",
  "part-time": "Part-time",
  contract: "Contract",
  freelance: "Freelance",
  "daily-wage": "Daily Wage",
  internship: "Internship",
};

const STATUS_CONFIG: Record<
  AppStatus,
  { label: string; color: string; bg: string; icon: React.ReactNode }
> = {
  applied: {
    label: "Applied",
    color: "text-zinc-700",
    bg: "bg-zinc-100",
    icon: <Send className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  reviewing: {
    label: "Reviewing",
    color: "text-amber-700",
    bg: "bg-amber-100",
    icon: <Eye className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  interview: {
    label: "Interview",
    color: "text-amber-900",
    bg: "bg-yellow-200",
    icon: <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  offer: {
    label: "Offer",
    color: "text-emerald-700",
    bg: "bg-emerald-100",
    icon: <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  rejected: {
    label: "Not Selected",
    color: "text-red-600",
    bg: "bg-red-50",
    icon: <XCircle className="w-3.5 h-3.5" aria-hidden="true" />,
  },
};

function matchesCategoryPill(job: DashboardJob, pill: string): boolean {
  if (pill === "All") return true;
  const hay = `${job.category} ${job.title} ${job.skills.join(" ")}`.toLowerCase();
  if (pill === "Café") return /caf[eé]|barista|restaurant|coffee|food|kitchen/.test(hay);
  return hay.includes(pill.toLowerCase());
}

function formatJobSalary(salary?: string, salaryMin?: number, salaryMax?: number): string {
  if (salary && salary.trim()) {
    return salary.includes("₹") ? salary : salary;
  }
  if (salaryMin && salaryMax) {
    return `${formatMoney(salaryMin)} – ${formatMoney(salaryMax)} / mo`;
  }
  if (salaryMin) return `${formatMoney(salaryMin)}+ / mo`;
  return "Competitive";
}

function computeProfileReadiness(profile: SeekerProfile | null, hasAlert: boolean): {
  percent: number;
  missingLabel: string;
} {
  if (!profile) {
    return { percent: 80, missingLabel: "Education" };
  }
  // Weighted toward location/alert, categories, expected pay, and availability
  const checks: Array<{ label: string; weight: number; done: boolean }> = [
    { label: "Location & Alerts", weight: 20, done: hasAlert || Boolean(profile.categories?.length) },
    { label: "Categories", weight: 20, done: Boolean(profile.categories?.length) },
    { label: "Expected Pay", weight: 20, done: Boolean(profile.expectedPay?.min && profile.expectedPay.min > 0) },
    { label: "Availability", weight: 15, done: Boolean(profile.availability?.type) },
    { label: "Skills", weight: 10, done: Boolean(profile.skills?.length) },
    { label: "Education", weight: 10, done: Boolean(profile.education && profile.education !== "none") },
    { label: "Résumé", weight: 5, done: Boolean(profile.resume) },
  ];
  const percent = checks.reduce((sum, c) => sum + (c.done ? c.weight : 0), 0);
  const nextMissing = checks.find((c) => !c.done)?.label ?? "All complete";
  return { percent: Math.min(100, percent), missingLabel: nextMissing };
}

const mapApiAppToDisplay = (app: ApiApplication): Application => {
  const job = typeof app.jobId === "object" && app.jobId !== null ? app.jobId : null;
  const createdAtMs = app.createdAt ? new Date(app.createdAt).getTime() : Date.now();
  const appliedDate = app.createdAt
    ? new Date(app.createdAt).toLocaleDateString("en-IN", {
      month: "short",
      day: "numeric",
      year: "numeric",
    })
    : "Recently";

  const stages: { label: string; key: AppStatus }[] = [
    { label: "Applied", key: "applied" },
    { label: "Reviewing", key: "reviewing" },
    { label: "Interview", key: "interview" },
    { label: "Offer", key: app.status === "rejected" ? "rejected" : "offer" },
  ];

  const statusOrder: Record<string, number> = {
    applied: 1,
    reviewing: 2,
    interview: 3,
    offer: 4,
    rejected: 4,
    withdrawn: 0,
  };
  const currentLevel = statusOrder[app.status] ?? 1;

  const timeline = stages.map((st, idx) => {
    const stageLevel = idx + 1;
    const historyItem = app.statusHistory?.find((h) => h.status === st.key);
    return {
      label: st.label,
      date: historyItem
        ? new Date(historyItem.at).toLocaleDateString("en-IN", {
          month: "short",
          day: "numeric",
        })
        : stageLevel <= currentLevel
          ? "Done"
          : "—",
      done: stageLevel <= currentLevel,
    };
  });

  return {
    id: app._id,
    title: job?.title ?? "Job Listing",
    company: job?.company ?? "Company",
    location: job?.location ?? "",
    salary: job?.salary ?? "Competitive",
    type: job?.type ?? "full-time",
    logo: (job?.company ?? "ET").slice(0, 2).toUpperCase(),
    logoColor: "bg-zinc-900",
    appliedDate,
    createdAtMs,
    status: (app.status === "withdrawn" ? "rejected" : app.status) as AppStatus,
    timeline,
    note: app.note,
  };
};

/* ─── Minimal Amber Sparkline SVG ───────────────────────────── */
function Sparkline({ points }: { points: string }) {
  return (
    <svg
      viewBox="0 0 64 20"
      className="w-14 h-5 text-amber-500 flex-shrink-0"
      fill="none"
      aria-hidden="true"
    >
      <polyline
        points={points}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ─── Circular Profile Readiness Ring ───────────────────────── */
function ReadinessRing({ percent }: { percent: number }) {
  const size = 34;
  const stroke = 3;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (percent / 100) * circ;

  return (
    <div
      className="relative flex items-center justify-center flex-shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Profile readiness ${percent}%`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="#EAE6DF"
          strokeWidth={stroke}
          fill="none"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="#F59E0B"
          strokeWidth={stroke}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          fill="none"
        />
      </svg>
      <span className="absolute text-[9px] font-extrabold text-[#18181B]">
        {percent}%
      </span>
    </div>
  );
}

/* ─── Toast Component ───────────────────────────────────────── */
interface ToastProps {
  id: string;
  title: string;
  body: string;
  onDismiss: (id: string) => void;
}
function JobToast({ id, title, body, onDismiss }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(id), 6000);
    return () => clearTimeout(timer);
  }, [id, onDismiss]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 40, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 24, scale: 0.95 }}
      className="bg-white rounded-2xl shadow-xl border border-[#EAE6DF] p-4 w-80 flex items-start gap-3"
    >
      <div className="w-9 h-9 rounded-xl bg-yellow-400/20 text-amber-600 flex items-center justify-center flex-shrink-0">
        <Radar className="w-4 h-4" aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-bold text-[#18181B]">{title}</p>
        <p className="text-xs text-zinc-600 mt-0.5 leading-snug">{body}</p>
      </div>
      <button
        type="button"
        onClick={() => onDismiss(id)}
        aria-label={`Dismiss notification: ${title}`}
        className="w-6 h-6 rounded-full bg-zinc-100 hover:bg-zinc-200 flex items-center justify-center text-zinc-500 flex-shrink-0"
      >
        <X className="w-3 h-3" aria-hidden="true" />
      </button>
    </motion.div>
  );
}

/* ─── Application Timeline ──────────────────────────────────── */
function Timeline({ steps }: { steps: Application["timeline"] }) {
  const doneCount = steps.filter((s) => s.done).length;
  return (
    <div className="flex items-center gap-0 mt-3">
      {steps.map((step, i) => (
        <div key={step.label} className="flex items-center flex-1 min-w-0">
          <div className="flex flex-col items-center flex-shrink-0">
            <div
              className={`w-6 h-6 rounded-full flex items-center justify-center border-2 transition-all ${step.done
                ? i === doneCount - 1
                  ? "border-amber-500 bg-yellow-400 text-[#18181B]"
                  : "border-emerald-500 bg-emerald-500 text-white"
                : "border-[#EAE6DF] bg-white"
                }`}
            >
              {step.done ? (
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              ) : (
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-300" />
              )}
            </div>
            <p className="text-[10px] font-medium text-zinc-600 mt-1 whitespace-nowrap">
              {step.label}
            </p>
            <p className="text-[10px] text-zinc-400">{step.date}</p>
          </div>
          {i < steps.length - 1 && (
            <div
              className={`h-0.5 flex-1 mx-1 rounded-full mb-5 ${steps[i + 1]?.done ? "bg-amber-400" : "bg-[#EAE6DF]"
                }`}
            />
          )}
        </div>
      ))}
    </div>
  );
}

/* ─── Main Component ────────────────────────────────────────── */
export default function SeekerDashboard({
  onOpenAlertModal,
  onOpenProfileDrawer,
  onQuickApply,
  onLanguageChange,
}: SeekerDashboardProps = {}) {
  const { t, i18n } = useTranslation(["nav", "alerts", "common"]);
  const [, navigate] = useLocation();

  const [tab, setTab] = useState<Tab>(() => {
    try {
      const p = new URLSearchParams(window.location.search).get("tab");
      if (p === "applications" || p === "alerts" || p === "saved" || p === "browse") {
        return p;
      }
    } catch {
      // ignore
    }
    return "browse";
  });

  const handleLanguageSwitch = (nextLang: LangCode) => {
    void i18n.changeLanguage(nextLang);
    onLanguageChange?.(nextLang);
  };

  /* ── Browse Filters ── */
  const [search, setSearch] = useState("");
  const [radiusKm, setRadiusKm] = useState(10);
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [selectedPinId, setSelectedPinId] = useState<string>(FALLBACK_JOBS[0]!.id);

  /* ── Data State ── */
  const [jobsList, setJobsList] = useState<DashboardJob[]>(FALLBACK_JOBS);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [applications, setApplications] = useState<Application[]>([]);
  const [statusFilter, setStatusFilter] = useState<AppStatus | "all">("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [profile, setProfile] = useState<SeekerProfile | null>(null);

  /* ── Quick Apply Modal State ── */
  const [quickApplyJob, setQuickApplyJob] = useState<QuickApplyJob | null>(null);

  /* ── Notifications State ── */
  const [notifications, setNotifications] = useState<ApiNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastProps[]>([]);

  /* ── Job Alerts State ── */
  const [alerts, setAlerts] = useState<JobAlert[]>([]);
  const [alertCount, setAlertCount] = useState<number>(0);
  const [alertsLoading, setAlertsLoading] = useState<boolean>(false);
  const [alertModalOpen, setAlertModalOpen] = useState<boolean>(false);
  const [editingAlert, setEditingAlert] = useState<JobAlert | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const dismissToast = useCallback(
    (id: string) => setToasts((p) => p.filter((item) => item.id !== id)),
    []
  );

  const loadNotifications = useCallback(async () => {
    try {
      const res = await notificationsApi.list({ limit: 30 });
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore
    }
  }, []);

  const loadAlerts = useCallback(async () => {
    try {
      setAlertsLoading(true);
      const res = await jobAlertsApi.getJobAlerts();
      setAlerts(res.alerts || []);
      setAlertCount(res.count ?? res.alerts?.length ?? 0);
    } catch {
      // ignore
    } finally {
      setAlertsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
    void loadAlerts();
    seekerProfileApi
      .getMine()
      .then((res) => {
        if (res?.profile) setProfile(res.profile);
      })
      .catch(() => { });
  }, [loadNotifications, loadAlerts]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [jobsRes, appsRes, savedRes] = await Promise.all([
        jobsApi.list().catch(() => null),
        applicationsApi.getMyApplications().catch(() => null),
        applicationsApi.getMySavedJobs().catch(() => null),
      ]);
      if (!mounted) return;

      if (jobsRes?.jobs?.length) {
        const mapped: DashboardJob[] = jobsRes.jobs.map((j, idx) => {
          const distKm = j.distance ? Number((j.distance / 1000).toFixed(1)) : 1.4 + (idx % 6) * 1.1;
          const driveMinutes = Math.max(4, Math.round(distKm * 4 + 2));
          const skills = j.skills ?? [];
          const chips: string[] = [];
          if (j.type) chips.push(TYPE_LABELS[j.type] ?? j.type);
          if (j.resumePolicy === "optional") chips.push("Resume Optional");
          if (j.resumePolicy === "required") chips.push("Resume Required");
          skills.slice(0, 2).forEach((s) => chips.push(s));

          return {
            id: j._id,
            title: j.title,
            company: j.company,
            category: j.category || "Other",
            type: j.type,
            location: j.location,
            salary: formatJobSalary(j.salary),
            distanceKm: distKm,
            distance: `${distKm.toFixed(1)} km away`,
            driveMinutes,
            posted: j.createdAt
              ? new Date(j.createdAt).toLocaleDateString("en-IN", { month: "short", day: "numeric" })
              : "Recent",
            verified: true,
            skills,
            chips: chips.slice(0, 3),
            resumePolicy: j.resumePolicy,
            logo: (j.company || "ET").slice(0, 2).toUpperCase(),
            logoColor: LOGO_COLORS[idx % LOGO_COLORS.length]!,
            lat:
              j.geoLocation?.coordinates?.[1] ??
              DEFAULT_FALLBACK_LOCATION.lat + Math.sin(idx * 1.3) * 0.02,
            lng:
              j.geoLocation?.coordinates?.[0] ??
              DEFAULT_FALLBACK_LOCATION.lng + Math.cos(idx * 1.3) * 0.02,
            pinX: 25 + ((idx * 23) % 52),
            pinY: 22 + ((idx * 19) % 54),
          };
        });
        setJobsList(mapped);
        setSelectedPinId(mapped[0]!.id);
      }

      if (appsRes?.applications) {
        setApplications(appsRes.applications.map(mapApiAppToDisplay));
      }

      if (savedRes?.savedJobs?.length) {
        const ids = new Set(
          savedRes.savedJobs.map((sj) => sj.jobId?._id).filter(Boolean) as string[]
        );
        setSaved(ids);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  /* ── SSE Live Notifications ── */
  useEffect(() => {
    let src: EventSource | null = null;
    const token = getToken();
    if (!token) return;

    const connect = () => {
      src = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
      src.addEventListener("notification", (e: MessageEvent) => {
        try {
          const notif = JSON.parse(e.data) as ApiNotification;
          setNotifications((p) => [notif, ...p.filter((n) => n._id !== notif._id)]);
          setUnreadCount((c) => c + 1);
          setToasts((p) => [
            { id: notif._id, title: notif.title, body: notif.message, onDismiss: dismissToast },
            ...p,
          ]);
        } catch {
          // ignore
        }
      });
      src.onerror = () => {
        if (src) {
          src.close();
          src = null;
        }
        setTimeout(connect, 3000);
      };
    };
    connect();
    return () => {
      if (src) src.close();
    };
  }, [dismissToast]);

  /* ── Actions ── */
  const openAlertModal = (alert: JobAlert | null = null) => {
    setEditingAlert(alert);
    setAlertModalOpen(true);
    onOpenAlertModal?.();
  };

  const openProfile = () => {
    if (onOpenProfileDrawer) {
      onOpenProfileDrawer();
    } else {
      navigate("/profile");
    }
  };

  const handleQuickApplyOpen = (job: DashboardJob) => {
    setQuickApplyJob({
      id: job.id,
      title: job.title,
      company: job.company,
      category: job.category,
      salary: job.salary,
      type: job.type,
      skills: job.skills,
      location: job.location,
      resumePolicy: job.resumePolicy,
    });
    onQuickApply?.(job.id);
  };

  const handleQuickApplySuccess = () => {
    void applicationsApi
      .getMyApplications()
      .then((res) => {
        if (res.applications) setApplications(res.applications.map(mapApiAppToDisplay));
      })
      .catch(() => { });
  };

  const toggleSave = async (jobId: string) => {
    const isSaved = saved.has(jobId);
    setSaved((prev) => {
      const next = new Set(prev);
      if (isSaved) next.delete(jobId);
      else next.add(jobId);
      return next;
    });
    try {
      if (isSaved) await applicationsApi.unsaveJob(jobId);
      else await applicationsApi.saveJob(jobId);
    } catch {
      setSaved((prev) => {
        const next = new Set(prev);
        if (isSaved) next.add(jobId);
        else next.delete(jobId);
        return next;
      });
    }
  };

  const toggleAlertEnabled = async (alert: JobAlert) => {
    const previous = alert.isEnabled;
    setAlerts((prev) =>
      prev.map((a) => (a._id === alert._id ? { ...a, isEnabled: !previous } : a))
    );
    try {
      await jobAlertsApi.updateJobAlert(alert._id, { isEnabled: !previous });
    } catch {
      setAlerts((prev) =>
        prev.map((a) => (a._id === alert._id ? { ...a, isEnabled: previous } : a))
      );
    }
  };

  const handleDeleteAlert = async (id: string) => {
    try {
      setDeletingId(id);
      await jobAlertsApi.deleteJobAlert(id);
      setAlerts((prev) => prev.filter((a) => a._id !== id));
      setAlertCount((c) => Math.max(0, c - 1));
      setDeleteConfirmId(null);
    } catch {
      // ignore
    } finally {
      setDeletingId(null);
    }
  };

  const handleAlertSaved = (savedAlert: JobAlert) => {
    setAlerts((prev) => {
      const exists = prev.some((a) => a._id === savedAlert._id);
      return exists ? prev.map((a) => (a._id === savedAlert._id ? savedAlert : a)) : [savedAlert, ...prev];
    });
    setAlertCount((c) => (alerts.some((a) => a._id === savedAlert._id) ? c : c + 1));
  };

  const markAllRead = async () => {
    try {
      await notificationsApi.markAllRead();
      setNotifications((p) => p.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const markRead = async (id: string, link?: string) => {
    try {
      await notificationsApi.markRead(id);
      setNotifications((p) => p.map((n) => (n._id === id ? { ...n, read: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
      if (link) navigate(link);
    } catch {
      if (link) navigate(link);
    }
  };

  const jumpToStage = (stage: AppStatus) => {
    setStatusFilter(stage);
    setTab("applications");
  };

  /* ── Derived Metrics ── */
  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobsList.filter((j) => {
      const matchesSearch =
        !q ||
        j.title.toLowerCase().includes(q) ||
        j.company.toLowerCase().includes(q) ||
        j.skills.some((s) => s.toLowerCase().includes(q));
      const matchesCat = matchesCategoryPill(j, activeCategory);
      const matchesRadius = j.distanceKm <= radiusKm;
      return matchesSearch && matchesCat && matchesRadius;
    });
  }, [jobsList, search, activeCategory, radiusKm]);

  const savedJobsList = useMemo(
    () => jobsList.filter((j) => saved.has(j.id)),
    [jobsList, saved]
  );

  const appCounts = useMemo(() => {
    const counts: Record<string, number> = { all: applications.length };
    applications.forEach((a) => {
      counts[a.status] = (counts[a.status] ?? 0) + 1;
    });
    return counts;
  }, [applications]);

  const appliedCount = applications.length;
  const reviewingCount = appCounts["reviewing"] ?? 0;
  const interviewCount = appCounts["interview"] ?? 0;
  const offerCount = appCounts["offer"] ?? 0;
  const activeCount = reviewingCount + interviewCount + offerCount;
  const responseRate = appliedCount > 0 ? Math.round((activeCount / appliedCount) * 100) : 0;
  const weekAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const appliedThisWeek = applications.filter((a) => a.createdAtMs >= weekAgoMs).length;
  const staleCount = applications.filter(
    (a) => a.status === "applied" && Date.now() - a.createdAtMs >= 10 * 24 * 60 * 60 * 1000
  ).length;
  const nextInterview = applications.find((a) => a.status === "interview");

  const readiness = computeProfileReadiness(profile, alerts.some((a) => a.isEnabled));
  const primaryAlert = alerts.find((a) => a.isEnabled) ?? alerts[0] ?? null;
  const selectedPinJob =
    filteredJobs.find((j) => j.id === selectedPinId) ?? filteredJobs[0] ?? jobsList[0] ?? FALLBACK_JOBS[0]!;

  const activeCategorySummary =
    activeCategory === "All" ? "Retail, Café & more" : activeCategory;

  const filteredApps = applications.filter(
    (a) => statusFilter === "all" || a.status === statusFilter
  );

  const funnelStages: Array<{ key: AppStatus; label: string; count: number; widthPct: number }> = [
    { key: "applied", label: "Applied", count: appliedCount, widthPct: appliedCount > 0 ? 100 : 12 },
    {
      key: "reviewing",
      label: "Reviewing",
      count: reviewingCount,
      widthPct: appliedCount > 0 ? Math.max(10, Math.round((reviewingCount / appliedCount) * 100)) : 8,
    },
    {
      key: "interview",
      label: "Interview",
      count: interviewCount,
      widthPct: appliedCount > 0 ? Math.max(10, Math.round((interviewCount / appliedCount) * 100)) : 6,
    },
    {
      key: "offer",
      label: "Offer",
      count: offerCount,
      widthPct: appliedCount > 0 ? Math.max(8, Math.round((offerCount / appliedCount) * 100)) : 4,
    },
  ];

  const mapCenter = useMemo(() => {
    const loc = getLastLocation();
    return {
      lat: loc?.lat ?? DEFAULT_FALLBACK_LOCATION.lat,
      lng: loc?.lng ?? DEFAULT_FALLBACK_LOCATION.lng,
    };
  }, []);

  const userCenterIcon = useMemo(
    () =>
      L.divIcon({
        className: "",
        iconSize: [16, 16],
        iconAnchor: [8, 8],
        html: `<div style="width:16px;height:16px;border-radius:50%;background:#18181B;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.35)"></div>`,
      }),
    []
  );

  const makeMiniPinIcon = useCallback(
    (selected: boolean) =>
      L.divIcon({
        className: "",
        iconSize: [selected ? 30 : 24, selected ? 30 : 24],
        iconAnchor: [selected ? 15 : 12, selected ? 15 : 12],
        html: `<div style="width:${selected ? 30 : 24}px;height:${selected ? 30 : 24}px;border-radius:50%;background:${selected ? "#18181B" : "#FACC15"};border:2.5px solid #FFFFFF;box-shadow:0 3px 10px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;color:${selected ? "#FACC15" : "#18181B"};font-weight:800;font-size:11px;">●</div>`,
      }),
    []
  );

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-[#18181B] font-sans relative overflow-x-clip">
      {/* Homepage-matched Doodle Wallpaper Pattern Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-[0.22] mix-blend-multiply"
        style={{
          backgroundImage: "url('/assets/doodle-bg.jpg')",
          backgroundRepeat: "repeat",
          backgroundSize: "420px 420px",
        }}
      />
      {/* Ambient frosted-glass background glows */}
      <div
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#FACC15]/20 blur-3xl" />
        <div className="absolute top-32 -right-24 w-[28rem] h-[28rem] rounded-full bg-amber-200/25 blur-3xl" />
        <div className="absolute bottom-10 left-1/3 w-96 h-96 rounded-full bg-emerald-100/25 blur-3xl" />
      </div>

      {/* ── Toast Container ── */}
      <div className="fixed bottom-6 right-6 z-[100] flex flex-col-reverse gap-3 pointer-events-none">
        <AnimatePresence>
          {toasts.map((item) => (
            <div key={item.id} className="pointer-events-auto">
              <JobToast {...item} onDismiss={dismissToast} />
            </div>
          ))}
        </AnimatePresence>
      </div>

      {/* ── 1. Floating Rounded Top Navigation Bar (matched to Home.tsx) ── */}
      <header className="sticky top-3 inset-x-0 z-50 px-3 sm:px-6 lg:px-8 pointer-events-none">
        <div className="max-w-7xl mx-auto rounded-2xl bg-white/[0.57] backdrop-blur-[2px] backdrop-saturate-150 border border-[#18181B]/25 shadow-[0_8px_32px_rgba(15,23,42,0.08)] pointer-events-auto overflow-hidden">
          <div className="px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
            <Link href="/" className="flex items-center gap-1 flex-shrink-0">
              <img src="/logo.svg" alt="ethye" className="w-9 h-9 object-contain" />
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-lg tracking-tight leading-none text-[#0F172A]">
                  Ethye
                </span>
                <span className="hidden sm:inline-block text-[9px] font-extrabold uppercase tracking-widest text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-md">
                  Local Hub
                </span>
              </div>
            </Link>

            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-1 text-xs font-semibold"
            >
              <Link
                href="/"
                className="px-3 py-1.5 rounded-lg text-slate-600 hover:text-[#0F172A] hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Home
              </Link>
              <Link
                href="/explore"
                className="px-3 py-1.5 rounded-lg text-slate-600 hover:text-[#0F172A] hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Explore
              </Link>
              <Link
                href="/profile"
                className="px-3 py-1.5 rounded-lg text-slate-600 hover:text-[#0F172A] hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Profile
              </Link>
            </nav>

            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => openAlertModal(null)}
                className={`hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-xs font-bold text-[#0F172A] ${GLASS_SURFACE}`}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Alert
              </button>
              <NotificationBell />
              <RoleSwitcherDropdown
                onLanguageChange={handleLanguageSwitch}
                onOpenProfile={openProfile}
                profileReadiness={readiness.percent}
              />
            </div>
          </div>
        </div>
      </header>

      {/* ── Centered Floating Pill Tabs Below Navbar ── */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-2">
        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-[#18181B]/20" aria-hidden="true" />
          <nav
            aria-label="Seeker dashboard navigation"
            className="inline-flex items-center gap-1 p-1 rounded-full bg-white/[0.26] backdrop-blur-[2px] backdrop-saturate-150 border border-[#18181B]/25 shadow-sm overflow-x-auto max-w-full"
          >
            {(
              [
                {
                  key: "browse",
                  label: `Browse (${filteredJobs.length} nearby)`,
                  icon: Search,
                },
                {
                  key: "applications",
                  label: `Applications${appliedCount ? ` (${appliedCount})` : ""}`,
                  icon: Inbox,
                },
                {
                  key: "alerts",
                  label: `Alerts${unreadCount ? ` (${unreadCount})` : ""}`,
                  icon: BellRing,
                },
                {
                  key: "saved",
                  label: `Saved${saved.size ? ` (${saved.size})` : ""}`,
                  icon: Bookmark,
                },
              ] as const
            ).map(({ key, label, icon: Icon }) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap transition-all ${
                    active
                      ? "bg-[#FEF3C7] text-[#78350F] font-bold shadow-xs"
                      : "text-zinc-600 font-medium hover:text-[#18181B]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </nav>
          <div className="h-px flex-1 bg-[#18181B]/20" aria-hidden="true" />
        </div>
      </div>

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* ── 2. Top Bento Strip (8 / 4 Asymmetric Split) ── */}
        <section
          aria-label="Application overview"
          className="grid grid-cols-1 lg:grid-cols-12 gap-4"
        >
          {/* Left 8 Cols: 5 KPI Cards + Stage Funnel Bar */}
          <div className="lg:col-span-8 flex flex-col gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {/* Applied */}
              <div className={`${GLASS_CARD} rounded-2xl p-4 flex flex-col justify-between`}>
                <div className="flex items-start justify-between gap-1">
                  <p className="text-[11px] font-semibold text-zinc-500">Applied</p>
                  <Sparkline points="2,16 14,13 26,15 38,9 50,11 62,4" />
                </div>
                <div className="mt-2">
                  <p className="text-2xl font-extrabold tracking-tight text-[#18181B]">
                    {appliedCount}
                  </p>
                  <p className="text-[11px] text-amber-600 font-semibold mt-0.5">
                    +{appliedThisWeek} this week
                  </p>
                </div>
              </div>

              {/* Active */}
              <div className={`${GLASS_CARD} rounded-2xl p-4 flex flex-col justify-between`}>
                <p className="text-[11px] font-semibold text-zinc-500">Active</p>
                <div className="mt-2">
                  <p className="text-2xl font-extrabold tracking-tight text-[#18181B]">
                    {activeCount}
                  </p>
                  <p className="text-[11px] text-zinc-500 font-medium mt-0.5">In Review</p>
                </div>
              </div>

              {/* Response */}
              <div className={`${GLASS_CARD} rounded-2xl p-4 flex flex-col justify-between`}>
                <div className="flex items-start justify-between gap-1">
                  <p className="text-[11px] font-semibold text-zinc-500">Response</p>
                  <Sparkline points="2,15 16,14 28,11 40,12 52,7 62,6" />
                </div>
                <div className="mt-2">
                  <p className="text-2xl font-extrabold tracking-tight text-[#18181B]">
                    {responseRate}%
                  </p>
                  <p className="text-[11px] text-zinc-500 font-medium mt-0.5">Reply rate</p>
                </div>
              </div>

              {/* Interviews */}
              <div className={`${GLASS_CARD} rounded-2xl p-4 flex flex-col justify-between`}>
                <p className="text-[11px] font-semibold text-zinc-500">Interviews</p>
                <div className="mt-2">
                  <p className="text-2xl font-extrabold tracking-tight text-[#18181B]">
                    {interviewCount}
                  </p>
                  <p className="text-[11px] text-amber-600 font-semibold mt-0.5">Upcoming</p>
                </div>
              </div>

              {/* Offers */}
              <div className={`${GLASS_CARD} rounded-2xl p-4 flex flex-col justify-between col-span-2 sm:col-span-1`}>
                <p className="text-[11px] font-semibold text-zinc-500">Offers</p>
                <div className="mt-2">
                  <p className="text-2xl font-extrabold tracking-tight text-[#18181B]">
                    {offerCount}
                  </p>
                  <p className="text-[11px] text-zinc-500 font-medium mt-0.5">Pending</p>
                </div>
              </div>
            </div>

            {/* Horizontal Stage Funnel Bar */}
            <div className={`${GLASS_CARD} rounded-2xl p-4`}>
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-bold text-[#18181B]">Application Funnel</p>
                <p className="text-[11px] text-zinc-500">Click any stage to filter</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {funnelStages.map((stage, idx) => (
                  <button
                    key={stage.key}
                    type="button"
                    onClick={() => jumpToStage(stage.key)}
                    className="group text-left p-2.5 rounded-xl bg-[#FAF8F3] hover:bg-amber-50 border border-[#18181B]/15 hover:border-[#F59E0B]/70 transition-all"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-[#18181B] mb-2">
                      <span>
                        {stage.label} ({stage.count})
                      </span>
                      {idx < funnelStages.length - 1 && (
                        <ArrowRight
                          className="w-3 h-3 text-zinc-400 group-hover:text-amber-600"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#EAE6DF] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#FACC15] to-[#F59E0B] transition-all duration-300"
                        style={{ width: `${stage.widthPct}%` }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right 4 Cols: High-Contrast Dark Charcoal TODAY QUEUE Card */}
          <div className="lg:col-span-4 bg-[#18181B] text-white rounded-2xl shadow-md p-5 flex flex-col justify-between border border-white/10">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-wider uppercase text-[#FACC15]">
                  <Zap className="w-3.5 h-3.5 fill-[#FACC15]" aria-hidden="true" />
                  Today Queue
                </div>
                <span className="text-[11px] text-zinc-400">
                  {nextInterview ? "Priority" : "All clear"}
                </span>
              </div>

              {nextInterview ? (
                <div className="space-y-3">
                  <p className="text-sm font-semibold leading-snug text-white">
                    Interview with {nextInterview.company} · {nextInterview.title}
                  </p>
                  <button
                    type="button"
                    onClick={() => jumpToStage("interview")}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#FACC15] hover:bg-[#F59E0B] text-[#18181B] text-xs font-extrabold transition-colors"
                  >
                    Prep Notes
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm font-semibold leading-snug text-white">
                    {appliedCount === 0
                      ? "Start applying to nearby verified jobs to fill your queue."
                      : "No interviews scheduled today. Check new nearby roles to stay ahead."}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate("/explore")}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#FACC15] hover:bg-[#F59E0B] text-[#18181B] text-xs font-extrabold transition-colors"
                  >
                    Explore Jobs
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>

            <div className="mt-6 pt-3.5 border-t border-white/10 flex items-center justify-between gap-2 text-xs">
              <span className="text-zinc-300">
                {staleCount > 0
                  ? `${staleCount} stale application${staleCount !== 1 ? "s" : ""} (10+ days)`
                  : "0 stale applications (10+ days)"}
              </span>
              <button
                type="button"
                onClick={() => jumpToStage("applied")}
                className="font-bold text-[#FACC15] hover:text-yellow-300 whitespace-nowrap"
              >
                Follow Up
              </button>
            </div>
          </div>
        </section>

        {/* ── 3. Main Split Workspace ── */}
        <AnimatePresence mode="wait">
          {tab === "browse" && (
            <motion.section
              key="browse"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
            >
              {/* Left 8 Cols: Job Feed */}
              <div className="lg:col-span-8 space-y-4">
                {/* Search Bar + Radius Slider Pill */}
                <div className={`${GLASS_CARD} rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center gap-3`}>
                  <div className="relative flex-1">
                    <Search
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400"
                      aria-hidden="true"
                    />
                    <Input
                      placeholder="Search roles, shops, or skills..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-10 h-10 bg-[#FAF8F3] border-[#EAE6DF] rounded-xl text-sm"
                    />
                  </div>

                  <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-[#FAF8F3] border border-[#EAE6DF] flex-shrink-0">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                    <label htmlFor="seeker-radius-slider" className="text-xs font-bold text-[#18181B] whitespace-nowrap">
                      {radiusKm} km
                    </label>
                    <input
                      id="seeker-radius-slider"
                      type="range"
                      min={1}
                      max={25}
                      value={radiusKm}
                      onChange={(e) => setRadiusKm(Number(e.target.value))}
                      className="w-20 accent-[#F59E0B] cursor-pointer"
                    />
                    <span className="hidden xl:inline text-[11px] text-zinc-500 border-l border-[#EAE6DF] pl-2 whitespace-nowrap">
                      {activeCategorySummary}
                    </span>
                  </div>
                </div>

                {/* Horizontal Category Filter Pills */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {CATEGORY_PILLS.map((pill) => {
                    const active = activeCategory === pill;
                    return (
                      <button
                        key={pill}
                        type="button"
                        onClick={() => setActiveCategory(pill)}
                        aria-pressed={active}
                        className={`px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border ${active
                          ? "bg-[#FACC15]/30 border-[#F59E0B]/50 text-[#18181B]"
                          : "bg-white border-[#EAE6DF] text-zinc-600 hover:border-[#F59E0B]/40 hover:text-[#18181B]"
                          }`}
                      >
                        {pill}
                      </button>
                    );
                  })}
                </div>

                {/* Stacked Job Cards */}
                <div className="space-y-3">
                  {filteredJobs.map((job) => {
                    const isSaved = saved.has(job.id);
                    const alreadyApplied = applications.some(
                      (a) => a.title === job.title && a.company === job.company
                    );
                    return (
                      <article
                        key={job.id}
                        className={`${GLASS_CARD} rounded-2xl hover:bg-white/85 hover:shadow-lg hover:border-[#F59E0B]/40 transition-all p-5`}
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div
                              className={`w-11 h-11 rounded-xl ${job.logoColor} text-white text-xs font-extrabold flex items-center justify-center flex-shrink-0`}
                              aria-hidden="true"
                            >
                              {job.logo}
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-base font-extrabold text-[#18181B] leading-tight">
                                {job.title}
                              </h3>
                              <div className="flex items-center gap-2 mt-1 flex-wrap text-xs text-zinc-600">
                                <span className="font-semibold text-zinc-800">{job.company}</span>
                                {job.verified && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold border border-emerald-200/70">
                                    <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                                    Verified
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 text-zinc-500">
                                  <MapPin className="w-3 h-3" aria-hidden="true" />
                                  {job.distance}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-start gap-2.5 flex-shrink-0">
                            <div className="text-right hidden sm:block">
                              <p className="text-sm font-extrabold text-[#18181B]">
                                {job.salary}
                              </p>
                              <p className="text-[11px] text-zinc-400">{job.posted}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleSave(job.id)}
                              aria-label={
                                isSaved
                                  ? `Remove ${job.title} at ${job.company} from saved jobs`
                                  : `Save ${job.title} at ${job.company}`
                              }
                              aria-pressed={isSaved}
                              className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-all ${isSaved
                                ? "bg-[#FACC15]/25 border-[#F59E0B] text-amber-600"
                                : "bg-[#FAF8F3] border-[#EAE6DF] text-zinc-400 hover:text-amber-500 hover:border-[#F59E0B]/50"
                                }`}
                            >
                              <Star
                                className={`w-4 h-4 ${isSaved ? "fill-amber-500" : ""}`}
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </div>

                        <p className="text-sm font-extrabold text-[#18181B] mt-3 sm:hidden">
                          {job.salary}
                        </p>

                        <div className="mt-4 pt-3.5 border-t border-[#EAE6DF]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex flex-wrap gap-1.5">
                            {job.chips.map((chip) => (
                              <span
                                key={chip}
                                className="px-2.5 py-1 rounded-full bg-[#FAF8F3] border border-[#EAE6DF] text-[11px] font-semibold text-zinc-700"
                              >
                                {chip}
                              </span>
                            ))}
                          </div>

                          <button
                            type="button"
                            disabled={alreadyApplied}
                            onClick={() => handleQuickApplyOpen(job)}
                            className={`inline-flex items-center justify-center gap-1.5 h-9 px-5 rounded-full text-xs font-extrabold whitespace-nowrap transition-colors ${alreadyApplied
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default"
                              : "bg-[#FACC15] hover:bg-[#F59E0B] text-[#18181B] shadow-sm"
                              }`}
                          >
                            {alreadyApplied ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Applied
                              </>
                            ) : (
                              <>
                                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                                Quick Apply
                              </>
                            )}
                          </button>
                        </div>
                      </article>
                    );
                  })}

                  {filteredJobs.length === 0 && (
                    <div className="bg-white rounded-2xl border border-dashed border-[#EAE6DF] p-12 text-center">
                      <Briefcase className="w-10 h-10 mx-auto text-zinc-300 mb-3" aria-hidden="true" />
                      <p className="text-sm font-bold text-[#18181B]">No jobs match your filters</p>
                      <p className="text-xs text-zinc-500 mt-1 mb-4">
                        Try widening the radius slider or switching back to All categories.
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setActiveCategory("All");
                          setRadiusKm(25);
                          setSearch("");
                        }}
                      >
                        Reset Filters
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {/* Right 4 Cols: Discovery & Alerts Sidebar */}
              <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-32">
                {/* Interactive 2D Leaflet Radar Map Card */}
                <div className={`${GLASS_CARD} rounded-2xl overflow-hidden`}>
                  <div className="relative h-60 w-full bg-[#F4F0E6] overflow-hidden">
                    <MapContainer
                      center={[mapCenter.lat, mapCenter.lng]}
                      zoom={11}
                      scrollWheelZoom={false}
                      zoomControl={false}
                      attributionControl={false}
                      className="h-full w-full z-0"
                    >
                      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                      <Circle
                        center={[mapCenter.lat, mapCenter.lng]}
                        radius={radiusKm * 1000}
                        pathOptions={{
                          color: "#F59E0B",
                          weight: 2,
                          fillColor: "#FACC15",
                          fillOpacity: 0.18,
                        }}
                      />
                      <Marker
                        position={[mapCenter.lat, mapCenter.lng]}
                        icon={userCenterIcon}
                        title="Your area"
                        alt="Your area"
                      />
                      {filteredJobs.slice(0, 12).map((job) => {
                        const isSelected = job.id === selectedPinJob.id;
                        return (
                          <Marker
                            key={job.id}
                            position={[job.lat, job.lng]}
                            icon={makeMiniPinIcon(isSelected)}
                            title={`${job.title} at ${job.company}`}
                            alt={`${job.title} at ${job.company}`}
                            eventHandlers={{
                              click: () => setSelectedPinId(job.id),
                            }}
                          />
                        );
                      })}
                    </MapContainer>

                    {/* Floating white commute tooltip */}
                    <div className="absolute bottom-3 left-3 right-3 z-[400] bg-white/95 backdrop-blur rounded-xl border border-[#18181B]/20 shadow-md px-3 py-2 flex items-center gap-2 pointer-events-none">
                      <Navigation className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" aria-hidden="true" />
                      <p className="text-[11px] font-bold text-[#18181B] truncate">
                        {selectedPinJob.driveMinutes} min drive to {selectedPinJob.company} ({selectedPinJob.distanceKm.toFixed(1)} km)
                      </p>
                    </div>
                  </div>
                  <div className="px-4 py-2.5 flex items-center justify-between text-xs border-t border-[#EAE6DF]">
                    <span className="font-semibold text-zinc-600">
                      {filteredJobs.length} jobs inside {radiusKm} km
                    </span>
                    <Link
                      href="/explore"
                      className="font-bold text-amber-700 hover:text-amber-800 inline-flex items-center gap-0.5"
                    >
                      Full Map
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>

                {/* Compact Active Job Alerts Card */}
                <div className={`${GLASS_CARD} rounded-2xl p-4`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-[#FACC15]/25 text-amber-700 flex items-center justify-center flex-shrink-0">
                        <Radar className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div>
                        <h3 className="text-xs font-extrabold text-[#18181B]">
                          Active Job Alerts
                        </h3>
                        <p className="text-[11px] text-zinc-500">
                          {primaryAlert
                            ? `${primaryAlert.categories.length ? primaryAlert.categories.slice(0, 2).join(" & ") : "All roles"} within ${primaryAlert.radiusKm} km${primaryAlert.minSalaryMonthly ? `, ₹${Math.round(primaryAlert.minSalaryMonthly / 1000)}k+/mo` : ""}`
                            : "Retail & Café within 10 km, ₹15k+/mo"}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openAlertModal(primaryAlert)}
                      className="text-xs font-bold text-[#18181B] px-3 py-1 rounded-full bg-[#FAF8F3] border border-[#EAE6DF] hover:border-[#F59E0B] transition-colors flex-shrink-0"
                    >
                      Edit
                    </button>
                  </div>
                </div>

                {/* Compact Quick Profile Check Card */}
                <div className={`${GLASS_CARD} rounded-2xl p-4`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ReadinessRing percent={readiness.percent} />
                      <div className="min-w-0">
                        <h3 className="text-xs font-extrabold text-[#18181B]">
                          Quick Profile Check
                        </h3>
                        <p className="text-[11px] text-zinc-500 mt-0.5">
                          {readiness.percent < 100
                            ? `Complete ${readiness.missingLabel} to reach 100%`
                            : "Your profile is 100% ready!"}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={openProfile}
                      aria-label="Update profile"
                      className="w-8 h-8 rounded-full bg-[#FAF8F3] border border-[#EAE6DF] hover:border-[#F59E0B] flex items-center justify-center text-[#18181B] flex-shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </aside>
            </motion.section>
          )}

          {/* ══════════════ APPLICATIONS TAB ══════════════ */}
          {tab === "applications" && (
            <motion.section
              key="applications"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-4"
            >
              <div className="flex gap-2 flex-wrap">
                {(["all", "applied", "reviewing", "interview", "offer", "rejected"] as const).map(
                  (s) => {
                    const cfg = s === "all" ? null : STATUS_CONFIG[s];
                    const count = appCounts[s] ?? 0;
                    if (s !== "all" && count === 0) return null;
                    const active = statusFilter === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setStatusFilter(s)}
                        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all ${active
                          ? "bg-[#FACC15] border-[#F59E0B] text-[#18181B]"
                          : "bg-white border-[#EAE6DF] text-zinc-600 hover:border-[#F59E0B]/40"
                          }`}
                      >
                        {cfg?.icon}
                        {s === "all" ? "All" : cfg?.label}
                        <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] bg-black/5">
                          {count}
                        </span>
                      </button>
                    );
                  }
                )}
              </div>

              <div className="space-y-3">
                {filteredApps.map((app) => (
                  <div
                    key={app.id}
                    className="bg-white rounded-2xl border border-[#EAE6DF] shadow-sm p-5"
                  >
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-11 h-11 rounded-xl ${app.logoColor} text-white text-xs font-extrabold flex items-center justify-center flex-shrink-0`}
                          aria-hidden="true"
                        >
                          {app.logo}
                        </div>
                        <div>
                          <h3 className="font-extrabold text-sm text-[#18181B]">{app.title}</h3>
                          <p className="text-xs text-zinc-500 mt-0.5">
                            {app.company} · {app.location}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${STATUS_CONFIG[app.status].bg} ${STATUS_CONFIG[app.status].color}`}
                        >
                          {STATUS_CONFIG[app.status].icon}
                          {STATUS_CONFIG[app.status].label}
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpanded(expanded === app.id ? null : app.id)}
                          aria-label={
                            expanded === app.id
                              ? `Hide details for ${app.title} at ${app.company}`
                              : `Show details for ${app.title} at ${app.company}`
                          }
                          aria-expanded={expanded === app.id}
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-[#FAF8F3]"
                        >
                          <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-3 text-xs text-zinc-500">
                      <span>{app.salary}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        Applied {app.appliedDate}
                      </span>
                    </div>

                    <Timeline steps={app.timeline} />

                    {expanded === app.id && app.note && (
                      <div className="mt-4 bg-[#FAF8F3] border border-[#EAE6DF] rounded-xl p-3 text-xs text-zinc-700">
                        <p className="font-bold text-[#18181B] mb-1">Notes</p>
                        {app.note}
                      </div>
                    )}
                  </div>
                ))}

                {filteredApps.length === 0 && (
                  <div className="bg-white rounded-2xl border border-dashed border-[#EAE6DF] p-14 text-center">
                    <Inbox className="w-10 h-10 mx-auto text-zinc-300 mb-3" aria-hidden="true" />
                    <p className="font-bold text-sm text-[#18181B]">No applications yet</p>
                    <p className="text-xs text-zinc-500 mt-1 mb-4">
                      Browse nearby roles and hit Quick Apply to track them here.
                    </p>
                    <Button variant="outline" size="sm" onClick={() => setTab("browse")}>
                      Browse Jobs
                    </Button>
                  </div>
                )}
              </div>
            </motion.section>
          )}

          {/* ══════════════ ALERTS TAB ══════════════ */}
          {tab === "alerts" && (
            <motion.section
              key="alerts"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="grid lg:grid-cols-[1fr_360px] gap-6"
            >
              <div className="space-y-4">
                <div className="bg-white rounded-2xl border border-[#EAE6DF] shadow-sm p-5 flex items-center justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#FACC15]/25 text-amber-700 flex items-center justify-center flex-shrink-0">
                      <Radar className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-base text-[#18181B]">
                        {t("alerts:myJobAlerts")}
                      </h3>
                      <p className="text-xs text-zinc-500">
                        {t("alerts:quotaBanner", { count: alertCount, max: 5 })}
                      </p>
                    </div>
                  </div>
                  <Button
                    onClick={() => openAlertModal(null)}
                    disabled={alertCount >= 5}
                    className="rounded-full bg-[#FACC15] hover:bg-[#F59E0B] text-[#18181B] font-extrabold text-xs gap-1.5"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    {t("alerts:createAlert")}
                  </Button>
                </div>

                {alertCount >= 5 && (
                  <div className="px-4 py-2.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                    <span>{t("alerts:limitReached")}</span>
                  </div>
                )}

                {alertsLoading ? (
                  <div className="bg-white rounded-2xl border border-[#EAE6DF] p-8 text-center">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto text-amber-500" aria-hidden="true" />
                  </div>
                ) : alerts.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-dashed border-[#EAE6DF] p-12 text-center">
                    <Radar className="w-10 h-10 mx-auto text-zinc-300 mb-3" aria-hidden="true" />
                    <p className="font-bold text-sm text-[#18181B]">{t("alerts:noAlerts")}</p>
                    <p className="text-xs text-zinc-500 mt-1 mb-5">{t("alerts:noAlertsDesc")}</p>
                    <Button
                      onClick={() => openAlertModal(null)}
                      className="rounded-full bg-[#FACC15] hover:bg-[#F59E0B] text-[#18181B] font-bold text-xs gap-1.5"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      {t("alerts:createFirstAlert")}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {alerts.map((al) => (
                      <div
                        key={al._id}
                        className="bg-white rounded-2xl border border-[#EAE6DF] shadow-sm p-5 relative overflow-hidden"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-extrabold text-sm text-[#18181B] truncate">
                                {al.title}
                              </h4>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${al.isEnabled
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-zinc-100 text-zinc-500"
                                  }`}
                              >
                                {al.isEnabled ? t("alerts:active") : t("alerts:paused")}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-500">
                              {al.locationName} · {al.radiusKm} {t("common:km")}
                              {al.minSalaryMonthly
                                ? ` · Min ₹${al.minSalaryMonthly.toLocaleString("en-IN")}/mo`
                                : ""}
                            </p>
                          </div>

                          <button
                            type="button"
                            aria-label={al.isEnabled ? `Pause alert ${al.title}` : `Enable alert ${al.title}`}
                            aria-pressed={al.isEnabled}
                            onClick={() => toggleAlertEnabled(al)}
                            className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${al.isEnabled ? "bg-[#FACC15]" : "bg-zinc-200"
                              }`}
                          >
                            <span
                              className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${al.isEnabled ? "translate-x-6" : "translate-x-1"
                                }`}
                            />
                          </button>
                        </div>

                        <div className="mt-3 pt-3 border-t border-[#EAE6DF] flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex flex-wrap gap-1.5">
                            {al.categories.map((c) => (
                              <span
                                key={c}
                                className="px-2 py-0.5 rounded-full bg-[#FAF8F3] border border-[#EAE6DF] text-[10px] font-semibold"
                              >
                                {c}
                              </span>
                            ))}
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openAlertModal(al)}
                              className="h-7 px-2 text-xs"
                            >
                              <Edit3 className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDeleteConfirmId(al._id)}
                              className="h-7 px-2 text-xs text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                              Delete
                            </Button>
                          </div>
                        </div>

                        {deleteConfirmId === al._id && (
                          <div className="absolute inset-0 bg-white/95 backdrop-blur-sm p-4 flex flex-col justify-center items-center gap-3 z-10">
                            <p className="text-xs font-bold text-[#18181B]">
                              Delete "{al.title}"?
                            </p>
                            <div className="flex gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setDeleteConfirmId(null)}
                              >
                                Cancel
                              </Button>
                              <Button
                                variant="destructive"
                                size="sm"
                                disabled={deletingId === al._id}
                                onClick={() => handleDeleteAlert(al._id)}
                              >
                                {deletingId === al._id && (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" aria-hidden="true" />
                                )}
                                Confirm
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-[#EAE6DF] shadow-sm overflow-hidden h-fit">
                <div className="px-5 py-4 border-b border-[#EAE6DF] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BellRing className="w-4 h-4 text-amber-600" aria-hidden="true" />
                    <h3 className="font-extrabold text-sm text-[#18181B]">Matched Alerts</h3>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="text-xs font-bold text-amber-700 hover:text-amber-800"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="divide-y divide-[#EAE6DF] max-h-[520px] overflow-y-auto">
                  {notifications
                    .filter((n) => n.type === "job_alert" || n.metadata?.jobId)
                    .map((n) => (
                      <button
                        key={n._id}
                        type="button"
                        onClick={() =>
                          markRead(
                            n._id,
                            n.link || (n.metadata?.jobId ? `/jobs/${n.metadata.jobId}` : undefined)
                          )
                        }
                        className={`w-full text-left px-5 py-3.5 hover:bg-[#FAF8F3] transition-colors ${!n.read ? "bg-[#FACC15]/10" : ""
                          }`}
                      >
                        <p className="text-xs font-bold text-[#18181B]">{n.title}</p>
                        <p className="text-xs text-zinc-600 mt-0.5 line-clamp-2">{n.message}</p>
                      </button>
                    ))}
                  {notifications.filter((n) => n.type === "job_alert" || n.metadata?.jobId).length ===
                    0 && (
                      <div className="py-12 text-center text-zinc-400">
                        <BellOff className="w-8 h-8 mx-auto mb-2 opacity-40" aria-hidden="true" />
                        <p className="text-xs font-semibold">No matched alerts yet</p>
                      </div>
                    )}
                </div>
              </div>
            </motion.section>
          )}

          {/* ══════════════ SAVED TAB ══════════════ */}
          {tab === "saved" && (
            <motion.section
              key="saved"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-3"
            >
              {savedJobsList.map((job) => {
                const alreadyApplied = applications.some(
                  (a) => a.title === job.title && a.company === job.company
                );
                return (
                <article
                  key={job.id}
                  className="bg-white rounded-2xl border border-[#EAE6DF] shadow-sm p-5 flex items-center justify-between gap-4 flex-wrap"
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`w-11 h-11 rounded-xl ${job.logoColor} text-white text-xs font-extrabold flex items-center justify-center flex-shrink-0`}
                      aria-hidden="true"
                    >
                      {job.logo}
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-[#18181B]">{job.title}</h3>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        {job.company} · {job.distance} · {job.salary}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleSave(job.id)}
                      aria-label={`Remove ${job.title} at ${job.company} from saved jobs`}
                      className="w-9 h-9 rounded-xl bg-[#FACC15]/25 border border-[#F59E0B] text-amber-600 flex items-center justify-center"
                    >
                      <Star className="w-4 h-4 fill-amber-500" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={alreadyApplied}
                      onClick={() => handleQuickApplyOpen(job)}
                      className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-xs font-extrabold ${
                        alreadyApplied
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default"
                          : "bg-[#FACC15] hover:bg-[#F59E0B] text-[#18181B]"
                      }`}
                    >
                      {alreadyApplied ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Applied
                        </>
                      ) : (
                        "Quick Apply"
                      )}
                    </button>
                  </div>
                </article>
                );
              })}

              {savedJobsList.length === 0 && (
                <div className="bg-white rounded-2xl border border-dashed border-[#EAE6DF] p-14 text-center">
                  <Star className="w-10 h-10 mx-auto text-zinc-300 mb-3" aria-hidden="true" />
                  <p className="font-bold text-sm text-[#18181B]">No saved jobs yet</p>
                  <p className="text-xs text-zinc-500 mt-1 mb-4">
                    Tap the star icon on any job card to bookmark it here.
                  </p>
                  <Button variant="outline" size="sm" onClick={() => setTab("browse")}>
                    Browse Jobs
                  </Button>
                </div>
              )}
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* Modals */}
      <QuickApplyModal
        isOpen={Boolean(quickApplyJob)}
        onClose={() => setQuickApplyJob(null)}
        job={quickApplyJob}
        onSuccess={handleQuickApplySuccess}
      />

      <JobAlertModal
        open={alertModalOpen}
        onOpenChange={setAlertModalOpen}
        alert={editingAlert}
        alertCount={alertCount}
        maxAlerts={5}
        onSaved={handleAlertSaved}
      />
    </div>
  );
}
