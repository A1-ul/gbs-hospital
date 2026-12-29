"use strict";

/*
================================================================================
GBS HOSPITAL MANAGEMENT SYSTEM
PHASE 47 (FILE 1 — PHASE 1): STRICT APPROVAL AUTHORITY SEPARATION VERIFICATION
Rule: "the developer must be the one and only to approve all tenants admins not staffs"
CommonJS Only — Real PostgreSQL 16 Verification
LOCATION: Backend/tests/phase47.file1_gap_approval_separation.test.js
================================================================================
*/

const request = require("supertest");
const app = require("../src/app");
const prisma = require("../src/core/database/prisma.client");

const DEV_EMAIL = (process.env.DEVELOPER_ROOT_EMAIL || "gabosei48@gmail.com").trim().toLowerCase();
const DEV_PASS = process.env.DEVELOPER_ROOT_PASSWORD || "DevBootstrap123!";
const ADMIN_EMAIL = "admin@gbs.com";
const ADMIN_PASS = process.env.BOOTSTRAP_ADMIN_PASSWORD || "Admin123";

describe("Phase 47: Strict Developer (Tenant Admins Only) vs Hospital Admin (Staff Only) Approval Separation", () => {
    let devToken;
    let adminToken;
    let pendingTenantAdminId;
    let pendingStaffDoctorId;
    let developerUserId;

    const tag = Date.now().toString(36);
    const pendingTenantAdminEmail = `p47.tenant.admin.${tag}@gbs-test.local`;
    const pendingStaffDoctorEmail = `p47.staff.doctor.${tag}@gbs-test.local`;

    beforeAll(async () => {
        const devLogin = await request(app)
            .post("/api/v1/auth/login")
            .send({ email: DEV_EMAIL, password: DEV_PASS });
        expect(devLogin.statusCode).toBe(200);
        devToken = devLogin.body.data.token;
        developerUserId = devLogin.body.data.user.id;

        const adminLogin = await request(app)
            .post("/api/v1/auth/login")
            .send({ email: ADMIN_EMAIL, password: ADMIN_PASS });
        expect(adminLogin.statusCode).toBe(200);
        adminToken = adminLogin.body.data.token;

        // 1. Register a pending Tenant Administrator
        const adminSignup = await request(app)
            .post("/api/v1/auth/signup")
            .send({
                firstName: "Pending",
                lastName: "HospitalAdmin",
                email: pendingTenantAdminEmail,
                password: "SecurePassword@2026!",
                role: "ADMINISTRATOR"
            });
        expect(adminSignup.statusCode).toBe(201);
        pendingTenantAdminId = adminSignup.body.data.id;

        // 2. Register a pending Hospital Staff (Doctor)
        const docSignup = await request(app)
            .post("/api/v1/auth/signup")
            .send({
                firstName: "Pending",
                lastName: "WardDoctor",
                email: pendingStaffDoctorEmail,
                password: "SecurePassword@2026!",
                role: "DOCTOR"
            });
        expect(docSignup.statusCode).toBe(201);
        pendingStaffDoctorId = docSignup.body.data.id;
    });

    afterAll(async () => {
        const ids = [pendingTenantAdminId, pendingStaffDoctorId].filter(Boolean);
        if (ids.length > 0) {
            await prisma.auditLog.deleteMany({
                where: {
                    OR: [
                        { userId: { in: ids } },
                        { description: { contains: tag } }
                    ]
                }
            }).catch(() => {});
            await prisma.user.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
        }
    });

    test("1. Hospital Administrator CANNOT approve another ADMINISTRATOR account (403 DEVELOPER_ONLY_ADMIN_APPROVAL)", async () => {
        const res = await request(app)
            .patch(`/api/v1/users/${pendingTenantAdminId}/approve`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({});

        expect(res.statusCode).toBe(403);
        expect(res.body.code || res.body.errorCode || res.body.message).toMatch(/DEVELOPER_ONLY_ADMIN_APPROVAL|Developer/i);
    });

    test("2. GBS Developer IS the sole authority permitted to approve institutional ADMINISTRATOR accounts (200 OK)", async () => {
        const res = await request(app)
            .patch(`/api/v1/users/${pendingTenantAdminId}/approve`)
            .set("Authorization", `Bearer ${devToken}`)
            .send({});

        expect(res.statusCode).toBe(200);
        expect(res.body.data.active).toBe(true);
        expect(res.body.data.role).toBe("ADMINISTRATOR");
    });

    test("3. GBS Developer CANNOT approve regular hospital staff accounts (403 HOSPITAL_ADMIN_ONLY_STAFF_APPROVAL)", async () => {
        const res = await request(app)
            .patch(`/api/v1/users/${pendingStaffDoctorId}/approve`)
            .set("Authorization", `Bearer ${devToken}`)
            .send({});

        expect(res.statusCode).toBe(403);
        expect(res.body.code || res.body.errorCode || res.body.message).toMatch(/HOSPITAL_ADMIN_ONLY_STAFF_APPROVAL|Hospital Administrator/i);
    });

    test("4. Hospital Administrator approves hospital staff accounts cleanly (200 OK)", async () => {
        const res = await request(app)
            .patch(`/api/v1/users/${pendingStaffDoctorId}/approve`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({});

        expect(res.statusCode).toBe(200);
        expect(res.body.data.active).toBe(true);
        expect(res.body.data.role).toBe("DOCTOR");
    });

    test("5. Status toggling enforces identical Developer vs Hospital Admin separation and blocks modifying DEVELOPER accounts", async () => {
        const adminToggleAdmin = await request(app)
            .patch(`/api/v1/users/${pendingTenantAdminId}/status`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ active: false });
        expect(adminToggleAdmin.statusCode).toBe(403);

        const devToggleStaff = await request(app)
            .patch(`/api/v1/users/${pendingStaffDoctorId}/status`)
            .set("Authorization", `Bearer ${devToken}`)
            .send({ active: false });
        expect(devToggleStaff.statusCode).toBe(403);

        const adminToggleDev = await request(app)
            .patch(`/api/v1/users/${developerUserId}/status`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ active: false });
        expect(adminToggleDev.statusCode).toBe(403);

        const devToggleDev = await request(app)
            .patch(`/api/v1/users/${developerUserId}/status`)
            .set("Authorization", `Bearer ${devToken}`)
            .send({ active: false });
        expect(devToggleDev.statusCode).toBe(403);
    });
});
