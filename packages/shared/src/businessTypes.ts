/**
 * BIZ-001: Business Type Taxonomy, Icons & Trilingual Labels (en/hi/mr)
 * Separate from the 16 job categories in categories.ts.
 */

export const BUSINESS_TYPE_SLUGS = [
  "food_cafe",
  "grocery_kirana",
  "fashion_clothing",
  "salon_beauty",
  "pharmacy_clinic",
  "electronics_mobile",
  "home_hardware",
  "auto_repair",
  "education_coaching",
  "fitness_wellness",
  "large_store_showroom",
  "company_office",
  "other_business",
] as const;

export type BusinessTypeSlug = (typeof BUSINESS_TYPE_SLUGS)[number];

export type SupportedLang = "en" | "hi" | "mr";

export interface BusinessTypeMetadata {
  slug: BusinessTypeSlug;
  icon: string;
  color: string;
  labels: Record<SupportedLang, string>;
}

export const BUSINESS_TYPE_METADATA: readonly BusinessTypeMetadata[] = [
  {
    slug: "food_cafe",
    icon: "Utensils",
    color: "#DC2626",
    labels: {
      en: "Food & Café",
      hi: "भोजन और कैफ़े",
      mr: "खाद्य आणि कॅफे",
    },
  },
  {
    slug: "grocery_kirana",
    icon: "ShoppingBasket",
    color: "#059669",
    labels: {
      en: "Grocery & Kirana",
      hi: "किराना और राशन",
      mr: "किराणा आणि धान्य",
    },
  },
  {
    slug: "fashion_clothing",
    icon: "Shirt",
    color: "#DB2777",
    labels: {
      en: "Fashion & Clothing",
      hi: "फ़ैशन और कपड़े",
      mr: "फॅशन आणि कपडे",
    },
  },
  {
    slug: "salon_beauty",
    icon: "Scissors",
    color: "#7C3AED",
    labels: {
      en: "Salon & Beauty",
      hi: "सैलून और ब्यूटी",
      mr: "सलून आणि ब्युटी",
    },
  },
  {
    slug: "pharmacy_clinic",
    icon: "HeartPulse",
    color: "#E11D48",
    labels: {
      en: "Pharmacy & Clinic",
      hi: "मेडिकल और क्लिनिक",
      mr: "औषधालय आणि क्लिनिक",
    },
  },
  {
    slug: "electronics_mobile",
    icon: "Smartphone",
    color: "#2563EB",
    labels: {
      en: "Electronics & Mobile",
      hi: "इलेक्ट्रॉनिक्स और मोबाइल",
      mr: "इलेक्ट्रॉनिक्स आणि मोबाईल",
    },
  },
  {
    slug: "home_hardware",
    icon: "Hammer",
    color: "#B45309",
    labels: {
      en: "Home, Hardware & Furniture",
      hi: "होम, हार्डवेयर और फ़र्नीचर",
      mr: "घर, हार्डवेअर आणि फर्निचर",
    },
  },
  {
    slug: "auto_repair",
    icon: "Wrench",
    color: "#475569",
    labels: {
      en: "Auto & Repair",
      hi: "ऑटो और रिपेयर",
      mr: "ऑटो आणि दुरुस्ती",
    },
  },
  {
    slug: "education_coaching",
    icon: "GraduationCap",
    color: "#0284C7",
    labels: {
      en: "Education & Coaching",
      hi: "शिक्षा और कोचिंग",
      mr: "शिक्षण आणि कोचिंग",
    },
  },
  {
    slug: "fitness_wellness",
    icon: "Dumbbell",
    color: "#0D9488",
    labels: {
      en: "Fitness & Wellness",
      hi: "फ़िटनेस और वेलनेस",
      mr: "फिटनेस आणि वेलनेस",
    },
  },
  {
    slug: "large_store_showroom",
    icon: "Store",
    color: "#D97706",
    labels: {
      en: "Large Stores & Showrooms",
      hi: "बड़े स्टोर और शोरूम",
      mr: "मोठी दुकाने आणि शोरूम",
    },
  },
  {
    slug: "company_office",
    icon: "Building2",
    color: "#4F46E5",
    labels: {
      en: "Companies & Offices",
      hi: "कंपनियाँ और ऑफ़िस",
      mr: "कंपन्या आणि कार्यालये",
    },
  },
  {
    slug: "other_business",
    icon: "MapPin",
    color: "#64748B",
    labels: {
      en: "Other",
      hi: "अन्य",
      mr: "इतर",
    },
  },
] as const;

export function getBusinessTypeMeta(slug: BusinessTypeSlug): BusinessTypeMetadata {
  return (
    BUSINESS_TYPE_METADATA.find((item) => item.slug === slug) ??
    BUSINESS_TYPE_METADATA[BUSINESS_TYPE_METADATA.length - 1]
  );
}

export function getBusinessTypeLabel(
  slug: BusinessTypeSlug,
  lang: SupportedLang = "en"
): string {
  const meta = getBusinessTypeMeta(slug);
  return meta.labels[lang] || meta.labels.en;
}
