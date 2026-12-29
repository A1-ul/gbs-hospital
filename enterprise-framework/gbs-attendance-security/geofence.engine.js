"use strict";

/*
================================================================================
GBS COMPANY — UNIVERSAL GEOLOCATION & CAMERA ATTENDANCE SECURITY ENGINE
REUSABLE GEOFENCE & GPS ACCURACY VALIDATION ENGINE (CommonJS Only)
Zero institution-specific hardcoding — adapts to any GBS tenant/organization.
LOCATION: enterprise-framework/gbs-attendance-security/geofence.engine.js
================================================================================
*/

const EARTH_RADIUS_METERS = 6371000;

function toRadians(deg) {
    return (Number(deg) * Math.PI) / 180;
}

function isValidCoordinatePair(latitude, longitude) {
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
    if (lat < -90 || lat > 90) return false;
    if (lng < -180 || lng > 180) return false;
    return true;
}

/**
 * Great-circle Haversine distance in meters between two WGS-84 coordinates.
 */
function calculateHaversineDistanceMeters(lat1, lng1, lat2, lng2) {
    if (!isValidCoordinatePair(lat1, lng1) || !isValidCoordinatePair(lat2, lng2)) {
        return Number.POSITIVE_INFINITY;
    }
    const dLat = toRadians(lat2 - lat1);
    const dLng = toRadians(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRadians(lat1)) *
            Math.cos(toRadians(lat2)) *
            Math.sin(dLng / 2) *
            Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Number((EARTH_RADIUS_METERS * c).toFixed(2));
}

/**
 * Ray-casting point-in-polygon check for optional GeoJSON polygon rings [[lng, lat], ...]
 */
function isPointInPolygon(latitude, longitude, polygonRing) {
    if (!Array.isArray(polygonRing) || polygonRing.length < 3) return false;
    const x = Number(longitude);
    const y = Number(latitude);
    let inside = false;

    for (let i = 0, j = polygonRing.length - 1; i < polygonRing.length; j = i++) {
        const ptI = polygonRing[i];
        const ptJ = polygonRing[j];
        if (!Array.isArray(ptI) || !Array.isArray(ptJ) || ptI.length < 2 || ptJ.length < 2) {
            continue;
        }
        const xi = Number(ptI[0]);
        const yi = Number(ptI[1]);
        const xj = Number(ptJ[0]);
        const yj = Number(ptJ[1]);

        const intersect =
            yi > y !== yj > y &&
            x < ((xj - xi) * (y - yi)) / (yj - yi + Number.EPSILON) + xi;
        if (intersect) inside = !inside;
    }
    return inside;
}

/**
 * Validate GPS accuracy & location reading recency against tenant policy.
 */
function validateLocationFreshnessAndAccuracy(
    { accuracyMeters, readingTimestamp },
    policy = {}
) {
    const requireAccuracyValidation = policy.requireAccuracyValidation !== false;
    const maxAccuracyMeters = Number(policy.maxAccuracyMeters || 50);
    const maxLocationAgeSeconds = Number(policy.maxLocationAgeSeconds || 60);

    const accuracy = Number(accuracyMeters);
    if (requireAccuracyValidation) {
        if (!Number.isFinite(accuracy) || accuracy <= 0) {
            return {
                valid: false,
                code: "GPS_ACCURACY_FAILED",
                reason: "Reported GPS accuracy value is missing or invalid."
            };
        }
        if (accuracy > maxAccuracyMeters) {
            return {
                valid: false,
                code: "GPS_ACCURACY_FAILED",
                reason: `GPS accuracy (${Math.round(accuracy)}m) exceeds permitted maximum (${maxAccuracyMeters}m).`
            };
        }
    }

    if (readingTimestamp !== undefined && readingTimestamp !== null && readingTimestamp !== "") {
        const tsMs = typeof readingTimestamp === "number"
            ? readingTimestamp
            : new Date(readingTimestamp).getTime();
        if (!Number.isFinite(tsMs)) {
            return {
                valid: false,
                code: "STALE_LOCATION",
                reason: "Location reading timestamp is invalid."
            };
        }
        const ageSeconds = Math.abs(Date.now() - tsMs) / 1000;
        if (ageSeconds > maxLocationAgeSeconds) {
            return {
                valid: false,
                code: "STALE_LOCATION",
                reason: `Location reading is stale (${Math.round(ageSeconds)}s old; max allowed ${maxLocationAgeSeconds}s).`
            };
        }
    }

    return { valid: true, code: "OK", accuracyMeters: Number.isFinite(accuracy) ? accuracy : 0 };
}

/**
 * Evaluate employee GPS coordinates against one or more authorized organization locations.
 * Returns the closest location and whether the coordinates are inside an authorized boundary.
 */
function evaluateGeofenceAccess({ latitude, longitude, accuracyMeters }, locations = [], policy = {}) {
    if (!isValidCoordinatePair(latitude, longitude)) {
        return {
            withinBoundary: false,
            code: "INVALID_COORDINATES",
            matchedLocation: null,
            nearestLocation: null,
            distanceMeters: null
        };
    }

    const activeLocations = (Array.isArray(locations) ? locations : []).filter(
        (loc) => loc && String(loc.status || "ACTIVE").toUpperCase() === "ACTIVE"
    );

    if (activeLocations.length === 0) {
        return {
            withinBoundary: false,
            code: "NO_ACTIVE_LOCATIONS",
            matchedLocation: null,
            nearestLocation: null,
            distanceMeters: null
        };
    }

    let nearestLocation = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    let matchedLocation = null;
    let matchedDistance = Number.POSITIVE_INFINITY;

    for (const loc of activeLocations) {
        const dist = calculateHaversineDistanceMeters(latitude, longitude, loc.latitude, loc.longitude);
        if (dist < nearestDistance) {
            nearestDistance = dist;
            nearestLocation = loc;
        }

        const locMaxAccuracy = Number(loc.maxAccuracyMeters || policy.maxAccuracyMeters || 50);
        const accuracyOk =
            policy.requireAccuracyValidation === false ||
            (Number.isFinite(Number(accuracyMeters)) && Number(accuracyMeters) > 0 && Number(accuracyMeters) <= locMaxAccuracy);

        const radiusMeters = Math.max(5, Number(loc.radiusMeters || 100));
        const insideCircle = dist <= radiusMeters;
        const polygonRing = Array.isArray(loc.polygonGeoJson)
            ? loc.polygonGeoJson
            : loc.polygonGeoJson && Array.isArray(loc.polygonGeoJson.coordinates?.[0])
                ? loc.polygonGeoJson.coordinates[0]
                : null;
        const insidePolygon = polygonRing ? isPointInPolygon(latitude, longitude, polygonRing) : false;

        if ((insideCircle || insidePolygon) && accuracyOk && dist < matchedDistance) {
            matchedLocation = loc;
            matchedDistance = dist;
        }
    }

    if (matchedLocation) {
        return {
            withinBoundary: true,
            code: "LOCATION_VERIFIED",
            matchedLocation,
            nearestLocation,
            distanceMeters: matchedDistance
        };
    }

    // Check if inside boundary geometrically but failed location-specific accuracy threshold
    if (nearestLocation) {
        const radiusMeters = Math.max(5, Number(nearestLocation.radiusMeters || 100));
        const locMaxAccuracy = Number(nearestLocation.maxAccuracyMeters || policy.maxAccuracyMeters || 50);
        if (
            nearestDistance <= radiusMeters &&
            policy.requireAccuracyValidation !== false &&
            Number(accuracyMeters) > locMaxAccuracy
        ) {
            return {
                withinBoundary: false,
                code: "GPS_ACCURACY_FAILED",
                matchedLocation: null,
                nearestLocation,
                distanceMeters: nearestDistance
            };
        }
    }

    return {
        withinBoundary: false,
        code: "OUTSIDE_GEOFENCE",
        matchedLocation: null,
        nearestLocation,
        distanceMeters: Number.isFinite(nearestDistance) ? nearestDistance : null
    };
}

module.exports = {
    EARTH_RADIUS_METERS,
    isValidCoordinatePair,
    calculateHaversineDistanceMeters,
    isPointInPolygon,
    validateLocationFreshnessAndAccuracy,
    evaluateGeofenceAccess
};
