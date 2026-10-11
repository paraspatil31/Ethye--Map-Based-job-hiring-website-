import { useState, useEffect, useCallback, useRef } from "react";
import { jobsApi, type Job, type CategoryCount, type NearbyJobsParams } from "../api/jobs.js";

export interface UseNearbyJobsOptions extends NearbyJobsParams {
  enabled?: boolean;
}

export interface UseNearbyJobsResult {
  jobs: Job[];
  categories: CategoryCount[];
  totalJobs: number;
  loading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

export function useNearbyJobs({
  lat,
  lng,
  radiusKm = 25,
  category,
  type,
  payMin,
  days,
  search,
  enabled = true,
}: UseNearbyJobsOptions): UseNearbyJobsResult {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [categories, setCategories] = useState<CategoryCount[]>([]);
  const [totalJobs, setTotalJobs] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  // Debounce ref to avoid rapid requests during panning or radius slider dragging
  const abortControllerRef = useRef<AbortController | null>(null);

  const fetchJobs = useCallback(async () => {
    if (!enabled) return;

    if (lat === undefined || lng === undefined || isNaN(lat) || isNaN(lng)) {
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    setLoading(true);
    setError(null);

    try {
      const res = await jobsApi.nearby({
        lat,
        lng,
        radiusKm,
        category,
        type,
        payMin,
        days,
        search,
      });

      setJobs(res.jobs ?? []);
      setCategories(res.categories ?? []);
      setTotalJobs(res.totalJobs ?? 0);
    } catch (err: unknown) {
      if ((err as Error)?.name !== "AbortError") {
        setError(err instanceof Error ? err : new Error("Failed to load nearby jobs"));
        setJobs([]);
        setCategories([]);
        setTotalJobs(0);
      }
    } finally {
      setLoading(false);
    }
  }, [lat, lng, radiusKm, category, type, payMin, days, search, enabled]);

  useEffect(() => {
    void fetchJobs();
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [fetchJobs]);

  return {
    jobs,
    categories,
    totalJobs,
    loading,
    error,
    refetch: fetchJobs,
  };
}
