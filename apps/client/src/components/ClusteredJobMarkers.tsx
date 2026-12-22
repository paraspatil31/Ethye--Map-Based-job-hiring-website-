import React, { useMemo, useState, useEffect } from "react";
import { useMap, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import { getClusterTier } from "../lib/clusterConfig.js";

export interface ClusteredJob {
  id: string;
  title: string;
  company: string;
  category: string;
  type: string;
  salary: string;
  distanceM: number;
  skills: string[];
  posted: string;
  lat: number;
  lng: number;
  color: string;
  logo: string;
}

interface ClusterGroup {
  id: string;
  center: [number, number];
  points: ClusteredJob[];
}

interface ClusteredJobMarkersProps {
  jobs: ClusteredJob[];
  selectedId: string | null;
  onSelectJob: (job: ClusteredJob) => void;
  isProgrammaticMove?: React.MutableRefObject<boolean>;
  makeJobIcon: (color: string, selected: boolean) => L.DivIcon;
  typeLabels?: Record<string, string>;
  formatDistance?: (meters: number) => string;
}

export function ClusteredJobMarkers({
  jobs,
  selectedId,
  onSelectJob,
  isProgrammaticMove,
  makeJobIcon,
  typeLabels = {},
  formatDistance = (m) => `${m}m`,
}: ClusteredJobMarkersProps) {
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());
  const [bounds, setBounds] = useState(() => map.getBounds());

  useEffect(() => {
    const handleMoveEnd = () => {
      setZoom(map.getZoom());
      setBounds(map.getBounds());
    };
    map.on("zoomend", handleMoveEnd);
    map.on("moveend", handleMoveEnd);
    return () => {
      map.off("zoomend", handleMoveEnd);
      map.off("moveend", handleMoveEnd);
    };
  }, [map]);

  // Compute clusters for the visible or near-visible viewport
  const { singleMarkers, clusters } = useMemo(() => {
    if (!jobs.length) {
      return { singleMarkers: [] as ClusteredJob[], clusters: [] as ClusterGroup[] };
    }

    const currentZoom = Math.round(map.getZoom());
    const maxClusterRadius = 60; // 60px radius

    // Filter points roughly within extended bounds (padding by 0.5x viewport)
    const extendedBounds = bounds.pad ? bounds.pad(0.3) : bounds;
    const validJobs = jobs.filter(
      (j) =>
        j.lat !== 0 &&
        j.lng !== 0 &&
        extendedBounds.contains(L.latLng(j.lat, j.lng))
    );

    // Map each job to pixel coordinate at current zoom
    const projected = validJobs.map((j) => {
      const pt = map.project(L.latLng(j.lat, j.lng), currentZoom);
      return { job: j, x: pt.x, y: pt.y };
    });

    const grid = new Map<string, { cx: number; cy: number; points: ClusteredJob[] }>();
    const cellSize = maxClusterRadius;

    for (const item of projected) {
      const cellX = Math.floor(item.x / cellSize);
      const cellY = Math.floor(item.y / cellSize);
      let foundKey: string | null = null;

      // Check self and adjacent cells
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const key = `${cellX + dx}:${cellY + dy}`;
          const existing = grid.get(key);
          if (existing) {
            const distSq = (existing.cx - item.x) ** 2 + (existing.cy - item.y) ** 2;
            if (distSq <= maxClusterRadius ** 2) {
              foundKey = key;
              break;
            }
          }
        }
        if (foundKey) break;
      }

      if (foundKey) {
        const cluster = grid.get(foundKey)!;
        const n = cluster.points.length;
        cluster.cx = (cluster.cx * n + item.x) / (n + 1);
        cluster.cy = (cluster.cy * n + item.y) / (n + 1);
        cluster.points.push(item.job);
      } else {
        const newKey = `${cellX}:${cellY}`;
        grid.set(newKey, {
          cx: item.x,
          cy: item.y,
          points: [item.job],
        });
      }
    }

    const singles: ClusteredJob[] = [];
    const grouped: ClusterGroup[] = [];

    for (const [key, val] of grid.entries()) {
      if (val.points.length === 1) {
        singles.push(val.points[0]!);
      } else {
        const latLng = map.unproject(L.point(val.cx, val.cy), currentZoom);
        grouped.push({
          id: `cluster-${key}-${val.points.length}`,
          center: [latLng.lat, latLng.lng],
          points: val.points,
        });
      }
    }

    return { singleMarkers: singles, clusters: grouped };
  }, [jobs, map, zoom, bounds]);

  const handleClusterClick = (cluster: ClusterGroup) => {
    if (isProgrammaticMove) {
      isProgrammaticMove.current = true;
    }
    const currentMapZoom = map.getZoom();
    const lBounds = L.latLngBounds(cluster.points.map((p) => [p.lat, p.lng]));

    // If points are not at identical coordinates and not yet at max zoom
    if (currentMapZoom < 18 && (lBounds.getNorth() !== lBounds.getSouth() || lBounds.getEast() !== lBounds.getWest())) {
      map.fitBounds(lBounds, {
        padding: [48, 48],
        maxZoom: 18,
      });
    } else {
      // Zoom in one step if possible
      map.setView(cluster.center, Math.min(currentMapZoom + 2, 18), { animate: true });
    }
  };

  return (
    <>
      {/* Cluster Markers */}
      {clusters.map((cluster) => {
        const count = cluster.points.length;
        const tier = getClusterTier(count);
        const size = tier.className === "cluster-small" ? 38 : tier.className === "cluster-medium" ? 46 : 54;

        const clusterIcon = L.divIcon({
          className: "",
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
          html: `<div data-testid="cluster-marker" class="${tier.className} cluster-pulse-active" style="width:${size}px;height:${size}px;" title="${count} jobs in this area">${count}</div>`,
        });

        const clusterLabel = `${count} jobs in this area`;

        return (
          <Marker
            key={cluster.id}
            position={cluster.center}
            icon={clusterIcon}
            title={clusterLabel}
            alt={clusterLabel}
            eventHandlers={{
              add: (e) => {
                e.target.getElement()?.setAttribute("aria-label", clusterLabel);
              },
              click: () => handleClusterClick(cluster),
            }}
          >
            {map.getZoom() >= 17 && (
              <Popup>
                <div style={{ maxHeight: 220, overflowY: "auto", minWidth: 200, padding: 4 }}>
                  <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 6, color: "#0f172a" }}>
                    {count} Opportunities at this spot:
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {cluster.points.slice(0, 10).map((p) => (
                      <div
                        key={p.id}
                        onClick={() => onSelectJob(p)}
                        style={{
                          cursor: "pointer",
                          padding: "6px 8px",
                          borderRadius: 6,
                          background: "#f8fafc",
                          border: "1px solid #e2e8f0",
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: 12, color: "#1e293b" }}>{p.title}</div>
                        <div style={{ fontSize: 11, color: "#64748b" }}>{p.company}</div>
                      </div>
                    ))}
                    {count > 10 && (
                      <div style={{ fontSize: 11, color: "#94a3b8", textAlign: "center" }}>
                        + {count - 10} more jobs
                      </div>
                    )}
                  </div>
                </div>
              </Popup>
            )}
          </Marker>
        );
      })}

      {/* Single Individual Markers */}
      {singleMarkers.map((job) => {
        const jobLabel = job.company ? `${job.title} at ${job.company}` : job.title;
        return (
          <Marker
            key={job.id}
            position={[job.lat, job.lng]}
            icon={makeJobIcon(job.color, selectedId === job.id)}
            title={jobLabel}
            alt={jobLabel}
            eventHandlers={{
              add: (e) => {
                e.target.getElement()?.setAttribute("aria-label", jobLabel);
              },
              click: () => onSelectJob(job),
            }}
          >
          <Popup>
            <div style={{ minWidth: 170, fontFamily: "sans-serif" }}>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  color: "#f59e0b",
                  textTransform: "uppercase",
                  letterSpacing: 1,
                  marginBottom: 4,
                }}
              >
                💼 Job Posting
              </div>
              <div style={{ fontWeight: 800, fontSize: 13, color: "#0f172a", marginBottom: 2 }}>
                {job.title}
              </div>
              <div style={{ fontSize: 12, color: "#64748b", marginBottom: 6 }}>{job.company}</div>
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 6 }}>
                <span
                  style={{
                    fontSize: 11,
                    background: "#f1f5f9",
                    borderRadius: 4,
                    padding: "2px 6px",
                    color: "#475569",
                  }}
                >
                  {typeLabels[job.type] ?? job.type}
                </span>
                {job.salary && (
                  <span
                    style={{
                      fontSize: 11,
                      background: "#ecfdf5",
                      borderRadius: 4,
                      padding: "2px 6px",
                      color: "#047857",
                      fontWeight: 600,
                    }}
                  >
                    ₹ {job.salary.replace(/^₹\s*/, "")}
                  </span>
                )}
              </div>
              {job.distanceM > 0 && (
                <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 8 }}>
                  📍 {formatDistance(job.distanceM)}
                </div>
              )}
              <div
                onClick={() => onSelectJob(job)}
                style={{
                  background: "#f59e0b",
                  color: "white",
                  fontWeight: 700,
                  fontSize: 12,
                  padding: "6px 12px",
                  borderRadius: 8,
                  cursor: "pointer",
                  textAlign: "center",
                }}
              >
                View Details →
              </div>
            </div>
          </Popup>
        </Marker>
        );
      })}
    </>
  );
}
