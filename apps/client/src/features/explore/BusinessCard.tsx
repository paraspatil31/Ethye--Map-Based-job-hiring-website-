import { Link } from "wouter";
import {
  MapPin,
  Clock,
  BadgeCheck,
  Bookmark,
  Tag,
  ChevronRight,
  ArrowRight,
} from "lucide-react";
import { getBusinessTypeLabel } from "@workspace/shared";
import type { BusinessMapPin } from "@/api/business";
import {
  LocalShopIllustration,
  type ShopIllustrationVariant,
} from "./illustrations/LocalShopIllustration";

export function mapBusinessTypeToVariant(businessType?: string): ShopIllustrationVariant {
  switch (businessType) {
    case "grocery_kirana":
      return "grocery";
    case "food_cafe":
      return "cafe";
    case "pharmacy_clinic":
      return "medical";
    case "fashion_clothing":
      return "fashion";
    case "electronics_mobile":
      return "electronics";
    case "home_hardware":
    case "auto_repair":
    case "salon_beauty":
      return "services";
    default:
      return "general";
  }
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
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

export function extractShortLocality(address?: string): string {
  if (!address) return "Nearby";
  const parts = address
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) return parts[parts.length - 2] || parts[0]!;
  return parts[0] || "Nearby";
}

interface BusinessCardProps {
  business: BusinessMapPin;
  isSelected: boolean;
  isSaved: boolean;
  referenceCenter: { lat: number; lng: number };
  onSelect: (biz: BusinessMapPin) => void;
  onToggleSave: (id: string) => void;
}

export function BusinessCard({
  business,
  isSelected,
  isSaved,
  referenceCenter,
  onSelect,
  onToggleSave,
}: BusinessCardProps) {
  const typeLabel = business.businessType
    ? getBusinessTypeLabel(business.businessType, "en")
    : business.category;
  const shopVariant = mapBusinessTypeToVariant(business.businessType);

  const coords = business.coordinates;
  const distanceKm =
    coords && coords.length === 2
      ? haversineDistanceKm(referenceCenter.lat, referenceCenter.lng, coords[1], coords[0])
      : null;

  const thumbUrl = business.bannerImage || business.logo;
  const locality = extractShortLocality(business.address);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(business)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(business);
        }
      }}
      className={`w-full text-left rounded-2xl bg-white border p-3.5 transition-all cursor-pointer ${
        isSelected
          ? "border-[#FAC114] ring-2 ring-[#FAC114]/35 shadow-md"
          : "border-[#EEE4D1] hover:border-[#FAC114]/70 shadow-2xs hover:shadow-sm"
      }`}
    >
      <div className="flex gap-3">
        {/* Left Square Thumbnail */}
        <div className="w-24 h-24 rounded-xl overflow-hidden bg-[#FFF8E8] flex-shrink-0 border border-[#EEE4D1] relative flex items-center justify-center">
          {thumbUrl ? (
            <img
              src={thumbUrl}
              alt={business.name}
              loading="lazy"
              className="w-full h-full object-cover"
            />
          ) : (
            <LocalShopIllustration variant={shopVariant} className="w-20 h-16" />
          )}
        </div>

        {/* Right Info Stack */}
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex items-center gap-1">
              <h3 className="font-bold text-[15px] text-[#202B42] truncate leading-snug">
                {business.name}
              </h3>
              {business.isVerified && (
                <BadgeCheck
                  className="w-4 h-4 text-[#2563EB] flex-shrink-0"
                  aria-label="Verified business"
                />
              )}
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(business._id);
              }}
              aria-label={isSaved ? "Remove bookmark" : "Save business"}
              aria-pressed={isSaved}
              className="p-1 -mr-1 -mt-0.5 rounded-lg text-[#647084] hover:text-[#202B42] hover:bg-[#FFF3D6]/70 transition-colors flex-shrink-0"
            >
              <Bookmark
                className={`w-4 h-4 ${isSaved ? "fill-[#FAC114] text-[#F5A623]" : ""}`}
              />
            </button>
          </div>

          <p className="text-xs text-[#647084] font-medium truncate">{typeLabel}</p>

          <div className="flex items-center gap-1 text-xs text-[#647084] mt-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#F5A623] flex-shrink-0" />
            <span className="truncate">
              {distanceKm !== null ? `${distanceKm.toFixed(1)} km • ` : ""}
              {locality}
            </span>
          </div>

          {business.isOpenNow !== undefined && business.isOpenNow !== null && (
            <div className="flex items-center gap-1 text-xs font-semibold mt-1">
              <Clock
                className={`w-3.5 h-3.5 flex-shrink-0 ${
                  business.isOpenNow ? "text-[#269B58]" : "text-[#647084]"
                }`}
              />
              <span className={business.isOpenNow ? "text-[#269B58]" : "text-[#647084]"}>
                {business.isOpenNow ? "Open" : "Closed"}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Active Offer Pill */}
      {business.hasActiveOffer && (
        <Link
          href={`/businesses/${business._id}`}
          onClick={(e) => e.stopPropagation()}
          className="mt-2.5 px-2.5 py-1.5 rounded-xl bg-[#FFF8E8] border border-[#EEE4D1] flex items-center justify-between gap-2 text-xs font-semibold text-[#202B42] hover:bg-[#FFF3D6] transition-colors"
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <Tag className="w-3.5 h-3.5 text-[#F5A623] flex-shrink-0" />
            <span className="truncate">
              {business.activeOfferTitle || "Live offer available"}
            </span>
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-[#647084] flex-shrink-0" />
        </Link>
      )}

      {/* Primary Action */}
      <Link
        href={`/businesses/${business._id}`}
        onClick={(e) => e.stopPropagation()}
        className="mt-2.5 w-full h-9 rounded-xl bg-[#FAC114] hover:bg-[#F5A623] text-[#202B42] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
      >
        <span>View details</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </Link>
    </div>
  );
}
