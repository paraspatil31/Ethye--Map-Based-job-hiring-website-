import { useState } from "react";
import { RefreshCw, ShieldCheck, AlertCircle, ShoppingBag, Briefcase } from "lucide-react";
import type { BusinessMapPin } from "@/api/business";
import type { CityConfig } from "@workspace/shared";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { ExploreTabs, type ExploreTab } from "./ExploreTabs";
import { FilterChips } from "./FilterChips";
import { BusinessCard } from "./BusinessCard";
import { OfferCard } from "./OfferCard";
import { JobCard, type ExploreJob } from "./JobCard";
import { LocalShopIllustration } from "./illustrations/LocalShopIllustration";
import { MiniCityIllustration } from "./illustrations/MiniCityIllustration";
import { DecorativeBackground } from "./illustrations/DecorativeBackground";
import { useRubberBandOverscroll } from "@/hooks/useRubberBandOverscroll";

interface ExploreSidebarProps {
  activeTab: ExploreTab;
  onTabChange: (tab: ExploreTab) => void;
  businesses: BusinessMapPin[];
  jobs: ExploreJob[];
  loading: boolean;
  businessesLoading: boolean;
  error: string | null;
  onRetry: () => void;
  openNow: boolean;
  onToggleOpenNow: () => void;
  hasOffer: boolean;
  onToggleHasOffer: () => void;
  radiusKm: number;
  onRadiusChange: (km: number) => void;
  selectedBusinessId: string | null;
  selectedJobId: string | null;
  savedBusinessIds: Set<string>;
  onToggleSaveBusiness: (id: string) => void;
  onSelectBusiness: (biz: BusinessMapPin) => void;
  onSelectJob: (job: ExploreJob) => void;
  appliedJobIds: Set<string>;
  applyingJobId: string | null;
  onQuickApplyJob: (job: ExploreJob) => void;
  formatDistance: (meters: number) => string;
  referenceCenter: { lat: number; lng: number };
  selectedCity: CityConfig | null;
  enabledCities: CityConfig[];
  onSelectCity: (slug: string) => void;
  searchOnMove: boolean;
  onSearchOnMoveChange: (checked: boolean) => void;
  jobCategory: string;
  onJobCategoryChange: (cat: string) => void;
  jobCategories: Array<{ name: string; count: number }>;
  jobType: string;
  onJobTypeChange: (type: string) => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}

export function ExploreSidebar({
  activeTab,
  onTabChange,
  businesses,
  jobs,
  loading,
  businessesLoading,
  error,
  onRetry,
  openNow,
  onToggleOpenNow,
  hasOffer,
  onToggleHasOffer,
  radiusKm,
  onRadiusChange,
  selectedBusinessId,
  selectedJobId,
  savedBusinessIds,
  onToggleSaveBusiness,
  onSelectBusiness,
  onSelectJob,
  appliedJobIds,
  applyingJobId,
  onQuickApplyJob,
  formatDistance,
  referenceCenter,
  selectedCity,
  enabledCities,
  onSelectCity,
  searchOnMove,
  onSearchOnMoveChange,
  jobCategory,
  onJobCategoryChange,
  jobCategories,
  jobType,
  onJobTypeChange,
  hasActiveFilters,
  onResetFilters,
}: ExploreSidebarProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [bizLimit, setBizLimit] = useState(20);
  const [jobLimit, setJobLimit] = useState(20);
  const { containerRef: sidebarScrollRef, contentStyle: sidebarRubberStyle } =
    useRubberBandOverscroll<HTMLElement>("y", 28);

  const isLoading = activeTab === "jobs" ? loading : businessesLoading;
  const resultCount = activeTab === "jobs" ? jobs.length : businesses.length;
  const countNoun =
    activeTab === "offers"
      ? resultCount === 1
        ? "live offer nearby"
        : "live offers nearby"
      : activeTab === "jobs"
        ? resultCount === 1
          ? "job nearby"
          : "jobs nearby"
        : resultCount === 1
          ? "place nearby"
          : "places nearby";

  return (
    <aside
      ref={sidebarScrollRef}
      className="flex w-full h-full flex-col bg-[#FFF8E8] border-r border-[#EEE4D1] z-10 overflow-y-auto scrollbar-none overscroll-y-contain"
    >
      <div style={sidebarRubberStyle} className="flex flex-col flex-1">
      {/* Top Heading & Illustration */}
      <div className="relative flex-shrink-0 px-5 pt-5 pb-3.5 space-y-3.5 border-b border-[#EEE4D1] bg-[#FFF8E8]">
        <DecorativeBackground variant="sidebar" />
        <div className="relative flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-[22px] font-extrabold text-[#202B42] tracking-tight leading-tight">
              Explore nearby
            </h1>
            <p className="text-xs sm:text-sm text-[#647084] mt-0.5">
              Discover what&apos;s around you
            </p>
          </div>

          <LocalShopIllustration variant="general" className="w-45 h-32 -my-7 -mr-2 flex-shrink-0" />
        </div>

        {/* 3 Equally Accessible Tabs */}
        <ExploreTabs activeTab={activeTab} onTabChange={onTabChange} />

        {/* Quick Filter Chips */}
        <FilterChips
          activeTab={activeTab}
          openNow={openNow}
          onToggleOpenNow={onToggleOpenNow}
          hasOffer={hasOffer}
          onToggleHasOffer={onToggleHasOffer}
          radiusKm={radiusKm}
          onQuickRadius5Km={() => onRadiusChange(radiusKm === 5 ? 10 : 5)}
          onOpenAdvancedFilters={() => setAdvancedOpen((v) => !v)}
          hasActiveAdvancedFilters={advancedOpen || Boolean(selectedCity) || radiusKm !== 5 || jobCategory !== "all" || jobType !== "all"}
          jobCategories={jobCategories}
          jobCategory={jobCategory}
          onJobCategoryChange={onJobCategoryChange}
        />

        {/* Collapsible Advanced Filters */}
        {advancedOpen && (
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3 text-xs ethye-mask-reveal-y">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-semibold text-slate-700">
                <span>Search radius</span>
                <span className="font-bold text-slate-900">{radiusKm} km</span>
              </div>
              <Slider
                aria-label="Search radius in kilometres"
                min={1}
                max={50}
                step={1}
                value={[radiusKm]}
                onValueChange={(v) => onRadiusChange(v[0] ?? 5)}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <label htmlFor="sidebar-city-select" className="font-semibold text-slate-700">
                City
              </label>
              <select
                id="sidebar-city-select"
                data-testid="city-selector"
                value={selectedCity?.slug || ""}
                onChange={(e) => onSelectCity(e.target.value)}
                className="h-8 px-2.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800"
              >
                <option value="">All Cities</option>
                {enabledCities.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {activeTab === "jobs" && (
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Job category"
                  value={jobCategory}
                  onChange={(e) => onJobCategoryChange(e.target.value)}
                  className="h-8 px-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800"
                >
                  <option value="all">All categories</option>
                  {jobCategories.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.count})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Job type"
                  value={jobType}
                  onChange={(e) => onJobTypeChange(e.target.value)}
                  className="h-8 px-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800"
                >
                  <option value="all">All types</option>
                  <option value="full-time">Full-time</option>
                  <option value="part-time">Part-time</option>
                  <option value="contract">Contract</option>
                  <option value="freelance">Freelance</option>
                  <option value="daily-wage">Daily Wage</option>
                </select>
              </div>
            )}

            <div className="flex items-center justify-between pt-1 border-t border-slate-200/70">
              <label htmlFor="sidebar-search-move" className="font-semibold text-slate-700 cursor-pointer">
                Search as map moves
              </label>
              <Switch
                id="sidebar-search-move"
                checked={searchOnMove}
                onCheckedChange={onSearchOnMoveChange}
              />
            </div>
          </div>
        )}

        {/* Result Count Row */}
        <div className="relative flex items-center justify-between text-xs pt-0.5">
          <span className="font-bold text-[#202B42]">
            {isLoading ? "Searching nearby…" : `${resultCount} ${countNoun}`}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="text-xs font-bold text-[#F5A623] hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Results List */}
      <div className="flex-1 p-4 space-y-3 bg-[#FFF8E8]/60">
        {selectedCity && (
          <div
            data-testid="cross-city-safety-note"
            className="px-3 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2"
          >
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
            <div>
              <p className="font-bold">{selectedCity.name} — Verified Employers Only</p>
              <p className="text-[11px] text-emerald-800">{selectedCity.safetyNote}</p>
            </div>
          </div>
        )}

        {error ? (
          <div className="p-6 rounded-2xl bg-white border border-red-200 text-center space-y-2">
            <AlertCircle className="w-7 h-7 text-red-500 mx-auto" />
            <p className="text-sm font-bold text-slate-900">Could not load results</p>
            <p className="text-xs text-slate-500">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 h-8 px-4 rounded-full bg-[#FAC114] text-slate-900 font-bold text-xs inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : isLoading ? (
          <div
            role="status"
            aria-live="polite"
            aria-busy="true"
            aria-label="Loading nearby results"
            className="space-y-3"
          >
            <span className="sr-only">Loading nearby results…</span>
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="rounded-2xl bg-white border border-slate-200 p-3.5 animate-pulse space-y-3"
              >
                <div className="flex gap-3">
                  <div className="w-24 h-24 rounded-xl bg-slate-200 flex-shrink-0" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-4 bg-slate-200 rounded w-3/4" />
                    <div className="h-3 bg-slate-100 rounded w-1/2" />
                    <div className="h-3 bg-slate-100 rounded w-2/3" />
                  </div>
                </div>
                <div className="h-9 bg-slate-200 rounded-xl w-full" />
              </div>
            ))}
          </div>
        ) : resultCount === 0 ? (
          <div className="py-10 px-4 rounded-2xl bg-white border border-[#EEE4D1] text-center space-y-2.5 shadow-2xs">
            {activeTab === "businesses" ? (
              <>
                <MiniCityIllustration className="w-44 h-28 mx-auto" />
                <p className="text-sm font-bold text-[#202B42]">No shops found nearby</p>
                <p className="text-xs text-[#647084]">Try expanding your search radius.</p>
              </>
            ) : activeTab === "offers" ? (
              <>
                <div className="w-12 h-12 rounded-2xl bg-[#FFF3D6] text-[#F5A623] flex items-center justify-center mx-auto">
                  <ShoppingBag className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-[#202B42]">No offers available nearby</p>
                <p className="text-xs text-[#647084]">Try expanding your search radius or clearing filters.</p>
              </>
            ) : (
              <>
                <div className="w-12 h-12 rounded-2xl bg-[#FFF3D6] text-[#202B42] flex items-center justify-center mx-auto">
                  <Briefcase className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-[#202B42]">No jobs found nearby</p>
                <p className="text-xs text-[#647084]">Try expanding your search radius.</p>
              </>
            )}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="h-9 px-4 rounded-full bg-[#FAC114] hover:bg-[#F5A623] text-[#202B42] font-bold text-xs transition-colors"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : activeTab === "businesses" ? (
          <>
            {businesses.slice(0, bizLimit).map((biz) => (
              <BusinessCard
                key={biz._id}
                business={biz}
                isSelected={selectedBusinessId === biz._id}
                isSaved={savedBusinessIds.has(biz._id)}
                referenceCenter={referenceCenter}
                onSelect={onSelectBusiness}
                onToggleSave={onToggleSaveBusiness}
              />
            ))}
            {businesses.length > bizLimit && (
              <button
                type="button"
                onClick={() => setBizLimit((n) => n + 20)}
                className="w-full h-9 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
              >
                Show more ({businesses.length - bizLimit} remaining)
              </button>
            )}
          </>
        ) : activeTab === "offers" ? (
          <>
            {businesses.slice(0, bizLimit).map((biz) => (
              <OfferCard
                key={biz._id}
                business={biz}
                isSelected={selectedBusinessId === biz._id}
                referenceCenter={referenceCenter}
                onSelect={onSelectBusiness}
              />
            ))}
            {businesses.length > bizLimit && (
              <button
                type="button"
                onClick={() => setBizLimit((n) => n + 20)}
                className="w-full h-9 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
              >
                Show more ({businesses.length - bizLimit} remaining)
              </button>
            )}
          </>
        ) : (
          <>
            {jobs.slice(0, jobLimit).map((job) => (
              <JobCard
                key={job.id}
                job={job}
                isSelected={selectedJobId === job.id}
                isApplied={appliedJobIds.has(job.id)}
                isApplying={applyingJobId === job.id}
                formatDistance={formatDistance}
                onSelect={onSelectJob}
                onQuickApply={onQuickApplyJob}
              />
            ))}
            {jobs.length > jobLimit && (
              <button
                type="button"
                onClick={() => setJobLimit((n) => n + 20)}
                className="w-full h-9 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
              >
                Show more ({jobs.length - jobLimit} remaining)
              </button>
            )}
          </>
        )}
      </div>
      </div>
    </aside>
  );
}
