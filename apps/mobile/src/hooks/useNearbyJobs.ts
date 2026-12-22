import { useState, useEffect, useCallback, useMemo } from "react";
import type { JobListItem } from "@workspace/shared";
import { JobsService, type NearbyJobsParams } from "../services/jobs.service";
import { clusterJobs, type MapMarkerItem } from "../services/cluster.service";

export function useNearbyJobs(params: NearbyJobsParams) {
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<JobListItem | null>(null);
  const [zoom, setZoom] = useState(13);

  const fetchJobs = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const fetched = await JobsService.getNearbyJobs(params);
      setJobs(fetched);
      if (fetched.length > 0 && !selectedJob) {
        setSelectedJob(fetched[0]!);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load nearby jobs.");
    } finally {
      setIsLoading(false);
    }
  }, [
    params.lat,
    params.lng,
    params.radiusKm,
    params.category,
    params.q,
    params.minPay,
    params.jobType,
  ]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  // Compute clustered markers based on zoom
  const markers: MapMarkerItem[] = useMemo(() => {
    return clusterJobs(jobs, zoom);
  }, [jobs, zoom]);

  return {
    jobs,
    markers,
    isLoading,
    error,
    selectedJob,
    setSelectedJob,
    refetch: fetchJobs,
    zoom,
    setZoom,
  };
}
