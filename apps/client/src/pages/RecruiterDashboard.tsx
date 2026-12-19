import { useState } from "react";
import { Link, useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  MapPin, Plus, Briefcase, Users, Eye, LogOut, Bell,
  ChevronDown, X, Building2, CheckCircle2, Clock, DollarSign,
  MoreHorizontal, ToggleLeft, ToggleRight, UserCheck, Mail,
  Phone, Star, ChevronRight, Search, Filter, Inbox,
  MessageSquare, Edit3, Copy, Trash2, ExternalLink, CheckCheck,
  Store, Globe, ShieldCheck, Zap, Check, GraduationCap, FileText, Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getUser, clearSession, getToken } from "@/lib/api";
import { useEffect } from "react";
import { jobsApi } from "@/api/jobs";
import { applicationsApi, type Application as ApiApplication, type IProfileSnapshot } from "@/api/applications";
import { PostJobStepper } from "@/components/PostJobStepper";
import { BUSINESS_TYPE_METADATA, type BusinessTypeSlug } from "@workspace/shared";
import { businessApi, type Business, type BusinessInput } from "@/api/business";
import { OffersManager } from "@/features/business/OffersManager";
import { BusinessCountersCard } from "@/features/business/BusinessCountersCard";
import { FeaturedPackCard } from "@/features/business/FeaturedPackCard";
import { BrandsManager } from "@/features/business/BrandsManager";
import { NotificationBell } from "@/components/NotificationBell";
import { RoleSwitcherDropdown } from "@/components/RoleSwitcherDropdown";

/* ─── Types ──────────────────────────────────────────────────── */
type RecTab = "listings" | "applicants" | "business";
type AppStage = "applied" | "reviewing" | "interview" | "offer" | "rejected";

interface PostedJob {
  id: string;
  title: string;
  category: string;
  type: string;
  location: string;
  salary: string;
  description?: string;
  skills?: string[];
  applicants: number;
  views: number;
  posted: string;
  active: boolean;
  status: "active" | "paused" | "filled" | "closed" | "draft";
  resumePolicy?: "none" | "optional" | "required";
}

interface Applicant {
  id: string;
  jobId: string;
  name: string;
  initials: string;
  avatarColor: string;
  title: string;
  skills: string[];
  appliedDate: string;
  stage: AppStage;
  rating: number;
  email: string;
  phone?: string;
  note?: string;
  profileSnapshot?: IProfileSnapshot;
  hasResume?: boolean;
}

const mapApiApplicantToApplicant = (app: ApiApplication, jobId: string): Applicant => {
  const seeker = typeof app.seekerId === "object" ? app.seekerId : null;
  const name = seeker?.fullName || "Candidate";
  const initials = name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const appliedDate = app.createdAt
    ? new Date(app.createdAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })
    : "Recently";

  const stage: AppStage = (
    ["applied", "reviewing", "interview", "offer", "rejected"].includes(app.status)
      ? app.status
      : "applied"
  ) as AppStage;

  const snapshot = app.profileSnapshot;

  return {
    id: app._id,
    jobId: typeof app.jobId === "object" ? app.jobId._id : (app.jobId || jobId),
    name,
    initials: initials || "CD",
    avatarColor: "bg-blue-500",
    title: snapshot?.headline || seeker?.jobTitle || "Job Seeker",
    skills: snapshot?.skills?.length ? snapshot.skills : (seeker?.skills || []),
    appliedDate,
    stage,
    rating: 4,
    email: seeker?.email || "candidate@example.com",
    phone: seeker?.phone,
    note: app.note,
    profileSnapshot: snapshot,
    hasResume: app.hasResume ?? false,
  };
};

/* ─── Mock data ──────────────────────────────────────────────── */
const INITIAL_JOBS: PostedJob[] = [
  { id: "1", title: "Senior Store Supervisor", category: "Retail & Shop Assistant", type: "full-time", location: "Kothrud, Pune", salary: "₹30,000–₹40,000 / mo", applicants: 4, views: 87, posted: "3 days ago", active: true, status: "active" },
  { id: "2", title: "Salon Stylist & Beautician", category: "Salon & Beauty", type: "contract", location: "Baner, Pune", salary: "₹22,000–₹32,000 / mo", applicants: 3, views: 42, posted: "1 week ago", active: true, status: "active" },
  { id: "3", title: "Delivery Fleet Coordinator", category: "Delivery & Driving", type: "full-time", location: "Hinjawadi, Pune", salary: "₹25,000–₹35,000 / mo", applicants: 2, views: 63, posted: "2 weeks ago", active: false, status: "paused" },
];

const INITIAL_APPLICANTS: Applicant[] = [
  { id: "c1", jobId: "1", name: "Rohan Deshmukh", initials: "RD", avatarColor: "bg-blue-500",    title: "Retail Supervisor", skills: ["Inventory", "Billing", "Team Mgmt"],   appliedDate: "Jun 8",  stage: "interview", rating: 5, email: "rohan@example.com", note: "Strong background in retail chain management." },
  { id: "c2", jobId: "1", name: "Pooja Shinde",  initials: "PS", avatarColor: "bg-purple-500",  title: "Store Associate",   skills: ["Customer Care", "Merchandising"],       appliedDate: "Jun 7",  stage: "reviewing", rating: 4, email: "pooja@example.com" },
  { id: "c3", jobId: "1", name: "Amit Kulkarni", initials: "AK", avatarColor: "bg-green-500",   title: "Assistant Store Mgr",skills: ["Stock Taking", "POS", "Cash Mgmt"],     appliedDate: "Jun 9",  stage: "applied",   rating: 3, email: "amit@example.com" },
  { id: "c4", jobId: "1", name: "Neha Patil",    initials: "NP", avatarColor: "bg-orange-500",  title: "Senior Sales Lead", skills: ["Inventory", "Customer Support"],       appliedDate: "Jun 6",  stage: "offer",     rating: 5, email: "neha@example.com", note: "Offer sent. Awaiting acceptance." },
  { id: "c5", jobId: "2", name: "Sneha Jadhav",  initials: "SJ", avatarColor: "bg-pink-500",    title: "Senior Hair Stylist",skills: ["Hair Care", "Coloring", "Client Care"],appliedDate: "Jun 5",  stage: "interview", rating: 4, email: "sneha@example.com" },
  { id: "c6", jobId: "2", name: "Ananya Rao",    initials: "AR", avatarColor: "bg-cyan-500",    title: "Beauty Therapist",  skills: ["Skincare", "Makeup", "Spa"],           appliedDate: "Jun 4",  stage: "reviewing", rating: 3, email: "ananya@example.com" },
  { id: "c7", jobId: "2", name: "Kavita More",   initials: "KM", avatarColor: "bg-rose-500",    title: "Assistant Stylist", skills: ["Hair Styling", "Salon Prep"],          appliedDate: "Jun 6",  stage: "rejected",  rating: 2, email: "kavita@example.com" },
  { id: "c8", jobId: "3", name: "Sachin Pawar",  initials: "SP", avatarColor: "bg-indigo-500",  title: "Operations Supervisor",skills: ["Route Planning", "Fleet Tracking"],    appliedDate: "May 28", stage: "reviewing", rating: 4, email: "sachin@example.com" },
  { id: "c9", jobId: "3", name: "Vikas Gaikwad", initials: "VG", avatarColor: "bg-amber-500",   title: "Logistics Lead",    skills: ["Dispatch", "Scheduling", "Safety"],    appliedDate: "May 27", stage: "applied",   rating: 3, email: "vikas@example.com" },
];

/* ─── Config ─────────────────────────────────────────────────── */
const TYPE_LABELS: Record<string, string> = { "full-time": "Full-time", "part-time": "Part-time", contract: "Contract", freelance: "Freelance" };
const TYPE_COLORS: Record<string, string> = { "full-time": "bg-green-100 text-green-700", "part-time": "bg-blue-100 text-blue-700", contract: "bg-orange-100 text-orange-700", freelance: "bg-purple-100 text-purple-700" };

const STAGE_CONFIG: Record<AppStage, { label: string; color: string; bg: string; border: string }> = {
  applied:   { label: "Applied",        color: "text-slate-600",  bg: "bg-slate-100",  border: "border-slate-200" },
  reviewing: { label: "Under Review",   color: "text-blue-600",   bg: "bg-blue-100",   border: "border-blue-200" },
  interview: { label: "Interview",      color: "text-amber-600",  bg: "bg-amber-100",  border: "border-amber-200" },
  offer:     { label: "Offer Sent",     color: "text-green-600",  bg: "bg-green-100",  border: "border-green-200" },
  rejected:  { label: "Not a Fit",      color: "text-red-500",    bg: "bg-red-100",    border: "border-red-200" },
};

const STAGE_ORDER: AppStage[] = ["applied", "reviewing", "interview", "offer", "rejected"];

/* ─── Component ─────────────────────────────────────────────── */
export default function RecruiterDashboard() {
  const [, navigate] = useLocation();
  const user = getUser();
  const [tab, setTab] = useState<RecTab>("listings");
  const [jobs, setJobs] = useState<PostedJob[]>(INITIAL_JOBS);
  const [applicants, setApplicants] = useState<Applicant[]>(INITIAL_APPLICANTS);
  const [selectedJobId, setSelectedJobId] = useState<string>("1");
  const [stageFilter, setStageFilter] = useState<AppStage | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [stepperInitialJob, setStepperInitialJob] = useState<any>(null);
  const [showApplicantId, setShowApplicantId] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: "",
    category: "Retail & Shop Assistant",
    type: "full-time",
    location: "",
    salary: "",
    description: "",
    skills: "",
  });
  const [posted, setPosted] = useState(false);

  const [editingJob, setEditingJob] = useState<PostedJob | null>(null);
  const [editForm, setEditForm] = useState({
    title: "",
    category: "Retail & Shop Assistant",
    type: "full-time",
    location: "",
    salary: "",
    description: "",
    skills: "",
    resumePolicy: "none" as "none" | "optional" | "required",
  });
  const [resumeDownloading, setResumeDownloading] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  /* ─── Business Profile State (JOB-006) ─── */
  const [business, setBusiness] = useState<Business | null>(null);
  const [businessLoading, setBusinessLoading] = useState(false);
  const [businessSaving, setBusinessSaving] = useState(false);
  const [businessForm, setBusinessForm] = useState<BusinessInput>({
    name: "",
    category: "Retail & Shop Assistant",
    description: "",
    phone: "",
    whatsapp: "",
    email: "",
    website: "",
    address: "",
    openingHours: "Mon – Sat: 9:00 AM – 8:00 PM",
    photos: [],
  });
  const [verifyDocType, setVerifyDocType] = useState("GSTIN");
  const [verifyDocNumber, setVerifyDocNumber] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [newPhotoUrl, setNewPhotoUrl] = useState("");

  const signOut = () => { clearSession(); navigate("/"); };

  // simple in-page toasts for recruiter notifications (auto-dismiss after 5.5s)
  const [rToasts, setRToasts] = useState<{ id: string; title: string; body: string }[]>([]);

  useEffect(() => {
    if (rToasts.length === 0) return;
    const timers = rToasts.map((t) =>
      setTimeout(() => {
        setRToasts((p) => p.filter((item) => item.id !== t.id));
      }, 5500)
    );
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
    };
  }, [rToasts]);

  useEffect(() => {
    let src: EventSource | null = null;
    const token = getToken();
    if (!token) return;

    const connect = () => {
      src = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
      src.addEventListener("open", () => {
        console.log("SSE recruiter connected");
      });
      src.addEventListener("new_application", (e: MessageEvent) => {
        try {
          const data = JSON.parse(e.data);
          setRToasts((p) => [
            {
              id: `r-${Date.now()}`,
              title: "New application received",
              body: `${data.seekerEmail || "A candidate"} applied for ${
                data.jobTitle || "your job"
              }`,
            },
            ...p,
          ]);

          if (selectedJobId && (data.jobId === selectedJobId || !data.jobId)) {
            applicationsApi
              .getJobApplicants(selectedJobId)
              .then((res) => {
                if (res.applicants) {
                  const fetched = res.applicants.map((a) =>
                    mapApiApplicantToApplicant(a, selectedJobId)
                  );
                  setApplicants((prev) => {
                    const others = prev.filter((a) => a.jobId !== selectedJobId);
                    return [...others, ...fetched];
                  });
                }
              })
              .catch(() => {});
          }
        } catch (err) {
          console.error("SSE new_application parse failed", err);
        }
      });
      src.onerror = (event) => {
        console.warn("SSE recruiter error", event);
        if (src) {
          src.close();
          src = null;
        }
        setTimeout(connect, 3000);
      };
    };
    connect();
    return () => {
      if (src) src.close();
    };
  }, [selectedJobId]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await jobsApi.getMyJobs();
        if (!mounted) return;
        if (res?.jobs?.length) {
          const mapped: PostedJob[] = res.jobs.map((j) => ({
            id: j._id,
            title: j.title,
            category: j.category || "Other",
            type: j.type,
            location: j.location,
            salary: j.salary || "Negotiable",
            description: j.description,
            skills: j.skills,
            applicants: j.applicationsCount ?? 0,
            views: j.viewsCount ?? 0,
            posted: j.createdAt ? new Date(j.createdAt).toLocaleDateString() : "Recently",
            active: j.isActive && j.status !== "paused" && j.status !== "filled",
            status: (j.status as PostedJob["status"]) || (j.isActive ? "active" : "paused"),
            resumePolicy: (j as any).resumePolicy ?? "none",
          }));
          setJobs(mapped);
          setSelectedJobId(mapped[0].id);
        } else {
          // If no personal posted jobs yet, fetch from public list as initial view
          const fallback = await jobsApi.list();
          if (!mounted) return;
          if (fallback?.jobs?.length) {
            const mapped: PostedJob[] = fallback.jobs.slice(0, 4).map((j) => ({
              id: j._id,
              title: j.title,
              category: j.category || "Other",
              type: j.type,
              location: j.location,
              salary: j.salary || "Negotiable",
              description: j.description,
              skills: j.skills,
              applicants: j.applicationsCount ?? 0,
              views: j.viewsCount ?? 0,
              posted: j.createdAt ? new Date(j.createdAt).toLocaleDateString() : "Recently",
              active: j.isActive,
              status: (j.status as PostedJob["status"]) || (j.isActive ? "active" : "paused"),
            }));
            setJobs(mapped);
            setSelectedJobId(mapped[0].id);
          }
        }
      } catch (err) {
        console.error("Failed to load jobs list in recruiter dashboard:", err);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedJobId || selectedJobId.startsWith("tmp-")) return;
    let active = true;
    (async () => {
      try {
        const res = await applicationsApi.getJobApplicants(selectedJobId);
        if (!active) return;
        if (res.applicants) {
          const fetched = res.applicants.map((a) =>
            mapApiApplicantToApplicant(a, selectedJobId)
          );
          setApplicants((prev) => {
            const others = prev.filter((a) => a.jobId !== selectedJobId);
            return [...others, ...fetched];
          });
        }
      } catch {
        // keep local state
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedJobId]);

  useEffect(() => {
    let active = true;
    setBusinessLoading(true);
    businessApi
      .getMyBusiness()
      .then((res) => {
        if (!active) return;
        if (res.business) {
          setBusiness(res.business);
          setBusinessForm({
            name: res.business.name,
            category: res.business.category || "Retail & Shop Assistant",
            businessType: res.business.businessType || "other_business",
            description: res.business.description || "",
            phone: res.business.phone || "",
            whatsapp: res.business.whatsapp || "",
            email: res.business.email || "",
            website: res.business.website || "",
            address: res.business.address || "",
            openingHours: res.business.openingHours || "Mon – Sat: 9:00 AM – 8:00 PM",
            photos: res.business.photos || [],
            bannerImage: res.business.bannerImage || "",
          });
        } else {
          setBusinessForm((prev) => ({
            ...prev,
            name: (user?.companyName as string) || (user?.fullName as string) || "",
            phone: (user?.phone as string) || "",
            email: user?.email || "",
          }));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setBusinessLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const saveBusinessProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessForm.name.trim() || !businessForm.address.trim()) {
      setRToasts((p) => [
        {
          id: `toast-${Date.now()}`,
          title: "Missing Information",
          body: "Business name and address are required.",
        },
        ...p,
      ]);
      return;
    }
    setBusinessSaving(true);
    try {
      const res = await businessApi.updateMyBusiness(businessForm);
      setBusiness(res.business);
      setRToasts((p) => [
        {
          id: `toast-${Date.now()}`,
          title: "Business Profile Saved! 🏢",
          body: `"${res.business.name}" is updated and linked to your job listings.`,
        },
        ...p,
      ]);
    } catch (err: any) {
      setRToasts((p) => [
        {
          id: `toast-${Date.now()}`,
          title: "Save Failed",
          body: err?.message || "Could not save business profile.",
        },
        ...p,
      ]);
    } finally {
      setBusinessSaving(false);
    }
  };

  const handleRequestVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyDocNumber.trim()) return;
    setIsVerifying(true);
    try {
      const res = await businessApi.requestVerification(verifyDocType, verifyDocNumber.trim());
      setBusiness(res.business);
      setRToasts((p) => [
        {
          id: `toast-${Date.now()}`,
          title: "Verification Submitted! 🛡️",
          body: "Your business documents are now under review by the ethye Trust team.",
        },
        ...p,
      ]);
      setVerifyDocNumber("");
    } catch (err: any) {
      setRToasts((p) => [
        {
          id: `toast-${Date.now()}`,
          title: "Submission Error",
          body: err?.message || "Could not submit verification.",
        },
        ...p,
      ]);
    } finally {
      setIsVerifying(false);
    }
  };

  const [photoUploading, setPhotoUploading] = useState(false);
  const [bannerUploading, setBannerUploading] = useState(false);

  const addPhoto = () => {
    if (!newPhotoUrl.trim()) return;
    setBusinessForm((prev) => ({
      ...prev,
      photos: [...(prev.photos || []), newPhotoUrl.trim()],
    }));
    setNewPhotoUrl("");
  };

  const handleBannerFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBannerUploading(true);
    try {
      const { media } = await businessApi.uploadMedia(file);
      setBusinessForm((prev) => ({
        ...prev,
        bannerImage: media.url,
      }));
    } catch (err: unknown) {
      setRToasts((p) => [
        ...p,
        {
          id: `toast-${Date.now()}`,
          title: "Banner Upload Failed",
          body: err instanceof Error ? err.message : "Failed to upload banner",
        },
      ]);
    } finally {
      setBannerUploading(false);
    }
  };

  const handlePhotoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoUploading(true);
    try {
      const { media } = await businessApi.uploadMedia(file);
      setBusinessForm((prev) => ({
        ...prev,
        photos: [...(prev.photos || []), media.url],
      }));
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to upload photo");
    } finally {
      setPhotoUploading(false);
    }
  };

  const removePhoto = (index: number) => {
    setBusinessForm((prev) => ({
      ...prev,
      photos: (prev.photos || []).filter((_, i) => i !== index),
    }));
  };

  const dismissRToast = (id: string) => setRToasts((p) => p.filter((t) => t.id !== id));

  const toggleActive = async (id: string) => {
    const target = jobs.find((j) => j.id === id);
    if (!target) return;
    const nextActive = !target.active;
    const nextStatus = nextActive ? "active" : "paused";

    setJobs((p) =>
      p.map((j) =>
        j.id === id ? { ...j, active: nextActive, status: nextStatus } : j
      )
    );

    if (!id.startsWith("tmp-")) {
      try {
        await jobsApi.update(id, {
          isActive: nextActive,
          status: nextStatus,
        });
        setRToasts((p) => [
          {
            id: `toast-${Date.now()}`,
            title: nextActive ? "Listing Activated" : "Listing Paused",
            body: `"${target.title}" is now ${nextActive ? "live on the map" : "hidden from discovery"}.`,
          },
          ...p,
        ]);
      } catch (err) {
        console.error("Failed to toggle job active status:", err);
      }
    }
  };

  const markFilled = async (id: string) => {
    const target = jobs.find((j) => j.id === id);
    if (!target) return;

    setJobs((p) =>
      p.map((j) =>
        j.id === id ? { ...j, active: false, status: "filled" } : j
      )
    );

    if (!id.startsWith("tmp-")) {
      try {
        await jobsApi.update(id, {
          isActive: false,
          status: "filled",
        });
        setRToasts((p) => [
          {
            id: `toast-${Date.now()}`,
            title: "Position Marked Filled",
            body: `"${target.title}" has been filled and closed.`,
          },
          ...p,
        ]);
      } catch (err) {
        console.error("Failed to mark job as filled:", err);
      }
    }
  };

  const startEditJob = (job: PostedJob) => {
    setEditingJob(job);
    setEditForm({
      title: job.title,
      category: job.category || "Retail & Shop Assistant",
      type: job.type || "full-time",
      location: job.location,
      salary: job.salary || "",
      description: job.description || "",
      skills: job.skills ? job.skills.join(", ") : "",
      resumePolicy: job.resumePolicy ?? "none",
    });
  };

  const handleDownloadResume = async (applicantId: string) => {
    setResumeDownloading(applicantId);
    try {
      const res = await applicationsApi.getApplicantResumeDownloadUrl(applicantId);
      const a = document.createElement("a");
      a.href = res.downloadUrl;
      a.download = res.fileName || "resume";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      alert("Could not download résumé. It may have been withdrawn or you are not authorized.");
    } finally {
      setResumeDownloading(null);
    }
  };

  const saveEditJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJob) return;
    setIsUpdating(true);
    try {
      if (!editingJob.id.startsWith("tmp-")) {
        await jobsApi.update(editingJob.id, {
          title: editForm.title,
          category: editForm.category,
          type: editForm.type,
          location: editForm.location,
          salary: editForm.salary || undefined,
          description: editForm.description,
          skills: editForm.skills
            ? editForm.skills.split(",").map((s) => s.trim()).filter(Boolean)
            : undefined,
          resumePolicy: editForm.resumePolicy,
        } as any);
      }
      setJobs((p) =>
        p.map((j) =>
          j.id === editingJob.id
            ? {
                ...j,
                title: editForm.title,
                category: editForm.category,
                type: editForm.type,
                location: editForm.location,
                salary: editForm.salary || "Negotiable",
                description: editForm.description,
                skills: editForm.skills
                  ? editForm.skills.split(",").map((s) => s.trim()).filter(Boolean)
                  : [],
                resumePolicy: editForm.resumePolicy,
              }
            : j
        )
      );
      setRToasts((p) => [
        {
          id: `toast-${Date.now()}`,
          title: "Job Updated",
          body: `Listing "${editForm.title}" was updated successfully.`,
        },
        ...p,
      ]);
      setEditingJob(null);
    } catch (err) {
      console.error("Failed to update job:", err);
    } finally {
      setIsUpdating(false);
    }
  };

  const duplicateJob = (job: PostedJob) => {
    setStepperInitialJob({
      title: `${job.title} (Copy)`,
      category: job.category || "Retail & Shop Assistant",
      type: (job.type as any) || "full-time",
      location: job.location,
      salary: job.salary || "",
      description: job.description || "",
      skills: job.skills || [],
    });
    setShowModal(true);
  };

  const deleteJob = async (id: string) => {
    if (!window.confirm("Are you sure you want to permanently delete this job listing?")) return;
    setJobs((p) => p.filter((j) => j.id !== id));
    if (!id.startsWith("tmp-")) {
      try {
        await jobsApi.delete(id);
        setRToasts((p) => [
          {
            id: `toast-${Date.now()}`,
            title: "Job Deleted",
            body: "Listing removed permanently.",
          },
          ...p,
        ]);
      } catch (err) {
        console.error("Failed to delete job listing:", err);
      }
    }
  };

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title || !form.location || !form.description) return;
    const tempId = `tmp-${Date.now()}`;
    const optimistic: PostedJob = {
      id: tempId,
      title: form.title,
      category: form.category || "Other",
      type: form.type,
      location: form.location,
      salary: form.salary || "Negotiable",
      applicants: 0,
      views: 0,
      posted: "Just now",
      active: true,
      status: "active",
    };
    setJobs((p) => [optimistic, ...p]);
    setPosted(true);

    try {
      const created = await jobsApi.create({
        title: form.title,
        company:
          (getUser()?.companyName as string) ||
          (getUser()?.fullName as string) ||
          "Your Company",
        category: form.category || "Other",
        type: form.type,
        location: form.location,
        description: form.description,
        salary: form.salary || undefined,
        skills: form.skills
          ? form.skills
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
      });

      const newId = (created as any)._id ?? String(Date.now());
      setJobs((p) => [
        {
          id: newId,
          title: created.title ?? form.title,
          category: created.category ?? form.category ?? "Other",
          type: created.type ?? form.type,
          location: created.location ?? form.location,
          salary: (created.salary ?? form.salary) || "Negotiable",
          applicants: 0,
          views: 0,
          posted: "Just now",
          active: true,
          status: "active",
        },
        ...p.filter((j) => j.id !== tempId),
      ]);
      setSelectedJobId(newId);
    } catch (err) {
      console.error("Failed to persist job:", err);
    } finally {
      setTimeout(() => {
        setPosted(false);
        setShowModal(false);
        setForm({
          title: "",
          category: "Retail & Shop Assistant",
          type: "full-time",
          location: "",
          salary: "",
          description: "",
          skills: "",
        });
      }, 800);
    }
  };

  const updateStage = async (applicantId: string, stage: AppStage) => {
    setApplicants((p) => p.map((a) => (a.id === applicantId ? { ...a, stage } : a)));
    try {
      await applicationsApi.updateStatus(applicantId, stage);
    } catch (err) {
      console.error("Failed to update applicant stage on server:", err);
    }
  };

  const activeJobs = jobs.filter((j) => j.active).length;
  const totalApplicants = applicants.length;
  const totalViews = jobs.reduce((s, j) => s + j.views, 0);
  const interviewCount = applicants.filter((a) => a.stage === "interview").length;

  const selectedJob = jobs.find((j) => j.id === selectedJobId) ?? jobs[0];
  const jobApplicants = applicants.filter((a) => {
    const matchJob = a.jobId === selectedJobId;
    const matchStage = stageFilter === "all" || a.stage === stageFilter;
    const q = searchQuery.toLowerCase();
    const matchSearch = !searchQuery || a.name.toLowerCase().includes(q) || a.title.toLowerCase().includes(q) || a.skills.some((s) => s.toLowerCase().includes(q));
    return matchJob && matchStage && matchSearch;
  });

  const pipelineCounts = STAGE_ORDER.reduce<Record<string, number>>((acc, s) => {
    acc[s] = applicants.filter((a) => a.jobId === selectedJobId && a.stage === s).length;
    return acc;
  }, {});

  const detailApplicant = applicants.find((a) => a.id === showApplicantId);

  return (
    <div className="min-h-screen bg-[#f8fafc] font-sans">
      {/* ── Navbar ── */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-border/50 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 group">
            <div className="w-7 h-7 rounded-lg bg-primary/15 flex items-center justify-center text-primary">
              <MapPin className="w-3.5 h-3.5" strokeWidth={2.5} />
            </div>
            <span className="font-extrabold text-base tracking-tight">Ethye</span>
          </Link>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <div className="pl-3 border-l border-border">
              <RoleSwitcherDropdown />
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* Recruiter toast container */}
        <div className="fixed bottom-6 right-6 z-[100] flex flex-col-reverse gap-3 pointer-events-none">
          {rToasts.map(t => (
            <div key={t.id} className="pointer-events-auto bg-white rounded-2xl shadow-2xl border border-border/60 p-4 w-80 flex items-start gap-3 overflow-hidden">
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-primary mb-0.5">{t.title}</p>
                <p className="text-sm text-foreground leading-snug">{t.body}</p>
              </div>
              <button onClick={() => dismissRToast(t.id)} className="flex-shrink-0 w-6 h-6 rounded-full bg-secondary flex items-center justify-center text-muted-foreground hover:bg-secondary/80">
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
        {/* ── Banner ── */}
        <motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-r from-slate-800 to-slate-700 rounded-2xl p-6 mb-8 flex items-center justify-between overflow-hidden relative"
        >
          <div className="absolute right-0 top-0 w-48 h-48 rounded-full bg-white/5 -translate-y-1/2 translate-x-1/4" />
          <div className="absolute right-24 bottom-0 w-24 h-24 rounded-full bg-white/5 translate-y-1/2" />
          <div className="absolute -left-6 top-1/2 -translate-y-1/2 w-32 h-32 rounded-full bg-primary/20 blur-2xl" />
          <div className="relative">
            <p className="text-slate-400 text-sm font-medium mb-1">Business Dashboard</p>
            <h1 className="text-2xl font-extrabold text-white">Welcome, {user?.fullName?.split(" ")[0] ?? "Recruiter"}</h1>
            <p className="text-slate-400 text-sm mt-1">{activeJobs} active listing{activeJobs !== 1 ? "s" : ""} · {totalApplicants} candidates in pipeline.</p>
          </div>
          <div className="relative hidden md:flex items-center gap-6 text-white">
            {[
              { icon: Briefcase, label: "Active jobs",  value: String(activeJobs) },
              { icon: Users,     label: "Applicants",   value: String(totalApplicants) },
              { icon: UserCheck, label: "Interviews",   value: String(interviewCount) },
              { icon: Eye,       label: "Total views",  value: String(totalViews) },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="text-center">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center mx-auto mb-1">
                  <Icon className="w-5 h-5" />
                </div>
                <p className="text-xl font-extrabold leading-none">{value}</p>
                <p className="text-xs text-slate-400 mt-0.5">{label}</p>
              </div>
            ))}
          </div>
        </motion.div>

        {/* ── Tab switcher ── */}
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div className="flex items-center gap-1 p-1 bg-white border border-border/50 rounded-xl shadow-sm flex-wrap">
            {([
              { key: "listings", label: "Job Listings", icon: Briefcase, count: String(jobs.length) },
              { key: "applicants", label: "Applicants", icon: Users, count: String(totalApplicants) },
              {
                key: "business",
                label: "Business Profile",
                icon: Store,
                count: business?.verification?.status === "verified" ? "Verified" : undefined,
              },
            ] as const).map(({ key, label, icon: Icon, count }) => (
              <button
                key={key}
                onClick={() => setTab(key as any)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold transition-all ${
                  tab === key
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
                {count && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-xs font-bold ${
                      tab === key
                        ? "bg-white/25 text-white"
                        : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            ))}
          </div>
          <Button onClick={() => setShowModal(true)} className="gap-2 rounded-xl shadow-sm shadow-primary/20 font-bold">
            <Plus className="w-4 h-4" /> Post a Job
          </Button>
        </div>

        <AnimatePresence mode="wait">

          {/* ══════════════ JOB LISTINGS ══════════════ */}
          {tab === "listings" && (
            <motion.div key="listings" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
              <div className="space-y-3">
                {jobs.map((job, i) => (
                  <motion.div key={job.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
                    className={`bg-white rounded-2xl border shadow-sm p-5 flex flex-col sm:flex-row sm:items-center gap-4 transition-all ${job.active ? "border-border/50" : "border-border/30 opacity-60"}`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h3 className="font-bold truncate">{job.title}</h3>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold flex-shrink-0 ${TYPE_COLORS[job.type]}`}>{TYPE_LABELS[job.type]}</span>
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-secondary text-muted-foreground flex-shrink-0">{job.category}</span>
                        {job.resumePolicy === "required" && (
                          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-700 border border-blue-200 flex-shrink-0 flex items-center gap-1"><FileText className="w-3 h-3" /> CV Required</span>
                        )}
                        {job.resumePolicy === "optional" && (
                          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200 flex-shrink-0 flex items-center gap-1"><FileText className="w-3 h-3" /> CV Optional</span>
                        )}
                        {!job.active && job.status === "filled" ? (
                          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-700 flex-shrink-0">Filled</span>
                        ) : !job.active ? (
                          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-500 flex-shrink-0">Paused</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 flex-shrink-0">Active</span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{job.location}</span>
                        <span className="flex items-center gap-1"><DollarSign className="w-3 h-3" />{job.salary}</span>
                        <span className="flex items-center gap-1"><Clock className="w-3 h-3" />Posted {job.posted}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-6 text-center flex-shrink-0">
                      <div><p className="text-lg font-extrabold leading-none">{applicants.filter(a => a.jobId === job.id).length}</p><p className="text-xs text-muted-foreground mt-0.5">Applicants</p></div>
                      <div><p className="text-lg font-extrabold leading-none">{job.views}</p><p className="text-xs text-muted-foreground mt-0.5">Views</p></div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                      <button
                        onClick={() => { setSelectedJobId(job.id); setTab("applicants"); }}
                        className="flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-primary/80 transition-colors px-3 py-1.5 rounded-lg border border-primary/30 hover:border-primary/60 bg-primary/5"
                      >
                        <Users className="w-3.5 h-3.5" /> Applicants ({applicants.filter(a => a.jobId === job.id).length})
                      </button>
                      <Link
                        href={`/jobs/${job.id}`}
                        target="_blank"
                        className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors px-2.5 py-1.5 rounded-lg border border-border/60 hover:border-border bg-secondary/40"
                        title="View public listing page"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> View
                      </Link>
                      <button
                        onClick={() => startEditJob(job)}
                        className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors px-2.5 py-1.5 rounded-lg border border-border/60 hover:border-border bg-secondary/40"
                        title="Edit listing"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        onClick={() => duplicateJob(job)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors border border-border/50"
                        title="Duplicate listing"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {job.status !== "filled" && (
                        <button
                          onClick={() => markFilled(job.id)}
                          className="flex items-center gap-1 text-xs font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 transition-colors px-2.5 py-1.5 rounded-lg border border-purple-200"
                          title="Mark position as filled"
                        >
                          <CheckCheck className="w-3.5 h-3.5" /> Filled
                        </button>
                      )}
                      <button onClick={() => toggleActive(job.id)}
                        className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors px-3 py-1.5 rounded-lg border border-border/60 hover:border-border bg-secondary/40"
                      >
                        {job.active ? <><ToggleRight className="w-4 h-4 text-green-500" /> Active</> : <><ToggleLeft className="w-4 h-4" /> Paused</>}
                      </button>
                      <button
                        onClick={() => deleteJob(job.id)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-red-600 hover:bg-red-50 transition-colors"
                        title="Delete listing"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
              {jobs.length === 0 && (
                <div className="text-center py-20 text-muted-foreground">
                  <Briefcase className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  <p className="font-semibold">No jobs posted yet</p>
                  <p className="text-sm mt-1">Click "Post a Job" to get started</p>
                </div>
              )}
            </motion.div>
          )}

          {/* ══════════════ APPLICANTS ══════════════ */}
          {tab === "applicants" && (
            <motion.div key="applicants" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }} className="flex gap-5">

              {/* Left: job selector */}
              <div className="hidden md:flex flex-col gap-2 w-56 flex-shrink-0">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1 px-1">Job Listings</p>
                {jobs.map((job) => {
                  const count = applicants.filter((a) => a.jobId === job.id).length;
                  return (
                    <button key={job.id} onClick={() => { setSelectedJobId(job.id); setStageFilter("all"); setSearchQuery(""); }}
                      className={`text-left px-3 py-3 rounded-xl border text-sm transition-all ${selectedJobId === job.id ? "bg-primary/8 border-primary/30 shadow-sm" : "bg-white border-border/50 hover:border-primary/20 shadow-sm"}`}
                    >
                      <p className={`font-semibold leading-tight ${selectedJobId === job.id ? "text-primary" : "text-foreground"}`}>{job.title}</p>
                      <div className="flex items-center justify-between mt-1.5">
                        <span className="text-xs text-muted-foreground">{count} candidate{count !== 1 ? "s" : ""}</span>
                        {!job.active && <span className="text-[10px] bg-gray-100 text-gray-500 rounded-full px-1.5 py-0.5 font-semibold">Paused</span>}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right: applicants panel */}
              <div className="flex-1 min-w-0">
                {/* Pipeline summary */}
                <div className="grid grid-cols-5 gap-2 mb-5">
                  {STAGE_ORDER.map((stage) => {
                    const cfg = STAGE_CONFIG[stage];
                    const n = pipelineCounts[stage] ?? 0;
                    return (
                      <button key={stage} onClick={() => setStageFilter(stageFilter === stage ? "all" : stage)}
                        className={`rounded-xl border p-3 text-center transition-all ${stageFilter === stage ? `${cfg.bg} ${cfg.border} shadow-sm` : "bg-white border-border/50 hover:border-primary/20 shadow-sm"}`}
                      >
                        <p className={`text-2xl font-extrabold leading-none ${stageFilter === stage ? cfg.color : "text-foreground"}`}>{n}</p>
                        <p className={`text-[11px] font-medium mt-1 ${stageFilter === stage ? cfg.color : "text-muted-foreground"}`}>{cfg.label}</p>
                      </button>
                    );
                  })}
                </div>

                {/* Search + filter bar */}
                <div className="flex gap-2 mb-4">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input placeholder="Search candidates…" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9 h-10 bg-white border-border/60 shadow-sm" />
                  </div>
                  {/* Mobile job selector */}
                  <select value={selectedJobId} onChange={(e) => setSelectedJobId(e.target.value)}
                    className="md:hidden h-10 rounded-lg border border-border/60 bg-white px-3 text-sm shadow-sm focus:outline-none"
                  >
                    {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
                  </select>
                  <button onClick={() => setStageFilter("all")} className="h-10 px-3 rounded-lg border border-border/60 bg-white text-xs font-medium text-muted-foreground hover:text-foreground flex items-center gap-1.5 shadow-sm flex-shrink-0">
                    <Filter className="w-3.5 h-3.5" /> Clear
                  </button>
                </div>

                {/* Applicant cards */}
                <div className="space-y-3">
                  <AnimatePresence initial={false}>
                    {jobApplicants.map((ap, i) => {
                      const cfg = STAGE_CONFIG[ap.stage];
                      return (
                        <motion.div key={ap.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} transition={{ delay: i * 0.04 }}
                          className={`bg-white rounded-2xl border shadow-sm p-5 transition-all hover:shadow-md ${ap.stage === "offer" ? "border-green-300" : ap.stage === "rejected" ? "border-border/30 opacity-70" : "border-border/50"}`}
                        >
                          <div className="flex items-start gap-4">
                            <div className={`w-12 h-12 rounded-xl ${ap.avatarColor} flex items-center justify-center text-white font-extrabold text-sm flex-shrink-0`}>{ap.initials}</div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2 flex-wrap">
                                <div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h3 className="font-bold">{ap.name}</h3>
                                    <div className="flex">
                                      {Array.from({ length: 5 }).map((_, i) => (
                                        <Star key={i} className={`w-3 h-3 ${i < ap.rating ? "text-primary fill-primary" : "text-border"}`} />
                                      ))}
                                    </div>
                                    {ap.hasResume && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold flex-shrink-0">
                                        <FileText className="w-2.5 h-2.5" /> CV Attached
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground mt-0.5">
                                    <span className="font-semibold text-slate-800">{ap.title}</span>
                                    <span>·</span>
                                    <span className="text-emerald-700 font-semibold flex items-center gap-1">
                                      <ShieldCheck className="w-3 h-3 text-emerald-600" /> Verified Seeker
                                    </span>
                                    {ap.profileSnapshot?.availability?.immediateJoin && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                        <Zap className="w-2.5 h-2.5 fill-emerald-800" /> Immediate Joiner
                                      </span>
                                    )}
                                    {ap.profileSnapshot && ap.profileSnapshot.experienceYears > 0 && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200/60 text-[10px] font-semibold">
                                        <Briefcase className="w-2.5 h-2.5" /> {ap.profileSnapshot.experienceYears} yr{ap.profileSnapshot.experienceYears > 1 ? "s" : ""} exp
                                      </span>
                                    )}
                                    {ap.profileSnapshot?.availability?.type && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-medium capitalize">
                                        <Clock className="w-2.5 h-2.5" /> {ap.profileSnapshot.availability.type}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <span className={`px-2.5 py-1 rounded-full text-xs font-semibold flex-shrink-0 ${cfg.bg} ${cfg.color}`}>{cfg.label}</span>
                              </div>

                              {/* Skills */}
                              <div className="flex flex-wrap gap-1.5 mt-2.5">
                                {ap.skills.map((s) => <span key={s} className="px-2 py-0.5 rounded-md bg-secondary text-xs font-medium text-muted-foreground">{s}</span>)}
                              </div>

                              {/* Optional Candidate Message */}
                              {ap.note && (
                                <div className="mt-2.5 px-3 py-1.5 rounded-xl bg-amber-50/80 border border-amber-200/60 text-xs text-amber-900 flex items-start gap-1.5">
                                  <span className="font-bold text-amber-800 flex-shrink-0">Message:</span>
                                  <span className="line-clamp-2">{ap.note}</span>
                                </div>
                              )}

                              <div className="flex items-center justify-between mt-3 flex-wrap gap-2">
                                <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" />Applied {ap.appliedDate}</span>
                                  <a href={`mailto:${ap.email}`} className="flex items-center gap-1 hover:text-primary transition-colors"><Mail className="w-3 h-3" />{ap.email}</a>
                                  {ap.phone && (
                                    <span className="flex items-center gap-1 text-slate-700 font-medium"><Phone className="w-3 h-3 text-slate-500" />{ap.phone}</span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 flex-wrap">
                                  {ap.hasResume && (
                                    <button
                                      onClick={() => handleDownloadResume(ap.id)}
                                      disabled={resumeDownloading === ap.id}
                                      className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-blue-300 text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors disabled:opacity-60"
                                      title="Download candidate résumé"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      {resumeDownloading === ap.id ? "…" : "Résumé"}
                                    </button>
                                  )}
                                  {ap.phone && (
                                    <>
                                      <a
                                        href={`tel:${ap.phone}`}
                                        className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-green-300 text-green-700 bg-green-50 hover:bg-green-100 transition-colors"
                                        title={`Call candidate: ${ap.phone}`}
                                      >
                                        <Phone className="w-3.5 h-3.5" /> Call
                                      </a>
                                      <a
                                        href={`https://wa.me/${ap.phone.replace(/\D/g, "")}?text=${encodeURIComponent(
                                          `Hi ${ap.name}, we are reviewing your application for "${selectedJob?.title || "our open job"}" on ethye and would like to connect.`
                                        )}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-emerald-300 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 transition-colors"
                                        title="WhatsApp candidate"
                                      >
                                        <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                                      </a>
                                    </>
                                  )}

                                  <button onClick={() => setShowApplicantId(ap.id)}
                                    className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground px-2.5 py-1.5 rounded-lg border border-border/60 hover:border-border transition-colors bg-secondary/40"
                                  >
                                    <ChevronRight className="w-3.5 h-3.5" /> Profile
                                  </button>

                                  {/* Stage dropdown */}
                                  <select value={ap.stage} onChange={(e) => updateStage(ap.id, e.target.value as AppStage)}
                                    className={`h-8 rounded-lg border px-2 text-xs font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-ring transition-all ${cfg.bg} ${cfg.color} ${cfg.border}`}
                                  >
                                    {STAGE_ORDER.map((s) => <option key={s} value={s}>{STAGE_CONFIG[s].label}</option>)}
                                  </select>
                                </div>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>

                  {jobApplicants.length === 0 && (
                    <div className="text-center py-16 text-muted-foreground bg-white rounded-2xl border border-border/50">
                      <Inbox className="w-10 h-10 mx-auto mb-3 opacity-20" />
                      <p className="font-semibold">No candidates match</p>
                      <p className="text-sm mt-1">Try changing the stage filter or search</p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* ══════════════ BUSINESS PROFILE (JOB-006) ══════════════ */}
          {tab === "business" && (
            <motion.div
              key="business"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {/* Top Banner Status */}
              <div className="bg-white rounded-3xl border border-border/60 p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-primary to-amber-500 text-primary-foreground flex items-center justify-center font-black text-xl shadow-md shadow-primary/20 shrink-0">
                    {businessForm.name ? businessForm.name[0].toUpperCase() : "B"}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/20">
                        {businessForm.category || "Retail & Shop Assistant"}
                      </span>
                      {business?.verification?.status === "verified" ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 border border-emerald-500/20">
                          <ShieldCheck className="w-3.5 h-3.5" /> Verified Business
                        </span>
                      ) : business?.verification?.status === "pending" ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 border border-amber-500/20">
                          <Clock className="w-3.5 h-3.5" /> Verification in Review
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">
                          Unverified
                        </span>
                      )}
                    </div>
                    <h2 className="text-xl font-extrabold text-foreground">
                      {businessForm.name || "Your Business Name"}
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {businessForm.address || "Add workplace address to enable map pinning and candidate trust"}
                    </p>
                  </div>
                </div>

                {business?._id && (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      asChild
                      className="rounded-xl font-bold text-xs gap-1.5 border-border"
                    >
                      <Link href={`/businesses/${business._id}`}>
                        <ExternalLink className="w-3.5 h-3.5" /> View Public Shop Page
                      </Link>
                    </Button>
                  </div>
                )}
              </div>

              {/* Main 2-column layout */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left 2-cols: Profile Form */}
                <form onSubmit={saveBusinessProfile} className="lg:col-span-2 space-y-6">
                  <div className="bg-white rounded-3xl border border-border/60 p-6 shadow-sm space-y-5">
                    <h3 className="text-base font-extrabold text-foreground border-b border-border/40 pb-3">
                      Shop & Business Details
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label className="text-xs font-bold text-foreground mb-1.5 block">
                          Business / Shop Name *
                        </Label>
                        <Input
                          placeholder="e.g. Chitale Bandhu / Royal Cafe"
                          value={businessForm.name}
                          onChange={(e) =>
                            setBusinessForm({ ...businessForm, name: e.target.value })
                          }
                          className="bg-secondary/30 rounded-xl"
                          required
                        />
                      </div>

                      <div>
                        <Label className="text-xs font-bold text-foreground mb-1.5 block">
                          Primary Category *
                        </Label>
                        <select
                          value={businessForm.category}
                          onChange={(e) =>
                            setBusinessForm({ ...businessForm, category: e.target.value })
                          }
                          className="w-full h-10 rounded-xl border border-input bg-secondary/30 px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        >
                          <option value="Retail & Shop Assistant">Retail & Shop Assistant</option>
                          <option value="Restaurant & Café">Restaurant & Café</option>
                          <option value="Delivery & Driving">Delivery & Driving</option>
                          <option value="Salon & Beauty">Salon & Beauty</option>
                          <option value="Security Guard">Security Guard</option>
                          <option value="Housekeeping & Cleaning">Housekeeping & Cleaning</option>
                          <option value="Warehouse & Packing">Warehouse & Packing</option>
                          <option value="Electrician & Technician">Electrician & Technician</option>
                          <option value="Sales & Telecalling">Sales & Telecalling</option>
                          <option value="Office & Data Entry">Office & Data Entry</option>
                          <option value="Teaching & Tutoring">Teaching & Tutoring</option>
                          <option value="Healthcare & Care">Healthcare & Care</option>
                          <option value="Construction & Helper">Construction & Helper</option>
                          <option value="IT & Software">IT & Software</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>

                      <div>
                        <Label className="text-xs font-bold text-foreground mb-1.5 block">
                          Business Type (Map Icon)
                        </Label>
                        <select
                          aria-label="Business Type"
                          value={businessForm.businessType || "other_business"}
                          onChange={(e) =>
                            setBusinessForm({
                              ...businessForm,
                              businessType: e.target.value as BusinessTypeSlug,
                            })
                          }
                          className="w-full h-10 rounded-xl border border-input bg-secondary/30 px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                        >
                          {BUSINESS_TYPE_METADATA.map((bt) => (
                            <option key={bt.slug} value={bt.slug}>
                              {bt.labels.en}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <Label className="text-xs font-bold text-foreground">
                          Workplace Address *
                        </Label>
                        <button
                          type="button"
                          onClick={() => {
                            if (navigator.geolocation) {
                              navigator.geolocation.getCurrentPosition(async (pos) => {
                                setBusinessForm((prev) => ({
                                  ...prev,
                                  latitude: pos.coords.latitude,
                                  longitude: pos.coords.longitude,
                                }));
                                setRToasts((p) => [
                                  {
                                    id: `toast-${Date.now()}`,
                                    title: "GPS Location Attached",
                                    body: `Coordinates: ${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`,
                                  },
                                  ...p,
                                ]);
                              });
                            }
                          }}
                          className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-1"
                        >
                          <MapPin className="w-3 h-3" /> Pin Current GPS
                        </button>
                      </div>
                      <Input
                        placeholder="e.g. Shop 12, Paud Road, Near City Pride, Kothrud, Pune"
                        value={businessForm.address}
                        onChange={(e) =>
                          setBusinessForm({ ...businessForm, address: e.target.value })
                        }
                        className="bg-secondary/30 rounded-xl"
                        required
                      />
                    </div>

                    <div>
                      <Label className="text-xs font-bold text-foreground mb-1.5 block">
                        About Your Business & Work Culture
                      </Label>
                      <textarea
                        rows={4}
                        placeholder="Tell job seekers about your shop, years in business, work atmosphere, and team..."
                        value={businessForm.description || ""}
                        onChange={(e) =>
                          setBusinessForm({ ...businessForm, description: e.target.value })
                        }
                        className="w-full rounded-2xl border border-input bg-secondary/30 p-3 text-xs leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-primary resize-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label className="text-xs font-bold text-foreground mb-1.5 block">
                          Shop Phone Number
                        </Label>
                        <Input
                          placeholder="e.g. +91 98765 43210"
                          value={businessForm.phone || ""}
                          onChange={(e) =>
                            setBusinessForm({ ...businessForm, phone: e.target.value })
                          }
                          className="bg-secondary/30 rounded-xl"
                        />
                      </div>
                      <div>
                        <Label className="text-xs font-bold text-foreground mb-1.5 block">
                          WhatsApp Hiring Number
                        </Label>
                        <Input
                          placeholder="e.g. +91 98765 43210"
                          value={businessForm.whatsapp || ""}
                          onChange={(e) =>
                            setBusinessForm({ ...businessForm, whatsapp: e.target.value })
                          }
                          className="bg-secondary/30 rounded-xl"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label className="text-xs font-bold text-foreground mb-1.5 block">
                          Opening Hours
                        </Label>
                        <Input
                          placeholder="e.g. Mon – Sat: 9:30 AM – 8:30 PM"
                          value={businessForm.openingHours || ""}
                          onChange={(e) =>
                            setBusinessForm({ ...businessForm, openingHours: e.target.value })
                          }
                          className="bg-secondary/30 rounded-xl"
                        />
                      </div>
                      <div>
                        <Label className="text-xs font-bold text-foreground mb-1.5 block">
                          Official Website / Social Link
                        </Label>
                        <Input
                          placeholder="e.g. https://mybusiness.in"
                          value={businessForm.website || ""}
                          onChange={(e) =>
                            setBusinessForm({ ...businessForm, website: e.target.value })
                          }
                          className="bg-secondary/30 rounded-xl"
                        />
                      </div>
                    </div>

                    {/* Shop Banner Image */}
                    <div>
                      <Label className="text-xs font-bold text-foreground mb-2 block">
                        Shop Banner Image (Hero Cover & Map Hover)
                      </Label>
                      <div className="flex flex-wrap gap-2 mb-3">
                        <Input
                          placeholder="Paste banner image URL or upload a wide photo..."
                          value={businessForm.bannerImage || ""}
                          onChange={(e) =>
                            setBusinessForm({ ...businessForm, bannerImage: e.target.value })
                          }
                          className="bg-secondary/30 rounded-xl text-xs flex-1 min-w-[180px]"
                        />
                        <label className="inline-flex items-center justify-center rounded-xl text-xs font-bold shrink-0 px-3 py-2 border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 cursor-pointer transition-colors">
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handleBannerFileUpload}
                            disabled={bannerUploading}
                            className="hidden"
                          />
                          {bannerUploading ? "Uploading..." : "Upload Banner (WebP)"}
                        </label>
                      </div>
                      {businessForm.bannerImage && (
                        <div className="relative h-32 w-full rounded-2xl overflow-hidden border border-border/70 group mb-4">
                          <img
                            src={businessForm.bannerImage}
                            alt="Shop Banner Preview"
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => setBusinessForm((prev) => ({ ...prev, bannerImage: "" }))}
                            className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/90"
                            aria-label="Remove banner"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Workplace Photos */}
                    <div>
                      <Label className="text-xs font-bold text-foreground mb-2 block">
                        Workplace & Shop Photos
                      </Label>
                      <div className="flex flex-wrap gap-2 mb-3">
                        <Input
                          placeholder="Paste image URL (e.g. store front, counter, interior)..."
                          value={newPhotoUrl}
                          onChange={(e) => setNewPhotoUrl(e.target.value)}
                          className="bg-secondary/30 rounded-xl text-xs flex-1 min-w-[180px]"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={addPhoto}
                          className="rounded-xl text-xs font-bold shrink-0"
                        >
                          + Add URL
                        </Button>
                        <label className="inline-flex items-center justify-center rounded-xl text-xs font-bold shrink-0 px-3 py-2 border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 cursor-pointer transition-colors">
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handlePhotoFileUpload}
                            disabled={photoUploading}
                            className="hidden"
                          />
                          {photoUploading ? "Uploading..." : "Upload Photo (WebP)"}
                        </label>
                      </div>

                      {businessForm.photos && businessForm.photos.length > 0 && (
                        <div className="grid grid-cols-3 gap-3">
                          {businessForm.photos.map((p, i) => (
                            <div
                              key={i}
                              className="relative aspect-video rounded-xl overflow-hidden border border-border/70 group"
                            >
                              <img src={p} alt="Shop" className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={() => removePhoto(i)}
                                className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/90 opacity-0 group-hover:opacity-100 transition-opacity"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-2">
                      <Button
                        type="submit"
                        disabled={businessSaving}
                        className="w-full h-11 rounded-xl font-bold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm shadow-primary/20"
                      >
                        {businessSaving ? "Saving Business Profile..." : "Save Business Profile"}
                      </Button>
                    </div>
                  </div>
                </form>

                {/* Right Column: Verification & Linked Jobs */}
                <div className="space-y-6">
                  {/* Verification Card */}
                  <div className="bg-white rounded-3xl border border-border/60 p-6 shadow-sm space-y-4">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-primary" />
                      <h3 className="text-sm font-extrabold text-foreground">
                        Business Verification
                      </h3>
                    </div>

                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Verified businesses display a trust badge across all jobs, receiving up to 3x more local candidate applications.
                    </p>

                    {business?.verification?.status === "verified" ? (
                      <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3">
                        <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                        <div>
                          <div className="text-xs font-bold text-emerald-800">
                            Verified Employer
                          </div>
                          <p className="text-[11px] text-emerald-700 mt-0.5">
                            Your business documents have been verified by the ethye team.
                          </p>
                        </div>
                      </div>
                    ) : business?.verification?.status === "pending" ? (
                      <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center gap-3">
                        <Clock className="w-6 h-6 text-amber-600 shrink-0" />
                        <div>
                          <div className="text-xs font-bold text-amber-800">
                            Verification Under Review
                          </div>
                          <p className="text-[11px] text-amber-700 mt-0.5">
                            Submitted documents are being reviewed (usually within 24 hours).
                          </p>
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={handleRequestVerification} className="space-y-3 pt-1">
                        <div>
                          <Label className="text-[11px] font-semibold text-muted-foreground mb-1 block">
                            Document Type
                          </Label>
                          <select
                            value={verifyDocType}
                            onChange={(e) => setVerifyDocType(e.target.value)}
                            className="w-full h-9 rounded-xl border border-input bg-secondary/30 px-3 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-primary"
                          >
                            <option value="GSTIN">GSTIN (Goods & Services Tax)</option>
                            <option value="UDYAM">Udyam Registration (MSME)</option>
                            <option value="SHOP_ACT">Shop & Establishment License</option>
                            <option value="FSSAI">FSSAI Food License</option>
                            <option value="PAN">Business PAN Card</option>
                          </select>
                        </div>

                        <div>
                          <Label className="text-[11px] font-semibold text-muted-foreground mb-1 block">
                            License / Registration Number
                          </Label>
                          <Input
                            placeholder="e.g. 27AAAAA0000A1Z5"
                            value={verifyDocNumber}
                            onChange={(e) => setVerifyDocNumber(e.target.value)}
                            className="h-9 rounded-xl bg-secondary/30 text-xs font-mono uppercase"
                            required
                          />
                        </div>

                        <Button
                          type="submit"
                          disabled={isVerifying || !verifyDocNumber.trim()}
                          className="w-full h-9 rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90"
                        >
                          {isVerifying ? "Submitting..." : "Submit for Verification"}
                        </Button>
                      </form>
                    )}
                  </div>

                  {/* Auto-linking to Jobs Info */}
                  <div className="bg-secondary/30 border border-border/60 rounded-3xl p-6 shadow-sm space-y-2">
                    <div className="flex items-center gap-2">
                      <Store className="w-4 h-4 text-primary" />
                      <h4 className="text-xs font-bold text-foreground">
                        Automatic Job Linking
                      </h4>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      All your active listings ({jobs.length} jobs) automatically link to your business profile, displaying your verified address and store branding on the map explorer.
                    </p>
                  </div>
                </div>
              </div>

              {business?._id && (
                <>
                  <BusinessCountersCard />
                  <OffersManager />
                  <FeaturedPackCard />
                </>
              )}
              <BrandsManager />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* ── Applicant detail drawer ── */}
      <AnimatePresence>
        {showApplicantId && detailApplicant && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowApplicantId(null)} className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50" />
            <motion.div
              initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 280, damping: 28 }}
              className="fixed right-0 top-0 h-full w-full max-w-sm bg-white shadow-2xl z-50 flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between px-6 py-5 border-b border-border/50">
                <h3 className="text-lg font-extrabold">Candidate Profile</h3>
                <button onClick={() => setShowApplicantId(null)} className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-muted-foreground hover:bg-secondary/80 transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
                {/* Header */}
                <div className="flex items-center gap-4">
                  <div className={`w-16 h-16 rounded-2xl ${detailApplicant.avatarColor} flex items-center justify-center text-white font-extrabold text-xl`}>{detailApplicant.initials}</div>
                  <div>
                    <h4 className="text-xl font-extrabold">{detailApplicant.name}</h4>
                    <p className="text-muted-foreground">{detailApplicant.title}</p>
                    <div className="flex mt-1">{Array.from({ length: 5 }).map((_, i) => <Star key={i} className={`w-3.5 h-3.5 ${i < detailApplicant.rating ? "text-primary fill-primary" : "text-border"}`} />)}</div>
                  </div>
                </div>

                {/* Info */}
                <div className="space-y-3">
                  <div className="flex items-center gap-3 text-sm">
                    <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-muted-foreground flex-shrink-0"><Mail className="w-3.5 h-3.5" /></div>
                    <div><p className="text-xs text-muted-foreground font-medium">Email</p><a href={`mailto:${detailApplicant.email}`} className="font-semibold text-primary hover:underline">{detailApplicant.email}</a></div>
                  </div>
                  {detailApplicant.phone ? (
                    <div className="flex items-center gap-3 text-sm">
                      <div className="w-8 h-8 rounded-lg bg-green-50 flex items-center justify-center text-green-700 flex-shrink-0"><Phone className="w-3.5 h-3.5" /></div>
                      <div><p className="text-xs text-muted-foreground font-medium">Phone</p><a href={`tel:${detailApplicant.phone}`} className="font-semibold text-green-700 hover:underline">{detailApplicant.phone}</a></div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 text-sm">
                      <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-muted-foreground flex-shrink-0"><Phone className="w-3.5 h-3.5" /></div>
                      <div><p className="text-xs text-muted-foreground font-medium">Phone</p><p className="text-xs text-muted-foreground">Not provided by applicant</p></div>
                    </div>
                  )}
                  <div className="flex items-center gap-3 text-sm">
                    <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center text-muted-foreground flex-shrink-0"><Clock className="w-3.5 h-3.5" /></div>
                    <div><p className="text-xs text-muted-foreground font-medium">Applied Date</p><p className="font-semibold">{detailApplicant.appliedDate}</p></div>
                  </div>
                </div>

                {/* Candidate Qualifications Snapshot (APP-005) */}
                {detailApplicant.profileSnapshot && (
                  <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-primary fill-primary" /> Qualifications Snapshot
                      </p>
                      {detailApplicant.profileSnapshot.availability?.immediateJoin && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                          <Check className="w-3 h-3 stroke-[3]" /> Immediate Joiner
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="bg-white rounded-xl border border-slate-200/60 p-2.5">
                        <p className="text-[10px] text-muted-foreground uppercase font-bold">Experience</p>
                        <p className="font-bold text-slate-800 mt-0.5">
                          {detailApplicant.profileSnapshot.experienceYears > 0
                            ? `${detailApplicant.profileSnapshot.experienceYears} Year${detailApplicant.profileSnapshot.experienceYears > 1 ? "s" : ""}`
                            : "Entry / Fresher"}
                        </p>
                      </div>

                      {detailApplicant.profileSnapshot.availability?.type && (
                        <div className="bg-white rounded-xl border border-slate-200/60 p-2.5">
                          <p className="text-[10px] text-muted-foreground uppercase font-bold">Availability</p>
                          <p className="font-bold text-slate-800 mt-0.5 capitalize">
                            {detailApplicant.profileSnapshot.availability.type}
                            {detailApplicant.profileSnapshot.availability.shifts?.length
                              ? ` (${detailApplicant.profileSnapshot.availability.shifts.join(", ")})`
                              : ""}
                          </p>
                        </div>
                      )}

                      {detailApplicant.profileSnapshot.expectedPay?.min && (
                        <div className="bg-white rounded-xl border border-slate-200/60 p-2.5">
                          <p className="text-[10px] text-muted-foreground uppercase font-bold">Expected Pay</p>
                          <p className="font-bold text-emerald-700 mt-0.5">
                            ₹{detailApplicant.profileSnapshot.expectedPay.min.toLocaleString("en-IN")}
                            {detailApplicant.profileSnapshot.expectedPay.max ? `–₹${detailApplicant.profileSnapshot.expectedPay.max.toLocaleString("en-IN")}` : ""} / {detailApplicant.profileSnapshot.expectedPay.period}
                          </p>
                        </div>
                      )}

                      {detailApplicant.profileSnapshot.education && (
                        <div className="bg-white rounded-xl border border-slate-200/60 p-2.5">
                          <p className="text-[10px] text-muted-foreground uppercase font-bold">Education</p>
                          <p className="font-bold text-slate-800 mt-0.5 capitalize">
                            {detailApplicant.profileSnapshot.education}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Skills */}
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Skills Snapshot</p>
                  <div className="flex flex-wrap gap-2">
                    {detailApplicant.skills.map((s) => <span key={s} className="px-3 py-1 rounded-full bg-primary/10 text-primary text-sm font-semibold">{s}</span>)}
                  </div>
                </div>

                {/* Résumé Download in Drawer */}
                {detailApplicant.hasResume && (
                  <div className="bg-blue-50/80 border border-blue-200 rounded-2xl px-4 py-3.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-blue-600" />
                        <div>
                          <p className="text-xs font-bold text-blue-800">CV / Résumé Attached</p>
                          <p className="text-[11px] text-blue-600 mt-0.5">Submitted with application</p>
                        </div>
                      </div>
                      <button
                        onClick={() => handleDownloadResume(detailApplicant.id)}
                        disabled={resumeDownloading === detailApplicant.id}
                        className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-60"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {resumeDownloading === detailApplicant.id ? "Downloading…" : "Download"}
                      </button>
                    </div>
                  </div>
                )}

                {/* Candidate Message / Cover Note */}
                {detailApplicant.note && (
                  <div className="bg-amber-50/80 border border-amber-200 rounded-2xl px-4 py-3.5 space-y-1">
                    <p className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" /> Candidate Note / Message
                    </p>
                    <p className="text-xs text-amber-950 whitespace-pre-line leading-relaxed">{detailApplicant.note}</p>
                  </div>
                )}

                {/* Current stage */}
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Pipeline Stage</p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {STAGE_ORDER.map((s) => {
                      const cfg = STAGE_CONFIG[s];
                      const active = detailApplicant.stage === s;
                      return (
                        <button key={s} onClick={() => updateStage(detailApplicant.id, s)}
                          className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-all ${active ? `${cfg.bg} ${cfg.border} ${cfg.color}` : "bg-white border-border/50 text-muted-foreground hover:border-primary/20"}`}
                        >
                          {active && <CheckCircle2 className="w-4 h-4 flex-shrink-0" />}
                          {!active && <div className="w-4 h-4 rounded-full border-2 border-current opacity-30 flex-shrink-0" />}
                          {cfg.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Footer actions */}
              <div className="px-6 py-4 border-t border-border/50 flex flex-col gap-2">
                {detailApplicant.phone && (
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={`tel:${detailApplicant.phone}`}
                      className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-green-300 text-green-700 bg-green-50 hover:bg-green-100 font-bold text-xs transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5" /> Call Now
                    </a>
                    <a
                      href={`https://wa.me/${detailApplicant.phone.replace(/\D/g, "")}?text=${encodeURIComponent(
                        `Hi ${detailApplicant.name}, we reviewed your application on ethye and would like to connect!`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-emerald-300 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 font-bold text-xs transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                    </a>
                  </div>
                )}
                <div className="flex gap-2">
                  <Button className="flex-1 gap-2 rounded-xl font-bold" onClick={() => updateStage(detailApplicant.id, "interview")}>
                    Schedule Interview
                  </Button>
                  <Button variant="outline" className="gap-2 rounded-xl font-semibold text-red-600 hover:bg-red-50 hover:border-red-200" onClick={() => updateStage(detailApplicant.id, "rejected")}>
                    <X className="w-4 h-4" /> Reject
                  </Button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ── Post Job Modal with 5-Step Stepper (JOB-003) ── */}
      <AnimatePresence>
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                setShowModal(false);
                setStepperInitialJob(null);
              }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16 }}
              transition={{ type: "spring", stiffness: 350, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 w-full max-w-3xl my-6"
            >
              <PostJobStepper
                initialJob={stepperInitialJob}
                onCancel={() => {
                  setShowModal(false);
                  setStepperInitialJob(null);
                }}
                onSuccess={(createdJob) => {
                  const newPosted: PostedJob = {
                    id: createdJob._id || String(Date.now()),
                    title: createdJob.title,
                    category: createdJob.category || "Other",
                    type: createdJob.type || "full-time",
                    location: createdJob.location,
                    salary: createdJob.salary || "Competitive",
                    description: createdJob.description,
                    skills: createdJob.skills || [],
                    applicants: 0,
                    views: 0,
                    posted: "Just now",
                    active: true,
                    status: "active",
                  };
                  setJobs((prev) => [newPosted, ...prev]);
                  setSelectedJobId(newPosted.id);
                  setRToasts((p) => [
                    {
                      id: `toast-${Date.now()}`,
                      title: "🎉 Job Listing Live!",
                      body: `"${createdJob.title}" is now active and discoverable on the map.`,
                    },
                    ...p,
                  ]);
                }}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Edit Job Modal ── */}
      <AnimatePresence>
        {editingJob && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setEditingJob(null)} className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} transition={{ type: "spring", stiffness: 300, damping: 25 }}
              className="fixed inset-0 z-50 flex items-center justify-center px-4"
            >
              <div className="w-full max-w-lg max-h-[90vh] bg-white rounded-3xl shadow-2xl overflow-hidden">
                <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-border/50">
                  <div>
                    <h3 className="text-xl font-extrabold">Edit Job Listing</h3>
                    <p className="text-sm text-muted-foreground mt-0.5">Update details for "{editingJob.title}"</p>
                  </div>
                  <button onClick={() => setEditingJob(null)} className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-muted-foreground hover:bg-secondary/80 transition-colors">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <form onSubmit={saveEditJob} className="px-6 py-5 space-y-4 max-h-[60vh] overflow-y-auto">
                  <div>
                    <Label className="text-sm font-medium mb-1.5 block">Job Title *</Label>
                    <Input placeholder="e.g. Retail Store Supervisor" value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} className="bg-secondary/30" required />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-sm font-medium mb-1.5 block">Category *</Label>
                      <select
                        value={editForm.category}
                        onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                        className="w-full h-10 rounded-lg border border-input bg-secondary/30 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                      >
                        <option value="Retail & Shop Assistant">Retail & Shop Assistant</option>
                        <option value="Salon & Beauty">Salon & Beauty</option>
                        <option value="Restaurant & Café">Restaurant & Café</option>
                        <option value="Delivery & Driving">Delivery & Driving</option>
                        <option value="Security Guard">Security Guard</option>
                        <option value="Housekeeping & Cleaning">Housekeeping & Cleaning</option>
                        <option value="Warehouse & Packing">Warehouse & Packing</option>
                        <option value="Construction & Helper">Construction & Helper</option>
                        <option value="Electrician & Technician">Electrician & Technician</option>
                        <option value="Sales & Telecalling">Sales & Telecalling</option>
                        <option value="Office & Data Entry">Office & Data Entry</option>
                        <option value="Teaching & Tutoring">Teaching & Tutoring</option>
                        <option value="Healthcare & Care">Healthcare & Care</option>
                        <option value="IT & Software">IT & Software</option>
                        <option value="Marketing & Design">Marketing & Design</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div>
                      <Label className="text-sm font-medium mb-1.5 block">Job Type *</Label>
                      <select value={editForm.type} onChange={(e) => setEditForm({ ...editForm, type: e.target.value })} className="w-full h-10 rounded-lg border border-input bg-secondary/30 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring">
                        <option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option><option value="freelance">Freelance</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-sm font-medium mb-1.5 block">Salary Range</Label>
                      <Input placeholder="e.g. ₹25,000 – ₹35,000 / mo" value={editForm.salary} onChange={(e) => setEditForm({ ...editForm, salary: e.target.value })} className="bg-secondary/30" />
                    </div>
                    <div>
                      <Label className="text-sm font-medium mb-1.5 block">Location *</Label>
                      <Input placeholder="e.g. Kothrud, Pune" value={editForm.location} onChange={(e) => setEditForm({ ...editForm, location: e.target.value })} className="bg-secondary/30" required />
                    </div>
                  </div>
                  <div>
                    <Label className="text-sm font-medium mb-1.5 block">Skills Required</Label>
                    <Input placeholder="e.g. Retail, Customer Service" value={editForm.skills} onChange={(e) => setEditForm({ ...editForm, skills: e.target.value })} className="bg-secondary/30" />
                  </div>
                  <div>
                    <Label className="text-sm font-medium mb-1.5 block">Résumé / CV Policy</Label>
                    <select
                      value={editForm.resumePolicy}
                      onChange={(e) => setEditForm({ ...editForm, resumePolicy: e.target.value as any })}
                      className="w-full h-10 rounded-lg border border-input bg-secondary/30 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <option value="none">Not Needed – no résumé required</option>
                      <option value="optional">Optional – seeker can attach if they have one</option>
                      <option value="required">Required – seeker must attach a résumé</option>
                    </select>
                    <p className="text-xs text-muted-foreground mt-1">Only PDF and DOCX accepted, max 5 MB.</p>
                  </div>
                  <div>
                    <Label className="text-sm font-medium mb-1.5 block">Job Description *</Label>
                    <textarea rows={4} placeholder="Describe the role, responsibilities, and requirements…" value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} required className="w-full rounded-lg border border-input bg-secondary/30 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none" />
                  </div>
                  <div className="pt-1 pb-1 flex gap-2">
                    <Button type="button" variant="outline" className="flex-1 h-11 rounded-xl" onClick={() => setEditingJob(null)}>
                      Cancel
                    </Button>
                    <Button type="submit" className="flex-1 h-11 rounded-xl font-bold gap-2 shadow-sm shadow-primary/20" disabled={isUpdating || !editForm.title || !editForm.location || !editForm.description}>
                      <CheckCheck className="w-4 h-4" /> {isUpdating ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </form>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
