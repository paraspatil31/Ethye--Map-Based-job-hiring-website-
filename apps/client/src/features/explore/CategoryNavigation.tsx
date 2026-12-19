import { useEffect, useRef, useState } from "react";
import {
  LayoutGrid,
  ShoppingCart,
  Utensils,
  PlusCircle,
  Wrench,
  MoreHorizontal,
  ChevronDown,
} from "lucide-react";
import { BUSINESS_TYPE_METADATA, type BusinessTypeSlug } from "@workspace/shared";

interface CategoryNavigationProps {
  selectedBusinessType: string;
  onSelectBusinessType: (slug: string) => void;
}

const PRIMARY_CATEGORIES: Array<{
  slug: string;
  label: string;
  icon: typeof LayoutGrid;
}> = [
  { slug: "", label: "All", icon: LayoutGrid },
  { slug: "grocery_kirana", label: "Grocery", icon: ShoppingCart },
  { slug: "food_cafe", label: "Food", icon: Utensils },
  { slug: "pharmacy_clinic", label: "Healthcare", icon: PlusCircle },
  { slug: "home_hardware", label: "Services", icon: Wrench },
];

const EXTRA_CATEGORIES = BUSINESS_TYPE_METADATA.filter(
  (m) =>
    !["grocery_kirana", "food_cafe", "pharmacy_clinic", "home_hardware"].includes(m.slug)
);

export function CategoryNavigation({
  selectedBusinessType,
  onSelectBusinessType,
}: CategoryNavigationProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 120, left: 16 });
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        moreBtnRef.current &&
        !moreBtnRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setMoreOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [moreOpen]);

  const toggleMore = () => {
    if (!moreOpen && moreBtnRef.current) {
      const rect = moreBtnRef.current.getBoundingClientRect();
      const maxLeft = Math.max(12, window.innerWidth - 256);
      setMenuPos({
        top: rect.bottom + 8,
        left: Math.min(rect.left, maxLeft),
      });
    }
    setMoreOpen((v) => !v);
  };

  const isExtraSelected = EXTRA_CATEGORIES.some((c) => c.slug === selectedBusinessType);
  const selectedExtraLabel = isExtraSelected
    ? EXTRA_CATEGORIES.find((c) => c.slug === selectedBusinessType)?.labels.en
    : null;

  return (
    <div className="flex-shrink-0 bg-[#FFF8E8] border-b border-[#EEE4D1] px-3 sm:px-6 py-2.5 relative z-[990]">
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none flex-nowrap">
        {PRIMARY_CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const isActive = selectedBusinessType === cat.slug;
          return (
            <button
              key={cat.slug || "all"}
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onSelectBusinessType(isActive && cat.slug !== "" ? "" : cat.slug);
              }}
              className={`flex-shrink-0 h-9 px-4 rounded-full text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all whitespace-nowrap shadow-2xs ${
                isActive
                  ? "bg-[#FAC114] text-[#202B42]"
                  : "bg-white border border-[#EEE4D1] text-[#202B42] hover:bg-[#FFF3D6]/60"
              }`}
            >
              <Icon className="w-4 h-4 flex-shrink-0" strokeWidth={2.2} />
              <span>{cat.label}</span>
            </button>
          );
        })}

        {/* More Dropdown Chip */}
        <button
          ref={moreBtnRef}
          type="button"
          onClick={toggleMore}
          aria-expanded={moreOpen}
          className={`flex-shrink-0 h-9 px-4 rounded-full text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all whitespace-nowrap shadow-2xs ${
            isExtraSelected
              ? "bg-[#FAC114] text-[#202B42]"
              : "bg-white border border-[#EEE4D1] text-[#202B42] hover:bg-[#FFF3D6]/60"
          }`}
        >
          <MoreHorizontal className="w-4 h-4 flex-shrink-0" />
          <span>{selectedExtraLabel || "More"}</span>
          <ChevronDown className="w-3.5 h-3.5 opacity-70" />
        </button>
      </div>

      {moreOpen && (
        <div
          ref={menuRef}
          style={{ top: menuPos.top, left: menuPos.left }}
          className="fixed w-60 bg-white border border-[#EEE4D1] rounded-2xl shadow-xl p-1.5 z-[1200] max-h-72 overflow-y-auto"
        >
          {EXTRA_CATEGORIES.map((item) => {
            const active = selectedBusinessType === item.slug;
            return (
              <button
                key={item.slug}
                type="button"
                onClick={() => {
                  onSelectBusinessType(active ? "" : (item.slug as BusinessTypeSlug));
                  setMoreOpen(false);
                }}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                  active
                    ? "bg-[#FAC114]/25 text-slate-900 font-bold"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span>{item.labels.en}</span>
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
