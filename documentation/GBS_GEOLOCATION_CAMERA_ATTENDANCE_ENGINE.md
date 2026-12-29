# GBS Universal Geolocation-Restricted & Live Camera Attendance Security Engine

**System:** GBS Hospital Management System (`GBS_HOSPITAL_SYSTEM`)  
**Reusable Framework Package:** `enterprise-framework/gbs-attendance-security/` (100% CommonJS, tenant-agnostic)  
**Backend API Prefix:** `/api/v1/attendance-security` (`18` authenticated endpoints)  
**Frontend Integration:** `Frontend/src/components/AttendanceSecurityPanel.jsx` (embedded inside `HRManagementView` + global 1-click Header `Clock In / Out` launcher)  
**Compliance Standard:** Folder 3 (`3.CLOCK IN -CLOCK OUT ENGINE / CLOCK IN AND OUT ENGINE.docx`)  
**Status:** Production-Verified against PostgreSQL 16 (`phase50` + `54/54` Frontend tests)

---

## 1. The Non-Negotiable Core Security Rule

```text
NO VERIFIED AUTHORIZED WORKPLACE LOCATION  ──▶  NO CAMERA AUTHORIZATION TOKEN
NO CAMERA AUTHORIZATION TOKEN              ──▶  NO OFFICIAL LIVE CAMERA PICTURE PROOF
NO INDEPENDENT BACKEND VERIFICATION        ──▶  NO VERIFIED CLOCK-IN OR CLOCK-OUT
```

Every decision is enforced independently on the backend server. The server **never** trusts client-side booleans (`isInsideGeofence: true`), cached coordinates, forged tokens, cross-user tokens, cross-action tokens, or uploaded gallery photos.

---

## 2. Reusable Multi-Tenant Architecture (`enterprise-framework/gbs-attendance-security/`)

Built as a standalone, zero-external-dependency CommonJS module so it can be reused directly across **all GBS Company systems** (Hospital, School, Hotel, Pharmacy, Corporate, Retail, Government, etc.):

| Module | File | Responsibility |
| :--- | :--- | :--- |
| **Geofence Engine** | `enterprise-framework/gbs-attendance-security/geofence.engine.js` | WGS-84 Haversine distance calculation, GeoJSON polygon point-in-polygon ray-casting, GPS accuracy threshold enforcement, and reading freshness validation. |
| **Anti-Spoofing Engine** | `enterprise-framework/gbs-attendance-security/anti-spoofing.engine.js` | Layered integrity & risk scoring: explicit mock-location flag blocking, device integrity warning handling, null-island `(0,0)` rejection, client/server clock-drift detection, impossible jump velocity between authorize and submit, and repeated identical coordinate burst detection. |
| **Capture Token & Proof Engine** | `enterprise-framework/gbs-attendance-security/capture-token.engine.js` | Cryptographically random opaque `gbs_cap_*` tokens, SHA-256 token hashing, timing-safe comparison, live camera image MIME/size validation, SHA-256 photo fingerprinting (duplicate-photo replay prevention), and canonical Section 7 plain-language error messages. |
| **Public Facade** | `enterprise-framework/gbs-attendance-security/index.js` | Single CommonJS entry point for any GBS Express/Node backend. |

---

## 3. Relational Database Schema (7 New Multi-Tenant Models — `133/133` Backup Parity)

All 7 models are scoped by `hospitalId` (and optional `tenantId`) with strict cross-organization `403 FORBIDDEN_TENANT_ISOLATION` enforcement and full inclusion in `FULL_BACKUP_MODEL_LIST` (`133/133` verified by `phase30` & `phase39`). Zero modifications were made to historical `StaffAttendance` columns.

1. **`OrganizationAttendanceLocation`** — Multi-branch geofence zones (`locationCode`, `branchCode`, `name`, `address`, `latitude`, `longitude`, `radiusMeters`, `polygonGeoJson`, `maxAccuracyMeters`, `status`, `configuredBy`, `modifiedBy`, `modificationHistory`).
2. **`AttendancePolicyConfiguration`** — Per-organization security controls (`enforceGeofence`, `requireAccuracyValidation`, `maxAccuracyMeters`, `maxLocationAgeSeconds`, `requireLiveCamera`, `detectMockLocations`, `requireSubmitTimeRecheck`, `tokenTtlSeconds`, `allowManualOverride`, `allowOfflineExceptionQueue`, `retentionDays`).
3. **`EmployeeAttendanceLocationAssignment`** — Explicit staff-to-branch restrictions (`hospitalId`, `userId`, `locationId`, `isPrimary`, `active`). Staff with explicit assignments can only clock in/out at their assigned branch(es).
4. **`AttendanceCaptureSession`** — Short-lived, single-use camera authorization tokens (`sessionCode`, `tokenHash` unique SHA-256, `userId`, `locationId`, `actionType`, `status`: `AUTHORIZED | CONSUMED | EXPIRED`, `deviceFingerprint`, `authLatitude/Longitude/Accuracy/Distance`, `riskScore`, `riskFlags`, `expiresAt`, `consumedAt`).
5. **`AttendanceVerificationRecord`** — Immutable verification evidence linked to `StaffAttendance` (`verificationMethod`: `LIVE_GEOFENCE_CAMERA` vs `ADMIN_OVERRIDE_EXCEPTION`, `verificationStatus`, `serverTimestamp`, `submitLatitude/Longitude/Accuracy/Distance`, `photoSha256`, `photoMimeType`, `photoSizeBytes`, `cameraFacingMode`, `photoProofData`, `riskScore`, `reviewedBy`).
6. **`AttendanceSecurityEvent`** — Security & boundary enforcement telemetry (`OUTSIDE_GEOFENCE`, `GPS_ACCURACY_FAILED`, `STALE_LOCATION`, `UNAUTHORIZED_BRANCH`, `MOCK_LOCATION_SUSPECTED`, `TOKEN_INVALID`, `TOKEN_EXPIRED`, `TOKEN_REUSED`, `TOKEN_MISMATCH`, `DUPLICATE_ATTENDANCE`, `DUPLICATE_IMAGE_HASH`, `LOCATION_VERIFIED`, `CLOCK_IN_VERIFIED`, `CLOCK_OUT_VERIFIED`, `EXCEPTION_REQUESTED`, `ADMIN_OVERRIDE_APPROVED`, `ADMIN_OVERRIDE_REJECTED`).
7. **`AttendanceExceptionRequest`** — Controlled exception workflow (`requestCode`, `actionType`, `exceptionCategory` across 7 canonical categories, `reason`, `supportingEvidence`, `status`: `PENDING_REVIEW | APPROVED | REJECTED`, `reviewedBy`, `reviewNotes`, `linkedAttendanceId`, `linkedVerificationId`, `auditReference`).

---

## 4. Complete REST API Contract (`/api/v1/attendance-security` — 18 Endpoints)

### Staff Attendance Workflows (`STAFF_ROLES`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/attendance-security/my-status` | Returns active policy, authorized branches, today's shift status (`isClockedIn`, `nextRecommendedAction`), and recent verifications. |
| `POST` | `/api/v1/attendance-security/authorize-capture` | Validates fresh GPS, accuracy, anti-spoofing, branch assignment, and geofence boundary; returns single-use `captureToken` + `ttlSeconds`. |
| `POST` | `/api/v1/attendance-security/clock-in` | Atomically consumes `CLOCK_IN` token, runs Option B fresh GPS re-check, validates unique live camera SHA-256 photo, writes `StaffAttendance` + `AttendanceVerificationRecord`. |
| `POST` | `/api/v1/attendance-security/clock-out` | Independently validates fresh `CLOCK_OUT` token + Option B GPS + unique live camera photo, computes server-authoritative `hoursWorked`. |
| `POST` | `/api/v1/attendance-security/exceptions` | Submits an audited `AttendanceExceptionRequest` when legitimate GPS/camera/offsite conditions occur. |
| `GET` | `/api/v1/attendance-security/exceptions/mine` | Lists the signed-in employee's exception requests and audit references. |

### Organization Administration & Monitoring (`ADMINISTRATOR`, `HOSPITAL_DIRECTOR`, `HR_MANAGER`, `DEVELOPER`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/attendance-security/summary` | Live KPI counts (active branches, verified clock-ins/outs, admin overrides, pending exceptions, rejected attempts, suspicious alerts). |
| `GET` | `/api/v1/attendance-security/locations` | Lists organization geofence locations with assignment counts and modification history. |
| `POST` | `/api/v1/attendance-security/locations` | Creates a new authorized branch/campus geofence location. |
| `PATCH` | `/api/v1/attendance-security/locations/:id` | Updates coordinates, radius, accuracy threshold, or `ACTIVE`/`SUSPENDED` status with audit history. |
| `GET` | `/api/v1/attendance-security/policy` | Fetches (or initializes) the organization's `AttendancePolicyConfiguration`. |
| `PUT` | `/api/v1/attendance-security/policy` | Updates geofence, accuracy, live-camera, anti-spoofing, Option B re-check, TTL, and retention rules. |
| `GET` | `/api/v1/attendance-security/assignments` | Lists active staff-to-branch geofence assignments. |
| `POST` | `/api/v1/attendance-security/assignments` | Assigns an employee to one or more approved workplace branches. |
| `DELETE` | `/api/v1/attendance-security/assignments/:id` | Removes an employee branch assignment. |
| `GET` | `/api/v1/attendance-security/security-events` | Streams security and boundary enforcement event logs (filterable by `severity` & `eventType`). |
| `GET` | `/api/v1/attendance-security/verifications` | Lists verified attendance audit records (`LIVE_GEOFENCE_CAMERA` vs `ADMIN_OVERRIDE_EXCEPTION`). |
| `GET` | `/api/v1/attendance-security/exceptions` | Lists organization attendance exception requests awaiting or past review. |
| `PATCH` | `/api/v1/attendance-security/exceptions/:id/review` | Approves or rejects an exception request with mandatory `auditReference`; approved overrides strictly record `ADMIN_OVERRIDE_EXCEPTION`. |

### Registered GBS-RCCE Event Codes (`Backend/src/core/gbs-rcce.bootstrap.js`)
`ATTENDANCE_LOCATION_SAVED`, `ATTENDANCE_POLICY_UPDATED`, `ATTENDANCE_CAPTURE_AUTHORIZED`, `ATTENDANCE_CLOCK_IN_VERIFIED`, `ATTENDANCE_CLOCK_OUT_VERIFIED`, `ATTENDANCE_EXCEPTION_SUBMITTED`, `ATTENDANCE_EXCEPTION_REVIEWED`.

---

## 5. Controlled Exception & Override Integrity

When a genuine operational barrier occurs (`GPS_SIGNAL_FAILURE`, `CAMERA_MALFUNCTION`, `DEVICE_MALFUNCTION`, `INTERNET_INTERRUPTION`, `EMERGENCY_OFFSITE_DUTY`, `AUTHORIZED_OFFSITE`, `APPROVED_REMOTE_WORK`), staff can submit an exception request instead of bypassing security.
- Every approval requires an authorized Administrator / HR Manager review and generates an immutable `OVR-YYYY-XXXXXX` `auditReference`.
- Approved overrides **always** record `verificationMethod = "ADMIN_OVERRIDE_EXCEPTION"` and `verificationStatus = "APPROVED_OVERRIDE"` — they **never** falsify or impersonate `LIVE_GEOFENCE_CAMERA`.

---

## 6. Privacy, Consent & Data Protection Compliance (Ghana Data Protection Act, Act 843)

1. **Purpose Limitation & Notice:** The UI prominently displays a **Privacy & Compliance Notice** before requesting GPS or camera permissions, stating that location and live photo proof are collected exclusively at Clock-In and Clock-Out for workplace attendance verification.
2. **No Continuous Background Tracking:** Coordinates are requested only on explicit user click during Step 1 (Authorize) and Step 3 (Option B Submit Re-Check). No background location polling runs during shifts.
3. **Camera Resource Cleanup:** `MediaStream` tracks are stopped immediately upon photo capture, submission, token expiry, modal close, or component unmount so device camera LEDs turn off cleanly.
4. **Configurable Retention & Multi-Tenant Isolation:** Organizations configure `retentionDays` (`30–3650` days) in `AttendancePolicyConfiguration`, and all records are strictly isolated by `hospitalId`.

---

## 7. Honest Browser & Device Platform Limitations

In accordance with GBS engineering transparency standards:
- **HTTPS Requirement:** Modern browsers (`Chrome`, `Edge`, `Safari`, `Firefox`) require a **secure origin (`HTTPS` or `localhost`)** for both `navigator.geolocation` and `navigator.mediaDevices.getUserMedia`. Production deployment on Render (`https://gbs-hospital-system.onrender.com`) satisfies this natively; testing on a LAN IP over plain HTTP requires HTTPS or `localhost`.
- **Indoor GPS Attenuation:** Concrete hospital wards and basements can degrade GPS accuracy above `50m`. Administrators can calibrate per-branch `radiusMeters` and `maxAccuracyMeters` or use the audited Exception workflow for basement units.
- **OS-Level Mock GPS Flags in Web Browsers:** Standard Web Geolocation APIs do not expose Android's `Location.isFromMockProvider()` or iOS Jailbreak signals directly to browser JavaScript. The engine accepts `isMockLocation` / `deviceIntegrityWarning` signals when invoked from native mobile apps and applies layered **server-side anti-spoofing heuristics** (accuracy sanity, null-island, clock drift, Option B velocity jump checks, repeated identical coordinate detection, and SHA-256 duplicate photo blocking) across all web and mobile clients.

---

## 8. Verified Security & Automated Test Matrix

| Suite | Coverage | Result |
| :--- | :--- | :--- |
| `Backend/tests/phase50.folder3_geolocation_camera_attendance_security.test.js` | All 14 Section 17 scenarios: multi-branch setup, strict policy, branch assignment, cross-hospital `403`, outside-geofence block, poor/stale GPS block, mock-location block, unauthorized branch block, no-token API bypass block, cross-user token theft block, Clock-In token reuse on Clock-Out block, Option B submit walkout block, valid Clock-In, token replay block, duplicate Clock-In block, independent Clock-Out geofence check, duplicate photo SHA-256 block, valid Clock-Out with `hoursWorked`, expired token block, controlled exception + Admin override audit trail, and live Admin telemetry. | **PASSED (5/5 blocks against live PostgreSQL 16)** |
| `Backend/tests/phase30.data_classification_and_backup_guard.test.js` & `phase39` | Exact `133/133` Prisma model-to-backup parity & deployment policy verification. | **PASSED** |
| `Frontend/tests/attendance.security.test.js` | Strict server-token camera lock, expiration countdown, Section 7 error mapping, RBAC admin gating, verification method labels. | **PASSED (3/3)** |
| `Frontend/tests/smoke.roles-and-dashboards.test.js` (Test #26 + #6 + #18) | 18-endpoint API parity, zero `<input type="file">` gallery bypass, zero `title=` hover tooltips, zero native popups, HR & Header integration. | **PASSED (54/54 total Frontend tests)** |
