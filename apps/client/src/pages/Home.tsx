import { useState, useEffect, lazy, Suspense, useRef, useMemo, useCallback } from "react";
import { Link, useLocation } from "wouter";
import { useTranslation } from "react-i18next";
import {
  MapPin, Briefcase, Search, Bell, Zap, ShieldCheck,
  Building2, Filter, Truck, Store, Coffee, Sparkles,
  HeartPulse, Wrench, ArrowRight, CheckCircle2, Clock,
  Compass, IndianRupee, Crosshair, Plus, Minus, Star,
  Tag, Navigation, X, ChevronDown, ChevronRight, ArrowDown, Flame,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { getUser } from "@/lib/api";
import { jobsApi, type Job as ApiJob, formatJobSalary } from "@/api/jobs";
import { businessApi, type BusinessMapPin } from "@/api/business";
import { RoleSwitcherDropdown } from "@/components/RoleSwitcherDropdown";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import {
  matchesHomeCategory,
  type HomeMapCategory,
} from "@/lib/homeCategory";
import type { JobPin } from "@/components/JobMap";
import { getMockExploreBusinesses } from "@/features/explore/mockExploreData";
import {
  haversineDistanceKm,
  extractShortLocality,
  mapBusinessTypeToVariant,
} from "@/features/explore/BusinessCard";
import { LocalShopIllustration } from "@/features/explore/illustrations/LocalShopIllustration";
import { useRubberBandOverscroll } from "@/hooks/useRubberBandOverscroll";
import {
  DEFAULT_FALLBACK_LOCATION,
  getLastLocation,
  saveLastLocation,
} from "@/lib/locationStorage";

function supportsWebGL3D(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl")
    );
  } catch {
    return false;
  }
}

const JobMap = lazy(() => import("@/components/JobMap"));

/* ─── Nav items ──────────────────────────────────────────────── */
const PUBLIC_NAV = [
  { label: "Home", href: "/" },
  { label: "Explore Map", href: "/explore" },
  { label: "Business Hub", href: "#why-ethye" },
  { label: "Local Offers", href: "#deals-section" },
];

const SEEKER_NAV = [
  { label: "Home", href: "/" },
  { label: "Explore Map", href: "/explore" },
  { label: "Applied Jobs", href: "/applied-jobs" },
  { label: "Saved Jobs", href: "/saved-jobs" },
];

/* ─── Category Filter Definitions ────────────────────────────── */
const HOME_CATEGORIES: Array<{
  id: HomeMapCategory;
  label: string;
  icon: typeof Store;
  color: string;
}> = [
    { id: "all", label: "All", icon: Store, color: "#0F172A" },
    { id: "grocery", label: "Grocery", icon: Store, color: "#16A34A" },
    { id: "food", label: "Food & Dining", icon: Coffee, color: "#F59E0B" },
    { id: "healthcare", label: "Healthcare", icon: HeartPulse, color: "#E11D48" },
    { id: "fashion", label: "Fashion", icon: Sparkles, color: "#EC4899" },
    { id: "services", label: "Local Services", icon: Wrench, color: "#7C3AED" },
    { id: "jobs", label: "Jobs", icon: Briefcase, color: "#2563EB" },
  ];

const GLASS_SURFACE =
  "bg-white/45 hover:bg-white/80 backdrop-blur-sm backdrop-saturate-150 border border-white/35 shadow-[inset_0_1px_2px_rgba(15,23,42,0.12),0_2px_8px_rgba(15,23,42,0.06)] transition-all duration-200";

const EXPLORE_BUSINESS_TYPE_MAP: Partial<Record<HomeMapCategory, string>> = {
  grocery: "grocery_kirana",
  food: "food_cafe",
  healthcare: "pharmacy_clinic",
  fashion: "fashion_clothing",
  services: "home_hardware",
};

const NEIGHBORHOOD_CATEGORY_CARDS: Array<{
  id: Exclude<HomeMapCategory, "all">;
  title: string;
  countSuffix: string;
  circleBg: string;
  bgImage: string;
}> = [
    {
      id: "grocery",
      title: "Grocery & Markets",
      countSuffix: "places nearby",
      circleBg: "#DCFCE7",
      bgImage: "/assets/offers/grocery.jpg",
    },
    {
      id: "food",
      title: "Cafes & Dining",
      countSuffix: "spots",
      circleBg: "#FEF3C7",
      bgImage: "/assets/offers/food.jpg",
    },
    {
      id: "jobs",
      title: "Local Jobs & Gigs",
      countSuffix: "hiring now",
      circleBg: "#F3E8FF",
      bgImage: "/assets/offers/jobs.jpg",
    },
    {
      id: "healthcare",
      title: "Healthcare",
      countSuffix: "pharmacies",
      circleBg: "#DBEAFE",
      bgImage: "/assets/offers/pharmacy.jpg",
    },
    {
      id: "fashion",
      title: "Fashion & Retail",
      countSuffix: "shops",
      circleBg: "#FCE7F3",
      bgImage: "/assets/offers/boutique.jpg",
    },
    {
      id: "services",
      title: "Local Services",
      countSuffix: "providers",
      circleBg: "#CCFBF1",
      bgImage: "/assets/offers/services.jpg",
    },
  ];

function CategoryDetailedIcon({ id }: { id: Exclude<HomeMapCategory, "all"> }) {
  switch (id) {
    case "grocery":
      return (
        <svg viewBox="0 0 64 64" className="w-16 h-16" fill="none" aria-hidden="true">
          <ellipse cx="38" cy="24" rx="7" ry="4" transform="rotate(-25 38 24)" fill="#FDE68A" stroke="#92400E" strokeWidth="1.75" />
          <path d="M29 29c0-7 4-12 9-11-1 6-4 10-9 11z" fill="#4ADE80" stroke="#166534" strokeWidth="1.75" strokeLinejoin="round" />
          <circle cx="24" cy="26" r="5.5" fill="#F87171" stroke="#991B1B" strokeWidth="1.75" />
          <path d="M23 20.5c1-1.5 2.5-1.5 3 0" stroke="#166534" strokeWidth="1.75" strokeLinecap="round" />
          <rect x="13" y="29" width="38" height="5" rx="2.5" fill="#BBF7D0" stroke="#15803D" strokeWidth="1.75" />
          <path d="M16 34h32l-3.5 16a3 3 0 0 1-3 2.5h-19a3 3 0 0 1-3-2.5L16 34z" fill="#86EFAC" stroke="#15803D" strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M24 39v8M32 39v8M40 39v8" stroke="#15803D" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M22 29l6-11M42 29l-6-11" stroke="#15803D" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      );
    case "food":
      return (
        <svg viewBox="0 0 64 64" className="w-16 h-16" fill="none" aria-hidden="true">
          <path d="M14 15v9a3 3 0 0 0 6 0v-9M17 15v34" stroke="#9A3412" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M48 15v34M48 15c3.5 3.5 3.5 10 0 13.5" stroke="#9A3412" strokeWidth="1.75" strokeLinecap="round" />
          <ellipse cx="32.5" cy="48" rx="13" ry="3" fill="#FDE68A" stroke="#9A3412" strokeWidth="1.75" />
          <path d="M23 30h19v9a9.5 9.5 0 0 1-19 0v-9z" fill="#FDBA74" stroke="#9A3412" strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M42 32.5h3a3 3 0 0 1 0 6h-3" stroke="#9A3412" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M28.5 23c0-2 2-2.5 2-4.5M34.5 23c0-2 2-2.5 2-4.5" stroke="#D97706" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      );
    case "jobs":
      return (
        <svg viewBox="0 0 64 64" className="w-16 h-16" fill="none" aria-hidden="true">
          <path d="M24 21v-3.5a2.5 2.5 0 0 1 2.5-2.5h11a2.5 2.5 0 0 1 2.5 2.5V21" stroke="#5B21B6" strokeWidth="1.75" strokeLinecap="round" />
          <rect x="14" y="21" width="36" height="24" rx="4.5" fill="#DDD6FE" stroke="#5B21B6" strokeWidth="1.75" />
          <path d="M14 30.5c5.5 2.5 11.5 3.5 18 3.5s12.5-1 18-3.5" stroke="#5B21B6" strokeWidth="1.75" />
          <rect x="28.5" y="29" width="7" height="6" rx="1.5" fill="#FDE047" stroke="#5B21B6" strokeWidth="1.75" />
          <circle cx="46" cy="43" r="7.5" fill="#A7F3D0" stroke="#047857" strokeWidth="1.75" />
          <path d="M43 43l2 2 4-4" stroke="#047857" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "healthcare":
      return (
        <svg viewBox="0 0 64 64" className="w-16 h-16" fill="none" aria-hidden="true">
          <rect x="17" y="13" width="18" height="6.5" rx="2" fill="#93C5FD" stroke="#1E40AF" strokeWidth="1.75" />
          <rect x="14" y="19.5" width="24" height="29" rx="4" fill="#DBEAFE" stroke="#1E40AF" strokeWidth="1.75" />
          <rect x="18" y="25" width="16" height="17" rx="2" fill="#FFFFFF" stroke="#1E40AF" strokeWidth="1.5" />
          <path d="M26 29v9M21.5 33.5h9" stroke="#DC2626" strokeWidth="2.4" strokeLinecap="round" />
          <g transform="rotate(-32 44 42)">
            <rect x="35" y="37" width="18" height="9.5" rx="4.75" fill="#FFFFFF" stroke="#1E40AF" strokeWidth="1.75" />
            <path d="M44 37h4.25a4.75 4.75 0 0 1 0 9.5H44V37z" fill="#60A5FA" stroke="#1E40AF" strokeWidth="1.5" />
          </g>
        </svg>
      );
    case "fashion":
      return (
        <svg viewBox="0 0 64 64" className="w-16 h-16" fill="none" aria-hidden="true">
          <path d="M21 24v-4.5a6.5 6.5 0 0 1 13 0V24" stroke="#9D174D" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M15 24h25l2.5 24a2.5 2.5 0 0 1-2.5 2.5H15a2.5 2.5 0 0 1-2.5-2.5L15 24z" fill="#FBCFE8" stroke="#9D174D" strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M37 29l11 1.5 3 14.5-11.5 4.5L35 37l2-8z" fill="#FDE68A" stroke="#9D174D" strokeWidth="1.75" strokeLinejoin="round" />
          <circle cx="40.5" cy="34" r="1.6" fill="#9D174D" />
          <path d="M40.5 43.5l5-5" stroke="#9D174D" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="41" cy="39" r="1" fill="#9D174D" />
          <circle cx="45" cy="43" r="1" fill="#9D174D" />
        </svg>
      );
    case "services":
      return (
        <svg viewBox="0 0 64 64" className="w-16 h-16" fill="none" aria-hidden="true">
          <path d="M21.5 16a7 7 0 0 0 7.8 9.2l14.5 14.5a3 3 0 0 1-4.2 4.2L25.1 29.4A7 7 0 0 0 16 21.5l4 4 3.5-3.5-2-6z" fill="#99F6E4" stroke="#0F766E" strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M40 18l10 4v7.5c0 6.5-4.5 11.5-10 13.5-5.5-2-10-7-10-13.5V22l10-4z" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M35.5 30l3.2 3.2 5.8-5.8" stroke="#0F766E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

function getExploreCategoryUrl(catId: HomeMapCategory): string {
  if (catId === "jobs") return "/explore?tab=jobs";
  const businessType = EXPLORE_BUSINESS_TYPE_MAP[catId];
  return businessType ? `/explore?businessType=${businessType}` : "/explore";
}

/* ─── Deterministic Rating Helpers for Cards ─────────────────── */
function getBusinessRating(id: string): { rating: string; reviews: number } {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) & 0x7fffffff;
  }
  const rating = (4.5 + (hash % 5) * 0.1).toFixed(1);
  const reviews = 48 + (hash % 140);
  return { rating, reviews };
}

/* ─── Notification Bell ──────────────────────────────────────── */
function HomeNotificationBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Notifications"
        aria-label="Notifications"
        className="w-9 h-9 rounded-full flex items-center justify-center text-[#0F172A]/70 hover:bg-amber-100/70 transition-colors relative"
      >
        <Bell className="w-[18px] h-[18px]" />
        <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#FACC15] border-2 border-[#FFFDF7]" />
      </button>
      {open && (
        <div className="absolute right-0 top-11 bg-white rounded-2xl shadow-xl border border-amber-100 w-72 z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-amber-100 flex items-center justify-between">
            <p className="text-sm font-bold text-[#0F172A]">Notifications</p>
            <span className="px-2 py-0.5 rounded-full bg-[#FACC15]/25 text-[#0F172A] text-[10px] font-bold">
              0 new
            </span>
          </div>
          <div className="py-8 text-center px-5">
            <Bell className="w-6 h-6 text-slate-300 mx-auto mb-2" />
            <p className="text-xs font-semibold text-[#0F172A]">All caught up</p>
            <p className="text-[11px] text-slate-500 mt-1">
              Updates on nearby deals and job matches appear here.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Search Bar ─────────────────────────────────────────────── */
function SearchBar({
  onSubmit,
}: {
  onSubmit: (query: string, location: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [locQ, setLocQ] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(query, locQ);
      }}
      className="w-full bg-white/45 hover:bg-white/80 focus-within:bg-white/25 backdrop-blur-sm backdrop-saturate-150 border border-white/35 focus-within:border-[#FACC15]/80 rounded-2xl overflow-hidden shadow-[inset_0_1px_2px_rgba(15,23,42,0.12),0_2px_8px_rgba(15,23,42,0.06)] focus-within:shadow-[inset_0_1px_2px_rgba(15,23,42,0.08),0_0_0_3px_rgba(250,204,21,0.28)] transition-all duration-200"
    >
      <div className="flex flex-col sm:flex-row items-stretch">
        <div className="flex items-center gap-2 flex-1 px-3 py-1.5 min-w-0">
          <Search className="w-3.5 h-3.5 text-black flex-shrink-0" />
          <div className="relative flex items-center min-w-0 flex-1 h-7">
            {!query && (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-start text-[11px] leading-none font-bold uppercase tracking-wider text-black truncate">
                Shop, Offer, or Job
              </span>
            )}
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Shop, Offer, or Job"
              className="w-full h-full bg-transparent border-none outline-none text-xs sm:text-sm leading-none font-semibold text-black"
            />
          </div>
        </div>
        <div className="hidden sm:block w-px bg-black my-1.5 flex-shrink-0" />
        <div className="hidden sm:block w-px bg-black/20 my-1.5 flex-shrink-0" />
        <div className="flex items-center gap-2 flex-1 px-3 py-1.5 min-w-0 border-t sm:border-t-0 border-amber-100">
          <MapPin className="w-3.5 h-3.5 text-[#EAB308] flex-shrink-0" />
          <div className="relative flex items-center min-w-0 flex-1 h-7">
            {!locQ && (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-start text-[11px] leading-none font-bold uppercase tracking-wider text-black truncate">
                Neighborhood / City
              </span>
            )}
            <input
              type="text"
              value={locQ}
              onChange={(e) => setLocQ(e.target.value)}
              aria-label="Neighborhood or City"
              className="w-full h-full bg-transparent border-none outline-none text-xs sm:text-sm leading-none font-semibold text-black"
            />
          </div>
        </div>
        <div className="flex items-center justify-center p-1.5 sm:pl-1 flex-shrink-0">
          <Button
            type="submit"
            size="icon"
            aria-label="Search"
            className="w-8 h-8 rounded-full bg-black hover:bg-neutral-800 text-white shadow-xs flex items-center justify-center"
          >
            <Search className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </form>
  );
}

/* ─── Why Ethye Benefits ─────────────────────────────────────── */
const WHY_FEATURES = [
  {
    icon: MapPin,
    title: "Hyper-Local Map",
    desc: "Explore shops, live offers, and walk-in jobs within 1–50 km in 2D & 3D.",
  },
  {
    icon: Tag,
    title: "Live Neighborhood Deals",
    desc: "Spot real-time discounts and open/closed status before you step out.",
  },
  {
    icon: Zap,
    title: "Direct Call & Quick Apply",
    desc: "Connect directly with verified shop owners — zero middlemen or candidate fees.",
  },
  {
    icon: ShieldCheck,
    title: "Free Shop Listings",
    desc: "Local businesses get a free shop page, QR poster, and local job hiring.",
  },
];

function MonolineDoodleBg({ patternId: _patternId }: { patternId: string }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 opacity-[0.075] mix-blend-multiply"
      style={{
        backgroundImage: "url('/assets/doodle-bg.jpg')",
        backgroundRepeat: "repeat",
        backgroundSize: "420px 420px",
      }}
    />
  );
}

/* ─── Main Home Page ─────────────────────────────────────────── */
export default function Home() {
  const [, navigate] = useLocation();
  const { t } = useTranslation();
  const user = getUser();
  const activeRole = user?.activeRole || user?.role;

  useEffect(() => {
    if (activeRole === "recruiter") {
      navigate("/dashboard/recruiter");
    }
  }, [activeRole, navigate]);

  const savedLoc = getLastLocation();
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>({
    lat: savedLoc?.lat ?? DEFAULT_FALLBACK_LOCATION.lat,
    lng: savedLoc?.lng ?? DEFAULT_FALLBACK_LOCATION.lng,
  });
  const [radius, setRadius] = useState<number[]>([25]);
  const [activeCategory, setActiveCategory] = useState<HomeMapCategory>("all");
  const [is3DMode, setIs3DMode] = useState(false);
  const [canUse3D] = useState(() => supportsWebGL3D());
  const [openNavMenu, setOpenNavMenu] = useState<"explore" | "categories" | null>(null);
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openNavMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenNavMenu(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenNavMenu(null);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openNavMenu]);
  const [locating, setLocating] = useState(false);
  const [gpsSuccessPulse, setGpsSuccessPulse] = useState(false);
  const [flyTarget, setFlyTarget] = useState<{ lat: number; lng: number } | null>(null);
  const [flyTrigger, setFlyTrigger] = useState(0);
  const [zoomDelta, setZoomDelta] = useState<{ dir: 1 | -1; seq: number }>({ dir: 1, seq: 0 });

  const [businesses, setBusinesses] = useState<BusinessMapPin[]>([]);
  const [jobs, setJobs] = useState<ApiJob[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [jobTypeFilter, setJobTypeFilter] = useState<string>("all");

  const [selectedBusiness, setSelectedBusiness] = useState<BusinessMapPin | null>(null);
  const [selectedJob, setSelectedJob] = useState<JobPin | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const mapSectionRef = useRef<HTMLElement | null>(null);
  const { containerRef: offersScrollRef, contentStyle: offersRubberStyle } =
    useRubberBandOverscroll("x", 26);

  // Fetch live businesses around mapCenter
  useEffect(() => {
    let active = true;
    const radiusKm = radius[0] ?? 25;
    const delta = Math.max(0.08, radiusKm / 111);
    businessApi
      .getMapBusinesses({
        swLat: mapCenter.lat - delta,
        swLng: mapCenter.lng - delta,
        neLat: mapCenter.lat + delta,
        neLng: mapCenter.lng + delta,
        zoom: 13,
        limit: 80,
      })
      .then((res) => {
        if (!active) return;
        let list = res.businesses || [];
        if (import.meta.env.DEV && list.length === 0) {
          list = getMockExploreBusinesses(mapCenter.lat, mapCenter.lng);
        }
        setBusinesses(list);
      })
      .catch(() => {
        if (!active) return;
        if (import.meta.env.DEV) {
          setBusinesses(getMockExploreBusinesses(mapCenter.lat, mapCenter.lng));
        } else {
          setBusinesses([]);
        }
      });
    return () => {
      active = false;
    };
  }, [mapCenter.lat, mapCenter.lng, radius]);

  // Fetch nearby jobs
  useEffect(() => {
    let active = true;
    setJobsLoading(true);
    jobsApi
      .list({ page: 1 })
      .then((res) => {
        if (active) setJobs(res.jobs ?? []);
      })
      .catch(() => {
        if (active) setJobs([]);
      })
      .finally(() => {
        if (active) setJobsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Businesses filtered by radius
  const radiusBusinesses = useMemo(() => {
    const maxKm = radius[0] ?? 25;
    return businesses.filter((b) => {
      if (!Array.isArray(b.coordinates) || b.coordinates.length !== 2) return true;
      return (
        haversineDistanceKm(mapCenter.lat, mapCenter.lng, b.coordinates[1], b.coordinates[0]) <=
        maxKm
      );
    });
  }, [businesses, radius, mapCenter.lat, mapCenter.lng]);

  // Category counts for pills & category grid
  const categoryCounts = useMemo(() => {
    const counts: Record<HomeMapCategory, number> = {
      all: radiusBusinesses.length + jobs.length,
      grocery: 0,
      food: 0,
      healthcare: 0,
      fashion: 0,
      services: 0,
      jobs: jobs.length,
    };
    for (const b of radiusBusinesses) {
      if (matchesHomeCategory(b, "grocery")) counts.grocery++;
      else if (matchesHomeCategory(b, "food")) counts.food++;
      else if (matchesHomeCategory(b, "healthcare")) counts.healthcare++;
      else if (matchesHomeCategory(b, "fashion")) counts.fashion++;
      else if (matchesHomeCategory(b, "services")) counts.services++;
    }
    return counts;
  }, [radiusBusinesses, jobs.length]);

  // Top local offers (balanced 4-column grid)
  const topOffers = useMemo(() => {
    const withOffers = radiusBusinesses.filter((b) => b.hasActiveOffer);
    const pool = withOffers.length > 0 ? withOffers : radiusBusinesses;
    return pool.slice(0, 8);
  }, [radiusBusinesses]);

  // Filtered nearby jobs
  const displayedJobs = useMemo(() => {
    return jobs
      .filter((j) => (jobTypeFilter === "all" ? true : j.type === jobTypeFilter))
      .slice(0, 6);
  }, [jobs, jobTypeFilter]);

  const handleSearch = (query: string, locQ: string) => {
    const p = new URLSearchParams();
    if (query.trim()) p.set("q", query.trim());
    if (locQ.trim()) p.set("location", locQ.trim());
    navigate(`/explore?${p.toString()}`);
  };

  const handleFindNearMe = useCallback(() => {
    if (!navigator.geolocation) {
      navigate("/explore");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMapCenter(coords);
        setFlyTarget(coords);
        setFlyTrigger((n) => n + 1);
        saveLastLocation({
          lat: coords.lat,
          lng: coords.lng,
          label: "Current GPS Location",
          source: "gps",
        });
        setLocating(false);
        setGpsSuccessPulse(true);
        window.setTimeout(() => setGpsSuccessPulse(false), 700);
      },
      () => {
        setLocating(false);
        setGpsSuccessPulse(true);
        window.setTimeout(() => setGpsSuccessPulse(false), 700);
      },
      { timeout: 8000, maximumAge: 60000 }
    );
  }, [navigate]);

  const handleShowOnMap = (biz: BusinessMapPin) => {
    const p = new URLSearchParams();
    p.set("q", biz.name);
    p.set("tab", "offers");
    if (biz.coordinates && biz.coordinates.length === 2) {
      p.set("lat", String(biz.coordinates[1]));
      p.set("lng", String(biz.coordinates[0]));
      p.set("zoom", "17");
    }
    navigate(`/explore?${p.toString()}`);
  };

  const handleCenterResolved = useCallback((c: { lat: number; lng: number }) => {
    setMapCenter((prev) =>
      prev.lat === c.lat && prev.lng === c.lng ? prev : c
    );
  }, []);

  const navItems = activeRole === "seeker" ? SEEKER_NAV : PUBLIC_NAV;

  return (
    <div className="min-h-screen w-full bg-[#FFFDF7] text-[#0F172A] flex flex-col font-sans overflow-x-hidden">
      {/* ── 1. Floating Rounded Top Navigation Bar + Mega Menu ── */}
      <header className="fixed top-3 inset-x-0 z-50 px-3 sm:px-6 lg:px-8 pointer-events-none">
        <div
          ref={navRef}
          className="max-w-7xl mx-auto rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-[0_8px_32px_rgba(15,23,42,0.08)] pointer-events-auto overflow-hidden"
        >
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

            <nav className="hidden md:flex items-center gap-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() =>
                  setOpenNavMenu((m) => (m === "explore" ? null : "explore"))
                }
                aria-expanded={openNavMenu === "explore"}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1 transition-colors ${openNavMenu === "explore"
                  ? "bg-slate-100 text-[#0F172A] font-bold"
                  : "text-slate-600 hover:text-[#0F172A] hover:bg-slate-50"
                  }`}
              >
                <span>Explore</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${openNavMenu === "explore" ? "rotate-180" : ""
                    }`}
                />
              </button>

              <button
                type="button"
                onClick={() =>
                  setOpenNavMenu((m) => (m === "categories" ? null : "categories"))
                }
                aria-expanded={openNavMenu === "categories"}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1 transition-colors ${openNavMenu === "categories"
                  ? "bg-slate-100 text-[#0F172A] font-bold"
                  : "text-slate-600 hover:text-[#0F172A] hover:bg-slate-50"
                  }`}
              >
                <span>Categories</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${openNavMenu === "categories" ? "rotate-180" : ""
                    }`}
                />
              </button>

              <a
                href="#deals-section"
                onClick={() => setOpenNavMenu(null)}
                className="px-3 py-1.5 rounded-lg text-slate-600 hover:text-[#0F172A] hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Local Offers
              </a>

              <a
                href="#why-ethye"
                onClick={() => setOpenNavMenu(null)}
                className="px-3 py-1.5 rounded-lg text-slate-600 hover:text-[#0F172A] hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Business Hub
              </a>

              {activeRole === "seeker" && (
                <>
                  <Link
                    href="/applied-jobs"
                    className="px-3 py-1.5 rounded-lg text-slate-600 hover:text-[#0F172A] hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    Applied Jobs
                  </Link>
                  <Link
                    href="/saved-jobs"
                    className="px-3 py-1.5 rounded-lg text-slate-600 hover:text-[#0F172A] hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    Saved Jobs
                  </Link>
                </>
              )}
            </nav>

            <div className="flex items-center gap-2 flex-shrink-0">
              <LanguageSwitcher />
              {user ? (
                <>
                  <HomeNotificationBell />
                  <RoleSwitcherDropdown />
                </>
              ) : (
                <>
                  <Button
                    variant="outline"
                    onClick={() => navigate("/auth?mode=login")}
                    className="hidden sm:inline-flex rounded-full text-xs font-bold border-[#FACC15] bg-transparent hover:bg-[#FEF3C7]/60 text-[#0F172A] h-9 px-4 transition-colors"
                  >
                    Sign In
                  </Button>
                  <Button
                    onClick={() => navigate("/auth?mode=register")}
                    className="rounded-full text-xs font-bold bg-[#0F172A] hover:bg-black text-white h-9 px-4 shadow-xs"
                  >
                    Get Started
                  </Button>
                </>
              )}
            </div>
          </div>

          {openNavMenu && (
            <div className="border-t border-slate-100 bg-white/98 px-4 sm:px-6 py-4 ethye-mask-reveal-y">
              <div className="flex flex-col md:flex-row gap-6">
                {/* Left Sidebar Links */}
                <div className="md:w-52 flex-shrink-0 md:border-r md:border-slate-100 md:pr-4 flex flex-col gap-1">
                  <Link
                    href="/explore"
                    onClick={() => setOpenNavMenu(null)}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0F172A] transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Compass className="w-3.5 h-3.5 text-slate-600" />
                      <span>Explore Map</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </Link>
                  <Link
                    href="/explore?tab=offers"
                    onClick={() => setOpenNavMenu(null)}
                    className="flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-50 text-xs font-medium text-slate-700 hover:text-[#0F172A] transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Tag className="w-3.5 h-3.5 text-slate-500" />
                      <span>Live Offers</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </Link>
                  <Link
                    href="/explore?tab=jobs"
                    onClick={() => setOpenNavMenu(null)}
                    className="flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-50 text-xs font-medium text-slate-700 hover:text-[#0F172A] transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Briefcase className="w-3.5 h-3.5 text-slate-500" />
                      <span>Nearby Jobs</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </Link>

                  <div className="my-1.5 border-t border-slate-100" />

                  <Link
                    href="/auth?mode=register&role=recruiter"
                    onClick={() => setOpenNavMenu(null)}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-slate-50 text-xs font-medium text-slate-600 hover:text-[#0F172A] transition-colors"
                  >
                    <Building2 className="w-3.5 h-3.5 text-slate-500" />
                    <span>Add Business (Free)</span>
                  </Link>
                  <Link
                    href="/saved-jobs"
                    onClick={() => setOpenNavMenu(null)}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-slate-50 text-xs font-medium text-slate-600 hover:text-[#0F172A] transition-colors"
                  >
                    <Star className="w-3.5 h-3.5 text-slate-500" />
                    <span>Saved Jobs</span>
                  </Link>
                  <a
                    href="#why-ethye"
                    onClick={() => setOpenNavMenu(null)}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-slate-50 text-xs font-medium text-slate-600 hover:text-[#0F172A] transition-colors"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
                    <span>Why Ethye</span>
                  </a>
                </div>

                {/* Right Multi-Column Directory */}
                <div className="flex-1 grid gap-5">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A] mb-2.5">
                      <Store className="w-3.5 h-3.5 text-slate-700" />
                      <span>Shops &amp; Local Categories</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-2">
                      {HOME_CATEGORIES.map((cat) => {
                        const Icon = cat.icon;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              setOpenNavMenu(null);
                              navigate(getExploreCategoryUrl(cat.id));
                            }}
                            className="text-left text-xs text-slate-600 hover:text-[#0F172A] font-medium py-0.5 flex items-center gap-1.5 transition-colors"
                          >
                            <Icon className="w-3.5 h-3.5 flex-shrink-0" style={{ color: cat.color }} />
                            <span>{cat.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A] mb-2.5">
                      <Sparkles className="w-3.5 h-3.5 text-slate-700" />
                      <span>Quick Discovery</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-2">
                      <Link
                        href="/explore?tab=offers"
                        onClick={() => setOpenNavMenu(null)}
                        className="text-xs text-slate-600 hover:text-[#0F172A] font-medium py-0.5 transition-colors"
                      >
                        Today&apos;s Top Deals
                      </Link>
                      <Link
                        href="/explore?tab=jobs"
                        onClick={() => setOpenNavMenu(null)}
                        className="text-xs text-slate-600 hover:text-[#0F172A] font-medium py-0.5 transition-colors"
                      >
                        Walk-in Jobs Near Me
                      </Link>
                      <Link
                        href="/explore"
                        onClick={() => setOpenNavMenu(null)}
                        className="text-xs text-slate-600 hover:text-[#0F172A] font-medium py-0.5 transition-colors"
                      >
                        2D &amp; 3D Live Map
                      </Link>
                      <Link
                        href="/auth?mode=register&role=recruiter"
                        onClick={() => setOpenNavMenu(null)}
                        className="text-xs text-slate-600 hover:text-[#0F172A] font-medium py-0.5 transition-colors"
                      >
                        List Your Shop Free
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* ── 2. Full-Bleed Map-First Hero Stage ── */}
      <section
        ref={mapSectionRef}
        className="relative w-full h-[80vh] min-h-[660px] overflow-hidden border-b border-amber-100"
      >
        <Suspense
          fallback={
            <div className="absolute inset-0 bg-[#FFFDF7] flex items-center justify-center text-sm font-semibold text-slate-500">
              Loading interactive map…
            </div>
          }
        >
          <JobMap
            radius={radius[0]}
            businesses={radiusBusinesses}
            activeCategory={activeCategory}
            is3DMode={is3DMode}
            selectedBusinessId={selectedBusiness?._id ?? null}
            selectedJobId={selectedJob?.id ?? null}
            onSelectBusiness={(biz) => {
              const p = new URLSearchParams();
              p.set("q", biz.name);
              p.set("tab", "businesses");
              if (biz.coordinates && biz.coordinates.length === 2) {
                p.set("lat", String(biz.coordinates[1]));
                p.set("lng", String(biz.coordinates[0]));
                p.set("zoom", "17");
              }
              navigate(`/explore?${p.toString()}`);
            }}
            onSelectJob={(job) => {
              const p = new URLSearchParams();
              p.set("q", job.title);
              p.set("tab", "jobs");
              if (typeof job.lat === "number" && typeof job.lng === "number") {
                p.set("lat", String(job.lat));
                p.set("lng", String(job.lng));
                p.set("zoom", "17");
              }
              navigate(`/explore?${p.toString()}`);
            }}
            onCenterResolved={handleCenterResolved}
            flyTarget={flyTarget}
            flyTrigger={flyTrigger}
            zoomDelta={zoomDelta}
            onFallback2D={() => setIs3DMode(false)}
          />
        </Suspense>

        {/* Subtle top gradient for legibility */}
        <div
          className="absolute inset-x-0 top-0 h-44 z-[5] pointer-events-none"
          style={{
            background:
              "linear-gradient(to bottom, rgba(255,253,247,0.85) 0%, rgba(255,253,247,0.35) 60%, transparent 100%)",
          }}
        />

        {/* Centered Discovery & Search Panel + Floating Category Filter Pills */}
        <div className="relative z-20 h-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col items-center justify-center pt-16 pb-10 pointer-events-none">
          <div className="max-w-xl w-full mx-auto bg-gradient-to-b from-white/20 via-white/8 to-white/5 backdrop-blur-md backdrop-saturate-150 rounded-3xl border border-white/45 shadow-[0_20px_50px_rgba(15,23,42,0.22),0_4px_12px_rgba(15,23,42,0.10),inset_0_1px_1px_rgba(255,255,255,0.65),inset_0_-1px_1px_rgba(255,255,255,0.15)] p-4 sm:p-6 text-center pointer-events-auto">
            <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              {user
                ? `Welcome back, ${user.fullName.split(" ")[0]}!`
                : t("common:heroTitle", "Discover Local Shops, Live Offers & Jobs Near You")}
            </h1>
            <p className="text-xs sm:text-sm text-slate-700 mt-1 mb-4">
              {t(
                "common:forCustomersDesc",
                "See nearby shops, live offers, and walk-in jobs with direct call & WhatsApp — zero fees."
              )}
            </p>

            <SearchBar onSubmit={handleSearch} />

            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-3.5">
              <button
                type="button"
                onClick={handleFindNearMe}
                disabled={locating}
                className={`h-10 px-3.5 rounded-lg text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-300 ${GLASS_SURFACE} ${gpsSuccessPulse ? "ethye-pulse-success text-emerald-700 px-4" : ""}`}
              >
                {gpsSuccessPulse ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <MapPin className="w-3.5 h-3.5 text-slate-700" />
                )}
                <span>{locating ? "Locating…" : gpsSuccessPulse ? <span className="ethye-mask-reveal-x inline-block">Location Set</span> : "Find Near Me"}</span>
              </button>
              <Link
                href="/auth?mode=register&role=recruiter"
                className={`h-10 px-3.5 rounded-lg text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 ${GLASS_SURFACE}`}
              >
                <Plus className="w-3.5 h-3.5 text-slate-700" />
                <span>Add Your Business (Free)</span>
              </Link>
            </div>
          </div>

          {/* Floating Category Filter Pills */}
          <div className="mt-3.5 w-full flex justify-center pointer-events-auto">
            <div className="inline-flex max-w-full items-center gap-1.5 overflow-x-auto scrollbar-none rounded-2xl p-1.5 bg-white/45 backdrop-blur-sm backdrop-saturate-150 border border-white/35 shadow-[inset_0_1px_2px_rgba(15,23,42,0.12),0_2px_8px_rgba(15,23,42,0.06)]">
              {HOME_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const isActive = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => navigate(getExploreCategoryUrl(cat.id))}
                    className={`flex-shrink-0 h-8 px-3 rounded-full text-xs flex items-center gap-1.5 border transition-all ${isActive
                      ? "bg-[#FEF3C7] border-[#F59E0B]/70 text-[#0F172A] font-bold shadow-xs"
                      : "bg-white/85 hover:bg-white border-slate-200/80 text-slate-800 font-medium shadow-xs"
                      }`}
                  >
                    {cat.id !== "all" && (
                      <Icon className="w-3.5 h-3.5 flex-shrink-0" style={{ color: cat.color }} />
                    )}
                    <span>
                      {cat.label} ({categoryCounts[cat.id]})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom-Right Compact Map Controls Stack (Glassmorphic) */}
        <div className="absolute bottom-4 right-4 z-20 flex flex-col items-end gap-2 pointer-events-auto">
          {canUse3D && (
            <div
              role="group"
              aria-label="Map dimension"
              className={`rounded-xl p-1 flex flex-col gap-0.5 ${GLASS_SURFACE}`}
            >
              <button
                type="button"
                onClick={() => setIs3DMode(false)}
                className={`w-9 py-1 rounded-lg text-xs font-extrabold transition-colors ${!is3DMode
                  ? "bg-[#FACC15]/85 text-[#0F172A] shadow-xs"
                  : "text-[#0F172A]/75 hover:bg-white/50"
                  }`}
              >
                2D
              </button>
              <button
                type="button"
                onClick={() => setIs3DMode(true)}
                className={`w-9 py-1 rounded-lg text-xs font-extrabold transition-colors ${is3DMode
                  ? "bg-[#FACC15]/85 text-[#0F172A] shadow-xs"
                  : "text-[#0F172A]/75 hover:bg-white/50"
                  }`}
              >
                3D
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleFindNearMe}
            title="Locate me"
            aria-label="Locate me"
            className={`h-11 rounded-xl flex items-center justify-center overflow-hidden transition-all duration-300 ${GLASS_SURFACE} ${
              gpsSuccessPulse
                ? "px-3.5 gap-1.5 text-emerald-700 ethye-pulse-success"
                : "w-11 text-[#0F172A]"
            }`}
          >
            {gpsSuccessPulse ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span className="text-xs font-bold whitespace-nowrap ethye-mask-reveal-x">Located</span>
              </>
            ) : (
              <Crosshair className="w-4 h-4" />
            )}
          </button>

          <div className={`rounded-xl flex flex-col overflow-hidden ${GLASS_SURFACE}`}>
            <button
              type="button"
              onClick={() => setZoomDelta((z) => ({ dir: 1, seq: z.seq + 1 }))}
              title="Zoom in"
              aria-label="Zoom in"
              className="w-11 h-11 flex items-center justify-center text-[#0F172A] hover:bg-white/70 border-b border-white/40 transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoomDelta((z) => ({ dir: -1, seq: z.seq + 1 }))}
              title="Zoom out"
              aria-label="Zoom out"
              className="w-11 h-11 flex items-center justify-center text-[#0F172A] hover:bg-white/70 transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>

          <div className={`rounded-xl px-3.5 py-2.5 flex items-center gap-3 w-64 sm:w-72 ${GLASS_SURFACE}`}>
            <span className="text-xs font-bold text-[#0F172A] whitespace-nowrap">
              Radius: {radius[0]} km
            </span>
            <Slider
              defaultValue={[25]}
              max={50}
              min={5}
              step={5}
              value={radius}
              onValueChange={setRadius}
              className="flex-1"
              data-testid="slider-map-radius"
            />
          </div>
        </div>

        {/* Click Preview Card (Business) */}
        {selectedBusiness && (
          <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:w-[370px] z-30 bg-white border border-amber-200 rounded-2xl shadow-2xl p-3.5 pointer-events-auto">
            <div className="flex gap-3">
              <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#FFFDF7] border border-amber-100 flex-shrink-0 flex items-center justify-center">
                {selectedBusiness.bannerImage || selectedBusiness.logo ? (
                  <img
                    src={selectedBusiness.bannerImage || selectedBusiness.logo}
                    alt={selectedBusiness.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <LocalShopIllustration
                    variant={mapBusinessTypeToVariant(selectedBusiness.businessType)}
                    className="w-16 h-14"
                  />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-extrabold text-sm text-[#0F172A] truncate">
                    {selectedBusiness.name}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSelectedBusiness(null)}
                    aria-label="Close preview"
                    className="text-slate-400 hover:text-[#0F172A] p-0.5"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {(() => {
                  const { rating, reviews } = getBusinessRating(selectedBusiness._id);
                  const dist =
                    selectedBusiness.coordinates && selectedBusiness.coordinates.length === 2
                      ? haversineDistanceKm(
                        mapCenter.lat,
                        mapCenter.lng,
                        selectedBusiness.coordinates[1],
                        selectedBusiness.coordinates[0]
                      )
                      : null;
                  return (
                    <div className="flex items-center gap-2 text-xs mt-0.5">
                      <span className="font-bold text-amber-600 inline-flex items-center gap-0.5">
                        <Star className="w-3.5 h-3.5 fill-[#FACC15] text-[#FACC15]" />
                        {rating}
                      </span>
                      <span className="text-slate-400">({reviews})</span>
                      {dist !== null && (
                        <span className="text-slate-600 font-medium">• {dist.toFixed(1)} km</span>
                      )}
                    </div>
                  );
                })()}

                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {selectedBusiness.isOpenNow === true
                    ? "Open now"
                    : selectedBusiness.isOpenNow === false
                      ? "Closed now"
                      : extractShortLocality(selectedBusiness.address)}
                </p>

                {selectedBusiness.hasActiveOffer && (
                  <span className="inline-block mt-1.5 px-2 py-0.5 rounded-md bg-[#FACC15]/25 text-[#0F172A] text-[10px] font-extrabold truncate max-w-full">
                    {selectedBusiness.activeOfferTitle || "Live Offer Today"}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-amber-100">
              {selectedBusiness.coordinates && selectedBusiness.coordinates.length === 2 && (
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${selectedBusiness.coordinates[1]},${selectedBusiness.coordinates[0]}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3 rounded-xl border border-amber-200 hover:bg-amber-50 text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5"
                >
                  <Navigation className="w-3.5 h-3.5 text-amber-600" />
                  <span>Directions</span>
                </a>
              )}
              <Link
                href={`/businesses/${selectedBusiness._id}`}
                className="flex-1 h-9 rounded-xl bg-[#FACC15] hover:bg-[#eab308] text-[#0F172A] text-xs font-extrabold inline-flex items-center justify-center gap-1"
              >
                <span>View Details</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}

        {/* Click Preview Card (Job) */}
        {selectedJob && (
          <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:w-[360px] z-30 bg-white border border-amber-200 rounded-2xl shadow-2xl p-4 pointer-events-auto">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                  {selectedJob.category}
                </span>
                <h3 className="font-extrabold text-sm text-[#0F172A] truncate">
                  {selectedJob.title}
                </h3>
                <p className="text-xs text-slate-500 truncate">{selectedJob.company}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedJob(null)}
                aria-label="Close job preview"
                className="text-slate-400 hover:text-[#0F172A] p-0.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-3 text-xs font-bold text-[#0F172A] mt-2.5">
              <span className="text-emerald-700">{selectedJob.salary}</span>
              <span className="text-slate-400">•</span>
              <span className="capitalize text-slate-600">{selectedJob.type}</span>
            </div>
            <div className="flex items-center gap-2 mt-3">
              <Link
                href={`/jobs/${selectedJob.id}`}
                className="flex-1 h-9 rounded-xl bg-[#FACC15] hover:bg-[#eab308] text-[#0F172A] text-xs font-extrabold inline-flex items-center justify-center gap-1"
              >
                <span>View & Apply</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}

        {/* Scroll Cue Pill */}
        <a
          href="#deals-section"
          className={`hidden md:inline-flex items-center gap-1.5 absolute bottom-4 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-full text-xs font-bold text-[#0F172A] hover:translate-y-0.5 ${GLASS_SURFACE}`}
        >
          <span>Scroll to Explore Live Deals &amp; Jobs</span>
          <ArrowDown className="w-3.5 h-3.5 text-amber-600" />
        </a>
      </section>

      {/* Mobile Collapsible Results Bar */}
      <div className="md:hidden w-full bg-[#FFFDF7] border-b border-amber-100 px-4 py-3">
        <button
          type="button"
          onClick={() => setMobileSheetOpen((v) => !v)}
          className="w-full h-10 px-4 rounded-xl bg-white border border-amber-200 flex items-center justify-between text-xs font-bold text-[#0F172A] shadow-2xs"
        >
          <span>
            {radiusBusinesses.length} shops &amp; {displayedJobs.length} jobs nearby
          </span>
          <ChevronDown
            className={`w-4 h-4 transition-transform ${mobileSheetOpen ? "rotate-180" : ""}`}
          />
        </button>
        {mobileSheetOpen && (
          <div className="mt-3 space-y-2.5">
            {topOffers.slice(0, 3).map((biz) => (
              <div
                key={`mob-${biz._id}`}
                className="p-3 rounded-xl bg-white border border-amber-100 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#0F172A] truncate">{biz.name}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {biz.activeOfferTitle || extractShortLocality(biz.address)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleShowOnMap(biz)}
                  className="px-3 py-1.5 rounded-lg bg-[#FACC15] text-[#0F172A] text-[11px] font-extrabold shrink-0"
                >
                  Map
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── 3. Today's Top Local Offers (With Ratings) ── */}
      <section id="deals-section" className="relative overflow-hidden w-full bg-[#FFFDF7] border-b border-amber-100">
        <MonolineDoodleBg patternId="doodle-deals" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
            <div>
              <h2 className="text-xl sm:text-4xl font-extrabold tracking-tight text-[#0F172A] flex items-center gap-2">
                <Flame className="w-5 h-5 text-orange-500 fill-orange-500 flex-shrink-0" />
                <span>Today&apos;s Top Local Offers — Within {radius[0]} km</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Verified deals and discounts from local favorites around you
              </p>
            </div>
            <Link
              href="/explore?tab=offers"
              className="text-xs sm:text-sm font-bold text-amber-600 hover:text-amber-700 inline-flex items-center gap-1 flex-shrink-0"
            >
              <span>Explore All Offers</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {topOffers.length === 0 ? (
            <div className="rounded-2xl bg-white border border-amber-100 p-8 text-center">
              <p className="text-sm font-bold text-[#0F172A]">
                No offers found within {radius[0]} km
              </p>
              <Button
                type="button"
                onClick={() => setRadius([Math.min(50, (radius[0] ?? 25) + 15)])}
                className="mt-3 rounded-full bg-[#FACC15] hover:bg-[#eab308] text-[#0F172A] text-xs font-extrabold"
              >
                Expand Radius to {Math.min(50, (radius[0] ?? 25) + 15)} km
              </Button>
            </div>
          ) : (
            <div
              ref={offersScrollRef}
              className="overflow-x-auto scrollbar-none touch-pan-x overscroll-x-contain pb-2"
            >
              <div style={offersRubberStyle} className="flex gap-5 snap-x snap-mandatory">
              {topOffers.map((biz) => {
                const { rating, reviews } = getBusinessRating(biz._id);
                const dist =
                  biz.coordinates && biz.coordinates.length === 2
                    ? haversineDistanceKm(
                      mapCenter.lat,
                      mapCenter.lng,
                      biz.coordinates[1],
                      biz.coordinates[0]
                    )
                    : null;
                return (
                  <div
                    key={biz._id}
                    className="flex-shrink-0 w-[272px] sm:w-[292px] snap-start rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col"
                  >
                    <div className="relative h-40 bg-amber-50/70 flex items-center justify-center overflow-hidden">
                      {biz.bannerImage || biz.logo ? (
                        <img
                          src={biz.bannerImage || biz.logo}
                          alt={biz.name}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <LocalShopIllustration
                          variant={mapBusinessTypeToVariant(biz.businessType)}
                          className="w-32 h-28"
                        />
                      )}
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-[#FEF3C7]/95 backdrop-blur-xs text-[#78350F] text-[10px] font-extrabold uppercase tracking-wide shadow-xs">
                        {biz.activeOfferTitle || "Special Local Deal"}
                      </span>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="font-bold text-sm sm:text-base text-[#0F172A] truncate">
                          {biz.name}
                        </h3>
                        <div className="flex items-center gap-1 text-xs font-bold text-[#0F172A] mt-1">
                          <span>{rating}</span>
                          <Star className="w-3.5 h-3.5 fill-[#FACC15] text-[#FACC15]" />
                          <span className="text-slate-400 font-medium">({reviews})</span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {dist !== null ? `${dist.toFixed(1)} km • ` : ""}
                          {extractShortLocality(biz.address)}
                          {biz.isOpenNow === true
                            ? " • Open now"
                            : biz.isOpenNow === false
                              ? " • Closed"
                              : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 mt-4">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => handleShowOnMap(biz)}
                          className="flex-1 h-10 rounded-lg border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#0F172A]"
                        >
                          Show on Map
                        </Button>
                        <Link
                          href={`/businesses/${biz._id}`}
                          className="flex-1 h-10 rounded-lg bg-[#FACC15] hover:bg-[#eab308] text-[#0F172A] text-xs font-bold inline-flex items-center justify-center"
                        >
                          Claim Offer
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}

              <Link
                href="/explore?tab=offers"
                className="flex-shrink-0 w-[200px] sm:w-[220px] snap-start rounded-2xl border border-dashed border-amber-300 bg-amber-50/60 hover:bg-[#FEF3C7]/80 hover:border-[#FACC15] shadow-xs hover:shadow-md transition-all flex flex-col items-center justify-center p-6 text-center group"
              >
                <div className="w-12 h-12 rounded-full bg-[#FACC15] text-[#0F172A] flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                  <ArrowRight className="w-5 h-5" />
                </div>
                <p className="mt-3 font-extrabold text-sm text-[#0F172A]">
                  More Offers
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  Explore all deals near you
                </p>
              </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── 4. Explore by Category & Nearby Jobs (With Smart Fallback) ── */}
      <section className="relative overflow-hidden w-full bg-white border-b border-amber-100">
        <MonolineDoodleBg patternId="doodle-explore" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
          {/* Category Grid */}
          <div className="flex flex-col lg:flex-row lg:items-center gap-6 lg:gap-8">
            <div className="lg:w-64 flex-shrink-0">
              <h2 className="text-2xl sm:text-[36px] font-extrabold tracking-tight leading-tight text-[#0F172A]">
                Explore Your Neighborhood by Category
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-2.5 leading-relaxed">
                Browse verified local businesses and open opportunities right around your block
              </p>
              <Link
                href="/explore"
                className="mt-3 text-xs sm:text-sm font-bold text-amber-600 hover:text-amber-700 inline-flex items-center gap-1"
              >
                <span>Explore All Categories</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
              {NEIGHBORHOOD_CATEGORY_CARDS.map((cat) => {
                const isSelected = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => navigate(getExploreCategoryUrl(cat.id))}
                    className={`group relative h-48 p-3.5 rounded-2xl border text-left transition-all overflow-hidden flex flex-col items-start justify-start ${isSelected
                      ? "bg-[#FEF3C7]/40 border-[#FACC15] shadow-sm"
                      : "bg-white border-amber-100/80 hover:border-[#FACC15] shadow-xs hover:shadow-md"
                      }`}
                  >
                    <img
                      src={cat.bgImage}
                      alt=""
                      loading="lazy"
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-[0.45] group-hover:opacity-[0.85] transition-opacity duration-300"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/90 via-white/60 to-white/15"
                    />
                    <div className="relative z-10">
                      <p className="font-extrabold text-xs sm:text-[14px] leading-snug text-[#0F172A]">
                        {cat.title}
                      </p>
                      <p className="text-[12px] text-slate-700 font-semibold mt-1">
                        {categoryCounts[cat.id]} {cat.countSuffix}
                      </p>
                    </div>

                    <div
                      className="absolute -bottom-5 -right-5 z-10 w-28 h-28 rounded-full flex items-center justify-center transition-transform duration-300 group-hover:scale-105 shadow-inner"
                      style={{ backgroundColor: cat.circleBg }}
                    >
                      <div className="-translate-x-2 -translate-y-2">
                        <CategoryDetailedIcon id={cat.id} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Nearby Jobs + Smart Empty State */}
          <div>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
              <div>
                <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#0F172A]">
                  Nearby Verified Jobs
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Apply directly with zero middleman fees.
                </p>
              </div>

              <div className="flex items-center gap-1.5 bg-[#FFFDF7] p-1 rounded-xl border border-amber-100 flex-wrap">
                {[
                  { id: "all", label: "All Types" },
                  { id: "full-time", label: "Full-Time" },
                  { id: "part-time", label: "Part-Time" },
                  { id: "daily-wage", label: "Daily Wage" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setJobTypeFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${jobTypeFilter === tab.id
                      ? "bg-[#FACC15] text-[#0F172A] shadow-2xs"
                      : "text-slate-600 hover:text-[#0F172A]"
                      }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {jobsLoading ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-44 rounded-2xl bg-[#FFFDF7] border border-amber-100 p-5 animate-pulse"
                  />
                ))}
              </div>
            ) : displayedJobs.length === 0 ? (
              <div className="rounded-2xl bg-[#FFFDF7] border border-amber-200 p-8 text-center max-w-xl mx-auto">
                <Briefcase className="w-8 h-8 text-amber-600 mx-auto mb-2.5" />
                <h3 className="font-extrabold text-base text-[#0F172A]">
                  No matching jobs in this filter
                </h3>
                <p className="text-xs text-slate-600 mt-1 mb-4">
                  Expand your radius or clear filters to see more nearby roles.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <Button
                    type="button"
                    onClick={() => {
                      setRadius([Math.min(50, (radius[0] ?? 25) + 15)]);
                      setJobTypeFilter("all");
                    }}
                    className="rounded-full bg-[#FACC15] hover:bg-[#eab308] text-[#0F172A] text-xs font-extrabold"
                  >
                    Expand Radius to {Math.min(50, (radius[0] ?? 25) + 15)} km
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigate("/explore?tab=jobs")}
                    className="rounded-full border-amber-200 text-xs font-bold text-[#0F172A]"
                  >
                    Explore All Jobs
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {displayedJobs.map((job) => (
                  <div
                    key={job._id}
                    className="rounded-2xl bg-[#FFFDF7] border border-amber-100 p-5 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div className="flex-1 flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 truncate">
                              {job.company}
                            </span>
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          </div>
                          <h3 className="font-extrabold text-base text-[#0F172A] mt-0.5 leading-snug line-clamp-2 min-h-[2.75rem]">
                            {job.title}
                          </h3>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-amber-200 text-[10px] font-bold text-[#0F172A] uppercase shrink-0">
                          {job.type.replace("-", " ")}
                        </span>
                      </div>

                      <div className="flex flex-col gap-1.5 text-xs bg-white rounded-xl p-3 border border-amber-100">
                        <span className="font-extrabold text-emerald-700 inline-flex items-center gap-0.5">
                          <IndianRupee className="w-3.5 h-3.5 shrink-0" />
                          <span>{formatJobSalary(job)}</span>
                        </span>
                        <span className="text-slate-500 inline-flex items-center gap-1 min-w-0">
                          <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span className="truncate">{job.location}</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 mt-4">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => navigate(`/explore?q=${encodeURIComponent(job.title)}&tab=jobs`)}
                        className="flex-1 h-9 rounded-xl border-amber-200 hover:bg-amber-50 text-xs font-bold text-[#0F172A]"
                      >
                        View on Map
                      </Button>
                      <Link
                        href={`/jobs/${job._id}`}
                        className="flex-1 h-9 rounded-xl bg-[#FACC15] hover:bg-[#eab308] text-[#0F172A] text-xs font-extrabold inline-flex items-center justify-center"
                      >
                        Quick Apply
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {displayedJobs.length > 0 && (
              <div className="flex justify-center mt-6">
                <Link
                  href="/explore?tab=jobs"
                  className="text-xs sm:text-sm font-bold text-amber-600 hover:text-amber-700 inline-flex items-center gap-1"
                >
                  <span>Explore All Jobs</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── 5. Compact "Why Ethye?" & Free Business CTA ── */}
      <section id="why-ethye" className="relative overflow-hidden w-full bg-[#FFFDF7]">
        <MonolineDoodleBg patternId="doodle-why" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {WHY_FEATURES.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="p-5 rounded-2xl bg-white border border-amber-100 shadow-2xs"
              >
                <div className="w-10 h-10 rounded-xl bg-[#FACC15]/25 text-[#0F172A] flex items-center justify-center mb-3">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-sm text-[#0F172A] mb-1">{title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>

          <div className="rounded-3xl bg-[#FACC15] p-6 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6 shadow-md">
            <div className="max-w-xl text-center md:text-left">
              <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] tracking-tight">
                Own a local shop or hiring nearby?
              </h2>
              <p className="text-xs sm:text-sm font-semibold text-[#0F172A]/80 mt-1.5">
                List your business for free, publish live offers, and connect directly with neighbours on ethye.com.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
              <Button
                type="button"
                onClick={() => navigate("/auth?mode=register&role=recruiter")}
                className="h-11 px-6 rounded-full bg-[#0F172A] hover:bg-slate-800 text-white text-xs sm:text-sm font-extrabold"
              >
                Add Your Business (Free)
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate("/explore")}
                className="h-11 px-6 rounded-full bg-white hover:bg-amber-50 border-none text-[#0F172A] text-xs sm:text-sm font-extrabold"
              >
                Explore Live Map
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* ── Full-Width Footer ── */}
      <footer className="w-full bg-white border-t border-amber-100 py-8 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-1">
            <img src="/logo.svg" alt="ethye" className="w-8 h-8 object-contain" />
            <span className="font-extrabold text-base text-[#0F172A]">Ethye</span>
          </div>
          <div className="flex items-center gap-5 text-xs font-semibold text-slate-600">
            <Link href="/about" className="hover:text-[#0F172A]">About</Link>
            <Link href="/privacy" className="hover:text-[#0F172A]">Privacy</Link>
            <Link href="/contact" className="hover:text-[#0F172A]">Contact</Link>
            <Link href="/explore" className="hover:text-[#0F172A]">Live Map</Link>
          </div>
          <p className="text-xs text-slate-500">
            &copy; {new Date().getFullYear()} ethye.com
          </p>
        </div>
      </footer>
    </div>
  );
}
