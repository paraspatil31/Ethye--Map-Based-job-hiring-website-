import { Link } from "wouter";
import { Tag, MapPin, Clock, BadgeCheck, ArrowRight } from "lucide-react";
import { getBusinessTypeLabel } from "@workspace/shared";
import type { BusinessMapPin } from "@/api/business";
import {
  haversineDistanceKm,
  extractShortLocality,
  mapBusinessTypeToVariant,
} from "./BusinessCard";
import { LocalShopIllustration } from "./illustrations/LocalShopIllustration";

interface OfferCardProps {
  business: BusinessMapPin;
  isSelected: boolean;
  referenceCenter: { lat: number; lng: number };
  onSelect: (biz: BusinessMapPin) => void;
}

export function OfferCard({
  business,
  isSelected,
  referenceCenter,
  onSelect,
}: OfferCardProps) {
  const typeLabel = business.businessType
    ? getBusinessTypeLabel(business.businessType, "en")
    : business.category;
  const shopVariant = mapBusinessTypeToVariant(business.businessType);
  const coords = business.coordinates;
  const distanceKm =
    coords && coords.length === 2
      ? haversineDistanceKm(referenceCenter.lat, referenceCenter.lng, coords[1], coords[0])
      : null;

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
      {/* Offer Highlight Banner */}
      <div className="px-3 py-2 rounded-xl bg-[#FFF8E8] border border-[#EEE4D1] flex items-center gap-2 mb-3">
        <div className="w-7 h-7 rounded-lg bg-[#FAC114] text-[#202B42] flex items-center justify-center flex-shrink-0">
          <Tag className="w-3.5 h-3.5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-extrabold text-[#202B42] truncate">
            {business.activeOfferTitle || "Special local offer"}
          </p>
          <p className="text-[10px] font-semibold text-[#F5A623]">
            Active now • In-store offer
          </p>
        </div>
      </div>

      {/* Business Summary */}
      <div className="flex items-center gap-2.5">
        <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#FFF8E8] flex-shrink-0 border border-[#EEE4D1] flex items-center justify-center">
          {business.bannerImage || business.logo ? (
            <img
              src={business.bannerImage || business.logo}
              alt={business.name}
              loading="lazy"
              className="w-full h-full object-cover"
            />
          ) : (
            <LocalShopIllustration variant={shopVariant} className="w-11 h-9" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <h3 className="font-bold text-sm text-[#202B42] truncate">{business.name}</h3>
            {business.isVerified && (
              <BadgeCheck className="w-3.5 h-3.5 text-[#2563EB] flex-shrink-0" />
            )}
          </div>
          <p className="text-[11px] text-[#647084] truncate">{typeLabel}</p>
          <div className="flex items-center gap-2.5 text-[11px] text-[#647084] mt-0.5">
            <span className="inline-flex items-center gap-1 truncate">
              <MapPin className="w-3 h-3 text-[#F5A623]" />
              {distanceKm !== null ? `${distanceKm.toFixed(1)} km` : extractShortLocality(business.address)}
            </span>
            {business.isOpenNow !== undefined && business.isOpenNow !== null && (
              <span
                className={`inline-flex items-center gap-1 font-semibold ${
                  business.isOpenNow ? "text-[#269B58]" : "text-[#647084]"
                }`}
              >
                <Clock className="w-3 h-3" />
                {business.isOpenNow ? "Open" : "Closed"}
              </span>
            )}
          </div>
        </div>
      </div>

      <Link
        href={`/businesses/${business._id}`}
        onClick={(e) => e.stopPropagation()}
        className="mt-3 w-full h-9 rounded-xl bg-[#FAC114] hover:bg-[#F5A623] text-[#202B42] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
      >
        <span>View offer & shop</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </Link>
    </div>
  );
}
