import { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from "react";
import { useLocation, useSearch, Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  MapPin, Search, Briefcase,
  Clock, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, X,
  Navigation, Loader2, Check, Compass, ShieldCheck,
  AlertCircle, FileText,
  WifiOff, Plus, Minus, Crosshair,
} from "lucide-react";
import { getEnabledCities, getCityBySlug, type BusinessTypeSlug, type CityConfig } from "@workspace/shared";
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Button } from "@/components/ui/button";
import { getUser } from "@/lib/api";
import { jobsApi, type Job as ApiJob, type CategoryCount, formatJobSalary } from "@/api/jobs";
import { businessApi, type BusinessMapPin } from "@/api/business";
import { applicationsApi } from "@/api/applications";
import { geoApi } from "@/api/geo";
import { useToast } from "@/hooks/use-toast";
import { ClusteredJobMarkers } from "@/components/ClusteredJobMarkers";
import { BusinessMapMarkers } from "@/features/business/BusinessMapMarkers";
import { ExploreHeader } from "@/features/explore/ExploreHeader";
import { CategoryNavigation } from "@/features/explore/CategoryNavigation";
import { ExploreSidebar } from "@/features/explore/ExploreSidebar";
import { BusinessPopup } from "@/features/explore/BusinessPopup";
import { ExploreTabs, type ExploreTab } from "@/features/explore/ExploreTabs";
import { FilterChips } from "@/features/explore/FilterChips";
import { BusinessCard, haversineDistanceKm } from "@/features/explore/BusinessCard";
import { OfferCard } from "@/features/explore/OfferCard";
import { JobCard } from "@/features/explore/JobCard";
import { getMockExploreBusinesses } from "@/features/explore/mockExploreData";

const MapLibre3DView = lazy(() => import("@/features/business/MapLibre3DView"));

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
import { type ViewportBounds, formatBoundsParam } from "@/hooks/useViewportSearch";
import { AreaSearchModal } from "@/components/AreaSearchModal";
import { QuickApplyModal, type QuickApplyJob } from "@/components/QuickApplyModal";
import { useTranslation } from "react-i18next";
import { categoryLabel } from "@/lib/categories";
import { formatDistanceMeters } from "@/lib/format";
import {
  getLastLocation,
  saveLastLocation,
  formatShareUrlCoords,
  checkGeolocationPermission,
  DEFAULT_FALLBACK_LOCATION,
} from "@/lib/locationStorage";
import { useOnlineStatus } from "@/hooks/useOnlineStatus.js";

/* ─── Types ─────────────────────────────────────────────────── */
interface Job {
  id: string;
  title: string;
  company: string;
  category: string;
  type: string;
  salary: string;
  distanceM: number;
  skills: string[];
  posted: string;
  lat: number;
  lng: number;
  color: string;
  logo: string;
  resumePolicy?: "none" | "optional" | "required";
}

type SnapPoint = "peek" | "half" | "full";

/* ─── Radius → Zoom mapping ──────────────────────────────────── */
const RADIUS_STEPS = [1, 2, 5, 10, 25, 50];
const DEFAULT_CENTER = { lat: 18.5204, lng: 73.8567 }; // Pune, Maharashtra, India
const GLASS_SURFACE =
  "bg-white/45 hover:bg-white/80 backdrop-blur-sm backdrop-saturate-150 border border-white/35 shadow-[inset_0_1px_2px_rgba(15,23,42,0.12),0_2px_8px_rgba(15,23,42,0.06)] transition-all duration-200";

function radiusToZoom(km: number): number {
  if (km <= 2) return 14;
  if (km <= 5) return 13;
  if (km <= 10) return 12;
  if (km <= 25) return 11;
  return 10;
}

/* ─── Deterministic category color ──────────────────────────── */
function categoryColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) & 0x7fffffff;
  }
  const hue = hash % 360;
  return `hsl(${hue}, 60%, 48%)`;
}

function categoryLogo(company: string): string {
  const words = company.trim().split(/\s+/);
  if (words.length >= 2) return (words[0][0]! + words[1][0]!).toUpperCase();
  return company.slice(0, 2).toUpperCase();
}

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return `${Math.floor(days / 7)}w ago`;
}

function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function mapApiJob(j: ApiJob): Job {
  const coords = j.geoLocation?.coordinates;
  const lat = coords ? coords[1] : (j.latitude ?? 0);
  const lng = coords ? coords[0] : (j.longitude ?? 0);
  const color = categoryColor(j.category || "Other");
  return {
    id: j._id,
    title: j.title,
    company: j.company,
    category: j.category || "Other",
    type: j.type,
    salary: formatJobSalary(j),
    distanceM: j.distance ?? 0,
    skills: j.skills ?? [],
    posted: timeAgo(j.createdAt),
    lat,
    lng,
    color,
    logo: categoryLogo(j.company),
    resumePolicy: (j as any).resumePolicy ?? "none",
  };
}

/* ─── Map helpers ────────────────────────────────────────────── */
const TYPE_COLORS: Record<string, string> = {
  "full-time": "bg-secondary text-secondary-foreground border border-border/70",
  "part-time": "bg-secondary text-secondary-foreground border border-border/70",
  contract: "bg-secondary text-secondary-foreground border border-border/70",
  freelance: "bg-secondary text-secondary-foreground border border-border/70",
  internship: "bg-secondary text-secondary-foreground border border-border/70",
  "daily-wage": "bg-primary/15 text-primary border border-primary/25",
};

const TYPE_LABELS: Record<string, string> = {
  "all": "All types",
  "full-time": "Full-time",
  "part-time": "Part-time",
  contract: "Contract",
  freelance: "Freelance",
  internship: "Internship",
  "daily-wage": "Daily Wage",
};

function makeJobIcon(color: string, selected: boolean) {
  const size = selected ? 46 : 38;
  const anchor = selected ? 23 : 19;
  const height = Math.round((size * 44) / 36);
  const stroke = selected ? "#FACC15" : "#FFFFFF";
  return L.divIcon({
    className: "",
    iconSize: [size, height],
    iconAnchor: [anchor, height],
    popupAnchor: [0, -height],
    html: `
      <div style="position:relative;width:${size}px;height:${height}px;filter:drop-shadow(0 ${selected ? 6 : 4}px ${selected ? 12 : 8}px rgba(15,23,42,${selected ? 0.38 : 0.25}));transition:all 0.2s">
        ${selected ? `<span style="position:absolute;bottom:-3px;left:50%;transform:translateX(-50%);width:16px;height:7px;border-radius:9999px;background:rgba(250,204,21,0.55);box-shadow:0 0 0 3px rgba(250,204,21,0.28);"></span>` : ""}
        <svg viewBox="0 0 36 44" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%">
          <path d="M18 1.5C8.887 1.5 1.5 8.887 1.5 18c0 11.4 15.1 23.2 15.97 23.88a.85.85 0 001.06 0C19.4 41.2 34.5 29.4 34.5 18 34.5 8.887 27.113 1.5 18 1.5z" fill="${color}" stroke="${stroke}" stroke-width="2.2"/>
          <circle cx="18" cy="18" r="10.5" fill="white" opacity="0.96"/>
          <path d="M13 17.5h2.5V15a2.5 2.5 0 015 0v2.5H23a1 1 0 011 1v5a1 1 0 01-1 1H13a1 1 0 01-1-1v-5a1 1 0 011-1zm3.5 0H20V15a2 2 0 00-4 0v2.5zm-1.5 1v5h8v-5h-8z" fill="${color}" fill-rule="evenodd" clip-rule="evenodd"/>
        </svg>
      </div>
    `,
  });
}

function makeUserIcon() {
  return L.divIcon({
    className: "",
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<div style="width:22px;height:22px;border-radius:50%;background:#2563eb;border:3px solid white;box-shadow:0 2px 12px rgba(37,99,235,0.55)"></div>`,
  });
}

function FlyToJob({ lat, lng, zoom = 15, trigger }: { lat: number; lng: number; zoom?: number; trigger: number }) {
  const map = useMap();
  useEffect(() => {
    if (trigger > 0) {
      map.flyTo([lat, lng], Math.max(map.getZoom(), zoom), { animate: true, duration: 0.8 });
    }
  }, [trigger, lat, lng, zoom, map]);
  return null;
}

function SetViewOnce({ lat, lng, zoom }: { lat: number; lng: number; zoom: number }) {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (!done.current) {
      done.current = true;
      map.setView([lat, lng], zoom);
    }
  }, [lat, lng, zoom, map]);
  return null;
}

function FlyToRadius({ lat, lng, zoom, trigger }: { lat: number; lng: number; zoom: number; trigger: number }) {
  const map = useMap();
  useEffect(() => {
    if (trigger > 0) {
      map.flyTo([lat, lng], zoom, { animate: true, duration: 1.0 });
    }
  }, [trigger, lat, lng, zoom, map]);
  return null;
}

function MapReadyWatcher({ ready }: { ready: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (map) {
      const container = map.getContainer();
      if (ready) {
        container.setAttribute("data-map-ready", "true");
      }
    }
  }, [map, ready]);
  return null;
}

function InvalidateMapSize({ trigger }: { trigger?: unknown }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    const t1 = setTimeout(() => map.invalidateSize(), 100);
    const t2 = setTimeout(() => map.invalidateSize(), 300);
    const t3 = setTimeout(() => map.invalidateSize(), 800);

    const container = map.getContainer();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && container) {
      ro = new ResizeObserver(() => {
        map.invalidateSize();
      });
      ro.observe(container);
    }

    const handleResize = () => map.invalidateSize();
    window.addEventListener("resize", handleResize);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      if (ro) ro.disconnect();
      window.removeEventListener("resize", handleResize);
    };
  }, [map, trigger]);
  return null;
}

function MapEventsWatcher({
  onCenterMoved,
  onViewportChanged,
  onZoomChanged,
}: {
  onCenterMoved: (lat: number, lng: number) => void;
  onViewportChanged: (bounds: ViewportBounds) => void;
  onZoomChanged?: (zoom: number) => void;
}) {
  const map = useMap();
  useEffect(() => {
    const handleMove = () => {
      const c = map.getCenter();
      onCenterMoved(c.lat, c.lng);
      onZoomChanged?.(map.getZoom());
      const b = map.getBounds();
      const sw = b.getSouthWest();
      const ne = b.getNorthEast();
      onViewportChanged({
        swLat: sw.lat,
        swLng: sw.lng,
        neLat: ne.lat,
        neLng: ne.lng,
      });
    };
    map.on("moveend", handleMove);
    return () => {
      map.off("moveend", handleMove);
    };
  }, [map, onCenterMoved, onViewportChanged, onZoomChanged]);
  return null;
}

function LeafletZoomBridge({
  zoomDelta,
  selectedPinCenter,
}: {
  zoomDelta: { dir: 1 | -1; seq: number };
  selectedPinCenter?: { lat: number; lng: number } | null;
}) {
  const map = useMap();
  const prevSeq = useRef(zoomDelta.seq);
  useEffect(() => {
    if (zoomDelta.seq === prevSeq.current) return;
    prevSeq.current = zoomDelta.seq;
    if (selectedPinCenter) {
      const nextZoom =
        zoomDelta.dir > 0
          ? Math.min(map.getMaxZoom(), map.getZoom() + 1)
          : Math.max(map.getMinZoom(), map.getZoom() - 1);
      map.setView([selectedPinCenter.lat, selectedPinCenter.lng], nextZoom, { animate: true });
      return;
    }
    if (zoomDelta.dir > 0) map.zoomIn();
    else map.zoomOut();
  }, [map, zoomDelta, selectedPinCenter]);
  return null;
}

/* ─── Geocode a location string via Server Proxy (MAP-007) ── */
async function geocode(query: string): Promise<{ lat: number; lng: number; display: string } | null> {
  try {
    const res = await geoApi.search(query);
    if (!res.results.length || !res.results[0]) return null;
    const first = res.results[0];
    return { lat: first.lat, lng: first.lng, display: first.displayName };
  } catch {
    return null;
  }
}

/* ─── Main page ──────────────────────────────────────────────── */
export default function MapExplorer() {
  const { t, i18n } = useTranslation(["map", "common", "categories", "jobs", "quickApply"]);
  const [, navigate] = useLocation();
  const searchStr = useSearch();
  const user = getUser();
  const { toast } = useToast();

  /* ── Parse URL params from home search bar or share link (MAP-008) ── */
  const urlParams = new URLSearchParams(searchStr);
  const qParam = urlParams.get("q") ?? urlParams.get("search") ?? "";
  const locationParam = urlParams.get("location") ?? "";
  const latParam = urlParams.get("lat") ? parseFloat(urlParams.get("lat")!) : null;
  const lngParam = urlParams.get("lng") ? parseFloat(urlParams.get("lng")!) : null;
  const zoomParam = urlParams.get("zoom") ? parseInt(urlParams.get("zoom")!, 10) : null;
  const rParam = urlParams.get("r")
    ? parseInt(urlParams.get("r")!, 10)
    : urlParams.get("radius")
      ? parseInt(urlParams.get("radius")!, 10)
      : null;
  const catParam = urlParams.get("cat") ?? urlParams.get("category") ?? "all";
  const typeParam = urlParams.get("type") ?? "all";

  const initialCenter =
    latParam !== null && lngParam !== null && !isNaN(latParam) && !isNaN(lngParam)
      ? { lat: latParam, lng: lngParam }
      : null;
  const initialRadius = rParam && !isNaN(rParam) && rParam > 0 ? [rParam] : [10];

  // MAP-006: Restore remembered location if no explicit URL coordinates provided
  const savedLocation = initialCenter || locationParam ? null : getLastLocation();

  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  const [searchCenter, setSearchCenter] = useState<{ lat: number; lng: number } | null>(
    initialCenter ?? (savedLocation ? { lat: savedLocation.lat, lng: savedLocation.lng } : null)
  );
  const [geocodedLabel, setGeocodedLabel] = useState<string>(
    savedLocation ? savedLocation.label : ""
  );
  const [geocoding, setGeocoding] = useState(false);
  const [locating, setLocating] = useState(false);
  const [isPermissionDenied, setIsPermissionDenied] = useState(false);
  const [areaModalOpen, setAreaModalOpen] = useState(false);
  const [quickApplyJob, setQuickApplyJob] = useState<QuickApplyJob | null>(null);
  const [search, setSearch] = useState(qParam);
  const [radius, setRadius] = useState<number[]>(initialRadius);
  const [typeFilter, setTypeFilter] = useState(typeParam);
  const [categoryFilter, setCategoryFilter] = useState(catParam);
  const [selected, setSelected] = useState<string | null>(null);
  const [flyTrigger, setFlyTrigger] = useState(() => (initialCenter ? 1 : 0));
  const [flyTarget, setFlyTarget] = useState(
    initialCenter ?? (savedLocation ? { lat: savedLocation.lat, lng: savedLocation.lng } : DEFAULT_CENTER)
  );
  const [radiusTrigger, setRadiusTrigger] = useState(0);

  // MAP-005: Viewport Search & Clustering State
  const [searchMode, setSearchMode] = useState<"radius" | "viewport">("radius");
  const [searchOnMove, setSearchOnMove] = useState(false);
  const [currentBounds, setCurrentBounds] = useState<ViewportBounds | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [pinnedJob, setPinnedJob] = useState<Job | null>(null);
  const [mapLayer, setMapLayer] = useState<ExploreTab>(() => {
    const sp = new URLSearchParams(searchStr);
    const tab = sp.get("tab");
    if (tab === "offers") return "offers";
    if (tab === "jobs" || sp.get("type") || sp.get("cat") || sp.get("category")) return "jobs";
    return "businesses";
  });
  const [businessTypeFilter, setBusinessTypeFilter] = useState<string>(() => {
    return new URLSearchParams(searchStr).get("businessType") || "";
  });
  const [selectedCity, setSelectedCity] = useState<CityConfig | null>(null);
  const [openNowFilter, setOpenNowFilter] = useState(false);
  const [hasOfferFilter, setHasOfferFilter] = useState(false);
  const enabledCities = useMemo(() => getEnabledCities(), []);
  const [mapBusinesses, setMapBusinesses] = useState<BusinessMapPin[]>([]);
  const [businessesLoading, setBusinessesLoading] = useState(false);
  const [businessesError, setBusinessesError] = useState<string | null>(null);
  const [businessRetryCount, setBusinessRetryCount] = useState(0);
  const [selectedBusiness, setSelectedBusiness] = useState<BusinessMapPin | null>(null);
  const [savedBusinessIds, setSavedBusinessIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem("ethye_saved_businesses");
      return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });
  const toggleSaveBusiness = useCallback((id: string) => {
    setSavedBusinessIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem("ethye_saved_businesses", JSON.stringify([...next]));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);
  const [zoomDelta, setZoomDelta] = useState<{ dir: 1 | -1; seq: number }>({ dir: 1, seq: 0 });
  const [liveZoom, setLiveZoom] = useState<number>(() =>
    zoomParam && !isNaN(zoomParam) && zoomParam >= 3 && zoomParam <= 19
      ? zoomParam
      : radiusToZoom(initialRadius[0] ?? 5)
  );
  const [is3DMode, setIs3DMode] = useState(false);
  const [canUse3D] = useState(() => supportsWebGL3D());
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [pulseTarget, setPulseTarget] = useState<"gps" | "area" | "zoom" | null>(null);
  const triggerButtonPulse = useCallback((target: "gps" | "area" | "zoom") => {
    setPulseTarget(target);
    window.setTimeout(() => {
      setPulseTarget((prev) => (prev === target ? null : prev));
    }, 700);
  }, []);

  // Progressive batching to prevent overwhelming visual clutter (MAP-009)
  const [visibleLimit, setVisibleLimit] = useState(10);

  const isProgrammaticMove = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Mobile layout state (MAP-004)
  const [mobileSnap, setMobileSnap] = useState<SnapPoint>("peek");
  const [isMobile, setIsMobile] = useState(false);
  const [mapMovedCenter, setMapMovedCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [showSearchAreaBtn, setShowSearchAreaBtn] = useState(false);

  const [jobs, setJobs] = useState<Job[]>([]);
  const [categories, setCategories] = useState<CategoryCount[]>([]);
  const [totalJobs, setTotalJobs] = useState(0);
  const [loading, setLoading] = useState(false);
  const { online, lastOnlineAt } = useOnlineStatus();

  const savedResultsAgeText = useMemo(() => {
    if (!lastOnlineAt) return t("common:savedResultsJustNow", "Saved results from just now");
    const diffSec = Math.max(0, Math.floor((Date.now() - lastOnlineAt) / 1000));
    if (diffSec < 60) return t("common:savedResultsJustNow", "Saved results from just now");
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return t("common:savedResultsFrom", { time: `${diffMin}m` });
    const diffHr = Math.floor(diffMin / 60);
    return t("common:savedResultsFrom", { time: `${diffHr}h` });
  }, [lastOnlineAt, t]);

  // Application tracker
  const [appliedJobIds, setAppliedJobIds] = useState<Set<string>>(new Set());
  const [applyingId, setApplyingId] = useState<string | null>(null);

  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const mobileCardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Viewport resize watcher
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  /* ── Touch drag handler for mobile bottom sheet (MAP-004) ── */
  const touchStartY = useRef<number | null>(null);
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartY.current === null) return;
    const deltaY = e.changedTouches[0].clientY - touchStartY.current;
    touchStartY.current = null;
    if (deltaY < -35) {
      // Swiped up
      setMobileSnap((prev) => (prev === "peek" ? "half" : "full"));
    } else if (deltaY > 35) {
      // Swiped down
      setMobileSnap((prev) => (prev === "full" ? "half" : "peek"));
    }
  };

  /* ── Fetch user's existing applications ── */
  useEffect(() => {
    const isSeeker =
      user?.activeRole === "seeker" ||
      user?.role === "seeker" ||
      user?.roles?.includes("seeker");

    if (isSeeker) {
      applicationsApi
        .getMyApplications()
        .then((res) => {
          const ids = new Set(
            res.applications.map((a) =>
              typeof a.jobId === "object" && a.jobId !== null ? a.jobId._id : a.jobId
            )
          );
          setAppliedJobIds(ids);
        })
        .catch(() => { });
    }
  }, [user?.id]);

  /* ── Geocode location param from URL ── */
  useEffect(() => {
    if (!locationParam || initialCenter) return;
    setGeocoding(true);
    geocode(locationParam).then((result) => {
      setGeocoding(false);
      if (result) {
        setSearchCenter({ lat: result.lat, lng: result.lng });
        setGeocodedLabel(locationParam);
        setFlyTarget({ lat: result.lat, lng: result.lng });
        setFlyTrigger((n) => n + 1);
      }
    });
  }, [locationParam, initialCenter]);

  /* ── Geolocation (MAP-006: Non-intrusive permission check, no auto prompt on load) ── */
  useEffect(() => {
    if (initialCenter || locationParam) {
      setLocating(false);
      return;
    }

    checkGeolocationPermission().then((perm) => {
      if (perm === "granted" && navigator.geolocation) {
        // Permission was previously granted by user; restore silently without prompt
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            setUserPos(coords);
            saveLastLocation({
              lat: coords.lat,
              lng: coords.lng,
              label: "Current GPS Location",
              source: "gps",
            });
          },
          () => { },
          { timeout: 8000, maximumAge: 60000 }
        );
      } else if (perm === "denied") {
        setIsPermissionDenied(true);
      }
    });
  }, [locationParam, initialCenter]);

  /* ── Effective center for queries: searched location > GPS > Pune default ── */
  const effectiveCenter = searchCenter ?? userPos ?? DEFAULT_CENTER;

  /* ── Fetch nearby jobs from MongoDB (Radius Search) ── */
  const fetchNearby = useCallback(
    async (
      center: { lat: number; lng: number },
      radiusKm: number,
      cat?: string,
      typ?: string
    ) => {
      setLoading(true);
      try {
        const res = await jobsApi.nearby({
          lat: center.lat,
          lng: center.lng,
          radiusKm,
          category: cat !== "all" ? cat : undefined,
          type: typ !== "all" ? typ : undefined,
        });
        setJobs(res.jobs.map(mapApiJob));
        setCategories(res.categories);
        setTotalJobs(res.totalJobs);
        setTruncated(Boolean(res.truncated));
      } catch {
        if (online) {
          setJobs([]);
          setCategories([]);
          setTotalJobs(0);
          setTruncated(false);
        }
      } finally {
        setLoading(false);
      }
    },
    [online]
  );

  /* ── Fetch viewport jobs from MongoDB (Viewport Bounding Box Search) ── */
  const fetchViewportJobs = useCallback(
    async (bounds: ViewportBounds, immediate = false) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      const doFetch = async () => {
        if (abortControllerRef.current) {
          abortControllerRef.current.abort();
        }
        const controller = new AbortController();
        abortControllerRef.current = controller;
        const currentReqId = ++requestIdRef.current;

        setLoading(true);
        try {
          const boundsParam = formatBoundsParam(bounds);
          const res = await jobsApi.nearby(
            {
              bounds: boundsParam,
              category: categoryFilter !== "all" ? categoryFilter : undefined,
              type: typeFilter !== "all" ? typeFilter : undefined,
              search: search.trim() ? search.trim() : undefined,
            },
            { signal: controller.signal }
          );

          if (currentReqId === requestIdRef.current) {
            setJobs(res.jobs.map(mapApiJob));
            setCategories(res.categories ?? []);
            setTotalJobs(res.totalJobs);
            setTruncated(Boolean(res.truncated));
            setShowSearchAreaBtn(false);
          }
        } catch (err: unknown) {
          if ((err as Error)?.name === "AbortError") return;
          if (currentReqId === requestIdRef.current) {
            if (online) {
              setJobs([]);
              setCategories([]);
              setTotalJobs(0);
              setTruncated(false);
            }
          }
        } finally {
          if (currentReqId === requestIdRef.current) {
            setLoading(false);
          }
        }
      };

      if (immediate) {
        await doFetch();
      } else {
        debounceTimerRef.current = setTimeout(doFetch, 300);
      }
    },
    [categoryFilter, typeFilter, search]
  );

  /* ── Trigger fetch when center, radius or filters change ── */
  useEffect(() => {
    if (!locating && !geocoding) {
      if (searchMode === "viewport" && currentBounds) {
        void fetchViewportJobs(currentBounds, true);
      } else {
        void fetchNearby(effectiveCenter, radius[0], categoryFilter, typeFilter);
      }
    }
  }, [
    locating,
    geocoding,
    effectiveCenter.lat,
    effectiveCenter.lng,
    radius,
    categoryFilter,
    typeFilter,
    searchMode,
    currentBounds,
    fetchNearby,
    fetchViewportJobs,
  ]);

  /* ── Trigger map zoom when radius changes ── */
  const prevRadius = useRef(radius[0]);
  useEffect(() => {
    if (radius[0] !== prevRadius.current) {
      prevRadius.current = radius[0];
      setLiveZoom(radiusToZoom(radius[0]));
      setRadiusTrigger((n) => n + 1);
    }
  }, [radius]);

  const mapCenter: [number, number] = [effectiveCenter.lat, effectiveCenter.lng];
  const syncedCenter: [number, number] = [
    mapMovedCenter?.lat ?? effectiveCenter.lat,
    mapMovedCenter?.lng ?? effectiveCenter.lng,
  ];
  const currentZoom =
    zoomParam && !isNaN(zoomParam) && zoomParam >= 3 && zoomParam <= 19
      ? zoomParam
      : radiusToZoom(radius[0]);

  /* ── BIZ-005 / BIZ-019: Fetch businesses for map & search ── */
  useEffect(() => {
    if (mapLayer === "jobs") {
      setMapBusinesses([]);
      setBusinessesLoading(false);
      setBusinessesError(null);
      return;
    }
    let active = true;
    setBusinessesLoading(true);
    setBusinessesError(null);
    const trimmedQ = search.trim();
    const boundsParams = currentBounds
      ? {
        swLat: currentBounds.swLat,
        swLng: currentBounds.swLng,
        neLat: currentBounds.neLat,
        neLng: currentBounds.neLng,
      }
      : {
        swLat: effectiveCenter.lat - 0.15,
        swLng: effectiveCenter.lng - 0.15,
        neLat: effectiveCenter.lat + 0.15,
        neLng: effectiveCenter.lng + 0.15,
      };

    const btFilter = (businessTypeFilter || undefined) as BusinessTypeSlug | undefined;
    const req = trimmedQ
      ? businessApi.search({ q: trimmedQ, businessType: btFilter, ...boundsParams, limit: 50 })
      : businessApi.getMapBusinesses({
        ...boundsParams,
        zoom: currentZoom,
        businessType: btFilter,
        openNow: openNowFilter ? true : undefined,
        hasOffer: (mapLayer === "offers" || hasOfferFilter) ? true : undefined,
        limit: 100,
      });

    req
      .then((res) => {
        if (!active) return;
        let list = res.businesses || [];
        if (import.meta.env.DEV && list.length === 0) {
          list = getMockExploreBusinesses(effectiveCenter.lat, effectiveCenter.lng);
          if (btFilter) {
            list = list.filter((b) => b.businessType === btFilter);
          }
          if (trimmedQ) {
            const qLower = trimmedQ.toLowerCase();
            list = list.filter(
              (b) =>
                b.name.toLowerCase().includes(qLower) ||
                b.category.toLowerCase().includes(qLower) ||
                b.address.toLowerCase().includes(qLower)
            );
          }
        }
        if (trimmedQ || (import.meta.env.DEV && (res.businesses || []).length === 0)) {
          if (openNowFilter) {
            list = list.filter((b) => b.isOpenNow === true);
          }
          if (mapLayer === "offers" || hasOfferFilter) {
            list = list.filter((b) => b.hasActiveOffer === true);
          }
        }
        setMapBusinesses(list);
        setBusinessesLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        if (import.meta.env.DEV) {
          let list = getMockExploreBusinesses(effectiveCenter.lat, effectiveCenter.lng);
          if (btFilter) list = list.filter((b) => b.businessType === btFilter);
          if (openNowFilter) list = list.filter((b) => b.isOpenNow === true);
          if (mapLayer === "offers" || hasOfferFilter) {
            list = list.filter((b) => b.hasActiveOffer === true);
          }
          setMapBusinesses(list);
          setBusinessesError(null);
        } else {
          setMapBusinesses([]);
          setBusinessesError(err instanceof Error ? err.message : "Failed to load nearby places");
        }
        setBusinessesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [mapLayer, businessTypeFilter, openNowFilter, hasOfferFilter, search, currentBounds, effectiveCenter.lat, effectiveCenter.lng, currentZoom, businessRetryCount]);

  /* ── Filter businesses by selected radius when in radius mode ── */
  const displayedBusinesses = useMemo(() => {
    if (searchMode !== "radius") return mapBusinesses;
    const maxKm = radius[0] ?? 5;
    return mapBusinesses.filter((b) => {
      if (!Array.isArray(b.coordinates) || b.coordinates.length !== 2) return false;
      return (
        haversineDistanceKm(
          effectiveCenter.lat,
          effectiveCenter.lng,
          b.coordinates[1],
          b.coordinates[0]
        ) <= maxKm
      );
    });
  }, [mapBusinesses, searchMode, radius, effectiveCenter.lat, effectiveCenter.lng]);

  /* ── Filter displayed jobs by title / skills / company ── */
  const filteredJobs = jobs.filter((j) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      j.title.toLowerCase().includes(q) ||
      j.company.toLowerCase().includes(q) ||
      j.skills.some((s) => s.toLowerCase().includes(q))
    );
  });

  /* ── Pinned selected job survives viewport searches ── */
  const displayJobs: Job[] = useMemo<Job[]>(() => {
    if (pinnedJob && selected === pinnedJob.id && !filteredJobs.some((j) => j.id === pinnedJob.id)) {
      return [pinnedJob, ...filteredJobs];
    }
    return filteredJobs;
  }, [filteredJobs, pinnedJob, selected]);

  /* ── Reset visible limit when search or filters change ── */
  useEffect(() => {
    setVisibleLimit(10);
  }, [categoryFilter, typeFilter, search, radius, searchMode]);

  /* ── Progressive display slice to prevent visual clustering (MAP-009) ── */
  const visibleJobs: Job[] = useMemo<Job[]>(() => {
    if (selected && !displayJobs.slice(0, visibleLimit).some((j) => j.id === selected)) {
      const selJob = displayJobs.find((j) => j.id === selected);
      if (selJob) {
        return [...displayJobs.slice(0, visibleLimit - 1), selJob];
      }
    }
    return displayJobs.slice(0, visibleLimit);
  }, [displayJobs, visibleLimit, selected]);

  /* ── Map movement listener for Viewport & "Search this area" ── */
  const handleMapCenterChanged = useCallback(
    (lat: number, lng: number) => {
      setMapMovedCenter({ lat, lng });
    },
    []
  );

  const handleViewportChanged = useCallback(
    (bounds: ViewportBounds) => {
      setCurrentBounds(bounds);
      if (isProgrammaticMove.current) {
        isProgrammaticMove.current = false;
        return;
      }
      if (searchOnMove) {
        setSearchMode("viewport");
        setShowSearchAreaBtn(false);
        void fetchViewportJobs(bounds, false);
      } else {
        setShowSearchAreaBtn(true);
      }
    },
    [searchOnMove, fetchViewportJobs]
  );

  const handleSearchThisArea = () => {
    if (!currentBounds) return;
    setSearchMode("viewport");
    setShowSearchAreaBtn(false);
    triggerButtonPulse("area");
    if (mapMovedCenter) {
      saveLastLocation({
        lat: mapMovedCenter.lat,
        lng: mapMovedCenter.lng,
        label: "Explored Map Area",
        source: "search",
      });
    }
    void fetchViewportJobs(currentBounds, true);
  };

  const selectBusiness = useCallback((biz: BusinessMapPin) => {
    setSelected(null);
    setPinnedJob(null);
    setSelectedBusiness(biz);
    isProgrammaticMove.current = true;
    if (biz.coordinates && biz.coordinates.length === 2) {
      setFlyTarget({ lat: biz.coordinates[1], lng: biz.coordinates[0] });
      setFlyTrigger((n) => n + 1);
    }
  }, []);

  const selectedPinCenter = useMemo(() => {
    if (selectedBusiness?.coordinates?.length === 2) {
      return { lat: selectedBusiness.coordinates[1], lng: selectedBusiness.coordinates[0] };
    }
    if (typeof pinnedJob?.lat === "number" && typeof pinnedJob?.lng === "number") {
      return { lat: pinnedJob.lat, lng: pinnedJob.lng };
    }
    return null;
  }, [selectedBusiness, pinnedJob]);

  /* ── Synchronized job selection (MAP-004 Tap Pin ↔ Card Sync & Pinned Job) ── */
  const selectJob = useCallback((job: Job, fromMobileSheet = false) => {
    setSelected(job.id);
    setPinnedJob(job);
    const jobIdx = displayJobs.findIndex((j) => j.id === job.id);
    if (jobIdx >= visibleLimit) {
      setVisibleLimit(Math.ceil((jobIdx + 1) / 10) * 10);
    }
    isProgrammaticMove.current = true;
    if (job.lat && job.lng) {
      setFlyTarget({ lat: job.lat, lng: job.lng });
      setFlyTrigger((n) => n + 1);
    }
    if (!fromMobileSheet) {
      // Pin tapped on map -> expand sheet to half so user sees details
      setMobileSnap((prev) => (prev === "peek" ? "half" : prev));
    } else {
      // Card tapped in bottom sheet -> if in full screen, collapse to half to see map pin
      setMobileSnap((prev) => (prev === "full" ? "half" : prev));
    }
    setTimeout(() => {
      cardRefs.current[job.id]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      mobileCardRefs.current[job.id]?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 120);
  }, [displayJobs, visibleLimit]);

  /* ── User-Triggered Geolocation Request (MAP-006) ── */
  const handleRequestGps = useCallback(() => {
    if (!navigator.geolocation) {
      toast({
        title: "GPS Unsupported",
        description: "Your browser does not support GPS geolocation. Please select an area manually.",
        variant: "destructive",
      });
      setAreaModalOpen(true);
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserPos(coords);
        setSearchCenter(null);
        setGeocodedLabel("Current GPS Location");
        saveLastLocation({
          lat: coords.lat,
          lng: coords.lng,
          label: "Current GPS Location",
          source: "gps",
        });
        isProgrammaticMove.current = true;
        setSearchMode("radius");
        setShowSearchAreaBtn(false);
        setFlyTarget(coords);
        setFlyTrigger((n) => n + 1);
        setSelected(null);
        setIsPermissionDenied(false);
        setLocating(false);
        triggerButtonPulse("gps");
        toast({
          title: "Location Detected! 📍",
          description: "Showing verified jobs near your live GPS position.",
        });
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setIsPermissionDenied(true);
          setAreaModalOpen(true);
          toast({
            title: "Location Permission Denied",
            description: "Location access was denied. Choose your neighbourhood below to explore nearby jobs.",
            variant: "destructive",
          });
        } else {
          toast({
            title: "GPS Position Unavailable",
            description: "Could not detect your exact position. Please pick your neighbourhood from the list.",
            variant: "destructive",
          });
          setAreaModalOpen(true);
        }
      },
      { timeout: 10000, maximumAge: 30000, enableHighAccuracy: true }
    );
  }, [toast]);

  /* ── Area Selected from Modal or Quick Neighbourhood ── */
  const handleSelectArea = useCallback(
    (loc: { lat: number; lng: number; label: string; source: "gps" | "search" | "neighbourhood" | "default" }) => {
      isProgrammaticMove.current = true;
      setSearchMode("radius");
      setSearchCenter({ lat: loc.lat, lng: loc.lng });
      setGeocodedLabel(loc.label);
      setFlyTarget({ lat: loc.lat, lng: loc.lng });
      setFlyTrigger((n) => n + 1);
      setShowSearchAreaBtn(false);
      setSelected(null);
      saveLastLocation({
        lat: loc.lat,
        lng: loc.lng,
        label: loc.label,
        source: loc.source,
      });
      toast({
        title: `Area Selected: ${loc.label}`,
        description: `Now exploring verified jobs within ${radius[0]} km.`,
      });
    },
    [radius, toast]
  );

  /* ── Re-centre on user or request GPS ── */
  const recentre = () => {
    if (userPos) {
      isProgrammaticMove.current = true;
      setSearchMode("radius");
      setSearchCenter(null);
      setGeocodedLabel("Current GPS Location");
      setShowSearchAreaBtn(false);
      setFlyTarget(userPos);
      setFlyTrigger((n) => n + 1);
      setSelected(null);
    } else {
      handleRequestGps();
    }
  };

  /* ── Snap radius to allowed steps ── */
  const handleRadiusChange = (val: number[]) => {
    const v = val[0]!;
    const snapped = RADIUS_STEPS.reduce((prev, curr) =>
      Math.abs(curr - v) < Math.abs(prev - v) ? curr : prev
    );
    isProgrammaticMove.current = true;
    setSearchMode("radius");
    setShowSearchAreaBtn(false);
    setRadius([snapped]);
  };

  /* ── Handle quick apply (APP-005) ── */
  const handleApply = (job: Job, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!user) {
      navigate(`/auth?mode=login&redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    const isSeeker =
      user.activeRole === "seeker" ||
      user.role === "seeker" ||
      user.roles?.includes("seeker");

    if (!isSeeker) {
      toast({
        title: "Job Seeker Role Needed",
        description: "Please sign in with a Job Seeker account to submit applications.",
        variant: "destructive",
      });
      return;
    }
    if (appliedJobIds.has(job.id)) {
      toast({
        title: "Already Applied",
        description: "You have already applied for this position.",
      });
      return;
    }
    setQuickApplyJob({
      id: job.id,
      title: job.title,
      company: job.company,
      category: job.category,
      salary: job.salary,
      type: job.type,
      skills: job.skills,
      resumePolicy: job.resumePolicy,
    });
  };

  /* ── Sync URL parameters (MAP-008 Shareable URLs) ── */
  useEffect(() => {
    if (locating || geocoding) return;
    const sp = new URLSearchParams();
    if (mapLayer !== "businesses") sp.set("tab", mapLayer);
    // Round live GPS coordinates to ~1.1 km in shareable URLs to avoid exposing precise user location.
    const shareCoords = formatShareUrlCoords(effectiveCenter, userPos);
    sp.set("lat", shareCoords.lat);
    sp.set("lng", shareCoords.lng);
    sp.set("r", String(radius[0]));
    if (categoryFilter && categoryFilter !== "all") sp.set("cat", categoryFilter);
    if (typeFilter && typeFilter !== "all") sp.set("type", typeFilter);
    if (search.trim()) sp.set("search", search.trim());
    const newQuery = sp.toString();
    const newUrl = `${window.location.pathname}?${newQuery}`;
    window.history.replaceState(null, "", newUrl);
  }, [
    mapLayer,
    effectiveCenter.lat,
    effectiveCenter.lng,
    radius,
    categoryFilter,
    typeFilter,
    search,
    locating,
    geocoding,
  ]);

  const locationLabel = selectedCity
    ? `${geocodedLabel || selectedCity.name}, ${selectedCity.name}`
    : geocodedLabel || (userPos ? "Live GPS" : "Pune Central");

  const hasAnyFilter = Boolean(
    search.trim() ||
    businessTypeFilter ||
    openNowFilter ||
    hasOfferFilter ||
    selectedCity ||
    categoryFilter !== "all" ||
    typeFilter !== "all" ||
    radius[0] !== 5
  );

  const handleResetAllFilters = useCallback(() => {
    setSearch("");
    setBusinessTypeFilter("");
    setOpenNowFilter(false);
    setHasOfferFilter(false);
    setSelectedCity(null);
    setCategoryFilter("all");
    setTypeFilter("all");
    setRadius([5]);
  }, []);

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden bg-white font-sans select-none">
      {/* ── Top Navigation Header ── */}
      <ExploreHeader
        search={search}
        onSearchChange={setSearch}
        locationLabel={locationLabel}
        onOpenLocationModal={() => setAreaModalOpen(true)}
        onRequestGps={recentre}
        locating={locating}
        hasUserPos={Boolean(userPos)}
        isLoggedIn={Boolean(user)}
      />

      {/* ── Category Navigation Bar ── */}
      <CategoryNavigation
        selectedBusinessType={businessTypeFilter}
        onSelectBusinessType={(slug) => {
          setBusinessTypeFilter(slug);
          if (mapLayer === "jobs" && slug) setMapLayer("businesses");
        }}
      />

      {/* ── Body: Desktop Left Sidebar + Interactive Map ── */}
      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        <div
          className={`hidden md:flex flex-shrink-0 overflow-hidden transition-all duration-300 ease-in-out ${sidebarOpen
              ? "w-[34%] min-w-[340px] max-w-[490px] opacity-100"
              : "w-0 min-w-0 max-w-0 opacity-0 pointer-events-none"
            }`}
        >
          <ExploreSidebar
            activeTab={mapLayer}
            onTabChange={(tab) => {
              setMapLayer(tab);
              setSelected(null);
              setSelectedBusiness(null);
            }}
            businesses={displayedBusinesses}
            jobs={displayJobs}
            loading={loading}
            businessesLoading={businessesLoading}
            error={businessesError}
            onRetry={() => setBusinessRetryCount((n) => n + 1)}
            openNow={openNowFilter}
            onToggleOpenNow={() => setOpenNowFilter((v) => !v)}
            hasOffer={hasOfferFilter}
            onToggleHasOffer={() => setHasOfferFilter((v) => !v)}
            radiusKm={radius[0] ?? 5}
            onRadiusChange={(km) => handleRadiusChange([km])}
            selectedBusinessId={selectedBusiness?._id ?? null}
            selectedJobId={selected}
            savedBusinessIds={savedBusinessIds}
            onToggleSaveBusiness={toggleSaveBusiness}
            onSelectBusiness={selectBusiness}
            onSelectJob={(job) => {
              setSelectedBusiness(null);
              selectJob(job, false);
            }}
            appliedJobIds={appliedJobIds}
            applyingJobId={applyingId}
            onQuickApplyJob={(job) => handleApply(job)}
            formatDistance={formatDistance}
            referenceCenter={effectiveCenter}
            selectedCity={selectedCity}
            enabledCities={enabledCities}
            onSelectCity={(slug) => {
              const city = getCityBySlug(slug);
              if (!city || !city.enabled) {
                setSelectedCity(null);
                return;
              }
              setSelectedCity(city);
              setGeocodedLabel(city.name);
              handleMapCenterChanged(city.lat, city.lng);
              setFlyTarget({ lat: city.lat, lng: city.lng });
              setFlyTrigger((n) => n + 1);
            }}
            searchOnMove={searchOnMove}
            onSearchOnMoveChange={(checked) => {
              setSearchOnMove(checked);
              if (checked && currentBounds) {
                setSearchMode("viewport");
                setShowSearchAreaBtn(false);
                void fetchViewportJobs(currentBounds, true);
              }
            }}
            jobCategory={categoryFilter}
            onJobCategoryChange={setCategoryFilter}
            jobCategories={categories}
            jobType={typeFilter}
            onJobTypeChange={setTypeFilter}
            hasActiveFilters={hasAnyFilter}
            onResetFilters={handleResetAllFilters}
          />
        </div>

        {/* ── Interactive Full Viewport Map ── */}
        <div data-testid="map-container" className="flex-1 relative w-full h-full min-h-0">
          {!online && (
            <div
              data-testid="offline-map-overlay"
              className="absolute top-4 left-4 right-4 z-[400] mx-auto max-w-sm rounded-xl bg-card/95 border border-border/80 p-2.5 shadow-md backdrop-blur-sm flex items-center gap-2 text-xs text-muted-foreground pointer-events-none"
            >
              <WifiOff className="w-4 h-4 text-amber-500 shrink-0" />
              <span>{t("common:offlineMapNotice", "Map needs a connection. Showing saved jobs")}</span>
            </div>
          )}
          {is3DMode ? (
            <Suspense
              fallback={
                <div className="w-full h-full flex items-center justify-center bg-slate-100 text-xs font-semibold text-muted-foreground">
                  Loading 3D map...
                </div>
              }
            >
              <MapLibre3DView
                centerLat={syncedCenter[0]}
                centerLng={syncedCenter[1]}
                zoom={liveZoom}
                flyToLat={flyTarget.lat}
                flyToLng={flyTarget.lng}
                flyTrigger={flyTrigger}
                radiusTrigger={radiusTrigger}
                zoomDelta={zoomDelta}
                selectedPinCenter={selectedPinCenter}
                mapLayer={mapLayer}
                businesses={displayedBusinesses}
                jobs={displayJobs}
                selectedBusinessId={selectedBusiness?._id ?? null}
                selectedJobId={selected}
                onSelectBusiness={selectBusiness}
                onSelectJob={(jobPin) => {
                  setSelectedBusiness(null);
                  const matched = displayJobs.find((j) => j.id === jobPin.id);
                  if (matched) selectJob(matched, false);
                }}
                onViewChange={(lat, lng, zoom) => {
                  handleMapCenterChanged(lat, lng);
                  setLiveZoom(zoom);
                }}
                onFallback2D={() => setIs3DMode(false)}
              />
            </Suspense>
          ) : (
            <MapContainer
              center={syncedCenter}
              zoom={liveZoom}
              zoomControl={false}
              scrollWheelZoom="center"
              className="ethye-pastel-map"
              style={{ width: "100%", height: "100%" }}
              attributionControl={false}
            >
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                maxZoom={19}
              />

              <MapReadyWatcher ready={!loading && displayJobs.length >= 0} />
              <SetViewOnce lat={syncedCenter[0]} lng={syncedCenter[1]} zoom={liveZoom} />
              <FlyToJob lat={flyTarget.lat} lng={flyTarget.lng} zoom={zoomParam ?? 15} trigger={flyTrigger} />
              <InvalidateMapSize trigger={`${mobileSnap}-${sidebarOpen}`} />
              <LeafletZoomBridge zoomDelta={zoomDelta} selectedPinCenter={selectedPinCenter} />
              <MapEventsWatcher
                onCenterMoved={handleMapCenterChanged}
                onViewportChanged={handleViewportChanged}
                onZoomChanged={setLiveZoom}
              />

              <FlyToRadius
                lat={effectiveCenter.lat}
                lng={effectiveCenter.lng}
                zoom={currentZoom}
                trigger={radiusTrigger}
              />

              {/* Radius circle + user marker */}
              {userPos && (
                <>
                  <Circle
                    center={[userPos.lat, userPos.lng]}
                    radius={radius[0] * 1000}
                    pathOptions={{
                      fillColor: "#FAC114",
                      fillOpacity: 0.08,
                      color: "#EAB308",
                      weight: 1.5,
                      dashArray: "6 4",
                    }}
                  />
                  <Marker
                    position={[userPos.lat, userPos.lng]}
                    icon={makeUserIcon()}
                    title="Your current location"
                    alt="Your current location"
                    eventHandlers={{
                      add: (e) => {
                        e.target.getElement()?.setAttribute("aria-label", "Your current location");
                      },
                    }}
                  >
                    <Popup>
                      <div className="p-1 font-sans font-bold text-xs text-slate-900">
                        You are here
                      </div>
                    </Popup>
                  </Marker>
                </>
              )}

              {/* Clustered Job markers */}
              {mapLayer === "jobs" && (
                <ClusteredJobMarkers
                  jobs={displayJobs}
                  selectedId={selected}
                  onSelectJob={(job) => {
                    setSelectedBusiness(null);
                    selectJob(job, false);
                  }}
                  isProgrammaticMove={isProgrammaticMove}
                  makeJobIcon={makeJobIcon}
                  typeLabels={TYPE_LABELS}
                  formatDistance={formatDistance}
                />
              )}

              {/* BIZ-005: Category-icon Business pins & street-level banners */}
              {mapLayer !== "jobs" && (
                <BusinessMapMarkers
                  businesses={displayedBusinesses}
                  zoom={liveZoom}
                  selectedId={selectedBusiness?._id ?? null}
                  onSelectBusiness={selectBusiness}
                />
              )}
            </MapContainer>
          )}

          {/* Desktop Sidebar Slide Toggle */}
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            className={`hidden md:flex items-center justify-center absolute top-1/2 -translate-y-1/2 left-2.5 z-[999] w-11 h-16 rounded-xl text-[#0F172A] pointer-events-auto ${GLASS_SURFACE}`}
          >
            {sidebarOpen ? (
              <ChevronLeft className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </button>

          {/* Top-Center: Search This Area Pill */}
          {truncated && searchMode === "viewport" ? (
            <div className="absolute top-3.5 left-1/2 -translate-x-1/2 z-[999] bg-[#FAC114] text-slate-900 px-4 py-2 rounded-full text-xs font-bold shadow-md flex items-center gap-2 pointer-events-auto">
              <AlertCircle className="w-4 h-4" />
              <span>Showing 2,000 jobs. Zoom in to see all.</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSearchThisArea}
              className={`absolute top-3.5 left-1/2 -translate-x-1/2 z-[999] text-[#0F172A] px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 hover:scale-[1.02] active:scale-95 pointer-events-auto transition-all duration-300 ${GLASS_SURFACE} ${pulseTarget === "area" ? "ethye-pulse-success border-emerald-400/60" : ""}`}
            >
              {pulseTarget === "area" ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : showSearchAreaBtn ? (
                <Compass className="w-3.5 h-3.5 text-[#F5A623]" />
              ) : (
                <Search className="w-3.5 h-3.5 text-[#0F172A]" />
              )}
              <span>{pulseTarget === "area" ? "Area updated" : "Search this area"}</span>
            </button>
          )}

          {/* Top-Right: Clean 2D / 3D Segmented Toggle */}
          {canUse3D && (
            <div
              role="group"
              aria-label="Map dimension mode"
              className={`absolute top-3.5 right-3.5 z-[999] rounded-full p-1 flex items-center gap-0.5 pointer-events-auto ${GLASS_SURFACE}`}
            >
              <button
                type="button"
                aria-pressed={!is3DMode}
                onClick={() => setIs3DMode(false)}
                className={`px-3 py-1 rounded-full text-xs font-extrabold transition-colors ${!is3DMode
                    ? "bg-[#FACC15]/85 text-[#0F172A] shadow-xs"
                    : "text-[#0F172A]/75 hover:bg-white/50"
                  }`}
              >
                2D
              </button>
              <button
                type="button"
                aria-pressed={is3DMode}
                onClick={() => setIs3DMode(true)}
                data-testid="toggle-3d-view"
                className={`px-3 py-1 rounded-full text-xs font-extrabold transition-colors ${is3DMode
                    ? "bg-[#FACC15]/85 text-[#0F172A] shadow-xs"
                    : "text-[#0F172A]/75 hover:bg-white/50"
                  }`}
              >
                3D
              </button>
            </div>
          )}

          {/* Bottom-Right: Separate Glassmorphic GPS + Zoom Controls */}
          <div className="absolute bottom-24 sm:bottom-6 right-3.5 z-[999] flex flex-col items-end gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={handleRequestGps}
              disabled={locating}
              title={userPos ? "Re-centre on live GPS" : "Detect my current location (GPS)"}
              aria-label="Center map on my location"
              className={`h-11 rounded-xl flex items-center justify-center overflow-hidden transition-all duration-300 ${GLASS_SURFACE} ${pulseTarget === "gps"
                  ? "px-3.5 gap-1.5 text-emerald-700 ethye-pulse-success"
                  : `w-11 ${userPos ? "text-[#F5A623]" : "text-[#0F172A]"}`
                }`}
            >
              {locating ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#F5A623]" />
              ) : pulseTarget === "gps" ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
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
                aria-label="Zoom in"
                title="Zoom in"
                className="w-11 h-11 flex items-center justify-center text-[#0F172A] hover:bg-white/70 border-b border-white/40 transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoomDelta((z) => ({ dir: -1, seq: z.seq + 1 }))}
                aria-label="Zoom out"
                title="Zoom out"
                className="w-11 h-11 flex items-center justify-center text-[#0F172A] hover:bg-white/70 transition-colors"
              >
                <Minus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {selectedBusiness && (
            <BusinessPopup
              business={selectedBusiness}
              referenceCenter={effectiveCenter}
              onClose={() => setSelectedBusiness(null)}
            />
          )}

          {/* Floating Selected Job Card (Desktop or Mobile in Peek) */}
          <AnimatePresence>
            {selected && (!isMobile || mobileSnap === "peek") &&
              (() => {
                const job = displayJobs.find((j) => j.id === selected) || (pinnedJob?.id === selected ? pinnedJob : null);
                if (!job) return null;
                const isApplied = appliedJobIds.has(job.id);
                const isApplying = applyingId === job.id;

                return (
                  <motion.div
                    initial={{ opacity: 0, y: 20, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 20, scale: 0.95 }}
                    transition={{ duration: 0.2 }}
                    className="absolute bottom-24 sm:bottom-6 left-1/2 -translate-x-1/2 z-[999] bg-card/95 backdrop-blur-md rounded-2xl shadow-xl border border-border p-4.5 w-[330px] sm:w-[360px] pointer-events-auto"
                  >
                    <button
                      onClick={() => setSelected(null)}
                      className="absolute top-2.5 right-2.5 w-9 h-9 rounded-full bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors"
                      title="Close"
                      aria-label="Close job preview"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    <div className="flex items-start gap-3">
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary/25 to-primary/10 border border-primary/25 text-primary flex items-center justify-center text-xs font-black flex-shrink-0 shadow-2xs">
                        {job.logo}
                      </div>
                      <div className="min-w-0 flex-1 pr-4">
                        <p className="text-sm font-bold text-foreground truncate">{job.title}</p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <p className="text-xs text-muted-foreground truncate">{job.company}</p>
                          <span className="inline-flex items-center text-[10px] text-primary font-bold bg-primary/10 border border-primary/20 px-1.5 py-0.2 rounded-md">
                            <ShieldCheck className="w-3 h-3 mr-0.5 text-primary" />
                            Verified
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                          {job.salary && (
                            <span className="text-xs font-bold text-foreground bg-secondary/80 border border-border/70 px-2 py-0.5 rounded-md flex items-center shadow-2xs">
                              {job.salary}
                            </span>
                          )}
                          {job.distanceM > 0 && (
                            <span className="text-xs text-muted-foreground font-medium flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-primary" />
                              {formatDistance(job.distanceM)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mt-3.5 pt-3 border-t border-border/50">
                      <Button
                        size="sm"
                        disabled={isApplied || isApplying}
                        onClick={(e) => handleApply(job, e)}
                        className={`flex-1 h-11 text-xs font-bold rounded-xl transition-all shadow-xs ${isApplied
                          ? "bg-emerald-600 hover:bg-emerald-600 text-white cursor-default ethye-pulse-success"
                          : "active:scale-95"
                          }`}
                      >
                        {isApplying ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
                        ) : isApplied ? (
                          <span className="flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> Applied
                          </span>
                        ) : (
                          "Quick Apply"
                        )}
                      </Button>
                      <Link
                        href={`/jobs/${job.id}`}
                        className="px-4 h-11 rounded-xl bg-secondary hover:bg-secondary/80 text-xs font-bold text-foreground hover:text-primary flex items-center justify-center border border-border/50 transition-colors flex-shrink-0"
                      >
                        Details
                      </Link>
                    </div>
                  </motion.div>
                );
              })()}
          </AnimatePresence>
        </div>
      </div>

      {/* ── Mobile 3-Snap Bottom Sheet (MAP-004) ── */}
      <motion.aside
        aria-label="Nearby jobs bottom sheet"
        data-testid="bottom-sheet"
        data-state={mobileSnap === "peek" ? "collapsed" : mobileSnap === "half" ? "half" : "full"}
        className="md:hidden fixed inset-x-0 bottom-0 z-[1000] bg-card rounded-t-3xl shadow-[0_-12px_35px_rgba(0,0,0,0.15)] border-t border-border flex flex-col overflow-hidden will-change-[height]"
        initial={false}
        animate={{
          height:
            mobileSnap === "peek"
              ? 76
              : mobileSnap === "half"
                ? "54vh"
                : "calc(100vh - 110px)",
        }}
        transition={{ type: "spring", damping: 28, stiffness: 280 }}
      >
        {/* Drag Handle & Peek Bar */}
        <div
          className="w-full pt-2.5 pb-2 px-4 cursor-grab active:cursor-grabbing select-none border-b border-border/40 flex-shrink-0 bg-card"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onClick={() => {
            if (mobileSnap === "peek") setMobileSnap("half");
          }}
        >
          <div className="w-10 h-1.5 bg-muted-foreground/30 rounded-full mx-auto mb-2" />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-bold text-foreground">
                {loading ? (
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" /> {t("common:loading")}
                  </span>
                ) : (
                  <span className="text-foreground">
                    {t("map:jobsFound", { count: displayJobs.length })}
                  </span>
                )}
              </span>
            </div>

            <div className="flex items-center gap-1">
              {mobileSnap === "peek" && (
                <Button
                  variant="ghost"
                  size="sm"
                  data-testid="bottom-sheet-snap-half"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMobileSnap("half");
                  }}
                  className="h-7 text-xs font-bold px-2.5 text-primary hover:bg-primary/10 gap-1 rounded-lg"
                >
                  {t("common:viewDetails")}
                  <ChevronUp className="w-3.5 h-3.5" />
                </Button>
              )}
              {mobileSnap === "half" && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setMobileSnap("peek");
                    }}
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary"
                    title="Collapse to peek"
                    aria-label="Collapse to peek"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setMobileSnap("full");
                    }}
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary"
                    title="Expand to full screen"
                    aria-label="Expand to full screen"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                </div>
              )}
              {mobileSnap === "full" && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setMobileSnap("half");
                  }}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary"
                  title="Half view"
                  aria-label="Half view"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Quick controls, Tabs & Filters inside mobile sheet when half / full */}
        {mobileSnap !== "peek" && (
          <div className="px-3.5 py-2.5 bg-white border-b border-slate-200 flex-shrink-0 space-y-2.5">
            <ExploreTabs
              activeTab={mapLayer}
              onTabChange={(tab) => {
                setMapLayer(tab);
                setSelected(null);
                setSelectedBusiness(null);
              }}
            />
            <FilterChips
              activeTab={mapLayer}
              openNow={openNowFilter}
              onToggleOpenNow={() => setOpenNowFilter((v) => !v)}
              hasOffer={hasOfferFilter}
              onToggleHasOffer={() => setHasOfferFilter((v) => !v)}
              radiusKm={radius[0] ?? 5}
              onQuickRadius5Km={() => handleRadiusChange([radius[0] === 5 ? 10 : 5])}
              onOpenAdvancedFilters={() => setAreaModalOpen(true)}
              hasActiveAdvancedFilters={radius[0] !== 5 || categoryFilter !== "all"}
              jobCategories={categories}
              jobCategory={categoryFilter}
              onJobCategoryChange={setCategoryFilter}
            />
          </div>
        )}

        {/* Mobile Bottom Sheet Cards */}
        <div
          role="region"
          aria-label="Explore results"
          tabIndex={0}
          className="flex-1 overflow-y-auto p-3 space-y-3 pb-20 overscroll-contain bg-slate-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
        >
          {!online && (
            <div
              data-testid="saved-results-timestamp-mobile"
              className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium flex items-center gap-1.5"
            >
              <Clock className="w-3.5 h-3.5 shrink-0 text-amber-600" />
              <span>{savedResultsAgeText}</span>
            </div>
          )}

          {(mapLayer === "jobs" ? loading : businessesLoading) ? (
            <div className="py-12 text-center text-slate-500">
              <Loader2 className="w-7 h-7 mx-auto mb-2 animate-spin text-[#EAB308]" />
              <p className="text-xs font-semibold text-slate-800">{t("common:loading")}</p>
            </div>
          ) : mapLayer === "businesses" ? (
            displayedBusinesses.length === 0 ? (
              <div className="py-12 text-center text-slate-500 px-4">
                <p className="text-xs font-bold text-slate-900">No businesses found nearby</p>
              </div>
            ) : (
              displayedBusinesses.slice(0, 20).map((biz) => (
                <BusinessCard
                  key={`mob-biz-${biz._id}`}
                  business={biz}
                  isSelected={selectedBusiness?._id === biz._id}
                  isSaved={savedBusinessIds.has(biz._id)}
                  referenceCenter={effectiveCenter}
                  onSelect={(b) => {
                    selectBusiness(b);
                    setMobileSnap("peek");
                  }}
                  onToggleSave={toggleSaveBusiness}
                />
              ))
            )
          ) : mapLayer === "offers" ? (
            displayedBusinesses.length === 0 ? (
              <div className="py-12 text-center text-slate-500 px-4">
                <p className="text-xs font-bold text-slate-900">No active offers nearby</p>
              </div>
            ) : (
              displayedBusinesses.slice(0, 20).map((biz) => (
                <OfferCard
                  key={`mob-offer-${biz._id}`}
                  business={biz}
                  isSelected={selectedBusiness?._id === biz._id}
                  referenceCenter={effectiveCenter}
                  onSelect={(b) => {
                    selectBusiness(b);
                    setMobileSnap("peek");
                  }}
                />
              ))
            )
          ) : displayJobs.length === 0 ? (
            <div className="py-12 text-center text-slate-500 px-4">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-[#EAB308] flex items-center justify-center mx-auto mb-2.5">
                <Briefcase className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-slate-900">{t("map:noJobsTitle")}</p>
              <p className="text-[11px] mt-1 text-slate-500">{t("map:noJobsSubtitle")}</p>
            </div>
          ) : (
            <>
              {visibleJobs.map((job) => (
                <JobCard
                  key={`mobile-${job.id}`}
                  job={job}
                  isSelected={selected === job.id}
                  isApplied={appliedJobIds.has(job.id)}
                  isApplying={applyingId === job.id}
                  formatDistance={formatDistance}
                  onSelect={(j) => selectJob(j, true)}
                  onQuickApply={(j) => handleApply(j)}
                />
              ))}

              {displayJobs.length > visibleJobs.length && (
                <div className="pt-2 pb-4 text-center">
                  <button
                    onClick={() => setVisibleLimit((prev) => prev + 10)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-slate-200 text-xs font-bold text-slate-800 shadow-xs"
                  >
                    <span>Show More Jobs (+{displayJobs.length - visibleJobs.length})</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </motion.aside>

      {/* ── Area Search & Neighbourhood Fallback Modal (MAP-006) ── */}
      <AreaSearchModal
        open={areaModalOpen}
        onOpenChange={setAreaModalOpen}
        onSelectLocation={handleSelectArea}
        currentLabel={geocodedLabel || (userPos ? "Current GPS Location" : "Pune Central")}
        isPermissionDenied={isPermissionDenied}
        onRequestGps={handleRequestGps}
        isLocatingGps={locating}
      />

      {/* ── 1-Tap Quick Apply Modal with Profile Snapshot (APP-005) ── */}
      <QuickApplyModal
        isOpen={Boolean(quickApplyJob)}
        onClose={() => setQuickApplyJob(null)}
        job={quickApplyJob}
        onSuccess={(appliedJobId) => {
          setAppliedJobIds((prev) => new Set(prev).add(appliedJobId));
        }}
      />
    </div>
  );
}
