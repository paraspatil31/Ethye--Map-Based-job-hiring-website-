import { Store, Tag, Briefcase } from "lucide-react";

export type ExploreTab = "businesses" | "offers" | "jobs";

interface ExploreTabsProps {
  activeTab: ExploreTab;
  onTabChange: (tab: ExploreTab) => void;
}

const TABS: Array<{ id: ExploreTab; label: string; icon: typeof Store }> = [
  { id: "businesses", label: "Businesses", icon: Store },
  { id: "offers", label: "Offers", icon: Tag },
  { id: "jobs", label: "Jobs", icon: Briefcase },
];

export function ExploreTabs({ activeTab, onTabChange }: ExploreTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Explore sections"
      className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#FFF3D6] border border-[#EEE4D1]"
    >
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onTabChange(tab.id)}
            className={`h-9 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all ${
              isActive
                ? "bg-[#FAC114] text-[#202B42] shadow-xs"
                : "text-[#202B42]/75 hover:text-[#202B42] hover:bg-white/60"
            }`}
          >
            <Icon className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={2.2} />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
