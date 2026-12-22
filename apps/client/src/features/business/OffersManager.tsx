import React, { useEffect, useState } from "react";
import { Tag, Plus, Pause, Play, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { offersApi, type Offer } from "@/api/business";
import { useToast } from "@/hooks/use-toast";

/**
 * BIZ-006: Business Dashboard Offers Manager.
 * Allows business owners to create, schedule, pause/resume, and delete offers (IST).
 */
export function OffersManager() {
  const { toast } = useToast();
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [daysValid, setDaysValid] = useState("7");

  const loadOffers = async () => {
    try {
      const res = await offersApi.listMine();
      setOffers(res.offers || []);
    } catch {
      // Non-fatal
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOffers();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const now = new Date();
      const days = Math.max(1, Math.min(90, Number(daysValid) || 7));
      const endsAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
      const res = await offersApi.create({
        title: title.trim(),
        description: description.trim() || undefined,
        startsAt: now.toISOString(),
        endsAt: endsAt.toISOString(),
      });
      setOffers((prev) => [res.offer, ...prev]);
      setTitle("");
      setDescription("");
      toast({ title: "Offer Published!", description: `"${res.offer.title}" is now live.` });
    } catch (err: any) {
      toast({
        title: "Could not create offer",
        description: err?.message || "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (offer: Offer) => {
    const nextStatus = offer.status === "active" ? "paused" : "active";
    try {
      const res = await offersApi.update(offer._id, { status: nextStatus });
      setOffers((prev) => prev.map((o) => (o._id === offer._id ? res.offer : o)));
    } catch (err: any) {
      toast({
        title: "Update failed",
        description: err?.message || "Could not update offer.",
        variant: "destructive",
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await offersApi.remove(id);
      setOffers((prev) => prev.filter((o) => o._id !== id));
    } catch (err: any) {
      toast({
        title: "Delete failed",
        description: err?.message || "Could not delete offer.",
        variant: "destructive",
      });
    }
  };

  return (
    <section className="bg-card border border-border rounded-3xl p-6 shadow-sm space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold flex items-center gap-2">
            <Tag className="w-4 h-4 text-amber-700" />
            <span>Offers & Promotions</span>
          </h3>
          <p className="text-xs text-muted-foreground">
            Create live shop offers that appear on your business page and the ethye map.
          </p>
        </div>
      </div>

      <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-6">
          <Input
            placeholder="Offer title (e.g. 15% Off Festive Sale)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            required
          />
        </div>
        <div className="sm:col-span-3">
          <select
            aria-label="Offer duration"
            value={daysValid}
            onChange={(e) => setDaysValid(e.target.value)}
            className="w-full h-10 rounded-md border border-input bg-background px-3 text-xs font-medium"
          >
            <option value="1">Valid 1 day</option>
            <option value="3">Valid 3 days</option>
            <option value="7">Valid 7 days</option>
            <option value="14">Valid 14 days</option>
            <option value="30">Valid 30 days</option>
          </select>
        </div>
        <div className="sm:col-span-3">
          <Button type="submit" disabled={saving || !title.trim()} className="w-full gap-1.5 font-bold">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>Publish Offer</span>
          </Button>
        </div>
        <div className="sm:col-span-12">
          <Textarea
            placeholder="Optional details (terms, minimum order, timings)..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            maxLength={500}
          />
        </div>
      </form>

      {loading ? (
        <p className="text-xs text-muted-foreground">Loading offers...</p>
      ) : offers.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No offers published yet. Add your first offer above to highlight your shop on the map.
        </p>
      ) : (
        <div className="space-y-2.5">
          {offers.map((offer) => (
            <div
              key={offer._id}
              className="p-3.5 rounded-2xl border border-border bg-secondary/20 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm truncate">{offer.title}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      offer.status === "active"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {offer.status}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Ends{" "}
                  {new Date(offer.endsAt).toLocaleDateString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}{" "}
                  IST
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleToggle(offer)}
                  aria-label={offer.status === "active" ? "Pause offer" : "Resume offer"}
                >
                  {offer.status === "active" ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => handleDelete(offer._id)}
                  aria-label="Delete offer"
                  className="text-red-600 hover:text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
