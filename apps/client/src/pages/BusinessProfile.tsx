import React, { useEffect, useState } from "react";
import { useRoute, useLocation, Link } from "wouter";
import { motion } from "framer-motion";
import {
  Building2,
  MapPin,
  Phone,
  MessageSquare,
  Globe,
  Mail,
  Clock,
  ShieldCheck,
  Briefcase,
  ChevronLeft,
  ArrowRight,
  ExternalLink,
  Store,
  Share2,
  CheckCircle2,
  AlertCircle,
  IndianRupee,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { businessApi, type Business } from "@/api/business";
import { formatJobSalary, type Job } from "@/api/jobs";
import { useToast } from "@/hooks/use-toast";

export default function BusinessProfilePage() {
  const [, params] = useRoute("/businesses/:id");
  const [, navigate] = useLocation();
  const { toast } = useToast();

  const businessId = params?.id;

  const [business, setBusiness] = useState<Business | null>(null);
  const [activeJobs, setActiveJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!businessId) return;
    let mounted = true;
    setLoading(true);

    businessApi
      .getById(businessId)
      .then((res) => {
        if (!mounted) return;
        setBusiness(res.business);
        setActiveJobs(res.activeJobs || []);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err?.message || "Could not load business details");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [businessId]);

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: `${business?.name || "Business Profile"} | JobNearby`,
        text: `Check out ${business?.name} and their open vacancies on JobNearby!`,
        url: window.location.href,
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(window.location.href);
      toast({
        title: "Link Copied! 📋",
        description: "Business profile link copied to clipboard.",
      });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-full border-4 border-primary/20 border-t-primary animate-spin mx-auto" />
          <p className="text-xs font-semibold text-muted-foreground">Loading business profile...</p>
        </div>
      </div>
    );
  }

  if (error || !business) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 text-center">
        <div className="w-16 h-16 rounded-full bg-red-500/10 text-red-500 flex items-center justify-center mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold mb-2">Business Not Found</h2>
        <p className="text-sm text-muted-foreground mb-6 max-w-sm">
          {error || "The business profile you are looking for does not exist or has been removed."}
        </p>
        <Button onClick={() => navigate("/explore")} className="rounded-xl font-bold gap-2">
          <ChevronLeft className="w-4 h-4" /> Back to Explore
        </Button>
      </div>
    );
  }

  const isVerified = business.verification?.status === "verified";
  const initials = business.name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col pb-16">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-card/85 backdrop-blur-md border-b border-border/70 px-4 sm:px-6 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => window.history.back()}
            className="rounded-xl text-xs gap-1.5"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back</span>
          </Button>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleShare}
              className="rounded-xl text-xs gap-1.5 border-border"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </Button>
            <Button
              size="sm"
              asChild
              className="rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
            >
              <Link href="/explore">View on Map</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Brand Header */}
      <div className="bg-gradient-to-r from-secondary/80 via-secondary/40 to-secondary/80 border-b border-border/60 py-10 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-gradient-to-tr from-primary to-amber-500 text-primary-foreground flex items-center justify-center text-2xl sm:text-3xl font-black shadow-xl shadow-primary/20 shrink-0">
              {business.logo ? (
                <img
                  src={business.logo}
                  alt={business.name}
                  className="w-full h-full object-cover rounded-3xl"
                />
              ) : (
                initials
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/15 text-primary border border-primary/20">
                  {business.category}
                </span>
                {isVerified ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    <ShieldCheck className="w-3.5 h-3.5" /> Verified Business
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-secondary text-muted-foreground">
                    Registered Employer
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
                {business.name}
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                <span>{business.address}</span>
              </p>
            </div>
          </div>

          {/* Quick Contact Actions */}
          <div className="flex items-center gap-2.5 flex-wrap">
            {business.phone && (
              <Button
                asChild
                className="rounded-xl font-bold text-xs gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 shadow-md shadow-primary/20"
              >
                <a href={`tel:${business.phone}`}>
                  <Phone className="w-3.5 h-3.5" /> Call Shop
                </a>
              </Button>
            )}
            {business.whatsapp && (
              <Button
                asChild
                variant="outline"
                className="rounded-xl font-bold text-xs gap-1.5 border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
              >
                <a
                  href={`https://wa.me/${business.whatsapp.replace(/\D/g, "")}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                </a>
              </Button>
            )}
            {business.website && (
              <Button
                asChild
                variant="outline"
                className="rounded-xl text-xs gap-1.5 border-border"
              >
                <a href={business.website} target="_blank" rel="noreferrer">
                  <Globe className="w-3.5 h-3.5" /> Website
                </a>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Main Body */}
      <main className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: About, Photos, Details */}
        <div className="lg:col-span-2 space-y-6">
          {/* About Section */}
          <section className="bg-card border border-border/70 rounded-3xl p-6 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3">
              About the Business
            </h2>
            <p className="text-sm leading-relaxed text-foreground whitespace-pre-line">
              {business.description ||
                `${business.name} is a local business based in ${business.address}, offering job opportunities in ${business.category}.`}
            </p>
          </section>

          {/* Photos Gallery */}
          {business.photos && business.photos.length > 0 && (
            <section className="bg-card border border-border/70 rounded-3xl p-6 shadow-sm">
              <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3">
                Workplace Photos ({business.photos.length})
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {business.photos.map((photo, i) => (
                  <div
                    key={i}
                    className="aspect-video rounded-2xl overflow-hidden border border-border bg-secondary/30"
                  >
                    <img
                      src={photo}
                      alt={`${business.name} photo ${i + 1}`}
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Active Job Vacancies */}
          <section className="bg-card border border-border/70 rounded-3xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-black text-foreground">
                  Current Openings ({activeJobs.length})
                </h2>
                <p className="text-xs text-muted-foreground">
                  Immediate hiring opportunities at {business.name}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary">
                ⚡ Active Hiring
              </span>
            </div>

            {activeJobs.length === 0 ? (
              <div className="py-8 text-center bg-secondary/20 rounded-2xl border border-dashed border-border/70">
                <Store className="w-8 h-8 text-muted-foreground mx-auto mb-2 opacity-50" />
                <p className="text-xs font-semibold text-foreground">No active vacancies right now</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Check back soon or explore other jobs nearby on the map.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeJobs.map((job) => (
                  <div
                    key={job._id}
                    className="p-4 rounded-2xl border border-border/70 bg-card hover:bg-secondary/20 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-secondary text-foreground capitalize">
                          {job.type}
                        </span>
                        <span className="text-[10px] font-medium text-muted-foreground">
                          {job.category}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-foreground hover:text-primary transition-colors">
                        <Link href={`/jobs/${job._id}`}>{job.title}</Link>
                      </h3>
                      <div className="flex items-center gap-2 text-xs font-bold text-primary mt-1">
                        <span>{formatJobSalary(job)}</span>
                        <span className="text-muted-foreground font-normal">•</span>
                        <span className="text-muted-foreground font-normal text-[11px]">
                          {job.location}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        asChild
                        className="rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 gap-1.5 shadow-sm"
                      >
                        <Link href={`/jobs/${job._id}`}>
                          <span>View & Apply</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Sidebar: Workplace details & Verification info */}
        <div className="space-y-6">
          {/* Location & Timings Card */}
          <div className="bg-card border border-border/70 rounded-3xl p-6 shadow-sm space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Workplace Details
            </h3>

            <div>
              <span className="text-[11px] font-semibold text-muted-foreground block mb-1">
                ADDRESS
              </span>
              <p className="text-xs font-medium text-foreground leading-relaxed flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                <span>{business.address}</span>
              </p>
            </div>

            {business.openingHours && (
              <div>
                <span className="text-[11px] font-semibold text-muted-foreground block mb-1">
                  OPENING HOURS
                </span>
                <p className="text-xs font-medium text-foreground flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span>{business.openingHours}</span>
                </p>
              </div>
            )}

            {business.email && (
              <div>
                <span className="text-[11px] font-semibold text-muted-foreground block mb-1">
                  OFFICIAL EMAIL
                </span>
                <a
                  href={`mailto:${business.email}`}
                  className="text-xs font-medium text-primary hover:underline flex items-center gap-1.5 truncate"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{business.email}</span>
                </a>
              </div>
            )}

            <div className="pt-2">
              <Button
                variant="outline"
                size="sm"
                asChild
                className="w-full rounded-xl text-xs font-bold border-border gap-1.5"
              >
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    business.address
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Directions on Google Maps
                </a>
              </Button>
            </div>
          </div>

          {/* Trust & Verification Badge Card */}
          <div className="bg-secondary/30 border border-border/70 rounded-3xl p-6 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-500" />
              <h3 className="text-xs font-bold text-foreground">JobNearby Trust Standard</h3>
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Employers on JobNearby are required to provide genuine local workplace details. No candidate registration fees are ever permitted.
            </p>
            <div className="pt-1 flex items-center gap-2 text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" /> Direct Neighborhood Employer
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
