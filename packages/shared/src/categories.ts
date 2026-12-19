/**
 * Category Definitions & Localized Label Helpers (I18N-001)
 */

export const CATEGORY_SLUGS = [
  "retail_shop",
  "delivery_driver",
  "cook_kitchen",
  "waiter_hospitality",
  "salon_beauty",
  "security_facility",
  "office_admin",
  "telecaller_bpo",
  "tailor_garment",
  "housekeeping_cleaning",
  "technician_electrician",
  "warehouse_logistics",
  "teaching_tutor",
  "healthcare_nursing",
  "sales_marketing",
  "other_local",
] as const;

export type CategorySlug = (typeof CATEGORY_SLUGS)[number];

export interface CategoryMetadata {
  slug: CategorySlug;
  defaultTitle: string;
  icon: string;
  color: string;
}

export const CATEGORY_METADATA: readonly CategoryMetadata[] = [
  { slug: "retail_shop", defaultTitle: "Retail & Shop", icon: "Store", color: "#F59E0B" },
  { slug: "delivery_driver", defaultTitle: "Delivery & Driver", icon: "Truck", color: "#3B82F6" },
  { slug: "cook_kitchen", defaultTitle: "Cook & Kitchen", icon: "Coffee", color: "#EF4444" },
  { slug: "waiter_hospitality", defaultTitle: "Waiter & Hospitality", icon: "Utensils", color: "#EC4899" },
  { slug: "salon_beauty", defaultTitle: "Salon & Beauty", icon: "Sparkles", color: "#8B5CF6" },
  { slug: "security_facility", defaultTitle: "Security & Facility", icon: "Shield", color: "#64748B" },
  { slug: "office_admin", defaultTitle: "Office & Admin", icon: "FileText", color: "#0EA5E9" },
  { slug: "telecaller_bpo", defaultTitle: "Telecaller & BPO", icon: "Headphones", color: "#14B8A6" },
  { slug: "tailor_garment", defaultTitle: "Tailor & Garment", icon: "Scissors", color: "#F97316" },
  { slug: "housekeeping_cleaning", defaultTitle: "Housekeeping & Cleaning", icon: "Sparkles", color: "#10B981" },
  { slug: "technician_electrician", defaultTitle: "Technician & Electrician", icon: "Wrench", color: "#FBBF24" },
  { slug: "warehouse_logistics", defaultTitle: "Warehouse & Logistics", icon: "Package", color: "#6366F1" },
  { slug: "teaching_tutor", defaultTitle: "Teaching & Tutor", icon: "BookOpen", color: "#06B6D4" },
  { slug: "healthcare_nursing", defaultTitle: "Healthcare & Nursing", icon: "HeartPulse", color: "#F43F5E" },
  { slug: "sales_marketing", defaultTitle: "Sales & Marketing", icon: "Target", color: "#D946EF" },
  { slug: "other_local", defaultTitle: "Other Local Jobs", icon: "Briefcase", color: "#64748B" },
] as const;

export const LEGACY_STRING_TO_SLUG: Record<string, CategorySlug> = {
  "Retail & Shop Assistant": "retail_shop",
  "Retail & Shop": "retail_shop",
  "Delivery & Driving": "delivery_driver",
  "Delivery & Driver": "delivery_driver",
  "Restaurant & Café": "cook_kitchen",
  "Cook & Kitchen": "cook_kitchen",
  "Waiter & Hospitality": "waiter_hospitality",
  "Salon & Beauty": "salon_beauty",
  "Security Guard": "security_facility",
  "Security & Facility": "security_facility",
  "Office & Data Entry": "office_admin",
  "Office & Admin": "office_admin",
  "Sales & Telecalling": "telecaller_bpo",
  "Telecaller & BPO": "telecaller_bpo",
  "Tailor & Garment": "tailor_garment",
  "Housekeeping & Cleaning": "housekeeping_cleaning",
  "Electrician & Technician": "technician_electrician",
  "Technician & Electrician": "technician_electrician",
  "Warehouse & Packing": "warehouse_logistics",
  "Warehouse & Logistics": "warehouse_logistics",
  "Construction & Helper": "other_local",
  "Teaching & Tutoring": "teaching_tutor",
  "Teaching & Tutor": "teaching_tutor",
  "Healthcare & Care": "healthcare_nursing",
  "Healthcare & Nursing": "healthcare_nursing",
  "Marketing & Design": "sales_marketing",
  "Sales & Marketing": "sales_marketing",
  "IT & Software": "other_local",
  "Other": "other_local",
  "Other Local Jobs": "other_local",
};

export function categoryLabel(
  input: string | null | undefined,
  t: (key: string, options?: { defaultValue?: string }) => string
): string {
  if (!input) return "";

  if (CATEGORY_SLUGS.includes(input as CategorySlug)) {
    return t(`categories:${input}`, { defaultValue: input });
  }

  const slug = LEGACY_STRING_TO_SLUG[input];
  if (slug) {
    return t(`categories:${slug}`, { defaultValue: input });
  }

  return input;
}
