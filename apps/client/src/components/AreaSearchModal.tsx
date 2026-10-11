import React, { useState, useEffect, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  MapPin,
  Search,
  Navigation,
  Loader2,
  AlertTriangle,
  History,
  X,
  Compass,
} from "lucide-react";
import { geoApi, type GeoSearchResult } from "@/api/geo";
import {
  POPULAR_NEIGHBOURHOODS,
  type NeighbourhoodHub,
  getLastLocation,
  saveLastLocation,
} from "@/lib/locationStorage";

interface AreaSearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectLocation: (loc: {
    lat: number;
    lng: number;
    label: string;
    source: "gps" | "search" | "neighbourhood" | "default";
  }) => void;
  currentLabel?: string;
  isPermissionDenied?: boolean;
  onRequestGps?: () => void;
  isLocatingGps?: boolean;
}

export function AreaSearchModal({
  open,
  onOpenChange,
  onSelectLocation,
  currentLabel,
  isPermissionDenied = false,
  onRequestGps,
  isLocatingGps = false,
}: AreaSearchModalProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeoSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeCity, setActiveCity] = useState<"Pune" | "Mumbai">("Pune");
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lastSaved = getLastLocation();

  // Debounced geocoding search using the cached proxy
  useEffect(() => {
    if (!query.trim() || query.trim().length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    setSearching(true);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);

    debounceTimerRef.current = setTimeout(async () => {
      try {
        const res = await geoApi.search(query.trim());
        setResults(res.results || []);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [query]);

  const handleSelectResult = (item: GeoSearchResult) => {
    const loc = {
      lat: item.lat,
      lng: item.lng,
      label: item.displayName.split(",")[0] || item.displayName,
      source: "search" as const,
    };
    saveLastLocation(loc);
    onSelectLocation(loc);
    onOpenChange(false);
    setQuery("");
  };

  const handleSelectNeighbourhood = (hub: NeighbourhoodHub) => {
    const loc = {
      lat: hub.lat,
      lng: hub.lng,
      label: hub.name,
      source: "neighbourhood" as const,
    };
    saveLastLocation(loc);
    onSelectLocation(loc);
    onOpenChange(false);
    setQuery("");
  };

  const handleSelectSaved = () => {
    if (!lastSaved) return;
    onSelectLocation({
      lat: lastSaved.lat,
      lng: lastSaved.lng,
      label: lastSaved.label,
      source: lastSaved.source,
    });
    onOpenChange(false);
  };

  const cityNeighbourhoods = POPULAR_NEIGHBOURHOODS.filter(
    (h) => h.city === activeCity
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[540px] max-h-[85vh] p-0 flex flex-col overflow-hidden bg-card border-border shadow-2xl rounded-2xl">
        <DialogHeader className="p-4 sm:p-5 border-b border-border bg-card/60 backdrop-blur-sm">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center shadow-2xs">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-base sm:text-lg font-bold text-foreground">
                Select Your Area
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Explore nearby verified jobs in your locality or neighbourhood
              </DialogDescription>
            </div>
          </div>

          {/* Search Input */}
          <div className="relative mt-3.5">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search neighbourhood, locality, or landmark (e.g., Kothrud, Bandra, Baner)…"
              className="pl-9.5 pr-8 h-10 rounded-xl bg-secondary border-border text-sm font-medium focus-visible:ring-primary/40"
              autoFocus
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </DialogHeader>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Permission Denied / Fallback Alert Banner */}
          {isPermissionDenied && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-start gap-2.5 text-xs">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <span className="font-bold">Location access blocked: </span>
                Your browser denied GPS permission. Choose a neighbourhood below
                or search any locality to explore jobs in that area.
              </div>
            </div>
          )}

          {/* Use Current GPS Location Action Button */}
          {onRequestGps && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onRequestGps();
                onOpenChange(false);
              }}
              disabled={isLocatingGps}
              className="w-full h-11 rounded-xl border-dashed border-primary/30 hover:border-primary/60 hover:bg-primary/5 text-primary font-bold text-xs flex items-center justify-center gap-2 group transition-all"
            >
              {isLocatingGps ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  <span>Detecting your live position…</span>
                </>
              ) : (
                <>
                  <Navigation className="w-4 h-4 group-hover:rotate-45 transition-transform text-primary" />
                  <span>Use My Current Location (GPS)</span>
                </>
              )}
            </Button>
          )}

          {/* Real-time Geocode Search Results List */}
          {searching ? (
            <div className="py-6 flex flex-col items-center justify-center gap-2 text-muted-foreground text-xs font-medium">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
              <span>Searching localities…</span>
            </div>
          ) : results.length > 0 ? (
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-1">
                Matching Locations ({results.length})
              </span>
              <div className="divide-y divide-border/40 rounded-xl border border-border/70 overflow-hidden bg-secondary/20">
                {results.map((r, idx) => (
                  <button
                    key={`${r.lat}-${r.lng}-${idx}`}
                    onClick={() => handleSelectResult(r)}
                    className="w-full px-3.5 py-2.5 text-left flex items-start gap-2.5 hover:bg-secondary/60 transition-colors text-xs group"
                  >
                    <MapPin className="w-4 h-4 text-primary flex-shrink-0 mt-0.5 group-hover:scale-110 transition-transform" />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-foreground truncate">
                        {r.displayName.split(",")[0]}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {r.displayName}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : query.trim().length >= 2 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No matching areas found for "{query}". Try a different spelling or
              pick from the popular neighbourhoods below.
            </div>
          ) : null}

          {/* Last Remembered Area (if available and different from search) */}
          {lastSaved && !query && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-1 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-primary" />
                Previously Explored Area
              </span>
              <button
                onClick={handleSelectSaved}
                className="w-full p-3 rounded-xl border border-border/80 bg-secondary/30 hover:bg-secondary/70 flex items-center justify-between text-left transition-all group"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">
                      {lastSaved.label}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      Coordinates: {lastSaved.lat.toFixed(4)},{" "}
                      {lastSaved.lng.toFixed(4)}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                  Restore →
                </span>
              </button>
            </div>
          )}

          {/* Popular Neighbourhood Hubs with City Switcher */}
          {!query && (
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-1">
                  Popular Job Hubs
                </span>
                {/* City Toggle Pills */}
                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-secondary/80 border border-border/60">
                  <button
                    onClick={() => setActiveCity("Pune")}
                    className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-all ${
                      activeCity === "Pune"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Pune
                  </button>
                  <button
                    onClick={() => setActiveCity("Mumbai")}
                    className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-all ${
                      activeCity === "Mumbai"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Mumbai
                  </button>
                </div>
              </div>

              {/* Grid of Neighbourhoods */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {cityNeighbourhoods.map((hub) => {
                  const isCurrent =
                    currentLabel?.toLowerCase().includes(hub.name.toLowerCase());

                  return (
                    <button
                      key={hub.id}
                      onClick={() => handleSelectNeighbourhood(hub)}
                      className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between group hover:border-primary/50 hover:bg-secondary/40 ${
                        isCurrent
                          ? "border-primary/50 bg-primary/5"
                          : "border-border/70 bg-card"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1 mb-1">
                        <span className="text-xs font-bold text-foreground group-hover:text-primary transition-colors">
                          {hub.name}
                        </span>
                        {isCurrent && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-primary text-primary-foreground">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground line-clamp-1">
                        {hub.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
