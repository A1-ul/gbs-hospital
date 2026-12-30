"use strict";

/*
================================================================================
GBS COMPANY — UNIVERSAL GEOLOCATION & CAMERA ATTENDANCE SECURITY ENGINE
DUTY SCHEDULE, 8-STATUS GOVERNANCE & MISSED CLOCK-OUT ENGINE (CommonJS Only)
Reusable across GBS Hospital, School, Banking, Corporate, Hotel & Government.
LOCATION: enterprise-framework/gbs-attendance-security/duty-schedule.engine.js
================================================================================
*/

const CANONICAL_ATTENDANCE_STATUSES = Object.freeze([
    "NOT_CLOCKED_IN",
    "CLOCKED_IN",
    "PENDING_VERIFICATION",
    "LATE",
    "BYPASSED",
    "CLOCKED_OUT",
    "MISSED_CLOCK_OUT",
    "APPROVED_CORRECTION"
]);

const CANONICAL_STATUS_SET = new Set(CANONICAL_ATTENDANCE_STATUSES);

const OUTSIDE_WORKPLACE_EXACT_MESSAGE =
    "Workplace location not verified. You are outside your institution's approved reporting location. Move to your assigned workplace and retry, or bypass attendance to access your dashboard without being marked present.";

function parseHHMM(rawTime, fallback = "07:30") {
    const candidate = typeof rawTime === "string" && rawTime.trim() ? rawTime.trim() : fallback;
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(candidate);
    if (!match) {
        const fb = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(fallback) || ["07:30", "07", "30"];
        return {
            valid: false,
            hours: Number(fb[1]),
            minutes: Number(fb[2]),
            totalMinutes: Number(fb[1]) * 60 + Number(fb[2]),
            normalized: `${fb[1]}:${fb[2]}`
        };
    }
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    return {
        valid: true,
        hours,
        minutes,
        totalMinutes: hours * 60 + minutes,
        normalized: `${match[1]}:${match[2]}`
    };
}

function isValidHHMM(rawTime) {
    return typeof rawTime === "string" && /^([01]\d|2[0-3]):([0-5]\d)$/.test(rawTime.trim());
}

function getDateMinutesOfDay(date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    return d.getHours() * 60 + d.getMinutes();
}

function formatDateTimeHHMM(date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function evaluateClockInPunctuality(clockInDate = new Date(), policy = {}) {
    const reporting = parseHHMM(policy.officialReportingTime, "07:30");
    const graceMinutes = Math.max(0, Math.min(240, Number(policy.lateArrivalGraceMinutes ?? 15)));
    const actualMinutes = getDateMinutesOfDay(clockInDate);
    const lateCutoff = reporting.totalMinutes + graceMinutes;
    const isLate = actualMinutes > lateCutoff;
    const minutesLate = isLate ? actualMinutes - reporting.totalMinutes : 0;

    return {
        attendanceStatus: isLate ? "LATE" : "CLOCKED_IN",
        legacyStatus: isLate ? "LATE" : "PRESENT_ON_TIME",
        isLate,
        minutesLate,
        officialReportingTime: reporting.normalized,
        lateArrivalGraceMinutes: graceMinutes
    };
}

function evaluateClockOutReminder(nowDate = new Date(), policy = {}, isClockedIn = false) {
    const closing = parseHHMM(policy.officialClosingTime, "17:00");
    const reminderEnabled = policy.clockOutReminderEnabled !== false;
    if (!isClockedIn || !reminderEnabled) {
        return {
            due: false,
            officialClosingTime: closing.normalized,
            minutesPastClosing: 0
        };
    }

    const nowMinutes = getDateMinutesOfDay(nowDate);
    const minutesPastClosing = nowMinutes - closing.totalMinutes;
    return {
        due: minutesPastClosing >= 0,
        officialClosingTime: closing.normalized,
        minutesPastClosing: Math.max(0, minutesPastClosing)
    };
}

function buildClosingDeadlineForShift(shiftDate, policy = {}) {
    const base = shiftDate instanceof Date ? new Date(shiftDate.getTime()) : new Date(shiftDate);
    const closing = parseHHMM(policy.officialClosingTime, "17:00");
    const graceMinutes = Math.max(0, Math.min(360, Number(policy.clockOutGraceMinutes ?? 30)));
    const deadline = new Date(
        base.getFullYear(),
        base.getMonth(),
        base.getDate(),
        closing.hours,
        closing.minutes,
        0,
        0
    );
    // Support overnight shift configurations where closing time is earlier than reporting time
    const reporting = parseHHMM(policy.officialReportingTime, "07:30");
    if (closing.totalMinutes <= reporting.totalMinutes) {
        deadline.setDate(deadline.getDate() + 1);
    }
    deadline.setMinutes(deadline.getMinutes() + graceMinutes);
    return {
        deadlineAt: deadline,
        officialClosingTime: closing.normalized,
        clockOutGraceMinutes: graceMinutes
    };
}

function isMissedClockOutPastGrace(clockInDate, referenceNow = new Date(), policy = {}) {
    const now = referenceNow instanceof Date ? referenceNow : new Date(referenceNow);
    const { deadlineAt, officialClosingTime, clockOutGraceMinutes } = buildClosingDeadlineForShift(
        clockInDate,
        policy
    );
    return {
        missed: now.getTime() > deadlineAt.getTime(),
        deadlineAt,
        officialClosingTime,
        clockOutGraceMinutes
    };
}

function computeDutyDuration(clockInDate, clockOutDate) {
    const startMs = new Date(clockInDate).getTime();
    const endMs = new Date(clockOutDate).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
        return { dutyDurationMinutes: 0, hoursWorked: 0.0 };
    }
    const diffMinutes = Math.max(1, Math.round((endMs - startMs) / 60000));
    const hoursWorked = Number((diffMinutes / 60).toFixed(2));
    return {
        dutyDurationMinutes: diffMinutes,
        hoursWorked
    };
}

function computeDutyDurationFromHHMM(clockInTime, clockOutTime) {
    if (!isValidHHMM(clockInTime) || !isValidHHMM(clockOutTime)) return null;
    const start = parseHHMM(clockInTime);
    const end = parseHHMM(clockOutTime);
    let diff = end.totalMinutes - start.totalMinutes;
    if (diff < 0) diff += 24 * 60; // overnight shift
    return {
        dutyDurationMinutes: diff,
        hoursWorked: Number((diff / 60).toFixed(2))
    };
}

function createEmptyStatusCounts() {
    return {
        NOT_CLOCKED_IN: 0,
        CLOCKED_IN: 0,
        PENDING_VERIFICATION: 0,
        LATE: 0,
        BYPASSED: 0,
        CLOCKED_OUT: 0,
        MISSED_CLOCK_OUT: 0,
        APPROVED_CORRECTION: 0
    };
}

module.exports = {
    CANONICAL_ATTENDANCE_STATUSES,
    CANONICAL_STATUS_SET,
    OUTSIDE_WORKPLACE_EXACT_MESSAGE,
    parseHHMM,
    isValidHHMM,
    formatDateTimeHHMM,
    evaluateClockInPunctuality,
    evaluateClockOutReminder,
    buildClosingDeadlineForShift,
    isMissedClockOutPastGrace,
    computeDutyDuration,
    computeDutyDurationFromHHMM,
    createEmptyStatusCounts
};
