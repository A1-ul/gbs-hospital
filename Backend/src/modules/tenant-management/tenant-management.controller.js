"use strict";

/*
====================================================
GBS HOSPITAL MANAGEMENT SYSTEM
ENTERPRISE TENANT MANAGEMENT CONTROLLER
Developer Control Center, Live Countdown & GPS Telemetry
LOCATION: src/modules/tenant-management/tenant-management.controller.js
====================================================
*/

const tenantService = require("./tenant-management.service");
const backupAndEnvService = require("./backup-and-environment.service");
const logger = require("../../core/utils/logger");
const { rcce } = require("../../core/gbs-rcce.bootstrap");

async function getOnboardingCatalogue(_req, res, next) {
    try {
        const catalogue = tenantService.getOnboardingCatalogue();
        return res.status(200).json({ success: true, data: catalogue });
    } catch (error) {
        next(error);
    }
}

async function sendOnboardingOtp(req, res, next) {
    try {
        const result = await tenantService.sendOnboardingOtp(req.body || {});
        return res.rcceSuccess("SUCCESS", result, {
            httpStatus: 200,
            message: result.message
        });
    } catch (error) {
        next(error);
    }
}

async function verifyOnboardingOtp(req, res, next) {
    try {
        const result = await tenantService.verifyOnboardingOtp(req.body || {});
        return res.rcceSuccess("SUCCESS", result, {
            httpStatus: 200,
            message: "Executive OTP verification succeeded."
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Public Institution Registration
 * POST /api/v1/tenants/register
 */
async function registerTenant(req, res, next) {
    try {
        const result = await tenantService.registerTenant(req.body);
        try {
            await rcce.events.publish({
                eventCode: "REQUEST_SUBMITTED",
                domain: "TENANTS",
                affectedRecord: result?.tenant?.tenantCode || result?.tenantCode || result?.id,
                severity: "INFO",
                requestId: req.requestId,
                notifications: [
                    {
                        recipientRole: "DEVELOPER",
                        title: "New Hospital Tenant Awaiting Provisioning",
                        message: `${result?.tenant?.name || req.body?.name || req.body?.institutionName || "Hospital"} registered and awaits approval.`,
                        severity: "INFO"
                    }
                ]
            });
        } catch (_pubErr) {}

        return res.rcceSuccess("PENDING_APPROVAL", result, {
            httpStatus: 201,
            message: "Institution successfully registered. Pending Developer review and provisioning."
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Developer Control Center Summary Telemetry
 * GET /api/v1/tenants/console-summary
 */
async function getDeveloperConsoleSummary(req, res, next) {
    try {
        const summary = await tenantService.getDeveloperConsoleSummary();
        return res.status(200).json({
            success: true,
            data: summary
        });
    } catch (error) {
        next(error);
    }
}

/**
 * List all registered institutions
 * GET /api/v1/tenants
 */
async function getTenants(req, res, next) {
    try {
        const { status, search, page, limit } = req.query;
        const result = await tenantService.getTenants({
            status,
            search,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 20
        });

        return res.status(200).json({
            success: true,
            data: result.tenants,
            pagination: result.pagination
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Get tenant details by ID or tenantId code
 * GET /api/v1/tenants/:id
 */
async function getTenantById(req, res, next) {
    try {
        const { id } = req.params;
        const tenant = await tenantService.getTenantById(id);
        return res.status(200).json({
            success: true,
            data: tenant
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Developer Approval & Automated Provisioning
 * POST /api/v1/tenants/:id/approve
 */
async function approveAndProvisionTenant(req, res, next) {
    try {
        const { id } = req.params;
        const developerUserId = req.user.id;
        const options = req.body || {};

        const result = await tenantService.approveAndProvisionTenant(id, options, developerUserId);
        try {
            await rcce.events.publish({
                eventCode: "REQUEST_APPROVED",
                domain: "TENANTS",
                actorUserId: developerUserId,
                actorRole: req.user.role,
                tenantId: result?.tenant?.id || id,
                affectedRecord: result?.tenant?.tenantCode || id,
                severity: "INFO",
                requestId: req.requestId,
                notifications: [
                    {
                        recipientRole: "ADMIN",
                        title: "Hospital Tenant Provisioned",
                        message: `Facility ${result?.tenant?.name || id} approved and provisioned cleanly.`,
                        severity: "SUCCESS"
                    }
                ]
            });
        } catch (_pubErr) {}

        return res.rcceSuccess("REQUEST_APPROVED", result, {
            httpStatus: 200,
            message: "Institution approved and fully provisioned with automated infrastructure."
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Lock Tenant System Access
 * POST /api/v1/tenants/:id/lock
 */
async function lockTenant(req, res, next) {
    try {
        const { id } = req.params;
        const { reason } = req.body;
        const developerUserId = req.user.id;

        const result = await tenantService.lockTenant(id, reason, developerUserId);
        try {
            await rcce.events.publish({
                eventCode: "SYSTEM_LOCKED",
                domain: "TENANTS",
                actorUserId: developerUserId,
                actorRole: req.user.role,
                tenantId: id,
                affectedRecord: id,
                severity: "CRITICAL",
                requestId: req.requestId,
                notifications: [
                    {
                        recipientRole: "ADMIN",
                        title: "Facility System Locked",
                        message: `System access locked: ${reason || "Administrative security control"}.`,
                        severity: "WARNING"
                    }
                ]
            });
        } catch (_pubErr) {}

        return res.rcceSuccess("RECORD_UPDATED", result, {
            httpStatus: 200,
            message: "Tenant access has been locked."
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Unlock Tenant System Access
 * POST /api/v1/tenants/:id/unlock
 */
async function unlockTenant(req, res, next) {
    try {
        const { id } = req.params;
        const developerUserId = req.user.id;

        const result = await tenantService.unlockTenant(id, developerUserId);
        try {
            await rcce.events.publish({
                eventCode: "SYSTEM_UNLOCKED",
                domain: "TENANTS",
                actorUserId: developerUserId,
                actorRole: req.user.role,
                tenantId: id,
                affectedRecord: id,
                severity: "INFO",
                requestId: req.requestId,
                notifications: [
                    {
                        recipientRole: "ADMIN",
                        title: "Facility System Unlocked",
                        message: "System access has been restored and unlocked.",
                        severity: "SUCCESS"
                    }
                ]
            });
        } catch (_pubErr) {}

        return res.rcceSuccess("RECORD_UPDATED", result, {
            httpStatus: 200,
            message: "Tenant access has been unlocked and restored."
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Extend Subscription License & Recalculate Countdown
 * POST /api/v1/tenants/:id/extend
 */
async function extendSubscription(req, res, next) {
    try {
        const { id } = req.params;
        const developerUserId = req.user.id;
        const options = req.body || {};

        const result = await tenantService.extendSubscription(id, options, developerUserId);
        return res.status(200).json({
            success: true,
            message: "Subscription successfully extended.",
            data: result
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Live Facility GPS Locations for Developer Map
 * GET /api/v1/tenants/tracking/live-locations
 */
async function getLiveTenantLocations(req, res, next) {
    try {
        const locations = await tenantService.getLiveTenantLocations();
        return res.status(200).json({
            success: true,
            count: locations.length,
            data: locations
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Record Tenant Device / Server Location Ping
 * POST /api/v1/tenants/:id/location-ping
 */
async function recordLocationPing(req, res, next) {
    try {
        const { id } = req.params;
        const ipAddress = req.ip || req.connection.remoteAddress;
        const pingData = { ...req.body, ipAddress };

        const ping = await tenantService.recordLocationPing(id, pingData);
        return res.status(201).json({
            success: true,
            data: ping
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Developer to Tenant Direct Message
 * POST /api/v1/tenants/messages
 */
async function sendMessage(req, res, next) {
    try {
        const { tenantId, title, message, content, priority } = req.body;
        const senderId = req.user.id;

        const result = await tenantService.sendMessageToTenant(
            {
                tenantIdentifier: tenantId,
                title: title || "Developer Notification",
                message: message || content || "",
                priority: priority || "NORMAL"
            },
            senderId
        );

        return res.status(201).json({
            success: true,
            data: result
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Get Messages for a Tenant
 * GET /api/v1/tenants/:id/messages
 */
async function getMessages(req, res, next) {
    try {
        const { id } = req.params;
        const messages = await tenantService.getTenantMessages(id);
        return res.status(200).json({
            success: true,
            count: messages.length,
            data: messages
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Initiate Developer Video Call Session
 * POST /api/v1/tenants/video-call/initiate
 */
async function initiateVideoCall(req, res, next) {
    try {
        const { tenantId, channelName } = req.body;
        const developerUserId = req.user.id;

        const session = await tenantService.initiateVideoCall(tenantId, developerUserId, channelName);
        return res.status(200).json({
            success: true,
            data: session
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Update Tenant Lifecycle Status (Reject, Request Verification, Activate, Suspend, Archive, Restore)
 * POST /api/v1/tenants/:id/lifecycle
 */
async function updateTenantLifecycleStatus(req, res, next) {
    try {
        const { id } = req.params;
        const developerUserId = req.user.id;
        const result = await tenantService.updateTenantLifecycleStatus(id, req.body || {}, developerUserId);
        return res.status(200).json({
            success: true,
            message: result.message,
            data: result
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Get Environment & Data Source Identification Report
 * GET /api/v1/tenants/developer/environment-status
 */
async function getEnvironmentAndDataIdentification(req, res, next) {
    try {
        const report = await backupAndEnvService.getEnvironmentAndDataIdentification();
        return res.status(200).json({
            success: true,
            data: report
        });
    } catch (error) {
        next(error);
    }
}

/**
 * List All Database Backups
 * GET /api/v1/tenants/developer/backups
 */
async function listDatabaseBackups(req, res, next) {
    try {
        const backups = await backupAndEnvService.listDatabaseBackups();
        return res.status(200).json({
            success: true,
            count: backups.length,
            data: backups
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Create & Verify a Full Database Backup
 * POST /api/v1/tenants/developer/backups/create
 */
async function createDatabaseBackup(req, res, next) {
    try {
        const developerUserId = req.user?.id || null;
        const backup = await backupAndEnvService.createDatabaseBackup(req.body || {}, developerUserId);
        return res.status(201).json({
            success: true,
            message: `Database backup ${backup.filename} created and SHA-256 verified.`,
            data: backup
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Verify a Database Backup File
 * POST /api/v1/tenants/developer/backups/:filename/verify
 */
async function verifyDatabaseBackup(req, res, next) {
    try {
        const { filename } = req.params;
        const result = await backupAndEnvService.verifyDatabaseBackup(filename);
        return res.status(200).json({
            success: true,
            data: result
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Restore a Verified Database Backup File
 * POST /api/v1/tenants/developer/backups/:filename/restore
 */
async function restoreDatabaseBackup(req, res, next) {
    try {
        const { filename } = req.params;
        const developerUserId = req.user?.id || null;
        const result = await backupAndEnvService.restoreDatabaseBackup(filename, developerUserId);
        return res.status(200).json({
            success: true,
            message: `Backup ${filename} verified and restored successfully.`,
            data: result
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Purge Development/Test Data Only (Protected by Automatic Pre-Purge Backup)
 * POST /api/v1/tenants/developer/purge-test-data
 */
async function purgeDevelopmentTestData(req, res, next) {
    try {
        const developerUserId = req.user?.id || null;
        const result = await backupAndEnvService.purgeDevelopmentTestData(req.body || {}, developerUserId);
        return res.status(200).json({
            success: true,
            message: `Pre-purge backup ${result.backupCreated.filename} verified. Purged ${result.totalDeletedRecords} test/demo records.`,
            data: result
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Verify Tenant Email & Phone Onboarding Stage
 * POST /api/v1/tenants/:id/verify-contact
 */
async function verifyTenantContact(req, res, next) {
    try {
        const { id } = req.params;
        const developerUserId = req.user.id;
        const result = await tenantService.verifyTenantContact(id, req.body || {}, developerUserId);
        return res.rcceSuccess("RECORD_UPDATED", result, {
            httpStatus: 200,
            message: result.message
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Reset Tenant Administrator Password & Active Sessions
 * POST /api/v1/tenants/:id/reset-admin
 */
async function resetTenantAdministrator(req, res, next) {
    try {
        const { id } = req.params;
        const developerUserId = req.user.id;
        const result = await tenantService.resetTenantAdministrator(id, req.body || {}, developerUserId);
        return res.rcceSuccess("RECORD_UPDATED", result, {
            httpStatus: 200,
            message: result.message
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Reset Tenant Subscription to Fresh Cycle
 * POST /api/v1/tenants/:id/reset-subscription
 */
async function resetTenantSubscription(req, res, next) {
    try {
        const { id } = req.params;
        const developerUserId = req.user.id;
        const result = await tenantService.resetTenantSubscription(id, req.body || {}, developerUserId);
        return res.rcceSuccess("RECORD_UPDATED", result, {
            httpStatus: 200,
            message: result.message
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Get Tenant Usage, Storage & Health Telemetry
 * GET /api/v1/tenants/:id/usage
 */
async function getTenantUsageAndStorage(req, res, next) {
    try {
        const { id } = req.params;
        const result = await tenantService.getTenantUsageAndStorage(id);
        return res.status(200).json({
            success: true,
            data: result
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Enterprise Tenant Analytics Center
 * GET /api/v1/tenants/analytics/summary
 */
async function getTenantAnalyticsCenter(req, res, next) {
    try {
        const result = await tenantService.getTenantAnalyticsCenter();
        return res.status(200).json({
            success: true,
            data: result
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getOnboardingCatalogue,
    sendOnboardingOtp,
    verifyOnboardingOtp,
    registerTenant,
    getDeveloperConsoleSummary,
    getTenants,
    getTenantById,
    approveAndProvisionTenant,
    lockTenant,
    unlockTenant,
    extendSubscription,
    getLiveTenantLocations,
    recordLocationPing,
    sendMessage,
    getMessages,
    initiateVideoCall,
    updateTenantLifecycleStatus,
    verifyTenantContact,
    resetTenantAdministrator,
    resetTenantSubscription,
    getTenantUsageAndStorage,
    getTenantAnalyticsCenter,
    getEnvironmentAndDataIdentification,
    listDatabaseBackups,
    createDatabaseBackup,
    verifyDatabaseBackup,
    restoreDatabaseBackup,
    purgeDevelopmentTestData
};
