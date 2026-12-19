# QA-004: Staging Load Tests (k6)

Scripted load tests for **ethye.com** staging and local environments.

## Safety Guard
`staging-guard.js` refuses to run if `TARGET_ENV=production` or if `BASE_URL` points to `ethye.com`, `www.ethye.com`, `api.ethye.com`, or `admin.ethye.com`.

## Agreed Thresholds
- **Nearby / Map Queries (`nearby-and-business.k6.js`):** `p(95) < 400 ms`, `http_req_failed < 1%`
- **Auth & Apply Bursts (`auth-and-apply-burst.k6.js`):** `p(95) < 500 ms`, zero `5xx` responses (`409` duplicate apply and `429` rate limit are expected under burst)

## Running Against Staging
Requires the [`k6`](https://k6.io/) binary installed locally or in CI.

```bash
# Nearby jobs (and BIZ-004 business map API once implemented)
k6 run -e TARGET_ENV=staging -e BASE_URL=https://staging-api.ethye.com tests/load/nearby-and-business.k6.js

# Auth & apply burst (using a dedicated staging test seeker account)
k6 run -e TARGET_ENV=staging -e BASE_URL=https://staging-api.ethye.com \
  -e LOAD_TEST_EMAIL=loadtest.seeker@ethye.com \
  -e LOAD_TEST_PASSWORD=... \
  -e LOAD_TEST_JOB_ID=... \
  tests/load/auth-and-apply-burst.k6.js
```
