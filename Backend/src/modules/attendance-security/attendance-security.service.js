"use strict";

/*
================================================================================
GBS HOSPITAL MANAGEMENT SYSTEM
UNIVERSAL GEOLOCATION & CAMERA ATTENDANCE SECURITY SERVICE (CommonJS Only)
Backed by reusable enterprise-framework/gbs-attendance-security + PostgreSQL 16.
THE NON-NEGOTIABLE RULE:
  NO VERIFIED AUTHORIZED LOCATION -> NO CAMERA AUTHORIZATION TOKEN
  NO CAMERA AUTHORIZATION TOKEN   -> NO OFFICIAL CAMERA PICTURE PROOF
  NO INDEPENDENT BACKEND CHECK    -> NO VERIFIED CLOCK-IN OR CLOCK-OUT
LOCATION: Backend/src/modules/attendance-security/attendance-security.service.js
================================================================================
*/

const path = require("path");
const crypto = require("crypto");
const prisma = require("../../core/database/prisma.client");
const { ensureDefaultHospitalId } = require("../../core/database/hospital-resolver");
const AppError = require("../../core/errors/app.error");
const logger = require("../../core/utils/logger");

const attendanceEngine = require(path.resolve(
    __dirname,
    "../../../../enterprise-framework/gbs-attendance-security"
));

const {
    ATTENDANCE_FAILURE_MESSAGES,
    isValidCoordinatePair,
    validateLocationFreshnessAndAccuracy,
    evaluateGeofenceAccess,
    analyzeLocationIntegrity,
    generateOpaqueCaptureToken,
    hashCaptureToken,
    validateAndHashCameraProof,
    CANONICAL_ATTENDANCE_STATUSES,
    CANONICAL_STATUS_SET,
    OUTSIDE_WORKPLACE_EXACT_MESSAGE,
    parseHHMM,
    isValidHHMM,
    evaluateClockInPunctuality,
    evaluateClockOutReminder,
    isMissedClockOutPastGrace,
    computeDutyDuration,
    computeDutyDurationFromHHMM,
    createEmptyStatusCounts
} = attendanceEngine;

const VALID_ACTIONS = new Set(["CLOCK_IN", "CLOCK_OUT"]);
const VALID_EXCEPTION_CATEGORIES = new Set([
    "GPS_SIGNAL_FAILURE",
    "DEVICE_MALFUNCTION",
    "CAMERA_MALFUNCTION",
    "INTERNET_INTERRUPTION",
    "EMERGENCY_OFFSITE_DUTY",
    "AUTHORIZED_OFFSITE",
    "APPROVED_REMOTE_WORK"
]);

function getUtcDayRange(date = new Date()) {
    const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));
    const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999));
    return { start, end };
}

function formatTimeHHMM(date = new Date()) {
    return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

async function resolveScopeHospital(explicitHospitalId) {
    const hospitalId = await ensureDefaultHospitalId(explicitHospitalId);
    const [tenant, hospital] = await Promise.all([
        prisma.tenant.findFirst({
            where: { hospitalId },
            select: { id: true, tenantId: true, name: true }
        }),
        prisma.hospital.findUnique({
            where: { id: hospitalId },
            select: { id: true, name: true, code: true }
        })
    ]);
    return {
        hospitalId,
        hospitalName: hospital?.name || tenant?.name || "GBS Hospital Institution",
        tenantId: tenant ? tenant.id : null
    };
}

async function notifyAttendanceAdmins({
    tenantId = null,
    eventType,
    title,
    message,
    severity = "WARNING",
    affectedRecord = null,
    metadata = null
}) {
    const adminRoles = ["ADMINISTRATOR", "HR_MANAGER", "HOSPITAL_DIRECTOR"];
    try {
        await prisma.systemNotification.createMany({
            data: adminRoles.map((recipientRole) => ({
                eventType,
                recipientRole,
                tenantId,
                title,
                message,
                severity,
                channel: "IN_APP",
                deliveryStatus: "DELIVERED",
                actionUrl: "/module/HR",
                affectedRecord: affectedRecord || null,
                metadata: metadata || undefined
            }))
        });
    } catch (err) {
        logger.warn({ message: "Attendance admin notification warning", error: err.message });
    }
}

async function notifyStaffUser({
    userId,
    tenantId = null,
    eventType,
    title,
    message,
    severity = "INFO",
    affectedRecord = null,
    metadata = null
}) {
    if (!userId) return;
    try {
        await prisma.systemNotification.create({
            data: {
                eventType,
                recipientUserId: userId,
                tenantId,
                title,
                message,
                severity,
                channel: "IN_APP",
                deliveryStatus: "DELIVERED",
                actionUrl: "/module/HR",
                affectedRecord: affectedRecord || null,
                metadata: metadata || undefined
            }
        });
    } catch (err) {
        logger.warn({ message: "Attendance staff notification warning", error: err.message });
    }
}

function formatActorName(actor) {
    if (!actor) return "Authenticated Staff";
    const full = `${actor.firstName || ""} ${actor.lastName || ""}`.trim();
    return full || actor.email || actor.id;
}

async function recordSecurityEvent({
    hospitalId,
    tenantId = null,
    userId = null,
    employeeName = null,
    locationId = null,
    actionType = null,
    eventType,
    severity = "INFO",
    message,
    latitude = null,
    longitude = null,
    accuracyMeters = null,
    distanceMeters = null,
    deviceFingerprint = null,
    ipAddress = null,
    metadata = null
}) {
    try {
        return await prisma.attendanceSecurityEvent.create({
            data: {
                hospitalId,
                tenantId,
                userId,
                employeeName,
                locationId,
                actionType,
                eventType,
                severity,
                message: String(message || eventType),
                latitude: latitude !== null && latitude !== undefined && Number.isFinite(Number(latitude)) ? Number(latitude) : null,
                longitude: longitude !== null && longitude !== undefined && Number.isFinite(Number(longitude)) ? Number(longitude) : null,
                accuracyMeters: accuracyMeters !== null && accuracyMeters !== undefined && Number.isFinite(Number(accuracyMeters)) ? Number(accuracyMeters) : null,
                distanceMeters: distanceMeters !== null && distanceMeters !== undefined && Number.isFinite(Number(distanceMeters)) ? Number(distanceMeters) : null,
                deviceFingerprint: deviceFingerprint || null,
                ipAddress: ipAddress || null,
                metadata: metadata || undefined
            }
        });
    } catch (err) {
        logger.warn({ message: "AttendanceSecurityEvent log warning", error: err.message });
        return null;
    }
}

/* ============================================================================
 * 1. POLICY & LOCATION CONFIGURATION (ADMIN / HR MANAGER)
 * ========================================================================== */

async function getOrCreatePolicy(explicitHospitalId) {
    const { hospitalId, tenantId } = await resolveScopeHospital(explicitHospitalId);
    let policy = await prisma.attendancePolicyConfiguration.findUnique({
        where: { hospitalId }
    });
    if (!policy) {
        policy = await prisma.attendancePolicyConfiguration.create({
            data: {
                hospitalId,
                tenantId,
                enforceGeofence: true,
                requireAccuracyValidation: true,
                maxAccuracyMeters: 50.0,
                maxLocationAgeSeconds: 60,
                requireLiveCamera: true,
                detectMockLocations: true,
                requireSubmitTimeRecheck: true,
                tokenTtlSeconds: 120,
                allowManualOverride: true,
                allowOfflineExceptionQueue: true,
                retentionDays: 365,
                officialReportingTime: "07:30",
                officialClosingTime: "17:00",
                lateArrivalGraceMinutes: 15,
                clockOutGraceMinutes: 30,
                clockOutReminderEnabled: true,
                requirePostLoginGate: true,
                institutionTimezone: "UTC"
            }
        });
    }
    return policy;
}

async function updatePolicy(updates = {}, actor, explicitHospitalId) {
    const { hospitalId, tenantId } = await resolveScopeHospital(explicitHospitalId);
    const current = await getOrCreatePolicy(hospitalId);

    if (updates.officialReportingTime !== undefined && !isValidHHMM(updates.officialReportingTime)) {
        throw new AppError("officialReportingTime must be in 24-hour HH:MM format (e.g. 07:30).", 400, "INVALID_REPORTING_TIME");
    }
    if (updates.officialClosingTime !== undefined && !isValidHHMM(updates.officialClosingTime)) {
        throw new AppError("officialClosingTime must be in 24-hour HH:MM format (e.g. 17:00).", 400, "INVALID_CLOSING_TIME");
    }

    const nextData = {
        tenantId: tenantId || current.tenantId,
        enforceGeofence: updates.enforceGeofence !== undefined ? Boolean(updates.enforceGeofence) : current.enforceGeofence,
        requireAccuracyValidation: updates.requireAccuracyValidation !== undefined ? Boolean(updates.requireAccuracyValidation) : current.requireAccuracyValidation,
        maxAccuracyMeters: updates.maxAccuracyMeters !== undefined ? Math.max(5, Math.min(500, Number(updates.maxAccuracyMeters))) : current.maxAccuracyMeters,
        maxLocationAgeSeconds: updates.maxLocationAgeSeconds !== undefined ? Math.max(10, Math.min(300, Number(updates.maxLocationAgeSeconds))) : current.maxLocationAgeSeconds,
        requireLiveCamera: updates.requireLiveCamera !== undefined ? Boolean(updates.requireLiveCamera) : current.requireLiveCamera,
        detectMockLocations: updates.detectMockLocations !== undefined ? Boolean(updates.detectMockLocations) : current.detectMockLocations,
        requireSubmitTimeRecheck: updates.requireSubmitTimeRecheck !== undefined ? Boolean(updates.requireSubmitTimeRecheck) : current.requireSubmitTimeRecheck,
        tokenTtlSeconds: updates.tokenTtlSeconds !== undefined ? Math.max(30, Math.min(300, Number(updates.tokenTtlSeconds))) : current.tokenTtlSeconds,
        allowManualOverride: updates.allowManualOverride !== undefined ? Boolean(updates.allowManualOverride) : current.allowManualOverride,
        allowOfflineExceptionQueue: updates.allowOfflineExceptionQueue !== undefined ? Boolean(updates.allowOfflineExceptionQueue) : current.allowOfflineExceptionQueue,
        retentionDays: updates.retentionDays !== undefined ? Math.max(30, Math.min(3650, Number(updates.retentionDays))) : current.retentionDays,
        officialReportingTime: updates.officialReportingTime !== undefined ? parseHHMM(updates.officialReportingTime, "07:30").normalized : current.officialReportingTime,
        officialClosingTime: updates.officialClosingTime !== undefined ? parseHHMM(updates.officialClosingTime, "17:00").normalized : current.officialClosingTime,
        lateArrivalGraceMinutes: updates.lateArrivalGraceMinutes !== undefined ? Math.max(0, Math.min(240, Number(updates.lateArrivalGraceMinutes))) : current.lateArrivalGraceMinutes,
        clockOutGraceMinutes: updates.clockOutGraceMinutes !== undefined ? Math.max(0, Math.min(360, Number(updates.clockOutGraceMinutes))) : current.clockOutGraceMinutes,
        clockOutReminderEnabled: updates.clockOutReminderEnabled !== undefined ? Boolean(updates.clockOutReminderEnabled) : current.clockOutReminderEnabled,
        requirePostLoginGate: updates.requirePostLoginGate !== undefined ? Boolean(updates.requirePostLoginGate) : current.requirePostLoginGate,
        institutionTimezone: updates.institutionTimezone !== undefined ? String(updates.institutionTimezone || "UTC").trim().slice(0, 64) : current.institutionTimezone,
        updatedBy: formatActorName(actor)
    };

    const updated = await prisma.attendancePolicyConfiguration.update({
        where: { hospitalId },
        data: nextData
    });

    await prisma.auditLog.create({
        data: {
            userId: actor?.id || null,
            role: actor?.role || null,
            action: "ATTENDANCE_SECURITY_POLICY_UPDATED",
            module: "ATTENDANCE_SECURITY",
            description: `Updated attendance security & duty policy for hospital ${hospitalId} (reporting=${updated.officialReportingTime}, closing=${updated.officialClosingTime}, lateGrace=${updated.lateArrivalGraceMinutes}m, clockOutGrace=${updated.clockOutGraceMinutes}m, geofence=${updated.enforceGeofence}).`
        }
    });

    return updated;
}

async function listLocations(explicitHospitalId) {
    const { hospitalId } = await resolveScopeHospital(explicitHospitalId);
    return prisma.organizationAttendanceLocation.findMany({
        where: { hospitalId },
        include: {
            _count: { select: { assignments: true, captureSessions: true } }
        },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }]
    });
}

async function createLocation(payload = {}, actor, explicitHospitalId) {
    const { hospitalId, tenantId } = await resolveScopeHospital(explicitHospitalId);
    const { name, branchCode = "MAIN", address = "", latitude, longitude, radiusMeters = 100, polygonGeoJson = null, maxAccuracyMeters = 50 } = payload;

    if (!name || !String(name).trim()) {
        throw new AppError("Location name is required.", 400, "MISSING_LOCATION_NAME");
    }
    if (!isValidCoordinatePair(latitude, longitude)) {
        throw new AppError("Valid GPS latitude (-90..90) and longitude (-180..180) are required.", 400, "INVALID_COORDINATES");
    }

    const locationCode = `LOC-${new Date().getUTCFullYear()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const actorName = formatActorName(actor);
    const initialHistory = [
        {
            action: "CREATED",
            by: actorName,
            at: new Date().toISOString(),
            latitude: Number(latitude),
            longitude: Number(longitude),
            radiusMeters: Math.max(5, Number(radiusMeters || 100)),
            maxAccuracyMeters: Math.max(5, Number(maxAccuracyMeters || 50))
        }
    ];

    const created = await prisma.organizationAttendanceLocation.create({
        data: {
            locationCode,
            tenantId,
            hospitalId,
            branchCode: String(branchCode || "MAIN").trim().toUpperCase(),
            name: String(name).trim(),
            address: address ? String(address).trim() : null,
            latitude: Number(latitude),
            longitude: Number(longitude),
            radiusMeters: Math.max(5, Number(radiusMeters || 100)),
            polygonGeoJson: polygonGeoJson || undefined,
            maxAccuracyMeters: Math.max(5, Number(maxAccuracyMeters || 50)),
            status: "ACTIVE",
            configuredBy: actorName,
            modifiedBy: actorName,
            modificationHistory: initialHistory
        }
    });

    await prisma.auditLog.create({
        data: {
            userId: actor?.id || null,
            role: actor?.role || null,
            action: "ATTENDANCE_LOCATION_CREATED",
            module: "ATTENDANCE_SECURITY",
            description: `Configured attendance geofence ${created.name} (${created.locationCode}, branch=${created.branchCode}, radius=${created.radiusMeters}m).`
        }
    });

    return created;
}

async function updateLocation(locationId, payload = {}, actor, explicitHospitalId) {
    const { hospitalId } = await resolveScopeHospital(explicitHospitalId);
    const existing = await prisma.organizationAttendanceLocation.findUnique({ where: { id: locationId } });
    if (!existing) throw new AppError("Attendance location not found.", 404, "LOCATION_NOT_FOUND");
    if (existing.hospitalId !== hospitalId) {
        throw new AppError("Cross-organization location access denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }

    const nextLat = payload.latitude !== undefined ? Number(payload.latitude) : existing.latitude;
    const nextLng = payload.longitude !== undefined ? Number(payload.longitude) : existing.longitude;
    if (!isValidCoordinatePair(nextLat, nextLng)) {
        throw new AppError("Invalid GPS coordinates.", 400, "INVALID_COORDINATES");
    }

    const actorName = formatActorName(actor);
    const prevHistory = Array.isArray(existing.modificationHistory) ? existing.modificationHistory : [];
    const nextHistory = [
        ...prevHistory,
        {
            action: "UPDATED",
            by: actorName,
            at: new Date().toISOString(),
            latitude: nextLat,
            longitude: nextLng,
            radiusMeters: payload.radiusMeters !== undefined ? Math.max(5, Number(payload.radiusMeters)) : existing.radiusMeters,
            status: payload.status ? String(payload.status).toUpperCase() : existing.status
        }
    ].slice(-25);

    const updated = await prisma.organizationAttendanceLocation.update({
        where: { id: locationId },
        data: {
            name: payload.name !== undefined ? String(payload.name).trim() : existing.name,
            branchCode: payload.branchCode !== undefined ? String(payload.branchCode).trim().toUpperCase() : existing.branchCode,
            address: payload.address !== undefined ? String(payload.address).trim() : existing.address,
            latitude: nextLat,
            longitude: nextLng,
            radiusMeters: payload.radiusMeters !== undefined ? Math.max(5, Number(payload.radiusMeters)) : existing.radiusMeters,
            polygonGeoJson: payload.polygonGeoJson !== undefined ? payload.polygonGeoJson : existing.polygonGeoJson,
            maxAccuracyMeters: payload.maxAccuracyMeters !== undefined ? Math.max(5, Number(payload.maxAccuracyMeters)) : existing.maxAccuracyMeters,
            status: payload.status !== undefined ? String(payload.status).toUpperCase() : existing.status,
            modifiedBy: actorName,
            modificationHistory: nextHistory
        }
    });

    await prisma.auditLog.create({
        data: {
            userId: actor?.id || null,
            role: actor?.role || null,
            action: "ATTENDANCE_LOCATION_UPDATED",
            module: "ATTENDANCE_SECURITY",
            description: `Updated attendance location ${updated.name} (${updated.locationCode}, status=${updated.status}, radius=${updated.radiusMeters}m).`
        }
    });

    return updated;
}

/* ============================================================================
 * 2. STAFF BRANCH / LOCATION ASSIGNMENTS
 * ========================================================================== */

async function listAssignments(explicitHospitalId) {
    const { hospitalId } = await resolveScopeHospital(explicitHospitalId);
    return prisma.employeeAttendanceLocationAssignment.findMany({
        where: { hospitalId, active: true },
        include: {
            location: {
                select: { id: true, locationCode: true, name: true, branchCode: true, radiusMeters: true, status: true }
            }
        },
        orderBy: { createdAt: "desc" }
    });
}

async function assignEmployeeToLocation({ userId, locationId, isPrimary = false }, actor, explicitHospitalId) {
    const { hospitalId, tenantId } = await resolveScopeHospital(explicitHospitalId);
    if (!userId || !locationId) {
        throw new AppError("userId and locationId are required.", 400, "MISSING_REQUIRED_FIELDS");
    }

    const [user, location] = await Promise.all([
        prisma.user.findUnique({ where: { id: userId }, include: { role: true } }),
        prisma.organizationAttendanceLocation.findUnique({ where: { id: locationId } })
    ]);

    if (!user) throw new AppError("Employee user account not found.", 404, "USER_NOT_FOUND");
    if (!location) throw new AppError("Attendance location not found.", 404, "LOCATION_NOT_FOUND");
    if (location.hospitalId !== hospitalId) {
        throw new AppError("Cannot assign employee to another organization's location.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }

    const employeeName = `${user.firstName} ${user.lastName}`.trim();
    const assignment = await prisma.employeeAttendanceLocationAssignment.upsert({
        where: {
            hospitalId_userId_locationId: { hospitalId, userId, locationId }
        },
        update: {
            active: true,
            isPrimary: Boolean(isPrimary),
            employeeName,
            assignedBy: formatActorName(actor)
        },
        create: {
            tenantId,
            hospitalId,
            userId,
            employeeName,
            locationId,
            isPrimary: Boolean(isPrimary),
            active: true,
            assignedBy: formatActorName(actor)
        },
        include: {
            location: { select: { id: true, locationCode: true, name: true, branchCode: true, radiusMeters: true, status: true } }
        }
    });

    await prisma.auditLog.create({
        data: {
            userId: actor?.id || null,
            role: actor?.role || null,
            action: "ATTENDANCE_LOCATION_ASSIGNED",
            module: "ATTENDANCE_SECURITY",
            description: `Assigned ${employeeName} to attendance branch ${location.name} (${location.branchCode}).`
        }
    });

    return assignment;
}

async function removeAssignment(assignmentId, actor, explicitHospitalId) {
    const { hospitalId } = await resolveScopeHospital(explicitHospitalId);
    const existing = await prisma.employeeAttendanceLocationAssignment.findUnique({ where: { id: assignmentId } });
    if (!existing) throw new AppError("Location assignment not found.", 404, "ASSIGNMENT_NOT_FOUND");
    if (existing.hospitalId !== hospitalId) {
        throw new AppError("Cross-organization assignment modification denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }

    await prisma.employeeAttendanceLocationAssignment.delete({ where: { id: assignmentId } });
    return { deleted: true, id: assignmentId };
}

/* ============================================================================
 * 3. EMPLOYEE STATUS & ASSIGNED LOCATIONS
 * ========================================================================== */

async function resolveAuthorizedLocationsForEmployee(userId, hospitalId) {
    const [explicitAssignments, allActiveHospitalLocations] = await Promise.all([
        prisma.employeeAttendanceLocationAssignment.findMany({
            where: { hospitalId, userId, active: true },
            include: { location: true }
        }),
        prisma.organizationAttendanceLocation.findMany({
            where: { hospitalId, status: "ACTIVE" },
            orderBy: { createdAt: "asc" }
        })
    ]);

    const hasExplicitBranchRestriction = explicitAssignments.length > 0;
    const assignedActiveLocations = hasExplicitBranchRestriction
        ? explicitAssignments
              .map((a) => a.location)
              .filter((loc) => loc && loc.status === "ACTIVE")
        : allActiveHospitalLocations;

    return {
        hasExplicitBranchRestriction,
        authorizedLocations: assignedActiveLocations,
        allActiveHospitalLocations
    };
}

function resolveCanonicalStatusForRow(row) {
    if (!row) return "NOT_CLOCKED_IN";
    if (row.attendanceStatus && CANONICAL_STATUS_SET.has(row.attendanceStatus)) {
        return row.attendanceStatus;
    }
    const legacy = String(row.status || "").toUpperCase();
    if (legacy === "BYPASSED") return "BYPASSED";
    if (legacy === "MISSED_CLOCK_OUT") return "MISSED_CLOCK_OUT";
    if (legacy === "PENDING_VERIFICATION") return "PENDING_VERIFICATION";
    if (legacy === "APPROVED_CORRECTION") return "APPROVED_CORRECTION";
    if (row.clockOutTime) return "CLOCKED_OUT";
    if (legacy === "LATE") return "LATE";
    return "CLOCKED_IN";
}

async function getTodayOpenAttendance(userId) {
    const { start, end } = getUtcDayRange(new Date());
    const records = await prisma.staffAttendance.findMany({
        where: {
            staffId: userId,
            clockInDate: { gte: start, lte: end }
        },
        orderBy: { createdAt: "desc" }
    });
    const openRecord =
        records.find((r) => {
            const st = resolveCanonicalStatusForRow(r);
            return !r.clockOutTime && (st === "CLOCKED_IN" || st === "LATE");
        }) || null;
    const bypassRecord =
        records.find((r) => resolveCanonicalStatusForRow(r) === "BYPASSED" || r.hadBypassEarlierToday) || null;
    const pendingRecord =
        records.find((r) => resolveCanonicalStatusForRow(r) === "PENDING_VERIFICATION") || null;
    const missedClockOutRecord =
        records.find((r) => resolveCanonicalStatusForRow(r) === "MISSED_CLOCK_OUT") || null;
    const completedRecord =
        records.find((r) => {
            const st = resolveCanonicalStatusForRow(r);
            return st === "CLOCKED_OUT" || st === "APPROVED_CORRECTION" || Boolean(r.clockOutTime);
        }) || null;
    const latestRecord = openRecord || completedRecord || missedClockOutRecord || pendingRecord || bypassRecord || records[0] || null;
    const canonicalStatus = latestRecord ? resolveCanonicalStatusForRow(latestRecord) : "NOT_CLOCKED_IN";

    return {
        openRecord,
        bypassRecord,
        pendingRecord,
        missedClockOutRecord,
        completedRecord,
        latestRecord,
        canonicalStatus,
        todayRecords: records
    };
}

async function getMyAttendanceSecurityStatus(actor, explicitHospitalId) {
    const { hospitalId, hospitalName } = await resolveScopeHospital(explicitHospitalId);
    const [policy, locInfo, todayState, recentVerifications] = await Promise.all([
        getOrCreatePolicy(hospitalId),
        resolveAuthorizedLocationsForEmployee(actor.id, hospitalId),
        getTodayOpenAttendance(actor.id),
        prisma.attendanceVerificationRecord.findMany({
            where: { hospitalId, userId: actor.id },
            orderBy: { serverTimestamp: "desc" },
            take: 10
        })
    ]);

    const now = new Date();
    const isClockedIn = Boolean(todayState.openRecord);
    const hasCompletedShiftToday = Boolean(!isClockedIn && todayState.completedRecord);
    const bypassedToday = Boolean(todayState.bypassRecord);
    const hasPendingVerificationToday = Boolean(todayState.pendingRecord);
    const missedClockOutToday = Boolean(todayState.missedClockOutRecord);
    const clockOutReminder = evaluateClockOutReminder(now, policy, isClockedIn);
    const isExemptRole = actor?.role === "PATIENT" || actor?.role === "DEVELOPER";
    const requiresPostLoginGate = Boolean(
        !isExemptRole &&
        policy.requirePostLoginGate !== false &&
        !isClockedIn &&
        !hasCompletedShiftToday &&
        !bypassedToday &&
        !hasPendingVerificationToday &&
        !missedClockOutToday
    );

    return {
        hospitalId,
        institution: {
            id: hospitalId,
            name: hospitalName
        },
        employee: {
            id: actor.id,
            name: formatActorName(actor),
            role: actor.role
        },
        policy: {
            enforceGeofence: policy.enforceGeofence,
            requireAccuracyValidation: policy.requireAccuracyValidation,
            maxAccuracyMeters: policy.maxAccuracyMeters,
            maxLocationAgeSeconds: policy.maxLocationAgeSeconds,
            requireLiveCamera: policy.requireLiveCamera,
            requireSubmitTimeRecheck: policy.requireSubmitTimeRecheck,
            tokenTtlSeconds: policy.tokenTtlSeconds,
            allowManualOverride: policy.allowManualOverride,
            allowOfflineExceptionQueue: policy.allowOfflineExceptionQueue,
            officialReportingTime: policy.officialReportingTime,
            officialClosingTime: policy.officialClosingTime,
            lateArrivalGraceMinutes: policy.lateArrivalGraceMinutes,
            clockOutGraceMinutes: policy.clockOutGraceMinutes,
            clockOutReminderEnabled: policy.clockOutReminderEnabled,
            requirePostLoginGate: policy.requirePostLoginGate,
            institutionTimezone: policy.institutionTimezone
        },
        dutySchedule: {
            officialReportingTime: policy.officialReportingTime || "07:30",
            officialClosingTime: policy.officialClosingTime || "17:00",
            lateArrivalGraceMinutes: policy.lateArrivalGraceMinutes ?? 15,
            clockOutGraceMinutes: policy.clockOutGraceMinutes ?? 30,
            clockOutReminderEnabled: policy.clockOutReminderEnabled !== false,
            requirePostLoginGate: policy.requirePostLoginGate !== false,
            institutionTimezone: policy.institutionTimezone || "UTC",
            serverNowIso: now.toISOString()
        },
        outsideWorkplaceMessage: OUTSIDE_WORKPLACE_EXACT_MESSAGE,
        hasExplicitBranchRestriction: locInfo.hasExplicitBranchRestriction,
        assignedLocations: locInfo.authorizedLocations.map((l) => ({
            id: l.id,
            locationCode: l.locationCode,
            name: l.name,
            branchCode: l.branchCode,
            address: l.address,
            latitude: l.latitude,
            longitude: l.longitude,
            radiusMeters: l.radiusMeters,
            maxAccuracyMeters: l.maxAccuracyMeters,
            status: l.status
        })),
        todayStatus: {
            canonicalStatus: todayState.canonicalStatus,
            isClockedIn,
            hasCompletedShiftToday,
            bypassedToday,
            hasPendingVerificationToday,
            missedClockOutToday,
            requiresPostLoginGate,
            clockOutReminder,
            openAttendance: todayState.openRecord,
            bypassAttendance: todayState.bypassRecord,
            latestAttendance: todayState.latestRecord,
            dutyDurationMinutes: todayState.latestRecord?.dutyDurationMinutes ?? null,
            nextRecommendedAction: isClockedIn ? "CLOCK_OUT" : "CLOCK_IN"
        },
        recentVerifications: recentVerifications.map((v) => ({
            id: v.id,
            actionType: v.actionType,
            locationName: v.locationName,
            verificationMethod: v.verificationMethod,
            verificationStatus: v.verificationStatus,
            serverTimestamp: v.serverTimestamp,
            submitDistanceMeters: v.submitDistanceMeters,
            photoSha256: v.photoSha256
        }))
    };
}

/* ============================================================================
 * 4. CAMERA CAPTURE AUTHORIZATION ENGINE (NON-NEGOTIABLE GATE)
 * ========================================================================== */

async function authorizeCaptureSession(payload = {}, actor, reqMeta = {}) {
    const { hospitalId, tenantId } = await resolveScopeHospital(payload.hospitalId);
    const employeeName = formatActorName(actor);
    const actionType = String(payload.actionType || "").trim().toUpperCase();

    if (!VALID_ACTIONS.has(actionType)) {
        throw new AppError("actionType must be CLOCK_IN or CLOCK_OUT.", 400, "INVALID_ACTION_TYPE");
    }

    const {
        latitude,
        longitude,
        accuracyMeters,
        readingTimestamp,
        isMockLocation = false,
        deviceIntegrityWarning = false,
        deviceFingerprint = null
    } = payload;

    const ipAddress = reqMeta.ipAddress || null;
    const policy = await getOrCreatePolicy(hospitalId);

    // 1. Check duplicate attendance state before authorizing camera
    const todayState = await getTodayOpenAttendance(actor.id);
    if (actionType === "CLOCK_IN" && todayState.openRecord) {
        await recordSecurityEvent({
            hospitalId,
            tenantId,
            userId: actor.id,
            employeeName,
            actionType,
            eventType: "DUPLICATE_ATTENDANCE",
            severity: "WARNING",
            message: ATTENDANCE_FAILURE_MESSAGES.DUPLICATE_ATTENDANCE,
            latitude,
            longitude,
            accuracyMeters,
            deviceFingerprint,
            ipAddress
        });
        throw new AppError(ATTENDANCE_FAILURE_MESSAGES.DUPLICATE_ATTENDANCE, 409, "DUPLICATE_ATTENDANCE");
    }
    if (actionType === "CLOCK_OUT" && !todayState.openRecord) {
        await recordSecurityEvent({
            hospitalId,
            tenantId,
            userId: actor.id,
            employeeName,
            actionType,
            eventType: "DUPLICATE_ATTENDANCE",
            severity: "WARNING",
            message: "No active open clock-in shift found for clock-out.",
            latitude,
            longitude,
            accuracyMeters,
            deviceFingerprint,
            ipAddress
        });
        throw new AppError("You must have an active verified clock-in before clocking out.", 409, "NO_OPEN_CLOCK_IN");
    }

    // 2. Validate GPS coordinates, accuracy & freshness
    if (!isValidCoordinatePair(latitude, longitude)) {
        await recordSecurityEvent({
            hospitalId,
            tenantId,
            userId: actor.id,
            employeeName,
            actionType,
            eventType: "GPS_ACCURACY_FAILED",
            severity: "WARNING",
            message: ATTENDANCE_FAILURE_MESSAGES.GPS_ACCURACY_FAILED,
            deviceFingerprint,
            ipAddress
        });
        throw new AppError(ATTENDANCE_FAILURE_MESSAGES.GPS_ACCURACY_FAILED, 403, "GPS_ACCURACY_FAILED");
    }

    const freshnessCheck = validateLocationFreshnessAndAccuracy(
        { accuracyMeters, readingTimestamp },
        policy
    );
    if (!freshnessCheck.valid) {
        const msg =
            ATTENDANCE_FAILURE_MESSAGES[freshnessCheck.code] ||
            freshnessCheck.reason;
        await recordSecurityEvent({
            hospitalId,
            tenantId,
            userId: actor.id,
            employeeName,
            actionType,
            eventType: freshnessCheck.code,
            severity: "WARNING",
            message: `${msg} (${freshnessCheck.reason})`,
            latitude,
            longitude,
            accuracyMeters,
            deviceFingerprint,
            ipAddress
        });
        throw new AppError(msg, 403, freshnessCheck.code);
    }

    // 3. Layered anti-spoofing & mock-location integrity check
    const recentSessions = await prisma.attendanceCaptureSession.findMany({
        where: { hospitalId, userId: actor.id },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: { authLatitude: true, authLongitude: true, authAccuracyMeters: true }
    });

    const integrity = analyzeLocationIntegrity(
        {
            latitude,
            longitude,
            accuracyMeters,
            isMockLocation: Boolean(isMockLocation),
            deviceIntegrityWarning: Boolean(deviceIntegrityWarning),
            clientTimestamp: readingTimestamp || null,
            recentReadings: recentSessions.map((s) => ({
                latitude: s.authLatitude,
                longitude: s.authLongitude,
                accuracyMeters: s.authAccuracyMeters
            }))
        },
        policy
    );

    if (integrity.blockRequired) {
        await recordSecurityEvent({
            hospitalId,
            tenantId,
            userId: actor.id,
            employeeName,
            actionType,
            eventType: "MOCK_LOCATION_SUSPECTED",
            severity: "CRITICAL",
            message: `${ATTENDANCE_FAILURE_MESSAGES.MOCK_LOCATION_SUSPECTED} Flags: ${integrity.flags.join(", ")}`,
            latitude,
            longitude,
            accuracyMeters,
            deviceFingerprint,
            ipAddress,
            metadata: integrity
        });
        throw new AppError(
            ATTENDANCE_FAILURE_MESSAGES.MOCK_LOCATION_SUSPECTED,
            403,
            "MOCK_LOCATION_SUSPECTED"
        );
    }

    // 4. Resolve authorized locations (enforcing branch assignments)
    const locInfo = await resolveAuthorizedLocationsForEmployee(actor.id, hospitalId);
    if (locInfo.authorizedLocations.length === 0) {
        await recordSecurityEvent({
            hospitalId,
            tenantId,
            userId: actor.id,
            employeeName,
            actionType,
            eventType: "NO_ACTIVE_LOCATIONS",
            severity: "HIGH",
            message: ATTENDANCE_FAILURE_MESSAGES.NO_ACTIVE_LOCATIONS,
            latitude,
            longitude,
            accuracyMeters,
            deviceFingerprint,
            ipAddress
        });
        throw new AppError(ATTENDANCE_FAILURE_MESSAGES.NO_ACTIVE_LOCATIONS, 403, "NO_ACTIVE_LOCATIONS");
    }

    // 5. Evaluate geofence membership against authorized locations
    const evalResult = evaluateGeofenceAccess(
        { latitude, longitude, accuracyMeters },
        locInfo.authorizedLocations,
        policy
    );

    let approvedLocation = evalResult.matchedLocation;
    let approvedDistance = evalResult.distanceMeters;

    if (!evalResult.withinBoundary && policy.enforceGeofence) {
        // Distinguish unauthorized branch attempt vs general outside-geofence attempt
        let failureCode = evalResult.code === "GPS_ACCURACY_FAILED" ? "GPS_ACCURACY_FAILED" : "OUTSIDE_GEOFENCE";
        if (failureCode === "OUTSIDE_GEOFENCE" && locInfo.hasExplicitBranchRestriction) {
            const anyBranchCheck = evaluateGeofenceAccess(
                { latitude, longitude, accuracyMeters },
                locInfo.allActiveHospitalLocations,
                policy
            );
            if (anyBranchCheck.withinBoundary) {
                failureCode = "UNAUTHORIZED_BRANCH";
            }
        }

        const failureMessage =
            failureCode === "OUTSIDE_GEOFENCE"
                ? OUTSIDE_WORKPLACE_EXACT_MESSAGE
                : (ATTENDANCE_FAILURE_MESSAGES[failureCode] || OUTSIDE_WORKPLACE_EXACT_MESSAGE);

        await recordSecurityEvent({
            hospitalId,
            tenantId,
            userId: actor.id,
            employeeName,
            locationId: evalResult.nearestLocation?.id || null,
            actionType,
            eventType: failureCode,
            severity: failureCode === "UNAUTHORIZED_BRANCH" ? "HIGH" : "WARNING",
            message: `${failureMessage} (Nearest approved zone: ${evalResult.nearestLocation?.name || "N/A"}, distance: ${evalResult.distanceMeters ?? "?"}m)`,
            latitude,
            longitude,
            accuracyMeters,
            distanceMeters: evalResult.distanceMeters,
            deviceFingerprint,
            ipAddress,
            metadata: {
                nearestLocationCode: evalResult.nearestLocation?.locationCode || null,
                permittedRadiusMeters: evalResult.nearestLocation?.radiusMeters || null
            }
        });

        throw new AppError(failureMessage, 403, failureCode);
    }

    if (!approvedLocation) {
        approvedLocation = evalResult.nearestLocation || locInfo.authorizedLocations[0];
        approvedDistance = evalResult.distanceMeters ?? 0;
    }

    // 6. Issue short-lived, cryptographically random, single-use camera authorization token
    const { rawToken, tokenHash } = generateOpaqueCaptureToken();
    const sessionCode = `CAP-${new Date().getUTCFullYear()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const ttlSeconds = Math.max(30, Number(policy.tokenTtlSeconds || 120));
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    const session = await prisma.attendanceCaptureSession.create({
        data: {
            sessionCode,
            tokenHash,
            tenantId,
            hospitalId,
            userId: actor.id,
            employeeName,
            locationId: approvedLocation.id,
            actionType,
            status: "AUTHORIZED",
            deviceFingerprint: deviceFingerprint || null,
            ipAddress,
            authLatitude: Number(latitude),
            authLongitude: Number(longitude),
            authAccuracyMeters: Number(accuracyMeters || 0),
            authDistanceMeters: Number(approvedDistance || 0),
            riskScore: integrity.riskScore,
            riskFlags: integrity.flags.length ? integrity.flags : undefined,
            expiresAt
        }
    });

    await recordSecurityEvent({
        hospitalId,
        tenantId,
        userId: actor.id,
        employeeName,
        locationId: approvedLocation.id,
        actionType,
        eventType: "LOCATION_VERIFIED",
        severity: "INFO",
        message: `Location verified (${approvedDistance}m from ${approvedLocation.name}). Single-use camera token ${sessionCode} issued for ${actionType}.`,
        latitude,
        longitude,
        accuracyMeters,
        distanceMeters: approvedDistance,
        deviceFingerprint,
        ipAddress
    });

    return {
        authorized: true,
        sessionCode: session.sessionCode,
        captureToken: rawToken,
        actionType,
        location: {
            id: approvedLocation.id,
            locationCode: approvedLocation.locationCode,
            name: approvedLocation.name,
            branchCode: approvedLocation.branchCode,
            radiusMeters: approvedLocation.radiusMeters
        },
        distanceMeters: approvedDistance,
        riskLevel: integrity.riskLevel,
        expiresAt: session.expiresAt,
        ttlSeconds
    };
}

/* ============================================================================
 * 5. VERIFIED CLOCK-IN & CLOCK-OUT SUBMISSION (OPTION B RE-CHECK + ATOMIC TX)
 * ========================================================================== */

async function submitVerifiedAttendance(expectedActionType, payload = {}, actor, reqMeta = {}) {
    const { hospitalId, tenantId } = await resolveScopeHospital(payload.hospitalId);
    const employeeName = formatActorName(actor);
    const ipAddress = reqMeta.ipAddress || null;
    const {
        captureToken,
        photoProofData,
        cameraFacingMode = "user",
        latitude,
        longitude,
        accuracyMeters,
        readingTimestamp,
        isMockLocation = false,
        deviceIntegrityWarning = false,
        deviceFingerprint = null,
        department
    } = payload;

    // 1. NEVER trust client booleans — require server-issued cryptographic token
    if (!captureToken || typeof captureToken !== "string") {
        await recordSecurityEvent({
            hospitalId,
            tenantId,
            userId: actor.id,
            employeeName,
            actionType: expectedActionType,
            eventType: "TOKEN_INVALID",
            severity: "HIGH",
            message: "Direct attendance submission blocked: missing server-issued camera authorization token.",
            latitude,
            longitude,
            accuracyMeters,
            deviceFingerprint,
            ipAddress
        });
        throw new AppError(ATTENDANCE_FAILURE_MESSAGES.TOKEN_INVALID, 403, "TOKEN_INVALID");
    }

    const tokenHash = hashCaptureToken(captureToken);
    const session = await prisma.attendanceCaptureSession.findUnique({
        where: { tokenHash },
        include: { location: true }
    });

    if (!session) {
        await recordSecurityEvent({
            hospitalId,
            tenantId,
            userId: actor.id,
            employeeName,
            actionType: expectedActionType,
            eventType: "TOKEN_INVALID",
            severity: "HIGH",
            message: "Invalid or forged camera capture authorization token rejected.",
            deviceFingerprint,
            ipAddress
        });
        throw new AppError(ATTENDANCE_FAILURE_MESSAGES.TOKEN_INVALID, 403, "TOKEN_INVALID");
    }

    // 2. Reject cross-tenant / cross-user / action-mismatch / device-mismatch tokens
    if (
        session.hospitalId !== hospitalId ||
        session.userId !== actor.id ||
        session.actionType !== expectedActionType ||
        (session.deviceFingerprint && deviceFingerprint && session.deviceFingerprint !== deviceFingerprint)
    ) {
        await recordSecurityEvent({
            hospitalId,
            tenantId,
            userId: actor.id,
            employeeName,
            locationId: session.locationId,
            actionType: expectedActionType,
            eventType: "TOKEN_MISMATCH",
            severity: "CRITICAL",
            message: `Token binding mismatch rejected (expected ${expectedActionType} for user ${actor.id}, token bound to ${session.actionType} / ${session.userId}).`,
            deviceFingerprint,
            ipAddress
        });
        throw new AppError(ATTENDANCE_FAILURE_MESSAGES.TOKEN_MISMATCH, 403, "TOKEN_MISMATCH");
    }

    // 3. Reject reused tokens
    if (session.status === "CONSUMED") {
        await recordSecurityEvent({
            hospitalId,
            tenantId,
            userId: actor.id,
            employeeName,
            locationId: session.locationId,
            actionType: expectedActionType,
            eventType: "TOKEN_REUSED",
            severity: "HIGH",
            message: `Replay attempt blocked: capture token ${session.sessionCode} was already consumed.`,
            deviceFingerprint,
            ipAddress
        });
        throw new AppError(ATTENDANCE_FAILURE_MESSAGES.TOKEN_REUSED, 403, "TOKEN_REUSED");
    }

    // 4. Reject expired tokens
    const now = new Date();
    if (session.status !== "AUTHORIZED" || new Date(session.expiresAt).getTime() < now.getTime()) {
        await prisma.attendanceCaptureSession.update({
            where: { id: session.id },
            data: { status: "EXPIRED" }
        }).catch(() => {});

        await recordSecurityEvent({
            hospitalId,
            tenantId,
            userId: actor.id,
            employeeName,
            locationId: session.locationId,
            actionType: expectedActionType,
            eventType: "TOKEN_EXPIRED",
            severity: "WARNING",
            message: ATTENDANCE_FAILURE_MESSAGES.TOKEN_EXPIRED,
            deviceFingerprint,
            ipAddress
        });
        throw new AppError(ATTENDANCE_FAILURE_MESSAGES.TOKEN_EXPIRED, 403, "TOKEN_EXPIRED");
    }

    const policy = await getOrCreatePolicy(hospitalId);

    // 5. Option B: Fresh submit-time location & anti-spoofing jump re-verification
    let submitDistance = session.authDistanceMeters;
    let combinedRiskScore = session.riskScore;
    let combinedRiskFlags = Array.isArray(session.riskFlags) ? [...session.riskFlags] : [];

    if (policy.requireSubmitTimeRecheck && latitude !== undefined && longitude !== undefined) {
        const submitFreshness = validateLocationFreshnessAndAccuracy(
            { accuracyMeters: accuracyMeters ?? session.authAccuracyMeters, readingTimestamp },
            policy
        );
        if (!submitFreshness.valid) {
            const msg = ATTENDANCE_FAILURE_MESSAGES[submitFreshness.code] || submitFreshness.reason;
            await recordSecurityEvent({
                hospitalId,
                tenantId,
                userId: actor.id,
                employeeName,
                locationId: session.locationId,
                actionType: expectedActionType,
                eventType: submitFreshness.code,
                severity: "WARNING",
                message: `Submit-time re-check failed: ${msg}`,
                latitude,
                longitude,
                accuracyMeters,
                deviceFingerprint,
                ipAddress
            });
            throw new AppError(msg, 403, submitFreshness.code);
        }

        const submitIntegrity = analyzeLocationIntegrity(
            {
                latitude,
                longitude,
                accuracyMeters: accuracyMeters ?? session.authAccuracyMeters,
                isMockLocation: Boolean(isMockLocation),
                deviceIntegrityWarning: Boolean(deviceIntegrityWarning),
                clientTimestamp: readingTimestamp || null,
                previousReading: {
                    latitude: session.authLatitude,
                    longitude: session.authLongitude,
                    timestampMs: new Date(session.createdAt).getTime()
                }
            },
            policy
        );

        combinedRiskScore = Math.max(combinedRiskScore, submitIntegrity.riskScore);
        combinedRiskFlags = Array.from(new Set([...combinedRiskFlags, ...submitIntegrity.flags]));

        if (submitIntegrity.blockRequired) {
            await recordSecurityEvent({
                hospitalId,
                tenantId,
                userId: actor.id,
                employeeName,
                locationId: session.locationId,
                actionType: expectedActionType,
                eventType: "MOCK_LOCATION_SUSPECTED",
                severity: "CRITICAL",
                message: `Submit-time anti-spoofing block: ${submitIntegrity.flags.join(", ")}`,
                latitude,
                longitude,
                accuracyMeters,
                deviceFingerprint,
                ipAddress,
                metadata: submitIntegrity
            });
            throw new AppError(
                ATTENDANCE_FAILURE_MESSAGES.MOCK_LOCATION_SUSPECTED,
                403,
                "MOCK_LOCATION_SUSPECTED"
            );
        }

        if (policy.enforceGeofence) {
            const recheckEval = evaluateGeofenceAccess(
                { latitude, longitude, accuracyMeters: accuracyMeters ?? session.authAccuracyMeters },
                [session.location],
                policy
            );
            if (!recheckEval.withinBoundary) {
                await recordSecurityEvent({
                    hospitalId,
                    tenantId,
                    userId: actor.id,
                    employeeName,
                    locationId: session.locationId,
                    actionType: expectedActionType,
                    eventType: "OUTSIDE_GEOFENCE",
                    severity: "HIGH",
                    message: `Submit-time Option B re-check failed: employee moved outside ${session.location.name} (${recheckEval.distanceMeters}m).`,
                    latitude,
                    longitude,
                    accuracyMeters,
                    distanceMeters: recheckEval.distanceMeters,
                    deviceFingerprint,
                    ipAddress
                });
                throw new AppError(ATTENDANCE_FAILURE_MESSAGES.OUTSIDE_GEOFENCE, 403, "OUTSIDE_GEOFENCE");
            }
            submitDistance = recheckEval.distanceMeters;
        }
    }

    // 6. Validate Live Camera Picture Proof & block duplicate/reused photographs
    let photoCheck = { valid: true, mimeType: null, sizeBytes: 0, photoSha256: null };
    if (policy.requireLiveCamera || photoProofData) {
        photoCheck = validateAndHashCameraProof(photoProofData);
        if (!photoCheck.valid) {
            await recordSecurityEvent({
                hospitalId,
                tenantId,
                userId: actor.id,
                employeeName,
                locationId: session.locationId,
                actionType: expectedActionType,
                eventType: "INVALID_CAMERA_PROOF",
                severity: "WARNING",
                message: photoCheck.message,
                deviceFingerprint,
                ipAddress
            });
            throw new AppError(photoCheck.message, 400, photoCheck.code);
        }

        const existingPhoto = await prisma.attendanceVerificationRecord.findFirst({
            where: {
                hospitalId,
                photoSha256: photoCheck.photoSha256
            },
            select: { id: true, serverTimestamp: true }
        });
        if (existingPhoto) {
            await recordSecurityEvent({
                hospitalId,
                tenantId,
                userId: actor.id,
                employeeName,
                locationId: session.locationId,
                actionType: expectedActionType,
                eventType: "DUPLICATE_IMAGE_HASH",
                severity: "CRITICAL",
                message: ATTENDANCE_FAILURE_MESSAGES.DUPLICATE_IMAGE_HASH,
                deviceFingerprint,
                ipAddress,
                metadata: { photoSha256: photoCheck.photoSha256, priorVerificationId: existingPhoto.id }
            });
            throw new AppError(ATTENDANCE_FAILURE_MESSAGES.DUPLICATE_IMAGE_HASH, 409, "DUPLICATE_IMAGE_HASH");
        }
    }

    // 7. Atomic transaction: consume single-use token + record StaffAttendance + AttendanceVerificationRecord
    const serverNow = new Date();
    const serverTimeStr = formatTimeHHMM(serverNow);
    const resolvedDepartment = String(department || actor.role || "GENERAL").toUpperCase();

    const result = await prisma.$transaction(async (tx) => {
        // Atomic compare-and-swap on capture session prevents concurrent double-use
        const consumed = await tx.attendanceCaptureSession.updateMany({
            where: { id: session.id, status: "AUTHORIZED" },
            data: { status: "CONSUMED", consumedAt: serverNow }
        });
        if (consumed.count === 0) {
            throw new AppError(ATTENDANCE_FAILURE_MESSAGES.TOKEN_REUSED, 403, "TOKEN_REUSED");
        }

        let attendanceRecord;
        const { start, end } = getUtcDayRange(serverNow);

        if (expectedActionType === "CLOCK_IN") {
            const existingToday = await tx.staffAttendance.findMany({
                where: { staffId: actor.id, clockInDate: { gte: start, lte: end } },
                orderBy: { createdAt: "desc" }
            });
            const existingOpen = existingToday.find((r) => {
                const st = resolveCanonicalStatusForRow(r);
                return !r.clockOutTime && (st === "CLOCKED_IN" || st === "LATE");
            });
            if (existingOpen) {
                throw new AppError(ATTENDANCE_FAILURE_MESSAGES.DUPLICATE_ATTENDANCE, 409, "DUPLICATE_ATTENDANCE");
            }

            // Retain bypass history if staff bypassed earlier today before arriving at workplace
            const priorBypass = existingToday.find((r) => resolveCanonicalStatusForRow(r) === "BYPASSED" || r.hadBypassEarlierToday) || null;
            const punctuality = evaluateClockInPunctuality(serverNow, policy);
            const attendanceNumber = `ATT-${serverNow.getUTCFullYear()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

            attendanceRecord = await tx.staffAttendance.create({
                data: {
                    attendanceNumber,
                    hospitalId,
                    staffId: actor.id,
                    staffName: employeeName,
                    staffRole: actor.role || resolvedDepartment,
                    department: resolvedDepartment,
                    locationId: session.locationId,
                    locationName: session.location.name,
                    clockInDate: serverNow,
                    clockInTime: serverTimeStr,
                    workstationOrTerminal: `GEOFENCE_CAMERA:${session.location.locationCode}`,
                    status: punctuality.legacyStatus,
                    attendanceStatus: punctuality.attendanceStatus,
                    dutyStartNote: payload.dutyStartNote ? String(payload.dutyStartNote).trim().slice(0, 500) : null,
                    officialReportingTime: policy.officialReportingTime || "07:30",
                    officialClosingTime: policy.officialClosingTime || "17:00",
                    hoursWorked: 0.0,
                    dutyDurationMinutes: 0,
                    hadBypassEarlierToday: Boolean(priorBypass),
                    bypassedAt: priorBypass ? (priorBypass.bypassedAt || priorBypass.createdAt) : null,
                    bypassReason: priorBypass ? priorBypass.bypassReason : null,
                    verifiedBy: `GBS_ATTENDANCE_ENGINE (${session.sessionCode})`
                }
            });
        } else {
            const existingToday = await tx.staffAttendance.findMany({
                where: { staffId: actor.id, clockInDate: { gte: start, lte: end }, clockOutTime: null },
                orderBy: { createdAt: "desc" }
            });
            const existingOpen = existingToday.find((r) => {
                const st = resolveCanonicalStatusForRow(r);
                return st === "CLOCKED_IN" || st === "LATE";
            });
            if (!existingOpen) {
                throw new AppError("No active open clock-in found for clock-out.", 409, "NO_OPEN_CLOCK_IN");
            }

            const duration = computeDutyDuration(existingOpen.clockInDate, serverNow);

            attendanceRecord = await tx.staffAttendance.update({
                where: { id: existingOpen.id },
                data: {
                    clockOutTime: serverTimeStr,
                    status: "CLOCKED_OUT",
                    attendanceStatus: "CLOCKED_OUT",
                    hoursWorked: duration.hoursWorked,
                    dutyDurationMinutes: duration.dutyDurationMinutes,
                    verifiedBy: `${existingOpen.verifiedBy || "GBS_ATTENDANCE_ENGINE"} | OUT:${session.sessionCode}`
                }
            });
        }

        const verification = await tx.attendanceVerificationRecord.create({
            data: {
                tenantId,
                hospitalId,
                userId: actor.id,
                employeeName,
                department: resolvedDepartment,
                staffAttendanceId: attendanceRecord.id,
                captureSessionId: session.id,
                locationId: session.locationId,
                locationName: session.location.name,
                actionType: expectedActionType,
                verificationMethod: "LIVE_GEOFENCE_CAMERA",
                verificationStatus: combinedRiskScore >= 40 ? "FLAGGED_REVIEW" : "VERIFIED",
                serverTimestamp: serverNow,
                submitLatitude: latitude !== undefined ? Number(latitude) : session.authLatitude,
                submitLongitude: longitude !== undefined ? Number(longitude) : session.authLongitude,
                submitAccuracyMeters: accuracyMeters !== undefined ? Number(accuracyMeters) : session.authAccuracyMeters,
                submitDistanceMeters: Number(submitDistance || 0),
                photoSha256: photoCheck.photoSha256,
                photoMimeType: photoCheck.mimeType,
                photoSizeBytes: photoCheck.sizeBytes,
                cameraFacingMode: String(cameraFacingMode || "user"),
                photoProofData: photoProofData ? String(photoProofData) : null,
                deviceFingerprint: deviceFingerprint || session.deviceFingerprint,
                ipAddress,
                riskScore: combinedRiskScore,
                riskFlags: combinedRiskFlags.length ? combinedRiskFlags : undefined
            }
        });

        await tx.attendanceSecurityEvent.create({
            data: {
                tenantId,
                hospitalId,
                userId: actor.id,
                employeeName,
                locationId: session.locationId,
                actionType: expectedActionType,
                eventType: expectedActionType === "CLOCK_IN" ? "CLOCK_IN_VERIFIED" : "CLOCK_OUT_VERIFIED",
                severity: "INFO",
                message: `${expectedActionType} verified at ${session.location.name} (${submitDistance}m, photo SHA-256 ${(photoCheck.photoSha256 || "").slice(0, 12)}...).`,
                latitude: latitude !== undefined ? Number(latitude) : session.authLatitude,
                longitude: longitude !== undefined ? Number(longitude) : session.authLongitude,
                accuracyMeters: accuracyMeters !== undefined ? Number(accuracyMeters) : session.authAccuracyMeters,
                distanceMeters: Number(submitDistance || 0),
                deviceFingerprint: deviceFingerprint || session.deviceFingerprint,
                ipAddress
            }
        });

        await tx.auditLog.create({
            data: {
                userId: actor.id,
                role: actor.role,
                action: `ATTENDANCE_${expectedActionType}_VERIFIED`,
                module: "ATTENDANCE_SECURITY",
                description: `${employeeName} completed geolocation + live camera ${expectedActionType} at ${session.location.name} (${session.location.locationCode}).`
            }
        });

        return { attendance: attendanceRecord, verification };
    });

    return {
        actionType: expectedActionType,
        attendance: result.attendance,
        verification: {
            id: result.verification.id,
            verificationMethod: result.verification.verificationMethod,
            verificationStatus: result.verification.verificationStatus,
            locationName: result.verification.locationName,
            serverTimestamp: result.verification.serverTimestamp,
            submitDistanceMeters: result.verification.submitDistanceMeters,
            photoSha256: result.verification.photoSha256,
            riskScore: result.verification.riskScore
        }
    };
}

/* ============================================================================
 * 6. CONTROLLED EXCEPTION MANAGEMENT & ADMIN OVERRIDE (NEVER FALSIFIES CAMERA)
 * ========================================================================== */

async function submitExceptionRequest(payload = {}, actor, reqMeta = {}) {
    const { hospitalId, tenantId } = await resolveScopeHospital(payload.hospitalId);
    const policy = await getOrCreatePolicy(hospitalId);
    if (!policy.allowManualOverride) {
        throw new AppError("Manual attendance exceptions are disabled by organization policy.", 403, "OVERRIDES_DISABLED");
    }

    const actionType = String(payload.actionType || "CLOCK_IN").trim().toUpperCase();
    const exceptionCategory = String(payload.exceptionCategory || "").trim().toUpperCase();
    const reason = String(payload.reason || "").trim();

    if (!VALID_ACTIONS.has(actionType)) {
        throw new AppError("actionType must be CLOCK_IN or CLOCK_OUT.", 400, "INVALID_ACTION_TYPE");
    }
    if (!VALID_EXCEPTION_CATEGORIES.has(exceptionCategory)) {
        throw new AppError(`Invalid exceptionCategory: ${exceptionCategory}`, 400, "INVALID_EXCEPTION_CATEGORY");
    }
    if (reason.length < 6) {
        throw new AppError("A clear reason (at least 6 characters) is required for attendance exception requests.", 400, "MISSING_REASON");
    }

    const employeeName = formatActorName(actor);
    const requestCode = `EXC-${new Date().getUTCFullYear()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    const exceptionReq = await prisma.attendanceExceptionRequest.create({
        data: {
            requestCode,
            tenantId,
            hospitalId,
            userId: actor.id,
            employeeName,
            department: String(payload.department || actor.role || "GENERAL").toUpperCase(),
            locationId: payload.locationId || null,
            actionType,
            exceptionCategory,
            reason,
            supportingEvidence: payload.supportingEvidence ? String(payload.supportingEvidence).trim() : null,
            status: "PENDING_REVIEW"
        }
    });

    await recordSecurityEvent({
        hospitalId,
        tenantId,
        userId: actor.id,
        employeeName,
        locationId: payload.locationId || null,
        actionType: "EXCEPTION",
        eventType: "EXCEPTION_REQUESTED",
        severity: "WARNING",
        message: `${employeeName} submitted ${actionType} exception (${exceptionCategory}): ${reason}`,
        ipAddress: reqMeta.ipAddress || null
    });

    return exceptionReq;
}

async function listExceptionRequests({ status, userId = null } = {}, explicitHospitalId) {
    const { hospitalId } = await resolveScopeHospital(explicitHospitalId);
    const where = { hospitalId };
    if (status) where.status = String(status).toUpperCase();
    if (userId) where.userId = userId;
    return prisma.attendanceExceptionRequest.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 100
    });
}

async function reviewExceptionRequest(requestId, { decision, reviewNotes = "" } = {}, reviewer, explicitHospitalId) {
    const { hospitalId, tenantId } = await resolveScopeHospital(explicitHospitalId);
    const normalizedDecision = String(decision || "").trim().toUpperCase();
    if (!["APPROVED", "REJECTED"].includes(normalizedDecision)) {
        throw new AppError("decision must be APPROVED or REJECTED.", 400, "INVALID_DECISION");
    }

    const existing = await prisma.attendanceExceptionRequest.findUnique({ where: { id: requestId } });
    if (!existing) throw new AppError("Attendance exception request not found.", 404, "EXCEPTION_NOT_FOUND");
    if (existing.hospitalId !== hospitalId) {
        throw new AppError("Cross-organization exception review denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }
    if (existing.status !== "PENDING_REVIEW") {
        throw new AppError(`Exception request has already been ${existing.status}.`, 409, "EXCEPTION_ALREADY_REVIEWED");
    }

    const reviewerName = formatActorName(reviewer);
    const now = new Date();
    const auditReference = `OVR-${now.getUTCFullYear()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    const updated = await prisma.$transaction(async (tx) => {
        let linkedAttendanceId = null;
        let linkedVerificationId = null;

        if (normalizedDecision === "APPROVED") {
            const timeStr = formatTimeHHMM(existing.requestedTimestamp || now);
            const { start, end } = getUtcDayRange(existing.requestedTimestamp || now);

            if (existing.actionType === "CLOCK_IN") {
                const attendanceNumber = `ATT-OVR-${now.getUTCFullYear()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
                const att = await tx.staffAttendance.create({
                    data: {
                        attendanceNumber,
                        staffId: existing.userId,
                        staffName: existing.employeeName,
                        department: existing.department,
                        clockInDate: existing.requestedTimestamp || now,
                        clockInTime: timeStr,
                        workstationOrTerminal: `ADMIN_OVERRIDE:${existing.exceptionCategory}`,
                        status: "PRESENT_ON_TIME",
                        hoursWorked: 0.0,
                        verifiedBy: `ADMIN_OVERRIDE by ${reviewerName} (${auditReference})`
                    }
                });
                linkedAttendanceId = att.id;
            } else {
                const openAtt = await tx.staffAttendance.findFirst({
                    where: { staffId: existing.userId, clockInDate: { gte: start, lte: end }, clockOutTime: null },
                    orderBy: { createdAt: "desc" }
                });
                if (openAtt) {
                    const elapsedHours = Math.max(
                        0.01,
                        Number(((now.getTime() - new Date(openAtt.clockInDate).getTime()) / 3600000).toFixed(2))
                    );
                    const att = await tx.staffAttendance.update({
                        where: { id: openAtt.id },
                        data: {
                            clockOutTime: timeStr,
                            hoursWorked: elapsedHours,
                            verifiedBy: `${openAtt.verifiedBy || ""} | OUT_OVERRIDE:${auditReference}`
                        }
                    });
                    linkedAttendanceId = att.id;
                }
            }

            // Clearly distinguish ADMIN_OVERRIDE_EXCEPTION — NEVER falsify LIVE_GEOFENCE_CAMERA!
            const verif = await tx.attendanceVerificationRecord.create({
                data: {
                    tenantId,
                    hospitalId,
                    userId: existing.userId,
                    employeeName: existing.employeeName,
                    department: existing.department,
                    staffAttendanceId: linkedAttendanceId,
                    locationId: existing.locationId,
                    locationName: `Admin Override (${existing.exceptionCategory})`,
                    actionType: existing.actionType,
                    verificationMethod: "ADMIN_OVERRIDE_EXCEPTION",
                    verificationStatus: "APPROVED_OVERRIDE",
                    serverTimestamp: now,
                    reviewNotes: reviewNotes || existing.reason,
                    reviewedBy: reviewerName,
                    reviewedAt: now
                }
            });
            linkedVerificationId = verif.id;
        }

        const reqRow = await tx.attendanceExceptionRequest.update({
            where: { id: requestId },
            data: {
                status: normalizedDecision,
                reviewedBy: reviewerName,
                reviewedAt: now,
                reviewNotes: reviewNotes || null,
                linkedAttendanceId,
                linkedVerificationId,
                auditReference
            }
        });

        await tx.attendanceSecurityEvent.create({
            data: {
                tenantId,
                hospitalId,
                userId: existing.userId,
                employeeName: existing.employeeName,
                locationId: existing.locationId,
                actionType: existing.actionType,
                eventType: normalizedDecision === "APPROVED" ? "ADMIN_OVERRIDE_APPROVED" : "ADMIN_OVERRIDE_REJECTED",
                severity: normalizedDecision === "APPROVED" ? "WARNING" : "INFO",
                message: `${reviewerName} ${normalizedDecision} exception ${existing.requestCode} (${existing.exceptionCategory}) [Ref: ${auditReference}].`
            }
        });

        await tx.auditLog.create({
            data: {
                userId: reviewer?.id || null,
                role: reviewer?.role || null,
                action: `ATTENDANCE_EXCEPTION_${normalizedDecision}`,
                module: "ATTENDANCE_SECURITY",
                description: `Reviewed exception ${existing.requestCode} for ${existing.employeeName}: ${normalizedDecision} (Ref: ${auditReference}).`
            }
        });

        return reqRow;
    });

    return updated;
}

/* ============================================================================
 * 7. ADMIN MONITORING, SECURITY EVENTS & VERIFICATION HISTORY
 * ========================================================================== */

async function getSecurityEvents({ severity, eventType, limit = 100 } = {}, explicitHospitalId) {
    const { hospitalId } = await resolveScopeHospital(explicitHospitalId);
    const where = { hospitalId };
    if (severity) where.severity = String(severity).toUpperCase();
    if (eventType) where.eventType = String(eventType).toUpperCase();
    return prisma.attendanceSecurityEvent.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: Math.min(250, Number(limit || 100))
    });
}

async function getVerificationHistory({ limit = 100 } = {}, explicitHospitalId) {
    const { hospitalId } = await resolveScopeHospital(explicitHospitalId);
    const records = await prisma.attendanceVerificationRecord.findMany({
        where: { hospitalId },
        orderBy: { serverTimestamp: "desc" },
        take: Math.min(250, Number(limit || 100))
    });
    return records.map((r) => ({
        id: r.id,
        userId: r.userId,
        employeeName: r.employeeName,
        department: r.department,
        staffAttendanceId: r.staffAttendanceId,
        locationId: r.locationId,
        locationName: r.locationName,
        actionType: r.actionType,
        verificationMethod: r.verificationMethod,
        verificationStatus: r.verificationStatus,
        serverTimestamp: r.serverTimestamp,
        submitDistanceMeters: r.submitDistanceMeters,
        submitAccuracyMeters: r.submitAccuracyMeters,
        photoSha256: r.photoSha256,
        hasPhotoProof: Boolean(r.photoProofData),
        riskScore: r.riskScore,
        riskFlags: r.riskFlags,
        reviewedBy: r.reviewedBy,
        reviewedAt: r.reviewedAt
    }));
}

async function getAttendanceSecuritySummary(explicitHospitalId) {
    const { hospitalId } = await resolveScopeHospital(explicitHospitalId);
    const [
        activeLocations,
        totalAssignments,
        verifiedClockIns,
        verifiedClockOuts,
        approvedOverrides,
        pendingExceptions,
        rejectedAttempts,
        suspiciousEvents,
        policy
    ] = await Promise.all([
        prisma.organizationAttendanceLocation.count({ where: { hospitalId, status: "ACTIVE" } }),
        prisma.employeeAttendanceLocationAssignment.count({ where: { hospitalId, active: true } }),
        prisma.attendanceVerificationRecord.count({ where: { hospitalId, actionType: "CLOCK_IN", verificationMethod: "LIVE_GEOFENCE_CAMERA" } }),
        prisma.attendanceVerificationRecord.count({ where: { hospitalId, actionType: "CLOCK_OUT", verificationMethod: "LIVE_GEOFENCE_CAMERA" } }),
        prisma.attendanceVerificationRecord.count({ where: { hospitalId, verificationMethod: "ADMIN_OVERRIDE_EXCEPTION" } }),
        prisma.attendanceExceptionRequest.count({ where: { hospitalId, status: "PENDING_REVIEW" } }),
        prisma.attendanceSecurityEvent.count({
            where: {
                hospitalId,
                eventType: { in: ["OUTSIDE_GEOFENCE", "GPS_ACCURACY_FAILED", "UNAUTHORIZED_BRANCH", "TOKEN_INVALID", "TOKEN_EXPIRED", "TOKEN_REUSED", "TOKEN_MISMATCH"] }
            }
        }),
        prisma.attendanceSecurityEvent.count({
            where: {
                hospitalId,
                eventType: { in: ["MOCK_LOCATION_SUSPECTED", "DUPLICATE_IMAGE_HASH"] }
            }
        }),
        getOrCreatePolicy(hospitalId)
    ]);

    return {
        hospitalId,
        activeLocations,
        totalAssignments,
        verifiedClockIns,
        verifiedClockOuts,
        approvedOverrides,
        pendingExceptions,
        rejectedAttempts,
        suspiciousEvents,
        policy
    };
}

/* ============================================================================
 * 8. FOLDER 3: BYPASS WORKFLOW, OFFLINE PENDING QUEUE, MISSED CLOCK-OUT JOB,
 *    LIVE 8-STATUS ADMIN REGISTER, DAILY/WEEKLY/MONTHLY REPORTS & CORRECTIONS
 * ========================================================================== */

async function recordAttendanceBypass(payload = {}, actor, reqMeta = {}) {
    const { hospitalId, hospitalName, tenantId } = await resolveScopeHospital(payload.hospitalId);
    const policy = await getOrCreatePolicy(hospitalId);
    const employeeName = formatActorName(actor);
    const serverNow = new Date();
    const resolvedDepartment = String(payload.department || actor.role || "GENERAL").toUpperCase();
    const bypassReason = payload.reason
        ? String(payload.reason).trim().slice(0, 500)
        : "Staff bypassed workplace attendance gate to access dashboard (Not Marked Present).";
    const ipAddress = reqMeta.ipAddress || null;
    const attendanceNumber = `BYP-${serverNow.getUTCFullYear()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    const result = await prisma.$transaction(async (tx) => {
        const attendance = await tx.staffAttendance.create({
            data: {
                attendanceNumber,
                hospitalId,
                staffId: actor.id,
                staffName: employeeName,
                staffRole: actor.role || resolvedDepartment,
                department: resolvedDepartment,
                locationName: payload.locationName ? String(payload.locationName).trim() : "Outside Approved Workplace / Unverified",
                clockInDate: serverNow,
                clockInTime: "--:--",
                clockOutTime: null,
                workstationOrTerminal: "POST_LOGIN_BYPASS_GATE",
                status: "BYPASSED",
                attendanceStatus: "BYPASSED",
                dutyStartNote: payload.dutyStartNote ? String(payload.dutyStartNote).trim().slice(0, 500) : null,
                officialReportingTime: policy.officialReportingTime || "07:30",
                officialClosingTime: policy.officialClosingTime || "17:00",
                hoursWorked: 0.0,
                dutyDurationMinutes: 0,
                bypassedAt: serverNow,
                bypassReason,
                hadBypassEarlierToday: true,
                verifiedBy: "BYPASSED_NOT_PRESENT"
            }
        });

        const verification = await tx.attendanceVerificationRecord.create({
            data: {
                tenantId,
                hospitalId,
                userId: actor.id,
                employeeName,
                department: resolvedDepartment,
                staffAttendanceId: attendance.id,
                locationName: "Bypassed — Not Marked Present",
                actionType: "BYPASS",
                verificationMethod: "BYPASS_NOT_PRESENT",
                verificationStatus: "BYPASSED",
                serverTimestamp: serverNow,
                submitLatitude: payload.latitude !== undefined && Number.isFinite(Number(payload.latitude)) ? Number(payload.latitude) : null,
                submitLongitude: payload.longitude !== undefined && Number.isFinite(Number(payload.longitude)) ? Number(payload.longitude) : null,
                submitAccuracyMeters: payload.accuracyMeters !== undefined && Number.isFinite(Number(payload.accuracyMeters)) ? Number(payload.accuracyMeters) : null,
                deviceFingerprint: payload.deviceFingerprint || null,
                ipAddress,
                reviewNotes: bypassReason
            }
        });

        await tx.attendanceSecurityEvent.create({
            data: {
                tenantId,
                hospitalId,
                userId: actor.id,
                employeeName,
                actionType: "BYPASS",
                eventType: "ATTENDANCE_BYPASSED",
                severity: "WARNING",
                message: `${employeeName} (${actor.role}) bypassed attendance gate at ${serverNow.toISOString()} — NOT marked present. Reason: ${bypassReason}`,
                latitude: payload.latitude !== undefined && Number.isFinite(Number(payload.latitude)) ? Number(payload.latitude) : null,
                longitude: payload.longitude !== undefined && Number.isFinite(Number(payload.longitude)) ? Number(payload.longitude) : null,
                accuracyMeters: payload.accuracyMeters !== undefined && Number.isFinite(Number(payload.accuracyMeters)) ? Number(payload.accuracyMeters) : null,
                deviceFingerprint: payload.deviceFingerprint || null,
                ipAddress
            }
        });

        await tx.auditLog.create({
            data: {
                userId: actor.id,
                role: actor.role,
                action: "ATTENDANCE_BYPASSED",
                module: "ATTENDANCE_SECURITY",
                description: `${employeeName} (${actor.role}) bypassed staff reporting clock-in at ${hospitalName} (${attendanceNumber}). Marked BYPASSED (not present).`
            }
        });

        return { attendance, verification };
    });

    await notifyAttendanceAdmins({
        tenantId,
        eventType: "ATTENDANCE_BYPASS_ALERT",
        title: "GBS Attendance Alert — Bypass",
        message: `${employeeName} (${actor.role}) bypassed workplace clock-in at ${hospitalName} on ${serverNow.toISOString().slice(0, 10)} at ${formatTimeHHMM(serverNow)}. Staff was granted dashboard access and is NOT marked present.`,
        severity: "WARNING",
        affectedRecord: attendanceNumber,
        metadata: {
            staffId: actor.id,
            staffName: employeeName,
            staffRole: actor.role,
            hospitalId,
            hospitalName,
            attendanceId: result.attendance.id,
            attendanceNumber,
            bypassedAt: serverNow.toISOString(),
            status: "BYPASSED",
            reason: bypassReason
        }
    });

    return {
        bypassed: true,
        markedPresent: false,
        canonicalStatus: "BYPASSED",
        attendance: result.attendance,
        verificationId: result.verification.id,
        adminAlertDispatched: true
    };
}

async function submitOfflinePendingAttendance(payload = {}, actor, reqMeta = {}) {
    const { hospitalId, hospitalName, tenantId } = await resolveScopeHospital(payload.hospitalId);
    const policy = await getOrCreatePolicy(hospitalId);
    if (!policy.allowOfflineExceptionQueue) {
        throw new AppError(
            "Offline attendance queueing is disabled by organization policy.",
            403,
            "OFFLINE_QUEUE_DISABLED"
        );
    }

    const actionType = String(payload.actionType || "CLOCK_IN").trim().toUpperCase();
    if (!VALID_ACTIONS.has(actionType)) {
        throw new AppError("actionType must be CLOCK_IN or CLOCK_OUT.", 400, "INVALID_ACTION_TYPE");
    }

    const employeeName = formatActorName(actor);
    const serverNow = new Date();
    const capturedAt = payload.capturedAt ? new Date(payload.capturedAt) : serverNow;
    const effectiveDate = Number.isFinite(capturedAt.getTime()) ? capturedAt : serverNow;
    const resolvedDepartment = String(payload.department || actor.role || "GENERAL").toUpperCase();
    const reason = String(payload.reason || "Network unavailable during workplace reporting — queued for server & Admin verification.").trim();
    const attendanceNumber = `PND-${serverNow.getUTCFullYear()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const requestCode = `EXC-OFF-${serverNow.getUTCFullYear()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    const result = await prisma.$transaction(async (tx) => {
        const attendance = await tx.staffAttendance.create({
            data: {
                attendanceNumber,
                hospitalId,
                staffId: actor.id,
                staffName: employeeName,
                staffRole: actor.role || resolvedDepartment,
                department: resolvedDepartment,
                locationName: payload.locationName ? String(payload.locationName).trim() : "Offline — Pending Verification",
                clockInDate: effectiveDate,
                clockInTime: formatTimeHHMM(effectiveDate),
                clockOutTime: null,
                workstationOrTerminal: "OFFLINE_PENDING_QUEUE",
                status: "PENDING_VERIFICATION",
                attendanceStatus: "PENDING_VERIFICATION",
                dutyStartNote: payload.dutyStartNote ? String(payload.dutyStartNote).trim().slice(0, 500) : null,
                officialReportingTime: policy.officialReportingTime || "07:30",
                officialClosingTime: policy.officialClosingTime || "17:00",
                hoursWorked: 0.0,
                dutyDurationMinutes: 0,
                verifiedBy: "PENDING_ADMIN_VERIFICATION"
            }
        });

        const verification = await tx.attendanceVerificationRecord.create({
            data: {
                tenantId,
                hospitalId,
                userId: actor.id,
                employeeName,
                department: resolvedDepartment,
                staffAttendanceId: attendance.id,
                locationName: "Offline Capture — Pending Verification",
                actionType,
                verificationMethod: "OFFLINE_PENDING_REVIEW",
                verificationStatus: "FLAGGED_REVIEW",
                serverTimestamp: serverNow,
                submitLatitude: payload.latitude !== undefined && Number.isFinite(Number(payload.latitude)) ? Number(payload.latitude) : null,
                submitLongitude: payload.longitude !== undefined && Number.isFinite(Number(payload.longitude)) ? Number(payload.longitude) : null,
                submitAccuracyMeters: payload.accuracyMeters !== undefined && Number.isFinite(Number(payload.accuracyMeters)) ? Number(payload.accuracyMeters) : null,
                deviceFingerprint: payload.deviceFingerprint || null,
                ipAddress: reqMeta.ipAddress || null,
                reviewNotes: reason
            }
        });

        const exceptionReq = await tx.attendanceExceptionRequest.create({
            data: {
                requestCode,
                tenantId,
                hospitalId,
                userId: actor.id,
                employeeName,
                department: resolvedDepartment,
                actionType,
                exceptionCategory: "INTERNET_INTERRUPTION",
                reason,
                supportingEvidence: `Offline sync ${attendanceNumber} captured at ${effectiveDate.toISOString()}`,
                requestedTimestamp: effectiveDate,
                status: "PENDING_REVIEW",
                linkedAttendanceId: attendance.id,
                linkedVerificationId: verification.id
            }
        });

        await tx.attendanceSecurityEvent.create({
            data: {
                tenantId,
                hospitalId,
                userId: actor.id,
                employeeName,
                actionType,
                eventType: "OFFLINE_PENDING_VERIFICATION",
                severity: "WARNING",
                message: `${employeeName} synced offline ${actionType} (${attendanceNumber}) marked strictly PENDING_VERIFICATION for Admin review.`,
                latitude: payload.latitude !== undefined && Number.isFinite(Number(payload.latitude)) ? Number(payload.latitude) : null,
                longitude: payload.longitude !== undefined && Number.isFinite(Number(payload.longitude)) ? Number(payload.longitude) : null,
                deviceFingerprint: payload.deviceFingerprint || null,
                ipAddress: reqMeta.ipAddress || null
            }
        });

        return { attendance, verification, exceptionReq };
    });

    await notifyAttendanceAdmins({
        tenantId,
        eventType: "ATTENDANCE_OFFLINE_PENDING_ALERT",
        title: "GBS Attendance Alert — Pending Offline Verification",
        message: `${employeeName} (${actor.role}) submitted an offline ${actionType} at ${hospitalName} (${attendanceNumber}). Status is PENDING_VERIFICATION until reviewed.`,
        severity: "WARNING",
        affectedRecord: attendanceNumber
    });

    return {
        queued: true,
        canonicalStatus: "PENDING_VERIFICATION",
        attendance: result.attendance,
        exceptionRequest: result.exceptionReq
    };
}

async function runMissedClockOutSweep({ hospitalId = null, referenceTime = null, actor = null } = {}) {
    const refNow = referenceTime ? new Date(referenceTime) : new Date();
    if (!Number.isFinite(refNow.getTime())) {
        throw new AppError("Invalid referenceTime for missed clock-out sweep.", 400, "INVALID_REFERENCE_TIME");
    }

    const hospitals = hospitalId
        ? await prisma.hospital.findMany({ where: { id: hospitalId }, select: { id: true, name: true } })
        : await prisma.hospital.findMany({ select: { id: true, name: true } });

    const flaggedRecords = [];
    let evaluatedCount = 0;

    for (const hosp of hospitals) {
        const policy = await getOrCreatePolicy(hosp.id);
        const tenant = await prisma.tenant.findFirst({
            where: { hospitalId: hosp.id },
            select: { id: true }
        });

        // Find all open active shifts (CLOCKED_IN or LATE, clockOutTime === null) for this hospital
        const openShifts = await prisma.staffAttendance.findMany({
            where: {
                clockOutTime: null,
                attendanceStatus: { in: ["CLOCKED_IN", "LATE"] },
                OR: [{ hospitalId: hosp.id }, { hospitalId: null }]
            },
            orderBy: { clockInDate: "asc" }
        });

        for (const shift of openShifts) {
            if (shift.hospitalId && shift.hospitalId !== hosp.id) continue;
            evaluatedCount += 1;

            const shiftPolicy = {
                officialReportingTime: shift.officialReportingTime || policy.officialReportingTime || "07:30",
                officialClosingTime: shift.officialClosingTime || policy.officialClosingTime || "17:00",
                clockOutGraceMinutes: policy.clockOutGraceMinutes ?? 30
            };

            const check = isMissedClockOutPastGrace(shift.clockInDate, refNow, shiftPolicy);
            if (!check.missed) continue;

            // CRITICAL RULE: NEVER fabricate a clockOutTime! Keep clockOutTime strictly null.
            const updated = await prisma.$transaction(async (tx) => {
                const row = await tx.staffAttendance.update({
                    where: { id: shift.id },
                    data: {
                        hospitalId: shift.hospitalId || hosp.id,
                        status: "MISSED_CLOCK_OUT",
                        attendanceStatus: "MISSED_CLOCK_OUT",
                        clockOutTime: null,
                        missedClockOutFlaggedAt: refNow
                    }
                });

                await tx.attendanceSecurityEvent.create({
                    data: {
                        tenantId: tenant?.id || null,
                        hospitalId: hosp.id,
                        userId: shift.staffId,
                        employeeName: shift.staffName,
                        locationId: shift.locationId || null,
                        actionType: "CLOCK_OUT",
                        eventType: "MISSED_CLOCK_OUT_FLAGGED",
                        severity: "HIGH",
                        message: `${shift.staffName} did not clock out by ${check.officialClosingTime} + ${check.clockOutGraceMinutes}m grace period (clock-in ${shift.clockInTime}). Flagged MISSED_CLOCK_OUT with no fabricated departure time.`,
                        metadata: {
                            attendanceId: shift.id,
                            attendanceNumber: shift.attendanceNumber,
                            clockInTime: shift.clockInTime,
                            officialClosingTime: check.officialClosingTime,
                            flaggedAt: refNow.toISOString()
                        }
                    }
                });

                await tx.auditLog.create({
                    data: {
                        userId: actor?.id || null,
                        role: actor?.role || "SYSTEM_SCHEDULER",
                        action: "ATTENDANCE_MISSED_CLOCK_OUT_FLAGGED",
                        module: "ATTENDANCE_SECURITY",
                        description: `Auto-flagged ${shift.staffName} (${shift.attendanceNumber}) as MISSED_CLOCK_OUT after ${check.officialClosingTime} + ${check.clockOutGraceMinutes}m grace period. Departure time intentionally left blank.`
                    }
                });

                return row;
            });

            const shiftDayStr = new Date(shift.clockInDate).toISOString().slice(0, 10);
            await notifyAttendanceAdmins({
                tenantId: tenant?.id || null,
                eventType: "ATTENDANCE_MISSED_CLOCK_OUT_ALERT",
                title: "GBS Attendance Alert — Missed Clock-Out",
                message: `${shift.staffName} (${shift.staffRole || shift.department}) clocked in at ${shift.clockInTime} on ${shiftDayStr} at ${hosp.name} and did not clock out after official closing time (${check.officialClosingTime} + ${check.clockOutGraceMinutes}m grace). Flagged MISSED_CLOCK_OUT at ${refNow.toISOString()}.`,
                severity: "HIGH",
                affectedRecord: shift.attendanceNumber,
                metadata: {
                    attendanceId: shift.id,
                    attendanceNumber: shift.attendanceNumber,
                    staffId: shift.staffId,
                    staffName: shift.staffName,
                    shiftDate: shiftDayStr,
                    clockInTime: shift.clockInTime,
                    officialClosingTime: check.officialClosingTime,
                    flaggedAt: refNow.toISOString()
                }
            });

            flaggedRecords.push(updated);
        }
    }

    return {
        evaluatedCount,
        flaggedCount: flaggedRecords.length,
        referenceTime: refNow.toISOString(),
        flaggedRecords
    };
}

async function getAdminAttendanceRegister(filters = {}, explicitHospitalId) {
    const { hospitalId, hospitalName } = await resolveScopeHospital(explicitHospitalId);
    const policy = await getOrCreatePolicy(hospitalId);

    const now = new Date();
    let rangeStart;
    let rangeEnd;
    let isSingleDay = true;

    if (filters.from || filters.to) {
        isSingleDay = false;
        const fromDate = filters.from ? new Date(filters.from) : new Date(now.getTime() - 7 * 86400000);
        const toDate = filters.to ? new Date(filters.to) : now;
        rangeStart = getUtcDayRange(fromDate).start;
        rangeEnd = getUtcDayRange(toDate).end;
    } else {
        const targetDate = filters.date ? new Date(filters.date) : now;
        const dayRange = getUtcDayRange(Number.isFinite(targetDate.getTime()) ? targetDate : now);
        rangeStart = dayRange.start;
        rangeEnd = dayRange.end;
    }

    const [attendanceRows, verifications, activeStaffUsers] = await Promise.all([
        prisma.staffAttendance.findMany({
            where: {
                clockInDate: { gte: rangeStart, lte: rangeEnd },
                OR: [{ hospitalId }, { hospitalId: null }]
            },
            orderBy: { createdAt: "desc" },
            take: 500
        }),
        prisma.attendanceVerificationRecord.findMany({
            where: {
                hospitalId,
                serverTimestamp: { gte: rangeStart, lte: rangeEnd }
            },
            orderBy: { serverTimestamp: "desc" },
            take: 500
        }),
        prisma.user.findMany({
            where: {
                active: true,
                role: { name: { notIn: ["PATIENT", "DEVELOPER"] } }
            },
            include: { role: true },
            orderBy: { firstName: "asc" },
            take: 500
        })
    ]);

    const verifByAttendanceId = new Map();
    for (const v of verifications) {
        if (!v.staffAttendanceId) continue;
        const arr = verifByAttendanceId.get(v.staffAttendanceId) || [];
        arr.push({
            id: v.id,
            actionType: v.actionType,
            verificationMethod: v.verificationMethod,
            verificationStatus: v.verificationStatus,
            locationName: v.locationName,
            serverTimestamp: v.serverTimestamp,
            submitLatitude: v.submitLatitude,
            submitLongitude: v.submitLongitude,
            submitAccuracyMeters: v.submitAccuracyMeters,
            submitDistanceMeters: v.submitDistanceMeters,
            photoSha256: v.photoSha256,
            photoProofData: v.photoProofData || null,
            hasPhotoProof: Boolean(v.photoProofData)
        });
        verifByAttendanceId.set(v.staffAttendanceId, arr);
    }

    const statusCounts = createEmptyStatusCounts();
    const staffIdsWithRecords = new Set();

    const mappedRows = attendanceRows.map((row) => {
        const canonicalStatus = resolveCanonicalStatusForRow(row);
        staffIdsWithRecords.add(row.staffId);
        if (statusCounts[canonicalStatus] !== undefined) {
            statusCounts[canonicalStatus] += 1;
        }
        return {
            id: row.id,
            attendanceNumber: row.attendanceNumber,
            staffId: row.staffId,
            staffName: row.staffName,
            staffRole: row.staffRole || row.department,
            department: row.department,
            locationId: row.locationId,
            locationName: row.locationName || row.workstationOrTerminal,
            clockInDate: row.clockInDate,
            clockInTime: row.clockInTime,
            clockOutTime: row.clockOutTime,
            canonicalStatus,
            legacyStatus: row.status,
            dutyStartNote: row.dutyStartNote,
            officialReportingTime: row.officialReportingTime || policy.officialReportingTime,
            officialClosingTime: row.officialClosingTime || policy.officialClosingTime,
            hoursWorked: row.hoursWorked,
            dutyDurationMinutes: row.dutyDurationMinutes,
            bypassedAt: row.bypassedAt,
            bypassReason: row.bypassReason,
            hadBypassEarlierToday: row.hadBypassEarlierToday,
            missedClockOutFlaggedAt: row.missedClockOutFlaggedAt,
            correctionReason: row.correctionReason,
            correctedBy: row.correctedBy,
            correctedAt: row.correctedAt,
            originalStatusBeforeCorrection: row.originalStatusBeforeCorrection,
            originalClockInTime: row.originalClockInTime,
            originalClockOutTime: row.originalClockOutTime,
            verifiedBy: row.verifiedBy,
            verifications: verifByAttendanceId.get(row.id) || []
        };
    });

    // Include NOT_CLOCKED_IN active staff rows for single-day live register view
    const notClockedInRows = [];
    if (isSingleDay) {
        for (const u of activeStaffUsers) {
            if (staffIdsWithRecords.has(u.id)) continue;
            statusCounts.NOT_CLOCKED_IN += 1;
            const fullName = `${u.firstName || ""} ${u.lastName || ""}`.trim() || u.email;
            const roleName = u.role?.name || "STAFF";
            notClockedInRows.push({
                id: `not-clocked-in-${u.id}`,
                attendanceNumber: null,
                staffId: u.id,
                staffName: fullName,
                staffRole: roleName,
                department: roleName,
                locationId: null,
                locationName: "Not Reported Yet",
                clockInDate: rangeStart,
                clockInTime: null,
                clockOutTime: null,
                canonicalStatus: "NOT_CLOCKED_IN",
                legacyStatus: "NOT_CLOCKED_IN",
                dutyStartNote: null,
                officialReportingTime: policy.officialReportingTime,
                officialClosingTime: policy.officialClosingTime,
                hoursWorked: 0,
                dutyDurationMinutes: 0,
                bypassedAt: null,
                bypassReason: null,
                hadBypassEarlierToday: false,
                missedClockOutFlaggedAt: null,
                correctionReason: null,
                correctedBy: null,
                correctedAt: null,
                originalStatusBeforeCorrection: null,
                verifications: []
            });
        }
    }

    let combinedRows = [...mappedRows, ...notClockedInRows];

    if (filters.status && String(filters.status).toUpperCase() !== "ALL") {
        const wanted = String(filters.status).toUpperCase();
        combinedRows = combinedRows.filter((r) => r.canonicalStatus === wanted);
    }
    if (filters.search && String(filters.search).trim()) {
        const q = String(filters.search).trim().toLowerCase();
        combinedRows = combinedRows.filter(
            (r) =>
                String(r.staffName || "").toLowerCase().includes(q) ||
                String(r.attendanceNumber || "").toLowerCase().includes(q) ||
                String(r.locationName || "").toLowerCase().includes(q)
        );
    }
    if (filters.department && String(filters.department).trim() && String(filters.department).toUpperCase() !== "ALL") {
        const dep = String(filters.department).trim().toUpperCase();
        combinedRows = combinedRows.filter((r) => String(r.department || "").toUpperCase() === dep);
    }
    if (filters.role && String(filters.role).trim() && String(filters.role).toUpperCase() !== "ALL") {
        const rName = String(filters.role).trim().toUpperCase();
        combinedRows = combinedRows.filter((r) => String(r.staffRole || "").toUpperCase() === rName);
    }
    if (filters.locationId && String(filters.locationId).trim() && String(filters.locationId).toUpperCase() !== "ALL") {
        const lid = String(filters.locationId).trim();
        combinedRows = combinedRows.filter((r) => r.locationId === lid);
    }

    return {
        hospitalId,
        institutionName: hospitalName,
        rangeStart: rangeStart.toISOString(),
        rangeEnd: rangeEnd.toISOString(),
        totalActiveStaff: activeStaffUsers.length,
        canonicalStatuses: CANONICAL_ATTENDANCE_STATUSES,
        statusCounts,
        dutySchedule: {
            officialReportingTime: policy.officialReportingTime,
            officialClosingTime: policy.officialClosingTime,
            lateArrivalGraceMinutes: policy.lateArrivalGraceMinutes,
            clockOutGraceMinutes: policy.clockOutGraceMinutes
        },
        count: combinedRows.length,
        records: combinedRows
    };
}

async function getAttendanceReports(filters = {}, explicitHospitalId) {
    const { hospitalId, hospitalName } = await resolveScopeHospital(explicitHospitalId);
    const policy = await getOrCreatePolicy(hospitalId);
    const period = ["daily", "weekly", "monthly"].includes(String(filters.period || "daily").toLowerCase())
        ? String(filters.period || "daily").toLowerCase()
        : "daily";

    const anchor = filters.date ? new Date(filters.date) : new Date();
    const validAnchor = Number.isFinite(anchor.getTime()) ? anchor : new Date();

    let rangeStart;
    let rangeEnd;
    if (period === "daily") {
        const day = getUtcDayRange(validAnchor);
        rangeStart = day.start;
        rangeEnd = day.end;
    } else if (period === "weekly") {
        const startDay = new Date(Date.UTC(validAnchor.getUTCFullYear(), validAnchor.getUTCMonth(), validAnchor.getUTCDate() - 6, 0, 0, 0, 0));
        rangeStart = startDay;
        rangeEnd = getUtcDayRange(validAnchor).end;
    } else {
        const startMonth = new Date(Date.UTC(validAnchor.getUTCFullYear(), validAnchor.getUTCMonth(), 1, 0, 0, 0, 0));
        const endMonth = new Date(Date.UTC(validAnchor.getUTCFullYear(), validAnchor.getUTCMonth() + 1, 0, 23, 59, 59, 999));
        rangeStart = startMonth;
        rangeEnd = endMonth;
    }

    const where = {
        clockInDate: { gte: rangeStart, lte: rangeEnd },
        OR: [{ hospitalId }, { hospitalId: null }]
    };
    if (filters.department && String(filters.department).toUpperCase() !== "ALL") {
        where.department = String(filters.department).toUpperCase();
    }
    if (filters.locationId && String(filters.locationId).toUpperCase() !== "ALL") {
        where.locationId = String(filters.locationId);
    }

    const [rows, activeStaffCount] = await Promise.all([
        prisma.staffAttendance.findMany({
            where,
            orderBy: { clockInDate: "asc" },
            take: 2000
        }),
        prisma.user.count({
            where: {
                active: true,
                role: { name: { notIn: ["PATIENT", "DEVELOPER"] } }
            }
        })
    ]);

    const statusCounts = createEmptyStatusCounts();
    const dailyMap = new Map();
    const staffMap = new Map();
    let totalDutyMinutes = 0;
    let verifiedPresentCount = 0;
    let onTimeCount = 0;
    let lateCount = 0;

    for (const row of rows) {
        const st = resolveCanonicalStatusForRow(row);
        if (statusCounts[st] !== undefined) statusCounts[st] += 1;

        const mins = Number(row.dutyDurationMinutes || Math.round(Number(row.hoursWorked || 0) * 60));
        totalDutyMinutes += mins;

        if (["CLOCKED_IN", "LATE", "CLOCKED_OUT", "MISSED_CLOCK_OUT", "APPROVED_CORRECTION"].includes(st)) {
            verifiedPresentCount += 1;
            if (st === "LATE") lateCount += 1;
            else onTimeCount += 1;
        }

        const dayKey = new Date(row.clockInDate).toISOString().slice(0, 10);
        if (!dailyMap.has(dayKey)) {
            dailyMap.set(dayKey, { date: dayKey, totalRecords: 0, ...createEmptyStatusCounts(), totalDutyMinutes: 0 });
        }
        const dayBucket = dailyMap.get(dayKey);
        dayBucket.totalRecords += 1;
        if (dayBucket[st] !== undefined) dayBucket[st] += 1;
        dayBucket.totalDutyMinutes += mins;

        if (!staffMap.has(row.staffId)) {
            staffMap.set(row.staffId, {
                staffId: row.staffId,
                staffName: row.staffName,
                staffRole: row.staffRole || row.department,
                department: row.department,
                totalEntries: 0,
                clockedInOrOut: 0,
                lateArrivals: 0,
                bypasses: 0,
                missedClockOuts: 0,
                approvedCorrections: 0,
                pendingVerifications: 0,
                totalDutyMinutes: 0,
                totalHoursWorked: 0
            });
        }
        const s = staffMap.get(row.staffId);
        s.totalEntries += 1;
        s.totalDutyMinutes += mins;
        s.totalHoursWorked = Number((s.totalDutyMinutes / 60).toFixed(2));
        if (st === "CLOCKED_IN" || st === "CLOCKED_OUT") s.clockedInOrOut += 1;
        if (st === "LATE") s.lateArrivals += 1;
        if (st === "BYPASSED" || row.hadBypassEarlierToday) s.bypasses += 1;
        if (st === "MISSED_CLOCK_OUT") s.missedClockOuts += 1;
        if (st === "APPROVED_CORRECTION") s.approvedCorrections += 1;
        if (st === "PENDING_VERIFICATION") s.pendingVerifications += 1;
    }

    const punctualityRatePct =
        verifiedPresentCount > 0 ? Number(((onTimeCount / verifiedPresentCount) * 100).toFixed(1)) : 0;

    return {
        hospitalId,
        institutionName: hospitalName,
        period,
        rangeStart: rangeStart.toISOString(),
        rangeEnd: rangeEnd.toISOString(),
        dutySchedule: {
            officialReportingTime: policy.officialReportingTime,
            officialClosingTime: policy.officialClosingTime,
            lateArrivalGraceMinutes: policy.lateArrivalGraceMinutes,
            clockOutGraceMinutes: policy.clockOutGraceMinutes
        },
        summary: {
            totalActiveStaff: activeStaffCount,
            totalRecords: rows.length,
            verifiedPresentCount,
            onTimeCount,
            lateCount,
            punctualityRatePct,
            totalDutyMinutes,
            totalHoursWorked: Number((totalDutyMinutes / 60).toFixed(2)),
            statusCounts
        },
        dailyBreakdown: Array.from(dailyMap.values()),
        staffSummary: Array.from(staffMap.values())
    };
}

async function correctAttendanceRecord(recordId, payload = {}, reviewer, explicitHospitalId) {
    const { hospitalId, tenantId } = await resolveScopeHospital(explicitHospitalId);
    const correctionReason = String(payload.correctionReason || payload.reason || "").trim();
    if (correctionReason.length < 6) {
        throw new AppError(
            "A mandatory correction reason (at least 6 characters) is required to amend an attendance record.",
            400,
            "MISSING_CORRECTION_REASON"
        );
    }

    const existing = await prisma.staffAttendance.findUnique({ where: { id: recordId } });
    if (!existing) {
        throw new AppError("Attendance record not found.", 404, "ATTENDANCE_RECORD_NOT_FOUND");
    }
    if (existing.hospitalId && existing.hospitalId !== hospitalId) {
        throw new AppError("Cross-organization attendance correction denied.", 403, "FORBIDDEN_TENANT_ISOLATION");
    }

    const nextClockInTime = payload.clockInTime !== undefined && payload.clockInTime !== null && String(payload.clockInTime).trim() !== ""
        ? String(payload.clockInTime).trim()
        : existing.clockInTime;
    const nextClockOutTime = payload.clockOutTime !== undefined && payload.clockOutTime !== null && String(payload.clockOutTime).trim() !== ""
        ? String(payload.clockOutTime).trim()
        : existing.clockOutTime;

    if (payload.clockInTime !== undefined && payload.clockInTime !== "" && !isValidHHMM(nextClockInTime)) {
        throw new AppError("Corrected clockInTime must be in HH:MM 24-hour format.", 400, "INVALID_TIME_FORMAT");
    }
    if (payload.clockOutTime !== undefined && payload.clockOutTime !== "" && !isValidHHMM(nextClockOutTime)) {
        throw new AppError("Corrected clockOutTime must be in HH:MM 24-hour format.", 400, "INVALID_TIME_FORMAT");
    }

    const recomputed = computeDutyDurationFromHHMM(nextClockInTime, nextClockOutTime);
    const reviewerName = formatActorName(reviewer);
    const now = new Date();
    const originalStatus = existing.originalStatusBeforeCorrection || resolveCanonicalStatusForRow(existing);

    const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.staffAttendance.update({
            where: { id: recordId },
            data: {
                hospitalId: existing.hospitalId || hospitalId,
                clockInTime: nextClockInTime,
                clockOutTime: nextClockOutTime,
                status: "APPROVED_CORRECTION",
                attendanceStatus: "APPROVED_CORRECTION",
                hoursWorked: recomputed ? recomputed.hoursWorked : existing.hoursWorked,
                dutyDurationMinutes: recomputed ? recomputed.dutyDurationMinutes : existing.dutyDurationMinutes,
                correctionReason,
                correctedBy: reviewerName,
                correctedAt: now,
                // Preserve first original history immutably
                originalStatusBeforeCorrection: originalStatus,
                originalClockInTime: existing.originalClockInTime ?? existing.clockInTime,
                originalClockOutTime: existing.originalClockOutTime !== undefined && existing.originalClockOutTime !== null
                    ? existing.originalClockOutTime
                    : existing.clockOutTime,
                verifiedBy: `${existing.verifiedBy || "SYSTEM"} | CORRECTED_BY:${reviewerName}`
            }
        });

        await tx.attendanceSecurityEvent.create({
            data: {
                tenantId,
                hospitalId,
                userId: existing.staffId,
                employeeName: existing.staffName,
                locationId: existing.locationId || null,
                actionType: "CORRECTION",
                eventType: "ATTENDANCE_RECORD_CORRECTED",
                severity: "WARNING",
                message: `${reviewerName} amended attendance ${existing.attendanceNumber} (${originalStatus} -> APPROVED_CORRECTION). Reason: ${correctionReason}`,
                metadata: {
                    recordId,
                    originalStatus,
                    originalClockInTime: existing.originalClockInTime ?? existing.clockInTime,
                    originalClockOutTime: existing.originalClockOutTime ?? existing.clockOutTime,
                    newClockInTime: nextClockInTime,
                    newClockOutTime: nextClockOutTime,
                    correctionReason
                }
            }
        });

        await tx.auditLog.create({
            data: {
                userId: reviewer?.id || null,
                role: reviewer?.role || null,
                action: "ATTENDANCE_RECORD_CORRECTED",
                module: "ATTENDANCE_SECURITY",
                description: `Admin ${reviewerName} corrected attendance ${existing.attendanceNumber} for ${existing.staffName} (${originalStatus} -> APPROVED_CORRECTION). Reason: ${correctionReason}`
            }
        });

        return row;
    });

    await notifyStaffUser({
        userId: existing.staffId,
        tenantId,
        eventType: "ATTENDANCE_RECORD_CORRECTED",
        title: "Attendance Record Updated by Administrator",
        message: `Your attendance record ${existing.attendanceNumber} was updated to APPROVED_CORRECTION by ${reviewerName}. Reason: ${correctionReason}`,
        severity: "INFO",
        affectedRecord: existing.attendanceNumber
    });

    return updated;
}

module.exports = {
    getOrCreatePolicy,
    updatePolicy,
    listLocations,
    createLocation,
    updateLocation,
    listAssignments,
    assignEmployeeToLocation,
    removeAssignment,
    getMyAttendanceSecurityStatus,
    authorizeCaptureSession,
    submitVerifiedAttendance,
    recordAttendanceBypass,
    submitOfflinePendingAttendance,
    runMissedClockOutSweep,
    getAdminAttendanceRegister,
    getAttendanceReports,
    correctAttendanceRecord,
    submitExceptionRequest,
    listExceptionRequests,
    reviewExceptionRequest,
    getSecurityEvents,
    getVerificationHistory,
    getAttendanceSecuritySummary
};
