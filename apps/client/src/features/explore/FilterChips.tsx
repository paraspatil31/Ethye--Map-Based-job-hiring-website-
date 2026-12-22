import { Star, MapPin, SlidersHorizontal } from "lucide-react";
import type { ExploreTab } from "./ExploreTabs";

interface FilterChipsProps {
  activeTab: ExploreTab;
  openNow: boolean;
  onToggleOpenNow: () => void;
  hasOffer: boolean;
  onToggleHasOffer: () => void;
  radiusKm: number;
  onQuickRadius5Km: () => void;
  onOpenAdvancedFilters: () => void;
  hasActiveAdvancedFilters: boolean;
  jobCategories?: Array<{ name: string; count: number }>;
  jobCategory?: string;
  onJobCategoryChange?: (category: string) => void;
}

export function FilterChips({
  activeTab,
  openNow,
  onToggleOpenNow,
  hasOffer,
  onToggleHasOffer,
  radiusKm,
  onQuickRadius5Km,
  onOpenAdvancedFilters,
  hasActiveAdvancedFilters,
  jobCategories = [],
  jobCategory = "all",
  onJobCategoryChange,
}: FilterChipsProps) {
  const is5Km = radiusKm === 5;

  return (
    <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none flex-nowrap">
      {activeTab === "jobs" && onJobCategoryChange && jobCategories.length > 0 && (
        <>
          <button
            type="button"
            aria-pressed={jobCategory === "all"}
            onClick={() => onJobCategoryChange("all")}
            className={`flex-shrink-0 h-8 px-3 rounded-full text-xs font-semibold border transition-colors ${
              jobCategory === "all"
                ? "bg-[#FFF3D6] border-[#FAC114] text-[#202B42]"
                : "bg-white border-[#EEE4D1] text-[#202B42] hover:bg-[#FFF3D6]/50"
            }`}
          >
            All
          </button>
          {jobCategories.map((cat) => {
            const isSelected = jobCategory.toLowerCase() === cat.name.toLowerCase();
            return (
              <button
                key={cat.name}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onJobCategoryChange(isSelected ? "all" : cat.name)}
                className={`flex-shrink-0 h-8 px-3 rounded-full text-xs font-semibold border transition-colors ${
                  isSelected
                    ? "bg-[#FFF3D6] border-[#FAC114] text-[#202B42]"
                    : "bg-white border-[#EEE4D1] text-[#202B42] hover:bg-[#FFF3D6]/50"
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </>
      )}

      {activeTab !== "jobs" && (
        <>
          <button
            type="button"
            aria-pressed={openNow}
            onClick={onToggleOpenNow}
            className={`flex-shrink-0 h-8 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
              openNow
                ? "bg-[#269B58]/10 border-[#269B58] text-[#269B58]"
                : "bg-white border-[#EEE4D1] text-[#202B42] hover:bg-[#FFF3D6]/50"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-[#269B58] flex-shrink-0" />
            <span>Open now</span>
          </button>

          <button
            type="button"
            aria-pressed={hasOffer}
            onClick={onToggleHasOffer}
            className={`flex-shrink-0 h-8 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
              hasOffer
                ? "bg-[#FFF3D6] border-[#FAC114] text-[#202B42]"
                : "bg-white border-[#EEE4D1] text-[#202B42] hover:bg-[#FFF3D6]/50"
            }`}
          >
            <Star
              className="w-3.5 h-3.5 flex-shrink-0 fill-[#FAC114] text-[#F5A623]"
            />
            <span>Has offers</span>
          </button>
        </>
      )}

      <button
        type="button"
        aria-pressed={is5Km}
        onClick={onQuickRadius5Km}
        className={`flex-shrink-0 h-8 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
          is5Km
            ? "bg-[#FFF3D6] border-[#FAC114] text-[#202B42]"
            : "bg-white border-[#EEE4D1] text-[#202B42] hover:bg-[#FFF3D6]/50"
        }`}
      >
        <MapPin className="w-3.5 h-3.5 text-[#F5A623] flex-shrink-0" />
        <span>Within {radiusKm} km</span>
      </button>

      <button
        type="button"
        onClick={onOpenAdvancedFilters}
        title="Advanced filters"
        aria-label="Advanced filters"
        className={`flex-shrink-0 w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
          hasActiveAdvancedFilters
            ? "bg-[#FAC114] border-[#FAC114] text-[#202B42]"
            : "bg-white border-[#EEE4D1] text-[#202B42] hover:bg-[#FFF3D6]/50"
        }`}
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
