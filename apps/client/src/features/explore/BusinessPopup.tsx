import { Link } from "wouter";
import { BadgeCheck, ChevronRight, Clock, X } from "lucide-react";
import { getBusinessTypeLabel } from "@workspace/shared";
import type { BusinessMapPin } from "@/api/business";
import { haversineDistanceKm, mapBusinessTypeToVariant } from "./BusinessCard";
import { LocalShopIllustration } from "./illustrations/LocalShopIllustration";

interface BusinessPopupProps {
  business: BusinessMapPin;
  referenceCenter: { lat: number; lng: number };
  onClose: () => void;
}

export function BusinessPopup({
  business,
  referenceCenter,
  onClose,
}: BusinessPopupProps) {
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

  return (
    <aside
      aria-label="Selected business"
      className="fixed bottom-[84px] sm:bottom-6 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[365px] z-[1100] bg-white border border-[#EEE4D1] rounded-2xl shadow-xl p-3 flex items-center gap-3"
    >
      {/* Thumbnail */}
      <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#FFF8E8] flex-shrink-0 border border-[#EEE4D1] flex items-center justify-center">
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={business.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <LocalShopIllustration variant={shopVariant} className="w-14 h-12" />
        )}
      </div>

      {/* Details */}
      <Link
        href={`/businesses/${business._id}`}
        className="flex-1 min-w-0 group"
      >
        <div className="flex items-center gap-1">
          <h3 className="font-bold text-sm text-[#202B42] truncate group-hover:underline">
            {business.name}
          </h3>
          {business.isVerified && (
            <BadgeCheck className="w-4 h-4 text-[#2563EB] flex-shrink-0" />
          )}
        </div>
        <p className="text-xs text-[#647084] truncate mt-0.5">
          {typeLabel}
          {distanceKm !== null ? ` • ${distanceKm.toFixed(1)} km` : ""}
        </p>
        {business.isOpenNow !== undefined && business.isOpenNow !== null && (
          <p className="text-xs font-semibold mt-1 flex items-center gap-1">
            <Clock
              className={`w-3 h-3 ${
                business.isOpenNow ? "text-[#269B58]" : "text-[#647084]"
              }`}
            />
            <span className={business.isOpenNow ? "text-[#269B58]" : "text-[#647084]"}>
              {business.isOpenNow ? "Open" : "Closed"}
            </span>
          </p>
        )}
      </Link>

      {/* View Details Arrow & Close */}
      <div className="flex items-center gap-1 flex-shrink-0">
        <Link
          href={`/businesses/${business._id}`}
          aria-label={`View ${business.name} details`}
          className="w-8 h-8 rounded-full bg-[#FFF8E8] hover:bg-[#FAC114] flex items-center justify-center text-[#202B42] transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </Link>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close popup"
          className="w-7 h-7 rounded-full hover:bg-[#FFF3D6] flex items-center justify-center text-[#647084] hover:text-[#202B42]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </aside>
  );
}
