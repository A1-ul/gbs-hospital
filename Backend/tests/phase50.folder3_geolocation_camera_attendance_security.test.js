"use strict";

/*
================================================================================
GBS HOSPITAL MANAGEMENT SYSTEM
PHASE 50 (FOLDER 3 — PHASE 3.2):
UNIVERSAL GEOLOCATION & CAMERA ATTENDANCE SECURITY ENGINE VERIFICATION
Tests all Section 17 security, anti-spoofing, single-use token, Option B re-check,
branch isolation, duplicate photo hash, exception/override & tenant isolation rules.
CommonJS Only — Real PostgreSQL 16 Verification
LOCATION: Backend/tests/phase50.folder3_geolocation_camera_attendance_security.test.js
================================================================================
*/

const crypto = require("crypto");
const request = require("supertest");
const app = require("../src/app");
const prisma = require("../src/core/database/prisma.client");

const ADMIN_EMAIL = "admin@gbs.com";
const ADMIN_PASS = process.env.BOOTSTRAP_ADMIN_PASSWORD || "Admin123";

function makeUniqueLiveCameraPhotoDataUrl(seedLabel) {
    // Construct a unique >= 200-byte valid JPEG-header Base64 payload representing a live camera frame
    const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
    const uniqueBytes = Buffer.from(`GBS_LIVE_CAM_${seedLabel}_${crypto.randomBytes(120).toString("hex")}`, "utf8");
    const jpegEnd = Buffer.from([0xff, 0xd9]);
    return `data:image/jpeg;base64,${Buffer.concat([jpegHeader, uniqueBytes, jpegEnd]).toString("base64")}`;
}

describe("Phase 50: Folder 3 — Universal Geolocation & Live Camera Attendance Security Engine", () => {
    let adminToken;
    let doctorToken;
    let doctorUserId;
    let nurseToken;
    let nurseUserId;
    let hospitalId;
    let secondHospitalId;

    let branchALocationId;
    let branchBLocationId;
    let assignmentId;

    const tag = Date.now().toString(36);
    const doctorEmail = `p50.doc.${tag}@gbs-test.local`;
    const nurseEmail = `p50.nurse.${tag}@gbs-test.local`;
    const staffPass = "AttendanceSec@2026!";

    // Coordinates for Branch A (Accra Main Campus) and Branch B (Kumasi Annex ~200km away)
    const BRANCH_A = { lat: 5.6037, lng: -0.1870 };
    const BRANCH_B = { lat: 6.6885, lng: -1.6244 };
    const OUTSIDE_COORD = { lat: 5.7100, lng: -0.1870 }; // ~11.8 km outside Branch A

    let clockInPhotoDataUrl;
    let consumedClockInToken;
    let exceptionReqId;

    beforeAll(async () => {
        const adminLogin = await request(app)
            .post("/api/v1/auth/login")
            .send({ email: ADMIN_EMAIL, password: ADMIN_PASS });
        expect(adminLogin.statusCode).toBe(200);
        adminToken = adminLogin.body.data.token;

        const mainHospital = await prisma.hospital.findFirst({ orderBy: { createdAt: "asc" } });
        expect(mainHospital).toBeTruthy();
        hospitalId = mainHospital.id;

        // Create second isolated hospital for cross-tenant isolation test
        const secondHospital = await prisma.hospital.create({
            data: {
                name: `Isolated Clinic P50 ${tag}`,
                code: `ISO50-${tag.toUpperCase()}`,
                email: `iso50.${tag}@gbs-test.local`,
                phone: "+233200050999",
                address: "Tamale Annex",
                city: "Tamale",
                country: "Ghana"
            }
        });
        secondHospitalId = secondHospital.id;

        // Create & approve Doctor and Nurse via Hospital Administrator
        for (const spec of [
            { email: doctorEmail, role: "DOCTOR", first: "Kwesi", last: `Doc50_${tag}` },
            { email: nurseEmail, role: "NURSE", first: "Efua", last: `Nurse50_${tag}` }
        ]) {
            const su = await request(app)
                .post("/api/v1/auth/signup")
                .send({ firstName: spec.first, lastName: spec.last, email: spec.email, password: staffPass, role: spec.role });
            expect(su.statusCode).toBe(201);
            const uid = su.body.data.id;

            const appRes = await request(app)
                .patch(`/api/v1/users/${uid}/approve`)
                .set("Authorization", `Bearer ${adminToken}`)
                .send({});
            expect(appRes.statusCode).toBe(200);

            const li = await request(app)
                .post("/api/v1/auth/login")
                .send({ email: spec.email, password: staffPass });
            expect(li.statusCode).toBe(200);

            if (spec.role === "DOCTOR") {
                doctorUserId = uid;
                doctorToken = li.body.data.token;
            } else {
                nurseUserId = uid;
                nurseToken = li.body.data.token;
            }
        }
    });

    afterAll(async () => {
        const userIds = [doctorUserId, nurseUserId].filter(Boolean);
        if (userIds.length) {
            await prisma.attendanceVerificationRecord.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
            await prisma.attendanceCaptureSession.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
            await prisma.attendanceSecurityEvent.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
            await prisma.attendanceExceptionRequest.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
            await prisma.employeeAttendanceLocationAssignment.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
            await prisma.staffAttendance.deleteMany({ where: { staffId: { in: userIds } } }).catch(() => {});
        }
        for (const locId of [branchALocationId, branchBLocationId].filter(Boolean)) {
            await prisma.organizationAttendanceLocation.delete({ where: { id: locId } }).catch(() => {});
        }
        if (secondHospitalId) {
            await prisma.hospital.delete({ where: { id: secondHospitalId } }).catch(() => {});
        }
        if (userIds.length) {
            await prisma.session.deleteMany({ where: { userId: { in: userIds } } }).catch(() => {});
            await prisma.user.deleteMany({ where: { id: { in: userIds } } }).catch(() => {});
        }
    });

    test("1. Admin configures multi-branch geofence locations, strict security policy, and assigns Doctor exclusively to Branch A", async () => {
        const policyRes = await request(app)
            .put("/api/v1/attendance-security/policy")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                hospitalId,
                enforceGeofence: true,
                requireAccuracyValidation: true,
                maxAccuracyMeters: 40,
                maxLocationAgeSeconds: 60,
                requireLiveCamera: true,
                detectMockLocations: true,
                requireSubmitTimeRecheck: true,
                tokenTtlSeconds: 120,
                allowManualOverride: true
            });
        expect(policyRes.statusCode).toBe(200);
        expect(policyRes.body.data.enforceGeofence).toBe(true);

        const locA = await request(app)
            .post("/api/v1/attendance-security/locations")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                hospitalId,
                name: `Main Teaching Campus ${tag}`,
                branchCode: "MAIN_A",
                address: "Korle-Bu Road, Accra",
                latitude: BRANCH_A.lat,
                longitude: BRANCH_A.lng,
                radiusMeters: 80,
                maxAccuracyMeters: 40
            });
        expect(locA.statusCode).toBe(201);
        branchALocationId = locA.body.data.id;

        const locB = await request(app)
            .post("/api/v1/attendance-security/locations")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                hospitalId,
                name: `Kumasi Specialist Annex ${tag}`,
                branchCode: "ANNEX_B",
                address: "Kumasi Central",
                latitude: BRANCH_B.lat,
                longitude: BRANCH_B.lng,
                radiusMeters: 80,
                maxAccuracyMeters: 40
            });
        expect(locB.statusCode).toBe(201);
        branchBLocationId = locB.body.data.id;

        // Assign Doctor ONLY to Branch A
        const assignRes = await request(app)
            .post("/api/v1/attendance-security/assignments")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId, userId: doctorUserId, locationId: branchALocationId, isPrimary: true });
        expect(assignRes.statusCode).toBe(201);
        assignmentId = assignRes.body.data.id;
        expect(assignmentId).toBeTruthy();

        // Cross-hospital tenant isolation check: accessing Branch A using secondHospitalId must fail 403
        const crossTenant = await request(app)
            .patch(`/api/v1/attendance-security/locations/${branchALocationId}`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId: secondHospitalId, name: "Tampered Name" });
        expect(crossTenant.statusCode).toBe(403);
    });

    test("2. Rejects outside-geofence, poor GPS accuracy, stale reading, suspected mock location & unauthorized branch (ZERO camera tokens issued)", async () => {
        // 2a. Outside geofence
        const outsideRes = await request(app)
            .post("/api/v1/attendance-security/authorize-capture")
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({
                hospitalId,
                actionType: "CLOCK_IN",
                latitude: OUTSIDE_COORD.lat,
                longitude: OUTSIDE_COORD.lng,
                accuracyMeters: 10,
                readingTimestamp: Date.now()
            });
        expect(outsideRes.statusCode).toBe(403);
        expect(outsideRes.body.data?.captureToken).toBeUndefined();

        // 2b. Poor GPS accuracy (> 40m max)
        const poorAccRes = await request(app)
            .post("/api/v1/attendance-security/authorize-capture")
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({
                hospitalId,
                actionType: "CLOCK_IN",
                latitude: BRANCH_A.lat,
                longitude: BRANCH_A.lng,
                accuracyMeters: 145,
                readingTimestamp: Date.now()
            });
        expect(poorAccRes.statusCode).toBe(403);

        // 2c. Stale GPS reading (5 minutes old)
        const staleRes = await request(app)
            .post("/api/v1/attendance-security/authorize-capture")
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({
                hospitalId,
                actionType: "CLOCK_IN",
                latitude: BRANCH_A.lat,
                longitude: BRANCH_A.lng,
                accuracyMeters: 10,
                readingTimestamp: Date.now() - 5 * 60 * 1000
            });
        expect(staleRes.statusCode).toBe(403);

        // 2d. Suspected mock location provider
        const mockRes = await request(app)
            .post("/api/v1/attendance-security/authorize-capture")
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({
                hospitalId,
                actionType: "CLOCK_IN",
                latitude: BRANCH_A.lat,
                longitude: BRANCH_A.lng,
                accuracyMeters: 10,
                readingTimestamp: Date.now(),
                isMockLocation: true
            });
        expect(mockRes.statusCode).toBe(403);

        // 2e. Doctor assigned ONLY to Branch A attempts to clock in at Branch B -> 403 UNAUTHORIZED_BRANCH
        const wrongBranchRes = await request(app)
            .post("/api/v1/attendance-security/authorize-capture")
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({
                hospitalId,
                actionType: "CLOCK_IN",
                latitude: BRANCH_B.lat,
                longitude: BRANCH_B.lng,
                accuracyMeters: 10,
                readingTimestamp: Date.now()
            });
        expect(wrongBranchRes.statusCode).toBe(403);
    });

    test("3. Direct API bypass without token is blocked; valid geofence + live camera Clock-In succeeds & blocks token theft/replay/mismatch", async () => {
        clockInPhotoDataUrl = makeUniqueLiveCameraPhotoDataUrl(`in_${tag}`);

        // 3a. Direct API bypass attempting spoofed locationVerified=true without token -> 403
        const bypassRes = await request(app)
            .post("/api/v1/attendance-security/clock-in")
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({
                hospitalId,
                locationVerified: true,
                latitude: BRANCH_A.lat,
                longitude: BRANCH_A.lng,
                photoProofData: clockInPhotoDataUrl
            });
        expect(bypassRes.statusCode).toBe(403);

        // 3b. Authorize inside Branch A -> receives opaque single-use token
        const authRes = await request(app)
            .post("/api/v1/attendance-security/authorize-capture")
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({
                hospitalId,
                actionType: "CLOCK_IN",
                latitude: BRANCH_A.lat + 0.0001,
                longitude: BRANCH_A.lng,
                accuracyMeters: 12,
                readingTimestamp: Date.now(),
                deviceFingerprint: "dev-doc-fp-50"
            });
        expect(authRes.statusCode).toBe(200);
        const token = authRes.body.data.captureToken;
        expect(token).toMatch(/^gbs_cap_/);
        consumedClockInToken = token;

        // 3c. Cross-user token theft (Nurse tries using Doctor's token) -> 403 TOKEN_MISMATCH
        const theftRes = await request(app)
            .post("/api/v1/attendance-security/clock-in")
            .set("Authorization", `Bearer ${nurseToken}`)
            .send({
                hospitalId,
                captureToken: token,
                latitude: BRANCH_A.lat,
                longitude: BRANCH_A.lng,
                accuracyMeters: 12,
                readingTimestamp: Date.now(),
                photoProofData: makeUniqueLiveCameraPhotoDataUrl(`theft_${tag}`)
            });
        expect(theftRes.statusCode).toBe(403);

        // 3d. Clock-In token used on Clock-Out endpoint -> 403 TOKEN_MISMATCH
        const wrongActionRes = await request(app)
            .post("/api/v1/attendance-security/clock-out")
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({
                hospitalId,
                captureToken: token,
                latitude: BRANCH_A.lat,
                longitude: BRANCH_A.lng,
                accuracyMeters: 12,
                readingTimestamp: Date.now(),
                photoProofData: clockInPhotoDataUrl
            });
        expect(wrongActionRes.statusCode).toBe(403);

        // 3e. Option B submit-time re-check: moving outside boundary before submit -> 403 OUTSIDE_GEOFENCE
        const walkedOutRes = await request(app)
            .post("/api/v1/attendance-security/clock-in")
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({
                hospitalId,
                captureToken: token,
                latitude: OUTSIDE_COORD.lat,
                longitude: OUTSIDE_COORD.lng,
                accuracyMeters: 12,
                readingTimestamp: Date.now(),
                deviceFingerprint: "dev-doc-fp-50",
                photoProofData: clockInPhotoDataUrl
            });
        expect(walkedOutRes.statusCode).toBe(403);

        // 3f. Valid Clock-In with fresh location re-check & live camera capture -> 201 CREATED
        const clockInRes = await request(app)
            .post("/api/v1/attendance-security/clock-in")
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({
                hospitalId,
                captureToken: token,
                latitude: BRANCH_A.lat + 0.00012,
                longitude: BRANCH_A.lng,
                accuracyMeters: 11,
                readingTimestamp: Date.now(),
                deviceFingerprint: "dev-doc-fp-50",
                cameraFacingMode: "user",
                photoProofData: clockInPhotoDataUrl
            });
        expect(clockInRes.statusCode).toBe(201);
        expect(clockInRes.body.data.verification.verificationMethod).toBe("LIVE_GEOFENCE_CAMERA");
        expect(clockInRes.body.data.verification.photoSha256).toHaveLength(64);
        expect(clockInRes.body.data.attendance.clockInTime).toBeTruthy();

        // 3g. Replay consumed token -> 403 TOKEN_REUSED
        const replayRes = await request(app)
            .post("/api/v1/attendance-security/clock-in")
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({
                hospitalId,
                captureToken: consumedClockInToken,
                latitude: BRANCH_A.lat,
                longitude: BRANCH_A.lng,
                accuracyMeters: 11,
                readingTimestamp: Date.now(),
                deviceFingerprint: "dev-doc-fp-50",
                photoProofData: makeUniqueLiveCameraPhotoDataUrl(`replay_${tag}`)
            });
        expect(replayRes.statusCode).toBe(403);

        // 3h. Duplicate Clock-In authorization while already clocked in -> 409 DUPLICATE_ATTENDANCE
        const dupAuth = await request(app)
            .post("/api/v1/attendance-security/authorize-capture")
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({
                hospitalId,
                actionType: "CLOCK_IN",
                latitude: BRANCH_A.lat,
                longitude: BRANCH_A.lng,
                accuracyMeters: 10,
                readingTimestamp: Date.now()
            });
        expect(dupAuth.statusCode).toBe(409);
    });

    test("4. Independent Clock-Out denies outside location, rejects reused Clock-In photo hash, and succeeds with fresh live photo", async () => {
        // 4a. Clock-Out outside Branch A rejected -> 403
        const outOutside = await request(app)
            .post("/api/v1/attendance-security/authorize-capture")
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({
                hospitalId,
                actionType: "CLOCK_OUT",
                latitude: OUTSIDE_COORD.lat,
                longitude: OUTSIDE_COORD.lng,
                accuracyMeters: 10,
                readingTimestamp: Date.now()
            });
        expect(outOutside.statusCode).toBe(403);

        // 4b. Authorize Clock-Out inside Branch A -> 200
        const outAuth = await request(app)
            .post("/api/v1/attendance-security/authorize-capture")
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({
                hospitalId,
                actionType: "CLOCK_OUT",
                latitude: BRANCH_A.lat,
                longitude: BRANCH_A.lng,
                accuracyMeters: 9,
                readingTimestamp: Date.now(),
                deviceFingerprint: "dev-doc-fp-50"
            });
        expect(outAuth.statusCode).toBe(200);
        const outToken = outAuth.body.data.captureToken;

        // 4c. Submitting the SAME Clock-In photo (gallery/photo reuse) -> 409 DUPLICATE_IMAGE_HASH
        const dupPhotoRes = await request(app)
            .post("/api/v1/attendance-security/clock-out")
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({
                hospitalId,
                captureToken: outToken,
                latitude: BRANCH_A.lat,
                longitude: BRANCH_A.lng,
                accuracyMeters: 9,
                readingTimestamp: Date.now(),
                deviceFingerprint: "dev-doc-fp-50",
                photoProofData: clockInPhotoDataUrl
            });
        expect(dupPhotoRes.statusCode).toBe(409);

        // 4d. Submitting a FRESH live camera photo -> 200 OK
        const freshOutPhoto = makeUniqueLiveCameraPhotoDataUrl(`out_${tag}`);
        const outRes = await request(app)
            .post("/api/v1/attendance-security/clock-out")
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({
                hospitalId,
                captureToken: outToken,
                latitude: BRANCH_A.lat,
                longitude: BRANCH_A.lng,
                accuracyMeters: 9,
                readingTimestamp: Date.now(),
                deviceFingerprint: "dev-doc-fp-50",
                photoProofData: freshOutPhoto
            });
        expect(outRes.statusCode).toBe(200);
        expect(outRes.body.data.attendance.clockOutTime).toBeTruthy();
        expect(outRes.body.data.attendance.hoursWorked).toBeGreaterThan(0);
        expect(outRes.body.data.verification.verificationMethod).toBe("LIVE_GEOFENCE_CAMERA");
    });

    test("5. Expired capture token is rejected; Controlled Exception & Admin Override creates ADMIN_OVERRIDE_EXCEPTION (never falsifies camera proof) & feeds Security Monitor", async () => {
        // 5a. Authorize Nurse, expire session in DB, verify 403 TOKEN_EXPIRED
        const nurseAuth = await request(app)
            .post("/api/v1/attendance-security/authorize-capture")
            .set("Authorization", `Bearer ${nurseToken}`)
            .send({
                hospitalId,
                actionType: "CLOCK_IN",
                latitude: BRANCH_A.lat,
                longitude: BRANCH_A.lng,
                accuracyMeters: 10,
                readingTimestamp: Date.now()
            });
        expect(nurseAuth.statusCode).toBe(200);
        const nurseTok = nurseAuth.body.data.captureToken;
        await prisma.attendanceCaptureSession.update({
            where: { sessionCode: nurseAuth.body.data.sessionCode },
            data: { expiresAt: new Date(Date.now() - 5000) }
        });

        const expiredRes = await request(app)
            .post("/api/v1/attendance-security/clock-in")
            .set("Authorization", `Bearer ${nurseToken}`)
            .send({
                hospitalId,
                captureToken: nurseTok,
                latitude: BRANCH_A.lat,
                longitude: BRANCH_A.lng,
                accuracyMeters: 10,
                readingTimestamp: Date.now(),
                photoProofData: makeUniqueLiveCameraPhotoDataUrl(`exp_${tag}`)
            });
        expect(expiredRes.statusCode).toBe(403);

        // 5b. Controlled Exception Request by Nurse (Emergency Offsite Ambulance Duty)
        const excRes = await request(app)
            .post("/api/v1/attendance-security/exceptions")
            .set("Authorization", `Bearer ${nurseToken}`)
            .send({
                hospitalId,
                actionType: "CLOCK_IN",
                exceptionCategory: "EMERGENCY_OFFSITE_DUTY",
                reason: "Dispatched directly on emergency ambulance trauma transfer.",
                supportingEvidence: "Dispatch Ticket EMS-50"
            });
        expect(excRes.statusCode).toBe(201);
        exceptionReqId = excRes.body.data.id;

        // 5c. Non-admin (Doctor) cannot approve exception -> 403
        const forbiddenReview = await request(app)
            .patch(`/api/v1/attendance-security/exceptions/${exceptionReqId}/review`)
            .set("Authorization", `Bearer ${doctorToken}`)
            .send({ hospitalId, decision: "APPROVED" });
        expect(forbiddenReview.statusCode).toBe(403);

        // 5d. Hospital Admin approves exception -> creates ADMIN_OVERRIDE_EXCEPTION record (never LIVE_GEOFENCE_CAMERA)
        const approveExc = await request(app)
            .patch(`/api/v1/attendance-security/exceptions/${exceptionReqId}/review`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ hospitalId, decision: "APPROVED", reviewNotes: "Verified with Emergency Dispatch Commander." });
        expect(approveExc.statusCode).toBe(200);
        expect(approveExc.body.data.status).toBe("APPROVED");
        expect(approveExc.body.data.auditReference).toMatch(/^OVR-/);

        const verifRow = await prisma.attendanceVerificationRecord.findUnique({
            where: { id: approveExc.body.data.linkedVerificationId }
        });
        expect(verifRow.verificationMethod).toBe("ADMIN_OVERRIDE_EXCEPTION");
        expect(verifRow.verificationStatus).toBe("APPROVED_OVERRIDE");

        // 5e. Admin Security Summary & Security Events Monitor return real PostgreSQL telemetry
        const [sumRes, evRes] = await Promise.all([
            request(app).get(`/api/v1/attendance-security/summary?hospitalId=${hospitalId}`).set("Authorization", `Bearer ${adminToken}`),
            request(app).get(`/api/v1/attendance-security/security-events?hospitalId=${hospitalId}`).set("Authorization", `Bearer ${adminToken}`)
        ]);
        expect(sumRes.statusCode).toBe(200);
        expect(sumRes.body.data.verifiedClockIns).toBeGreaterThanOrEqual(1);
        expect(sumRes.body.data.verifiedClockOuts).toBeGreaterThanOrEqual(1);
        expect(sumRes.body.data.approvedOverrides).toBeGreaterThanOrEqual(1);
        expect(sumRes.body.data.rejectedAttempts).toBeGreaterThanOrEqual(4);
        expect(sumRes.body.data.suspiciousEvents).toBeGreaterThanOrEqual(2);
        expect(evRes.statusCode).toBe(200);
        expect(evRes.body.data.length).toBeGreaterThanOrEqual(8);
    });
});
