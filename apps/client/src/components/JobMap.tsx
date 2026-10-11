import { useEffect, useState, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useNearbyJobs } from "../hooks/useNearbyJobs.js";
import { formatJobSalary } from "../api/jobs.js";
import { ClusteredJobMarkers, type ClusteredJob } from "./ClusteredJobMarkers.js";
import {
  getLastLocation,
  checkGeolocationPermission,
  saveLastLocation,
  DEFAULT_FALLBACK_LOCATION,
} from "../lib/locationStorage.js";

const DEFAULT_CENTER: { lat: number; lng: number } = {
  lat: DEFAULT_FALLBACK_LOCATION.lat,
  lng: DEFAULT_FALLBACK_LOCATION.lng,
};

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

type JobPin = ClusteredJob;

function makeJobIcon(color: string) {
  return L.divIcon({
    className: "",
    iconSize: [36, 44],
    iconAnchor: [18, 44],
    popupAnchor: [0, -44],
    html: `
      <div style="position:relative;width:36px;height:44px;filter:drop-shadow(0 4px 8px rgba(0,0,0,0.25))">
        <svg viewBox="0 0 36 44" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%">
          <path d="M18 0C8.059 0 0 8.059 0 18c0 12.255 16.2 24.98 17.135 25.708a1.5 1.5 0 001.73 0C19.8 42.98 36 30.255 36 18 36 8.059 27.941 0 18 0z" fill="${color}"/>
          <circle cx="18" cy="18" r="10" fill="white" opacity="0.95"/>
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

interface JobMapProps {
  radius?: number;
  onCategoriesChange?: (cats: CategoryLegendItem[]) => void;
}

export default function JobMap({ radius = 25, onCategoriesChange }: JobMapProps) {
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(() => {
    const saved = getLastLocation();
    return saved ? { lat: saved.lat, lng: saved.lng } : null;
  });

  useEffect(() => {
    // MAP-006: Do NOT prompt GPS on page load!
    // Non-intrusively check if permission was already granted in a past session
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

  const effectiveLat = userPos?.lat ?? DEFAULT_CENTER.lat;
  const effectiveLng = userPos?.lng ?? DEFAULT_CENTER.lng;

  const { jobs: rawJobs, categories: rawCats } = useNearbyJobs({
    lat: effectiveLat,
    lng: effectiveLng,
    radiusKm: radius,
  });

  const jobs: JobPin[] = rawJobs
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
    });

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

  return (
    <MapContainer
      center={mapCenter}
      zoom={13}
      zoomControl={false}
      scrollWheelZoom={false}
      dragging={true}
      doubleClickZoom={false}
      style={{ width: "100%", height: "100%", position: "absolute", inset: 0, zIndex: 0 }}
      attributionControl={false}
    >
      <InvalidateMapSize />
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        maxZoom={19}
      />

      {userPos && (
        <>
          <RecenterMap lat={userPos.lat} lng={userPos.lng} />
          <Circle
            center={[userPos.lat, userPos.lng]}
            radius={radiusMeters}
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
              <div style={{ fontSize: 13, fontWeight: 700, color: "#1e40af" }}>📍 You are here</div>
            </Popup>
          </Marker>
        </>
      )}

      {!userPos && (
        <Marker position={mapCenter} icon={makeUserIcon()}>
          <Popup>
            <div style={{ fontSize: 12, color: "#64748b" }}>📍 Showing jobs in Pune area (Enable GPS for live location)</div>
          </Popup>
        </Marker>
      )}

      <ClusteredJobMarkers
        jobs={jobs}
        selectedId={null}
        onSelectJob={() => {}}
        makeJobIcon={(color) => makeJobIcon(color)}
      />
    </MapContainer>
  );
}
