import type { BusinessMapPin } from "@/api/business";

export type HomeMapCategory =
  | "all"
  | "grocery"
  | "food"
  | "healthcare"
  | "fashion"
  | "services"
  | "jobs";

export function matchesHomeCategory(
  biz: BusinessMapPin,
  cat: HomeMapCategory
): boolean {
  if (cat === "all") return true;
  if (cat === "jobs") return false;
  switch (cat) {
    case "grocery":
      return biz.businessType === "grocery_kirana";
    case "food":
      return biz.businessType === "food_cafe";
    case "healthcare":
      return biz.businessType === "pharmacy_clinic";
    case "fashion":
      return biz.businessType === "fashion_clothing";
    case "services":
      return (
        biz.businessType === "home_hardware" ||
        biz.businessType === "auto_repair" ||
        biz.businessType === "salon_beauty" ||
        biz.businessType === "electronics_mobile"
      );
    default:
      return true;
  }
}
