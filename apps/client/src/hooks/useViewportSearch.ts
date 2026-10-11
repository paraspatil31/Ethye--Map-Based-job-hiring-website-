import { useState, useRef, useCallback, useEffect } from "react";
import { jobsApi, type Job as ApiJob, type CategoryCount } from "../api/jobs.js";

export interface ViewportBounds {
  swLat: number;
  swLng: number;
  neLat: number;
  neLng: number;
}

export function formatBoundsParam(bounds: ViewportBounds): string {
  return `${bounds.swLat.toFixed(4)},${bounds.swLng.toFixed(4)},${bounds.neLat.toFixed(4)},${bounds.neLng.toFixed(4)}`;
}

interface UseViewportSearchOptions {
  category?: string;
  type?: string;
  search?: string;
  initialBounds?: ViewportBounds | null;
  enabled?: boolean;
}

export function useViewportSearch(options: UseViewportSearchOptions = {}) {
  const { category, type, search, enabled = true } = options;

  const [jobs, setJobs] = useState<ApiJob[]>([]);
  const [categories, setCategories] = useState<CategoryCount[]>([]);
  const [types, setTypes] = useState<CategoryCount[]>([]);
  const [totalJobs, setTotalJobs] = useState(0);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeBounds, setActiveBounds] = useState<ViewportBounds | null>(options.initialBounds ?? null);
  const isProgrammaticMove = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchViewport = useCallback(
    async (bounds: ViewportBounds, immediate = false) => {
      if (!enabled) return;

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      const executeFetch = async () => {
        // Cancel prior inflight request
        if (abortControllerRef.current) {
          abortControllerRef.current.abort();
        }

        const controller = new AbortController();
        abortControllerRef.current = controller;
        const currentRequestId = ++requestIdRef.current;

        setLoading(true);
        setError(null);

        try {
          const boundsParam = formatBoundsParam(bounds);
          const res = await jobsApi.nearby(
            {
              bounds: boundsParam,
              category: category !== "all" ? category : undefined,
              type: type !== "all" ? type : undefined,
              search: search?.trim() ? search.trim() : undefined,
            },
            { signal: controller.signal }
          );

          if (currentRequestId === requestIdRef.current) {
            setJobs(res.jobs);
            setCategories(res.categories ?? []);
            setTypes(res.types ?? []);
            setTotalJobs(res.totalJobs);
            setTruncated(Boolean(res.truncated));
            setActiveBounds(bounds);
          }
        } catch (err: unknown) {
          if ((err as Error)?.name === "AbortError") {
            return;
          }
          if (currentRequestId === requestIdRef.current) {
            setError((err as Error)?.message ?? "Failed to load viewport jobs");
          }
        } finally {
          if (currentRequestId === requestIdRef.current) {
            setLoading(false);
          }
        }
      };

      if (immediate) {
        await executeFetch();
      } else {
        debounceTimerRef.current = setTimeout(executeFetch, 300);
      }
    },
    [category, type, search, enabled]
  );

  // Trigger re-search if category, type, or search query changes with activeBounds
  useEffect(() => {
    if (activeBounds && enabled) {
      void fetchViewport(activeBounds, true);
    }
  }, [category, type, search, enabled]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, []);

  return {
    jobs,
    categories,
    types,
    totalJobs,
    truncated,
    loading,
    error,
    activeBounds,
    isProgrammaticMove,
    fetchViewport,
    setJobs,
  };
}
