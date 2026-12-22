export const BRAND_MEMBER_ROLES = ["owner", "manager", "staff"] as const;
export type BrandMemberRole = (typeof BRAND_MEMBER_ROLES)[number];
