import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { z } from "zod";
import {
  Briefcase,
  Building2,
  MapPin,
  IndianRupee,
  Clock,
  Sparkles,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Phone,
  MessageSquare,
  Users,
  Search,
  Crosshair,
  Check,
  X,
  AlertCircle,
  HelpCircle,
  ExternalLink,
  Flame,
  ArrowRight,
  ShieldCheck,
  Store,
  UtensilsCrossed,
  Bike,
  Scissors,
  Wrench,
  Headphones,
  Laptop,
  GraduationCap,
  HeartPulse,
  HardHat,
  Package,
  Layers,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { jobsApi, type CreateJobInput, type JobPay } from "@/api/jobs";
import { geoApi, type GeoSearchResult } from "@/api/geo";
import { getUser } from "@/lib/api";
import { useOnlineStatus } from "@/hooks/useOnlineStatus.js";

/* ─── Category Taxonomy & Templates ──────────────────────────── */
export interface CategoryMeta {
  name: string;
  icon: React.ComponentType<{ className?: string }>;
  suggestedTitles: string[];
  suggestedSkills: string[];
  templates: { title: string; text: string }[];
}

export const JOB_CATEGORIES: CategoryMeta[] = [
  {
    name: "Retail & Shop Assistant",
    icon: Store,
    suggestedTitles: [
      "Store Cashier",
      "Retail Sales Associate",
      "Counter Sales Executive",
      "Store Helper",
      "Billing Executive",
      "Supermarket Supervisor",
    ],
    suggestedSkills: [
      "POS Billing",
      "Cash Handling",
      "Customer Service",
      "Inventory Management",
      "Barcode Scanning",
      "Stock Counting",
    ],
    templates: [
      {
        title: "Retail Counter & Billing",
        text: "Looking for an energetic Counter Sales & Billing Executive for our retail outlet. Daily duties include billing customers on POS, barcode scanning, stock restocking, and assisting walk-in customers with a warm attitude. Working hours: 10:00 AM – 8:30 PM. Weekly off provided.",
      },
      {
        title: "Store Helper & Assistant",
        text: "Need a punctual and hardworking Store Helper. Responsibilities include unpacking incoming stock, arranging products neatly on shelves, price tagging, and keeping the retail store tidy. Timings: 9:30 AM – 7:30 PM.",
      },
    ],
  },
  {
    name: "Restaurant & Café",
    icon: UtensilsCrossed,
    suggestedTitles: [
      "Cook / Assistant Chef",
      "Waiter / Table Server",
      "Kitchen Helper",
      "Barista / Juice Maker",
      "Fast Food Maker",
      "Dishwasher & Steward",
    ],
    suggestedSkills: [
      "Food Prep",
      "Table Service",
      "Kitchen Hygiene",
      "Tandoor / South Indian / Chinese",
      "Fast Cooking",
      "Order Taking",
    ],
    templates: [
      {
        title: "Cook / Kitchen Staff",
        text: "Urgent opening for Cook / Kitchen Associate for our busy restaurant. Must know basic North/South Indian dishes or fast food preparation. Clean work habits and speed during rush hours required. Meals and uniform provided on shift.",
      },
      {
        title: "Restaurant Steward / Waiter",
        text: "Hiring courteous Waiters / Stewards. Duties involve greeting guests, taking orders accurately, serving food and beverages, and clearing tables. Friendly personality and punctuality essential.",
      },
    ],
  },
  {
    name: "Delivery & Driving",
    icon: Bike,
    suggestedTitles: [
      "Delivery Partner (Bike)",
      "Tempo / Van Driver",
      "Cab / Auto Driver",
      "Courier Delivery Associate",
      "Food Delivery Boy",
    ],
    suggestedSkills: [
      "Two-Wheeler License",
      "Commercial Driving License",
      "Google Maps Navigation",
      "Cash on Delivery Handling",
      "Punctuality",
    ],
    templates: [
      {
        title: "Local Delivery Partner",
        text: "Hiring Delivery Partners for local area order fulfillment. Must have your own 2-wheeler, valid driving license, and an Android smartphone. Attractive per-order incentives and petrol allowance provided. Flexible shift timings available.",
      },
    ],
  },
  {
    name: "Salon & Beauty",
    icon: Scissors,
    suggestedTitles: [
      "Hair Stylist",
      "Beautician",
      "Makeup Artist",
      "Nail Art Technician",
      "Salon Assistant",
      "Massage Therapist",
    ],
    suggestedSkills: [
      "Hair Cutting & Styling",
      "Facials & Cleanups",
      "Waxing & Threading",
      "Hair Color / Spa",
      "Client Consultation",
    ],
    templates: [
      {
        title: "Salon Beautician / Stylist",
        text: "Reputed salon looking for an experienced Beautician / Hair Stylist. Should be skilled in hair styling, facials, waxing, and threading. Warm client handling and hygienic grooming required. Fixed salary plus performance commission.",
      },
    ],
  },
  {
    name: "Security Guard",
    icon: ShieldCheck,
    suggestedTitles: [
      "Security Guard (Day Shift)",
      "Night Vigil Guard",
      "CCTV Monitor Executive",
      "Society / Gate Guard",
      "Field Security Supervisor",
    ],
    suggestedSkills: [
      "Visitor Entry Log",
      "Gate Security",
      "Night Patrol",
      "CCTV Monitoring",
      "Emergency Response",
      "Physical Fitness",
    ],
    templates: [
      {
        title: "Society / Commercial Guard",
        text: "Requirement for vigilant Security Guard for a residential society / commercial building. Responsibilities: maintaining visitor log register, monitoring vehicle in-out movement, and periodic campus patrol. Uniform provided. 12-hour shifts.",
      },
    ],
  },
  {
    name: "Housekeeping & Cleaning",
    icon: Sparkles,
    suggestedTitles: [
      "Office Boy / Peon",
      "Housekeeping Staff",
      "Deep Cleaning Specialist",
      "Hospital / Ward Helper",
      "Sanitization Assistant",
    ],
    suggestedSkills: [
      "Floor Sweeping & Mopping",
      "Sanitization",
      "Pantry & Tea Service",
      "Office Errands",
      "Waste Segregation",
    ],
    templates: [
      {
        title: "Office Boy & Housekeeping",
        text: "Required reliable Office Boy and Cleaning Assistant for our corporate office. Tasks: daily morning dusting, floor cleaning, serving tea/water to staff and visitors, and minor outdoor office errands. 9:00 AM – 6:00 PM (Monday to Saturday).",
      },
    ],
  },
  {
    name: "Warehouse & Packing",
    icon: Package,
    suggestedTitles: [
      "Order Picker & Packer",
      "Warehouse Associate",
      "Loading / Unloading Worker",
      "Inventory Checker",
      "Barcode Scanner Operator",
    ],
    suggestedSkills: [
      "Package Sealing",
      "Order Sorting",
      "Physical Stamina",
      "Inventory Tagging",
      "Material Dispatch",
    ],
    templates: [
      {
        title: "Warehouse Packing Associate",
        text: "Urgent requirement for Warehouse Packing Staff. Duties include scanning items, carefully packaging goods with bubble wrap, pasting address labels, and organizing dispatch cartons. Overtime allowance and attendance bonus.",
      },
    ],
  },
  {
    name: "Electrician & Technician",
    icon: Wrench,
    suggestedTitles: [
      "Electrician",
      "AC Repair Technician",
      "Home Appliance Mechanic",
      "Plumber",
      "CCTV Technician",
    ],
    suggestedSkills: [
      "House Wiring",
      "AC Installation & Gas",
      "Appliance Diagnosis",
      "Switchboard Repair",
      "Pipe Fitting",
    ],
    templates: [
      {
        title: "Field Technician / Electrician",
        text: "Looking for an experienced Electrician / AC Technician for local doorstep repair jobs. Must know wiring, fault finding, and basic appliance fixes. Own bike preferred. Traveling allowance and tools incentive provided.",
      },
    ],
  },
  {
    name: "Sales & Telecalling",
    icon: Headphones,
    suggestedTitles: [
      "Telecaller / BPO Executive",
      "Field Sales Executive",
      "Customer Care Associate",
      "Store Promoter",
      "Loan / Insurance Advisor",
    ],
    suggestedSkills: [
      "Outbound Calling",
      "Hindi & English Speaking",
      "Customer Negotiation",
      "Lead Generation",
      "CRM / Excel",
    ],
    templates: [
      {
        title: "Inside Sales / Telecaller",
        text: "Hiring Telecalling Executives for customer outreach. Responsibilities: calling verified leads, explaining product benefits, booking appointments, and logging feedback. Clear voice, active listening, and high energy required. Lucrative weekly incentive structure.",
      },
    ],
  },
  {
    name: "Office & Data Entry",
    icon: Laptop,
    suggestedTitles: [
      "Data Entry Operator",
      "Back Office Executive",
      "Computer Operator",
      "Receptionist / Front Desk",
      "Billing Clerk",
    ],
    suggestedSkills: [
      "Fast Typing (30+ WPM)",
      "MS Excel & Word",
      "Email Communication",
      "Document Scanning",
      "Basic English",
    ],
    templates: [
      {
        title: "Data Entry & Back Office",
        text: "Looking for a Data Entry Operator with basic computer and Excel skills. Responsibilities include entering invoices into software, file scanning, and updating customer records. Timings: 10:00 AM – 6:30 PM.",
      },
    ],
  },
  {
    name: "Teaching & Tutoring",
    icon: GraduationCap,
    suggestedTitles: [
      "Primary School Teacher",
      "Home Tutor (Class 1-10)",
      "Drawing / Music Teacher",
      "Preschool / Daycare Teacher",
    ],
    suggestedSkills: [
      "Subject Expertise",
      "Student Engagement",
      "Lesson Planning",
      "Patience & Communication",
    ],
    templates: [
      {
        title: "Tutor / Primary Teacher",
        text: "Looking for an enthusiastic Teacher / Tutor to handle primary school kids. Must have patience, good communication skills, and ability to make learning fun and engaging. Part-time or full-time options available.",
      },
    ],
  },
  {
    name: "Healthcare & Care",
    icon: HeartPulse,
    suggestedTitles: [
      "Clinic Assistant",
      "Nursing Assistant / GDA",
      "Pharmacy Dispenser",
      "Elderly Care Attendant",
      "Lab Sample Collector",
    ],
    suggestedSkills: [
      "Patient Assistance",
      "Medicine Dispensing",
      "Vitals Checking",
      "First Aid",
      "Compassionate Care",
    ],
    templates: [
      {
        title: "Clinic / Nursing Assistant",
        text: "Opening for Clinic Assistant / Nursing Attendant. Responsibilities include patient registration, checking vitals, keeping instruments sterilized, and assisting the doctor. GDA certificate or past clinic experience preferred.",
      },
    ],
  },
  {
    name: "Construction & Helper",
    icon: HardHat,
    suggestedTitles: [
      "Construction Helper",
      "Mason / Tile Worker",
      "Painter",
      "Carpenter",
      "Site Supervisor",
    ],
    suggestedSkills: [
      "Material Shifting",
      "Wall Painting & Putty",
      "Tile Laying",
      "Wood Working",
      "Site Safety",
    ],
    templates: [
      {
        title: "Site Helper & Worker",
        text: "Need hardworking helpers for residential site interior work. Daily wage or monthly salary available with on-time payouts. Hardworking attitude and physical stamina required.",
      },
    ],
  },
  {
    name: "Other / General",
    icon: Briefcase,
    suggestedTitles: ["General Helper", "Operations Assistant", "Field Associate"],
    suggestedSkills: ["Hardworking", "Punctual", "Team Worker", "Quick Learner"],
    templates: [
      {
        title: "General Work Opportunity",
        text: "Hiring for immediate joining. We offer fair compensation, respectful work culture, and on-time salary payments. Enthusiastic candidates willing to learn on the job are encouraged to apply.",
      },
    ],
  },
];

/* ─── Zod Schemas ────────────────────────────────────────────── */
export const jobDraftSchema = z.object({
  title: z.string().min(2, "Job title must be at least 2 characters"),
  category: z.string().min(1, "Please select a category"),
  company: z.string().min(2, "Company or shop name is required"),
  audience: z.enum(["local", "professional"]),
  type: z.enum(["full-time", "part-time", "daily-wage", "contract", "freelance"]),
  pay: z.object({
    min: z.number().min(0).optional(),
    max: z.number().min(0).optional(),
    period: z.enum(["month", "day", "hour"]),
    currency: z.string().default("INR"),
    negotiable: z.boolean().default(false),
  }),
  salary: z.string().optional(),
  openings: z.number().min(1).default(1),
  shift: z.string().default("Day Shift"),
  location: z.string().min(3, "Location area name is required"),
  address: z.string().optional(),
  latitude: z.number(),
  longitude: z.number(),
  radiusKm: z.number().default(25),
  description: z.string().min(15, "Please provide at least a brief description (min 15 characters)"),
  skills: z.array(z.string()).default([]),
  experience: z.string().default("Fresher / Any"),
  education: z.string().default("Any"),
  contactPreference: z.enum(["in-app", "call", "whatsapp"]).default("in-app"),
  contactPhone: z.string().optional(),
  resumePolicy: z.enum(["none", "optional", "required"]).default("none"),
});

export type JobFormData = z.infer<typeof jobDraftSchema>;

const DRAFT_STORAGE_KEY = "jn_post_job_draft_v2";

const DEFAULT_FORM_DATA: JobFormData = {
  title: "",
  category: "Retail & Shop Assistant",
  company: "",
  audience: "local",
  type: "full-time",
  pay: {
    min: 15000,
    max: 22000,
    period: "month",
    currency: "INR",
    negotiable: false,
  },
  salary: "₹15,000 – ₹22,000 / mo",
  openings: 1,
  shift: "Day Shift",
  location: "",
  address: "",
  latitude: 18.5204, // Default to Pune center if no GPS
  longitude: 73.8567,
  radiusKm: 15,
  description: "",
  skills: ["Customer Service", "POS Billing"],
  experience: "Fresher / Any",
  education: "10th Pass",
  contactPreference: "in-app",
  contactPhone: "",
  resumePolicy: "none",
};

interface PostJobStepperProps {
  onSuccess?: (createdJob: any) => void;
  onCancel?: () => void;
  initialJob?: Partial<JobFormData>;
}

export function PostJobStepper({ onSuccess, onCancel, initialJob }: PostJobStepperProps) {
  const user = getUser();

  // Load from draft or defaults
  const [formData, setFormData] = useState<JobFormData>(() => {
    if (initialJob && Object.keys(initialJob).length > 0) {
      return { ...DEFAULT_FORM_DATA, ...initialJob };
    }
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_FORM_DATA,
          ...parsed,
          company: parsed.company || user?.companyName || user?.fullName || "",
        };
      }
    } catch {}
    return {
      ...DEFAULT_FORM_DATA,
      company: user?.companyName || user?.fullName || "",
    };
  });

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [isDraftSaved, setIsDraftSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { online } = useOnlineStatus();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [createdJobResult, setCreatedJobResult] = useState<any>(null);

  // Geo search state
  const [geoQuery, setGeoQuery] = useState("");
  const [geoResults, setGeoResults] = useState<GeoSearchResult[]>([]);
  const [isSearchingGeo, setIsSearchingGeo] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  // Custom skill input
  const [customSkill, setCustomSkill] = useState("");

  // Auto-save draft debounced
  useEffect(() => {
    let timer: any;
    const handler = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(formData));
        setIsDraftSaved(true);
        timer = setTimeout(() => setIsDraftSaved(false), 2000);
      } catch {}
    }, 600);
    return () => {
      clearTimeout(handler);
      if (timer) clearTimeout(timer);
    };
  }, [formData]);

  const currentCategoryMeta =
    JOB_CATEGORIES.find((c) => c.name === formData.category) || JOB_CATEGORIES[0];

  // Helper to format salary
  const syncFormattedSalary = (min?: number, max?: number, period = formData.pay.period) => {
    const periodLabel = period === "month" ? "mo" : period === "day" ? "day" : "hr";
    const fmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
    if (min && max) {
      return `₹${fmt.format(min)} – ₹${fmt.format(max)} / ${periodLabel}`;
    }
    if (min) return `₹${fmt.format(min)}+ / ${periodLabel}`;
    if (max) return `Up to ₹${fmt.format(max)} / ${periodLabel}`;
    return "Negotiable";
  };

  // Handlers for step navigation
  const nextStep = () => {
    setSubmitError(null);
    if (step === 1) {
      if (!formData.title.trim()) {
        setSubmitError("Please provide or pick a job title");
        return;
      }
      if (!formData.company.trim()) {
        setSubmitError("Please provide your business or shop name");
        return;
      }
    } else if (step === 2) {
      if (formData.pay.min && formData.pay.max && formData.pay.min > formData.pay.max) {
        setSubmitError("Minimum pay cannot be greater than maximum pay");
        return;
      }
    } else if (step === 3) {
      if (!formData.location.trim()) {
        setSubmitError("Please specify the workplace location / area");
        return;
      }
    } else if (step === 4) {
      if (formData.description.trim().length < 15) {
        setSubmitError("Please write at least a brief description (or use a 1-tap template)");
        return;
      }
    }
    setStep((s) => Math.min(5, s + 1) as any);
  };

  const prevStep = () => {
    setSubmitError(null);
    setStep((s) => Math.max(1, s - 1) as any);
  };

  // Geolocation trigger
  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setGeoError("Geolocation is not supported by your browser");
      return;
    }
    setIsLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        try {
          const rev = await geoApi.reverse(lat, lng);
          const locationName = rev.city
            ? `${rev.city} (Current Location)`
            : rev.displayName.split(",")[0] || "My Workplace";

          setFormData((prev) => ({
            ...prev,
            latitude: lat,
            longitude: lng,
            location: locationName,
            address: prev.address || rev.displayName,
          }));
        } catch {
          setFormData((prev) => ({
            ...prev,
            latitude: lat,
            longitude: lng,
            location: prev.location || "Current Location",
          }));
        } finally {
          setIsLocating(false);
        }
      },
      (err) => {
        setIsLocating(false);
        setGeoError(
          err.code === 1
            ? "Location permission was denied. Please type your area manually."
            : "Could not fetch current coordinates. Please search your area below."
        );
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  // Geo search autocomplete
  const handleGeoSearch = async (val: string) => {
    setGeoQuery(val);
    if (!val || val.trim().length < 2) {
      setGeoResults([]);
      return;
    }
    setIsSearchingGeo(true);
    try {
      const res = await geoApi.search(val);
      setGeoResults(res.results || []);
    } catch {
      setGeoResults([]);
    } finally {
      setIsSearchingGeo(false);
    }
  };

  const selectGeoResult = (item: GeoSearchResult) => {
    const area = item.displayName.split(",").slice(0, 2).join(",").trim();
    setFormData((prev) => ({
      ...prev,
      location: area || item.displayName,
      address: item.displayName,
      latitude: item.lat,
      longitude: item.lng,
    }));
    setGeoQuery("");
    setGeoResults([]);
  };

  // 1-Tap skill toggle
  const toggleSkill = (skill: string) => {
    setFormData((prev) => {
      const exists = prev.skills.includes(skill);
      const nextSkills = exists
        ? prev.skills.filter((s) => s !== skill)
        : [...prev.skills, skill];
      return { ...prev, skills: nextSkills };
    });
  };

  const addCustomSkill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customSkill.trim()) return;
    const clean = customSkill.trim();
    if (!formData.skills.includes(clean)) {
      setFormData((prev) => ({ ...prev, skills: [...prev.skills, clean] }));
    }
    setCustomSkill("");
  };

  // Final Publish Handler
  const handlePublish = async () => {
    if (!online) {
      setSubmitError("Connection required to submit. Your job draft has been safely auto-saved.");
      return;
    }
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const payload: CreateJobInput = {
        title: formData.title.trim(),
        company: formData.company.trim(),
        category: formData.category,
        audience: formData.audience,
        type: formData.type,
        location: formData.location.trim(),
        address: formData.address?.trim() || undefined,
        pay: formData.pay,
        salary: formData.salary || syncFormattedSalary(formData.pay.min, formData.pay.max),
        description: formData.description.trim(),
        skills: formData.skills,
        openings: formData.openings,
        radiusKm: formData.radiusKm,
        latitude: formData.latitude,
        longitude: formData.longitude,
        contactPreference: formData.contactPreference,
        resumePolicy: formData.resumePolicy,
        status: "active",
        isActive: true,
      };

      const result = await jobsApi.create(payload);
      setCreatedJobResult(result);
      setIsSuccess(true);
      // Clear auto-saved draft upon success
      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {}
      if (onSuccess) {
        onSuccess(result);
      }
    } catch (err: any) {
      console.error("Job publishing failed:", err);
      setSubmitError(err?.message || "Failed to publish job. Please check all required fields.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetDraft = () => {
    if (window.confirm("Are you sure you want to clear your current draft and start fresh?")) {
      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {}
      setFormData({
        ...DEFAULT_FORM_DATA,
        company: user?.companyName || user?.fullName || "",
      });
      setStep(1);
    }
  };

  /* ─── Success Screen ────────────────────────────────────────── */
  if (isSuccess) {
    const mapUrl = `/explore?lat=${formData.latitude}&lng=${formData.longitude}&r=${formData.radiusKm}&cat=${encodeURIComponent(formData.category)}`;
    return (
      <div className="w-full max-w-2xl mx-auto bg-card border border-border/70 rounded-3xl p-8 sm:p-10 text-center shadow-xl">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 350, damping: 25 }}
          className="w-20 h-20 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 flex items-center justify-center mx-auto mb-5"
        >
          <CheckCircle2 className="w-10 h-10" />
        </motion.div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 mb-3">
          <Flame className="w-3.5 h-3.5" /> Published & Live on Map in 5s
        </span>

        <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground mb-2">
          Your Job Listing is Now Live!
        </h2>
        <p className="text-muted-foreground text-sm max-w-md mx-auto mb-6">
          Candidates near <span className="font-semibold text-foreground">{formData.location}</span> can now see and apply to{" "}
          <span className="font-semibold text-foreground">"{formData.title}"</span>.
        </p>

        <div className="bg-secondary/40 border border-border/60 rounded-2xl p-4 max-w-md mx-auto text-left mb-8 space-y-2">
          <div className="flex justify-between items-center text-xs text-muted-foreground">
            <span>Role & Type</span>
            <span className="font-semibold text-foreground capitalize">
              {formData.title} ({formData.type})
            </span>
          </div>
          <div className="flex justify-between items-center text-xs text-muted-foreground">
            <span>Offered Pay</span>
            <span className="font-bold text-primary">
              {formData.salary || syncFormattedSalary(formData.pay.min, formData.pay.max)}
            </span>
          </div>
          <div className="flex justify-between items-center text-xs text-muted-foreground">
            <span>Estimated Local Reach</span>
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              ~140 job seekers within {formData.radiusKm} km
            </span>
          </div>
          <div className="flex justify-between items-center text-xs text-muted-foreground">
            <span>Contact Mode</span>
            <span className="font-semibold text-foreground uppercase tracking-wide">
              {formData.contactPreference}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button
            asChild
            className="h-11 px-6 rounded-xl font-bold bg-primary text-primary-foreground hover:bg-primary/90 gap-2 shadow-md shadow-primary/20"
          >
            <a href={mapUrl}>
              <MapPin className="w-4 h-4" /> View on Live Map
            </a>
          </Button>
          <Button
            variant="outline"
            className="h-11 px-6 rounded-xl font-medium border-border/70"
            onClick={() => {
              setIsSuccess(false);
              setStep(1);
              setFormData({
                ...DEFAULT_FORM_DATA,
                company: user?.companyName || user?.fullName || "",
              });
            }}
          >
            Post Another Job
          </Button>
          {onCancel && (
            <Button
              variant="ghost"
              className="h-11 px-4 rounded-xl text-muted-foreground"
              onClick={onCancel}
            >
              Back to Dashboard
            </Button>
          )}
        </div>
      </div>
    );
  }

  /* ─── Stepper Steps View ─────────────────────────────────────── */
  return (
    <div className="w-full max-w-3xl mx-auto bg-card border border-border/70 rounded-3xl shadow-xl overflow-hidden">
      {/* Header bar */}
      <div className="px-6 py-5 border-b border-border/60 bg-gradient-to-r from-card via-secondary/20 to-card">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-black text-base shadow-sm">
              ₹
            </div>
            <div>
              <h2 className="text-lg font-black text-foreground leading-tight">
                Post a Job Listing
              </h2>
              <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                <span>Fast post for local employers</span>
                <span>•</span>
                <span className="text-primary font-semibold">≤ 2 mins to live map</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isDraftSaved && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                <Check className="w-3 h-3" /> Draft auto-saved
              </span>
            )}
            <button
              type="button"
              onClick={resetDraft}
              title="Reset draft"
              className="text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded-lg hover:bg-secondary/60 transition-colors"
            >
              Clear
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="w-8 h-8 rounded-full bg-secondary/70 flex items-center justify-center text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Step Progress Tracker */}
        <div className="grid grid-cols-5 gap-2 pt-2">
          {[
            { num: 1, label: "Role" },
            { num: 2, label: "Pay & Shift" },
            { num: 3, label: "Location" },
            { num: 4, label: "Details" },
            { num: 5, label: "Preview" },
          ].map((item) => {
            const isDone = step > item.num;
            const isCurrent = step === item.num;
            return (
              <button
                key={item.num}
                type="button"
                onClick={() => {
                  if (item.num < step) setStep(item.num as any);
                }}
                disabled={item.num > step}
                className={`flex flex-col items-center gap-1 text-left transition-all ${
                  isCurrent
                    ? "text-primary"
                    : isDone
                    ? "text-foreground hover:opacity-80"
                    : "text-muted-foreground/60 cursor-not-allowed"
                }`}
              >
                <div
                  className={`w-full h-1.5 rounded-full transition-all ${
                    isDone
                      ? "bg-emerald-500"
                      : isCurrent
                      ? "bg-primary shadow-sm shadow-primary/40"
                      : "bg-secondary"
                  }`}
                />
                <span className="text-[11px] font-semibold tracking-tight truncate">
                  {item.num}. {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Error alert */}
      {submitError && (
        <div className="mx-6 mt-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl flex items-center gap-2 text-xs font-medium text-red-600 dark:text-red-400">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Step Body */}
      <div className="p-6 sm:p-7 max-h-[68vh] overflow-y-auto">
        <AnimatePresence mode="wait">
          {/* ═════════ STEP 1: What Role? ═════════ */}
          {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div>
                <Label className="text-sm font-bold text-foreground block mb-2">
                  1. Select Work Category *
                </Label>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {JOB_CATEGORIES.map((cat) => {
                    const Icon = cat.icon;
                    const isSelected = formData.category === cat.name;
                    return (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => {
                          setFormData((prev) => ({
                            ...prev,
                            category: cat.name,
                            // If title was empty or previous suggested title, auto-suggest first
                            title: prev.title || cat.suggestedTitles[0] || "",
                            skills: Array.from(
                              new Set([...prev.skills, ...cat.suggestedSkills.slice(0, 3)])
                            ),
                          }));
                        }}
                        className={`p-3 rounded-2xl border text-left flex flex-col items-start gap-2 transition-all ${
                          isSelected
                            ? "border-primary bg-primary/10 shadow-sm shadow-primary/20 text-foreground ring-1 ring-primary"
                            : "border-border/70 bg-card hover:bg-secondary/40 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                            isSelected
                              ? "bg-primary text-primary-foreground font-bold"
                              : "bg-secondary text-muted-foreground"
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-semibold leading-tight line-clamp-2">
                          {cat.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1-Tap Title Suggestions */}
              {currentCategoryMeta.suggestedTitles.length > 0 && (
                <div className="bg-secondary/30 border border-border/60 rounded-2xl p-4">
                  <span className="text-xs font-bold text-foreground block mb-2">
                    💡 1-Tap Popular Job Titles in {formData.category}:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {currentCategoryMeta.suggestedTitles.map((t) => {
                      const isActive = formData.title.toLowerCase() === t.toLowerCase();
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setFormData((prev) => ({ ...prev, title: t }))}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                            isActive
                              ? "bg-primary text-primary-foreground border-primary shadow-sm"
                              : "bg-card border-border hover:border-primary/60 text-foreground hover:bg-primary/5"
                          }`}
                        >
                          + {t}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Job Title and Shop/Company Input */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs font-bold text-foreground mb-1.5 block">
                    Job Title *
                  </Label>
                  <Input
                    placeholder="e.g. Retail Store Supervisor"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className="h-11 rounded-xl bg-secondary/30 font-medium"
                    required
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Clear, friendly titles attract 3x more local applications.
                  </p>
                </div>
                <div>
                  <Label className="text-xs font-bold text-foreground mb-1.5 block">
                    Shop / Company Name *
                  </Label>
                  <Input
                    placeholder="e.g. City Supermarket / Fresh Bakes"
                    value={formData.company}
                    onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                    className="h-11 rounded-xl bg-secondary/30 font-medium"
                    required
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Your establishment name shown on the local map pin.
                  </p>
                </div>
              </div>

              {/* Target Audience Selector */}
              <div>
                <Label className="text-xs font-bold text-foreground mb-1.5 block">
                  Target Seeker Type
                </Label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, audience: "local" })}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      formData.audience === "local"
                        ? "border-primary bg-primary/10 text-foreground font-semibold"
                        : "border-border/70 bg-card text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <div className="text-xs font-bold text-foreground">📍 Local / Neighborhood Work</div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Prioritize workers living within 5–15 km for fast commute.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, audience: "professional" })}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      formData.audience === "professional"
                        ? "border-primary bg-primary/10 text-foreground font-semibold"
                        : "border-border/70 bg-card text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <div className="text-xs font-bold text-foreground">💼 Professional / Corporate</div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      For desk, tech, telecalling, or management positions.
                    </p>
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* ═════════ STEP 2: Pay & Employment Type ═════════ */}
          {step === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              {/* Pay Period & Presets */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="text-sm font-bold text-foreground">
                    Offered Pay & Salary (INR ₹) *
                  </Label>
                  <div className="flex bg-secondary/60 p-1 rounded-xl border border-border/60">
                    {(["month", "day", "hour"] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          const nextPay = { ...formData.pay, period: p };
                          setFormData({
                            ...formData,
                            pay: nextPay,
                            salary: syncFormattedSalary(nextPay.min, nextPay.max, p),
                          });
                        }}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                          formData.pay.period === p
                            ? "bg-card text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Per {p === "month" ? "Month" : p === "day" ? "Day" : "Hour"}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quick Presets */}
                <div className="flex flex-wrap gap-2 mb-4">
                  {formData.pay.period === "month" && (
                    <>
                      {[
                        [12000, 16000],
                        [16000, 22000],
                        [22000, 30000],
                        [30000, 45000],
                      ].map(([min, max]) => (
                        <button
                          key={`${min}-${max}`}
                          type="button"
                          onClick={() => {
                            const nextPay = { ...formData.pay, min, max };
                            setFormData({
                              ...formData,
                              pay: nextPay,
                              salary: syncFormattedSalary(min, max, "month"),
                            });
                          }}
                          className="px-3 py-1.5 rounded-xl border border-border/80 bg-secondary/30 hover:border-primary text-xs font-semibold text-foreground hover:bg-primary/5 transition-all"
                        >
                          ₹{min / 1000}k – ₹{max / 1000}k / mo
                        </button>
                      ))}
                    </>
                  )}
                  {formData.pay.period === "day" && (
                    <>
                      {[
                        [400, 600],
                        [600, 900],
                        [900, 1500],
                      ].map(([min, max]) => (
                        <button
                          key={`${min}-${max}`}
                          type="button"
                          onClick={() => {
                            const nextPay = { ...formData.pay, min, max };
                            setFormData({
                              ...formData,
                              pay: nextPay,
                              salary: syncFormattedSalary(min, max, "day"),
                            });
                          }}
                          className="px-3 py-1.5 rounded-xl border border-border/80 bg-secondary/30 hover:border-primary text-xs font-semibold text-foreground hover:bg-primary/5 transition-all"
                        >
                          ₹{min} – ₹{max} / day
                        </button>
                      ))}
                    </>
                  )}
                </div>

                {/* Min & Max Inputs */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs font-semibold text-muted-foreground mb-1 block">
                      Minimum Pay (₹)
                    </Label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-3 text-muted-foreground text-sm font-bold">
                        ₹
                      </span>
                      <Input
                        type="number"
                        min={0}
                        step={500}
                        placeholder="15,000"
                        value={formData.pay.min ?? ""}
                        onChange={(e) => {
                          const val = e.target.value ? Number(e.target.value) : undefined;
                          const nextPay = { ...formData.pay, min: val };
                          setFormData({
                            ...formData,
                            pay: nextPay,
                            salary: syncFormattedSalary(val, nextPay.max),
                          });
                        }}
                        className="pl-8 h-11 rounded-xl bg-secondary/30 font-bold text-foreground"
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs font-semibold text-muted-foreground mb-1 block">
                      Maximum Pay (₹)
                    </Label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-3 text-muted-foreground text-sm font-bold">
                        ₹
                      </span>
                      <Input
                        type="number"
                        min={0}
                        step={500}
                        placeholder="25,000"
                        value={formData.pay.max ?? ""}
                        onChange={(e) => {
                          const val = e.target.value ? Number(e.target.value) : undefined;
                          const nextPay = { ...formData.pay, max: val };
                          setFormData({
                            ...formData,
                            pay: nextPay,
                            salary: syncFormattedSalary(nextPay.min, val),
                          });
                        }}
                        className="pl-8 h-11 rounded-xl bg-secondary/30 font-bold text-foreground"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 mt-2.5">
                  <input
                    type="checkbox"
                    id="negotiable"
                    checked={formData.pay.negotiable}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        pay: { ...formData.pay, negotiable: e.target.checked },
                      })
                    }
                    className="w-4 h-4 rounded text-primary focus:ring-primary"
                  />
                  <label htmlFor="negotiable" className="text-xs text-muted-foreground cursor-pointer select-none">
                    Salary is negotiable based on candidate experience
                  </label>
                </div>
              </div>

              {/* Employment Type */}
              <div>
                <Label className="text-xs font-bold text-foreground mb-2 block">
                  Employment Type *
                </Label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {[
                    { id: "full-time", label: "Full-Time" },
                    { id: "part-time", label: "Part-Time" },
                    { id: "daily-wage", label: "Daily Wage" },
                    { id: "contract", label: "Contract" },
                    { id: "freelance", label: "Freelance" },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setFormData({ ...formData, type: t.id as any })}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-all text-center ${
                        formData.type === t.id
                          ? "border-primary bg-primary text-primary-foreground shadow-sm shadow-primary/20"
                          : "border-border/70 bg-card hover:bg-secondary/50 text-foreground"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Openings & Shift */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs font-bold text-foreground mb-1.5 block">
                    Number of Openings
                  </Label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setFormData((prev) => ({
                          ...prev,
                          openings: Math.max(1, prev.openings - 1),
                        }))
                      }
                      className="w-10 h-10 rounded-xl bg-secondary hover:bg-secondary/80 font-black text-lg flex items-center justify-center text-foreground transition-colors"
                    >
                      –
                    </button>
                    <div className="flex-1 h-10 bg-secondary/30 border border-border/60 rounded-xl flex items-center justify-center font-bold text-sm text-foreground">
                      {formData.openings} {formData.openings === 1 ? "opening" : "openings"}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setFormData((prev) => ({
                          ...prev,
                          openings: prev.openings + 1,
                        }))
                      }
                      className="w-10 h-10 rounded-xl bg-secondary hover:bg-secondary/80 font-black text-lg flex items-center justify-center text-foreground transition-colors"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div>
                  <Label className="text-xs font-bold text-foreground mb-1.5 block">
                    Working Shift
                  </Label>
                  <select
                    value={formData.shift}
                    onChange={(e) => setFormData({ ...formData, shift: e.target.value })}
                    className="w-full h-10 rounded-xl border border-input bg-secondary/30 px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="Day Shift">Day Shift (e.g. 9 AM – 6 PM)</option>
                    <option value="Morning Shift">Morning Shift (e.g. 6 AM – 2 PM)</option>
                    <option value="Evening Shift">Evening Shift (e.g. 2 PM – 10 PM)</option>
                    <option value="Night Shift">Night Shift (e.g. 8 PM – 6 AM)</option>
                    <option value="Rotational Shift">Rotational Shift</option>
                    <option value="Flexible Shift">Flexible Hours</option>
                  </select>
                </div>
              </div>
            </motion.div>
          )}

          {/* ═════════ STEP 3: Where? Location & Pin ═════════ */}
          {step === 3 && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              {/* Quick GPS button */}
              <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <Crosshair className="w-4 h-4 text-primary" /> Pin Workplace Location
                  </h4>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Job seekers find jobs closest to their home first. Accurate location gives best applicants.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={isLocating}
                  className="h-9 px-4 rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 gap-1.5 shadow-sm shrink-0"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  {isLocating ? "Detecting GPS..." : "Use Current Location"}
                </Button>
              </div>

              {geoError && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-700 dark:text-amber-400">
                  {geoError}
                </div>
              )}

              {/* Area search autocomplete */}
              <div className="relative">
                <Label className="text-xs font-bold text-foreground mb-1.5 block">
                  Search Neighborhood / Area
                </Label>
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3.5 top-3 text-muted-foreground" />
                  <Input
                    placeholder="Search area (e.g. Kothrud, Baner, Hinjawadi, Indiranagar)..."
                    value={geoQuery}
                    onChange={(e) => handleGeoSearch(e.target.value)}
                    className="pl-10 h-11 rounded-xl bg-secondary/30"
                  />
                  {isSearchingGeo && (
                    <span className="absolute right-3.5 top-3 text-xs text-muted-foreground animate-pulse">
                      Searching...
                    </span>
                  )}
                </div>

                {geoResults.length > 0 && (
                  <div className="absolute z-20 left-0 right-0 mt-1 bg-card border border-border rounded-xl shadow-xl overflow-hidden max-h-48 overflow-y-auto">
                    {geoResults.map((r, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => selectGeoResult(r)}
                        className="w-full px-4 py-2.5 text-left text-xs text-foreground hover:bg-secondary/60 flex items-start gap-2 border-b border-border/30 last:border-0"
                      >
                        <MapPin className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                        <span className="line-clamp-2">{r.displayName}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Confirmed Location Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs font-bold text-foreground mb-1.5 block">
                    Location / Area Display Name *
                  </Label>
                  <Input
                    placeholder="e.g. Kothrud, Pune"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className="h-11 rounded-xl bg-secondary/30 font-semibold"
                    required
                  />
                </div>
                <div>
                  <Label className="text-xs font-bold text-foreground mb-1.5 block">
                    Shop / Building Landmark (Optional)
                  </Label>
                  <Input
                    placeholder="e.g. Shop 4, Near City Pride, MG Road"
                    value={formData.address || ""}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="h-11 rounded-xl bg-secondary/30"
                  />
                </div>
              </div>

              {/* Coordinates Confirmation Badge */}
              <div className="p-4 bg-secondary/30 border border-border/70 rounded-2xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-foreground">
                      Map Pin Coordinates Confirmed
                    </div>
                    <div className="text-[11px] text-muted-foreground font-mono mt-0.5">
                      {formData.latitude.toFixed(4)}° N, {formData.longitude.toFixed(4)}° E
                    </div>
                  </div>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  Ready for Map
                </span>
              </div>

              {/* Local Radius & Reach Estimate */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="text-xs font-bold text-foreground">
                    Candidate Search Radius
                  </Label>
                  <span className="text-xs font-bold text-primary">
                    {formData.radiusKm} km radius
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { km: 5, label: "5 km (Walking/Cycle)" },
                    { km: 15, label: "15 km (Local Zone)" },
                    { km: 25, label: "25 km (Citywide)" },
                  ].map((r) => (
                    <button
                      key={r.km}
                      type="button"
                      onClick={() => setFormData({ ...formData, radiusKm: r.km })}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all text-center ${
                        formData.radiusKm === r.km
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border/70 bg-card hover:bg-secondary/40 text-muted-foreground"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-2 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" /> Reach estimate: ~140 active job seekers within {formData.radiusKm} km
                </p>
              </div>
            </motion.div>
          )}

          {/* ═════════ STEP 4: Details & Templates ═════════ */}
          {step === 4 && (
            <motion.div
              key="step4"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              {/* 1-Tap Description Templates */}
              {currentCategoryMeta.templates.length > 0 && (
                <div className="bg-secondary/30 border border-border/60 rounded-2xl p-4">
                  <span className="text-xs font-bold text-foreground block mb-2">
                    ⚡ 1-Tap Ready Templates for {formData.category}:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {currentCategoryMeta.templates.map((tpl, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            description: tpl.text,
                          }))
                        }
                        className="p-2.5 rounded-xl border border-border/80 bg-card hover:border-primary/60 text-left hover:bg-primary/5 transition-all group"
                      >
                        <div className="text-xs font-bold text-foreground group-hover:text-primary transition-colors">
                          + Use "{tpl.title}"
                        </div>
                        <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">
                          {tpl.text}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Description Input */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <Label className="text-xs font-bold text-foreground">
                    Job Description & Responsibilities *
                  </Label>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    {formData.description.length} chars
                  </span>
                </div>
                <textarea
                  rows={4}
                  placeholder="Describe key responsibilities, working hours, weekly offs, and what you're looking for..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full rounded-2xl border border-input bg-secondary/30 p-3 text-xs leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-primary resize-none"
                  required
                />
              </div>

              {/* 1-Tap Suggested Skills */}
              <div>
                <Label className="text-xs font-bold text-foreground mb-2 block">
                  Required Skills (Tap to add/remove)
                </Label>
                <div className="flex flex-wrap gap-2 mb-3">
                  {currentCategoryMeta.suggestedSkills.map((sk) => {
                    const isSelected = formData.skills.includes(sk);
                    return (
                      <button
                        key={sk}
                        type="button"
                        onClick={() => toggleSkill(sk)}
                        className={`px-3 py-1 rounded-xl text-xs font-semibold border transition-all ${
                          isSelected
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "bg-card border-border hover:border-primary/60 text-foreground"
                        }`}
                      >
                        {isSelected ? "✓ " : "+ "}
                        {sk}
                      </button>
                    );
                  })}
                </div>

                {/* Custom skill adder */}
                <form onSubmit={addCustomSkill} className="flex gap-2">
                  <Input
                    placeholder="Add custom skill (e.g. Hindi, Tally, Driving)..."
                    value={customSkill}
                    onChange={(e) => setCustomSkill(e.target.value)}
                    className="h-9 rounded-xl bg-secondary/30 text-xs"
                  />
                  <Button
                    type="submit"
                    variant="outline"
                    className="h-9 px-4 rounded-xl text-xs font-bold border-border"
                  >
                    Add
                  </Button>
                </form>
              </div>

              {/* Experience and Education Requirements */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs font-bold text-foreground mb-1.5 block">
                    Experience Level
                  </Label>
                  <select
                    value={formData.experience}
                    onChange={(e) => setFormData({ ...formData, experience: e.target.value })}
                    className="w-full h-10 rounded-xl border border-input bg-secondary/30 px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="Fresher / Any">Fresher / Any Experience</option>
                    <option value="6+ Months">6+ Months in similar role</option>
                    <option value="1-2 Years">1 – 2 Years</option>
                    <option value="3+ Years">3+ Years experienced</option>
                  </select>
                </div>

                <div>
                  <Label className="text-xs font-bold text-foreground mb-1.5 block">
                    Minimum Education
                  </Label>
                  <select
                    value={formData.education}
                    onChange={(e) => setFormData({ ...formData, education: e.target.value })}
                    className="w-full h-10 rounded-xl border border-input bg-secondary/30 px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="Any">No formal education required</option>
                    <option value="10th Pass">10th Pass</option>
                    <option value="12th Pass">12th Pass</option>
                    <option value="ITI / Diploma">ITI / Diploma</option>
                    <option value="Graduate">Graduate (Any degree)</option>
                  </select>
                </div>
              </div>

              {/* SEEK-004: Résumé Policy Selector */}
              <div className="p-4 rounded-2xl border border-border/70 bg-card/60 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-xs font-bold text-foreground block">
                      Résumé Requirement
                    </Label>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Most neighborhood jobs don't require a CV. Choose whether applicants need to provide one.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      id: "none",
                      label: "Not Needed",
                      desc: "Quick 1-tap apply. No CV required.",
                    },
                    {
                      id: "optional",
                      label: "Optional",
                      desc: "Seekers can attach a CV if they have one.",
                    },
                    {
                      id: "required",
                      label: "Required",
                      desc: "Applicants must attach a PDF or Word CV.",
                    },
                  ].map((pol) => {
                    const isSelected = formData.resumePolicy === pol.id;
                    return (
                      <button
                        key={pol.id}
                        type="button"
                        onClick={() =>
                          setFormData({ ...formData, resumePolicy: pol.id as any })
                        }
                        className={`p-3 rounded-xl border text-left transition-all ${
                          isSelected
                            ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary font-medium"
                            : "border-border/60 bg-secondary/20 hover:bg-secondary/40 text-muted-foreground"
                        }`}
                      >
                        <div className="text-xs font-bold text-foreground flex items-center justify-between">
                          <span>{pol.label}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-primary" />}
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-0.5 leading-snug">
                          {pol.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {/* ═════════ STEP 5: Contact, Live Preview & Publish ═════════ */}
          {step === 5 && (
            <motion.div
              key="step5"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              {/* Contact Mode Selector */}
              <div>
                <Label className="text-sm font-bold text-foreground block mb-2">
                  How should candidates reach you? *
                </Label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    {
                      id: "in-app",
                      label: "In-App Apply",
                      desc: "Review candidates in recruiter pipeline before contacting.",
                      icon: Users,
                    },
                    {
                      id: "call",
                      label: "Direct Call",
                      desc: "Candidates can call you directly for urgent shop hiring.",
                      icon: Phone,
                    },
                    {
                      id: "whatsapp",
                      label: "WhatsApp Chat",
                      desc: "Candidates can start a WhatsApp chat with you instantly.",
                      icon: MessageSquare,
                    },
                  ].map((mode) => {
                    const Icon = mode.icon;
                    const isSelected = formData.contactPreference === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          setFormData({ ...formData, contactPreference: mode.id as any })
                        }
                        className={`p-3.5 rounded-2xl border text-left transition-all ${
                          isSelected
                            ? "border-primary bg-primary/10 shadow-sm shadow-primary/20 text-foreground ring-1 ring-primary"
                            : "border-border/70 bg-card hover:bg-secondary/40 text-muted-foreground"
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center mb-2 ${
                            isSelected
                              ? "bg-primary text-primary-foreground font-bold"
                              : "bg-secondary text-muted-foreground"
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="text-xs font-bold text-foreground">{mode.label}</div>
                        <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                          {mode.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* LIVE CANDIDATE JOB CARD PREVIEW */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="text-xs font-bold text-foreground">
                    Live Seeker View Preview
                  </Label>
                  <span className="text-[11px] font-semibold text-primary">
                    ⚡ Exactly how seekers see your pin & card
                  </span>
                </div>

                <div className="p-5 rounded-3xl border-2 border-primary/30 bg-card shadow-lg relative overflow-hidden">
                  <div className="absolute top-0 right-0 bg-primary px-3 py-1 rounded-bl-xl text-[10px] font-black text-primary-foreground uppercase tracking-wide">
                    Live Preview
                  </div>

                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div>
                      <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary/15 text-primary border border-primary/20 mb-1">
                        {formData.category}
                      </span>
                      <h3 className="text-base font-black text-foreground">
                        {formData.title || "Job Title"}
                      </h3>
                      <p className="text-xs font-semibold text-muted-foreground">
                        {formData.company || "Your Business Name"}
                      </p>
                    </div>
                    <div className="text-right pt-4">
                      <div className="text-sm font-black text-primary">
                        {formData.salary || syncFormattedSalary(formData.pay.min, formData.pay.max)}
                      </div>
                      <span className="text-[10px] text-muted-foreground capitalize">
                        {formData.type} • {formData.shift}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground line-clamp-2 mb-3">
                    {formData.description || "Job description details will appear here for candidates."}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5 mb-3">
                    {formData.skills.slice(0, 4).map((sk) => (
                      <span
                        key={sk}
                        className="px-2 py-0.5 rounded-lg bg-secondary text-[10px] font-medium text-foreground"
                      >
                        {sk}
                      </span>
                    ))}
                    {formData.skills.length > 4 && (
                      <span className="text-[10px] text-muted-foreground font-medium">
                        +{formData.skills.length - 4} more
                      </span>
                    )}
                  </div>

                  <div className="pt-3 border-t border-border/60 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <MapPin className="w-3.5 h-3.5 text-primary" />
                      <span className="font-semibold text-foreground truncate max-w-[180px]">
                        {formData.location || "Location"}
                      </span>
                      <span>•</span>
                      <span>Within {formData.radiusKm} km</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold px-3 py-1 rounded-xl bg-primary text-primary-foreground shadow-sm">
                        {formData.contactPreference === "call"
                          ? "Call Employer"
                          : formData.contactPreference === "whatsapp"
                          ? "WhatsApp"
                          : "1-Tap Apply"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Stepper Footer Controls */}
      <div className="px-6 py-4 border-t border-border/60 bg-secondary/20 flex items-center justify-between">
        <div>
          {step > 1 ? (
            <Button
              type="button"
              variant="outline"
              onClick={prevStep}
              className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5 border-border"
            >
              <ChevronLeft className="w-4 h-4" /> Back
            </Button>
          ) : (
            onCancel && (
              <Button
                type="button"
                variant="ghost"
                onClick={onCancel}
                className="h-10 px-4 rounded-xl text-xs font-medium text-muted-foreground"
              >
                Cancel
              </Button>
            )
          )}
        </div>

        <div className="flex items-center gap-2">
          {step < 5 ? (
            <Button
              type="button"
              onClick={nextStep}
              className="h-10 px-5 rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 gap-1.5 shadow-md shadow-primary/20"
            >
              Continue to {step === 1 ? "Pay" : step === 2 ? "Location" : step === 3 ? "Details" : "Preview"}
              <ChevronRight className="w-4 h-4" />
            </Button>
          ) : (
            <Button
              type="button"
              onClick={handlePublish}
              disabled={isSubmitting || !online}
              data-testid="publish-job-btn"
              className="h-11 px-6 rounded-xl text-sm font-black bg-primary text-primary-foreground hover:bg-primary/90 gap-2 shadow-lg shadow-primary/25 disabled:opacity-70"
            >
              {!online ? (
                <>
                  <WifiOff className="w-4 h-4" />
                  Connection required to submit
                </>
              ) : (
                <>
                  <Building2 className="w-4 h-4" />
                  {isSubmitting ? "Publishing to Map..." : "Publish Job (Live in 5s)"}
                </>
              )}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
export default PostJobStepper;
