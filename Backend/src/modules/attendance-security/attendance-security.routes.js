"use strict";

/*
================================================================================
GBS HOSPITAL MANAGEMENT SYSTEM
UNIVERSAL GEOLOCATION & CAMERA ATTENDANCE SECURITY ROUTES (CommonJS Only)
LOCATION: Backend/src/modules/attendance-security/attendance-security.routes.js
================================================================================
*/

const express = require("express");
const router = express.Router();
const controller = require("./attendance-security.controller");
const authMiddleware = require("../../core/middleware/auth.middleware");
const authorizeRoles = require("../../core/security/role.middleware");
const { ROLES, STAFF_ROLES } = require("../../config/roles");

const ATTENDANCE_ADMIN_ROLES = [
    ROLES.ADMINISTRATOR,
    ROLES.HOSPITAL_DIRECTOR,
    ROLES.HR_MANAGER,
    ROLES.DEVELOPER
];

router.use(authMiddleware);

// ============================================================================
// STAFF ATTENDANCE WORKFLOWS (ALL AUTHENTICATED HOSPITAL STAFF)
// ============================================================================
router.get("/my-status", authorizeRoles(...STAFF_ROLES), controller.getMyStatus);
router.post("/authorize-capture", authorizeRoles(...STAFF_ROLES), controller.authorizeCapture);
router.post("/clock-in", authorizeRoles(...STAFF_ROLES), controller.submitClockIn);
router.post("/clock-out", authorizeRoles(...STAFF_ROLES), controller.submitClockOut);
router.post("/bypass", authorizeRoles(...STAFF_ROLES), controller.recordBypass);
router.post("/offline-queue", authorizeRoles(...STAFF_ROLES), controller.submitOfflinePending);
router.post("/exceptions", authorizeRoles(...STAFF_ROLES), controller.submitException);
router.get("/exceptions/mine", authorizeRoles(...STAFF_ROLES), controller.getMyExceptions);

// ============================================================================
// ORGANIZATION LOCATION, POLICY, ASSIGNMENTS & SECURITY MONITORING (ADMIN / HR)
// ============================================================================
router.get("/summary", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.getSummary);
router.get("/register", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.getAdminRegister);
router.get("/reports", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.getReports);
router.patch("/records/:id/correct", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.correctRecord);
router.post("/missed-clock-out/run", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.runMissedClockOutJob);

router.get("/locations", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.listLocations);
router.post("/locations", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.createLocation);
router.patch("/locations/:id", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.updateLocation);

router.get("/policy", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.getPolicy);
router.put("/policy", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.updatePolicy);

router.get("/assignments", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.listAssignments);
router.post("/assignments", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.createAssignment);
router.delete("/assignments/:id", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.deleteAssignment);

router.get("/security-events", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.listSecurityEvents);
router.get("/verifications", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.listVerifications);

router.get("/exceptions", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.listExceptions);
router.patch("/exceptions/:id/review", authorizeRoles(...ATTENDANCE_ADMIN_ROLES), controller.reviewException);

module.exports = router;
