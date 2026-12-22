import { useMemo } from "react";
import { Marker, Tooltip } from "react-leaflet";
import L from "leaflet";
import { getBusinessTypeMeta, getBusinessTypeLabel } from "@workspace/shared";
import type { BusinessMapPin } from "@/api/business";

interface BusinessMapMarkersProps {
  businesses: BusinessMapPin[];
  zoom: number;
  selectedId: string | null;
  referenceCenter?: { lat: number; lng: number } | null;
  onSelectBusiness: (biz: BusinessMapPin) => void;
}

function pinDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getCategorySvg(businessType?: string, size = 18): string {
  switch (businessType) {
    case "grocery_kirana":
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="21" r="1.5" fill="#FFFFFF"/><circle cx="19" cy="21" r="1.5" fill="#FFFFFF"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>`;
    case "food_cafe":
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>`;
    case "pharmacy_clinic":
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>`;
    case "home_hardware":
    case "auto_repair":
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`;
    case "company_office":
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`;
    default:
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/></svg>`;
  }
}

function makeBusinessIcon(
  biz: BusinessMapPin,
  showBanner: boolean,
  isSelected: boolean
): L.DivIcon {
  const meta = biz.businessType ? getBusinessTypeMeta(biz.businessType) : null;
  const color =
    biz.businessType === "food_cafe"
      ? "#F59E0B"
      : biz.businessType === "grocery_kirana"
      ? "#16A34A"
      : biz.businessType === "pharmacy_clinic"
      ? "#E11D48"
      : biz.businessType === "home_hardware" || biz.businessType === "auto_repair"
      ? "#7C3AED"
      : biz.businessType === "company_office"
      ? "#2563EB"
      : meta?.color || "#D97706";

  const iconSizePx = isSelected ? 20 : 17;
  const svg = getCategorySvg(biz.businessType, iconSizePx);

  if (!showBanner || isSelected) {
    const w = isSelected ? 48 : 40;
    const h = isSelected ? 58 : 48;
    const stroke = isSelected ? "#FACC15" : "#FFFFFF";
    const strokeWidth = isSelected ? 2.6 : 2.2;
    const filterShadow = isSelected
      ? "drop-shadow(0 0 8px rgba(250, 204, 21, 0.95)) drop-shadow(0 6px 12px rgba(15, 23, 42, 0.38))"
      : "drop-shadow(0 4px 8px rgba(15, 23, 42, 0.28))";

    return L.divIcon({
      className: "ethye-biz-pin",
      html: `<div style="position:relative;width:${w}px;height:${h}px;filter:${filterShadow};">
        ${
          isSelected
            ? `<span style="position:absolute;bottom:-4px;left:50%;transform:translateX(-50%);width:18px;height:8px;border-radius:9999px;background:rgba(250,204,21,0.55);box-shadow:0 0 0 4px rgba(250,204,21,0.28);"></span>`
            : ""
        }
        <svg width="${w}" height="${h}" viewBox="0 0 40 48" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;">
          <path d="M20 2C10.059 2 2 10.059 2 20C2 32 20 46 20 46C20 46 38 32 38 20C38 10.059 29.941 2 20 2Z" fill="${color}" stroke="${stroke}" stroke-width="${strokeWidth}"/>
          <path d="M20 4C11.7 4 5 10.7 5 19C5 22 6 24.8 7.6 27.2C8.5 17 14 10 25 8.5C23.5 5.8 21.8 4 20 4Z" fill="rgba(255,255,255,0.22)"/>
        </svg>
        <div style="position:absolute;top:${isSelected ? 10 : 8}px;left:0;right:0;display:flex;align-items:center;justify-content:center;pointer-events:none;">
          ${svg}
        </div>
        ${
          biz.hasActiveOffer || biz.isFeatured
            ? `<span style="position:absolute;top:-2px;right:0px;width:15px;height:15px;border-radius:9999px;background:#FACC15;border:2px solid #FFFFFF;color:#0F172A;font-family:Inter,sans-serif;font-size:9px;font-weight:900;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 4px rgba(15,23,42,0.2);">${biz.isFeatured ? "e" : "%"}</span>`
            : ""
        }
      </div>`,
      iconSize: [w, h],
      iconAnchor: [w / 2, h],
    });
  }

  const smallSvg = getCategorySvg(biz.businessType, 13);

  const safeName = escapeHtml(
    biz.name.length > 16 ? `${biz.name.slice(0, 15)}…` : biz.name
  );
  const bg = biz.isFeatured ? "#FFFBEB" : "rgba(255,255,255,0.96)";
  const borderCol = biz.isFeatured || biz.hasActiveOffer ? "#FACC15" : "#E2E8F0";

  return L.divIcon({
    className: "ethye-biz-banner",
    html: `<div style="position:relative;display:inline-flex;flex-direction:column;align-items:center;">
      <div style="display:inline-flex;align-items:center;gap:6px;padding:4px 9px 4px 4px;border-radius:9999px;background:${bg};color:#0F172A;border:2px solid ${borderCol};box-shadow:0 4px 12px rgba(15,23,42,0.16);font-family:Inter,sans-serif;font-size:11px;font-weight:700;white-space:nowrap;max-width:190px;backdrop-filter:blur(6px);">
        <span style="width:22px;height:22px;border-radius:9999px;background:${color};color:#fff;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:inset 0 1px 2px rgba(255,255,255,0.35);">${smallSvg}</span>
        <span style="overflow:hidden;text-overflow:ellipsis;">${safeName}</span>
        ${
          biz.hasActiveOffer
            ? `<span style="padding:1px 5px;border-radius:9999px;background:#FEF3C7;color:#92400E;font-size:9px;font-weight:800;letter-spacing:0.02em;">OFFER</span>`
            : ""
        }
      </div>
      <span style="width:8px;height:8px;background:${bg};border-right:2px solid ${borderCol};border-bottom:2px solid ${borderCol};transform:rotate(45deg);margin-top:-5px;"></span>
    </div>`,
    iconSize: [164, 38],
    iconAnchor: [82, 36],
  });
}

/**
 * BIZ-005: Category-icon business pins with zoom-tiered banners at street level (>= 15).
 */
export function BusinessMapMarkers({
  businesses,
  zoom,
  selectedId,
  referenceCenter,
  onSelectBusiness,
}: BusinessMapMarkersProps) {
  const showBanners = zoom >= 15;

  const visibleItems = useMemo(() => {
    const valid = businesses.filter(
      (b) => Array.isArray(b.coordinates) && b.coordinates.length === 2
    );
    if (!showBanners) return valid.slice(0, 120);
    const selectedItem = valid.find((b) => b._id === selectedId);
    const others = valid.filter((b) => b._id !== selectedId).slice(0, 29);
    return selectedItem ? [...others, selectedItem] : valid.slice(0, 30);
  }, [businesses, showBanners, selectedId]);

  return (
    <>
      {visibleItems.map((biz) => {
        const [lng, lat] = biz.coordinates!;
        const isSelected = biz._id === selectedId;
        const icon = makeBusinessIcon(biz, showBanners, isSelected);
        const dist =
          referenceCenter != null
            ? pinDistanceKm(referenceCenter.lat, referenceCenter.lng, lat, lng)
            : null;
        const typeLabel = biz.businessType
          ? getBusinessTypeLabel(biz.businessType, "en")
          : biz.category;

        const markerLabel = `${biz.name} — ${typeLabel}${
          dist !== null ? `, ${dist.toFixed(1)} km away` : ""
        }${biz.hasActiveOffer ? `, ${biz.activeOfferTitle || "live offer"}` : ""}`;

        return (
          <Marker
            key={`biz-${biz._id}-${showBanners ? "b" : "p"}-${isSelected ? "s" : "n"}`}
            position={[lat, lng]}
            icon={icon}
            title={markerLabel}
            alt={markerLabel}
            zIndexOffset={isSelected ? 1000 : biz.isFeatured ? 400 : biz.hasActiveOffer ? 200 : 100}
            eventHandlers={{
              add: (e) => {
                e.target.getElement()?.setAttribute("aria-label", markerLabel);
              },
              click: () => onSelectBusiness(biz),
            }}
          >
            <Tooltip direction="top" offset={[0, -40]} opacity={1}>
              <div className="w-52 rounded-xl bg-white text-[#0F172A] p-2 shadow-sm font-sans">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] font-extrabold truncate">{biz.name}</span>
                  <span className="text-[10px] font-bold text-amber-600 shrink-0">★ 4.8</span>
                </div>
                <p className="text-[10px] text-slate-500 truncate mt-0.5">
                  {typeLabel}
                  {dist !== null ? ` • ${dist.toFixed(1)} km` : ""}
                </p>
                {biz.hasActiveOffer && (
                  <div className="mt-1.5 px-2 py-0.5 rounded-md bg-[#FACC15]/25 text-[#0F172A] text-[10px] font-bold truncate">
                    {biz.activeOfferTitle || "Live Offer Today"}
                  </div>
                )}
              </div>
            </Tooltip>
          </Marker>
        );
      })}
    </>
  );
}
