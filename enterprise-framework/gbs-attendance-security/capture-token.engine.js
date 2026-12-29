"use strict";

/*
================================================================================
GBS COMPANY — UNIVERSAL GEOLOCATION & CAMERA ATTENDANCE SECURITY ENGINE
CAMERA CAPTURE AUTHORIZATION & PROOF INTEGRITY ENGINE (CommonJS Only)
Issues opaque, short-lived, single-use tokens bound to employee, tenant & action.
LOCATION: enterprise-framework/gbs-attendance-security/capture-token.engine.js
================================================================================
*/

const crypto = require("crypto");

const MAX_PHOTO_PROOF_BYTES = 1.5 * 1024 * 1024; // 1.5 MB compressed live camera frame
const MIN_PHOTO_PROOF_BYTES = 128; // Minimum valid live capture payload

const ATTENDANCE_FAILURE_MESSAGES = Object.freeze({
    OUTSIDE_GEOFENCE:
        "You are outside your organization's approved attendance location. Camera attendance capture is unavailable.",
    GPS_ACCURACY_FAILED:
        "Your current location cannot be verified accurately. Please move to an area with a clearer location signal and try again.",
    LOCATION_PERMISSION_DENIED:
        "Location permission is required before you can use official attendance camera capture.",
    MOCK_LOCATION_SUSPECTED:
        "Your location verification requires additional security review. Attendance capture is temporarily unavailable.",
    STALE_LOCATION:
        "Your location reading has expired. Please refresh your live GPS location and try again.",
    TOKEN_EXPIRED:
        "Your attendance camera authorization has expired. Please verify your location again.",
    TOKEN_INVALID:
        "A valid server-issued camera capture authorization token is required before submitting attendance.",
    TOKEN_REUSED:
        "This attendance camera authorization has already been used. Please verify your location again.",
    TOKEN_MISMATCH:
        "Your camera authorization does not match this user, device, or attendance action. Please verify again.",
    DUPLICATE_ATTENDANCE:
        "An attendance record already exists for this action.",
    CAMERA_PERMISSION_DENIED:
        "Camera permission is required to provide official attendance picture proof.",
    DUPLICATE_IMAGE_HASH:
        "This photograph was already used for a previous attendance record. A fresh live camera capture is required.",
    INVALID_CAMERA_PROOF:
        "A valid live camera capture photograph is required. Gallery uploads or corrupted images are not accepted.",
    UNAUTHORIZED_BRANCH:
        "You are not assigned to clock in or out at this branch location.",
    NO_ACTIVE_LOCATIONS:
        "No active approved attendance location has been configured for your organization yet. Please contact your Administrator."
});

/**
 * Generate a cryptographically random opaque token (contains ZERO readable user/location data).
 */
function generateOpaqueCaptureToken() {
    const rawToken = `gbs_cap_${crypto.randomBytes(32).toString("base64url")}`;
    const tokenHash = hashCaptureToken(rawToken);
    return { rawToken, tokenHash };
}

function hashCaptureToken(rawToken) {
    return crypto.createHash("sha256").update(String(rawToken || ""), "utf8").digest("hex");
}

function verifyCaptureTokenHash(rawToken, storedHash) {
    if (!rawToken || !storedHash) return false;
    const computed = Buffer.from(hashCaptureToken(rawToken), "hex");
    const expected = Buffer.from(String(storedHash), "hex");
    if (computed.length !== expected.length) return false;
    return crypto.timingSafeEqual(computed, expected);
}

/**
 * Validate live camera proof data URL (JPEG/PNG/WebP) and compute cryptographic SHA-256 digest.
 */
function validateAndHashCameraProof(photoProofData) {
    if (!photoProofData || typeof photoProofData !== "string") {
        return {
            valid: false,
            code: "INVALID_CAMERA_PROOF",
            message: ATTENDANCE_FAILURE_MESSAGES.INVALID_CAMERA_PROOF
        };
    }

    const trimmed = photoProofData.trim();
    const match = trimmed.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/i);
    if (!match) {
        return {
            valid: false,
            code: "INVALID_CAMERA_PROOF",
            message: ATTENDANCE_FAILURE_MESSAGES.INVALID_CAMERA_PROOF
        };
    }

    const mimeType = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
    const b64Payload = match[2].replace(/\s+/g, "");
    const buffer = Buffer.from(b64Payload, "base64");

    if (buffer.length < MIN_PHOTO_PROOF_BYTES || buffer.length > MAX_PHOTO_PROOF_BYTES) {
        return {
            valid: false,
            code: "INVALID_CAMERA_PROOF",
            message: `Camera proof size (${buffer.length} bytes) is outside valid live capture limits (${MIN_PHOTO_PROOF_BYTES}B - ${MAX_PHOTO_PROOF_BYTES}B).`
        };
    }

    const photoSha256 = crypto.createHash("sha256").update(buffer).digest("hex");

    return {
        valid: true,
        mimeType,
        sizeBytes: buffer.length,
        photoSha256
    };
}

module.exports = {
    ATTENDANCE_FAILURE_MESSAGES,
    generateOpaqueCaptureToken,
    hashCaptureToken,
    verifyCaptureTokenHash,
    validateAndHashCameraProof
};
