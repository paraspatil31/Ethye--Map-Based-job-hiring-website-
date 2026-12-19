import { useEffect, useState, useRef, lazy, Suspense, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useNearbyJobs } from "../hooks/useNearbyJobs.js";
import { formatJobSalary } from "../api/jobs.js";
import type { BusinessMapPin } from "../api/business.js";
import { ClusteredJobMarkers, type ClusteredJob } from "./ClusteredJobMarkers.js";
import { BusinessMapMarkers } from "../features/business/BusinessMapMarkers.js";
import {
  getLastLocation,
  checkGeolocationPermission,
  saveLastLocation,
  DEFAULT_FALLBACK_LOCATION,
} from "../lib/locationStorage.js";

const MapLibre3DView = lazy(() => import("../features/business/MapLibre3DView.js"));

const DEFAULT_CENTER: { lat: number; lng: number } = {
  lat: DEFAULT_FALLBACK_LOCATION.lat,
  lng: DEFAULT_FALLBACK_LOCATION.lng,
};

export type HomeMapCategory =
  | "all"
  | "grocery"
  | "food"
  | "healthcare"
  | "fashion"
  | "services"
  | "jobs";

export interface CategoryLegendItem {
  name: string;
  color: string;
}

function categoryColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) & 0x7fffffff;
  }
  return `hsl(${hash % 360}, 60%, 48%)`;
}

export type JobPin = ClusteredJob;

function makeJobIcon(color: string) {
  return L.divIcon({
    className: "",
    iconSize: [38, 46],
    iconAnchor: [19, 46],
    popupAnchor: [0, -46],
    html: `
      <div style="position:relative;width:38px;height:46px;filter:drop-shadow(0 4px 8px rgba(15,23,42,0.28))">
        <svg viewBox="0 0 36 44" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%">
          <path d="M18 1.5C8.887 1.5 1.5 8.887 1.5 18c0 11.4 15.1 23.2 15.97 23.88a.85.85 0 001.06 0C19.4 41.2 34.5 29.4 34.5 18 34.5 8.887 27.113 1.5 18 1.5z" fill="${color}" stroke="#FFFFFF" stroke-width="2.2"/>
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
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    html: `<div style="width:20px;height:20px;border-radius:50%;background:#2563eb;border:3px solid white;box-shadow:0 2px 8px rgba(37,99,235,0.5)"></div>`,
  });
}

function RecenterMap({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      map.setView([lat, lng], map.getZoom(), { animate: true });
    }
  }, [lat, lng, map]);
  return null;
}

function FlyToTarget({
  target,
  trigger,
}: {
  target?: { lat: number; lng: number } | null;
  trigger: number;
}) {
  const map = useMap();
  const prevTrigger = useRef(trigger);
  useEffect(() => {
    if (trigger === prevTrigger.current || !target) return;
    prevTrigger.current = trigger;
    map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 15), {
      animate: true,
      duration: 0.7,
    });
  }, [map, target, trigger]);
  return null;
}

function ZoomBridge({
  zoomDelta,
  onZoomChange,
}: {
  zoomDelta?: { dir: 1 | -1; seq: number };
  onZoomChange: (z: number) => void;
}) {
  const map = useMap();
  const prevSeq = useRef(zoomDelta?.seq ?? 0);
  useEffect(() => {
    const onMoveEnd = () => onZoomChange(map.getZoom());
    map.on("moveend", onMoveEnd);
    return () => {
      map.off("moveend", onMoveEnd);
    };
  }, [map, onZoomChange]);

  useEffect(() => {
    if (!zoomDelta || zoomDelta.seq === prevSeq.current) return;
    prevSeq.current = zoomDelta.seq;
    if (zoomDelta.dir > 0) map.zoomIn();
    else map.zoomOut();
  }, [map, zoomDelta]);

  return null;
}

function InvalidateMapSize({ trigger }: { trigger?: unknown }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    const t1 = setTimeout(() => map.invalidateSize(), 100);
    const t2 = setTimeout(() => map.invalidateSize(), 400);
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

export function matchesHomeCategory(
  biz: BusinessMapPin,
  cat: HomeMapCategory
): boolean {
  if (cat === "all") return true;
  if (cat === "jobs") return false;
  switch (cat) {
    case "grocery":
      return biz.businessType === "grocery_kirana";
    case "food":
      return biz.businessType === "food_cafe";
    case "healthcare":
      return biz.businessType === "pharmacy_clinic";
    case "fashion":
      return biz.businessType === "fashion_clothing";
    case "services":
      return (
        biz.businessType === "home_hardware" ||
        biz.businessType === "auto_repair" ||
        biz.businessType === "salon_beauty" ||
        biz.businessType === "electronics_mobile"
      );
    default:
      return true;
  }
}

interface JobMapProps {
  radius?: number;
  onCategoriesChange?: (cats: CategoryLegendItem[]) => void;
  businesses?: BusinessMapPin[];
  activeCategory?: HomeMapCategory;
  is3DMode?: boolean;
  selectedBusinessId?: string | null;
  selectedJobId?: string | null;
  onSelectBusiness?: (biz: BusinessMapPin) => void;
  onSelectJob?: (job: JobPin) => void;
  onCenterResolved?: (center: { lat: number; lng: number }) => void;
  flyTarget?: { lat: number; lng: number } | null;
  flyTrigger?: number;
  zoomDelta?: { dir: 1 | -1; seq: number };
  onFallback2D?: () => void;
}

export default function JobMap({
  radius = 25,
  onCategoriesChange,
  businesses = [],
  activeCategory = "all",
  is3DMode = false,
  selectedBusinessId = null,
  selectedJobId = null,
  onSelectBusiness,
  onSelectJob,
  onCenterResolved,
  flyTarget = null,
  flyTrigger = 0,
  zoomDelta,
  onFallback2D,
}: JobMapProps) {
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(() => {
    const saved = getLastLocation();
    return saved ? { lat: saved.lat, lng: saved.lng } : null;
  });
  const [liveZoom, setLiveZoom] = useState(14);

  useEffect(() => {
    checkGeolocationPermission().then((perm) => {
      if (perm === "granted" && navigator.geolocation) {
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
      }
    });
  }, []);

  const effectiveLat = flyTarget?.lat ?? userPos?.lat ?? DEFAULT_CENTER.lat;
  const effectiveLng = flyTarget?.lng ?? userPos?.lng ?? DEFAULT_CENTER.lng;

  const onCenterResolvedRef = useRef(onCenterResolved);
  onCenterResolvedRef.current = onCenterResolved;
  useEffect(() => {
    onCenterResolvedRef.current?.({ lat: effectiveLat, lng: effectiveLng });
  }, [effectiveLat, effectiveLng]);

  const { jobs: rawJobs, categories: rawCats } = useNearbyJobs({
    lat: effectiveLat,
    lng: effectiveLng,
    radiusKm: radius,
  });

  const jobs: JobPin[] = useMemo(
    () =>
      rawJobs
        .filter((j) => {
          const geo = j.geoLocation;
          return (
            (geo?.coordinates && geo.coordinates.length === 2) ||
            (typeof j.latitude === "number" && typeof j.longitude === "number")
          );
        })
        .map((j) => {
          const cat = j.category || "Other";
          const lat = j.geoLocation?.coordinates?.[1] ?? j.latitude!;
          const lng = j.geoLocation?.coordinates?.[0] ?? j.longitude!;
          return {
            id: j._id,
            title: j.title,
            company: j.company,
            category: cat,
            type: j.type,
            salary: formatJobSalary(j),
            distanceM: j.distance ?? 0,
            skills: j.skills ?? [],
            posted: "Recently",
            lat,
            lng,
            color: categoryColor(cat),
            logo: j.company.slice(0, 2).toUpperCase(),
          };
        }),
    [rawJobs]
  );

  const filteredBusinesses = useMemo(
    () => businesses.filter((b) => matchesHomeCategory(b, activeCategory)),
    [businesses, activeCategory]
  );

  useEffect(() => {
    if (onCategoriesChange && rawCats.length > 0) {
      const cats: CategoryLegendItem[] = rawCats.map((c) => ({
        name: c.name,
        color: categoryColor(c.name),
      }));
      onCategoriesChange(cats);
    }
  }, [rawCats, onCategoriesChange]);

  const mapCenter: [number, number] = [effectiveLat, effectiveLng];
  const radiusMeters = radius * 1000;
  const showJobs = activeCategory === "all" || activeCategory === "jobs";

  if (is3DMode) {
    return (
      <div className="w-full h-full absolute inset-0 z-0">
        <Suspense
          fallback={
            <div className="w-full h-full flex items-center justify-center bg-[#FFFDF7] text-xs font-semibold text-slate-600">
              Loading 3D map…
            </div>
          }
        >
          <MapLibre3DView
            centerLat={effectiveLat}
            centerLng={effectiveLng}
            zoom={liveZoom}
            flyToLat={flyTarget?.lat}
            flyToLng={flyTarget?.lng}
            flyTrigger={flyTrigger}
            zoomDelta={zoomDelta}
            mapLayer={activeCategory === "jobs" ? "jobs" : activeCategory === "all" ? "all" : "businesses"}
            businesses={filteredBusinesses}
            jobs={showJobs ? jobs : []}
            selectedBusinessId={selectedBusinessId}
            selectedJobId={selectedJobId}
            onSelectBusiness={(biz) => onSelectBusiness?.(biz)}
            onSelectJob={(jobPin) => {
              const matched = jobs.find((j) => j.id === jobPin.id);
              if (matched) onSelectJob?.(matched);
            }}
            onFallback2D={onFallback2D}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <MapContainer
      center={mapCenter}
      zoom={14}
      zoomControl={false}
      scrollWheelZoom={false}
      dragging={true}
      doubleClickZoom={false}
      className="ethye-pastel-map"
      style={{ width: "100%", height: "100%", position: "absolute", inset: 0, zIndex: 0 }}
      attributionControl={false}
    >
      <InvalidateMapSize />
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        maxZoom={19}
      />

      <FlyToTarget target={flyTarget} trigger={flyTrigger} />
      <ZoomBridge zoomDelta={zoomDelta} onZoomChange={setLiveZoom} />

      {userPos && (
        <>
          <RecenterMap lat={userPos.lat} lng={userPos.lng} />
          <Circle
            center={[userPos.lat, userPos.lng]}
            radius={radiusMeters}
            pathOptions={{
              fillColor: "#FACC15",
              fillOpacity: 0.08,
              color: "#EAB308",
              weight: 1.5,
              dashArray: "6 4",
            }}
          />
          <Marker position={[userPos.lat, userPos.lng]} icon={makeUserIcon()}>
            <Popup>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#0F172A" }}>You are here</div>
            </Popup>
          </Marker>
        </>
      )}

      {!userPos && (
        <Marker position={mapCenter} icon={makeUserIcon()}>
          <Popup>
            <div style={{ fontSize: 12, color: "#64748b" }}>
              Showing local area (Enable GPS for live location)
            </div>
          </Popup>
        </Marker>
      )}

      {showJobs && (
        <ClusteredJobMarkers
          jobs={jobs}
          selectedId={selectedJobId}
          onSelectJob={(job) => onSelectJob?.(job)}
          makeJobIcon={(color) => makeJobIcon(color)}
        />
      )}

      {activeCategory !== "jobs" && (
        <BusinessMapMarkers
          businesses={filteredBusinesses}
          zoom={liveZoom}
          selectedId={selectedBusinessId}
          referenceCenter={{ lat: effectiveLat, lng: effectiveLng }}
          onSelectBusiness={(biz) => onSelectBusiness?.(biz)}
        />
      )}
    </MapContainer>
  );
}
