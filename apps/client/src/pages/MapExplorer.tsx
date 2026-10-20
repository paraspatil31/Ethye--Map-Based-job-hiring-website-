import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useLocation, useSearch, Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  MapPin, Search, Briefcase, ArrowLeft, SlidersHorizontal,
  Clock, IndianRupee, ChevronRight, ChevronUp, ChevronDown, X,
  Navigation2, Navigation, Loader2, Building2, Check, Share2, Compass,
  ShieldCheck, Sparkles, AlertCircle, AlertTriangle, FileText,
  WifiOff,
} from "lucide-react";
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { getUser } from "@/lib/api";
import { jobsApi, type Job as ApiJob, type CategoryCount, formatJobSalary } from "@/api/jobs";
import { applicationsApi } from "@/api/applications";
import { geoApi } from "@/api/geo";
import { useToast } from "@/hooks/use-toast";
import { ClusteredJobMarkers } from "@/components/ClusteredJobMarkers";
import { type ViewportBounds, formatBoundsParam } from "@/hooks/useViewportSearch";
import { RoleSwitcherDropdown } from "@/components/RoleSwitcherDropdown";
import { AreaSearchModal } from "@/components/AreaSearchModal";
import { QuickApplyModal, type QuickApplyJob } from "@/components/QuickApplyModal";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useTranslation } from "react-i18next";
import { categoryLabel } from "@/lib/categories";
import { formatDistanceMeters } from "@/lib/format";
import {
  getLastLocation,
  saveLastLocation,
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
  const size = selected ? 44 : 36;
  const anchor = selected ? 22 : 18;
  return L.divIcon({
    className: "",
    iconSize: [size, Math.round((size * 44) / 36)],
    iconAnchor: [anchor, Math.round((size * 44) / 36)],
    popupAnchor: [0, -Math.round((size * 44) / 36)],
    html: `
      <div style="width:${size}px;height:${Math.round(
      (size * 44) / 36
    )}px;filter:drop-shadow(0 ${selected ? 6 : 4}px ${
      selected ? 12 : 8
    }px rgba(0,0,0,${selected ? 0.35 : 0.22}));transition:all 0.2s">
        <svg viewBox="0 0 36 44" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%">
          <path d="M18 0C8.059 0 0 8.059 0 18c0 12.255 16.2 24.98 17.135 25.708a1.5 1.5 0 001.73 0C19.8 42.98 36 30.255 36 18 36 8.059 27.941 0 18 0z" fill="${color}"/>
          <circle cx="18" cy="18" r="11" fill="white" opacity="0.95"/>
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

function FlyToJob({ lat, lng, trigger }: { lat: number; lng: number; trigger: number }) {
  const map = useMap();
  useEffect(() => {
    if (trigger > 0) map.flyTo([lat, lng], 15, { animate: true, duration: 0.8 });
  }, [trigger, lat, lng, map]);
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
}: {
  onCenterMoved: (lat: number, lng: number) => void;
  onViewportChanged: (bounds: ViewportBounds) => void;
}) {
  const map = useMap();
  useEffect(() => {
    const handleMove = () => {
      const c = map.getCenter();
      onCenterMoved(c.lat, c.lng);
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
  }, [map, onCenterMoved, onViewportChanged]);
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
  const [flyTrigger, setFlyTrigger] = useState(0);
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
        .catch(() => {});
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
          () => {},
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
      setRadiusTrigger((n) => n + 1);
    }
  }, [radius]);

  const mapCenter: [number, number] = [effectiveCenter.lat, effectiveCenter.lng];
  const currentZoom = radiusToZoom(radius[0]);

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
        description: "Please switch to Job Seeker mode to submit applications.",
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
    sp.set("lat", effectiveCenter.lat.toFixed(4));
    sp.set("lng", effectiveCenter.lng.toFixed(4));
    sp.set("r", String(radius[0]));
    if (categoryFilter && categoryFilter !== "all") sp.set("cat", categoryFilter);
    if (typeFilter && typeFilter !== "all") sp.set("type", typeFilter);
    if (search.trim()) sp.set("search", search.trim());
    const newQuery = sp.toString();
    const newUrl = `${window.location.pathname}?${newQuery}`;
    window.history.replaceState(null, "", newUrl);
  }, [
    effectiveCenter.lat,
    effectiveCenter.lng,
    radius,
    categoryFilter,
    typeFilter,
    search,
    locating,
    geocoding,
  ]);

  const handleShareMap = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      toast({
        title: "Map View Link Copied! 📍",
        description: "Shared link includes your exact location pin, radius, and active filters.",
      });
    }
  };

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden bg-background font-sans select-none">
      {/* ── Top Header & Filter Bar ── */}
      <header className="flex-shrink-0 bg-card/95 backdrop-blur-md border-b border-border shadow-2xs z-[1000] relative">
        <div className="px-3 sm:px-5 h-14 flex items-center gap-2.5 sm:gap-3.5">
          <button
            onClick={() => navigate("/")}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-secondary hover:bg-secondary/80 flex items-center justify-center text-muted-foreground hover:text-foreground flex-shrink-0 transition-colors"
            title="Back to home"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <Link href="/" className="flex items-center gap-2 flex-shrink-0 mr-1 group">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center shadow-2xs group-hover:scale-105 transition-transform">
              <MapPin className="w-4 h-4" strokeWidth={2.5} />
            </div>
            <div className="hidden sm:flex flex-col">
              <span className="font-extrabold text-sm tracking-tight text-foreground leading-none">
                JobNearby
              </span>
              <span className="text-[10px] font-bold text-primary uppercase tracking-wider mt-0.5">
                Explorer
              </span>
            </div>
          </Link>

          {/* Search bar */}
          <div className="flex-1 relative min-w-0">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("map:searchPlaceholder")}
              className="pl-9.5 pr-8 h-9 sm:h-10 rounded-xl bg-secondary border-transparent shadow-none focus-visible:bg-card focus-visible:border-border focus-visible:ring-1 focus-visible:ring-primary/40 text-xs sm:text-sm font-medium transition-all"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                title={t("common:clearAll")}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Area Selector Button (MAP-006) */}
          <button
            onClick={() => setAreaModalOpen(true)}
            title="Select neighbourhood or search area"
            data-testid="area-selector-btn"
            className="hidden sm:flex h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl bg-secondary hover:bg-secondary/80 items-center gap-1.5 text-xs font-bold text-foreground transition-colors flex-shrink-0 max-w-[130px] sm:max-w-[190px] border border-border/40 hover:border-border"
          >
            <MapPin className="w-3.5 h-3.5 text-primary flex-shrink-0" />
            <span className="truncate">
              {geocodedLabel || (userPos ? t("map:useMyLocation") : "Pune Central")}
            </span>
          </button>

          {/* Locate me (MAP-006: User-triggered GPS) */}
          <button
            onClick={recentre}
            title={userPos ? "Re-centre on live GPS location" : t("map:useMyLocation")}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-all flex-shrink-0 ${
              userPos
                ? "bg-primary/15 text-primary hover:bg-primary/25 shadow-2xs"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            {locating ? (
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
            ) : (
              <Navigation className="w-4 h-4" />
            )}
          </button>

          {/* Share view (MAP-008) */}
          <button
            onClick={handleShareMap}
            title={t("common:share")}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-secondary hover:bg-secondary/80 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors flex-shrink-0"
          >
            <Share2 className="w-4 h-4" />
          </button>

          {/* Language Switcher (I18N-001) */}
          <LanguageSwitcher className="flex-shrink-0" />

          {user && (
            <div className="flex-shrink-0">
              <RoleSwitcherDropdown />
            </div>
          )}
        </div>

        {/* ── Horizontally Scrolling Filter Chips (MAP-004) ── */}
        <div className="px-3 sm:px-5 pb-2.5 flex items-center gap-2 overflow-x-auto scrollbar-none flex-nowrap">
          {/* Category All chip */}
          <button
            onClick={() => setCategoryFilter("all")}
            className={`flex-shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
              categoryFilter === "all"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "bg-secondary text-muted-foreground hover:bg-secondary/80"
            }`}
          >
            {t("categories:all")} ({totalJobs})
          </button>

          {/* Dynamic category pills */}
          {categories.map((cat) => {
            const color = categoryColor(cat.name);
            const isActive = categoryFilter === cat.name;
            return (
              <button
                key={cat.name}
                onClick={() => setCategoryFilter(isActive ? "all" : cat.name)}
                className={`flex-shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 border ${
                  isActive
                    ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                    : "bg-secondary text-muted-foreground hover:bg-secondary/80 hover:text-foreground border-transparent"
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: isActive ? "currentColor" : color }}
                />
                {categoryLabel(cat.name, t)} ({cat.count})
              </button>
            );
          })}

          <div className="h-4 w-px bg-border mx-1 flex-shrink-0" />

          {/* Job Type filter pills */}
          {["all", "full-time", "part-time", "contract", "freelance", "daily-wage"].map((tp) => (
            <button
              key={tp}
              onClick={() => setTypeFilter(tp)}
              className={`flex-shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                typeFilter === tp
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "bg-secondary text-muted-foreground hover:bg-secondary/80 hover:text-foreground"
              }`}
            >
              {tp === "all"
                ? t("categories:all")
                : t(`jobs:${tp === "full-time" ? "fullTime" : tp === "part-time" ? "partTime" : tp === "contract" ? "contract" : tp}`, { defaultValue: TYPE_LABELS[tp] ?? tp })}
            </button>
          ))}

          {/* Mobile Quick Radius chips */}
          <div className="h-4 w-px bg-border mx-1 flex-shrink-0 md:hidden" />
          <div className="flex items-center gap-1.5 md:hidden flex-shrink-0">
            {RADIUS_STEPS.slice(0, 5).map((r) => (
              <button
                key={`mob-rad-${r}`}
                onClick={() => setRadius([r])}
                className={`flex-shrink-0 px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all ${
                  radius[0] === r
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "bg-secondary text-muted-foreground hover:bg-secondary/80"
                }`}
              >
                {t("map:radiusKm", { radius: r })}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* ── Body: Desktop Left Sidebar + Interactive Map ── */}
      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        {/* ── Desktop Left Panel (hidden on mobile < 768px) ── */}
        <aside className="hidden md:flex w-[390px] xl:w-[420px] flex-shrink-0 flex-col bg-card border-r border-border z-10 overflow-hidden">
          {/* Radius controls card */}
          <div className="p-3.5 bg-card border-b border-border shadow-2xs">
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-foreground">
                <div className="w-6 h-6 rounded-md bg-primary/15 text-primary flex items-center justify-center">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </div>
                Search Radius
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/25 font-extrabold text-xs">
                {radius[0]} km
              </span>
            </div>

            {/* Quick-tap Km chips (MAP-003) */}
            <div className="grid grid-cols-6 gap-1 mb-3">
              {RADIUS_STEPS.map((r) => (
                <button
                  key={r}
                  onClick={() => setRadius([r])}
                  className={`py-1 rounded-lg text-[11px] font-bold transition-all text-center ${
                    radius[0] === r
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "bg-secondary text-muted-foreground hover:bg-secondary/80"
                  }`}
                >
                  {r}k
                </button>
              ))}
            </div>

            <Slider
              min={1}
              max={50}
              step={1}
              value={radius}
              onValueChange={handleRadiusChange}
              className="mb-1.5"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground font-medium px-0.5">
              <span>1 km</span>
              <span>10 km</span>
              <span>25 km</span>
              <span>50 km</span>
            </div>
          </div>

          {/* Location status & Area switch card (MAP-006) */}
          <div className="p-3 bg-secondary/30 border-b border-border space-y-2">
            {isPermissionDenied && (
              <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 text-[11px] flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate font-semibold">Location access denied</span>
                </div>
                <button
                  onClick={() => setAreaModalOpen(true)}
                  className="font-bold underline flex-shrink-0 hover:text-amber-700 dark:hover:text-amber-300"
                >
                  Choose Area
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 text-xs">
                {geocoding ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-primary flex-shrink-0" />
                    <span className="truncate text-muted-foreground">Finding "{locationParam}"…</span>
                  </>
                ) : locating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-primary flex-shrink-0" />
                    <span className="truncate text-muted-foreground">Detecting GPS location…</span>
                  </>
                ) : userPos ? (
                  <>
                    <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="font-bold text-foreground text-xs truncate">Live GPS Active</p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {userPos.lat.toFixed(3)}, {userPos.lng.toFixed(3)}
                      </p>
                    </div>
                  </>
                ) : geocodedLabel ? (
                  <>
                    <MapPin className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="font-bold text-foreground text-xs truncate">{geocodedLabel}</p>
                      <p className="text-[10px] text-muted-foreground">Selected locality</p>
                    </div>
                  </>
                ) : (
                  <>
                    <MapPin className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="font-bold text-foreground text-xs truncate">Pune Central</p>
                      <p className="text-[10px] text-muted-foreground">Default area</p>
                    </div>
                  </>
                )}
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setAreaModalOpen(true)}
                  className="h-7 px-2.5 rounded-lg text-[11px] font-bold border-border/80 hover:bg-secondary"
                >
                  Change Area
                </Button>
                <Button
                  size="sm"
                  variant={userPos ? "secondary" : "default"}
                  onClick={handleRequestGps}
                  disabled={locating}
                  title="Detect GPS location"
                  className="h-7 w-7 p-0 rounded-lg"
                >
                  {locating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Navigation className="w-3.5 h-3.5" />
                  )}
                </Button>
              </div>
            </div>
          </div>

          {/* Count bar */}
          <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-border bg-card">
            <p className="text-xs font-bold text-foreground flex items-center gap-2">
              <Building2 className="w-4 h-4 text-primary" />
              <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary text-xs font-black">
                {loading ? (
                  <Loader2 className="w-3 h-3 animate-spin inline" />
                ) : displayJobs.length > visibleJobs.length ? (
                  `${visibleJobs.length} of ${displayJobs.length}`
                ) : (
                  displayJobs.length
                )}
              </span>
              <span className="text-muted-foreground font-normal">opportunities available</span>
            </p>
            {(search || typeFilter !== "all" || categoryFilter !== "all") && (
              <button
                onClick={() => {
                  setSearch("");
                  setTypeFilter("all");
                  setCategoryFilter("all");
                }}
                className="text-xs text-primary font-bold hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>

          {/* Job list on desktop */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-secondary/20">
            {!online && (
              <div
                data-testid="saved-results-timestamp"
                className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-400 font-medium flex items-center gap-2"
              >
                <Clock className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>{savedResultsAgeText}</span>
              </div>
            )}
            {loading ? (
              <div className="py-20 text-center text-muted-foreground">
                <Loader2 className="w-8 h-8 mx-auto mb-3 animate-spin text-primary opacity-60" />
                <p className="text-sm font-semibold text-foreground">{t("common:loading")}</p>
              </div>
            ) : displayJobs.length === 0 ? (
              <div className="py-20 text-center text-muted-foreground px-4">
                <div className="w-12 h-12 rounded-2xl bg-primary/15 text-primary flex items-center justify-center mx-auto mb-3">
                  <Briefcase className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-foreground">
                  {t("map:noJobsTitle")}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {t("map:noJobsSubtitle")}
                </p>
                {totalJobs > 0 && (
                  <button
                    onClick={() => {
                      setSearch("");
                      setTypeFilter("all");
                      setCategoryFilter("all");
                    }}
                    className="mt-3 text-xs text-primary font-bold hover:underline"
                  >
                    {t("common:clearAll")}
                  </button>
                )}
              </div>
            ) : (
              <>
                {visibleJobs.map((job) => {
                  const isSelected = selected === job.id;
                  const isApplied = appliedJobIds.has(job.id);
                  const isApplying = applyingId === job.id;

                  return (
                    <div
                      key={job.id}
                      data-testid="job-card"
                      ref={(el) => {
                        cardRefs.current[job.id] = el;
                      }}
                      onClick={() => selectJob(job, false)}
                      className={`rounded-2xl p-4 transition-all duration-200 cursor-pointer relative group border flex flex-col justify-between ${
                        isSelected
                          ? "bg-card border-primary ring-2 ring-primary/25 shadow-xs"
                          : "bg-card border-border/70 hover:border-primary/40 hover:shadow-xs shadow-2xs"
                      }`}
                    >
                      <div>
                        {/* Top row: Avatar + Title + Verified Badge + Chevron */}
                        <div className="flex items-start gap-3">
                          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary/25 to-primary/10 border border-primary/25 text-primary flex items-center justify-center text-xs font-black flex-shrink-0 shadow-2xs mt-0.5">
                            {job.logo}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-1">
                              <h3 className="text-sm font-bold text-foreground group-hover:text-primary transition-colors leading-snug line-clamp-1">
                                {job.title}
                              </h3>
                              <ChevronRight
                                className={`w-4 h-4 flex-shrink-0 mt-0.5 transition-transform duration-200 ${
                                  isSelected ? "text-primary translate-x-0.5" : "text-muted-foreground/40 group-hover:text-muted-foreground"
                                }`}
                              />
                            </div>

                            <div className="flex items-center gap-1.5 mt-0.5">
                              <p className="text-xs font-medium text-muted-foreground truncate">{job.company}</p>
                              <span className="inline-flex items-center text-[10px] text-primary font-bold bg-primary/10 border border-primary/20 px-1.5 py-0.2 rounded-md" title="Verified Employer">
                                <ShieldCheck className="w-3 h-3 mr-0.5 text-primary" />
                                {t("common:verified")}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Metadata Badges: Salary, Type, Distance, Category */}
                        <div className="flex items-center gap-1.5 mt-3 flex-wrap">
                          {job.salary && (
                            <span className="flex items-center gap-0.5 text-xs font-bold text-foreground bg-secondary/80 border border-border/70 px-2 py-0.5 rounded-lg shadow-2xs">
                              <IndianRupee className="w-3 h-3 text-primary flex-shrink-0" />
                              {job.salary.replace(/^₹\s*/, "")}
                            </span>
                          )}

                          <span
                            className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold ${
                              TYPE_COLORS[job.type] ?? "bg-secondary text-secondary-foreground"
                            }`}
                          >
                            {TYPE_LABELS[job.type] ?? job.type}
                          </span>

                          {job.distanceM > 0 && (
                            <span className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground bg-secondary px-2 py-0.5 rounded-lg">
                              <MapPin className="w-3 h-3 text-primary" />
                              {formatDistanceMeters(job.distanceM, i18n.language)}
                            </span>
                          )}

                          {job.category && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
                              {categoryLabel(job.category, t)}
                            </span>
                          )}

                          {job.resumePolicy === "required" && (
                            <span className="flex items-center gap-1 text-[10px] font-bold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 px-2 py-0.5 rounded-md">
                              <FileText className="w-3 h-3" /> CV Required
                            </span>
                          )}
                        </div>

                        {/* Secondary info: Skills & Posted time in a single tidy row */}
                        <div className="flex items-center justify-between gap-2 mt-2.5">
                          <div className="flex items-center gap-1 overflow-hidden flex-wrap">
                            {job.skills.slice(0, 2).map((s) => (
                              <span
                                key={s}
                                className="px-1.5 py-0.5 bg-secondary text-muted-foreground rounded text-[10px] font-medium truncate max-w-[95px]"
                              >
                                {s}
                              </span>
                            ))}
                          </div>

                          <span className="text-[10px] text-muted-foreground font-medium flex items-center gap-1 flex-shrink-0 ml-auto">
                            <Clock className="w-3 h-3" />
                            {job.posted}
                          </span>
                        </div>
                      </div>

                      {/* Quick Action Buttons - razor-sharp alignment and matching heights */}
                      <div className="mt-3.5 pt-2.5 border-t border-border/50 flex items-center gap-2 w-full">
                        <Button
                          size="sm"
                          disabled={isApplied || isApplying}
                          onClick={(e) => handleApply(job, e)}
                          className={`flex-1 h-9 text-xs font-bold rounded-xl transition-all shadow-xs ${
                            isApplied
                              ? "bg-emerald-600 hover:bg-emerald-600 text-white cursor-default"
                              : ""
                          }`}
                        >
                          {isApplying ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
                          ) : isApplied ? (
                            <span className="flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" /> {t("common:applied")}
                            </span>
                          ) : (
                            t("quickApply:title")
                          )}
                        </Button>
                        <Link
                          href={`/jobs/${job.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="px-4 h-9 rounded-xl bg-secondary hover:bg-secondary/80 text-xs font-bold text-foreground hover:text-primary flex items-center justify-center border border-border/50 transition-colors flex-shrink-0"
                        >
                          {t("common:viewDetails")}
                        </Link>
                      </div>
                    </div>
                  );
                })}

                {/* Progressive Load More button */}
                {displayJobs.length > visibleJobs.length && (
                  <div className="pt-2 pb-3 text-center">
                    <button
                      onClick={() => setVisibleLimit((prev) => prev + 10)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-card hover:bg-secondary border border-border/80 text-xs font-bold text-foreground shadow-xs transition-all hover:border-primary/50 active:scale-95 group"
                    >
                      <span>Show More Jobs</span>
                      <span className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-black">
                        +{displayJobs.length - visibleJobs.length} more
                      </span>
                      <ChevronDown className="w-3.5 h-3.5 text-muted-foreground group-hover:translate-y-0.5 transition-transform" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </aside>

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
          <MapContainer
            center={mapCenter}
            zoom={currentZoom}
            zoomControl={!isMobile}
            scrollWheelZoom={true}
            style={{ width: "100%", height: "100%" }}
            attributionControl={false}
          >
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              maxZoom={19}
            />

            <MapReadyWatcher ready={!loading && displayJobs.length >= 0} />
            <SetViewOnce lat={mapCenter[0]} lng={mapCenter[1]} zoom={currentZoom} />
            <FlyToJob lat={flyTarget.lat} lng={flyTarget.lng} trigger={flyTrigger} />
            <InvalidateMapSize trigger={mobileSnap} />
            <MapEventsWatcher
              onCenterMoved={handleMapCenterChanged}
              onViewportChanged={handleViewportChanged}
            />

            {userPos && (
              <FlyToRadius
                lat={userPos.lat}
                lng={userPos.lng}
                zoom={currentZoom}
                trigger={radiusTrigger}
              />
            )}

            {/* Radius circle + user marker */}
            {userPos && (
              <>
                <Circle
                  center={[userPos.lat, userPos.lng]}
                  radius={radius[0] * 1000}
                  pathOptions={{
                    fillColor: "#f59e0b",
                    fillOpacity: 0.07,
                    color: "#f59e0b",
                    weight: 1.5,
                    dashArray: "6 4",
                  }}
                />
                <Marker position={[userPos.lat, userPos.lng]} icon={makeUserIcon()}>
                  <Popup>
                    <div className="p-1 font-sans font-bold text-xs text-foreground">
                      📍 You are here
                    </div>
                  </Popup>
                </Marker>
              </>
            )}

            {/* Clustered Job markers */}
            <ClusteredJobMarkers
              jobs={displayJobs}
              selectedId={selected}
              onSelectJob={(job) => selectJob(job, false)}
              isProgrammaticMove={isProgrammaticMove}
              makeJobIcon={makeJobIcon}
              typeLabels={TYPE_LABELS}
              formatDistance={formatDistance}
            />
          </MapContainer>

          {/* Truncation notification banner */}
          {truncated && searchMode === "viewport" && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[999] bg-amber-500/95 text-white backdrop-blur-md px-4 py-2 rounded-full text-xs font-bold shadow-md flex items-center gap-2 pointer-events-auto">
              <AlertCircle className="w-4 h-4 text-white" />
              <span>Showing 2,000 jobs. Zoom in to see all jobs in this area.</span>
            </div>
          )}

          {/* Floating "Search this area" button */}
          {showSearchAreaBtn && !searchOnMove && !truncated && (
            <button
              onClick={handleSearchThisArea}
              className="absolute top-4 left-1/2 -translate-x-1/2 z-[999] bg-card/95 backdrop-blur-md hover:bg-card text-foreground border border-border shadow-md hover:border-primary/50 px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 transition-all hover:scale-105 active:scale-95 group pointer-events-auto"
            >
              <Compass className="w-4 h-4 text-primary group-hover:rotate-45 transition-transform duration-300" />
              <span>Search this area</span>
            </button>
          )}

          {/* "Search as I move the map" Toggle */}
          <div className="absolute top-4 right-4 z-[999] bg-card/95 backdrop-blur-md border border-border shadow-md rounded-2xl px-3 py-1.5 flex items-center gap-2 pointer-events-auto">
            <Switch
              id="search-on-move"
              checked={searchOnMove}
              onCheckedChange={(checked) => {
                setSearchOnMove(checked);
                if (checked && currentBounds) {
                  setSearchMode("viewport");
                  setShowSearchAreaBtn(false);
                  void fetchViewportJobs(currentBounds, true);
                }
              }}
            />
            <label htmlFor="search-on-move" className="text-xs font-bold text-foreground cursor-pointer select-none">
              Search as map moves
            </label>
          </div>

          {/* Floating Map Controls Group (MAP-006: GPS & Area Buttons) */}
          <div className="absolute top-16 right-4 z-[999] flex flex-col gap-2 pointer-events-auto">
            {/* Locate Me (GPS) Floating Button */}
            <button
              onClick={handleRequestGps}
              disabled={locating}
              title={userPos ? "Re-centre on live GPS" : "Detect my current location (GPS)"}
              className={`w-10 h-10 rounded-2xl bg-card/95 backdrop-blur-md border shadow-md flex items-center justify-center transition-all hover:scale-105 active:scale-95 ${
                userPos
                  ? "border-primary/50 text-primary shadow-primary/10"
                  : "border-border text-foreground hover:text-primary"
              }`}
            >
              {locating ? (
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
              ) : (
                <Navigation className={`w-4 h-4 ${userPos ? "fill-primary/20" : ""}`} />
              )}
            </button>

            {/* Choose Area Floating Button */}
            <button
              onClick={() => setAreaModalOpen(true)}
              title="Select neighbourhood or search area"
              data-testid="map-choose-area-btn"
              className="w-10 h-10 rounded-2xl bg-card/95 backdrop-blur-md border border-border shadow-md flex items-center justify-center text-foreground hover:text-primary transition-all hover:scale-105 active:scale-95"
            >
              <MapPin className="w-4 h-4" />
            </button>
          </div>

          {/* Map attribution */}
          <div className="absolute bottom-2 right-2 z-[999] text-[10px] text-muted-foreground/60 bg-card/80 rounded px-1.5 py-0.5 pointer-events-none">
            © OpenStreetMap contributors
          </div>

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
                      className="absolute top-3 right-3 w-6 h-6 rounded-full bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors"
                      title="Close"
                    >
                      <X className="w-3.5 h-3.5" />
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
                            <span className="text-xs font-bold text-foreground bg-secondary/80 border border-border/70 px-2 py-0.5 rounded-md flex items-center gap-0.5 shadow-2xs">
                              <IndianRupee className="w-3 h-3 text-primary" />
                              {job.salary.replace(/^₹\s*/, "")}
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
                        className={`flex-1 h-9 text-xs font-bold rounded-xl transition-all shadow-xs ${
                          isApplied
                            ? "bg-emerald-600 hover:bg-emerald-600 text-white cursor-default"
                            : ""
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
                        className="px-4 h-9 rounded-xl bg-secondary hover:bg-secondary/80 text-xs font-bold text-foreground hover:text-primary flex items-center justify-center border border-border/50 transition-colors flex-shrink-0"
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

        {/* Quick controls & Area pill inside sheet when half / full (MAP-006) */}
        {mobileSnap !== "peek" && (
          <div className="px-3.5 py-2 bg-secondary/50 border-b border-border/60 flex items-center justify-between text-xs flex-shrink-0 gap-2">
            <button
              onClick={() => setAreaModalOpen(true)}
              className="flex items-center gap-1.5 min-w-0 text-muted-foreground hover:text-foreground text-[11px] font-medium"
            >
              <MapPin className="w-3.5 h-3.5 text-primary flex-shrink-0" />
              <span className="truncate max-w-[120px] font-bold text-foreground">
                {geocodedLabel || (userPos ? "Live GPS" : "Pune Central")}
              </span>
              <span className="text-[10px] text-primary font-bold underline flex-shrink-0">Change</span>
            </button>
            <div className="flex items-center gap-1 flex-shrink-0">
              {RADIUS_STEPS.slice(0, 5).map((r) => (
                <button
                  key={r}
                  onClick={() => handleRadiusChange([r])}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all ${
                    radius[0] === r
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "bg-card border border-border text-muted-foreground hover:bg-secondary"
                  }`}
                >
                  {r}k
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Job cards list in bottom sheet */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5 pb-8 overscroll-contain bg-secondary/20">
          {!online && (
            <div
              data-testid="saved-results-timestamp-mobile"
              className="px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-400 font-medium flex items-center gap-1.5"
            >
              <Clock className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{savedResultsAgeText}</span>
            </div>
          )}
          {loading ? (
            <div className="py-16 text-center text-muted-foreground">
              <Loader2 className="w-7 h-7 mx-auto mb-2 animate-spin text-primary opacity-60" />
              <p className="text-xs font-semibold text-foreground">{t("common:loading")}</p>
            </div>
          ) : displayJobs.length === 0 ? (
            <div className="py-16 text-center text-muted-foreground px-4">
              <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center mx-auto mb-2.5">
                <Briefcase className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-foreground">{t("map:noJobsTitle")}</p>
              <p className="text-[11px] mt-1 text-muted-foreground">{t("map:noJobsSubtitle")}</p>
            </div>
          ) : (
            <>
              {visibleJobs.map((job) => {
                const isSelected = selected === job.id;
                const isApplied = appliedJobIds.has(job.id);
                const isApplying = applyingId === job.id;

                return (
                  <div
                    key={`mobile-${job.id}`}
                    data-testid="job-card"
                    ref={(el) => {
                      mobileCardRefs.current[job.id] = el;
                    }}
                    onClick={() => selectJob(job, true)}
                    className={`rounded-2xl p-3.5 transition-all duration-200 cursor-pointer border flex flex-col justify-between ${
                      isSelected
                        ? "bg-card border-primary ring-2 ring-primary/25 shadow-xs"
                        : "bg-card border-border/70 shadow-2xs hover:border-border"
                    }`}
                  >
                    <div>
                      {/* Top row: Avatar + Title & Company info */}
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/25 to-primary/10 border border-primary/25 text-primary flex items-center justify-center text-xs font-black flex-shrink-0 shadow-2xs mt-0.5">
                          {job.logo}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-1">
                            <h4 className="text-xs sm:text-sm font-bold text-foreground leading-snug truncate">
                              {job.title}
                            </h4>
                            <ChevronRight
                              className={`w-3.5 h-3.5 flex-shrink-0 mt-0.5 transition-colors ${
                                isSelected ? "text-primary" : "text-muted-foreground/30"
                              }`}
                            />
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <p className="text-[11px] text-muted-foreground font-medium truncate">{job.company}</p>
                            <span className="inline-flex items-center text-[9px] text-primary font-bold bg-primary/10 border border-primary/20 px-1.5 py-0.2 rounded" title="Verified Employer">
                              <ShieldCheck className="w-2.5 h-2.5 mr-0.5 text-primary" />
                              {t("common:verified")}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Middle row: Badges (Salary, Type, Distance, Category) */}
                      <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                        {job.salary && (
                          <span className="flex items-center gap-0.5 text-[10px] font-bold text-foreground bg-secondary/80 border border-border/70 px-1.5 py-0.5 rounded-md shadow-2xs">
                            <IndianRupee className="w-2.5 h-2.5 text-primary" />
                            {job.salary.replace(/^₹\s*/, "")}
                          </span>
                        )}
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold ${
                            TYPE_COLORS[job.type] ?? "bg-secondary text-secondary-foreground"
                          }`}
                        >
                          {TYPE_LABELS[job.type] ?? job.type}
                        </span>
                        {job.distanceM > 0 && (
                          <span className="flex items-center gap-0.5 text-[10px] text-muted-foreground font-medium bg-secondary/50 px-1.5 py-0.5 rounded-md">
                            <MapPin className="w-2.5 h-2.5 text-primary" />
                            {formatDistanceMeters(job.distanceM, i18n.language)}
                          </span>
                        )}
                        {job.category && (
                          <span className="px-1.5 py-0.5 rounded-md text-[9px] font-medium bg-primary/10 text-primary border border-primary/20">
                            {categoryLabel(job.category, t)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Bottom Action Footer: FULL WIDTH, perfectly aligned */}
                    <div className="mt-3 pt-2.5 border-t border-border/50 flex items-center gap-2 w-full">
                      <Button
                        size="sm"
                        disabled={isApplied || isApplying}
                        onClick={(e) => handleApply(job, e)}
                        className={`flex-1 h-9 text-xs font-bold rounded-xl transition-all shadow-xs ${
                          isApplied
                            ? "bg-emerald-600 hover:bg-emerald-600 text-white cursor-default"
                            : ""
                        }`}
                      >
                        {isApplying ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
                        ) : isApplied ? (
                          <span className="flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> {t("common:applied")}
                          </span>
                        ) : (
                          t("quickApply:title")
                        )}
                      </Button>
                      <Link
                        href={`/jobs/${job.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="px-3.5 h-9 flex items-center justify-center text-xs font-bold text-foreground hover:text-primary rounded-xl bg-secondary hover:bg-secondary/80 border border-border/50 transition-colors flex-shrink-0"
                      >
                        {t("common:viewDetails")}
                      </Link>
                    </div>
                  </div>
                );
              })}

              {/* Progressive Load More button */}
              {displayJobs.length > visibleJobs.length && (
                <div className="pt-2 pb-6 text-center">
                  <button
                    onClick={() => setVisibleLimit((prev) => prev + 10)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-card hover:bg-secondary border border-border/80 text-xs font-bold text-foreground shadow-xs transition-all hover:border-primary/50 active:scale-95 group"
                  >
                    <span>Show More Jobs</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-black">
                      +{displayJobs.length - visibleJobs.length} more
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-muted-foreground group-hover:translate-y-0.5 transition-transform" />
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
