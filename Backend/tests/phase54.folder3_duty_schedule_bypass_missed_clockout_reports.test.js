"use strict";

/*
================================================================================
GBS HOSPITAL MANAGEMENT SYSTEM
PHASE 54 (FOLDER 3 — PHASE 3.3):
DUTY SCHEDULE, POST-LOGIN GATE STATUS, BYPASS + ADMIN ALERT, RETAINED BYPASS
HISTORY, SCHEDULED MISSED CLOCK-OUT SWEEP (ZERO FABRICATED DEPARTURE TIME),
OFFLINE PENDING QUEUE, LIVE 8-STATUS ADMIN REGISTER, DAILY/WEEKLY/MONTHLY
REPORTS & AUTHORIZED CORRECTION WITH PRESERVED ORIGINAL HISTORY
CommonJS Only — Real PostgreSQL 18 Verification
LOCATION: Backend/tests/phase54.folder3_duty_schedule_bypass_missed_clockout_reports.test.js
================================================================================
*/

const crypto = require("crypto");
const request = require("supertest");
const app = require("../src/app");
const prisma = require("../src/core/database/prisma.client");

const ADMIN_EMAIL = "admin@gbs.com";
const ADMIN_PASS = process.env.BOOTSTRAP_ADMIN_PASSWORD || "Admin123";

function makeUniqueLivePhoto(seedLabel) {
    const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
    const uniqueBytes = Buffer.from(`GBS_P54_CAM_${seedLabel}_${crypto.randomBytes(120).toString("hex")}`, "utf8");
    const jpegEnd = Buffer.from([0xff, 0xd9]);
    return `data:image/jpeg;base64,${Buffer.concat([jpegHeader, uniqueBytes, jpegEnd]).toString("base64")}`;
}

describe("Phase 54: Folder 3 — Duty Schedule, Bypass Alerts, Missed Clock-Out, 8-Status Register & Reports", () => {
    let adminToken;
    let staff1Token;
    let staff1UserId;
    let staff2Token;
    let staff2UserId;
    let hospitalId;
    let originalPolicySnapshot = null;
    let testLocationId;

    const tag = Date.now().toString(36);
    const staff1Email = `p54.doc.${tag}@gbs-test.local`;
    const staff2Email = `p54.nurse.${tag}@gbs-test.local`;
    const staffPass = "Folder3Engine@2026!";

    const CAMPUS_COORD = { lat: 5.6039, lng: -0.1871 };

    let bypassAttendanceId;
    let verifiedClockInAttendanceId;
    let missedClockOutAttendanceId;
    let offlinePendingAttendanceId;

    beforeAll(async () => {
        const adminLogin = await request(app)
            .post("/api/v1/auth/login")
            .send({ email: ADMIN_EMAIL, password: ADMIN_PASS });
        expect(adminLogin.statusCode).toBe(200);
        adminToken = adminLogin.body.data.token;

        const mainHospital = await prisma.hospital.findFirst({ orderBy: { createdAt: "asc" } });
        expect(mainHospital).toBeTruthy();
        hospitalId = mainHospital.id;

        // Snapshot existing hospital attendance policy so we restore cleanly after tests
        const currentPolicy = await prisma.attendancePolicyConfiguration.findUnique({ where: { hospitalId } });
        if (currentPolicy) {
            originalPolicySnapshot = {
                officialReportingTime: currentPolicy.officialReportingTime,
                officialClosingTime: currentPolicy.officialClosingTime,
                lateArrivalGraceMinutes: currentPolicy.lateArrivalGraceMinutes,
                clockOutGraceMinutes: currentPolicy.clockOutGraceMinutes,
                clockOutReminderEnabled: currentPolicy.clockOutReminderEnabled,
                requirePostLoginGate: currentPolicy.requirePostLoginGate,
                allowOfflineExceptionQueue: currentPolicy.allowOfflineExceptionQueue
            };
        }

        // Create & approve 2 fresh hospital staff accounts
        for (const spec of [
            { email: staff1Email, role: "DOCTOR", first: "Abena", last: `Doc54_${tag}` },
            { email: staff2Email, role: "NURSE", first: "Kojo", last: `Nurse54_${tag}` }
        ]) {
            const su = await request(app)
                .post("/api/v1/auth/signup")
                .send({ firstName: spec.first, lastName: spec.last, email: spec.email, password: staffPass, role: spec.role });
            expect(su.statusCode).toBe(201);
            const uid = su.body.data.id;

            const approveRes = await request(app)
                .patch(`/api/v1/users/${uid}/approve`)
                .set("Authorization", `Bearer ${adminToken}`)
                .send({});
            expect(approveRes.statusCode).toBe(200);

            const loginRes = await request(app)
                .post("/api/v1/auth/login")
                .send({ email: spec.email, password: staffPass });
            expect(loginRes.statusCode).toBe(200);

            if (spec.role === "DOCTOR") {
                staff1UserId = uid;
                staff1Token = loginRes.body.data.token;
            } else {
                staff2UserId = uid;
                staff2Token = loginRes.body.data.token;
            }
        }

        // Configure an active geofence location for our test hospital
        const locRes = await request(app)
            .post("/api/v1/attendance-security/locations")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                hospitalId,
                name: `Folder 3 Verification Wing ${tag}`,
                branchCode: `F3_${tag.slice(-4).toUpperCase()}`,
                address: "Accra Medical Campus",
                latitude: CAMPUS_COORD.lat,
                longitude: CAMPUS_COORD.lng,
                radiusMeters: 120,
                maxAccuracyMeters: 50
            });
        expect(locRes.statusCode).toBe(201);
        testLocationId = locRes.body.data.id;
    });

    afterAll(async () => {
        const userIds = [staff1UserId, staff2UserId].filter(Boolean);
        if (userIds.length) {
            await prisma.attendanceVerificationRecord.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
            await prisma.attendanceCaptureSession.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
            await prisma.attendanceSecurityEvent.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
            await prisma.attendanceExceptionRequest.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
            await prisma.employeeAttendanceLocationAssignment.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
            await prisma.staffAttendance.deleteMany({ where: { staffId: { in: userIds } } }).catch(() => {});
            await prisma.systemNotification.deleteMany({ where: { recipientUserId: { in: userIds } } }).catch(() => {});
            await prisma.systemNotification.deleteMany({
                where: {
                    eventType: { in: ["ATTENDANCE_BYPASS_ALERT", "ATTENDANCE_MISSED_CLOCK_OUT_ALERT", "ATTENDANCE_OFFLINE_PENDING_ALERT"] },
                    message: { contains: tag }
                }
            }).catch(() => {});
            await prisma.session.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
            await prisma.user.deleteMany({ where: { id: { in: userIds } } }).catch(() => {});
        }
        if (testLocationId) {
            await prisma.organizationAttendanceLocation.delete({ where: { id: testLocationId } }).catch(() => {});
        }
        if (originalPolicySnapshot && hospitalId) {
            await prisma.attendancePolicyConfiguration.update({
                where: { hospitalId },
                data: originalPolicySnapshot
            }).catch(() => {});
        }
    });

    test("1. Admin configures official duty schedule & my-status enforces post-login gate before reporting", async () => {
        // Invalid HH:MM format rejected cleanly
        const badTimeRes = await request(app)
            .put("/api/v1/attendance-security/policy")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId, officialReportingTime: "25:99" });
        expect(badTimeRes.statusCode).toBe(400);

        const policyRes = await request(app)
            .put("/api/v1/attendance-security/policy")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                hospitalId,
                enforceGeofence: true,
                requireLiveCamera: true,
                officialReportingTime: "00:01",
                officialClosingTime: "17:00",
                lateArrivalGraceMinutes: 0,
                clockOutGraceMinutes: 30,
                clockOutReminderEnabled: true,
                requirePostLoginGate: true,
                allowOfflineExceptionQueue: true,
                institutionTimezone: "UTC"
            });
        expect(policyRes.statusCode).toBe(200);
        expect(policyRes.body.data.officialReportingTime).toBe("00:01");
        expect(policyRes.body.data.officialClosingTime).toBe("17:00");
        expect(policyRes.body.data.clockOutGraceMinutes).toBe(30);

        const statusRes = await request(app)
            .get(`/api/v1/attendance-security/my-status?hospitalId=${hospitalId}`)
            .set("Authorization", `Bearer ${staff1Token}`);
        expect(statusRes.statusCode).toBe(200);
        expect(statusRes.body.data.todayStatus.canonicalStatus).toBe("NOT_CLOCKED_IN");
        expect(statusRes.body.data.todayStatus.requiresPostLoginGate).toBe(true);
        expect(statusRes.body.data.dutySchedule.officialReportingTime).toBe("00:01");
        expect(statusRes.body.data.dutySchedule.officialClosingTime).toBe("17:00");
        expect(statusRes.body.data.outsideWorkplaceMessage).toContain("Workplace location not verified");
    });

    test("2. Staff Bypass records BYPASSED (never marks present), unlocks dashboard, and triggers automatic Admin Alert notification", async () => {
        const bypassRes = await request(app)
            .post("/api/v1/attendance-security/bypass")
            .set("Authorization", `Bearer ${staff1Token}`)
            .send({
                hospitalId,
                reason: `Accessing urgent ward chart remotely before campus arrival ${tag}`,
                latitude: 5.75,
                longitude: -0.25,
                accuracyMeters: 15
            });
        expect(bypassRes.statusCode).toBe(201);
        expect(bypassRes.body.data.bypassed).toBe(true);
        expect(bypassRes.body.data.markedPresent).toBe(false);
        expect(bypassRes.body.data.canonicalStatus).toBe("BYPASSED");
        expect(bypassRes.body.data.adminAlertDispatched).toBe(true);
        bypassAttendanceId = bypassRes.body.data.attendance.id;

        // Verify automatic SystemNotification to ADMINISTRATOR exists in PostgreSQL
        const adminAlerts = await prisma.systemNotification.findMany({
            where: {
                eventType: "ATTENDANCE_BYPASS_ALERT",
                recipientRole: "ADMINISTRATOR",
                affectedRecord: bypassRes.body.data.attendance.attendanceNumber
            }
        });
        expect(adminAlerts.length).toBeGreaterThanOrEqual(1);
        expect(adminAlerts[0].title).toBe("GBS Attendance Alert — Bypass");

        // Post-login gate should no longer block after bypass, and bypassedToday must be true
        const statusAfter = await request(app)
            .get(`/api/v1/attendance-security/my-status?hospitalId=${hospitalId}`)
            .set("Authorization", `Bearer ${staff1Token}`);
        expect(statusAfter.statusCode).toBe(200);
        expect(statusAfter.body.data.todayStatus.canonicalStatus).toBe("BYPASSED");
        expect(statusAfter.body.data.todayStatus.bypassedToday).toBe(true);
        expect(statusAfter.body.data.todayStatus.isClockedIn).toBe(false);
        expect(statusAfter.body.data.todayStatus.requiresPostLoginGate).toBe(false);
    });

    test("3. Bypassed staff can later complete verified Clock-In with dutyStartNote while original BYPASSED history is retained", async () => {
        const authRes = await request(app)
            .post("/api/v1/attendance-security/authorize-capture")
            .set("Authorization", `Bearer ${staff1Token}`)
            .send({
                hospitalId,
                actionType: "CLOCK_IN",
                latitude: CAMPUS_COORD.lat,
                longitude: CAMPUS_COORD.lng,
                accuracyMeters: 12,
                readingTimestamp: Date.now()
            });
        expect(authRes.statusCode).toBe(200);
        expect(authRes.body.data.captureToken).toBeTruthy();

        const clockInRes = await request(app)
            .post("/api/v1/attendance-security/clock-in")
            .set("Authorization", `Bearer ${staff1Token}`)
            .send({
                hospitalId,
                captureToken: authRes.body.data.captureToken,
                photoProofData: makeUniqueLivePhoto(`s1_in_${tag}`),
                latitude: CAMPUS_COORD.lat,
                longitude: CAMPUS_COORD.lng,
                accuracyMeters: 12,
                readingTimestamp: Date.now(),
                dutyStartNote: `Pediatric Ward Round ${tag}`
            });
        expect(clockInRes.statusCode).toBe(201);
        const att = clockInRes.body.data.attendance;
        verifiedClockInAttendanceId = att.id;
        expect(["CLOCKED_IN", "LATE"]).toContain(att.attendanceStatus);
        expect(att.hadBypassEarlierToday).toBe(true);
        expect(att.dutyStartNote).toBe(`Pediatric Ward Round ${tag}`);

        // Confirm the original BYPASSED row still exists untouched in PostgreSQL!
        const originalBypassRow = await prisma.staffAttendance.findUnique({ where: { id: bypassAttendanceId } });
        expect(originalBypassRow).toBeTruthy();
        expect(originalBypassRow.attendanceStatus).toBe("BYPASSED");
    });

    test("4. Scheduled Missed Clock-Out sweep flags overdue open shifts WITHOUT fabricating clockOutTime & alerts Admin", async () => {
        // Staff 2 clocks in cleanly at campus
        const auth2 = await request(app)
            .post("/api/v1/attendance-security/authorize-capture")
            .set("Authorization", `Bearer ${staff2Token}`)
            .send({
                hospitalId,
                actionType: "CLOCK_IN",
                latitude: CAMPUS_COORD.lat,
                longitude: CAMPUS_COORD.lng,
                accuracyMeters: 10,
                readingTimestamp: Date.now()
            });
        expect(auth2.statusCode).toBe(200);

        const in2 = await request(app)
            .post("/api/v1/attendance-security/clock-in")
            .set("Authorization", `Bearer ${staff2Token}`)
            .send({
                hospitalId,
                captureToken: auth2.body.data.captureToken,
                photoProofData: makeUniqueLivePhoto(`s2_in_${tag}`),
                latitude: CAMPUS_COORD.lat,
                longitude: CAMPUS_COORD.lng,
                accuracyMeters: 10,
                readingTimestamp: Date.now(),
                dutyStartNote: `Emergency Triage Shift ${tag}`
            });
        expect(in2.statusCode).toBe(201);
        missedClockOutAttendanceId = in2.body.data.attendance.id;

        // Run missed clock-out sweep with referenceTime 24 hours in the future (strictly past closing + grace)
        const futureRef = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        const sweepRes = await request(app)
            .post("/api/v1/attendance-security/missed-clock-out/run")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId, referenceTime: futureRef });
        expect(sweepRes.statusCode).toBe(200);
        expect(sweepRes.body.data.flaggedCount).toBeGreaterThanOrEqual(2);

        const flaggedRow = await prisma.staffAttendance.findUnique({ where: { id: missedClockOutAttendanceId } });
        expect(flaggedRow.attendanceStatus).toBe("MISSED_CLOCK_OUT");
        expect(flaggedRow.status).toBe("MISSED_CLOCK_OUT");
        expect(flaggedRow.clockOutTime).toBeNull(); // CRITICAL: NEVER fabricated!
        expect(flaggedRow.missedClockOutFlaggedAt).toBeTruthy();

        const missedAlerts = await prisma.systemNotification.findMany({
            where: {
                eventType: "ATTENDANCE_MISSED_CLOCK_OUT_ALERT",
                recipientRole: "ADMINISTRATOR",
                affectedRecord: flaggedRow.attendanceNumber
            }
        });
        expect(missedAlerts.length).toBeGreaterThanOrEqual(1);
        expect(missedAlerts[0].title).toBe("GBS Attendance Alert — Missed Clock-Out");
    });

    test("5. Offline queue marks records strictly PENDING_VERIFICATION (never verified) & blocks non-admin register access", async () => {
        const offlineRes = await request(app)
            .post("/api/v1/attendance-security/offline-queue")
            .set("Authorization", `Bearer ${staff2Token}`)
            .send({
                hospitalId,
                actionType: "CLOCK_IN",
                reason: `Cellular signal outage at ambulance bay ${tag}`,
                latitude: CAMPUS_COORD.lat,
                longitude: CAMPUS_COORD.lng,
                accuracyMeters: 25
            });
        expect(offlineRes.statusCode).toBe(201);
        expect(offlineRes.body.data.canonicalStatus).toBe("PENDING_VERIFICATION");
        expect(offlineRes.body.data.attendance.attendanceStatus).toBe("PENDING_VERIFICATION");
        expect(offlineRes.body.data.exceptionRequest.status).toBe("PENDING_REVIEW");
        offlinePendingAttendanceId = offlineRes.body.data.attendance.id;

        // Non-admin RBAC enforcement on Admin register/reports/sweep/correction endpoints
        const regForbidden = await request(app)
            .get(`/api/v1/attendance-security/register?hospitalId=${hospitalId}`)
            .set("Authorization", `Bearer ${staff1Token}`);
        expect(regForbidden.statusCode).toBe(403);

        const repForbidden = await request(app)
            .get(`/api/v1/attendance-security/reports?hospitalId=${hospitalId}&period=daily`)
            .set("Authorization", `Bearer ${staff1Token}`);
        expect(repForbidden.statusCode).toBe(403);
    });

    test("6. Admin Live 8-Status Register, Daily/Weekly/Monthly Reports & Authorized Correction preserving original history", async () => {
        // 6a. Live 8-status Register
        const regRes = await request(app)
            .get(`/api/v1/attendance-security/register?hospitalId=${hospitalId}`)
            .set("Authorization", `Bearer ${adminToken}`);
        expect(regRes.statusCode).toBe(200);
        const reg = regRes.body.data;
        expect(reg.canonicalStatuses).toHaveLength(8);
        expect(reg.statusCounts.BYPASSED).toBeGreaterThanOrEqual(1);
        expect(reg.statusCounts.MISSED_CLOCK_OUT).toBeGreaterThanOrEqual(2);
        expect(reg.statusCounts.PENDING_VERIFICATION).toBeGreaterThanOrEqual(1);

        // 6b. Daily, Weekly, Monthly Reports
        for (const period of ["daily", "weekly", "monthly"]) {
            const repRes = await request(app)
                .get(`/api/v1/attendance-security/reports?hospitalId=${hospitalId}&period=${period}`)
                .set("Authorization", `Bearer ${adminToken}`);
            expect(repRes.statusCode).toBe(200);
            expect(repRes.body.data.period).toBe(period);
            expect(repRes.body.data.summary.totalRecords).toBeGreaterThanOrEqual(3);
            expect(Array.isArray(repRes.body.data.staffSummary)).toBe(true);
        }

        // 6c. Correction without mandatory reason must fail 400
        const badCorr = await request(app)
            .patch(`/api/v1/attendance-security/records/${missedClockOutAttendanceId}/correct`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId, clockOutTime: "17:10", correctionReason: "no" });
        expect(badCorr.statusCode).toBe(400);

        // 6d. Authorized Correction updates to APPROVED_CORRECTION while preserving original MISSED_CLOCK_OUT history
        const corrRes = await request(app)
            .patch(`/api/v1/attendance-security/records/${missedClockOutAttendanceId}/correct`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                hospitalId,
                clockInTime: "07:30",
                clockOutTime: "17:00",
                correctionReason: `Verified nurse handover logbook confirming 17:00 departure ${tag}`
            });
        expect(corrRes.statusCode).toBe(200);
        const corrected = corrRes.body.data;
        expect(corrected.attendanceStatus).toBe("APPROVED_CORRECTION");
        expect(corrected.originalStatusBeforeCorrection).toBe("MISSED_CLOCK_OUT");
        expect(corrected.originalClockOutTime).toBeNull();
        expect(corrected.clockOutTime).toBe("17:00");
        expect(corrected.dutyDurationMinutes).toBe(570);
        expect(corrected.hoursWorked).toBe(9.5);
        expect(corrected.correctedBy).toBeTruthy();

        // Confirm affected staff received correction notification
        const staffNotifs = await prisma.systemNotification.findMany({
            where: {
                recipientUserId: staff2UserId,
                eventType: "ATTENDANCE_RECORD_CORRECTED"
            }
        });
        expect(staffNotifs.length).toBeGreaterThanOrEqual(1);
    });
});
