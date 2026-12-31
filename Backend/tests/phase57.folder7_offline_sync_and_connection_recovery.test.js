"use strict";

/*
================================================================================
PHASE 57: FOLDER 7 — OFFLINE DIAGNOSE CENTRAL ENGINE, CONNECTION RECOVERY
& CLOUD SYNC CHECKPOINT VERIFICATION
================================================================================
*/

const jwt = require("jsonwebtoken");
const request = require("supertest");

const app = require("../src/app");
const prisma = require("../src/core/database/prisma.client");
const { environment } = require("../src/config/environment");
const monitor = require("../src/core/monitoring/connection-monitor.service");

describe("Phase 57: Offline Diagnose Central Engine, Connection Recovery & Cloud Sync", () => {
    let devUser;
    let adminUser;
    let devToken;
    let adminToken;
    let hospitalA;

    beforeAll(async () => {
        [devUser, adminUser] = await Promise.all([
            prisma.user.findFirst({ where: { email: "gabosei48@gmail.com" } }),
            prisma.user.findFirst({ where: { role: { name: "ADMINISTRATOR" } } })
        ]);

        const jwtSecret = environment.JWT_SECRET || process.env.JWT_SECRET;
        if (!devUser || !adminUser || !jwtSecret) {
            throw new Error("Seeded Developer/Admin users and JWT_SECRET are required for Phase 57.");
        }

        const suffix = String(Date.now()).slice(-6);
        hospitalA = await prisma.hospital.create({
            data: {
                name: `Phase57 Hospital ${suffix}`,
                code: `P57-${suffix}`,
                country: "Ghana",
                city: "Accra"
            }
        });

        devToken = jwt.sign(
            { id: devUser.id, email: devUser.email, role: "DEVELOPER" },
            jwtSecret,
            { algorithm: "HS256", expiresIn: "1h" }
        );
        adminToken = jwt.sign(
            { id: adminUser.id, email: adminUser.email, role: "ADMINISTRATOR", hospitalId: hospitalA.id },
            jwtSecret,
            { algorithm: "HS256", expiresIn: "1h" }
        );
    }, 30000);

    afterAll(async () => {
        if (hospitalA) {
            await prisma.auditLog.deleteMany({ where: { hospitalId: hospitalA.id, module: "CONNECTION_MONITOR" } }).catch(() => {});
            await prisma.hospital.deleteMany({ where: { id: hospitalA.id } }).catch(() => {});
        }
    });

    test("1. sanitizeErrorReason strictly redacts DB URLs, passwords, Bearer tokens, and secret keys", () => {
        const raw =
            "postgresql://gbs_admin:SuperSecret99@ep-test.neon.tech/neondb Authorization: Bearer eyJhbGciOi.token.sig password=TopSecret sk_live_1234567890abcdef";
        const clean = monitor.sanitizeErrorReason(raw);
        expect(clean).not.toContain("SuperSecret99");
        expect(clean).not.toContain("eyJhbGciOi");
        expect(clean).not.toContain("TopSecret");
        expect(clean).not.toContain("sk_live_1234567890abcdef");
        expect(clean).toContain("[REDACTED]");
    });

    test("2. Connection monitor records failure then increments totalRecoveries upon restoration", async () => {
        const beforeSnap = monitor.getMonitorSnapshot();
        const prevRecoveries = beforeSnap.totalRecoveries || 0;

        monitor.recordConnectionError("DATABASE", "Simulated network blip postgresql://user:pass@host/db");
        const stateObj = monitor.getMonitorSnapshot();
        expect(stateObj.lastFailureReason).not.toContain("pass");
        expect(stateObj.recentConnectionErrors.length).toBeGreaterThanOrEqual(1);

        // Simulate prior consecutive failure before live healthy check restores it
        global.__GBS_HOSPITAL_CONNECTION_MONITOR__.consecutiveFailures = 1;
        global.__GBS_HOSPITAL_CONNECTION_MONITOR__.overallStatus = "DEGRADED";

        const recovered = await monitor.evaluateConnectionHealth({ timeoutMs: 5000 });
        expect(recovered.overallStatus).toBe("ONLINE");
        expect(recovered.components.centralEngine.healthy).toBe(true);
        expect(recovered.components.database.connected).toBe(true);
        expect(recovered.telemetry.totalRecoveries).toBeGreaterThanOrEqual(prevRecoveries + 1);
    });

    test("3. Offline-to-cloud sync routes require authentication, persist AuditLog checkpoints & feed Developer diagnostics", async () => {
        const unauthStatus = await request(app).get("/api/v1/health/offline-sync/status");
        expect(unauthStatus.statusCode).toBe(401);

        const unauthCheckpoint = await request(app)
            .post("/api/v1/health/offline-sync/checkpoint")
            .send({ syncedCount: 3 });
        expect(unauthCheckpoint.statusCode).toBe(401);

        const cpRes = await request(app)
            .post("/api/v1/health/offline-sync/checkpoint")
            .set("Authorization", `Bearer ${adminToken}`)
            .set("X-Device-Fingerprint", "gbs-dev-phase57-device")
            .send({
                syncedCount: 4,
                failedCount: 0,
                endpoints: ["POST /patients", "PATCH /clinical/vitals"]
            });
        expect(cpRes.statusCode).toBe(200);
        expect(cpRes.body.data.syncedCount).toBe(4);
        expect(cpRes.body.data.hospitalId).toBe(hospitalA.id);

        const statusRes = await request(app)
            .get("/api/v1/health/offline-sync/status")
            .set("Authorization", `Bearer ${adminToken}`);
        expect(statusRes.statusCode).toBe(200);
        expect(statusRes.body.data.totalRecordsSynced).toBeGreaterThanOrEqual(4);

        const devDiag = await request(app)
            .get("/api/v1/health/connection-diagnostics")
            .set("Authorization", `Bearer ${devToken}`);
        expect(devDiag.statusCode).toBe(200);
        expect(devDiag.body.data.telemetry.offlineSync.totalRecordsSynced).toBeGreaterThanOrEqual(4);
        expect(devDiag.body.data.telemetry.offlineSync.totalBatches).toBeGreaterThanOrEqual(1);

        const auditEntry = await prisma.auditLog.findFirst({
            where: { hospitalId: hospitalA.id, action: "OFFLINE_DATA_CLOUD_SYNCED" },
            orderBy: { createdAt: "desc" }
        });
        expect(auditEntry).toBeTruthy();
        expect(auditEntry.affectedRecord).toBe("SYNC-4");
    });
});
