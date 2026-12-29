"use strict";

/*
================================================================================
GBS COMPANY — UNIVERSAL GEOLOCATION & CAMERA ATTENDANCE SECURITY ENGINE
LAYERED ANTI-SPOOFING & LOCATION INTEGRITY RISK ENGINE (CommonJS Only)
Treats suspicious signals as risk indicators rather than absolute proof of fraud.
LOCATION: enterprise-framework/gbs-attendance-security/anti-spoofing.engine.js
================================================================================
*/

const { calculateHaversineDistanceMeters } = require("./geofence.engine");

const MAX_PLAUSIBLE_WALKING_JUMP_MPS = 35; // >126 km/h jump during a short capture session

/**
 * Analyze location reading and device integrity signals for suspected GPS manipulation.
 */
function analyzeLocationIntegrity(
    {
        latitude,
        longitude,
        accuracyMeters,
        isMockLocation = false,
        deviceIntegrityWarning = false,
        clientTimestamp = null,
        previousReading = null,
        recentReadings = []
    } = {},
    policy = {}
) {
    const flags = [];
    let riskScore = 0;

    // 1. Explicit OS/client mock-location provider flag (Android/native bridge or browser hint)
    if (isMockLocation === true) {
        flags.push("MOCK_LOCATION_PROVIDER_REPORTED");
        riskScore += 80;
    }

    // 2. Device integrity warning (rooted/jailbroken/tampered runtime hint)
    if (deviceIntegrityWarning === true) {
        flags.push("DEVICE_INTEGRITY_WARNING");
        riskScore += 45;
    }

    // 3. Implausible null-island (0, 0) coordinate
    if (Math.abs(Number(latitude)) < 0.0001 && Math.abs(Number(longitude)) < 0.0001) {
        flags.push("NULL_ISLAND_COORDINATE");
        riskScore += 75;
    }

    // 4. Client device clock tampering (> 10 minutes drift from trusted server clock)
    if (clientTimestamp) {
        const clientMs = typeof clientTimestamp === "number"
            ? clientTimestamp
            : new Date(clientTimestamp).getTime();
        if (Number.isFinite(clientMs)) {
            const driftSeconds = Math.abs(Date.now() - clientMs) / 1000;
            if (driftSeconds > 600) {
                flags.push("CLIENT_CLOCK_DRIFT_SUSPECTED");
                riskScore += 30;
            }
        }
    }

    // 5. Impossible travel velocity between authorize-time & submit-time GPS (Option B re-check)
    if (previousReading && previousReading.latitude !== undefined && previousReading.longitude !== undefined) {
        const jumpMeters = calculateHaversineDistanceMeters(
            previousReading.latitude,
            previousReading.longitude,
            latitude,
            longitude
        );
        const prevTimeMs = previousReading.timestampMs || Date.now() - 10000;
        const elapsedSec = Math.max(1, (Date.now() - prevTimeMs) / 1000);
        const speedMps = jumpMeters / elapsedSec;

        if (jumpMeters > 250 && speedMps > MAX_PLAUSIBLE_WALKING_JUMP_MPS) {
            flags.push("IMPLAUSIBLE_COORDINATE_JUMP");
            riskScore += 65;
        }
    }

    // 6. Repeated mathematically identical coordinates across >= 3 distinct recent submissions
    if (Array.isArray(recentReadings) && recentReadings.length >= 3) {
        const exactMatches = recentReadings.filter(
            (r) =>
                Number(r.latitude) === Number(latitude) &&
                Number(r.longitude) === Number(longitude) &&
                Number(r.accuracyMeters) === Number(accuracyMeters)
        );
        if (exactMatches.length >= 3) {
            flags.push("REPEATED_IDENTICAL_COORDINATE_BURST");
            riskScore += 35;
        }
    }

    const cappedScore = Math.min(100, riskScore);
    const riskLevel =
        cappedScore >= 70 ? "CRITICAL" :
        cappedScore >= 40 ? "HIGH" :
        cappedScore >= 20 ? "MEDIUM" : "LOW";

    const blockRequired = Boolean(policy.detectMockLocations !== false && cappedScore >= 70);

    return {
        riskScore: cappedScore,
        riskLevel,
        flags,
        blockRequired
    };
}

module.exports = {
    analyzeLocationIntegrity
};
