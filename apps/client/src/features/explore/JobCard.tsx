import { Link } from "wouter";
import { MapPin, IndianRupee, Clock, CheckCircle2, ArrowRight, Loader2 } from "lucide-react";

export interface ExploreJob {
  id: string;
  title: string;
  company: string;
  category: string;
  type: string;
  salary: string;
  distanceM: number;
  skills: string[];
  posted: string;
  lat: number;
  lng: number;
  color: string;
  logo: string;
  resumePolicy?: "none" | "required" | "optional";
}

interface JobCardProps {
  job: ExploreJob;
  isSelected: boolean;
  isApplied: boolean;
  isApplying: boolean;
  formatDistance: (meters: number) => string;
  onSelect: (job: ExploreJob) => void;
  onQuickApply: (job: ExploreJob) => void;
}

export function JobCard({
  job,
  isSelected,
  isApplied,
  isApplying,
  formatDistance,
  onSelect,
  onQuickApply,
}: JobCardProps) {
  return (
    <div
      role="button"
      tabIndex={0}
      data-testid="job-card"
      onClick={() => onSelect(job)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(job);
        }
      }}
      className={`w-full text-left rounded-2xl bg-white border p-3.5 transition-all cursor-pointer ${
        isSelected
          ? "border-[#FAC114] ring-2 ring-[#FAC114]/35 shadow-md"
          : "border-[#EEE4D1] hover:border-[#FAC114]/70 shadow-2xs hover:shadow-sm"
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-xl bg-[#FFF3D6] border border-[#EEE4D1] text-[#202B42] flex items-center justify-center text-xs font-black flex-shrink-0">
          {job.logo}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-bold text-sm text-[#202B42] truncate leading-snug">
            {job.title}
          </h3>
          <p className="text-xs text-[#647084] font-medium truncate">{job.company}</p>

          <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
            <span className="inline-flex items-center gap-0.5 font-bold text-[#269B58] bg-[#269B58]/10 border border-[#269B58]/25 px-2 py-0.5 rounded-full">
              <IndianRupee className="w-3 h-3" />
              {job.salary}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#FFF8E8] border border-[#EEE4D1] text-[#202B42] font-semibold text-[11px] capitalize">
              {job.type}
            </span>
            <span className="inline-flex items-center gap-1 text-[#647084] text-[11px]">
              <MapPin className="w-3 h-3 text-[#F5A623]" />
              {formatDistance(job.distanceM)}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 mt-3">
        {isApplied ? (
          <div className="flex-1 h-9 rounded-xl bg-[#269B58]/10 border border-[#269B58]/25 text-[#269B58] font-bold text-xs flex items-center justify-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Applied</span>
          </div>
        ) : (
          <button
            type="button"
            disabled={isApplying}
            onClick={(e) => {
              e.stopPropagation();
              onQuickApply(job);
            }}
            className="flex-1 h-9 rounded-xl bg-[#FAC114] hover:bg-[#F5A623] text-[#202B42] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
          >
            {isApplying ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Clock className="w-3.5 h-3.5" />
            )}
            <span>Quick Apply</span>
          </button>
        )}

        <Link
          href={`/jobs/${job.id}`}
          onClick={(e) => e.stopPropagation()}
          className="h-9 px-3 rounded-xl border border-[#EEE4D1] hover:bg-[#FFF8E8] text-[#202B42] font-semibold text-xs flex items-center justify-center gap-1 transition-colors"
        >
          <span>Details</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
