"use strict";

/*
================================================================================
PHASE 58: FOLDER 8 — UNIVERSAL BIOMETRIC ONBOARDING ENGINE, 7 SECTORS, OTP,
3-MONTH (90-DAY) FREE TRIAL, EXPIRATION AUTO-LOCK, PAID RENEWAL (4/8/12/LIFETIME)
& LIFECYCLE VERIFICATION
================================================================================
*/

const jwt = require("jsonwebtoken");
const request = require("supertest");

const app = require("../src/app");
const prisma = require("../src/core/database/prisma.client");
const { environment } = require("../src/config/environment");
const developerOps = require("../src/modules/developer-control-center/developer-ops.service");

describe("Phase 58: Folder 8 Universal Biometric Onboarding & 3-Month Trial Engine", () => {
    const tag = `${Date.now().toString().slice(-6)}`;
    let devUser;
    let devToken;

    const primaryOfficialEmail = `school.p58.${tag}@example.org`;
    const primaryAdminEmail = `admin.school.p58.${tag}@example.org`;
    const primaryAdminPassword = "SecureSchool@2026!";

    const altOfficialEmail = `hospital.alt.p58.${tag}@example.org`;
    const altAdminEmail = `admin.alt.p58.${tag}@example.org`;

    let otpChallengeToken = null;
    let otpCode = null;

    let primaryTenantDbId = null;
    let primaryHospitalId = null;
    let primaryAdminToken = null;
    let altTenantDbId = null;

    const syntheticFaceDataUrl = `data:image/jpeg;base64,${Buffer.from(`GBS_P58_LIVE_FACE_${tag}_VERIFIED_BIOMETRIC_PAYLOAD`).toString("base64")}`;

    beforeAll(async () => {
        devUser = await prisma.user.findFirst({ where: { email: "gabosei48@gmail.com" }, include: { role: true } });
        const jwtSecret = environment.JWT_SECRET || process.env.JWT_SECRET;
        if (!devUser || !jwtSecret) {
            throw new Error("Seeded Developer user and JWT_SECRET are required for Phase 58.");
        }
        devToken = jwt.sign(
            { id: devUser.id, email: devUser.email, role: "DEVELOPER" },
            jwtSecret,
            { algorithm: "HS256", expiresIn: "1h" }
        );
    }, 30000);

    afterAll(async () => {
        const tenantIds = [primaryTenantDbId, altTenantDbId].filter(Boolean);
        for (const tid of tenantIds) {
            const tenantRow = await prisma.tenant.findUnique({ where: { id: tid } }).catch(() => null);
            await prisma.systemNotification.deleteMany({ where: { tenantId: tid } }).catch(() => {});
            await prisma.auditLog.deleteMany({ where: { tenantId: tid } }).catch(() => {});
            await prisma.tenantSubscription.deleteMany({ where: { tenantId: tid } }).catch(() => {});
            if (tenantRow?.hospitalId) {
                if (prisma.hospitalDepartment) {
                    await prisma.hospitalDepartment.deleteMany({ where: { hospitalId: tenantRow.hospitalId } }).catch(() => {});
                }
                await prisma.hospital.deleteMany({ where: { id: tenantRow.hospitalId } }).catch(() => {});
            }
            await prisma.tenant.deleteMany({ where: { id: tid } }).catch(() => {});
        }
        await prisma.user.deleteMany({
            where: { email: { in: [primaryAdminEmail, altAdminEmail] } }
        }).catch(() => {});
        if (otpChallengeToken) {
            await prisma.systemConfiguration.deleteMany({
                where: { configKey: { contains: otpChallengeToken } }
            }).catch(() => {});
        }
        await prisma.auditLog.deleteMany({ where: { description: { contains: tag } } }).catch(() => {});
    });

    test("1. Public onboarding catalogue exposes 90-day (3-month) trial, all 7 GBS sectors, and 4/8/12/Lifetime cycles", async () => {
        const res = await request(app).get("/api/v1/tenants/onboarding/catalogue");
        expect(res.statusCode).toBe(200);
        const cat = res.body.data;
        expect(cat.trialDurationDays).toBe(90);
        expect(cat.trialMonths).toBe(3);

        const sectorCodes = cat.sectors.map((s) => s.sectorCode);
        for (const code of ["HOSPITAL", "SCHOOL", "CHURCH", "BANK", "WAREHOUSE", "COMPANY", "GOVERNMENT"]) {
            expect(sectorCodes).toContain(code);
        }

        const cycleCodes = cat.cycles.map((c) => c.code);
        for (const cy of ["3_MONTH_TRIAL", "4_MONTHS", "8_MONTHS", "12_MONTHS", "LIFETIME"]) {
            expect(cycleCodes).toContain(cy);
        }
        expect(Array.isArray(cat.packages)).toBe(true);
        expect(cat.packages.length).toBe(4);
    });

    test("2. Server OTP send & verify validates challenge code and rejects tampered code", async () => {
        const sendRes = await request(app)
            .post("/api/v1/tenants/onboarding/otp/send")
            .send({
                email: primaryAdminEmail,
                phone: "+233240005801",
                organizationName: `Phase58 Academy ${tag}`
            });
        expect(sendRes.statusCode).toBe(200);
        otpChallengeToken = sendRes.body.data.challengeToken;
        otpCode = sendRes.body.data.verificationCode;
        expect(otpChallengeToken).toBeTruthy();
        expect(otpCode).toMatch(/^\d{6}$/);

        const badVerify = await request(app)
            .post("/api/v1/tenants/onboarding/otp/verify")
            .send({ challengeToken: otpChallengeToken, code: "000000", email: primaryAdminEmail });
        expect(badVerify.statusCode).toBe(400);

        const goodVerify = await request(app)
            .post("/api/v1/tenants/onboarding/otp/verify")
            .send({ challengeToken: otpChallengeToken, code: otpCode, email: primaryAdminEmail });
        expect(goodVerify.statusCode).toBe(200);
        expect(goodVerify.body.data.verified).toBe(true);
    });

    test("3. Multi-sector registration enforces biometric consent, encrypts biometrics (AES-256-GCM), blocks duplicate executives (409), and stages inactive admin", async () => {
        // Reject missing biometric consent when camera capture submitted
        const noConsent = await request(app)
            .post("/api/v1/tenants/register")
            .send({
                institutionName: `Phase58 School ${tag}`,
                organizationCategory: "SCHOOL",
                country: "Ghana",
                officialEmail: primaryOfficialEmail,
                officialPhone: "+233240005801",
                biometricConsentAccepted: false,
                faceImageDataUrl: syntheticFaceDataUrl,
                livenessVerified: true,
                adminEmail: primaryAdminEmail,
                adminPassword: primaryAdminPassword
            });
        expect(noConsent.statusCode).toBe(400);

        // Register valid SCHOOL tenant with consent + live biometric + OTP + legal acceptance
        const regRes = await request(app)
            .post("/api/v1/tenants/register")
            .send({
                institutionName: `Phase58 Royal Academy ${tag}`,
                organizationCategory: "SCHOOL",
                type: "SENIOR_HIGH",
                country: "Ghana",
                region: "Greater Accra",
                city: "Accra",
                estimatedSize: "850 students",
                sectorProfile: { studentsCount: 850, teachersCount: 45, campusesCount: 2 },
                documentsMetadata: { uploadedCount: 5, complete: true },
                officialEmail: primaryOfficialEmail,
                officialPhone: "+233240005801",
                representativeName: "Headmaster Kwame Nkrumah",
                representativePosition: "Principal",
                representativeEmail: primaryAdminEmail,
                representativePhone: "+233240005802",
                executiveCountryOfId: "Ghana",
                biometricConsentAccepted: true,
                faceImageDataUrl: syntheticFaceDataUrl,
                livenessVerified: true,
                livenessChecks: { blinkDetected: true, headTurnDetected: true },
                otpChallengeToken,
                otpVerified: true,
                legalAcceptance: { termsAccepted: true, privacyAccepted: true, dataProcessingConsent: true },
                adminUsername: `p58.school.${tag}`,
                adminName: "Headmaster Kwame Nkrumah",
                adminEmail: primaryAdminEmail,
                adminPassword: primaryAdminPassword
            });
        expect(regRes.statusCode).toBe(201);
        primaryTenantDbId = regRes.body.data.id;

        const storedTenant = await prisma.tenant.findUnique({ where: { id: primaryTenantDbId } });
        expect(storedTenant.organizationCategory).toBe("SCHOOL");
        expect(storedTenant.gbsSystemCode).toBe("GBS_SCHOOL");
        expect(storedTenant.executiveBiometricStatus).toBe("VERIFIED_LIVENESS");
        expect(storedTenant.executiveBiometricHash).toMatch(/^[a-f0-9]{64}$/);
        expect(storedTenant.executiveBiometricCiphertext).toContain(":");
        expect(storedTenant.executiveBiometricCiphertext).not.toContain("GBS_P58_LIVE_FACE");
        expect(storedTenant.otpVerified).toBe(true);

        // Duplicate executive biometric image must be rejected with 409 DUPLICATE_EXECUTIVE_IDENTITY
        const dupRes = await request(app)
            .post("/api/v1/tenants/register")
            .send({
                institutionName: `Phase58 Duplicate Org ${tag}`,
                organizationCategory: "COMPANY",
                country: "Ghana",
                officialEmail: `dup.${tag}@example.org`,
                officialPhone: "+233240005809",
                biometricConsentAccepted: true,
                faceImageDataUrl: syntheticFaceDataUrl,
                livenessVerified: true,
                adminEmail: `dup.admin.${tag}@example.org`,
                adminPassword: primaryAdminPassword
            });
        expect(dupRes.statusCode).toBe(409);
        expect(dupRes.body.code).toBe("DUPLICATE_EXECUTIVE_IDENTITY");

        // Camera-unavailable fallback creates tenant marked ALTERNATIVE_VERIFICATION_PENDING_REVIEW
        const altRes = await request(app)
            .post("/api/v1/tenants/register")
            .send({
                institutionName: `Phase58 Alt Clinic ${tag}`,
                organizationCategory: "HOSPITAL",
                country: "Ghana",
                officialEmail: altOfficialEmail,
                officialPhone: "+233240005811",
                biometricConsentAccepted: true,
                alternativeVerificationUsed: true,
                alternativeVerificationReason: "Workstation USB webcam blocked by hospital firewall; passport scan uploaded",
                adminEmail: altAdminEmail,
                adminPassword: primaryAdminPassword
            });
        expect(altRes.statusCode).toBe(201);
        altTenantDbId = altRes.body.data.id;
        const storedAlt = await prisma.tenant.findUnique({ where: { id: altTenantDbId } });
        expect(storedAlt.executiveBiometricStatus).toBe("ALTERNATIVE_VERIFICATION_PENDING_REVIEW");

        // Pending admin cannot log in prior to Developer approval
        const preLogin = await request(app)
            .post("/api/v1/auth/login")
            .send({ email: primaryAdminEmail, password: primaryAdminPassword });
        expect([401, 403]).toContain(preLogin.statusCode);
    });

    test("4. Developer approval provisions automatic 3-Month (90-Day) Free Trial & unlocks Administrator login", async () => {
        const approveRes = await request(app)
            .post(`/api/v1/tenants/${primaryTenantDbId}/approve`)
            .set("Authorization", `Bearer ${devToken}`)
            .send({});
        expect(approveRes.statusCode).toBe(200);
        primaryHospitalId = approveRes.body.data.hospital?.id;
        expect(primaryHospitalId).toBeTruthy();

        const sub = approveRes.body.data.subscription;
        expect(sub.plan).toBe("ENTERPRISE_3M_TRIAL");
        expect(sub.status).toBe("ACTIVE_TRIAL");
        expect(sub.maxUsersLimit).toBe(50);

        const diffDays = Math.round((new Date(sub.trialEndDate).getTime() - new Date(sub.trialStartDate).getTime()) / (1000 * 60 * 60 * 24));
        expect(diffDays).toBeGreaterThanOrEqual(89);
        expect(diffDays).toBeLessThanOrEqual(91);

        const loginRes = await request(app)
            .post("/api/v1/auth/login")
            .send({ email: primaryAdminEmail, password: primaryAdminPassword });
        expect(loginRes.statusCode).toBe(200);
        primaryAdminToken = loginRes.body.data?.accessToken || loginRes.body.data?.token;
        expect(primaryAdminToken).toBeTruthy();
    });

    test("5. Day-0 expiry preserves institutional data, locks non-clinical portal (423), and preserves emergency care bypass", async () => {
        const pastStart = new Date(Date.now() - 105 * 24 * 60 * 60 * 1000);
        const pastEnd = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000); // beyond 7-day grace window

        await prisma.tenantSubscription.updateMany({
            where: { tenantId: primaryTenantDbId },
            data: { trialStartDate: pastStart, trialEndDate: pastEnd, subscriptionEndDate: pastEnd }
        });

        const sweep = await developerOps.runTrialExpirationSweep(devUser);
        expect(sweep.autoLockedCount).toBeGreaterThanOrEqual(1);

        const lockedTenant = await prisma.tenant.findUnique({ where: { id: primaryTenantDbId } });
        expect(lockedTenant.systemLocked).toBe(true);
        expect(lockedTenant.status).toBe("LOCKED");

        const expiredSub = await prisma.tenantSubscription.findFirst({
            where: { tenantId: primaryTenantDbId },
            orderBy: { createdAt: "desc" }
        });
        expect(expiredSub.status).toBe("EXPIRED_LOCKED");

        const deptModel = prisma.hospitalDepartment || prisma.department;
        if (deptModel) {
            const deptCount = await deptModel.count({ where: { hospitalId: primaryHospitalId } });
            expect(deptCount).toBeGreaterThanOrEqual(1);
        }

        const nonClinicalRes = await request(app)
            .get("/api/v1/patients")
            .set("Authorization", `Bearer ${primaryAdminToken}`)
            .set("x-tenant-id", primaryTenantDbId);
        expect(nonClinicalRes.statusCode).toBe(423);
        expect(nonClinicalRes.body.code).toBe("SYSTEM_LOCKED");
        expect(nonClinicalRes.body.data.emergencyBypassSupported).toBe(true);

        // Emergency endpoint stays accessible with audited Patient Safety Bypass
        const emergencyRes = await request(app)
            .get("/api/v1/emergency/stats")
            .set("Authorization", `Bearer ${primaryAdminToken}`)
            .set("x-tenant-id", primaryTenantDbId);
        expect(emergencyRes.statusCode).toBe(200);
        expect(emergencyRes.headers["x-tenant-emergency-access"]).toBe("ACTIVE_AUDITED");
    });

    test("6. Paid renewal cycles (4_MONTHS, 8_MONTHS, 12_MONTHS, LIFETIME) unlock access and TERMINATE lifecycle ends access", async () => {
        for (const [cycleCode, expectedPlan] of [
            ["4_MONTHS", "ENTERPRISE_4_MONTHS"],
            ["8_MONTHS", "ENTERPRISE_8_MONTHS"],
            ["12_MONTHS", "ENTERPRISE_12_MONTHS"],
            ["LIFETIME", "ENTERPRISE_LIFETIME"]
        ]) {
            const renewRes = await request(app)
                .post(`/api/v1/tenants/${primaryTenantDbId}/extend`)
                .set("Authorization", `Bearer ${devToken}`)
                .send({ plan: cycleCode, notes: `Folder 8 renewal verification ${cycleCode}` });
            expect(renewRes.statusCode).toBe(200);
            expect(renewRes.body.data.plan).toBe(expectedPlan);
            expect(renewRes.body.data.status).toBe("ACTIVE_PAID");
        }

        // Tenant is now unlocked & Hospital Admin non-clinical access works again
        const unlockedCheck = await request(app)
            .get("/api/v1/patients")
            .set("Authorization", `Bearer ${primaryAdminToken}`)
            .set("x-tenant-id", primaryTenantDbId);
        expect(unlockedCheck.statusCode).toBe(200);
        expect(unlockedCheck.headers["x-tenant-subscription-tier"]).toBe("ENTERPRISE_LIFETIME");

        // Developer TERMINATE lifecycle closes tenant permanently until explicit reactivation
        const terminateRes = await request(app)
            .post(`/api/v1/tenants/${primaryTenantDbId}/lifecycle`)
            .set("Authorization", `Bearer ${devToken}`)
            .send({ action: "TERMINATE", notes: `Phase 58 termination check ${tag}` });
        expect(terminateRes.statusCode).toBe(200);
        expect(terminateRes.body.data.status).toBe("TERMINATED");
        expect(terminateRes.body.data.systemLocked).toBe(true);
    });
});
