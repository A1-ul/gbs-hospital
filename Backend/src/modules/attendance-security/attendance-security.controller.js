"use strict";

/*
================================================================================
GBS HOSPITAL MANAGEMENT SYSTEM
UNIVERSAL GEOLOCATION & CAMERA ATTENDANCE SECURITY CONTROLLER (CommonJS Only)
LOCATION: Backend/src/modules/attendance-security/attendance-security.controller.js
================================================================================
*/

const service = require("./attendance-security.service");
const { rcce } = require("../../core/gbs-rcce.bootstrap");

function getHospitalFromReq(req) {
    return req.query?.hospitalId || req.body?.hospitalId || req.user?.hospitalId || undefined;
}

function getReqMeta(req) {
    return {
        ipAddress: req.ip || req.connection?.remoteAddress || null
    };
}

async function getMyStatus(req, res, next) {
    try {
        const data = await service.getMyAttendanceSecurityStatus(req.user, getHospitalFromReq(req));
        return res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

async function authorizeCapture(req, res, next) {
    try {
        const data = await service.authorizeCaptureSession(req.body || {}, req.user, getReqMeta(req));
        return res.rcceSuccess("ATTENDANCE_CAPTURE_AUTHORIZED", data, { httpStatus: 200 });
    } catch (error) {
        next(error);
    }
}

async function submitClockIn(req, res, next) {
    try {
        const data = await service.submitVerifiedAttendance("CLOCK_IN", req.body || {}, req.user, getReqMeta(req));
        try {
            await rcce.events.publish({
                eventCode: "ATTENDANCE_CLOCK_IN_VERIFIED",
                domain: "ATTENDANCE_SECURITY",
                actorUserId: req.user.id,
                actorRole: req.user.role,
                affectedRecord: data.attendance?.attendanceNumber || data.verification?.id,
                severity: "INFO",
                requestId: req.requestId
            });
        } catch (_pubErr) {}
        return res.rcceSuccess("ATTENDANCE_CLOCK_IN_VERIFIED", data, { httpStatus: 201 });
    } catch (error) {
        next(error);
    }
}

async function submitClockOut(req, res, next) {
    try {
        const data = await service.submitVerifiedAttendance("CLOCK_OUT", req.body || {}, req.user, getReqMeta(req));
        try {
            await rcce.events.publish({
                eventCode: "ATTENDANCE_CLOCK_OUT_VERIFIED",
                domain: "ATTENDANCE_SECURITY",
                actorUserId: req.user.id,
                actorRole: req.user.role,
                affectedRecord: data.attendance?.attendanceNumber || data.verification?.id,
                severity: "INFO",
                requestId: req.requestId
            });
        } catch (_pubErr) {}
        return res.rcceSuccess("ATTENDANCE_CLOCK_OUT_VERIFIED", data, { httpStatus: 200 });
    } catch (error) {
        next(error);
    }
}

async function submitException(req, res, next) {
    try {
        const data = await service.submitExceptionRequest(req.body || {}, req.user, getReqMeta(req));
        try {
            await rcce.events.publish({
                eventCode: "ATTENDANCE_EXCEPTION_SUBMITTED",
                domain: "ATTENDANCE_SECURITY",
                actorUserId: req.user.id,
                actorRole: req.user.role,
                affectedRecord: data.requestCode,
                severity: "WARNING",
                requestId: req.requestId,
                notifications: [
                    {
                        recipientRole: "ADMINISTRATOR",
                        title: "Attendance Exception Awaiting Review",
                        message: `${data.employeeName} requested ${data.actionType} exception (${data.exceptionCategory}).`,
                        severity: "WARNING",
                        affectedRecord: data.requestCode
                    }
                ]
            });
        } catch (_pubErr) {}
        return res.rcceSuccess("ATTENDANCE_EXCEPTION_SUBMITTED", data, { httpStatus: 201 });
    } catch (error) {
        next(error);
    }
}

async function getMyExceptions(req, res, next) {
    try {
        const data = await service.listExceptionRequests(
            { status: req.query?.status, userId: req.user.id },
            getHospitalFromReq(req)
        );
        return res.status(200).json({ success: true, count: data.length, data });
    } catch (error) {
        next(error);
    }
}

async function getSummary(req, res, next) {
    try {
        const data = await service.getAttendanceSecuritySummary(getHospitalFromReq(req));
        return res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

async function listLocations(req, res, next) {
    try {
        const data = await service.listLocations(getHospitalFromReq(req));
        return res.status(200).json({ success: true, count: data.length, data });
    } catch (error) {
        next(error);
    }
}

async function createLocation(req, res, next) {
    try {
        const data = await service.createLocation(req.body || {}, req.user, getHospitalFromReq(req));
        return res.rcceSuccess("ATTENDANCE_LOCATION_SAVED", data, { httpStatus: 201 });
    } catch (error) {
        next(error);
    }
}

async function updateLocation(req, res, next) {
    try {
        const data = await service.updateLocation(req.params.id, req.body || {}, req.user, getHospitalFromReq(req));
        return res.rcceSuccess("RECORD_UPDATED", data, { httpStatus: 200 });
    } catch (error) {
        next(error);
    }
}

async function getPolicy(req, res, next) {
    try {
        const data = await service.getOrCreatePolicy(getHospitalFromReq(req));
        return res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

async function updatePolicy(req, res, next) {
    try {
        const data = await service.updatePolicy(req.body || {}, req.user, getHospitalFromReq(req));
        return res.rcceSuccess("ATTENDANCE_POLICY_UPDATED", data, { httpStatus: 200 });
    } catch (error) {
        next(error);
    }
}

async function listAssignments(req, res, next) {
    try {
        const data = await service.listAssignments(getHospitalFromReq(req));
        return res.status(200).json({ success: true, count: data.length, data });
    } catch (error) {
        next(error);
    }
}

async function createAssignment(req, res, next) {
    try {
        const data = await service.assignEmployeeToLocation(req.body || {}, req.user, getHospitalFromReq(req));
        return res.rcceSuccess("CREATED", data, { httpStatus: 201 });
    } catch (error) {
        next(error);
    }
}

async function deleteAssignment(req, res, next) {
    try {
        const data = await service.removeAssignment(req.params.id, req.user, getHospitalFromReq(req));
        return res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

async function listSecurityEvents(req, res, next) {
    try {
        const data = await service.getSecurityEvents(req.query || {}, getHospitalFromReq(req));
        return res.status(200).json({ success: true, count: data.length, data });
    } catch (error) {
        next(error);
    }
}

async function listVerifications(req, res, next) {
    try {
        const data = await service.getVerificationHistory(req.query || {}, getHospitalFromReq(req));
        return res.status(200).json({ success: true, count: data.length, data });
    } catch (error) {
        next(error);
    }
}

async function listExceptions(req, res, next) {
    try {
        const data = await service.listExceptionRequests(
            { status: req.query?.status },
            getHospitalFromReq(req)
        );
        return res.status(200).json({ success: true, count: data.length, data });
    } catch (error) {
        next(error);
    }
}

async function reviewException(req, res, next) {
    try {
        const data = await service.reviewExceptionRequest(req.params.id, req.body || {}, req.user, getHospitalFromReq(req));
        try {
            await rcce.events.publish({
                eventCode: "ATTENDANCE_EXCEPTION_REVIEWED",
                domain: "ATTENDANCE_SECURITY",
                actorUserId: req.user.id,
                actorRole: req.user.role,
                affectedRecord: data.requestCode,
                severity: "INFO",
                requestId: req.requestId,
                notifications: [
                    {
                        recipientUserId: data.userId,
                        title: `Attendance Exception ${data.status}`,
                        message: `Your attendance exception ${data.requestCode} was ${data.status} (Ref: ${data.auditReference}).`,
                        severity: data.status === "APPROVED" ? "SUCCESS" : "WARNING",
                        affectedRecord: data.requestCode
                    }
                ]
            });
        } catch (_pubErr) {}
        return res.rcceSuccess("ATTENDANCE_EXCEPTION_REVIEWED", data, { httpStatus: 200 });
    } catch (error) {
        next(error);
    }
}

async function recordBypass(req, res, next) {
    try {
        const data = await service.recordAttendanceBypass(req.body || {}, req.user, getReqMeta(req));
        try {
            await rcce.events.publish({
                eventCode: "ATTENDANCE_BYPASSED",
                domain: "ATTENDANCE_SECURITY",
                actorUserId: req.user.id,
                actorRole: req.user.role,
                affectedRecord: data.attendance?.attendanceNumber,
                severity: "WARNING",
                requestId: req.requestId
            });
        } catch (_pubErr) {}
        return res.rcceSuccess("ATTENDANCE_BYPASSED", data, { httpStatus: 201 });
    } catch (error) {
        next(error);
    }
}

async function submitOfflinePending(req, res, next) {
    try {
        const data = await service.submitOfflinePendingAttendance(req.body || {}, req.user, getReqMeta(req));
        return res.rcceSuccess("ATTENDANCE_OFFLINE_QUEUED", data, { httpStatus: 201 });
    } catch (error) {
        next(error);
    }
}

async function getAdminRegister(req, res, next) {
    try {
        const data = await service.getAdminAttendanceRegister(req.query || {}, getHospitalFromReq(req));
        return res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

async function getReports(req, res, next) {
    try {
        const data = await service.getAttendanceReports(req.query || {}, getHospitalFromReq(req));
        return res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

async function correctRecord(req, res, next) {
    try {
        const data = await service.correctAttendanceRecord(
            req.params.id,
            req.body || {},
            req.user,
            getHospitalFromReq(req)
        );
        return res.rcceSuccess("ATTENDANCE_RECORD_CORRECTED", data, { httpStatus: 200 });
    } catch (error) {
        next(error);
    }
}

async function runMissedClockOutJob(req, res, next) {
    try {
        const data = await service.runMissedClockOutSweep({
            hospitalId: getHospitalFromReq(req),
            referenceTime: req.body?.referenceTime || null,
            actor: req.user
        });
        return res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getMyStatus,
    authorizeCapture,
    submitClockIn,
    submitClockOut,
    recordBypass,
    submitOfflinePending,
    submitException,
    getMyExceptions,
    getSummary,
    getAdminRegister,
    getReports,
    correctRecord,
    runMissedClockOutJob,
    listLocations,
    createLocation,
    updateLocation,
    getPolicy,
    updatePolicy,
    listAssignments,
    createAssignment,
    deleteAssignment,
    listSecurityEvents,
    listVerifications,
    listExceptions,
    reviewException
};
