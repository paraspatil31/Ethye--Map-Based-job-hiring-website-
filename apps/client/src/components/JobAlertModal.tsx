import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslation } from "react-i18next";
import {
  MapPin,
  Sliders,
  DollarSign,
  Briefcase,
  Layers,
  X,
  Check,
  AlertCircle,
  Loader2,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AreaSearchModal } from "./AreaSearchModal";
import {
  jobAlertsApi,
  type JobAlert,
  type CreateJobAlertInput,
  type UpdateJobAlertInput,
} from "@/api/job-alerts";
import { categoryLabel } from "@/lib/categories";

export const ALERT_CATEGORIES = [
  "Retail & Shop Assistant",
  "Salon & Beauty",
  "Restaurant & Café",
  "Delivery & Driving",
  "Security Guard",
  "Housekeeping & Cleaning",
  "Warehouse & Packing",
  "Construction & Helper",
  "Electrician & Technician",
  "Sales & Telecalling",
  "Office & Data Entry",
  "Teaching & Tutoring",
  "Healthcare & Care",
  "IT & Software",
  "Marketing & Design",
  "Other",
] as const;

export const ALERT_JOB_TYPES = [
  { value: "full-time", label: "Full Time" },
  { value: "part-time", label: "Part Time" },
  { value: "contract", label: "Contract" },
  { value: "daily-wage", label: "Daily Wage" },
  { value: "freelance", label: "Freelance" },
  { value: "internship", label: "Internship" },
] as const;

interface JobAlertModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  alert?: JobAlert | null;
  alertCount: number;
  maxAlerts?: number;
  onSaved: (alert: JobAlert) => void;
}

export function JobAlertModal({
  open,
  onOpenChange,
  alert,
  alertCount,
  maxAlerts = 5,
  onSaved,
}: JobAlertModalProps) {
  const { t } = useTranslation(["alerts", "common", "categories", "jobs"]);
  const isEdit = Boolean(alert);

  // Form State
  const [locationName, setLocationName] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [radiusKm, setRadiusKm] = useState(10);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedJobTypes, setSelectedJobTypes] = useState<string[]>([]);
  const [minSalaryMonthly, setMinSalaryMonthly] = useState<number | undefined>(undefined);
  const [salaryPreset, setSalaryPreset] = useState<"any" | "15000" | "25000" | "40000" | "custom">("any");
  const [customSalaryInput, setCustomSalaryInput] = useState("");

  const [areaModalOpen, setAreaModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Reset or prefill when modal opens
  useEffect(() => {
    if (!open) {
      setErrorMsg(null);
      return;
    }

    if (alert) {
      setLocationName(alert.locationName);
      setLat(alert.geoLocation.coordinates[1]);
      setLng(alert.geoLocation.coordinates[0]);
      setRadiusKm(alert.radiusKm || 10);
      setSelectedCategories(alert.categories || []);
      setSelectedJobTypes(alert.jobTypes || []);

      if (alert.minSalaryMonthly && alert.minSalaryMonthly > 0) {
        setMinSalaryMonthly(alert.minSalaryMonthly);
        if (alert.minSalaryMonthly === 15000) setSalaryPreset("15000");
        else if (alert.minSalaryMonthly === 25000) setSalaryPreset("25000");
        else if (alert.minSalaryMonthly === 40000) setSalaryPreset("40000");
        else {
          setSalaryPreset("custom");
          setCustomSalaryInput(String(alert.minSalaryMonthly));
        }
      } else {
        setMinSalaryMonthly(undefined);
        setSalaryPreset("any");
        setCustomSalaryInput("");
      }
    } else {
      // Default new alert (fallback coordinates: Pune central)
      setLocationName("Shivajinagar, Pune");
      setLat(18.5314);
      setLng(73.8446);
      setRadiusKm(10);
      setSelectedCategories([]);
      setSelectedJobTypes([]);
      setMinSalaryMonthly(undefined);
      setSalaryPreset("any");
      setCustomSalaryInput("");
    }
    setErrorMsg(null);
  }, [open, alert]);

  const handleSalaryPresetChange = (preset: "any" | "15000" | "25000" | "40000" | "custom") => {
    setSalaryPreset(preset);
    if (preset === "any") {
      setMinSalaryMonthly(undefined);
      setCustomSalaryInput("");
    } else if (preset === "15000") {
      setMinSalaryMonthly(15000);
      setCustomSalaryInput("15000");
    } else if (preset === "25000") {
      setMinSalaryMonthly(25000);
      setCustomSalaryInput("25000");
    } else if (preset === "40000") {
      setMinSalaryMonthly(40000);
      setCustomSalaryInput("40000");
    }
  };

  const handleCustomSalaryChange = (val: string) => {
    setCustomSalaryInput(val);
    const num = Number(val);
    if (!isNaN(num) && num > 0) {
      setMinSalaryMonthly(num);
    } else {
      setMinSalaryMonthly(undefined);
    }
  };

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const toggleJobType = (tVal: string) => {
    setSelectedJobTypes((prev) =>
      prev.includes(tVal) ? prev.filter((item) => item !== tVal) : [...prev, tVal]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locationName.trim() || lat === null || lng === null) {
      setErrorMsg("Please select an area on the map.");
      return;
    }

    if (!isEdit && alertCount >= maxAlerts) {
      setErrorMsg(t("alerts:limitReached"));
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      if (isEdit && alert) {
        const updateData: UpdateJobAlertInput = {
          locationName: locationName.trim(),
          lat,
          lng,
          radiusKm,
          categories: selectedCategories,
          jobTypes: selectedJobTypes,
          minSalaryMonthly: minSalaryMonthly ?? null,
        };
        const updated = await jobAlertsApi.updateJobAlert(alert._id, updateData);
        onSaved(updated);
        onOpenChange(false);
      } else {
        const createData: CreateJobAlertInput = {
          locationName: locationName.trim(),
          lat,
          lng,
          radiusKm,
          categories: selectedCategories,
          jobTypes: selectedJobTypes,
          minSalaryMonthly,
          isEnabled: true,
        };
        const created = await jobAlertsApi.createJobAlert(createData);
        onSaved(created);
        onOpenChange(false);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to save job alert. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="relative w-full max-w-xl bg-card border border-border/70 rounded-2xl shadow-2xl overflow-hidden my-8"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/50 bg-secondary/20">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary" />
              {isEdit ? t("alerts:editAlert") : t("alerts:createAlert")}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t("alerts:liveAlertSubtitle")}
            </p>
          </div>
          <button
            onClick={() => onOpenChange(false)}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quota Banner */}
        <div className="px-6 py-2.5 bg-primary/5 border-b border-primary/10 flex items-center justify-between text-xs">
          <span className="text-muted-foreground">{t("alerts:privateRules")}</span>
          <span className="font-semibold text-primary">
            {t("alerts:quotaBanner", { count: alertCount, max: maxAlerts })}
          </span>
        </div>

        {/* Body Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. Area & Location Picker */}
          <div>
            <label className="text-xs font-bold text-foreground flex items-center gap-1.5 mb-1.5">
              <MapPin className="w-4 h-4 text-primary" />
              {t("alerts:locationRadius")} *
            </label>
            <div className="flex gap-2">
              <div
                onClick={() => setAreaModalOpen(true)}
                className="flex-1 px-3.5 py-2.5 bg-secondary/40 border border-border/60 rounded-xl cursor-pointer hover:border-primary/50 transition-colors flex items-center justify-between"
              >
                <div className="truncate">
                  <span className="font-semibold text-sm text-foreground">
                    {locationName || "Select Area / Locality"}
                  </span>
                  {lat !== null && lng !== null && (
                    <span className="text-[10px] text-muted-foreground block">
                      Coordinates: {lat.toFixed(4)}, {lng.toFixed(4)}
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs font-semibold ml-2"
                >
                  {t("common:edit")}
                </Button>
              </div>
            </div>
          </div>

          {/* 2. Radius Slider */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-primary" />
                {t("alerts:radiusSlider")}
              </label>
              <span className="text-xs font-extrabold text-primary px-2.5 py-0.5 rounded-full bg-primary/10 border border-primary/20">
                {radiusKm} {t("common:km")}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={50}
              step={1}
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="w-full h-2 rounded-full accent-primary cursor-pointer"
            />
            {/* Presets */}
            <div className="flex justify-between mt-2">
              {[2, 5, 10, 25, 50].map((preset) => (
                <button
                  type="button"
                  key={preset}
                  onClick={() => setRadiusKm(preset)}
                  className={`text-xs px-2.5 py-1 rounded-lg border transition-all ${
                    radiusKm === preset
                      ? "bg-primary text-primary-foreground border-primary font-bold shadow-sm"
                      : "bg-secondary/40 border-border/50 text-muted-foreground hover:bg-secondary"
                  }`}
                >
                  {preset} {t("common:km")}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Job Categories */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-primary" />
                {t("alerts:selectedCategories")}
              </label>
              <span className="text-[11px] text-muted-foreground">
                {selectedCategories.length === 0
                  ? t("alerts:allCategories")
                  : `${selectedCategories.length} ${t("common:selected")}`}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1 border border-border/40 rounded-xl bg-secondary/20">
              <button
                type="button"
                onClick={() => setSelectedCategories([])}
                className={`text-xs px-2.5 py-1.5 rounded-lg border transition-all ${
                  selectedCategories.length === 0
                    ? "bg-primary text-primary-foreground border-primary font-bold shadow-sm"
                    : "bg-background border-border/60 text-muted-foreground hover:bg-secondary"
                }`}
              >
                {t("alerts:allCategories")}
              </button>
              {ALERT_CATEGORIES.map((cat) => {
                const isSelected = selectedCategories.includes(cat);
                return (
                  <button
                    type="button"
                    key={cat}
                    onClick={() => toggleCategory(cat)}
                    className={`text-xs px-2.5 py-1.5 rounded-lg border transition-all flex items-center gap-1 ${
                      isSelected
                        ? "bg-primary text-primary-foreground border-primary font-semibold shadow-sm"
                        : "bg-background border-border/60 text-muted-foreground hover:bg-secondary"
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3" />}
                    {categoryLabel(cat, t)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Job Types */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Briefcase className="w-4 h-4 text-primary" />
                {t("alerts:jobTypes")}
              </label>
              <span className="text-[11px] text-muted-foreground">
                {selectedJobTypes.length === 0
                  ? t("alerts:allJobTypes")
                  : `${selectedJobTypes.length} ${t("common:selected")}`}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedJobTypes([])}
                className={`text-xs px-3 py-1.5 rounded-lg border transition-all ${
                  selectedJobTypes.length === 0
                    ? "bg-primary text-primary-foreground border-primary font-bold shadow-sm"
                    : "bg-secondary/40 border-border/60 text-muted-foreground hover:bg-secondary"
                }`}
              >
                {t("alerts:allJobTypes")}
              </button>
              {ALERT_JOB_TYPES.map((jt) => {
                const isSelected = selectedJobTypes.includes(jt.value);
                const displayLabel = jt.value === "full-time" ? t("jobs:fullTime") : jt.value === "part-time" ? t("jobs:partTime") : jt.value === "contract" ? t("jobs:contract") : jt.label;
                return (
                  <button
                    type="button"
                    key={jt.value}
                    onClick={() => toggleJobType(jt.value)}
                    className={`text-xs px-3 py-1.5 rounded-lg border transition-all flex items-center gap-1 ${
                      isSelected
                        ? "bg-primary text-primary-foreground border-primary font-semibold shadow-sm"
                        : "bg-secondary/40 border-border/60 text-muted-foreground hover:bg-secondary"
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3" />}
                    {displayLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. Minimum Monthly Salary */}
          <div>
            <label className="text-xs font-bold text-foreground flex items-center gap-1.5 mb-2">
              <DollarSign className="w-4 h-4 text-primary" />
              {t("alerts:minMonthlyPay")} (INR)
            </label>
            <div className="grid grid-cols-4 gap-2 mb-2">
              <button
                type="button"
                onClick={() => handleSalaryPresetChange("any")}
                className={`text-xs py-2 rounded-xl border text-center font-medium transition-all ${
                  salaryPreset === "any"
                    ? "bg-primary text-primary-foreground border-primary font-bold shadow-sm"
                    : "bg-secondary/40 border-border/60 text-muted-foreground hover:bg-secondary"
                }`}
              >
                {t("alerts:anyPay")}
              </button>
              <button
                type="button"
                onClick={() => handleSalaryPresetChange("15000")}
                className={`text-xs py-2 rounded-xl border text-center font-medium transition-all ${
                  salaryPreset === "15000"
                    ? "bg-primary text-primary-foreground border-primary font-bold shadow-sm"
                    : "bg-secondary/40 border-border/60 text-muted-foreground hover:bg-secondary"
                }`}
              >
                ₹15,000+
              </button>
              <button
                type="button"
                onClick={() => handleSalaryPresetChange("25000")}
                className={`text-xs py-2 rounded-xl border text-center font-medium transition-all ${
                  salaryPreset === "25000"
                    ? "bg-primary text-primary-foreground border-primary font-bold shadow-sm"
                    : "bg-secondary/40 border-border/60 text-muted-foreground hover:bg-secondary"
                }`}
              >
                ₹25,000+
              </button>
              <button
                type="button"
                onClick={() => handleSalaryPresetChange("custom")}
                className={`text-xs py-2 rounded-xl border text-center font-medium transition-all ${
                  salaryPreset === "custom"
                    ? "bg-primary text-primary-foreground border-primary font-bold shadow-sm"
                    : "bg-secondary/40 border-border/60 text-muted-foreground hover:bg-secondary"
                }`}
              >
                Custom
              </button>
            </div>

            {salaryPreset === "custom" && (
              <div className="relative mt-2">
                <span className="absolute left-3 top-2.5 text-sm text-muted-foreground">₹</span>
                <Input
                  type="number"
                  min="0"
                  step="1000"
                  value={customSalaryInput}
                  onChange={(e) => handleCustomSalaryChange(e.target.value)}
                  placeholder="e.g. 35000"
                  className="pl-8 text-sm bg-secondary/30"
                />
              </div>
            )}
          </div>

          {/* Action buttons */}
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-border/40">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              {t("common:cancel")}
            </Button>
            <Button
              type="submit"
              disabled={submitting || (!isEdit && alertCount >= maxAlerts)}
              className="text-xs font-bold gap-1.5 shadow-sm"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isEdit ? t("alerts:updateAlert") : t("alerts:saveAlert")}
            </Button>
          </div>
        </form>
      </motion.div>

      {/* Area Search Modal Integration */}
      <AreaSearchModal
        open={areaModalOpen}
        onOpenChange={setAreaModalOpen}
        currentLabel={locationName}
        onSelectLocation={(loc) => {
          setLocationName(loc.label);
          setLat(loc.lat);
          setLng(loc.lng);
          setAreaModalOpen(false);
        }}
      />
    </div>
  );
}
