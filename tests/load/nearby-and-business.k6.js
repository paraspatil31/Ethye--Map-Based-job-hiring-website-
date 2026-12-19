import http from "k6/http";
import { check, sleep } from "k6";
import { getValidatedStagingBaseUrl } from "./staging-guard.js";

const BASE_URL = getValidatedStagingBaseUrl();

export const options = {
  stages: [
    { duration: "30s", target: 20 },
    { duration: "1m", target: 50 },
    { duration: "30s", target: 0 },
  ],
  thresholds: {
    // PRD NFR: nearby query p95 < 400 ms; error rate < 1%
    http_req_duration: ["p(95)<400"],
    http_req_failed: ["rate<0.01"],
  },
};

const CLUSTERS = [
  { lat: 18.5074, lng: 73.8077, r: 5 }, // Kothrud, Pune
  { lat: 18.5679, lng: 73.9143, r: 10 }, // Viman Nagar, Pune
  { lat: 19.1136, lng: 72.8697, r: 10 }, // Andheri, Mumbai
];

export default function () {
  const c = CLUSTERS[Math.floor(Math.random() * CLUSTERS.length)];

  const nearbyRes = http.get(
    `${BASE_URL}/api/jobs/nearby?lat=${c.lat}&lng=${c.lng}&radiusKm=${c.r}&limit=50`,
    { tags: { endpoint: "jobs_nearby" } }
  );
  check(nearbyRes, {
    "nearby jobs status is 200": (r) => r.status === 200,
    "nearby jobs returns array": (r) => {
      const body = r.json();
      return Array.isArray(body?.jobs || body?.data || body);
    },
  });

  // TODO (BIZ-004): Uncomment once GET /api/map/businesses is implemented:
  // const bizMapRes = http.get(
  //   `${BASE_URL}/api/map/businesses?swLat=${c.lat - 0.05}&swLng=${c.lng - 0.05}&neLat=${c.lat + 0.05}&neLng=${c.lng + 0.05}&zoom=15`,
  //   { tags: { endpoint: "map_businesses" } }
  // );
  // check(bizMapRes, { "business map status is 200": (r) => r.status === 200 });

  sleep(0.5);
}
