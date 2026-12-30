"use strict";

/*
================================================================================
GBS COMPANY — UNIVERSAL GEOLOCATION & CAMERA ATTENDANCE SECURITY ENGINE
SHARED ENTERPRISE INFRASTRUCTURE EXPORT (CommonJS Only)
Reusable across GBS Hospital, School, Banking, Corporate, Hotel & Government.
LOCATION: enterprise-framework/gbs-attendance-security/index.js
================================================================================
*/

const geofenceEngine = require("./geofence.engine");
const antiSpoofingEngine = require("./anti-spoofing.engine");
const captureTokenEngine = require("./capture-token.engine");
const dutyScheduleEngine = require("./duty-schedule.engine");

module.exports = {
    ...geofenceEngine,
    ...antiSpoofingEngine,
    ...captureTokenEngine,
    ...dutyScheduleEngine
};
