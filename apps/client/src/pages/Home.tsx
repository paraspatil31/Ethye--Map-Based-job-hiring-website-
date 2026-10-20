import { useState, useEffect, lazy, Suspense, useRef } from "react";
import { Link, useLocation } from "wouter";
import { motion, AnimatePresence, useScroll, useTransform } from "framer-motion";
import {
  MapPin, Briefcase, Globe, Search, ChevronDown,
  LogOut, Bell, Bookmark, FileText, Settings2, Users,
  Zap, Shield, Target, Twitter, Linkedin, Github, Loader2,
  Building2, UserCircle, Filter, X, Truck, Store, Coffee,
  Sparkles, HeartPulse, Headphones, Wrench, ShieldCheck,
  ChevronRight, ArrowRight, CheckCircle2, Clock, Compass,
  IndianRupee, Sparkle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { getUser, clearSession, type AuthUser } from "@/lib/api";
import type { CategoryLegendItem } from "@/components/JobMap";
import { jobsApi, type Job as ApiJob, formatJobSalary } from "@/api/jobs";
import { RoleSwitcherDropdown } from "@/components/RoleSwitcherDropdown";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

const JobMap = lazy(() => import("@/components/JobMap"));

/* ─── Nav items ──────────────────────────────────────────────── */
const PUBLIC_NAV = [
  { label: "Home", href: "/" },
  { label: "Browse Jobs", href: "/explore" },
  { label: "About", href: "#about" },
];
const SEEKER_NAV = [
  { label: "Home", href: "/" },
  { label: "Browse Jobs", href: "/explore" },
  { label: "Applied Jobs", href: "/applied-jobs" },
  { label: "Saved Jobs", href: "/saved-jobs" },
];
/* ─── Profile dropdown ───────────────────────────────────────── */
const PROFILE_ITEMS = [
  { icon: UserCircle, label: "My Profile", href: "/profile" },
  { icon: FileText, label: "Applied Jobs", href: "/applied-jobs" },
  { icon: Bookmark, label: "Saved Jobs", href: "/saved-jobs" },
  { icon: Settings2, label: "Settings", href: "/profile" },
];

function ProfileMenu({ user, navigate }: { user: AuthUser; navigate: (p: string) => void }) {
  const [open, setOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setConfirmLogout(false);
      }
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const handleLogout = () => { clearSession(); window.location.href = "/"; };
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => { setOpen(o => !o); setConfirmLogout(false); }}
        className="w-9 h-9 rounded-full bg-primary/15 flex items-center justify-center text-primary font-bold text-sm hover:bg-primary/25 transition-colors">
        {user.fullName?.[0]?.toUpperCase() ?? "U"}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }} transition={{ duration: 0.12 }}
            className="absolute right-0 top-11 bg-white rounded-xl shadow-lg border border-border/60 py-1 w-56 z-50">
            <div className="px-4 py-3 border-b border-border/40">
              <p className="text-sm font-bold text-foreground truncate">{user.fullName}</p>
              <p className="text-xs text-muted-foreground truncate">{user.email}</p>
            </div>
            {PROFILE_ITEMS.map(({ icon: Icon, label, href }) => (
              <button key={label} onClick={() => { navigate(href); setOpen(false); setConfirmLogout(false); }}
                className="w-full text-left px-4 py-2.5 text-sm text-foreground hover:bg-secondary flex items-center gap-3 transition-colors">
                <Icon className="w-4 h-4 text-muted-foreground" />{label}
              </button>
            ))}
            <div className="border-t border-border/40 mt-1">
              {confirmLogout ? (
                <div className="px-4 py-3">
                  <p className="text-xs text-muted-foreground mb-2.5 font-medium">Are you sure you want to log out?</p>
                  <div className="flex gap-2">
                    <button onClick={() => setConfirmLogout(false)}
                      className="flex-1 py-1.5 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-secondary transition-colors">
                      Cancel
                    </button>
                    <button onClick={handleLogout}
                      className="flex-1 py-1.5 rounded-lg bg-destructive text-white text-xs font-semibold hover:bg-destructive/90 transition-colors">
                      Log Out
                    </button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setConfirmLogout(true)}
                  className="w-full text-left px-4 py-2.5 text-sm text-destructive hover:bg-destructive/5 flex items-center gap-3 transition-colors">
                  <LogOut className="w-4 h-4" />Logout
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ─── Notification bell ──────────────────────────────────────── */
function NotificationBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(o => !o)} title="Notifications"
        className="w-9 h-9 rounded-full flex items-center justify-center text-muted-foreground hover:bg-secondary transition-colors relative">
        <Bell className="w-[18px] h-[18px]" />
        <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary border-2 border-white" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }} transition={{ duration: 0.12 }}
            className="absolute right-0 top-11 bg-white rounded-xl shadow-lg border border-border/60 w-80 z-50 overflow-hidden">
            <div className="px-4 py-3 border-b border-border/40 flex items-center justify-between">
              <p className="text-sm font-bold">Notifications</p>
              <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold">0 new</span>
            </div>
            <div className="py-12 flex flex-col items-center text-center px-6">
              <div className="w-12 h-12 rounded-2xl bg-secondary flex items-center justify-center mb-3">
                <Bell className="w-6 h-6 text-muted-foreground/40" />
              </div>
              <p className="text-sm font-semibold text-foreground">No new notifications</p>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                We'll let you know when new jobs matching your profile are posted nearby.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ─── Search bar (shared) ────────────────────────────────────── */
function SearchBar({ onSubmit }: { onSubmit: (job: string, location: string) => void }) {
  const [jobQ, setJobQ] = useState("");
  const [locQ, setLocQ] = useState("");
  return (
    <form onSubmit={e => { e.preventDefault(); onSubmit(jobQ, locQ); }}
      className="max-w-3xl mx-auto bg-white/95 backdrop-blur-md border border-white/80 shadow-2xl rounded-2xl overflow-hidden hover:bg-white transition-all ring-1 ring-black/5">
      <div className="flex flex-col sm:flex-row items-stretch">
        <div className="flex items-center gap-3 flex-1 px-5 py-3.5 min-w-0">
          <Briefcase className="w-5 h-5 text-primary flex-shrink-0" />
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/70 mb-0.5">Role / Keyword</span>
            <input type="text" value={jobQ} onChange={e => setJobQ(e.target.value)}
              placeholder="e.g. Cashier, Delivery, Cook, Sales"
              className="bg-transparent border-none outline-none text-sm font-semibold text-foreground placeholder:text-muted-foreground/50 w-full" />
          </div>
        </div>
        <div className="hidden sm:block w-px bg-border/60 my-2.5 flex-shrink-0" />
        <div className="flex items-center gap-3 flex-1 px-5 py-3.5 min-w-0 border-t sm:border-t-0 border-border/40">
          <MapPin className="w-5 h-5 text-primary flex-shrink-0" />
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/70 mb-0.5">Area / City</span>
            <input type="text" value={locQ} onChange={e => setLocQ(e.target.value)}
              placeholder="e.g. Kothrud, Shivaji Nagar, Pune"
              className="bg-transparent border-none outline-none text-sm font-semibold text-foreground placeholder:text-muted-foreground/50 w-full" />
          </div>
        </div>
        <div className="flex items-center p-2.5 sm:pl-1 flex-shrink-0">
          <Button type="submit" className="w-full sm:w-auto h-11 px-7 rounded-xl text-sm font-bold gap-2 shadow-sm">
            <Search className="w-4 h-4" /> Explore Map
          </Button>
        </div>
      </div>
    </form>
  );
}

/* ─── Recent Verified Jobs Section ───────────────────────────── */
function RecentJobsSection({ navigate }: { navigate: (p: string) => void }) {
  const [jobs, setJobs] = useState<ApiJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<string>("all");

  useEffect(() => {
    jobsApi.list({ page: 1 })
      .then(res => setJobs(res.jobs ?? []))
      .catch(() => setJobs([]))
      .finally(() => setLoading(false));
  }, []);

  const displayedJobs = jobs.filter(j => {
    if (filterType === "all") return true;
    return j.type === filterType;
  }).slice(0, 6);

  return (
    <section className="py-20 bg-gradient-to-b from-white via-slate-50/60 to-white relative z-10 border-t border-slate-100">
      <div className="container mx-auto px-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold uppercase tracking-wider mb-2.5">
              <Sparkle className="w-3.5 h-3.5 fill-primary" /> Verified Neighborhood Openings
            </div>
            <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-foreground">
              Recently Posted Local Jobs
            </h2>
            <p className="text-muted-foreground text-sm md:text-base mt-1.5 max-w-xl">
              Fresh opportunities from verified employers right in your neighborhood. Apply directly with zero middleman fees.
            </p>
          </div>

          {/* Quick Filter Tabs */}
          <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200/80 flex-wrap">
            {[
              { id: "all", label: "All Types" },
              { id: "full-time", label: "Full-Time" },
              { id: "part-time", label: "Part-Time" },
              { id: "daily-wage", label: "Daily Wage" },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setFilterType(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  filterType === tab.id
                    ? "bg-white text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-20 text-center">
            <Loader2 className="w-8 h-8 mx-auto mb-3 animate-spin text-primary opacity-60" />
            <p className="text-sm font-semibold text-muted-foreground">Fetching neighborhood jobs…</p>
          </div>
        ) : displayedJobs.length === 0 ? (
          <div className="py-16 text-center bg-white rounded-3xl border border-slate-200/70 p-8 shadow-xs max-w-lg mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4 text-primary">
              <Briefcase className="w-7 h-7" />
            </div>
            <h3 className="font-bold text-lg text-foreground mb-1">No Jobs Found in this Filter</h3>
            <p className="text-sm text-muted-foreground mb-6">Explore the interactive map to discover all available local vacancies.</p>
            <Button onClick={() => navigate("/explore")} className="rounded-xl font-bold">
              Open Map Explorer
            </Button>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayedJobs.map((job, idx) => (
              <motion.div
                key={job._id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.05 }}
                className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs hover:shadow-xl hover:border-primary/40 transition-all flex flex-col justify-between group relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-bl-full pointer-events-none group-hover:bg-primary/10 transition-colors" />

                <div>
                  {/* Company & Category */}
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20 flex items-center justify-center text-primary font-black text-base flex-shrink-0 shadow-xs">
                        {job.company.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <p className="font-semibold text-xs text-muted-foreground tracking-wide uppercase">{job.company}</p>
                          <span title="Verified Employer">
                            <ShieldCheck className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                          </span>
                        </div>
                        <h3 className="font-extrabold text-base text-foreground group-hover:text-primary transition-colors line-clamp-1">
                          {job.title}
                        </h3>
                      </div>
                    </div>
                  </div>

                  {/* Highlights (Pay, Location, Type) */}
                  <div className="space-y-2 mb-4 bg-slate-50/70 p-3.5 rounded-xl border border-slate-100">
                    <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                      <IndianRupee className="w-4 h-4 text-primary flex-shrink-0" />
                      <span>{formatJobSalary(job)}</span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-slate-200/40">
                      <span className="flex items-center gap-1.5 truncate max-w-[170px]">
                        <MapPin className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                        <span className="truncate">{job.location}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white text-foreground border border-slate-200 shadow-2xs uppercase tracking-wider">
                        {job.type.replace("-", " ")}
                      </span>
                    </div>
                  </div>

                  {/* Skills tags */}
                  {job.skills && job.skills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-5">
                      {job.skills.slice(0, 3).map(skill => (
                        <span key={skill} className="px-2 py-0.5 bg-slate-100 rounded-md text-[11px] font-medium text-slate-700">
                          {skill}
                        </span>
                      ))}
                      {job.skills.length > 3 && (
                        <span className="px-1.5 py-0.5 bg-slate-100 rounded-md text-[10px] font-semibold text-muted-foreground">
                          +{job.skills.length - 3}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Card actions */}
                <div className="mt-auto pt-4 border-t border-slate-100 flex items-center gap-2.5 w-full">
                  <Button
                    onClick={() => navigate(`/explore?search=${encodeURIComponent(job.title)}`)}
                    variant="outline"
                    className="flex-1 h-9 rounded-xl text-xs font-bold border-slate-200 hover:bg-primary/5 hover:text-primary hover:border-primary/30"
                  >
                    <Compass className="w-3.5 h-3.5 mr-1" /> View on Map
                  </Button>
                  <Button
                    onClick={() => navigate(`/explore?search=${encodeURIComponent(job.title)}`)}
                    className="flex-1 h-9 rounded-xl text-xs font-bold shadow-xs"
                  >
                    Quick Apply
                  </Button>
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {/* View all button */}
        <div className="mt-12 text-center">
          <Button
            size="lg"
            onClick={() => navigate("/explore")}
            className="rounded-full px-8 font-bold shadow-md hover:shadow-lg gap-2 text-sm"
          >
            Explore All Neighborhood Jobs on Map <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </section>
  );
}

/* ─── Popular High-Demand Local Roles ────────────────────────── */
const POPULAR_ROLES = [
  {
    title: "Delivery & Driving",
    cat: "Delivery & Driving",
    icon: Truck,
    openings: "450+ Openings",
    salary: "₹18,000 – ₹32,000 / mo",
    desc: "Bike riders, van drivers, e-commerce & courier hubs",
  },
  {
    title: "Retail & Shop Assistant",
    cat: "Retail & Shop Assistant",
    icon: Store,
    openings: "380+ Openings",
    salary: "₹15,000 – ₹28,000 / mo",
    desc: "Store executive, cashier, counter billing & stock",
  },
  {
    title: "Restaurant & Café",
    cat: "Restaurant & Café",
    icon: Coffee,
    openings: "290+ Openings",
    salary: "₹14,000 – ₹26,000 / mo",
    desc: "Barista, commis chef, steward & kitchen staff",
  },
  {
    title: "Salon & Beauty",
    cat: "Salon & Beauty",
    icon: Sparkles,
    openings: "170+ Openings",
    salary: "₹18,000 – ₹35,000 / mo",
    desc: "Hair stylist, beautician, skin & nail technicians",
  },
  {
    title: "Healthcare & Care",
    cat: "Healthcare & Care",
    icon: HeartPulse,
    openings: "210+ Openings",
    salary: "₹20,000 – ₹38,000 / mo",
    desc: "Clinic assistants, pharmacy helpers & patient care",
  },
  {
    title: "Sales & Telecalling",
    cat: "Sales & Telecalling",
    icon: Headphones,
    openings: "340+ Openings",
    salary: "₹18,000 – ₹30,000 / mo",
    desc: "BPO callers, lead qualifiers & showroom sales",
  },
  {
    title: "Electrician & Technician",
    cat: "Electrician & Technician",
    icon: Wrench,
    openings: "260+ Openings",
    salary: "₹20,000 – ₹35,000 / mo",
    desc: "Electricians, AC servicing, plumbers & mechanics",
  },
  {
    title: "Security & Facility",
    cat: "Security Guard",
    icon: ShieldCheck,
    openings: "190+ Openings",
    salary: "₹14,000 – ₹24,000 / mo",
    desc: "Security guards, facility supervisors & attendants",
  },
];

function PopularCategoriesSection({ navigate }: { navigate: (p: string) => void }) {
  return (
    <section className="py-20 bg-white relative z-10">
      <div className="container mx-auto px-4">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold uppercase tracking-wider mb-2.5">
            <Target className="w-3.5 h-3.5" /> High-Demand Neighborhood Roles
          </div>
          <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-foreground">
            Explore Jobs by Category
          </h2>
          <p className="text-muted-foreground text-sm md:text-base mt-2">
            Top local employment categories with verified daily and monthly openings near you.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 max-w-6xl mx-auto">
          {POPULAR_ROLES.map((role, idx) => {
            const Icon = role.icon;
            return (
              <motion.div
                key={role.title}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.04 }}
                onClick={() => navigate(`/explore?cat=${encodeURIComponent(role.cat)}`)}
                className="group p-5 rounded-2xl bg-slate-50/60 border border-slate-200/70 hover:bg-white hover:border-primary/40 hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-colors shadow-xs">
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white text-primary border border-primary/20 shadow-2xs">
                      {role.openings}
                    </span>
                  </div>

                  <h3 className="font-bold text-base text-foreground group-hover:text-primary transition-colors mb-1">
                    {role.title}
                  </h3>
                  <p className="text-xs text-muted-foreground line-clamp-2 mb-3 leading-relaxed">
                    {role.desc}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-200/50 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-foreground flex items-center gap-0.5">
                    {role.salary}
                  </span>
                  <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-primary group-hover:translate-x-1 transition-transform">
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ─── Stats section ──────────────────────────────────────────── */
const STATS = [
  {
    icon: Briefcase,
    value: "10,000+",
    label: "Active Local Jobs",
    sub: "Refreshed every 15 minutes",
    badge: "+12% this week",
  },
  {
    icon: Building2,
    value: "2,500+",
    label: "Verified Employers",
    sub: "Physical store & office checks",
    badge: "100% Verified",
  },
  {
    icon: MapPin,
    value: "50+",
    label: "Neighborhoods & Cities",
    sub: "Radius filters from 1km to 50km",
    badge: "GPS-Enabled",
  },
  {
    icon: Users,
    value: "100,000+",
    label: "Direct Applications",
    sub: "Direct employer call & WhatsApp",
    badge: "0% Commission",
  },
];

function StatsSection() {
  return (
    <section className="py-20 bg-slate-50/80 relative z-10 border-y border-slate-200/70">
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto">
          {STATS.map((s, i) => {
            const Icon = s.icon;
            return (
              <motion.div
                key={s.label}
                initial={{ y: 24, opacity: 0 }}
                whileInView={{ y: 0, opacity: 1 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase tracking-wider">
                      {s.badge}
                    </span>
                  </div>
                  <p className="text-3xl md:text-4xl font-black text-foreground tracking-tight mb-1">
                    {s.value}
                  </p>
                  <p className="text-sm font-bold text-foreground mb-1">{s.label}</p>
                </div>
                <p className="text-xs text-muted-foreground pt-3 border-t border-slate-100">{s.sub}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ─── Why Choose section ─────────────────────────────────────── */
const WHY_FEATURES = [
  {
    icon: MapPin,
    title: "Hyper-Local Radius Search",
    badge: "1km – 50km GPS",
    desc: "Search jobs starting right around your corner. Filter opportunities by walking, cycling, or transit distance.",
  },
  {
    icon: Zap,
    title: "1-Tap Quick Apply",
    badge: "Instant Connect",
    desc: "No long forms. Apply with your verified profile in seconds, or contact employers directly via phone and WhatsApp.",
  },
  {
    icon: ShieldCheck,
    title: "100% Verified Workplaces",
    badge: "Zero Spam",
    desc: "Every shop, clinic, restaurant, and company is screened with a verified physical address before posting.",
  },
  {
    icon: IndianRupee,
    title: "Transparent Daily & Monthly Pay",
    badge: "No Hidden Fees",
    desc: "Clear wage indicators in ₹ displayed upfront with hourly, daily wage, and monthly rates. Zero agent commissions.",
  },
];

function WhyChooseSection() {
  return (
    <section className="py-24 bg-white relative z-10">
      <div className="container mx-auto px-4 relative z-10">
        <motion.div initial={{ y: 20, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true }} className="text-center mb-16">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold uppercase tracking-wider mb-2.5">
            <Shield className="w-3.5 h-3.5" /> Built for Real Neighborhoods
          </div>
          <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight mb-3">
            Why Choose <span className="text-primary">JobNearby?</span>
          </h2>
          <p className="text-muted-foreground max-w-xl mx-auto text-sm md:text-base">
            Designed specifically for local retail, services, logistics, and neighborhood businesses.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto">
          {WHY_FEATURES.map(({ icon: Icon, title, badge, desc }, i) => (
            <motion.div
              key={title}
              initial={{ y: 30, opacity: 0 }}
              whileInView={{ y: 0, opacity: 1 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1 }}
              className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-6 shadow-xs hover:shadow-lg hover:border-primary/40 hover:bg-white transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                    <Icon className="w-6 h-6" />
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                    {badge}
                  </span>
                </div>
                <h3 className="font-bold text-base text-foreground mb-2">{title}</h3>
                <p className="text-xs md:text-sm text-muted-foreground leading-relaxed">{desc}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── How It Works section ───────────────────────────────────── */
const HOW_SEEKER = [
  { n: "01", label: "Set Your Neighborhood Pin", desc: "Choose a 1km to 50km radius from your current live GPS or search any locality." },
  { n: "02", label: "Explore Interactive Map Pins", desc: "Filter by salary, shifts (daily wage, part-time, full-time), and categories." },
  { n: "03", label: "Apply or Call Instantly", desc: "Submit your profile in 1-tap or initiate a direct chat with verified hiring managers." },
];
const HOW_RECRUITER = [
  { n: "01", label: "Pin Your Business Location", desc: "Mark your store, clinic, kitchen, or branch on the map in under 2 minutes." },
  { n: "02", label: "Publish Openings with Salary", desc: "Specify job requirements, pay scale in ₹, and preferred contact mode." },
  { n: "03", label: "Hire Local Talent Fast", desc: "Connect with eager job seekers living within minutes of your physical workplace." },
];

function HowItWorksSection() {
  return (
    <section className="py-24 bg-slate-50/60 relative z-10 border-t border-slate-200/70">
      <div className="container mx-auto px-4">
        <motion.div initial={{ y: 20, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true }} className="text-center mb-16">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold uppercase tracking-wider mb-2.5">
            <Zap className="w-3.5 h-3.5" /> Simple 3-Step Process
          </div>
          <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight mb-3">
            How <span className="text-primary">JobNearby</span> Works
          </h2>
          <p className="text-muted-foreground max-w-xl mx-auto text-sm md:text-base">
            Streamlined for seekers and local business owners alike.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto">
          {/* Seekers Card */}
          <motion.div
            initial={{ x: -24, opacity: 0 }}
            whileInView={{ x: 0, opacity: 1 }}
            viewport={{ once: true }}
            className="bg-white rounded-3xl p-8 border border-slate-200/80 shadow-xs relative overflow-hidden"
          >
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-black text-xl text-foreground">For Job Seekers</h3>
                <p className="text-xs text-muted-foreground">Find work within walking or cycling distance</p>
              </div>
            </div>

            <div className="space-y-6">
              {HOW_SEEKER.map(({ n, label, desc }) => (
                <div key={n} className="flex items-start gap-4">
                  <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center text-white font-extrabold text-sm flex-shrink-0 shadow-xs">
                    {n}
                  </div>
                  <div>
                    <p className="font-bold text-sm text-foreground">{label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Recruiters Card */}
          <motion.div
            initial={{ x: 24, opacity: 0 }}
            whileInView={{ x: 0, opacity: 1 }}
            viewport={{ once: true }}
            className="bg-white rounded-3xl p-8 border border-slate-200/80 shadow-xs relative overflow-hidden"
          >
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100">
              <div className="w-12 h-12 rounded-2xl bg-slate-900 flex items-center justify-center text-white">
                <Building2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-black text-xl text-foreground">For Local Employers</h3>
                <p className="text-xs text-muted-foreground">Hire reliable neighborhood staff quickly</p>
              </div>
            </div>

            <div className="space-y-6">
              {HOW_RECRUITER.map(({ n, label, desc }) => (
                <div key={n} className="flex items-start gap-4">
                  <div className="w-9 h-9 rounded-xl bg-slate-900 flex items-center justify-center text-white font-extrabold text-sm flex-shrink-0 shadow-xs">
                    {n}
                  </div>
                  <div>
                    <p className="font-bold text-sm text-foreground">{label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

/* ─── Trust & Safety Guarantee Strip ─────────────────────────── */
function TrustBanner() {
  return (
    <section className="py-12 bg-white border-y border-slate-200/60 relative z-10">
      <div className="container mx-auto px-4">
        <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
          <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-slate-50/80 border border-slate-200/60">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700 flex-shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-sm text-foreground">100% Free for Seekers</p>
              <p className="text-xs text-muted-foreground">Zero registration fees or hidden commission.</p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-slate-50/80 border border-slate-200/60">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary flex-shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-sm text-foreground">Physical Store Verification</p>
              <p className="text-xs text-muted-foreground">Addresses screened for candidate safety.</p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-slate-50/80 border border-slate-200/60">
            <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center text-blue-700 flex-shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-sm text-foreground">Direct Call & WhatsApp</p>
              <p className="text-xs text-muted-foreground">Fast direct communication with recruiters.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ─── CTA section ────────────────────────────────────────────── */
function CTASection({ navigate }: { navigate: (p: string) => void }) {
  return (
    <section className="py-24 bg-primary relative overflow-hidden z-10">
      <div className="absolute inset-0 opacity-15" style={{ backgroundImage: "radial-gradient(circle, white 1.5px, transparent 1.5px)", backgroundSize: "28px 28px" }} />
      <div className="container mx-auto px-4 text-center relative z-10 max-w-3xl">
        <motion.div initial={{ y: 24, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true }}>
          <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center mx-auto mb-6 text-white shadow-xs">
            <MapPin className="w-7 h-7" />
          </div>
          <h2 className="text-3xl md:text-5xl font-black text-white mb-4 tracking-tight leading-tight">
            Ready to find work near your doorstep?
          </h2>
          <p className="text-white/90 text-base md:text-lg mb-10 max-w-xl mx-auto font-medium">
            Join thousands of local job seekers and verified business employers connecting directly on JobNearby.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button onClick={() => navigate("/explore")} size="lg"
              className="bg-white text-slate-900 hover:bg-white/90 font-extrabold px-10 h-12 rounded-full shadow-xl">
              Explore Nearby Jobs
            </Button>
            <Button onClick={() => navigate("/auth?mode=register&role=recruiter")} size="lg" variant="outline"
              className="border-white/60 text-white hover:bg-white/15 font-extrabold px-10 h-12 rounded-full">
              Post a Job as Employer
            </Button>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

/* ─── Footer ─────────────────────────────────────────────────── */
function Footer() {
  return (
    <footer className="bg-white border-t border-slate-200/80 py-12 relative z-10">
      <div className="container mx-auto px-4">
        <div className="flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
              <MapPin className="w-4 h-4" strokeWidth={2.5} />
            </div>
            <span className="font-extrabold text-lg tracking-tight text-foreground">JobNearby</span>
          </div>
          <div className="flex items-center gap-6 text-sm text-muted-foreground font-semibold">
            <Link href="/about" className="hover:text-primary transition-colors">About</Link>
            <Link href="/privacy" className="hover:text-primary transition-colors">Privacy</Link>
            <Link href="/contact" className="hover:text-primary transition-colors">Contact</Link>
            <Link href="/explore" className="hover:text-primary transition-colors">Live Map</Link>
          </div>
          <div className="flex items-center gap-4 text-muted-foreground">
            <a href="#" className="hover:text-primary transition-colors"><Linkedin className="w-5 h-5" /></a>
            <a href="#" className="hover:text-primary transition-colors"><Twitter className="w-5 h-5" /></a>
            <a href="#" className="hover:text-primary transition-colors"><Github className="w-5 h-5" /></a>
          </div>
        </div>
        <div className="text-center text-xs text-muted-foreground mt-8 pt-6 border-t border-slate-100">
          &copy; {new Date().getFullYear()} JobNearby Inc. Hyper-local jobs, verified employers & fair wages. All rights reserved.
        </div>
      </div>
    </footer>
  );
}

/* ─── Authenticated seeker home ──────────────────────────────── */
function AuthenticatedSeekerHome({ user, navigate }: { user: AuthUser; navigate: (p: string) => void }) {
  const [lang, setLang] = useState("EN");
  const [radius, setRadius] = useState([25]);
  const [categories, setCategories] = useState<CategoryLegendItem[]>([]);

  const handleSearch = (jobQ: string, locQ: string) => {
    const p = new URLSearchParams();
    if (jobQ) p.set("q", jobQ);
    if (locQ) p.set("location", locQ);
    navigate(`/explore?${p.toString()}`);
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans">
      {/* Navbar */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-border/40 shadow-xs">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2 flex-shrink-0">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
              <MapPin className="w-4 h-4" strokeWidth={2.5} />
            </div>
            <span className="font-extrabold text-xl tracking-tight">JobNearby</span>
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold">
            {SEEKER_NAV.map(({ label, href }) => (
              <Link key={label} href={href} className="text-muted-foreground hover:text-foreground transition-colors">{label}</Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <NotificationBell />
            <RoleSwitcherDropdown />
          </div>
        </div>
      </header>

      {/* Map section */}
      <section className="relative w-full h-[78vh] min-h-[540px] flex flex-col overflow-hidden">
        <Suspense fallback={<div className="absolute inset-0 bg-gradient-to-br from-blue-50 to-slate-200" />}>
          <JobMap radius={radius[0]} onCategoriesChange={setCategories} />
        </Suspense>

        <div className="absolute inset-0 z-[1] pointer-events-none"
          style={{ background: "linear-gradient(to bottom, rgba(248,250,252,0.72) 0%, rgba(248,250,252,0.3) 35%, transparent 70%)" }} />

        <div className="container mx-auto px-4 z-10 relative pt-10 sm:pt-12 pointer-events-auto">
          <motion.div initial={{ y: 15, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="max-w-2xl mx-auto text-center mb-4">
            <h2 className="text-2xl md:text-3xl font-black tracking-tight text-foreground">
              Welcome back, {user.fullName.split(" ")[0]}! 👋
            </h2>
            <p className="text-muted-foreground text-xs md:text-sm">Find verified opportunities on the map within your chosen radius.</p>
          </motion.div>
          <motion.div initial={{ y: 15, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 }} className="mb-6">
            <SearchBar onSubmit={handleSearch} />
          </motion.div>
        </div>

        {/* Floating overlays at bottom of map */}
        <div className="absolute bottom-6 left-0 right-0 px-4 md:px-8 z-10 flex flex-col md:flex-row justify-between items-end gap-3 pointer-events-none">
          <motion.div initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.4 }}
            className="bg-white/90 backdrop-blur-md border border-white/80 p-3.5 rounded-2xl shadow-lg pointer-events-auto w-full md:w-auto max-h-48 overflow-y-auto">
            <h3 className="font-bold mb-2 text-xs uppercase tracking-wider text-muted-foreground">Nearby Categories</h3>
            {categories.length === 0
              ? <p className="text-xs text-muted-foreground">Scanning area for jobs…</p>
              : <div className="space-y-1.5 text-xs">{categories.map(cat => (
                <div key={cat.name} className="flex items-center gap-2 font-medium">
                  <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: cat.color }} />
                  <span>{cat.name}</span>
                </div>
              ))}</div>}
          </motion.div>

          <motion.div initial={{ x: 20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.4 }}
            className="bg-white/90 backdrop-blur-md border border-white/80 p-4 rounded-2xl shadow-lg pointer-events-auto w-full md:w-[300px]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-primary" /> Search Radius
              </h3>
              <span className="text-primary font-black text-sm">{radius[0]} km</span>
            </div>
            <Slider defaultValue={[25]} max={50} min={5} step={5} value={radius} onValueChange={setRadius} className="mb-4" data-testid="slider-map-radius" />
            <div className="flex justify-between text-[11px] font-semibold text-muted-foreground">
              <span>5km</span><span>25km</span><span>50km</span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Below Map Sections */}
      <RecentJobsSection navigate={navigate} />
      <PopularCategoriesSection navigate={navigate} />
      <StatsSection />
      <WhyChooseSection />
      <HowItWorksSection />
      <TrustBanner />
      <CTASection navigate={navigate} />
      <Footer />
    </div>
  );
}

/* ─── Marketing home (before login) ─────────────────────────── */
function MarketingHome({ navigate }: { navigate: (p: string) => void }) {
  const [lang, setLang] = useState("EN");
  const [radius, setRadius] = useState([25]);
  const [categories, setCategories] = useState<CategoryLegendItem[]>([]);

  const { scrollY } = useScroll();
  // Hero: smooth gradual fade — starts immediately on scroll, fully gone at 500px
  const heroOpacity = useTransform(scrollY, [0, 500], [1, 0]);
  const heroScale = useTransform(scrollY, [0, 500], [1, 0.88]);
  const heroY = useTransform(scrollY, [0, 500], [0, -80]);

  // Navbar: scroll-driven slide down — appears at 280px, fully pinned at 450px
  const navbarY = useTransform(scrollY, [280, 450], [-72, 0]);
  const navbarOpacity = useTransform(scrollY, [280, 450], [0, 1]);

  const handleSearch = (jobQ: string, locQ: string) => {
    const p = new URLSearchParams();
    if (jobQ) p.set("q", jobQ);
    if (locQ) p.set("location", locQ);
    navigate(`/explore?${p.toString()}`);
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans">
      {/* Scroll-driven navbar */}
      <motion.header
        style={{
          y: navbarY,
          opacity: navbarOpacity,
        }}
        className="fixed top-0 left-0 right-0 z-50 w-full backdrop-blur-md bg-white/80 border-b border-white/40 shadow-xs"
      >
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
              <MapPin className="w-4 h-4 text-primary" strokeWidth={2.5} />
            </div>
            <span className="font-extrabold text-xl tracking-tight text-foreground">JobNearby</span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold">
            {PUBLIC_NAV.map(({ label, href }) => (
              <Link key={label} href={href} className="text-muted-foreground hover:text-foreground transition-colors">{label}</Link>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <Button variant="outline" className="hidden sm:inline-flex rounded-full text-xs font-bold" onClick={() => navigate("/auth?mode=login")}>
              Sign In
            </Button>
            <Button className="rounded-full text-xs font-bold" onClick={() => navigate("/auth?mode=register")}>
              Get Started
            </Button>
          </div>
        </div>
      </motion.header>

      {/* ── Full-screen Hero — visible at top, fades/scales out on scroll ── */}
      <motion.section
        style={{ opacity: heroOpacity, scale: heroScale, y: heroY }}
        className="fixed inset-0 z-40 flex flex-col items-center justify-center pointer-events-none select-none"
        aria-hidden="true"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_60%_40%,rgba(254,249,195,0.75)_0%,rgba(248,250,252,0.88)_60%)]" />
        <div className="absolute inset-0 opacity-40" style={{ backgroundImage: "radial-gradient(circle, #cbd5e1 1px, transparent 1px)", backgroundSize: "28px 28px" }} />
        <motion.div
          animate={{ scale: [1, 1.08, 1], opacity: [0.25, 0.4, 0.25] }}
          transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
          className="absolute w-[520px] h-[520px] rounded-full bg-primary/30 blur-[100px]"
        />
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="relative z-10 text-center px-6"
        >
          <div className="flex items-center justify-center mb-6">
            <div className="w-16 h-16 rounded-2xl bg-primary/15 flex items-center justify-center text-primary shadow-sm">
              <MapPin className="w-9 h-9 text-primary" strokeWidth={2.5} />
            </div>
          </div>
          <h1 className="text-7xl sm:text-8xl md:text-9xl font-extrabold tracking-tighter leading-none text-foreground">
            Job<span className="text-primary">Nearby</span>
          </h1>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35, duration: 0.6 }}
            className="mt-6 text-lg md:text-xl text-muted-foreground font-medium max-w-md mx-auto"
          >
            Connecting talent with opportunity — right in your neighbourhood.
          </motion.p>
        </motion.div>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2 }}
          className="absolute bottom-12 flex flex-col items-center gap-2 text-muted-foreground"
        >
          <span className="text-xs font-semibold tracking-widest uppercase text-muted-foreground/80">Scroll to explore</span>
          <motion.div animate={{ y: [0, 6, 0] }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}>
            <ChevronDown className="w-5 h-5 text-primary" />
          </motion.div>
        </motion.div>
      </motion.section>

      {/* ── Spacer so content starts below the hero ── */}
      <div className="h-screen" aria-hidden />

      <main className="flex-1 relative z-10 bg-background">
        {/* Map + search section */}
        <section className="relative w-full h-screen min-h-[600px] flex flex-col overflow-hidden">
          <Suspense fallback={<div className="absolute inset-0 bg-gradient-to-br from-blue-50 to-slate-200" />}>
            <JobMap radius={radius[0]} onCategoriesChange={setCategories} />
          </Suspense>
          <div className="absolute inset-0 z-[1] pointer-events-none"
            style={{ background: "linear-gradient(to bottom, rgba(248,250,252,0.72) 0%, rgba(248,250,252,0.45) 40%, rgba(248,250,252,0.15) 70%, transparent 100%)" }} />
          <div className="container mx-auto px-4 z-10 relative pt-28 sm:pt-32">
            <motion.div initial={{ y: 20, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true }}
              className="max-w-2xl mx-auto text-center mb-8">
              <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight mb-4">Find Jobs Near You</h2>
              <p className="text-muted-foreground text-lg">Connect with local opportunities within your preferred radius.</p>
            </motion.div>
            <motion.div initial={{ y: 20, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true }} transition={{ delay: 0.2 }} className="mb-12">
              <SearchBar onSubmit={handleSearch} />
            </motion.div>
          </div>
          <div className="absolute bottom-8 left-0 right-0 px-4 md:px-8 z-10 flex flex-col md:flex-row justify-between items-end gap-4 pointer-events-none">
            <motion.div initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.8 }}
              className="bg-white/70 backdrop-blur-sm border border-white/50 p-4 rounded-2xl shadow-lg pointer-events-auto w-full md:w-auto">
              <h3 className="font-semibold mb-3 text-sm">Job Categories</h3>
              {categories.length === 0
                ? <p className="text-xs text-muted-foreground">No jobs in this area yet</p>
                : <div className="space-y-2 text-sm">{categories.map(cat => (
                    <div key={cat.name} className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: cat.color }} />
                      <span>{cat.name}</span>
                    </div>
                  ))}</div>}
            </motion.div>
            <motion.div initial={{ x: 20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.9 }}
              className="bg-white/70 backdrop-blur-sm border border-white/50 p-6 rounded-2xl shadow-lg pointer-events-auto w-full md:w-[320px]">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-sm flex items-center gap-2"><Filter className="w-4 h-4" /> Search Radius</h3>
                <span className="text-primary font-bold">{radius[0]} km</span>
              </div>
              <Slider defaultValue={[25]} max={50} min={5} step={5} value={radius} onValueChange={setRadius} className="mb-6" data-testid="slider-map-radius" />
              <div className="flex justify-between text-xs text-muted-foreground"><span>5km</span><span>25km</span><span>50km</span></div>
            </motion.div>
          </div>
        </section>

        {/* ── Below Map Sections: Attractive, Rich & Engaging ── */}
        <RecentJobsSection navigate={navigate} />
        <PopularCategoriesSection navigate={navigate} />
        <StatsSection />
        <WhyChooseSection />
        <HowItWorksSection />
        <TrustBanner />
        <CTASection navigate={navigate} />
      </main>

      <Footer />
    </div>
  );
}

/* ─── Main export ────────────────────────────────────────────── */
export default function Home() {
  const [, navigate] = useLocation();
  const user = getUser();
  const activeRole = user?.activeRole || user?.role;

  useEffect(() => {
    if (activeRole === "recruiter") navigate("/dashboard/recruiter");
  }, [activeRole]);

  if (activeRole === "seeker") return <AuthenticatedSeekerHome user={user!} navigate={navigate} />;
  return <MarketingHome navigate={navigate} />;
}
