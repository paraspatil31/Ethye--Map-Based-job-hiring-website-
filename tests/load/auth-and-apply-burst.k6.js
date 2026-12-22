import http from "k6/http";
import { check, sleep } from "k6";
import { getValidatedStagingBaseUrl } from "./staging-guard.js";

const BASE_URL = getValidatedStagingBaseUrl();
const TEST_EMAIL = __ENV.LOAD_TEST_EMAIL || "loadtest.seeker@ethye.com";
const TEST_PASSWORD = __ENV.LOAD_TEST_PASSWORD || "";
const TEST_JOB_ID = __ENV.LOAD_TEST_JOB_ID || "";

export const options = {
  scenarios: {
    auth_and_apply_burst: {
      executor: "ramping-arrival-rate",
      startRate: 2,
      timeUnit: "1s",
      preAllocatedVUs: 10,
      maxVUs: 30,
      stages: [
        { target: 10, duration: "20s" },
        { target: 20, duration: "30s" },
        { target: 0, duration: "10s" },
      ],
    },
  },
  thresholds: {
    http_req_duration: ["p(95)<500"],
    // Expect zero 5xx errors; 401/409/429 are valid business/rate-limit responses during bursts
    "http_req_failed{expected_response:true}": ["rate<0.02"],
  },
};

export default function () {
  if (!TEST_PASSWORD) {
    throw new Error("Set LOAD_TEST_EMAIL and LOAD_TEST_PASSWORD for staging auth burst.");
  }

  const loginRes = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
    {
      headers: { "Content-Type": "application/json" },
      tags: { endpoint: "auth_login" },
    }
  );

  check(loginRes, {
    "login not 5xx": (r) => r.status < 500,
    "login 200 or 429": (r) => r.status === 200 || r.status === 429,
  });

  if (loginRes.status === 200 && TEST_JOB_ID) {
    const token = loginRes.json("accessToken");
    if (token) {
      const applyRes = http.post(
        `${BASE_URL}/api/jobs/${TEST_JOB_ID}/apply`,
        JSON.stringify({ note: "Load test check" }),
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          tags: { endpoint: "job_apply" },
        }
      );
      check(applyRes, {
        "apply not 5xx": (r) => r.status < 500,
        "apply 201, 409, or 429": (r) =>
          r.status === 201 || r.status === 409 || r.status === 429,
      });
    }
  }

  sleep(0.5);
}
