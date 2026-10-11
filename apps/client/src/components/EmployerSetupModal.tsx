import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Building2, Phone, MapPin, FileText, CheckCircle2, AlertCircle } from "lucide-react";
import { auth, getUser, saveSession, getToken, type AuthUser } from "@/lib/api";

interface EmployerSetupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete?: (user: AuthUser) => void;
}

export function EmployerSetupModal({
  open,
  onOpenChange,
  onComplete,
}: EmployerSetupModalProps) {
  const currentUser = getUser();
  const existingEmployer = currentUser?.employerProfile || {};

  const [businessName, setBusinessName] = useState(
    existingEmployer.businessName || currentUser?.companyName || ""
  );
  const [contactPhone, setContactPhone] = useState(
    existingEmployer.contactPhone || currentUser?.phone || ""
  );
  const [address, setAddress] = useState(
    existingEmployer.address || currentUser?.location || ""
  );
  const [description, setDescription] = useState(
    existingEmployer.description || ""
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim()) {
      setError("Business or organization name is required");
      return;
    }
    if (!contactPhone.trim()) {
      setError("Contact phone number is required");
      return;
    }
    if (!address.trim()) {
      setError("Operating address/location is required");
      return;
    }
    if (description.trim().length < 20) {
      setError("Please provide a short description of your business (at least 20 characters)");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await auth.updateProfile("employer", {
        businessName: businessName.trim(),
        contactPhone: contactPhone.trim(),
        address: address.trim(),
        description: description.trim(),
      });

      // Update local session
      if (res.user) {
        const token = getToken() || "";
        saveSession({ token, user: res.user });
        onComplete?.(res.user);
      }
      onOpenChange(false);
    } catch (err: any) {
      setError(err?.message || "Failed to update employer profile. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] p-6 rounded-2xl bg-white shadow-2xl">
        <DialogHeader className="space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mb-1">
            <Building2 className="w-6 h-6" />
          </div>
          <DialogTitle className="text-xl font-bold tracking-tight">
            Complete Employer Profile
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Provide key details about your business to unlock posting jobs and receiving applicant contact details.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="flex items-center gap-2 p-3 bg-destructive/10 text-destructive text-sm rounded-xl">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label htmlFor="biz-name" className="text-xs font-semibold flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-muted-foreground" />
              Business / Store Name
            </Label>
            <Input
              id="biz-name"
              placeholder="e.g. Acme Supermart or Sharma Logistics"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              required
              className="rounded-xl"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="biz-phone" className="text-xs font-semibold flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-muted-foreground" />
                Contact Phone
              </Label>
              <Input
                id="biz-phone"
                placeholder="e.g. +91 98765 43210"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                required
                className="rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="biz-address" className="text-xs font-semibold flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
                Primary Location / City
              </Label>
              <Input
                id="biz-address"
                placeholder="e.g. Andheri West, Mumbai"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
                className="rounded-xl"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="biz-desc" className="text-xs font-semibold flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-muted-foreground" />
              About the Company / Business
            </Label>
            <Textarea
              id="biz-desc"
              rows={3}
              placeholder="Brief description of your business, work environment, and what you do..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              className="rounded-xl resize-none text-sm"
            />
            <p className="text-[11px] text-muted-foreground text-right">
              {description.trim().length}/20 chars min
            </p>
          </div>

          <div className="bg-muted/40 p-3 rounded-xl flex items-start gap-2.5 text-xs text-muted-foreground">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-semibold text-foreground">Anti-Spam Quality Standard</p>
              <p>JobNearby verifies employer details to maintain trust and protect local job seekers from ghost jobs.</p>
            </div>
          </div>

          <DialogFooter className="pt-2 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="rounded-xl font-bold px-6 shadow-md shadow-primary/20"
            >
              {loading ? "Saving..." : "Save & Unlock Posting"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
