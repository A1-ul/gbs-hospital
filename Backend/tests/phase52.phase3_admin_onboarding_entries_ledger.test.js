"use strict";

/*
================================================================================
GBS HOSPITAL MANAGEMENT SYSTEM
PHASE 52 (PHASE 3): ADMIN ONBOARDING-TO-CURRENT-DATE COMPLETE ENTRIES LEDGER
& STEP 7 DATABASE-BACKED USER REGISTRATION COUNT VERIFICATION
CommonJS Only — Real PostgreSQL 16 Verification
================================================================================
*/

const request = require("supertest");
const app = require("../src/app");
const prisma = require("../src/core/database/prisma.client");

const ADMIN_EMAIL = "admin@gbs.com";
const ADMIN_PASS = process.env.BOOTSTRAP_ADMIN_PASSWORD || "Admin123";
const DOCTOR_EMAIL = "doctor@gbs.com";
const DOCTOR_PASS = "Doctor123";

describe("Phase 52 — Admin Onboarding-to-Current-Date Entries Ledger & Step 7 Role Counts", () => {
    let adminToken;
    let doctorToken;
    let createdAuditId;
    let createdDevAuditId;

    beforeAll(async () => {
        const [adminRes, docRes] = await Promise.all([
            request(app).post("/api/v1/auth/login").send({ email: ADMIN_EMAIL, password: ADMIN_PASS }),
            request(app).post("/api/v1/auth/login").send({ email: DOCTOR_EMAIL, password: DOCTOR_PASS })
        ]);
        expect(adminRes.statusCode).toBe(200);
        expect(docRes.statusCode).toBe(200);
        adminToken = adminRes.body.data.token;
        doctorToken = docRes.body.data.token;

        const marker = `P52_LEDGER_MARKER_${Date.now()}`;
        const created = await prisma.auditLog.create({
            data: {
                role: "ADMINISTRATOR",
                module: "BILLING",
                action: "PHASE52_TEST_ENTRY",
                description: `Phase 52 test ledger entry ${marker}`,
                affectedRecord: marker,
                outcome: "SUCCESS"
            }
        });
        createdAuditId = created.id;

        const devEntry = await prisma.auditLog.create({
            data: {
                role: "DEVELOPER",
                module: "DEVELOPER_CONTROL_CENTER",
                action: "DEVELOPER_SECRET_OP",
                description: "Internal developer telemetry must stay hidden from Tenant Admin",
                outcome: "SUCCESS"
            }
        });
        createdDevAuditId = devEntry.id;
    });

    afterAll(async () => {
        const ids = [createdAuditId, createdDevAuditId].filter(Boolean);
        if (ids.length > 0) {
            await prisma.auditLog.deleteMany({ where: { id: { in: ids } } });
        }
    });

    test("1. GET /api/v1/admin/entries-ledger returns real onboardingDate, currentDate, moduleBreakdown, and paginated entries", async () => {
        const res = await request(app)
            .get("/api/v1/admin/entries-ledger?limit=20&page=1")
            .set("Authorization", `Bearer ${adminToken}`);

        expect(res.statusCode).toBe(200);
        expect(res.body.success).toBe(true);
        const data = res.body.data;
        expect(data.onboardingDate).toBeTruthy();
        expect(data.currentDate).toBeTruthy();
        expect(new Date(data.onboardingDate).getTime()).toBeLessThanOrEqual(new Date(data.currentDate).getTime());
        expect(data.totalEntriesSinceOnboarding).toBeGreaterThan(0);
        expect(Array.isArray(data.moduleBreakdown)).toBe(true);
        expect(Array.isArray(data.entries)).toBe(true);
        expect(data.entries.length).toBeGreaterThan(0);
        expect(data.pagination.page).toBe(1);
        expect(data.pagination.limit).toBe(20);
    });

    test("2. Ledger supports live server-side module & search filtering and shields Developer-only entries from Hospital Admin", async () => {
        const filtered = await request(app)
            .get("/api/v1/admin/entries-ledger?module=BILLING&search=PHASE52_TEST_ENTRY")
            .set("Authorization", `Bearer ${adminToken}`);

        expect(filtered.statusCode).toBe(200);
        expect(filtered.body.data.filteredCount).toBeGreaterThanOrEqual(1);
        expect(filtered.body.data.entries.some((e) => e.id === createdAuditId)).toBe(true);

        const devProbe = await request(app)
            .get("/api/v1/admin/entries-ledger?search=DEVELOPER_SECRET_OP")
            .set("Authorization", `Bearer ${adminToken}`);

        expect(devProbe.statusCode).toBe(200);
        expect(devProbe.body.data.entries.some((e) => e.id === createdDevAuditId)).toBe(false);
    });

    test("3. Unauthenticated requests receive 401 and non-admin clinical roles receive 403", async () => {
        const unauth = await request(app).get("/api/v1/admin/entries-ledger");
        expect(unauth.statusCode).toBe(401);

        const docForbidden = await request(app)
            .get("/api/v1/admin/entries-ledger")
            .set("Authorization", `Bearer ${doctorToken}`);
        expect(docForbidden.statusCode).toBe(403);
    });

    test("4. Step 7 DB-backed role counts match exact live PostgreSQL User counts", async () => {
        const [apiRes, dbTotal, dbActive] = await Promise.all([
            request(app).get("/api/v1/users/counts-by-role").set("Authorization", `Bearer ${adminToken}`),
            prisma.user.count(),
            prisma.user.count({ where: { active: true } })
        ]);

        expect(apiRes.statusCode).toBe(200);
        expect(apiRes.body.data.summary.totalSystemUsers).toBe(dbTotal);
        expect(apiRes.body.data.summary.totalActiveUsers).toBe(dbActive);
        expect(apiRes.body.data.roles.length).toBeGreaterThanOrEqual(16);
    });
});
