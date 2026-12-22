# JobNearby Mobile App (Android First)

Native mobile application for **JobNearby** (`com.jobnearby.app`), built with **Expo SDK 52**, **Hermes**, **Expo Router**, and TypeScript.

---

## 🏗️ Architecture & Core Decisions

1. **Website Freeze (Decision D5):** Absolute freeze on `apps/client/**` — zero edits permitted. All backend additions are purely additive and backward-compatible with existing web clients.
2. **Seeker Location Privacy (Decision D2):** Employers and recruiters **never** receive exact seeker GPS coordinates or home addresses. Only neighbourhood names and approximate distance are computed.
3. **Hero Launch Rule (Decision D6):** Fresh cold process boots display the brand Hero splash; actionable deep links (`jobnearby://jobs/:id` or universal links) bypass the hero and navigate directly to target content.
4. **Auth & Token Lifecycle:** Access tokens reside exclusively in memory. Refresh tokens are persisted securely in `expo-secure-store` (Android Keystore). A single-flight mutex (`refreshAccessTokenSingleFlight`) coalesces concurrent 401s into a single network call to prevent rotation reuse detection triggers.

---

## 🛠️ Development & Local Testing

### Prerequisites
- Node.js `22.x`
- pnpm `10.x`
- Android Studio / Android Emulator or Expo Go on a physical device

### Commands
```bash
# Start local Metro bundler
pnpm --filter @workspace/mobile start

# Run on connected Android device / emulator
pnpm --filter @workspace/mobile android

# Run all mobile unit tests (Node headless test runner)
pnpm --filter @workspace/mobile test

# Run TypeScript compilation checks
pnpm --filter @workspace/mobile typecheck
```

---

## 📦 Building for Release (EAS Build)

The project includes an optimized [`eas.json`](./eas.json) configured for both local tester APK distribution and Google Play Console release.

### 1. Internal Tester APK (Direct Sideload)
To generate a standalone `.apk` for team testing on physical Android devices:
```bash
pnpm --filter @workspace/mobile run build:android
```
*(Runs `eas build -p android --profile preview` generating a release APK).*

### 2. Google Play Production Bundle (.aab)
To generate an optimized Android App Bundle with ProGuard/R8 shrinking and Hermes bytecode compilation:
```bash
pnpm --filter @workspace/mobile run build:prod
```
*(Runs `eas build -p android --profile production` generating an AAB).*

---

## 🚀 Google Play Internal-Track Rollout Checklist

### 1. App Configuration (`app.json`)
- **Package Name:** `com.jobnearby.app`
- **Version:** `1.0.0`
- **Version Code:** `1`
- **Min SDK:** 24 (Android 7.0+)
- **Target SDK:** 34+ (Android 14)

### 2. Permissions & Data Safety (DPDP Act & Google Play)
The app adheres to strict permission minimization:
- `ACCESS_COARSE_LOCATION` & `ACCESS_FINE_LOCATION`: Used solely for in-app nearby job discovery.
- `POST_NOTIFICATIONS`: Requested at runtime on Android 13+ for job alerts and application status updates.
- **Explicitly Blocked Permissions:** `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `CAMERA`, `RECORD_AUDIO`, `READ_PHONE_STATE`.
- **Data Safety Declaration:**
  - Location is collected in the foreground only upon user action.
  - Location is **NOT** shared with employers or any third parties (Decision D2).
  - Users can delete their data via account settings or requesting account deletion.

### 3. Digital Asset Links (`assetlinks.json`)
Host the following at `https://jobnearby.in/.well-known/assetlinks.json`:
```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.jobnearby.app",
      "sha256_cert_fingerprints": ["<RELEASE_KEY_SHA256>"]
    }
  }
]
```

---

## ⚡ Performance Budgets & Assertions

All builds are validated against strict performance budgets defined in [`performance-budget.test.ts`](./src/tests/performance-budget.test.ts):
- **Deep-link parsing:** `< 5 ms`
- **D6 launch bypass evaluation:** `< 2 ms`
- **Spatial clustering (1,000 jobs):** `< 50 ms`
- **Concurrent token refresh coalesce:** `< 100 ms` for 20 parallel requests
- **Memory & Storage:** Clean teardown on sign-out with zero leaked tokens or credentials.
