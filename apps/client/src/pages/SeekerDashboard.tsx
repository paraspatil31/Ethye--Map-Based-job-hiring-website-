import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslation } from "react-i18next";
import {
  MapPin, Search, Briefcase, Clock, DollarSign,
  LogOut, Bell, ChevronDown, SlidersHorizontal,
  TrendingUp, BookmarkPlus, ExternalLink, Filter,
  CheckCircle2, XCircle, CalendarClock, Send,
  Eye, MoreHorizontal, ChevronRight, Inbox,
  BellRing, BellOff, Radar, Sliders, X, Zap,
  Mail, Smartphone, CircleDot, ChevronUp,
  Plus, Edit3, Trash2, AlertCircle, AlertTriangle, Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getUser, clearSession, getToken } from "@/lib/api";
import { NotificationBell } from "@/components/NotificationBell";
import { notificationsApi, type ApiNotification } from "@/api/notifications";
import { RoleSwitcherDropdown } from "@/components/RoleSwitcherDropdown";
import { jobAlertsApi, type JobAlert } from "@/api/job-alerts";
import { JobAlertModal } from "@/components/JobAlertModal";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { categoryLabel } from "@/lib/categories";


/* ─── Types ─────────────────────────────────────────────────── */
type AppStatus = "applied" | "reviewing" | "interview" | "offer" | "rejected";
type Tab = "browse" | "applications" | "alerts";

interface Application {
  id: string;
  title: string; company: string; location: string;
  salary: string; type: string; logo: string; logoColor: string;
  appliedDate: string; status: AppStatus;
  timeline: { label: string; date: string; done: boolean }[];
  note?: string;
}

interface AlertSettings {
  enabled: boolean;
  radius: number;
  jobTypes: string[];
  keywords: string;
  emailAlerts: boolean;
  pushAlerts: boolean;
}

const MOCK_JOBS = [
  { id: "1", title: "Retail Store Supervisor",     company: "Metro Mart",     type: "full-time", location: "Kothrud, Pune", salary: "₹25,000–₹35,000 / mo", distance: "1.2 km", posted: "2 days ago", skills: ["Inventory", "Customer Service", "Billing"], logo: "MM", logoColor: "bg-blue-500" },
  { id: "2", title: "Salon Stylist & Beautician", company: "Glow & Style",   type: "contract",  location: "Baner, Pune",   salary: "₹20,000–₹30,000 / mo", distance: "0.8 km", posted: "1 day ago",  skills: ["Hair Styling", "Skincare", "Client Care"],   logo: "GS", logoColor: "bg-purple-500" },
  { id: "3", title: "Delivery Operations Lead",   company: "SwiftLogistics", type: "full-time", location: "Hinjawadi, Pune", salary: "₹28,000–₹38,000 / mo", distance: "3.4 km", posted: "Today",      skills: ["Fleet Mgmt", "Route Planning", "Dispatch"], logo: "SL", logoColor: "bg-green-500" },
  { id: "4", title: "Backend Engineer",           company: "DataStream Tech", type: "part-time", location: "Viman Nagar, Pune", salary: "₹50,000–₹75,000 / mo", distance: "2.1 km", posted: "3 days ago", skills: ["Node.js", "MongoDB", "Express"],           logo: "DS", logoColor: "bg-orange-500" },
  { id: "5", title: "Cafe Barista & Counter Staff", company: "Bean Brew Cafe", type: "full-time", location: "FC Road, Pune", salary: "₹18,000–₹24,000 / mo", distance: "1.8 km", posted: "Today",      skills: ["Espresso", "POS Billing", "Hospitality"],    logo: "BB", logoColor: "bg-pink-500" },
  { id: "6", title: "Office Admin Assistant",     company: "Apex Corp",      type: "contract",  location: "Shivaji Nagar, Pune", salary: "₹22,000–₹28,000 / mo", distance: "4.5 km", posted: "5 days ago", skills: ["MS Excel", "Documentation", "Communication"], logo: "AC", logoColor: "bg-cyan-500" },
];

import { jobsApi } from "@/api/jobs";
import { applicationsApi, type Application as ApiApplication } from "@/api/applications";

const mapApiAppToDisplay = (app: ApiApplication): Application => {
  const job = typeof app.jobId === "object" && app.jobId !== null ? app.jobId : null;
  const appliedDate = app.createdAt
    ? new Date(app.createdAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Recently";

  const stages: { label: string; key: AppStatus }[] = [
    { label: "Applied", key: "applied" },
    { label: "Under Review", key: "reviewing" },
    { label: "Interview", key: "interview" },
    { label: "Decision", key: app.status === "rejected" ? "rejected" : "offer" },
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
        ? new Date(historyItem.at).toLocaleDateString("en-US", {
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
    logo: (job?.company ?? "JN").slice(0, 2).toUpperCase(),
    logoColor: "bg-blue-500",
    appliedDate,
    status: (app.status === "withdrawn" ? "rejected" : app.status) as AppStatus,
    timeline,
    note: app.note,
  };
};

const INITIAL_APPLICATIONS: Application[] = [];

const TYPE_LABELS: Record<string, string> = { "full-time": "Full-time", "part-time": "Part-time", contract: "Contract", freelance: "Freelance" };
const TYPE_COLORS: Record<string, string> = { "full-time": "bg-green-100 text-green-700", "part-time": "bg-blue-100 text-blue-700", contract: "bg-orange-100 text-orange-700", freelance: "bg-purple-100 text-purple-700" };

const STATUS_CONFIG: Record<AppStatus, { label: string; color: string; bg: string; icon: React.ReactNode }> = {
  applied:   { label: "Applied",        color: "text-slate-600",  bg: "bg-slate-100",  icon: <Send className="w-3.5 h-3.5" /> },
  reviewing: { label: "Under Review",   color: "text-blue-600",   bg: "bg-blue-100",   icon: <Eye className="w-3.5 h-3.5" /> },
  interview: { label: "Interview",      color: "text-amber-600",  bg: "bg-amber-100",  icon: <CalendarClock className="w-3.5 h-3.5" /> },
  offer:     { label: "Offer Received", color: "text-green-600",  bg: "bg-green-100",  icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  rejected:  { label: "Not Selected",  color: "text-red-500",    bg: "bg-red-100",    icon: <XCircle className="w-3.5 h-3.5" /> },
};

/* ─── Toast component ────────────────────────────────────────── */
interface ToastProps {
  id: string;
  title: string;
  body: string;
  distance?: string;
  logo?: string;
  logoColor?: string;
  onDismiss: (id: string) => void;
}
function JobToast({ id, title, body, distance, logo = "JN", logoColor = "bg-primary", onDismiss }: ToastProps) {
  useEffect(() => {
    const t = setTimeout(() => onDismiss(id), 6000);
    return () => clearTimeout(t);
  }, []);
  return (
    <motion.div
      initial={{ opacity: 0, y: 60, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 40, scale: 0.92 }}
      transition={{ type: "spring", stiffness: 320, damping: 28 }}
      className="bg-white rounded-2xl shadow-2xl border border-border/60 p-4 w-80 flex items-start gap-3 overflow-hidden relative"
    >
      <div className="absolute top-0 left-0 h-1 w-full bg-primary/20 rounded-t-2xl">
        <motion.div initial={{ width: "100%" }} animate={{ width: "0%" }} transition={{ duration: 6, ease: "linear" }} className="h-full bg-primary rounded-t-2xl" />
      </div>
      <div className={`w-10 h-10 rounded-xl ${logoColor} flex items-center justify-center text-white text-xs font-extrabold flex-shrink-0 mt-0.5`}>{logo}</div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-0.5">
          <Radar className="w-3 h-3 text-primary animate-pulse" />
          <p className="text-xs font-bold text-primary">{title}</p>
        </div>
        <p className="text-sm font-semibold text-foreground leading-snug">{body}</p>
        {distance ? <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1"><MapPin className="w-3 h-3" />{distance} away</p> : null}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(id)}
        aria-label={`Dismiss notification: ${title}`}
        className="flex-shrink-0 w-6 h-6 rounded-full bg-secondary flex items-center justify-center text-muted-foreground hover:bg-secondary/80 mt-0.5"
      >
        <X className="w-3 h-3" aria-hidden="true" />
      </button>
    </motion.div>
  );
}

/* ─── Timeline subcomponent ──────────────────────────────────── */
function Timeline({ steps, status }: { steps: Application["timeline"]; status: AppStatus }) {
  return (
    <div className="flex items-center gap-0 mt-3">
      {steps.map((step, i) => (
        <div key={step.label} className="flex items-center flex-1 min-w-0">
          <div className="flex flex-col items-center flex-shrink-0">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs border-2 transition-all ${step.done ? (i === steps.filter(s => s.done).length - 1 ? "border-primary bg-primary text-white" : "border-green-500 bg-green-500 text-white") : "border-border bg-background"}`}>
              {step.done ? (i === steps.filter(s => s.done).length - 1 ? <ChevronRight className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />) : <span className="w-1.5 h-1.5 rounded-full bg-border" />}
            </div>
            <p className="text-[10px] text-muted-foreground mt-0.5 text-center leading-tight whitespace-nowrap">{step.label}</p>
            <p className="text-[10px] text-muted-foreground/60 text-center">{step.date}</p>
          </div>
          {i < steps.length - 1 && <div className={`h-0.5 flex-1 mx-1 rounded-full mb-5 ${steps[i + 1]?.done ? "bg-green-400" : "bg-border"}`} />}
        </div>
      ))}
    </div>
  );
}

/* ─── Main component ─────────────────────────────────────────── */
export default function SeekerDashboard() {
  const { t } = useTranslation(["nav", "jobs", "alerts", "common", "categories"]);
  const [, navigate] = useLocation();
  const user = getUser();
  const [tab, setTab] = useState<Tab>(() => {
    try {
      const p = new URLSearchParams(window.location.search).get("tab");
      if (p === "applications" || p === "alerts" || p === "browse") return p;
    } catch {}
    return "browse";
  });
  const [search, setSearch] = useState("");
  const [activeType, setActiveType] = useState("all");
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [applications, setApplications] = useState<Application[]>(INITIAL_APPLICATIONS);
  const [statusFilter, setStatusFilter] = useState<AppStatus | "all">("all");
  const [expanded, setExpanded] = useState<string | null>(null);

  /* ── Real Notifications (NOTIF-001) ── */
  const [notifications, setNotifications] = useState<ApiNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastProps[]>([]);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await notificationsApi.list({ limit: 30 });
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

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

  /* ── Real Job Alerts (SEEK-003) ── */
  const [alerts, setAlerts] = useState<JobAlert[]>([]);
  const [alertCount, setAlertCount] = useState<number>(0);
  const [alertsLoading, setAlertsLoading] = useState<boolean>(false);
  const [alertModalOpen, setAlertModalOpen] = useState<boolean>(false);
  const [editingAlert, setEditingAlert] = useState<JobAlert | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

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
    loadAlerts();
  }, [loadAlerts]);

  const toggleAlertEnabled = async (alert: JobAlert) => {
    const previous = alert.isEnabled;
    const nextVal = !previous;
    setAlerts((prev) =>
      prev.map((a) => (a._id === alert._id ? { ...a, isEnabled: nextVal } : a))
    );
    try {
      await jobAlertsApi.updateJobAlert(alert._id, { isEnabled: nextVal });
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

  const handleAlertSaved = (saved: JobAlert) => {
    setAlerts((prev) => {
      const exists = prev.some((a) => a._id === saved._id);
      if (exists) {
        return prev.map((a) => (a._id === saved._id ? saved : a));
      }
      return [saved, ...prev];
    });
    setAlertCount((c) => (alerts.some((a) => a._id === saved._id) ? c : c + 1));
  };


  /* ── Subscribe to server-sent events for real notifications ── */
  useEffect(() => {
    let src: EventSource | null = null;
    const token = getToken();
    if (!token) return;

    const connect = () => {
      src = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
      src.addEventListener("open", () => {
        console.log("SSE seeker connected");
      });
      src.addEventListener("notification", (e: MessageEvent) => {
        try {
          const notif = JSON.parse(e.data) as ApiNotification;
          setNotifications((p) => [notif, ...p.filter((n) => n._id !== notif._id)]);
          setUnreadCount((c) => c + 1);
          setToasts((p) => [
            {
              id: notif._id,
              title: notif.title,
              body: notif.message,
              distance: "",
              logo: "JN",
              logoColor: "bg-primary",
              onDismiss: dismissToast,
            },
            ...p,
          ]);

          if (notif.type === "application_status") {
            applicationsApi
              .getMyApplications()
              .then((res) => {
                if (res.applications) {
                  setApplications(res.applications.map(mapApiAppToDisplay));
                }
              })
              .catch(() => {});
          }
        } catch (err) {
          console.error("SSE notification parse failed", err);
        }
      });

      src.addEventListener("status_change", (e: MessageEvent) => {
        try {
          const data = JSON.parse(e.data);
          setToasts((p) => [
            {
              id: `stat-${Date.now()}`,
              title: "Application status updated",
              body: `${data.company ?? "Company"} updated your application for ${
                data.jobTitle ?? "job"
              } to "${data.newStatus}"`,
              distance: "",
              logo: (data.company || "JN").slice(0, 2).toUpperCase(),
              logoColor: "bg-amber-500",
              onDismiss: dismissToast,
            },
            ...p,
          ]);

          applicationsApi
            .getMyApplications()
            .then((res) => {
              if (res.applications) {
                setApplications(res.applications.map(mapApiAppToDisplay));
              }
            })
            .catch(() => {});
        } catch (err) {
          console.error("SSE status_change parse failed", err);
        }
      });

      src.onerror = (event) => {
        console.warn("SSE seeker error", event);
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
  }, []);

  const dismissToast = (id: string) => setToasts((p) => p.filter((t) => t.id !== id));

  const signOut = () => {
    clearSession();
    navigate("/");
  };

  const applyToJob = async (jobId: string) => {
    try {
      const res = await applicationsApi.apply(jobId);
      const mapped = mapApiAppToDisplay(res.application);
      setApplications((prev) => [mapped, ...prev.filter((a) => a.id !== mapped.id)]);
      setTab("applications");
    } catch (err) {
      console.error("Failed to apply to job via API:", err);
      // Fallback optimistic update if job is in local mock list
      const job = jobsList.find((j) => j.id === jobId) ?? MOCK_JOBS.find((j) => j.id === jobId);
      if (job && !applications.some((a) => a.title === job.title && a.company === job.company)) {
        setApplications((prev) => [
          {
            id: `a${Date.now()}`,
            title: job.title,
            company: job.company,
            location: job.location,
            salary: job.salary,
            type: job.type,
            logo: job.logo,
            logoColor: job.logoColor,
            appliedDate: new Date().toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            }),
            status: "applied",
            timeline: [
              { label: "Applied", date: "Today", done: true },
              { label: "Under Review", date: "—", done: false },
              { label: "Interview", date: "—", done: false },
              { label: "Decision", date: "—", done: false },
            ],
          },
          ...prev,
        ]);
        setTab("applications");
      }
    }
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
      if (isSaved) {
        await applicationsApi.unsaveJob(jobId);
      } else {
        await applicationsApi.saveJob(jobId);
      }
    } catch (err) {
      console.error("Failed to toggle save:", err);
      setSaved((prev) => {
        const next = new Set(prev);
        if (isSaved) next.add(jobId);
        else next.delete(jobId);
        return next;
      });
    }
  };

  const [jobsList, setJobsList] = useState(MOCK_JOBS);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [jobsRes, appsRes, savedRes] = await Promise.all([
          jobsApi.list().catch(() => null),
          applicationsApi.getMyApplications().catch(() => null),
          applicationsApi.getMySavedJobs().catch(() => null),
        ]);
        if (!mounted) return;

        if (jobsRes?.jobs?.length) {
          const mapped = jobsRes.jobs.map((j) => ({
            id: j._id,
            title: j.title,
            company: j.company,
            type: j.type,
            location: j.location,
            salary: j.salary ?? "",
            distance: j.distance ? `${(j.distance / 1000).toFixed(1)} km` : "",
            posted: j.createdAt ? new Date(j.createdAt).toLocaleDateString() : "",
            skills: j.skills ?? [],
            logo: (j.company || "").slice(0, 2).toUpperCase(),
            logoColor: "bg-secondary",
          }));
          setJobsList(mapped as any);
        }

        if (appsRes?.applications) {
          setApplications(appsRes.applications.map(mapApiAppToDisplay));
        }

        if (savedRes?.savedJobs?.length) {
          const ids = new Set(
            savedRes.savedJobs
              .map((sj) => sj.jobId?._id)
              .filter(Boolean) as string[]
          );
          setSaved(ids);
        }
      } catch (err) {
        console.error("Failed to load seeker data:", err);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const filteredJobs = jobsList.filter((j) => {
    const q = search.toLowerCase();
    return (!search || j.title.toLowerCase().includes(q) || j.company.toLowerCase().includes(q) || j.skills.some((s) => s.toLowerCase().includes(q))) && (activeType === "all" || j.type === activeType);
  });

  const filteredApps = applications.filter((a) => statusFilter === "all" || a.status === statusFilter);
  const appCounts: Record<string, number> = { all: applications.length };
  applications.forEach((a) => { appCounts[a.status] = (appCounts[a.status] ?? 0) + 1; });

  return (
    <div className="min-h-screen bg-[#f8fafc] font-sans">

      {/* ── Toast container (fixed bottom-right) ── */}
      <div className="fixed bottom-6 right-6 z-[100] flex flex-col-reverse gap-3 pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <div key={t.id} className="pointer-events-auto">
              <JobToast {...t} onDismiss={dismissToast} />
            </div>
          ))}
        </AnimatePresence>
      </div>

      {/* ── Navbar ── */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-border/50 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 group">
            <div className="w-7 h-7 rounded-lg bg-primary/15 flex items-center justify-center text-primary">
              <MapPin className="w-3.5 h-3.5" strokeWidth={2.5} />
            </div>
            <span className="font-extrabold text-base tracking-tight">Ethye</span>
          </Link>
          <div className="flex items-center gap-3">
            <LanguageSwitcher variant="pill" />
            <NotificationBell />
            <div className="pl-3 border-l border-border">
              <RoleSwitcherDropdown />
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* ── Welcome banner ── */}
        <motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-r from-primary/90 to-yellow-400 rounded-2xl p-6 mb-8 flex items-center justify-between overflow-hidden relative"
        >
          <div className="absolute right-0 top-0 w-48 h-48 rounded-full bg-white/10 -translate-y-1/2 translate-x-1/4" />
          <div className="absolute right-24 bottom-0 w-24 h-24 rounded-full bg-white/10 translate-y-1/2" />
          <div className="relative">
            <p className="text-yellow-900/70 text-sm font-medium mb-1">Good morning</p>
            <h1 className="text-2xl font-extrabold text-yellow-950">Hi, {user?.fullName?.split(" ")[0] ?? "there"}!</h1>
            <p className="text-yellow-900/70 text-sm mt-1">
              {applications.filter(a => a.status !== "rejected").length} active application{applications.filter(a => a.status !== "rejected").length !== 1 ? "s" : ""} · {unreadCount > 0 ? `${unreadCount} new alert${unreadCount !== 1 ? "s" : ""}` : "all caught up"}
            </p>
          </div>
          <div className="relative hidden md:flex items-center gap-6 text-yellow-950">
            {[
              { icon: Briefcase,   label: "Jobs nearby",   value: "24" },
              { icon: TrendingUp,  label: "Applications",  value: String(applications.length) },
              { icon: Radar,       label: "Alerts active", value: alerts.filter(a => a.isEnabled).length > 0 ? `${alerts.filter(a => a.isEnabled).length} active` : "None" },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="text-center">
                <div className="w-10 h-10 rounded-xl bg-white/25 flex items-center justify-center mx-auto mb-1"><Icon className="w-5 h-5" /></div>
                <p className="text-xl font-extrabold leading-none">{value}</p>
                <p className="text-xs text-yellow-900/60 mt-0.5">{label}</p>
              </div>
            ))}
          </div>
        </motion.div>

        {/* ── Tab switcher ── */}
        <div className="flex items-center gap-1 p-1 bg-white border border-border/50 rounded-xl shadow-sm w-fit mb-6">
          {(
            [
              { key: "browse", label: t("nav:findJobs"), icon: Search, count: undefined },
              { key: "applications", label: t("nav:myApplications"), icon: Inbox, count: applications.length },
              { key: "alerts", label: t("nav:jobAlerts"), icon: BellRing, count: unreadCount || undefined },
            ] as Array<{ key: "browse" | "applications" | "alerts"; label: string; icon: typeof Search; count?: number }>
          ).map(({ key, label, icon: Icon, count }) => (
            <button key={key} onClick={() => setTab(key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${tab === key ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Icon className="w-4 h-4" />
              {label}
              {count !== undefined && (
                <span className={`px-1.5 py-0.5 rounded-full text-xs font-bold ${tab === key ? "bg-white/25 text-white" : key === "alerts" ? "bg-red-500 text-white" : "bg-secondary text-muted-foreground"}`}>
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">

          {/* ══════════════ BROWSE TAB ══════════════ */}
          {tab === "browse" && (
            <motion.div key="browse" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
              <div className="flex flex-col sm:flex-row gap-3 mb-5">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="Search jobs, companies, or skills…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 bg-white shadow-sm border-border/60 h-11" />
                </div>
                <Button variant="outline" className="h-11 gap-2 bg-white shadow-sm border-border/60 font-medium"><SlidersHorizontal className="w-4 h-4" /> Filters</Button>
              </div>
              <div className="flex gap-2 mb-5 flex-wrap">
                {["all", "full-time", "part-time", "contract", "freelance"].map((t) => (
                  <button key={t} onClick={() => setActiveType(t)}
                    className={`px-4 py-1.5 rounded-full text-sm font-medium transition-all ${activeType === t ? "bg-primary text-primary-foreground shadow-sm" : "bg-white text-muted-foreground border border-border/60 hover:border-primary/40 hover:text-foreground"}`}
                  >
                    {t === "all" ? "All jobs" : TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between mb-4">
                <p className="text-sm text-muted-foreground"><span className="font-semibold text-foreground">{filteredJobs.length}</span> jobs found</p>
                <button className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
                  <Filter className="w-3.5 h-3.5" /> Sort: Most recent <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredJobs.map((job, i) => {
                  const alreadyApplied = applications.some((a) => a.title === job.title && a.company === job.company);
                  return (
                    <motion.div key={job.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                      className="bg-white rounded-2xl border border-border/50 shadow-sm p-5 flex flex-col gap-4 hover:shadow-md hover:border-primary/20 transition-all group"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className={`w-11 h-11 rounded-xl ${job.logoColor} flex items-center justify-center text-white text-xs font-extrabold flex-shrink-0`}>{job.logo}</div>
                          <div>
                            <h3 className="font-bold text-sm leading-tight group-hover:text-primary transition-colors">{job.title}</h3>
                            <p className="text-xs text-muted-foreground mt-0.5">{job.company}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleSave(job.id)}
                          aria-label={
                            saved.has(job.id)
                              ? `Remove ${job.title} at ${job.company} from saved jobs`
                              : `Save ${job.title} at ${job.company}`
                          }
                          aria-pressed={saved.has(job.id)}
                          className={`flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                            saved.has(job.id)
                              ? "bg-primary text-primary-foreground"
                              : "bg-secondary text-muted-foreground hover:bg-primary/10 hover:text-primary"
                          }`}
                        >
                          <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {job.skills.map((s) => <span key={s} className="px-2 py-0.5 rounded-md bg-secondary text-xs font-medium text-muted-foreground">{s}</span>)}
                      </div>
                      <div className="flex items-center justify-between pt-1 border-t border-border/40">
                        <div className="flex items-center gap-3 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{job.distance}</span>
                          <span className="flex items-center gap-1"><DollarSign className="w-3 h-3" />{job.salary}</span>
                          <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{job.posted}</span>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${TYPE_COLORS[job.type]}`}>{TYPE_LABELS[job.type]}</span>
                      </div>
                      <Button size="sm" variant={alreadyApplied ? "outline" : "default"} disabled={alreadyApplied} onClick={() => applyToJob(job.id)} className="w-full h-9 rounded-xl font-semibold gap-1.5 mt-auto">
                        {alreadyApplied ? <><CheckCircle2 className="w-3.5 h-3.5 text-green-500" /> Applied</> : <><ExternalLink className="w-3.5 h-3.5" /> Apply Now</>}
                      </Button>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* ══════════════ APPLICATIONS TAB ══════════════ */}
          {tab === "applications" && (
            <motion.div key="apps" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
                {[
                  { label: "Total Applied",  value: applications.length,                                                    color: "text-foreground", bg: "bg-white" },
                  { label: "In Progress",    value: applications.filter(a => a.status === "reviewing" || a.status === "applied").length, color: "text-blue-600", bg: "bg-blue-50" },
                  { label: "Interviews",     value: appCounts["interview"] ?? 0,                                            color: "text-amber-600",  bg: "bg-amber-50" },
                  { label: "Offers",         value: appCounts["offer"] ?? 0,                                                color: "text-green-600",  bg: "bg-green-50" },
                ].map(({ label, value, color, bg }) => (
                  <div key={label} className={`${bg} rounded-2xl border border-border/40 shadow-sm p-4 text-center`}>
                    <p className={`text-3xl font-extrabold ${color}`}>{value}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 font-medium">{label}</p>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 mb-5 flex-wrap">
                {(["all", "applied", "reviewing", "interview", "offer", "rejected"] as const).map((s) => {
                  const cfg = s === "all" ? null : STATUS_CONFIG[s];
                  const count = appCounts[s] ?? 0;
                  if (s !== "all" && count === 0) return null;
                  return (
                    <button key={s} onClick={() => setStatusFilter(s)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all border ${statusFilter === s ? "bg-primary text-primary-foreground border-primary shadow-sm" : "bg-white border-border/60 text-muted-foreground hover:border-primary/40 hover:text-foreground"}`}
                    >
                      {cfg?.icon}
                      {s === "all" ? "All" : cfg?.label}
                      <span className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${statusFilter === s ? "bg-white/25 text-white" : "bg-secondary"}`}>{count}</span>
                    </button>
                  );
                })}
              </div>
              <div className="space-y-3">
                {filteredApps.map((app, i) => (
                  <motion.div key={app.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                    className={`bg-white rounded-2xl border shadow-sm overflow-hidden ${app.status === "offer" ? "border-green-300 shadow-green-100" : app.status === "rejected" ? "border-border/30" : "border-border/50"}`}
                  >
                    {app.status === "offer" && (
                      <div className="bg-green-500 text-white text-xs font-bold px-5 py-1.5 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Congratulations — you received an offer!
                      </div>
                    )}
                    <div className="p-5">
                      <div className="flex items-start gap-4">
                        <div className={`w-12 h-12 rounded-xl ${app.logoColor} flex items-center justify-center text-white text-sm font-extrabold flex-shrink-0 ${app.status === "rejected" ? "opacity-50" : ""}`}>{app.logo}</div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2 flex-wrap">
                            <div>
                              <h3 className={`font-bold leading-tight ${app.status === "rejected" ? "text-muted-foreground line-through" : ""}`}>{app.title}</h3>
                              <p className="text-sm text-muted-foreground mt-0.5">{app.company} · {app.location}</p>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${STATUS_CONFIG[app.status].bg} ${STATUS_CONFIG[app.status].color}`}>
                                {STATUS_CONFIG[app.status].icon}{STATUS_CONFIG[app.status].label}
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
                                className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-secondary transition-colors"
                              >
                                <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1"><DollarSign className="w-3 h-3" />{app.salary}</span>
                            <span className="flex items-center gap-1"><Clock className="w-3 h-3" />Applied {app.appliedDate}</span>
                            <span className={`px-2 py-0.5 rounded-full font-semibold ${TYPE_COLORS[app.type]}`}>{TYPE_LABELS[app.type]}</span>
                          </div>
                        </div>
                      </div>
                      <div className="mt-4 px-1"><Timeline steps={app.timeline} status={app.status} /></div>
                      <AnimatePresence>
                        {expanded === app.id && app.note && (
                          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                            <div className="mt-4 bg-primary/6 border border-primary/15 rounded-xl px-4 py-3 text-sm text-foreground">
                              <p className="text-xs font-semibold text-primary mb-1">Notes</p>{app.note}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                      {(app.status === "offer" || app.status === "interview") && (
                        <div className="flex gap-2 mt-4">
                          {app.status === "offer" && (
                            <><Button size="sm" className="h-8 rounded-lg font-semibold text-xs gap-1 flex-1"><CheckCircle2 className="w-3.5 h-3.5" /> Accept Offer</Button>
                            <Button size="sm" variant="outline" className="h-8 rounded-lg font-semibold text-xs gap-1 flex-1"><XCircle className="w-3.5 h-3.5" /> Decline</Button></>
                          )}
                          {app.status === "interview" && <Button size="sm" variant="outline" className="h-8 rounded-lg font-semibold text-xs gap-1"><CalendarClock className="w-3.5 h-3.5" /> View Interview Details</Button>}
                        </div>
                      )}
                    </div>
                  </motion.div>
                ))}
                {filteredApps.length === 0 && (
                  <div className="text-center py-20 text-muted-foreground">
                    <Inbox className="w-12 h-12 mx-auto mb-3 opacity-20" />
                    <p className="font-semibold text-base">No applications yet</p>
                    <p className="text-sm mt-1 mb-5">Browse jobs and hit Apply Now to track them here</p>
                    <Button size="sm" variant="outline" onClick={() => setTab("browse")} className="gap-2"><Search className="w-3.5 h-3.5" /> Browse Jobs</Button>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* ══════════════ JOB ALERTS TAB (SEEK-003) ══════════════ */}
          {tab === "alerts" && (
            <motion.div key="alerts" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
              <div className="grid lg:grid-cols-[1fr_380px] gap-6">

                {/* Left: Saved Job Alerts */}
                <div className="space-y-5">
                  {/* Header / Quota Card */}
                  <div className="bg-white rounded-2xl border border-border/50 shadow-sm p-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                          <Radar className="w-6 h-6 animate-pulse" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-extrabold text-lg text-foreground">{t("alerts:myJobAlerts")}</h3>
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
                              {t("alerts:quotaBanner", { count: alertCount, max: 5 })}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {t("alerts:liveAlertSubtitle")}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          onClick={() => {
                            setEditingAlert(null);
                            setAlertModalOpen(true);
                          }}
                          disabled={alertCount >= 5}
                          className="h-10 px-4 rounded-xl font-bold text-xs gap-1.5 shadow-sm shadow-primary/20"
                        >
                          <Plus className="w-4 h-4" />
                          {t("alerts:createAlert")}
                        </Button>
                      </div>
                    </div>

                    {alertCount >= 5 && (
                      <div className="mt-3 px-3 py-2 bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 rounded-xl text-xs flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                        <span>{t("alerts:limitReached")}</span>
                      </div>
                    )}
                  </div>

                  {/* Alerts List */}
                  {alertsLoading ? (
                    <div className="space-y-4">
                      {[1, 2].map((i) => (
                        <div key={i} className="bg-white rounded-2xl border border-border/50 p-5 animate-pulse space-y-3">
                          <div className="h-5 bg-secondary rounded w-1/3" />
                          <div className="h-4 bg-secondary rounded w-1/2" />
                          <div className="h-8 bg-secondary rounded w-3/4" />
                        </div>
                      ))}
                    </div>
                  ) : alerts.length === 0 ? (
                    /* Empty State */
                    <div className="bg-white rounded-2xl border border-dashed border-border/70 p-10 text-center shadow-sm">
                      <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
                        <Radar className="w-8 h-8 opacity-80" />
                      </div>
                      <h3 className="font-extrabold text-base text-foreground mb-1">{t("alerts:noAlerts")}</h3>
                      <p className="text-xs text-muted-foreground max-w-md mx-auto mb-6">
                        {t("alerts:noAlertsDesc")}
                      </p>
                      <Button
                        onClick={() => {
                          setEditingAlert(null);
                          setAlertModalOpen(true);
                        }}
                        className="rounded-xl font-bold text-xs gap-1.5 shadow-sm shadow-primary/20"
                      >
                        <Plus className="w-4 h-4" />
                        {t("alerts:createFirstAlert")}
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {alerts.map((al) => (
                        <div
                          key={al._id}
                          className={`bg-white rounded-2xl border transition-all p-5 shadow-sm relative overflow-hidden ${
                            al.isEnabled ? "border-border/60 hover:border-primary/40" : "border-border/40 opacity-75 bg-secondary/10"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="space-y-1.5 flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="font-extrabold text-base text-foreground truncate">{al.title}</h4>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${al.isEnabled ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20" : "bg-muted text-muted-foreground"}`}>
                                  {al.isEnabled ? t("alerts:active") : t("alerts:paused")}
                                </span>
                              </div>

                              <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                                <span className="flex items-center gap-1 font-medium text-foreground">
                                  <MapPin className="w-3.5 h-3.5 text-primary" />
                                  {al.locationName}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-secondary text-[11px] font-semibold text-foreground">
                                  {al.radiusKm} {t("common:km")}
                                </span>
                                {al.minSalaryMonthly && al.minSalaryMonthly > 0 ? (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold border border-emerald-200">
                                    Min ₹{al.minSalaryMonthly.toLocaleString("en-IN")}/mo
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full bg-secondary text-[11px] font-medium text-muted-foreground">
                                    {t("alerts:anySalary")}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Active Toggle Switch */}
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <button
                                type="button"
                                title={al.isEnabled ? "Pause Alert" : "Enable Alert"}
                                onClick={() => toggleAlertEnabled(al)}
                                className={`relative w-11 h-6 rounded-full transition-colors ${
                                  al.isEnabled ? "bg-primary" : "bg-border"
                                }`}
                              >
                                <motion.span
                                  animate={{ x: al.isEnabled ? 22 : 2 }}
                                  transition={{ type: "spring", stiffness: 500, damping: 30 }}
                                  className="absolute top-1 w-4 h-4 bg-white rounded-full shadow-sm block"
                                />
                              </button>
                            </div>
                          </div>

                          {/* Filter Tags */}
                          <div className="mt-3 pt-3 border-t border-border/40 flex flex-wrap items-center gap-1.5">
                            {al.categories.length === 0 ? (
                              <span className="px-2 py-0.5 rounded-lg bg-secondary/60 text-[10px] font-medium text-muted-foreground">
                                All Categories
                              </span>
                            ) : (
                              al.categories.map((c) => (
                                <span key={c} className="px-2 py-0.5 rounded-lg bg-primary/10 text-primary text-[10px] font-semibold">
                                  {c}
                                </span>
                              ))
                            )}

                            {al.jobTypes.length === 0 ? (
                              <span className="px-2 py-0.5 rounded-lg bg-secondary/60 text-[10px] font-medium text-muted-foreground">
                                All Job Types
                              </span>
                            ) : (
                              al.jobTypes.map((t) => (
                                <span key={t} className="px-2 py-0.5 rounded-lg bg-secondary text-[10px] font-semibold text-foreground">
                                  {t}
                                </span>
                              ))
                            )}

                            {/* Actions Right */}
                            <div className="ml-auto flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setEditingAlert(al);
                                  setAlertModalOpen(true);
                                }}
                                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                              >
                                <Edit3 className="w-3.5 h-3.5 mr-1" />
                                Edit
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setDeleteConfirmId(al._id)}
                                className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="w-3.5 h-3.5 mr-1" />
                                Delete
                              </Button>
                            </div>
                          </div>

                          {/* Delete Confirmation Overlay */}
                          {deleteConfirmId === al._id && (
                            <motion.div
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              className="absolute inset-0 bg-background/95 backdrop-blur-sm p-4 flex flex-col justify-center items-center gap-3 z-10"
                            >
                              <p className="text-xs font-bold text-foreground text-center">
                                Are you sure you want to delete "{al.title}"?
                              </p>
                              <div className="flex gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setDeleteConfirmId(null)}
                                  className="h-8 text-xs"
                                >
                                  Cancel
                                </Button>
                                <Button
                                  variant="destructive"
                                  size="sm"
                                  disabled={deletingId === al._id}
                                  onClick={() => handleDeleteAlert(al._id)}
                                  className="h-8 text-xs font-bold gap-1"
                                >
                                  {deletingId === al._id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                  Confirm Delete
                                </Button>
                              </div>
                            </motion.div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right: Real-Time Matched Alerts Feed */}
                <div>
                  <div className="bg-white rounded-2xl border border-border/50 shadow-sm overflow-hidden sticky top-6">
                    <div className="flex items-center justify-between px-5 py-4 border-b border-border/50 bg-secondary/10">
                      <div>
                        <div className="flex items-center gap-2">
                          <BellRing className="w-4 h-4 text-primary" />
                          <h3 className="font-extrabold text-sm text-foreground">Matched Job Alerts</h3>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {notifications.filter((n) => n.type === "job_alert" && !n.read).length} new matches
                        </p>
                      </div>
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllRead}
                          className="text-xs text-primary font-semibold hover:text-primary/80 transition-colors"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>

                    <div className="divide-y divide-border/40 max-h-[640px] overflow-y-auto">
                      {notifications
                        .filter((n) => n.type === "job_alert" || n.metadata?.jobId)
                        .map((n) => (
                          <motion.button
                            key={n._id}
                            layout
                            onClick={() => markRead(n._id, n.link || (n.metadata?.jobId ? `/jobs/${n.metadata.jobId}` : undefined))}
                            className={`w-full text-left px-5 py-4 flex items-start gap-3 hover:bg-secondary/40 transition-colors ${
                              !n.read ? "bg-primary/5" : ""
                            }`}
                          >
                            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary text-xs font-extrabold flex-shrink-0">
                              <Radar className="w-5 h-5 text-primary" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 mb-0.5">
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-primary/15 text-primary">
                                  ALERT
                                </span>
                                <p className="text-xs font-bold truncate text-foreground">{n.title}</p>
                                {!n.read && <span className="w-2 h-2 rounded-full bg-primary flex-shrink-0 ml-auto" />}
                              </div>
                              <p className="text-xs text-muted-foreground leading-snug line-clamp-2">{n.message}</p>
                              <div className="flex items-center justify-between gap-2 mt-2">
                                <span className="text-[10px] text-muted-foreground">
                                  {new Date(n.createdAt).toLocaleDateString()}
                                </span>
                                <span className="text-[10px] text-primary font-semibold flex items-center gap-0.5">
                                  View Job <ChevronRight className="w-3 h-3" />
                                </span>
                              </div>
                            </div>
                          </motion.button>
                        ))}

                      {notifications.filter((n) => n.type === "job_alert" || n.metadata?.jobId).length === 0 && (
                        <div className="py-16 text-center text-muted-foreground">
                          <BellOff className="w-10 h-10 mx-auto mb-3 opacity-20" />
                          <p className="font-semibold text-sm">No matched alerts yet</p>
                          <p className="text-xs mt-1 max-w-[220px] mx-auto">
                            When jobs matching your active alert rules are published, they'll appear here immediately.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

              </div>

              {/* Job Alert Modal (Create / Edit) */}
              <JobAlertModal
                open={alertModalOpen}
                onOpenChange={setAlertModalOpen}
                alert={editingAlert}
                alertCount={alertCount}
                maxAlerts={5}
                onSaved={handleAlertSaved}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
