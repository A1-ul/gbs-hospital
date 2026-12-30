"use strict";

/*
====================================================
GBS HOSPITAL MANAGEMENT SYSTEM
MIGRATION SERVICE MODULE - ROUTER
Phase 20 Production Hardened - CommonJS Only
LOCATION: src/modules/migration/routes/migration.routes.js
====================================================
*/

const express = require("express");
const router = express.Router();
const controller = require("../controllers/migration.controller");
const authMiddleware = require("../../../core/middleware/auth.middleware");
const authorizeRoles = require("../../../core/security/role.middleware");
const { ROLES } = require("../../../config/roles");

// Least-privilege institutional & Developer Migration Administrators (Folder 4 Page 1 & Phase 6)
const MIGRATION_ROLES = [
    ROLES.DEVELOPER,
    ROLES.ADMINISTRATOR,
    ROLES.HOSPITAL_DIRECTOR
];

router.use(authMiddleware);
router.use(authorizeRoles(...MIGRATION_ROLES));

// Catalogs, Document Scanner, Queue Status & Real-time Telemetry
router.get("/catalogs", controller.getCatalogs);
router.get("/products", controller.getCatalogs);
router.post("/scan-document", controller.scanDocument);
router.get("/stats", controller.getTelemetry);
router.get("/telemetry", controller.getTelemetry);
router.get("/queue/status", controller.getQueueStatus);

// Migration Jobs Lifecycle
router.post("/jobs", controller.initializeJob);
router.get("/jobs", controller.getJobs);
router.get("/jobs/:jobId", controller.getJobById);
router.get("/jobs/:jobId/profile", controller.profileJob);
router.post("/jobs/:jobId/profile", controller.profileJob);
router.get("/jobs/:jobId/report", controller.downloadVerificationReport);
router.post("/jobs/:jobId/mapping", controller.applyMapping);
router.post("/jobs/:jobId/role-mapping", controller.mapRoles);
router.post("/jobs/:jobId/integrity-check", controller.checkIntegrity);
router.post("/jobs/:jobId/test-migration", controller.runTestMigration);
router.post("/jobs/:jobId/backup-checkpoint", controller.createBackupCheckpoint);
router.post("/jobs/:jobId/approve", controller.approveJob);
router.post("/jobs/:jobId/enqueue", controller.enqueueApprovedJob);
router.post("/jobs/:jobId/execute", controller.executeImport);
router.post("/jobs/:jobId/resume", controller.resumeJob);
router.post("/jobs/:jobId/reconcile", controller.reconcileJob);
router.post("/jobs/:jobId/cutover", controller.cutoverJob);
router.post("/jobs/:jobId/issues", controller.addIssue);
router.patch("/jobs/:jobId/issues/:issueId", controller.updateIssue);
router.get("/jobs/:jobId/certificate", controller.getCertificate);
router.post("/jobs/:jobId/rollback", controller.rollbackJob);

// Reusable Mapping Templates
router.post("/templates", controller.saveTemplate);
router.get("/templates", controller.getTemplates);

module.exports = router;
