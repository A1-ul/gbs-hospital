# GBS HOSPITAL MANAGEMENT SYSTEM — DATABASE CONNECTION POOL & RENDER.COM SCALABILITY REPORT

> **Platform:** Render.com (`gbs-hospital-system`, `https://gbs-hospital-system.onrender.com`, service ID `srv-dbt7h5gae00c739t58q0`)  
> **Official GBS Account:** `gabosei48@gmail.com`  
> **Database Engine:** Neon Serverless PostgreSQL (`gbs-hospital-db`, Frankfurt `eu-central-1`, Permanent Free Tier `Expires: Never`) & PostgreSQL 18 CI + Prisma ORM `6.19.3` (**133 Relational Models**, **521** Single + Composite `@@index` Rules)  
> **API & Route Footprint:** **38 Route Files**, **523 Active Endpoints** (`/api/v1`), **100% CommonJS** (`0` ESM Violations)  
> **Status:** Audited, Optimized & Verified (`Folder 5 — Phases 5.1, 5.2 & 5.3` / `DATABASE POOL ENGINE.docx`)

---

## 1. Existing Render.com & Neon PostgreSQL Infrastructure Audit

| Component | Current Configuration (`render.yaml` + Production) | Notes |
| :--- | :--- | :--- |
| **Web Service** | `gbs-hospital-system` (`node`, Frankfurt region, branch `main`, `plan: free`) | Serves both Express 5 API (`/api/v1`) and compiled React 18 Vite SPA (`Frontend/dist`). |
| **Health Check** | `GET /api/v1/health` (rate-limit exempt, independent Backend + GBS-RCCE + PostgreSQL `SELECT 1`) | Zero mock health responses; live Neon latency observed at `1–3ms` warm. |
| **Database** | Neon Serverless PostgreSQL (`gbs-hospital-db`, Frankfurt `eu-central-1`), `DB_STORAGE_QUOTA_MB=1024` | **133** relational models with strict multi-tenant `hospitalId`/`tenantId` isolation and **521** `@@index` definitions (including **15** composite multi-tenant indexes). |
| **Prisma Client Architecture** | **1** global runtime singleton in `Backend/src/core/database/prisma.client.js` | Zero rogue duplicate `new PrismaClient()` pools in `Backend/src/`. Shutdown properly resets `initialized = false` via exported `disconnectDatabase` wrapper in `Backend/src/config/database.js`. |

---

## 2. Previous vs. Optimized Connection Pool, Query & Recovery Configuration

| Area | Previous Behavior | Optimized Configuration (`Folder 5` + Core Engine) |
| :--- | :--- | :--- |
| **Per-Instance Pool Limit** | Unclamped / default Prisma formula (often displayed `3/20` against smaller PG plans) | `DB_POOL_MAX=10` (prod), `12` (dev), `8` (test), strictly clamped `2..50` (`database.config.js` + `render.yaml`) |
| **Safe Application Ceiling** | Untracked against `max_connections` | `safeMaxAppConnections = floor(postgresMaxConnections * 0.75)` (reserves 25% for rolling deploys, admin & migrations) |
| **Pool Acquisition Timeout** | Default `10s` | `DB_POOL_TIMEOUT=20` seconds (clamped `5..120s`) |
| **Connect & Socket Timeouts** | Unset | `DB_CONNECT_TIMEOUT=10s`, `DB_SOCKET_TIMEOUT=30s` |
| **Idle-in-Transaction Guard** | Defined in config only (unused) | Enforced via `SET idle_in_transaction_session_timeout = 30000` on connection bootstrap (PgBouncer-safe) |
| **Shutdown Flag Reset** | `database.js` exported raw `disconnectDatabase`, skipping local `initialized = false` reset | Exported `disconnect` as `disconnectDatabase` (plus `disconnect` alias) so reconnects cleanly re-initialize |
| **Slow-Query Monitoring** | Dev-only debug log (`slowQueries` always `0` in prod) | Active across all environments via `startPrismaMonitor(prisma)` (`500ms` threshold; SQL sanitized in prod) |
| **PgBouncer & Neon Pooler Compatibility** | Only port `6432` or `DB_PGBOUNCER=true` detected | Auto-detects port `6432`, `DB_PGBOUNCER=true`, **and Neon `-pooler.` hostnames**, appending `pgbouncer=true&statement_cache_size=0` |
| **Transient DB Recovery** | `executeWithDbRecovery()` unused outside `prisma.connection.js` | Wired into scheduled `runTrialExpirationSweep()`, `runMissedClockOutSweep()`, `backup.scheduler.js`, and `getClusterHealth()` telemetry |
| **NHIA Claim Vetting Queries** | `runAutomatedVetting()` executed N+1 `nhisMemberPolicy.findUnique()` + sequential per-claim `update()` queries | Refactored into single batched `findMany({ where: { nhisNumber: { in: [...] } } })` lookup + atomic `prisma.$transaction()` grouped `updateMany()` |
| **Composite Multi-Tenant Indexes** | Single-column `@@index` declarations only on high-traffic multi-tenant tables | Added **15** composite `(hospitalId / tenantId / paymentStatus / attendanceStatus, createdAt / active / status / clockInDate / isRead)` indexes (**521** total `@@index`) |
| **Threshold Alerting** | Manual inspection only | Automated `80% WARNING` and `95% CRITICAL` alerts for both connection pool and database storage |
| **Heavy Financial Reports** | Sequential unbounded `findMany()` scans in `getAnnualFinancialReport()` | Parallel batched `Promise.all` with `ANNUAL_REPORT_ROW_CAP` (`2000`) preventing 512MB OOM |

---

## 3. PostgreSQL Capacity, Neon Pooler / PgBouncer & Monitoring Status

- **PostgreSQL `max_connections`:** Read dynamically live from `current_setting('max_connections')` (typically `97–100` on PostgreSQL 18 / Neon / Render Starter+ tiers; `20–22` on smaller hobby tiers).
- **Maximum Safe Application Connections:** Computed dynamically as `75%` of live PostgreSQL `max_connections`. With `DB_POOL_MAX=10` on 1 instance, even a `2x` zero-downtime Render rolling deploy peaks at `20` max connections.
- **Neon Pooler & PgBouncer Status:** **READY & VERIFIED** (`pgbouncerCompatible: true`). Flipping `DB_PGBOUNCER=true`, pointing `DATABASE_URL` to port `6432`, or using a Neon `-pooler.` connection string automatically injects `pgbouncer=true&statement_cache_size=0` with zero code edits.
- **Centralized Developer Monitoring (`DeveloperAdvancedOpsPanel.jsx` + `/api/v1/rcce/developer/remote/cluster-health`):**
  - **Backend CPU & RAM:** Core count, 1m/5m/15m load average, Node RSS, heap used/total, host utilization %.
  - **PostgreSQL Connections, Cache & Queries:** Total/active/idle/waiting/idle-in-tx connections, `cacheHitRatioPct`, `deadlocks`, `totalQueries`, `slowQueries`, `connectionTimeouts`, `failedConnections`, `recoveredConnections`.
  - **PostgreSQL Storage & Backups:** `databaseSizeMb` vs. `DB_STORAGE_QUOTA_MB` (`1024 MB`), `backupStatus`, `latestBackupAt`, `localBackupsMb`, `backupFilesCount`, `133/133` model parity (`backup-and-environment.service.js`).
  - **API & Background Job Failures:** Live request count, avg response time (`ms`), 5xx rate %, unified `backgroundJobFailures` (`failedMigrationJobs + schedulerJobFailures` across migration jobs, scheduled backups, trial sweeps, and missed clock-out sweeps), `schedulerJobSuccesses`, and `backupScheduler` status.
  - **Dynamic Capacity & Alerts:** Live `80% WARNING` / `95% CRITICAL` banners and `scalingRecommendation`.

---

## 4. Storage, Document Management & Backup/DR Status

- **Storage Allocation & Alerts:** Live `pg_database_size(current_database())` measured against `DB_STORAGE_QUOTA_MB` (`1024 MB` default) with `80% WARNING` and `95% CRITICAL` alerts.
- **Backup & Disaster Recovery:** Verified **133/133 Prisma model parity** in `backup-and-environment.service.js`, `executeWithDbRecovery`-hardened scheduled backup runner (`backup.scheduler.js`), backup footprint/recency reporting (`backupStatus`, `latestBackupAt`, `localBackupsMb`), and documented disaster recovery (`RTO <= 2 Hours`, `RPO <= 2 Hours` in `documentation/DISASTER_RECOVERY.md`).

---

## 5. Multi-Institution Performance & Verification Suites

| Verification Suite | Scope | Verified Result |
| :--- | :--- | :--- |
| **`phase19`** | NHIA Claims Batches, batched `runAutomatedVetting()` (`findMany` + `$transaction` grouped `updateMany`) & E-Claims | **PASSED (`15/15` tests)** — `0` errors |
| **`phase32`** | CI pool resilience & strict Developer isolation | **PASSED** — `0` failures |
| **`phase36`** | Pool URL builder, PgBouncer & Neon `-pooler.` auto-config, `disconnectDatabase` reset parity, `80%`/`95%` alerts, `executeWithDbRecovery` (`P1017`), unified `backgroundJobFailures` / `backupScheduler` telemetry, and **30-request simultaneous burst** | **PASSED (`5/5` tests)** — `0%` 5xx errors, `0` idle-in-tx leaks |
| **`phase42`** | Active Prisma query monitor (`totalQueries` + `slowQueries`), `pg_stat_database` cache-hit % & deadlocks, bounded `getAnnualFinancialReport()`, **20-request multi-institution burst** across 2 isolated hospitals | **PASSED (`4/4` tests)** — `0%` 5xx errors, `0` idle-in-tx leaks, strict cross-hospital isolation preserved |

---

## 6. Cost-Effective Render.com + Neon Scaling Roadmap & Monthly Cost Estimates

> *Estimated Render.com & Neon USD pricing; upgrade only when sustained Developer telemetry exceeds 80% utilization or cold-start elimination is required.*

| Growth Stage | Active Hospitals / Users | Recommended Render Web Plan | Recommended PostgreSQL Plan | Pool / Pooler Setting | Est. Monthly Cost |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Stage 1: Pilot / Live Demo (Current)** | 1–2 pilot facilities / demos | Free (`512 MB` RAM, sleeps on 15m idle) | **Neon Free Tier** (`Expires: Never`, Frankfurt `eu-central-1`) | Direct or Neon `-pooler.` (`DB_POOL_MAX=10`) | **$0 / month** |
| **Stage 2: Live Production Launch** | 1–5 hospitals (~250 daily staff) | **Render Starter** (`512 MB` RAM, always-on, zero cold start) — ~$7/mo | Neon Launch / Render Basic-256MB (automated PITR/backups) — ~$0–$19/mo | Neon `-pooler.` auto-detected (`DB_POOL_MAX=10`) | **~$7–$26 / month** |
| **Stage 3: Multi-Institution Growth** | 5–25 hospitals (~1,500 daily staff) | **Render Standard** (`2 GB` RAM, 1 CPU) — ~$25/mo | Neon Scale / Render Basic-1GB (`16 GB+`, PITR) — ~$19/mo | **Pooler / PgBouncer ON** (`pgbouncer=true`) | **~$44–$64 / month** |
| **Stage 4: Regional Enterprise Scale** | 25+ hospitals (multi-country) | **2× Standard / Pro** (`4 GB` RAM, autoscaling) — ~$50–$85/mo | Managed HA PostgreSQL + Read Replica + S3/R2 Object Storage | **Pooler Required** (`DB_POOL_MAX=8`/node) | **~$125–$180 / month** |

---

## 7. Remaining Infrastructure Limitations

1. **Render Free-Tier Cold Starts:** While on `plan: free`, the web service sleeps after 15 minutes of inactivity (~20–45s first-request wakeup; handled gracefully by `connection.manager.js` 45s recovery timeout). Upgrading the Render web service to **Starter ($7/mo)** eliminates cold starts permanently while keeping Neon PostgreSQL active.
2. **Ephemeral Local Disk on Render Web Services:** Local JSON snapshots stored in `Backend/backups/` are ephemeral across container redeploys on Render unless backed by a Render Persistent Disk or external S3/Cloudflare R2 bucket (recommended alongside Neon branching/PITR or Render Managed PostgreSQL automated backups at Stage 2+).
3. **PostgreSQL Host OS CPU/RAM Metrics:** Managed PostgreSQL providers (Neon / Render Postgres) do not expose database-host OS CPU/RAM directly inside SQL (`pg_stat_*`); buffer cache hit ratio %, active/waiting connections, deadlocks, and query latencies are used as authoritative live SQL proxies alongside provider dashboard metrics.
