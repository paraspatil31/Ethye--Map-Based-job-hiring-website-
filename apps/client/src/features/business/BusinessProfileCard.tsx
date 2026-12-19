import { Link } from "wouter";
import { MapPin, Clock, ShieldCheck, Tag, ExternalLink, X, Navigation } from "lucide-react";
import { getBusinessTypeLabel } from "@workspace/shared";
import { Button } from "@/components/ui/button";
import type { BusinessMapPin } from "@/api/business";

interface BusinessProfileCardProps {
  business: BusinessMapPin;
  userPos?: { lat: number; lng: number } | null;
  onClose: () => void;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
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

/**
 * BIZ-005: Business Profile Card displayed when clicking a business pin or banner on the map.
 * Distance is computed client-side only (Decision D2).
 */
export function BusinessProfileCard({
  business,
  userPos,
  onClose,
}: BusinessProfileCardProps) {
  const coords = business.coordinates;
  const distanceKm =
    userPos && coords && coords.length === 2
      ? haversineKm(userPos.lat, userPos.lng, coords[1], coords[0])
      : null;

  return (
    <aside
      aria-label="Business details"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 sm:w-96 z-[1100] bg-card border border-border rounded-3xl shadow-2xl p-5 space-y-3.5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap mb-1">
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
              {business.businessType
                ? getBusinessTypeLabel(business.businessType, "en")
                : business.category}
            </span>
            {business.isFeatured && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500 text-slate-950">
                ★ Featured
              </span>
            )}
            {business.isVerified && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <ShieldCheck className="w-3 h-3" /> Verified
              </span>
            )}
            {business.isOpenNow !== undefined && business.isOpenNow !== null && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                  business.isOpenNow
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-slate-100 text-slate-700 border-slate-200"
                }`}
              >
                <Clock className="w-3 h-3" />
                {business.isOpenNow ? "Open now" : "Closed"}
              </span>
            )}
          </div>
          <h3 className="font-bold text-base text-foreground truncate">{business.name}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close business card"
          className="p-1.5 rounded-full hover:bg-secondary text-muted-foreground"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs text-muted-foreground flex items-start gap-1.5">
        <MapPin className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
        <span>
          {business.address}
          {distanceKm !== null && (
            <span className="ml-1.5 font-semibold text-foreground">
              ({distanceKm.toFixed(1)} km away)
            </span>
          )}
        </span>
      </p>

      {business.hasActiveOffer && (
        <div className="p-2.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs font-semibold text-amber-900">
          <Tag className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{business.activeOfferTitle || "Live offer available"}</span>
        </div>
      )}

      <div className="flex items-center gap-2 pt-1">
        <Button asChild size="sm" className="flex-1 rounded-xl font-bold text-xs gap-1.5">
          <Link href={`/businesses/${business._id}`}>
            <span>View Full Page</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </Button>
        {coords && coords.length === 2 && (
          <Button
            asChild
            size="sm"
            variant="outline"
            className="rounded-xl text-xs gap-1.5"
          >
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${coords[1]},${coords[0]}`}
              target="_blank"
              rel="noreferrer"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Directions</span>
            </a>
          </Button>
        )}
      </div>
    </aside>
  );
}
