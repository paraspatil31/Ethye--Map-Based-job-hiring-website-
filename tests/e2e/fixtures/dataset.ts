export interface FixedJobDef {
  title: string;
  category: string;
  type: "full-time" | "part-time" | "daily-wage" | "contract";
  description: string;
  pay: {
    min: number;
    max: number;
    period: "month" | "day" | "hour";
    currency: "INR";
  };
  location: string;
  lat: number;
  lng: number;
  skills: string[];
  ownerKey: "A" | "B";
}

export const KOTHRUD_COORDS = { lat: 18.5074, lng: 73.8077 } as const;
export const ANDHERI_COORDS = { lat: 19.1363, lng: 72.8277 } as const;
export const BANER_COORDS = { lat: 18.5590, lng: 73.7868 } as const;

export const EXPECTED_COUNTS = {
  KOTHRUD_TOTAL: 5,
  KOTHRUD_RETAIL: 3,
  KOTHRUD_SALON: 2,
  ANDHERI_TOTAL: 12,
  BANER_TOTAL: 1,
  TOTAL_DATASET_JOBS: 18,
} as const;

export const EMPLOYER_A_DEF = {
  fullName: "Ramesh Patil",
  email: "employer.a@jobnearby.test",
  phone: "9822011111",
  businessName: "Kothrud Retail & Wellness Co",
  address: "Paud Road, Kothrud, Pune",
  category: "Retail",
  location: KOTHRUD_COORDS,
};

export const EMPLOYER_B_DEF = {
  fullName: "Suresh Deshmukh",
  email: "employer.b@jobnearby.test",
  phone: "9822022222",
  businessName: "Andheri Commercial Services",
  address: "SV Road, Andheri West, Mumbai",
  category: "Retail",
  location: ANDHERI_COORDS,
};

export const FIXED_DATASET_JOBS: FixedJobDef[] = [
  // ── Kothrud: 3 Retail ──
  {
    title: "Store Assistant - Kothrud Mart",
    category: "Retail",
    type: "full-time",
    description: "Counter billing, customer handling, stock checking. Immediate joiner required.",
    pay: { min: 20000, max: 25000, period: "month", currency: "INR" },
    location: "Kothrud, Pune",
    lat: 18.5074,
    lng: 73.8077,
    skills: ["Billing", "Stock Checking", "Customer Service"],
    ownerKey: "A",
  },
  {
    title: "Cashier & Inventory Helper",
    category: "Retail",
    type: "full-time",
    description: "Operate POS cash register and manage day-end cash balance.",
    pay: { min: 18000, max: 22000, period: "month", currency: "INR" },
    location: "Ideal Colony, Kothrud, Pune",
    lat: 18.5085,
    lng: 73.8092,
    skills: ["POS", "Cash Handling", "Basic Computers"],
    ownerKey: "A",
  },
  {
    title: "Retail Store Supervisor",
    category: "Retail",
    type: "full-time",
    description: "High-level department store manager handling shift rosters and stock management.",
    pay: { min: 100000, max: 125000, period: "month", currency: "INR" },
    location: "Vanaz Corner, Kothrud, Pune",
    lat: 18.5042,
    lng: 73.8031,
    skills: ["Inventory", "Team Leadership", "Vendor Management"],
    ownerKey: "A",
  },
  // ── Kothrud: 2 Salon ──
  {
    title: "Senior Hair Stylist",
    category: "Salon",
    type: "full-time",
    description: "Professional cuts, coloring, and styling for unisex salon in Kothrud.",
    pay: { min: 25000, max: 35000, period: "month", currency: "INR" },
    location: "Karve Statue, Kothrud, Pune",
    lat: 18.5029,
    lng: 73.8134,
    skills: ["Hair Cutting", "Coloring", "Hair Spa"],
    ownerKey: "A",
  },
  {
    title: "Beauty Therapist & Esthetician",
    category: "Salon",
    type: "part-time",
    description: "Facials, skincare treatments, and manicures for premium neighborhood salon.",
    pay: { min: 15000, max: 20000, period: "month", currency: "INR" },
    location: "Dahanukar Colony, Kothrud, Pune",
    lat: 18.4988,
    lng: 73.8112,
    skills: ["Facials", "Skin Care", "Threading"],
    ownerKey: "A",
  },

  // ── Baner: 1 Retail (Boundary test, ~9 km from Kothrud) ──
  {
    title: "Boutique Retail Associate - Baner",
    category: "Retail",
    type: "full-time",
    description: "Assisting customers with clothing trials and styling recommendations.",
    pay: { min: 22000, max: 28000, period: "month", currency: "INR" },
    location: "Baner Road, Pune",
    lat: 18.5590,
    lng: 73.7868,
    skills: ["Sales", "Garment Display", "Customer Service"],
    ownerKey: "A",
  },

  // ── Andheri West, Mumbai: 12 mixed jobs close together (Forms a Cluster) ──
  ...Array.from({ length: 12 }, (_, i) => ({
    title: `Andheri Local Service Role ${i + 1}`,
    category: i % 2 === 0 ? "Retail" : "Delivery",
    type: "full-time" as const,
    description: `Fast-paced local position at Andheri West commercial cluster #${i + 1}.`,
    pay: { min: 20000 + i * 1000, max: 25000 + i * 1000, period: "month" as const, currency: "INR" as const },
    location: "SV Road, Andheri West, Mumbai",
    lat: 19.1363 + (i * 0.001 - 0.006),
    lng: 72.8277 + (i * 0.001 - 0.006),
    skills: ["Local Knowledge", "Customer Support"],
    ownerKey: "B" as const,
  })),
];
