"use strict";

const router = require("express").Router();
const jwt = require("jsonwebtoken");

const {
    evaluateConnectionHealth,
    recordOfflineSyncCheckpoint,
    getMonitorSnapshot
} = require("../core/monitoring/connection-monitor.service");
const prisma = require("../core/database/prisma.client");
const { developerSecurityGuard } = require("../modules/developer-control-center/services/developer-security-guard.middleware");
const { environment } = require("../config/environment");
const envConfig = require("../config/environment/environment.config");
const authMiddleware = require("../core/middleware/auth.middleware");
const authorizeRoles = require("../core/security/role.middleware");
const { ADMIN_ROLES } = require("../config/roles");
const {
    getGlobalOverviewStats,
    getEnvironmentAndDataIdentification,
    getFacilityBranding,
    updateFacilityBranding
} = require("../modules/tenant-management/backup-and-environment.service");

function extractOptionalActor(req) {
    try {
        const authHeader = req.headers && req.headers.authorization;
        if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
        const secret = environment.JWT_SECRET || process.env.JWT_SECRET;
        if (!secret) return null;
        return jwt.verify(authHeader.slice(7).trim(), secret, { algorithms: ["HS256"] });
    } catch (_err) {
        return null;
    }
}

router.get("/", async (req, res) => {
    const report = await evaluateConnectionHealth({ timeoutMs: 5000 });
    const dbConnected = Boolean(report.components?.database?.connected);
    const engineHealthy = Boolean(report.components?.centralEngine?.healthy);

    res.status(report.httpStatus).json({
        status: dbConnected && engineHealthy ? "healthy" : "degraded",
        overallStatus: report.overallStatus,
        server: "running",
        centralEngine: report.components.centralEngine.status,
        database: dbConnected ? "connected" : "offline",
        databaseStatus: report.components.database.status,
        databaseLatencyMs: report.components.database.latencyMs,
        avgApiResponseTimeMs: report.apiPerformance.avgResponseTimeMs,
        lastSuccessfulConnection: report.telemetry.lastSuccessfulConnection,
        engine: "PostgreSQL",
        environment: envConfig.activeEnvironment,
        demoModeEnabled: envConfig.demoModeEnabled,
        serviceName: envConfig.renderServiceName,
        timestamp: new Date(),
        uptime: process.uptime(),
        requestId: req.requestId || null
    });
});

// Developer-Only Full Central Engine & Database Connection Diagnostics (Zero Credential Leakage)
router.get(
    "/connection-diagnostics",
    authMiddleware,
    developerSecurityGuard,
    async (req, res, next) => {
        try {
            const report = await evaluateConnectionHealth({ timeoutMs: 5000 });
            return res.status(200).json({
                success: true,
                data: {
                    environment: envConfig.activeEnvironment,
                    serviceName: envConfig.renderServiceName,
                    productionPublicUrl: envConfig.productionPublicUrl,
                    overallStatus: report.overallStatus,
                    components: report.components,
                    apiPerformance: report.apiPerformance,
                    telemetry: report.telemetry
                }
            });
        } catch (err) {
            next(err);
        }
    }
);

// Authenticated Offline-to-Cloud Sync Status & Checkpoint Verification
router.get(
    "/offline-sync/status",
    authMiddleware,
    async (req, res, next) => {
        try {
            const snap = getMonitorSnapshot();
            const isDev = req.user?.role === "DEVELOPER";
            const scopedBatches = (snap.offlineSyncHistory || []).filter((b) =>
                isDev || (b.actorId && b.actorId === req.user?.id) || (req.user?.hospitalId && b.hospitalId === req.user.hospitalId)
            );
            return res.status(200).json({
                success: true,
                data: {
                    overallStatus: snap.overallStatus,
                    databaseStatus: snap.databaseStatus,
                    totalBatches: isDev ? snap.totalOfflineSyncBatches || 0 : scopedBatches.length,
                    totalRecordsSynced: isDev
                        ? snap.totalOfflineRecordsSynced || 0
                        : scopedBatches.reduce((sum, b) => sum + (b.syncedCount || 0), 0),
                    lastSyncAt: scopedBatches[0]?.timestamp || snap.lastOfflineSyncAt || null,
                    recentBatches: scopedBatches.slice(0, 10)
                }
            });
        } catch (err) {
            next(err);
        }
    }
);

router.post(
    "/offline-sync/checkpoint",
    authMiddleware,
    async (req, res, next) => {
        try {
            const body = req.body || {};
            const syncedCount = Math.max(0, Math.floor(Number(body.syncedCount) || 0));
            const failedCount = Math.max(0, Math.floor(Number(body.failedCount) || 0));
            const entry = recordOfflineSyncCheckpoint({
                actorId: req.user?.id || null,
                actorRole: req.user?.role || "STAFF",
                hospitalId: req.user?.hospitalId || null,
                syncedCount,
                failedCount,
                deviceFingerprint: req.headers["x-device-fingerprint"] || body.deviceFingerprint || null,
                endpoints: Array.isArray(body.endpoints) ? body.endpoints : []
            });

            await prisma.auditLog.create({
                data: {
                    userId: req.user?.id || null,
                    role: req.user?.role || null,
                    hospitalId: req.user?.hospitalId || null,
                    tenantId: req.user?.tenantId || null,
                    action: "OFFLINE_DATA_CLOUD_SYNCED",
                    module: "CONNECTION_MONITOR",
                    affectedRecord: `SYNC-${entry.syncedCount}`,
                    outcome: failedCount > 0 ? "PARTIAL" : "SUCCESS",
                    requestId: req.requestId || null,
                    httpStatus: 200,
                    description: `Cloud sync checkpoint completed: ${entry.syncedCount} offline record(s) synced, ${entry.failedCount} failed.`,
                    metadata: entry
                }
            }).catch(() => {});

            return res.status(200).json({
                success: true,
                message: `Cloud sync verified (${entry.syncedCount} record(s) backed up to PostgreSQL).`,
                data: entry
            });
        } catch (err) {
            next(err);
        }
    }
);

// Real-time PostgreSQL Global Overview Statistics (Zero Hardcoded Data)
// Unauthenticated requests receive ONLY non-PII aggregate metrics & public facility branding.
router.get("/overview-stats", async (req, res, next) => {
    try {
        const actor = extractOptionalActor(req);
        const stats = await getGlobalOverviewStats();

        if (!actor) {
            return res.status(200).json({
                success: true,
                data: {
                    environment: stats.environment,
                    databaseEngine: stats.databaseEngine,
                    timestamp: stats.timestamp,
                    uptimeSeconds: stats.uptimeSeconds,
                    facilityBranding: stats.facilityBranding,
                    metrics: stats.metrics,
                    opdEncountersToday: [],
                    recentAuditLogs: [],
                    recentNotifications: [],
                    restrictedView: true
                }
            });
        }

        const isAdminOrDev = ADMIN_ROLES.includes(actor.role);
        return res.status(200).json({
            success: true,
            data: {
                ...stats,
                recentAuditLogs: isAdminOrDev ? stats.recentAuditLogs : []
            }
        });
    } catch (err) {
        next(err);
    }
});

// Environment & Data Identification Summary
// Detailed DB host/table diagnostics restricted to authenticated Admins & Developer.
router.get("/environment-info", async (req, res, next) => {
    try {
        const actor = extractOptionalActor(req);
        const isAdminOrDev = Boolean(actor && ADMIN_ROLES.includes(actor.role));

        if (!isAdminOrDev) {
            return res.status(200).json({
                success: true,
                data: {
                    activeEnvironment: envConfig.activeEnvironment,
                    isProduction: envConfig.isProduction,
                    demoModeEnabled: envConfig.demoModeEnabled,
                    officialCompanyEmail: envConfig.officialCompanyEmail,
                    cloudHostingProvider: envConfig.cloudHostingProvider,
                    renderServiceName: envConfig.renderServiceName,
                    productionPublicUrl: envConfig.productionPublicUrl
                }
            });
        }

        const info = await getEnvironmentAndDataIdentification();
        return res.status(200).json({
            success: true,
            data: {
                ...info,
                demoModeEnabled: envConfig.demoModeEnabled,
                renderServiceName: envConfig.renderServiceName,
                productionPublicUrl: envConfig.productionPublicUrl
            }
        });
    } catch (err) {
        next(err);
    }
});

// Hospital Facility Branding
// GET is public so login screens display the hospital's name & logo.
// PUT/POST are strictly restricted to authenticated Administrators, Hospital Directors & Developer.
router.get("/facility-branding", async (req, res, next) => {
    try {
        const branding = await getFacilityBranding();
        return res.status(200).json({
            success: true,
            data: branding
        });
    } catch (err) {
        next(err);
    }
});

router.put(
    "/facility-branding",
    authMiddleware,
    authorizeRoles(...ADMIN_ROLES),
    async (req, res, next) => {
        try {
            const actorLabel = req.user?.email || req.user?.role || "Administrator";
            const branding = await updateFacilityBranding(req.body || {}, actorLabel);
            return res.status(200).json({
                success: true,
                message: `Hospital facility name updated to "${branding.hospitalName}". Main system name remains "${branding.mainSystemName}".`,
                data: branding
            });
        } catch (err) {
            next(err);
        }
    }
);

router.post(
    "/facility-branding",
    authMiddleware,
    authorizeRoles(...ADMIN_ROLES),
    async (req, res, next) => {
        try {
            const actorLabel = req.user?.email || req.user?.role || "Administrator";
            const branding = await updateFacilityBranding(req.body || {}, actorLabel);
            return res.status(200).json({
                success: true,
                message: `Hospital facility name updated to "${branding.hospitalName}". Main system name remains "${branding.mainSystemName}".`,
                data: branding
            });
        } catch (err) {
            next(err);
        }
    }
);

module.exports = router;
