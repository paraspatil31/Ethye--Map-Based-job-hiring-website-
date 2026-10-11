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

// Mapping between legacy database display strings and canonical slugs
const LEGACY_STRING_TO_SLUG: Record<string, CategorySlug> = {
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

/**
 * Returns the localized display label for a category slug or legacy category name.
 * Uses the 'categories' namespace in i18next.
 */
export function categoryLabel(
  input: string | null | undefined,
  t: (key: any, options?: any) => any
): string {
  if (!input) return "";

  // 1. Direct slug match
  if (CATEGORY_SLUGS.includes(input as CategorySlug)) {
    return t(`categories:${input}`, { defaultValue: input });
  }

  // 2. Legacy string mapping
  const slug = LEGACY_STRING_TO_SLUG[input];
  if (slug) {
    return t(`categories:${slug}`, { defaultValue: input });
  }

  return input;
}
