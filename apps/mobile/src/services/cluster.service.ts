import type { JobListItem } from "@workspace/shared";
import { getClusterTier, type ClusterTier } from "@workspace/shared";

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface ClusteredJobPoint {
  type: "job";
  id: string;
  job: JobListItem;
  coordinate: GeoPoint;
}

export interface ClusterGroupPoint {
  type: "cluster";
  id: string;
  count: number;
  coordinate: GeoPoint;
  bounds: {
    minLat: number;
    maxLat: number;
    minLng: number;
    maxLng: number;
  };
  tier: ClusterTier;
  jobs: JobListItem[];
}

export type MapMarkerItem = ClusteredJobPoint | ClusterGroupPoint;

/**
 * Approximate distance in kilometers between two lat/lng coordinates (Haversine formula).
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Cluster jobs geographically according to zoom level.
 * At zoom 10 (city view), cluster radius is ~3-4 km.
 * At zoom 15 (neighbourhood view), cluster radius is ~200-300 meters.
 * At zoom 17+ (street view), all markers expand into individual job pins.
 */
export function clusterJobs(
  jobs: JobListItem[],
  zoom = 13,
  clusterRadiusKm?: number
): MapMarkerItem[] {
  if (!jobs || jobs.length === 0) return [];

  // Effective cluster threshold in kilometers based on zoom level
  const effectiveRadius =
    clusterRadiusKm !== undefined
      ? clusterRadiusKm
      : Math.max(0.1, 40 / Math.pow(2, zoom - 8));

  // Extract jobs with valid coordinates
  const validJobs: { job: JobListItem; lat: number; lng: number }[] = [];
  for (const job of jobs) {
    if (job.geoLocation?.coordinates && job.geoLocation.coordinates.length >= 2) {
      const [lng, lat] = job.geoLocation.coordinates;
      if (typeof lat === "number" && typeof lng === "number" && !isNaN(lat) && !isNaN(lng)) {
        validJobs.push({ job, lat, lng });
      }
    }
  }

  // If zoomed in close (zoom >= 16), show individual pins without grouping
  if (zoom >= 16) {
    return validJobs.map(({ job, lat, lng }) => ({
      type: "job",
      id: job.id || job._id || `job_${lat}_${lng}`,
      job,
      coordinate: { lat, lng },
    }));
  }

  const clusters: {
    jobs: JobListItem[];
    lats: number[];
    lngs: number[];
  }[] = [];

  for (const item of validJobs) {
    let assigned = false;

    // Check if this item is within cluster radius of any existing cluster
    for (const cluster of clusters) {
      const centerLat = cluster.lats.reduce((a, b) => a + b, 0) / cluster.lats.length;
      const centerLng = cluster.lngs.reduce((a, b) => a + b, 0) / cluster.lngs.length;
      const dist = calculateDistanceKm(item.lat, item.lng, centerLat, centerLng);

      if (dist <= effectiveRadius) {
        cluster.jobs.push(item.job);
        cluster.lats.push(item.lat);
        cluster.lngs.push(item.lng);
        assigned = true;
        break;
      }
    }

    if (!assigned) {
      clusters.push({
        jobs: [item.job],
        lats: [item.lat],
        lngs: [item.lng],
      });
    }
  }

  // Map grouped clusters to MapMarkerItem
  const results: MapMarkerItem[] = [];

  for (let i = 0; i < clusters.length; i++) {
    const cluster = clusters[i]!;
    if (cluster.jobs.length === 1) {
      const singleJob = cluster.jobs[0]!;
      results.push({
        type: "job",
        id: singleJob.id || singleJob._id || `single_${i}`,
        job: singleJob,
        coordinate: { lat: cluster.lats[0]!, lng: cluster.lngs[0]! },
      });
    } else {
      const count = cluster.jobs.length;
      const centerLat = cluster.lats.reduce((a, b) => a + b, 0) / count;
      const centerLng = cluster.lngs.reduce((a, b) => a + b, 0) / count;
      const minLat = Math.min(...cluster.lats);
      const maxLat = Math.max(...cluster.lats);
      const minLng = Math.min(...cluster.lngs);
      const maxLng = Math.max(...cluster.lngs);

      results.push({
        type: "cluster",
        id: `cluster_${i}_${count}`,
        count,
        coordinate: { lat: centerLat, lng: centerLng },
        bounds: { minLat, maxLat, minLng, maxLng },
        tier: getClusterTier(count),
        jobs: cluster.jobs,
      });
    }
  }

  return results;
}
