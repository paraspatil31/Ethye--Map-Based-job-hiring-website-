export interface CampaignPackDefinition {
  id: "featured_7d";
  name: string;
  priceInr: number;
  durationDays: number;
  summary: string;
  features: string[];
  gstStatus: string;
}

export const CAMPAIGN_PACKS: Record<"featured_7d", CampaignPackDefinition> = {
  featured_7d: {
    id: "featured_7d",
    name: "Featured Local Pack (7 Days)",
    priceInr: 100,
    durationDays: 7,
    summary:
      "Highlight your shop on the Navi Mumbai map with a gold Featured pin, priority banner, and a 7-day results report.",
    features: [
      "Highlighted gold pin & Featured badge on ethye.com/explore",
      "Priority shop banner visibility at neighborhood zoom",
      "7-day totals-only results report (views, calls, directions, WhatsApp taps, QR scans)",
    ],
    gstStatus: "Pilot manual UPI receipt; GST & formal invoice format pending accountant sign-off.",
  },
};

export const CAMPAIGN_PACK_IDS = ["featured_7d"] as const;
export type CampaignPackId = (typeof CAMPAIGN_PACK_IDS)[number];

export const CAMPAIGN_STATUSES = [
  "pending_payment",
  "active",
  "expired",
  "cancelled",
] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
