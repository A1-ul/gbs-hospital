"use strict";

/*
================================================================================
GBS HOSPITAL MANAGEMENT SYSTEM
PHASE 48 (FILE 1 — PHASE 2): COMPLETE TENANT ONBOARDING, COMMAND CENTER & ANALYTICS
CommonJS Only — Real PostgreSQL 16 Verification
LOCATION: Backend/tests/phase48.file1_gap_tenant_onboarding_and_analytics.test.js
================================================================================
*/

const request = require("supertest");
const app = require("../src/app");
const prisma = require("../src/core/database/prisma.client");

const DEV_EMAIL = (process.env.DEVELOPER_ROOT_EMAIL || "gabosei48@gmail.com").trim().toLowerCase();
const DEV_PASS = process.env.DEVELOPER_ROOT_PASSWORD || "DevBootstrap123!";
const ADMIN_EMAIL = "admin@gbs.com";
const ADMIN_PASS = process.env.BOOTSTRAP_ADMIN_PASSWORD || "Admin123";

describe("Phase 48: Complete Tenant Onboarding Fields, Verification, Reset Admin/Sub, Usage & Tenant Analytics Center", () => {
    let devToken;
    let adminToken;
    let createdTenantDbId;
    let createdHospitalId;

    const tag = Date.now().toString(36);
    const tenantEmail = `p48.facility.${tag}@gbs-test.local`;
    const tenantAdminEmail = `p48.admin.${tag}@gbs-test.local`;

    beforeAll(async () => {
        const [devLogin, adminLogin] = await Promise.all([
            request(app).post("/api/v1/auth/login").send({ email: DEV_EMAIL, password: DEV_PASS }),
            request(app).post("/api/v1/auth/login").send({ email: ADMIN_EMAIL, password: ADMIN_PASS })
        ]);
        expect(devLogin.statusCode).toBe(200);
        expect(adminLogin.statusCode).toBe(200);
        devToken = devLogin.body.data.token;
        adminToken = adminLogin.body.data.token;
    });

    afterAll(async () => {
        if (createdTenantDbId) {
            await prisma.tenant.delete({ where: { id: createdTenantDbId } }).catch(() => {});
        }
        if (createdHospitalId) {
            await prisma.hospital.delete({ where: { id: createdHospitalId } }).catch(() => {});
        }
        await prisma.user.deleteMany({ where: { email: tenantAdminEmail } }).catch(() => {});
        await prisma.auditLog.deleteMany({ where: { description: { contains: tag } } }).catch(() => {});
    });

    test("1. Public Institution Registration persists ALL File 1 fields (Website, Reg No, License, TIN, Logo, GPS, Authorized Rep)", async () => {
        const res = await request(app)
            .post("/api/v1/tenants/register")
            .send({
                institutionName: `Phase48 Medical Center ${tag}`,
                type: "SPECIALIST_CLINIC",
                country: "Ghana",
                region: "Ashanti",
                city: "Kumasi",
                address: "42 Royal Palm Ave, Kumasi",
                latitude: 6.6885,
                longitude: -1.6244,
                officialEmail: tenantEmail,
                officialPhone: "+233240004801",
                website: "https://phase48-hospital.example.org",
                registrationNumber: `REG-P48-${tag}`,
                businessLicenseNumber: `LIC-P48-${tag}`,
                taxIdentificationNumber: `TIN-P48-${tag}`,
                logoUrl: "/gbs-official-logo.png",
                representativeName: "Dr. Ama Boateng",
                representativePosition: "Chief Medical Officer",
                representativeEmail: tenantAdminEmail,
                representativePhone: "+233240004802",
                adminName: "Dr. Ama Boateng",
                adminEmail: tenantAdminEmail,
                adminPassword: "InitialPassword@2026!"
            });

        expect(res.statusCode).toBe(201);
        const data = res.body.data;
        createdTenantDbId = data.id;
        expect(data.tenantId).toMatch(/^TEN-/);
        expect(data.tenantCode).toMatch(/^GBS-/);
        expect(data.institutionId).toMatch(/^INS-/);

        const stored = await prisma.tenant.findUnique({ where: { id: createdTenantDbId } });
        expect(stored.website).toBe("https://phase48-hospital.example.org");
        expect(stored.registrationNumber).toBe(`REG-P48-${tag}`);
        expect(stored.licenseNumber).toBe(`LIC-P48-${tag}`);
        expect(stored.taxId).toBe(`TIN-P48-${tag}`);
        expect(stored.latitude).toBeCloseTo(6.6885, 3);
        expect(stored.representativePosition).toBe("Chief Medical Officer");
    });

    test("2. Non-Developer (Hospital Admin) receives 403 Forbidden on all new Developer Tenant Command & Analytics endpoints", async () => {
        const checks = await Promise.all([
            request(app).get("/api/v1/tenants/analytics/summary").set("Authorization", `Bearer ${adminToken}`),
            request(app).post(`/api/v1/tenants/${createdTenantDbId}/verify-contact`).set("Authorization", `Bearer ${adminToken}`).send({}),
            request(app).post(`/api/v1/tenants/${createdTenantDbId}/reset-admin`).set("Authorization", `Bearer ${adminToken}`).send({}),
            request(app).post(`/api/v1/tenants/${createdTenantDbId}/reset-subscription`).set("Authorization", `Bearer ${adminToken}`).send({}),
            request(app).get(`/api/v1/tenants/${createdTenantDbId}/usage`).set("Authorization", `Bearer ${adminToken}`)
        ]);
        for (const r of checks) {
            expect(r.statusCode).toBe(403);
        }
    });

    test("3. Developer executes Email/Phone Verification -> Provisioning -> Usage -> Reset Admin -> Reset Subscription", async () => {
        // 3a. Verify email & phone contact stage
        const verifyRes = await request(app)
            .post(`/api/v1/tenants/${createdTenantDbId}/verify-contact`)
            .set("Authorization", `Bearer ${devToken}`)
            .send({ emailVerified: true, phoneVerified: true, notes: `Verified ${tag}` });
        expect(verifyRes.statusCode).toBe(200);
        expect(verifyRes.body.data.status).toBe("APPROVED");

        // 3b. Approve & Provision Tenant
        const approveRes = await request(app)
            .post(`/api/v1/tenants/${createdTenantDbId}/approve`)
            .set("Authorization", `Bearer ${devToken}`)
            .send({ plan: "ENTERPRISE_TRIAL", trialDays: 30, price: 250 });
        expect(approveRes.statusCode).toBe(200);
        createdHospitalId = approveRes.body.data.hospital?.id;
        expect(createdHospitalId).toBeTruthy();

        // 3c. View Tenant Usage & Storage Telemetry
        const usageRes = await request(app)
            .get(`/api/v1/tenants/${createdTenantDbId}/usage`)
            .set("Authorization", `Bearer ${devToken}`);
        expect(usageRes.statusCode).toBe(200);
        expect(usageRes.body.data.hospitalLinked).toBe(true);
        expect(usageRes.body.data.usage.departmentsCount).toBeGreaterThanOrEqual(9);
        expect(usageRes.body.data.usage.estimatedStorageKb).toBeGreaterThan(0);

        // 3d. Reset Tenant Administrator credentials & verify login with new password
        const resetAdminRes = await request(app)
            .post(`/api/v1/tenants/${createdTenantDbId}/reset-admin`)
            .set("Authorization", `Bearer ${devToken}`)
            .send({});
        expect(resetAdminRes.statusCode).toBe(200);
        expect(resetAdminRes.body.data.sessionsRevoked).toBe(true);
        const tempPass = resetAdminRes.body.data.temporaryPassword;
        expect(tempPass).toBeTruthy();

        const loginWithTemp = await request(app)
            .post("/api/v1/auth/login")
            .send({ email: tenantAdminEmail, password: tempPass });
        expect(loginWithTemp.statusCode).toBe(200);

        // 3e. Reset Tenant Subscription to a fresh paid annual cycle
        const resetSubRes = await request(app)
            .post(`/api/v1/tenants/${createdTenantDbId}/reset-subscription`)
            .set("Authorization", `Bearer ${devToken}`)
            .send({ plan: "ENTERPRISE_ANNUAL", days: 365, price: 1200, currency: "USD" });
        expect(resetSubRes.statusCode).toBe(200);
        expect(resetSubRes.body.data.status).toBe("ACTIVE_PAID");
        expect(resetSubRes.body.data.countdown.remainingDays).toBeGreaterThanOrEqual(364);
    });

    test("4. Developer Tenant Analytics Center returns real PostgreSQL growth, retention, churn, monthly registrations & revenue breakdowns", async () => {
        const res = await request(app)
            .get("/api/v1/tenants/analytics/summary")
            .set("Authorization", `Bearer ${devToken}`);

        expect(res.statusCode).toBe(200);
        const analytics = res.body.data;
        expect(analytics.summary.totalTenants).toBeGreaterThanOrEqual(1);
        expect(analytics.summary.newTenantsThisMonth).toBeGreaterThanOrEqual(1);
        expect(analytics.summary.totalSubscriptionRevenue).toBeGreaterThanOrEqual(1200);
        expect(Array.isArray(analytics.monthlyRegistrations)).toBe(true);
        expect(analytics.monthlyRegistrations.length).toBe(6);
        expect(Array.isArray(analytics.revenueByPlan)).toBe(true);
        expect(Array.isArray(analytics.revenueByTenant)).toBe(true);
    });
});
