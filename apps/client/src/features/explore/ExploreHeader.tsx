import { Link } from "wouter";
import { MapPin, Search, X, ChevronDown, Crosshair, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { RoleSwitcherDropdown } from "@/components/RoleSwitcherDropdown";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { DecorativeBackground } from "./illustrations/DecorativeBackground";

interface ExploreHeaderProps {
  search: string;
  onSearchChange: (value: string) => void;
  locationLabel: string;
  onOpenLocationModal: () => void;
  onRequestGps: () => void;
  locating: boolean;
  hasUserPos: boolean;
  isLoggedIn: boolean;
}

export function ExploreHeader({
  search,
  onSearchChange,
  locationLabel,
  onOpenLocationModal,
  onRequestGps,
  locating,
  hasUserPos,
  isLoggedIn,
}: ExploreHeaderProps) {
  return (
    <header className="flex-shrink-0 bg-[#FFF8E8] border-b border-[#EEE4D1] z-[1000] relative overflow-hidden">
      <DecorativeBackground variant="header" />
      <div className="relative px-3 sm:px-6 h-[72px] sm:h-[80px] flex items-center gap-2.5 sm:gap-4">
        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-1 flex-shrink-0 group">
          <img
            src="/logo.svg"
            alt="ethye"
            className="w-10 h-10 object-contain group-hover:scale-105 transition-transform"
          />
          <div className="hidden sm:flex flex-col">
            <span className="font-extrabold text-xl tracking-tight text-[#202B42] leading-none">
              Ethye
            </span>
            <span className="text-[10px] font-extrabold tracking-widest text-[#F5A623] uppercase mt-0.5">
              LOCAL HUB
            </span>
          </div>
        </Link>

        {/* Pill Search Bar */}
        <div className="flex-1 max-w-2xl relative min-w-0">
          <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#647084] pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search shops, offers or jobs near you"
            aria-label="Search shops, offers or jobs near you"
            className="pl-10 pr-9 h-10 sm:h-11 rounded-full bg-white border border-[#EEE4D1] shadow-xs focus-visible:border-[#FAC114] focus-visible:ring-2 focus-visible:ring-[#FAC114]/25 text-xs sm:text-sm font-medium text-[#202B42] placeholder:text-[#647084]/75 transition-all"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#647084] hover:text-[#202B42] p-0.5"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
          {/* Combined Location Selector */}
          <button
            type="button"
            onClick={onOpenLocationModal}
            data-testid="area-selector-btn"
            title="Select locality or city"
            className="hidden sm:flex h-10 px-3.5 rounded-full bg-white hover:bg-[#FFF3D6]/50 border border-[#EEE4D1] items-center gap-2 text-xs sm:text-sm font-semibold text-[#202B42] transition-colors max-w-[210px] shadow-2xs"
          >
            <MapPin className="w-4 h-4 text-[#F5A623] flex-shrink-0" />
            <span className="truncate">{locationLabel}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#647084] flex-shrink-0" />
          </button>

          {/* GPS Button */}
          <button
            type="button"
            onClick={onRequestGps}
            disabled={locating}
            title={hasUserPos ? "Re-centre on live GPS location" : "Use current GPS location"}
            className={`h-10 px-3 sm:px-3.5 rounded-full border flex items-center gap-1.5 text-xs sm:text-sm font-semibold transition-all flex-shrink-0 shadow-2xs ${
              hasUserPos
                ? "bg-[#FFF3D6] border-[#FAC114] text-[#202B42]"
                : "bg-white hover:bg-[#FFF3D6]/50 border-[#EEE4D1] text-[#202B42]"
            }`}
          >
            {locating ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#F5A623]" />
            ) : (
              <Crosshair className="w-4 h-4 text-[#202B42]" />
            )}
            <span className="hidden md:inline">GPS</span>
          </button>

          <div className="hidden lg:block">
            <LanguageSwitcher />
          </div>

          {isLoggedIn ? (
            <RoleSwitcherDropdown />
          ) : (
            <Link
              href="/auth"
              className="h-10 px-4 rounded-full bg-[#FAC114] hover:bg-[#F5A623] text-[#202B42] font-bold text-xs sm:text-sm flex items-center justify-center transition-colors shadow-2xs"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
