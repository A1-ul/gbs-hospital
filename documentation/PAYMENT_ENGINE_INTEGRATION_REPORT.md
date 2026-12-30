# GBS HOSPITAL MANAGEMENT SYSTEM — PROFESSIONAL MULTI-GATEWAY PAYMENT ENGINE REPORT

> **Platform:** Render.com (`gbs-hospital-system`, `https://gbs-hospital-system.onrender.com`)  
> **Database:** Neon Serverless PostgreSQL (`gbs-hospital-db`, Frankfurt `eu-central-1`, `Expires: Never`) & PostgreSQL 18 CI + Prisma ORM `6.19.3`  
> **Designated GBS Developer Destination:** `0554594193` (MTN Mobile Money — Developer Verification & Subscription Revenue Channel)  
> **Status:** Audited, Implemented, Tested & Verified (`Folder 6 — Phases 6.1, 6.2, 6.3 & 6.4` / `PAYMENT COMMAND.docx`)

---

## 1. Architecture & Multi-Channel Support

1. **Channel A — Patient & Family Hospital Bill Payments (`PATIENT_BILL`):** Supports MTN MoMo (`024/054/055/059/025`), Telecel Cash (`020/050`), AT Money (`026/027/056/057`), Visa, Mastercard, Bank Transfer, and Bank Branch Deposit with strict server-side `PatientBill` balance validation and full or partial settlement.
2. **Channel B — Hospital Administrator -> GBS Developer Subscriptions (`DEVELOPER_SUBSCRIPTION`):** Supports Monthly, Annual, System Activation, and Approved Add-On Service payments directed to `0554594193`, remaining `UNDER_REVIEW` until Developer verification activates/renews `TenantSubscription` & `Tenant`.
3. **Channel C — Bank Branch Deposit & Transfer Verification (`BANK_DEPOSIT`):** Issues unique payment references (`GBS-PAY-...`), requires Accountant bank statement verification (`UNDER_REVIEW -> SUCCESSFUL`), and blocks early receipt issuance (`409 RECEIPT_NOT_AVAILABLE_UNTIL_CONFIRMED`).

---

## 2. Folder 6 Enhancements & Security Controls Verified

- **Dynamic Developer Payment-Method Toggles (`GET/PATCH /api/v1/payments/developer/methods`):** Persists ON/OFF states per payment method in PostgreSQL `SystemConfiguration` (`DEVELOPER_PAYMENT_METHOD_SETTINGS`), hiding disabled methods from customer checkouts and rejecting disabled initiations with HTTP `403 PAYMENT_METHOD_DISABLED`.
- **Automatic Patient Financial Clearance Recalculation (`GET /api/v1/payments/clearance/:patientId`):** Recalculates patient outstanding balance and `CLEARED` / `PARTIAL_CLEARANCE` / `OUTSTANDING_BALANCE` inside the atomic settlement & refund `$transaction()`, advancing active `ClinicalWorkflow` (`BILLING <-> DISCHARGE`) while never locking clinical or emergency care.
- **Webhook Security & Failed-Webhook Retry (`POST /api/v1/payments/developer/webhooks/:eventId/retry`):** Verifies HMAC-SHA512 (Paystack) / HMAC-SHA256 (Hubtel) signatures over raw request bytes (`req.rawBody`), enforces idempotency (`duplicateIgnored: true`), rejects retries of invalid-signature webhooks (`403 CANNOT_RETRY_INVALID_SIGNATURE`), and increments `retryCount`.
- **Expiry Enforcement & Missing-Notification Reconciliation (`POST /api/v1/payments/reconcile-pending`):** Automatically transitions expired unpaid authorizations (`expiresAt <= now`) to `EXPIRED` and provides hospital-scoped batch reconciliation for missed callbacks.
- **Dedicated Payment Initiation Rate Limiting:** Protects `/initiate`, `/bank-deposits/submit`, and `/developer-subscriptions/initiate` with `express-rate-limit` while allowing signed provider webhooks uninterrupted delivery.
- **Zero Prohibited Fields & Zero Secret Exposure:** Rejects any MoMo PIN, card PIN, CVV, or raw PAN (`400 PROHIBITED_SENSITIVE_FIELD`) and never exposes API secrets in frontend bundles, Git commits, or API responses.

---

## 3. Verified Scenario Coverage (`phase37` + `phase56` + Frontend Tests)

- **Backend `phase37` (`8/8` passed) & `phase56` (`4/4` suites):** MTN MoMo / Telecel Cash / AT Money MSISDN & sandbox flows, Bank Deposit & Bank Transfer verification, partial & full payments, duplicate webhook suppression, forged-signature blocking (`401`/`403`), failed webhook retry, `EXPIRED` timeout transition, `CANCELLED` safety, `REFUNDED` balance & clearance recalculation, Developer subscription (`0554594193`), cross-hospital isolation (`403`), and date-filtered reports (`daily`/`weekly`/`monthly`/`quarterly`/`annual`).
- **Frontend (`Smoke #32` + Unit Suite):** Dynamic method filtering, Financial Clearance indicator, fallback method recovery controls, period/date-range CSV export, Developer method ON/OFF toggles, webhook retry buttons, and zero hardcoded secrets.
