# GBS UNIVERSAL BIOMETRIC ONBOARDING & SUBSCRIPTION ENGINE REPORT (FOLDER 8)

## 1. Executive Summary

Folder 8 (`8.ONBOARDING ENGINE` / `ONBOARDING ENGINE.docx`) delivers the unified, multi-sector **GBS Universal Biometric Onboarding & Subscription Engine** across `enterprise-framework/gbs-onboarding-engine/`, the PostgreSQL / Prisma persistence layer (`Backend/prisma/schema.prisma`), the Express 5 REST API (`Backend/src/modules/tenant-management/`), the Developer Automation Scheduler (`Backend/src/modules/developer-control-center/developer-ops.service.js`), the Billing Settlement Engine (`Backend/src/modules/payments/payments.service.js`), and the React 18 6-Step Universal Onboarding Wizard (`Frontend/src/components/UniversalOnboardingWizardModal.jsx`).

All newly registered and Developer-approved institutions receive a mandatory **3-Month (90-Day) Free Trial** (`ENTERPRISE_3M_TRIAL`) with full operational isolation. When a trial or paid cycle expires at Day 0, the automated expiration sweep preserves 100% of institutional and clinical data intact, transitions the subscription to `EXPIRED_LOCKED`, and locks non-clinical portal access until renewed with a paid **4 Months**, **8 Months**, **12 Months**, or **Lifetime** plan — while strictly maintaining **Patient Safety Emergency Bypass** on trauma, ambulance, ICU, and blood bank workflows.

---

## 2. Shared Cross-System Architecture (`enterprise-framework/gbs-onboarding-engine/`)

Designed as pure **CommonJS** modules reusable across all 7 GBS Management Systems:

1. **`sector-profiles.engine.js`**
   - Supports all **7 GBS Enterprise Sectors**: `HOSPITAL`, `SCHOOL`, `CHURCH`, `BANK`, `WAREHOUSE`, `COMPANY`, and `GOVERNMENT`.
   - Resolves adaptive sector-specific metadata fields (e.g., departments/doctors/branches for hospitals; students/teachers/campuses for schools; members/pastors/branches for churches) and sector-specific 5-document compliance checklists.
   - Enforces international phone number validation (`validateInternationalPhone()`).
2. **`subscription-tiers.engine.js`**
   - Enforces **`TRIAL_DURATION_DAYS = 90`** (3-Month Free Trial) as the sole onboarding trial default.
   - Defines canonical renewal cycles:
     - `3_MONTH_TRIAL` (`ENTERPRISE_3M_TRIAL`, 90 days)
     - `4_MONTHS` (`ENTERPRISE_4_MONTHS`, 120 days)
     - `8_MONTHS` (`ENTERPRISE_8_MONTHS`, 240 days)
     - `12_MONTHS` (`ENTERPRISE_12_MONTHS`, 365 days)
     - `LIFETIME` (`ENTERPRISE_LIFETIME`, 36,500 days / permanent)
   - Defines `SUBSCRIPTION_PACKAGES` with `maxUsersLimit` (`50`, `200`, `1,000`, `10,000`) and `authorizedModules`.
3. **`biometric-identity.engine.js`**
   - Enforces explicit user biometric consent (`biometricConsentAccepted: true`) prior to cryptographic processing.
   - Verifies live face frame (`data:image/...` or hash) plus `livenessVerified` checks (blink / head-turn / capture).
   - Encrypts biometric payloads using **AES-256-GCM** (`iv:authTag:ciphertext`) — never storing raw biometric data in plain text — and derives a non-reversible **SHA-256** digest (`executiveBiometricHash`) for cross-tenant duplicate executive detection (`409 DUPLICATE_EXECUTIVE_IDENTITY`).
   - Supports a gated, audited camera-unavailable fallback (`alternativeVerificationUsed` + minimum reason details, marked `ALTERNATIVE_VERIFICATION_PENDING_REVIEW`).
4. **`index.js`**
   - Exports `getOnboardingCatalogue()` and unified helpers consumed by `/api/v1/tenants/onboarding/catalogue`.

---

## 3. Database, API, Middleware & Renewal Automation

- **Prisma Schema (`Backend/prisma/schema.prisma`, 133 Models Preserved):**
  - Extended `Tenant` with `gbsSystemCode`, `organizationCategory`, `estimatedSize`, `sectorProfile`, `documentsMetadata`, `executiveCountryOfId`, `executiveBiometricStatus`, `executiveBiometricHash`, `executiveBiometricCiphertext`, `executiveBiometricVerifiedAt`, `biometricConsentAccepted`, `otpVerified`, `legalAcceptance`, and `adminUsername`.
  - Extended `TenantSubscription` with `maxUsersLimit` and `authorizedModules`.
- **Public & Developer Onboarding Endpoints (`tenant-management.routes.js`):**
  - `GET /api/v1/tenants/onboarding/catalogue` — Live 7-sector adaptive schema, 5 cycles, and 4 packages.
  - `POST /api/v1/tenants/onboarding/otp/send` & `POST /api/v1/tenants/onboarding/otp/verify` — Server-issued challenge token OTP verification (persisted in `SystemConfiguration`, 15-minute expiry).
  - `POST /api/v1/tenants/register` — Multi-sector onboarding intake, encrypted biometrics, duplicate executive `409` check, staged inactive Administrator account (`active: false` until Developer approval).
  - `POST /api/v1/tenants/:id/approve` — Developer provisioning of Hospital, Departments, initial **3-Month (90-Day)** subscription, and Administrator activation.
  - `POST /api/v1/tenants/:id/extend` & `POST /api/v1/tenants/:id/reset-subscription` — `4_MONTHS`, `8_MONTHS`, `12_MONTHS`, `LIFETIME`, and `3_MONTH_TRIAL` issuance.
  - `POST /api/v1/tenants/:id/lifecycle` — Supports `TERMINATE`, `SUSPEND`, `ACTIVATE`, `REACTIVATE`, `ARCHIVE`, `RESTORE`, `REJECT`, and `REQUEST_VERIFICATION`.
- **Tenant Access Guard (`tenant-access.middleware.js`) & Expiry Sweep (`developer-ops.service.js`):**
  - Preserves public whitelisting for `/tenants/onboarding/*` and exposes `X-Tenant-Max-Users` header.
  - `runTrialExpirationSweep()` preserves 100% of hospital data intact, marks expired subscriptions `EXPIRED_LOCKED`, sets `tenant.systemLocked = true` (`HTTP 423 SYSTEM_LOCKED` on non-clinical routes), notifies Hospital Administrators, and keeps Emergency clinical care open (`X-Tenant-Emergency-Access: ACTIVE_AUDITED`).
- **Payment Settlement Integration (`payments.service.js`):**
  - `settlePaymentTransactionAtomically()` supports `4_MONTHS`, `8_MONTHS`, `12_MONTHS`, and `LIFETIME` plan settlements, unlocking expired subscriptions immediately upon payment confirmation.

---

## 4. Frontend 6-Step Universal Onboarding & Renewal UI

- **`UniversalOnboardingWizardModal.jsx` (Launched from `MainLoginPage.jsx` -> `Register Organization`):**
  - **Step 1:** GBS System Sector (`HOSPITAL`, `SCHOOL`, `CHURCH`, `BANK`, `WAREHOUSE`, `COMPANY`, `GOVERNMENT`), adaptive metrics, country & phone validation.
  - **Step 2:** Authorized Executive / Representative Identity & Issuing Country.
  - **Step 3:** Explicit Biometric Consent, auto-launching `getUserMedia` Live Camera with liveness capture & snapshot preview, plus Camera-Unavailable Alternative Verification Fallback.
  - **Step 4:** Organization Documents & Media Checklist (5 sector-specific attachments).
  - **Step 5:** 3-Month Free Trial (Default) & Renewal Packages (`4_MONTHS`, `8_MONTHS`, `12_MONTHS`, `LIFETIME`).
  - **Step 6:** Primary Administrator Credentials, Server OTP Verification (`Request OTP` / `Verify OTP`), and 4 Legal & Authorization Acknowledgements.
- **Developer Console (`ModuleViews.jsx`) & Hospital Billing (`BillingPaymentsView.jsx`):**
  - Developer actions updated to `Approve (3-Mo Trial)`, `3-Mo Trial`, `+4 Months`, `+8 Months`, `+12 Months`, `Lifetime`, and `Terminate`.
  - Hospital Billing renewal form updated to `4_MONTHS`, `8_MONTHS`, `12_MONTHS`, and `LIFETIME`.

---

## 5. Verification Evidence (Phase 8.3)

- **Backend Integration Suite (`phase58.folder8_universal_onboarding_and_3month_trial.test.js`):** **6/6 PASSED** — verified onboarding catalogue (7 sectors, 90-day trial), OTP send/verify, encrypted biometrics (AES-256-GCM) + `409 DUPLICATE_EXECUTIVE_IDENTITY`, camera-unavailable alternative fallback, pre-approval login lock (`401`/`403`), Developer 3-Month (90-day) approval, Day-0 `runTrialExpirationSweep()` lock with data preservation & clinical emergency bypass, `4_MONTHS`/`8_MONTHS`/`12_MONTHS`/`LIFETIME` renewal unlock, and `TERMINATE` lifecycle.
- **Full Backend Jest Regression (`npm test`):** **58/58 suites PASSED — 461/461 tests PASSED (`281.464s`, `0` failed)**.
- **Frontend Automated Tests (`npm test`) & Build (`npm run build`):** **77/77 tests PASSED (`34` smoke incl. Smoke Test #34 + `43` unit, `0` failed)**, Vite production build succeeded (**1,631** transformed modules), `0` UI hover `title=` attributes, `0` CommonJS ESM violations, **38** route files (**533** endpoints), and **133** Prisma models intact.
