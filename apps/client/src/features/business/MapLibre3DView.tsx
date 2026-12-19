import React, { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { RotateCw } from "lucide-react";
import { getBusinessTypeLabel, getBusinessTypeMeta } from "@workspace/shared";
import type { BusinessMapPin } from "@/api/business";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

type PinCategoryKey = "grocery" | "food" | "health" | "services" | "office" | "default";

const PIN_SPECS: Record<PinCategoryKey, { color: string; iconPath: string }> = {
  grocery: {
    color: "#16A34A",
    iconPath: `<circle cx="8" cy="21" r="1.5" fill="#FFFFFF"/><circle cx="19" cy="21" r="1.5" fill="#FFFFFF"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>`,
  },
  food: {
    color: "#F59E0B",
    iconPath: `<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>`,
  },
  health: {
    color: "#E11D48",
    iconPath: `<path d="M12 5v14"/><path d="M5 12h14"/>`,
  },
  services: {
    color: "#7C3AED",
    iconPath: `<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>`,
  },
  office: {
    color: "#2563EB",
    iconPath: `<rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>`,
  },
  default: {
    color: "#D97706",
    iconPath: `<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/>`,
  },
};

function getPinCategoryKey(businessType?: string): PinCategoryKey {
  switch (businessType) {
    case "grocery_kirana":
      return "grocery";
    case "food_cafe":
      return "food";
    case "pharmacy_clinic":
      return "health";
    case "home_hardware":
    case "auto_repair":
      return "services";
    case "company_office":
      return "office";
    default:
      return "default";
  }
}

function buildTeardropSvgDataUrl(
  spec: { color: string; iconPath: string },
  isSelected: boolean,
  hasOffer: boolean
): string {
  const stroke = isSelected ? "#FACC15" : "#FFFFFF";
  const strokeWidth = isSelected ? 7 : 6.5;
  const selectedHalo = isSelected
    ? `<ellipse cx="40" cy="90" rx="14" ry="5" fill="rgba(250,204,21,0.5)"/>`
    : "";
  const offerBadge = hasOffer
    ? `<circle cx="62" cy="16" r="10.5" fill="#FACC15" stroke="#FFFFFF" stroke-width="3"/><text x="62" y="20" text-anchor="middle" font-family="Inter,sans-serif" font-size="11" font-weight="900" fill="#0F172A">%</text>`
    : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="96" viewBox="0 0 80 96">
    ${selectedHalo}
    <path d="M40 4C20.118 4 4 20.118 4 40C4 64 40 92 40 92C40 92 76 64 76 40C76 20.118 59.882 4 40 4Z" fill="${spec.color}" stroke="${stroke}" stroke-width="${strokeWidth}"/>
    <path d="M40 8C23.5 8 10 21.5 10 38C10 44 12 49.5 15 54C16.5 34 27 20 49 17C46 11.5 43 8 40 8Z" fill="rgba(255,255,255,0.22)"/>
    <g transform="translate(22, 20) scale(1.5)" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
      ${spec.iconPath}
    </g>
    ${offerBadge}
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

async function loadTeardropPinImages(map: maplibregl.Map): Promise<void> {
  const entries: Array<{ name: string; url: string }> = [];
  for (const [key, spec] of Object.entries(PIN_SPECS)) {
    for (const isSelected of [false, true]) {
      for (const hasOffer of [false, true]) {
        const name = `ethye-pin-${key}-${isSelected ? "s" : "n"}-${hasOffer ? "o" : "x"}`;
        if (!map.hasImage(name)) {
          entries.push({ name, url: buildTeardropSvgDataUrl(spec, isSelected, hasOffer) });
        }
      }
    }
  }
  await Promise.all(
    entries.map(
      ({ name, url }) =>
        new Promise<void>((resolve) => {
          const img = new Image(80, 96);
          img.onload = () => {
            if (!map.hasImage(name)) {
              map.addImage(name, img, { pixelRatio: 2 });
            }
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        })
    )
  );
}

export interface MapJobPin {
  id: string;
  title: string;
  lat: number;
  lng: number;
}

export function supportsWebGL3D(): boolean {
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

interface MapLibre3DViewProps {
  centerLat: number;
  centerLng: number;
  zoom: number;
  flyToLat?: number;
  flyToLng?: number;
  flyTrigger?: number;
  radiusTrigger?: number;
  zoomDelta?: { dir: 1 | -1; seq: number };
  selectedPinCenter?: { lat: number; lng: number } | null;
  mapLayer: "all" | "businesses" | "offers" | "jobs";
  businesses: BusinessMapPin[];
  jobs: MapJobPin[];
  selectedBusinessId: string | null;
  selectedJobId: string | null;
  onSelectBusiness: (biz: BusinessMapPin) => void;
  onSelectJob: (job: MapJobPin) => void;
  onViewChange?: (lat: number, lng: number, zoom: number) => void;
  onFallback2D?: () => void;
}

export default function MapLibre3DView({
  centerLat,
  centerLng,
  zoom,
  flyToLat,
  flyToLng,
  flyTrigger = 0,
  radiusTrigger = 0,
  zoomDelta,
  selectedPinCenter = null,
  mapLayer,
  businesses,
  jobs,
  selectedBusinessId,
  selectedJobId,
  onSelectBusiness,
  onSelectJob,
  onViewChange,
  onFallback2D,
}: MapLibre3DViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const bizRef = useRef<BusinessMapPin[]>(businesses);
  const jobsRef = useRef<MapJobPin[]>(jobs);
  const callbacksRef = useRef({ onSelectBusiness, onSelectJob, onViewChange, onFallback2D });
  const prevFlyTriggerRef = useRef(flyTrigger);
  const prevRadiusTriggerRef = useRef(radiusTrigger);
  const prevZoomSeqRef = useRef(zoomDelta?.seq ?? 0);

  bizRef.current = businesses;
  jobsRef.current = jobs;
  callbacksRef.current = { onSelectBusiness, onSelectJob, onViewChange, onFallback2D };

  // Build GeoJSON collections
  const buildBizGeoJson = (items: BusinessMapPin[]) => ({
    type: "FeatureCollection" as const,
    features: items
      .filter((b) => Array.isArray(b.coordinates) && b.coordinates.length === 2)
      .map((b) => {
        const meta = getBusinessTypeMeta(b.businessType || "other_business");
        return {
          type: "Feature" as const,
          geometry: {
            type: "Point" as const,
            coordinates: [b.coordinates![0], b.coordinates![1]],
          },
          properties: {
            id: b._id,
            name: b.name,
            typeLabel: b.businessType
              ? getBusinessTypeLabel(b.businessType, "en")
              : b.category,
            bannerImage: b.bannerImage || "",
            isOpenNow: b.isOpenNow === true ? "open" : b.isOpenNow === false ? "closed" : "",
            activeOfferTitle: b.activeOfferTitle || "",
            color: meta.color,
            hasOffer: b.hasActiveOffer,
            isFeatured: Boolean(b.isFeatured),
            isSelected: b._id === selectedBusinessId,
            pinIcon: `ethye-pin-${getPinCategoryKey(b.businessType)}-${b._id === selectedBusinessId ? "s" : "n"}-${b.hasActiveOffer ? "o" : "x"}`,
          },
        };
      }),
  });

  const buildJobGeoJson = (items: MapJobPin[]) => ({
    type: "FeatureCollection" as const,
    features:
      mapLayer === "all" || mapLayer === "jobs"
        ? items
          .filter((j) => Number.isFinite(j.lat) && Number.isFinite(j.lng))
          .map((j) => ({
            type: "Feature" as const,
            geometry: {
              type: "Point" as const,
              coordinates: [j.lng, j.lat],
            },
            properties: {
              id: j.id,
              title: j.title,
              isSelected: j.id === selectedJobId,
              pinIcon: `ethye-pin-office-${j.id === selectedJobId ? "s" : "n"}-x`,
            },
          }))
        : [],
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const setWorkerUrl = (maplibregl as unknown as { setWorkerUrl?: (u: string) => void }).setWorkerUrl;
    if (setWorkerUrl) setWorkerUrl(maplibreWorkerUrl);

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: el,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [centerLng, centerLat],
        zoom: Math.max(zoom, 15.5),
        pitch: 50,
        bearing: -18,
        attributionControl: false,
      });
      map.scrollZoom.enable({ around: "center" });
    } catch {
      callbacksRef.current.onFallback2D?.();
      return;
    }

    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution: "OpenFreeMap • OpenStreetMap contributors",
      }),
      "bottom-left"
    );

    map.on("style.load", async () => {
      if (map.getSource("ethye-businesses")) return;
      await loadTeardropPinImages(map);
      if (map.getSource("ethye-businesses")) return;

      map.addSource("ethye-businesses", {
        type: "geojson",
        data: buildBizGeoJson(bizRef.current),
      });

      map.addSource("ethye-jobs", {
        type: "geojson",
        data: buildJobGeoJson(jobsRef.current),
      });

      // Job teardrop pins
      map.addLayer({
        id: "ethye-job-pins",
        type: "symbol",
        source: "ethye-jobs",
        layout: {
          "icon-image": ["get", "pinIcon"],
          "icon-anchor": "bottom",
          "icon-allow-overlap": true,
          "icon-size": ["case", ["get", "isSelected"], 1.15, 0.95],
        },
      });

      // Business teardrop pins
      map.addLayer({
        id: "ethye-biz-pins",
        type: "symbol",
        source: "ethye-businesses",
        layout: {
          "icon-image": ["get", "pinIcon"],
          "icon-anchor": "bottom",
          "icon-allow-overlap": true,
          "icon-size": ["case", ["get", "isSelected"], 1.18, ["get", "isFeatured"], 1.05, 0.95],
        },
      });

      // Street-level business labels
      map.addLayer({
        id: "ethye-biz-labels",
        type: "symbol",
        source: "ethye-businesses",
        minzoom: 14,
        layout: {
          "text-field": ["get", "name"],
          "text-size": 11,
          "text-offset": [0, 0.4],
          "text-anchor": "top",
          "text-max-width": 12,
        },
        paint: {
          "text-color": "#0F172A",
          "text-halo-color": "#FFFFFF",
          "text-halo-width": 1.8,
        },
      });

      map.on("click", "ethye-biz-pins", (e: { features?: Array<{ properties?: Record<string, unknown> }> }) => {
        const id = e.features?.[0]?.properties?.["id"];
        const found = bizRef.current.find((b) => b._id === id);
        if (found) callbacksRef.current.onSelectBusiness(found);
      });

      map.on("click", "ethye-job-pins", (e: { features?: Array<{ properties?: Record<string, unknown> }> }) => {
        const id = e.features?.[0]?.properties?.["id"];
        const found = jobsRef.current.find((j) => j.id === id);
        if (found) callbacksRef.current.onSelectJob(found);
      });

      const hoverPopup = new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 16,
      });

      map.on("mouseenter", "ethye-biz-pins", (e) => {
        map.getCanvas().style.cursor = "pointer";
        const feat = e.features?.[0];
        const geom = feat?.geometry as { coordinates?: number[] } | undefined;
        const coords = geom?.coordinates;
        const props = feat?.properties;
        if (!Array.isArray(coords) || coords.length < 2 || !props) return;

        const rawBanner = typeof props["bannerImage"] === "string" ? props["bannerImage"].trim() : "";
        const safeBanner =
          rawBanner.startsWith("/media/") || /^https?:\/\//i.test(rawBanner) ? rawBanner : "";
        const bannerImg = safeBanner
          ? `<img src="${escapeHtml(safeBanner)}" alt="${escapeHtml(String(props["name"] || ""))}" style="width:100%;height:64px;object-fit:cover;border-radius:8px;margin-bottom:6px;display:block;" />`
          : "";
        const statusBadge =
          props["isOpenNow"] === "open"
            ? `<span style="font-size:9px;font-weight:700;padding:1px 6px;border-radius:9999px;background:#D1FAE5;color:#047857;">Open</span>`
            : props["isOpenNow"] === "closed"
              ? `<span style="font-size:9px;font-weight:700;padding:1px 6px;border-radius:9999px;background:#F1F5F9;color:#475569;">Closed</span>`
              : "";
        const offerLine =
          typeof props["activeOfferTitle"] === "string" && props["activeOfferTitle"]
            ? `<p style="font-size:10px;font-weight:600;color:#DC2626;margin:2px 0 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Offer: ${escapeHtml(props["activeOfferTitle"])}</p>`
            : "";

        hoverPopup
          .setLngLat([coords[0]!, coords[1]!])
          .setHTML(
            `<div style="width:188px;font-family:Inter,sans-serif;color:#0F172A;">
              ${bannerImg}
              <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
                <span style="font-size:10px;font-weight:700;text-transform:uppercase;color:#B45309;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(String(props["typeLabel"] || ""))}</span>
                ${statusBadge}
              </div>
              <p style="font-size:12px;font-weight:800;margin:2px 0 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(String(props["name"] || ""))}</p>
              ${offerLine}
            </div>`
          )
          .addTo(map);
      });
      map.on("mouseleave", "ethye-biz-pins", () => {
        map.getCanvas().style.cursor = "";
        hoverPopup.remove();
      });
      map.on("mouseenter", "ethye-job-pins", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "ethye-job-pins", () => {
        map.getCanvas().style.cursor = "";
      });
    });

    map.on("moveend", () => {
      const c = map.getCenter();
      callbacksRef.current.onViewChange?.(c.lat, c.lng, Math.round(map.getZoom()));
    });

    mapRef.current = map;

    return () => {
      mapRef.current = null;
      map.remove();
    };
  }, []);

  // Fly to new location when flyTrigger increments (city, area, GPS, recenter, item select)
  useEffect(() => {
    if (flyTrigger === prevFlyTriggerRef.current) return;
    prevFlyTriggerRef.current = flyTrigger;
    const map = mapRef.current;
    if (!map) return;
    const targetLat = typeof flyToLat === "number" ? flyToLat : centerLat;
    const targetLng = typeof flyToLng === "number" ? flyToLng : centerLng;
    if (!Number.isFinite(targetLat) || !Number.isFinite(targetLng)) return;
    map.flyTo({
      center: [targetLng, targetLat],
      zoom: Math.max(map.getZoom(), 15),
      essential: true,
      duration: 900,
    });
  }, [flyTrigger, flyToLat, flyToLng, centerLat, centerLng]);

  // Adjust zoom when radius slider changes
  useEffect(() => {
    if (radiusTrigger === prevRadiusTriggerRef.current) return;
    prevRadiusTriggerRef.current = radiusTrigger;
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({
      center: [centerLng, centerLat],
      zoom: Math.max(zoom, 12),
      duration: 600,
    });
  }, [radiusTrigger, zoom, centerLat, centerLng]);

  // Handle + / - zoom buttons
  useEffect(() => {
    if (!zoomDelta || zoomDelta.seq === prevZoomSeqRef.current) return;
    prevZoomSeqRef.current = zoomDelta.seq;
    const map = mapRef.current;
    if (!map) return;
    if (selectedPinCenter) {
      const nextZoom = zoomDelta.dir > 0 ? map.getZoom() + 1 : map.getZoom() - 1;
      map.easeTo({
        center: [selectedPinCenter.lng, selectedPinCenter.lat],
        zoom: nextZoom,
        duration: 250,
      });
      return;
    }
    if (zoomDelta.dir > 0) map.zoomIn({ duration: 250 });
    else map.zoomOut({ duration: 250 });
  }, [zoomDelta, selectedPinCenter]);

  // Update GeoJSON sources when businesses/jobs/selection/layer change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const bizSrc = map.getSource("ethye-businesses") as maplibregl.GeoJSONSource | undefined;
    if (bizSrc) bizSrc.setData(buildBizGeoJson(businesses));
    const jobSrc = map.getSource("ethye-jobs") as maplibregl.GeoJSONSource | undefined;
    if (jobSrc) jobSrc.setData(buildJobGeoJson(jobs));
  }, [businesses, jobs, selectedBusinessId, selectedJobId, mapLayer]);

  const handleRotate180 = () => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({
      bearing: map.getBearing() + 180,
      duration: 500,
    });
  };

  return (
    <div className="relative w-full h-full">
      <div
        ref={containerRef}
        style={{ width: "100%", height: "100%" }}
        aria-label="Interactive 3D neighborhood map"
      />
      <button
        type="button"
        onClick={handleRotate180}
        title="Rotate 3D map 180° (or right-click drag for any angle)"
        className="absolute bottom-36 sm:bottom-40 right-3.5 z-10 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 shadow-md text-xs font-bold transition-colors"
      >
        <RotateCw className="w-3.5 h-3.5" />
        <span>180°</span>
      </button>
    </div>
  );
}
