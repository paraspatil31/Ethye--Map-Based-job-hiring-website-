import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateDistanceKm,
  clusterJobs,
  type MapMarkerItem,
} from "../services/cluster.service.js";
import type { JobListItem } from "@workspace/shared";

describe("MOB-007: Map Explorer Clustering & Geographic Math", () => {
  /* ─────────────────────────────────────────────────────────────
   * 1. Distance Calculation (Haversine)
   * ───────────────────────────────────────────────────────────── */
  describe("1. calculateDistanceKm", () => {
    it("returns 0 distance for identical coordinates", () => {
      const dist = calculateDistanceKm(18.5204, 73.8567, 18.5204, 73.8567);
      assert.equal(dist, 0);
    });

    it("calculates accurate distance between Pune Station and Kothrud (~7.5 km)", () => {
      // Pune Station: 18.5289, 73.8744
      // Kothrud: 18.5074, 73.8077
      const dist = calculateDistanceKm(18.5289, 73.8744, 18.5074, 73.8077);
      assert.ok(dist > 7.0 && dist < 8.0, `Expected ~7.5km, got ${dist}km`);
    });

    it("calculates accurate distance between Pune and Mumbai (~120-130 km)", () => {
      // Pune: 18.5204, 73.8567
      // Mumbai: 19.0760, 72.8777
      const dist = calculateDistanceKm(18.5204, 73.8567, 19.0760, 72.8777);
      assert.ok(dist > 115 && dist < 135, `Expected ~125km, got ${dist}km`);
    });
  });

  /* ─────────────────────────────────────────────────────────────
   * 2. Clustering Engine (clusterJobs)
   * ───────────────────────────────────────────────────────────── */
  describe("2. clusterJobs Algorithm", () => {
    const sampleJobs: JobListItem[] = [
      // 3 jobs clustered tightly around Kothrud
      {
        id: "job_kothrud_1",
        title: "Retail Cashier",
        company: "D-Mart",
        location: "Kothrud, Pune",
        category: "retail_shop",
        geoLocation: { type: "Point", coordinates: [73.8077, 18.5074] }, // [lng, lat]
        createdAt: new Date().toISOString(),
      },
      {
        id: "job_kothrud_2",
        title: "Store Assistant",
        company: "Reliance Fresh",
        location: "Kothrud, Pune",
        category: "retail_shop",
        geoLocation: { type: "Point", coordinates: [73.8080, 18.5080] },
        createdAt: new Date().toISOString(),
      },
      {
        id: "job_kothrud_3",
        title: "Delivery Rider",
        company: "Swiggy",
        location: "Kothrud, Pune",
        category: "delivery_driver",
        geoLocation: { type: "Point", coordinates: [73.8075, 18.5070] },
        createdAt: new Date().toISOString(),
      },
      // 1 isolated job in Viman Nagar (~15 km away)
      {
        id: "job_viman_1",
        title: "Barista",
        company: "Blue Tokai",
        location: "Viman Nagar, Pune",
        category: "waiter_hospitality",
        geoLocation: { type: "Point", coordinates: [73.9143, 18.5679] },
        createdAt: new Date().toISOString(),
      },
    ];

    it("groups nearby jobs into a cluster and keeps distant jobs isolated", () => {
      const markers = clusterJobs(sampleJobs, 12);
      assert.equal(markers.length, 2, "Expected 1 cluster (Kothrud) and 1 single marker (Viman Nagar)");

      const cluster = markers.find((m) => m.type === "cluster");
      const single = markers.find((m) => m.type === "job");

      assert.ok(cluster, "Cluster marker should exist");
      assert.ok(single, "Single job marker should exist");

      if (cluster && cluster.type === "cluster") {
        assert.equal(cluster.count, 3);
        assert.equal(cluster.tier.className, "cluster-small");
        assert.equal(cluster.tier.color, "#10B981");
        assert.ok(cluster.bounds.minLat <= cluster.bounds.maxLat);
        assert.ok(cluster.bounds.minLng <= cluster.bounds.maxLng);
      }

      if (single && single.type === "job") {
        assert.equal(single.job.id, "job_viman_1");
      }
    });

    it("unclusters all jobs into individual pins at street zoom level (zoom >= 16)", () => {
      const markers = clusterJobs(sampleJobs, 16);
      assert.equal(markers.length, 4, "All 4 jobs must be unbundled at zoom 16");
      assert.ok(markers.every((m) => m.type === "job"), "All items must be type 'job'");
    });

    it("handles empty array without throwing", () => {
      const markers = clusterJobs([], 13);
      assert.deepEqual(markers, []);
    });

    it("filters out jobs missing geo coordinates safely", () => {
      const jobsWithCorrupted: JobListItem[] = [
        ...sampleJobs,
        {
          id: "corrupted_job",
          title: "Invalid Coords Job",
          company: "Unknown",
          location: "Pune",
          category: "other_local",
          createdAt: new Date().toISOString(),
        },
      ];

      const markers = clusterJobs(jobsWithCorrupted, 16);
      assert.equal(markers.length, 4, "Must ignore job with missing coordinates");
    });
  });
});
