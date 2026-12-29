import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATTENDANCE_ERROR_MESSAGES,
  EXCEPTION_CATEGORIES,
  canManageAttendanceSecurity,
  isCameraCaptureUnlocked,
  getRemainingTokenSeconds,
  mapAttendanceErrorToUserMessage,
  formatVerificationMethodLabel
} from '../src/utils/attendanceSecurity.helpers.js';

test('Attendance Security Helpers — strict camera lock without valid server token or after expiry', () => {
  const now = Date.now();
  assert.strictEqual(isCameraCaptureUnlocked(null, now), false);
  assert.strictEqual(isCameraCaptureUnlocked({}, now), false);
  assert.strictEqual(isCameraCaptureUnlocked({ captureToken: '', expiresAt: new Date(now + 60000).toISOString() }, now), false);
  assert.strictEqual(
    isCameraCaptureUnlocked({ captureToken: 'gbs_cap_valid_token', expiresAt: new Date(now - 1000).toISOString() }, now),
    false
  );
  assert.strictEqual(
    isCameraCaptureUnlocked({ captureToken: 'gbs_cap_valid_token', expiresAt: new Date(now + 90000).toISOString() }, now),
    true
  );
  assert.strictEqual(
    getRemainingTokenSeconds({ captureToken: 'gbs_cap_valid_token', expiresAt: new Date(now + 45000).toISOString() }, now),
    45
  );
  assert.strictEqual(
    getRemainingTokenSeconds({ captureToken: 'gbs_cap_valid_token', expiresAt: new Date(now - 5000).toISOString() }, now),
    0
  );
});

test('Attendance Security Helpers — Section 7 plain-language error mapping for backend, GPS, and camera failures', () => {
  assert.strictEqual(
    mapAttendanceErrorToUserMessage({ code: 'OUTSIDE_GEOFENCE' }),
    ATTENDANCE_ERROR_MESSAGES.OUTSIDE_GEOFENCE
  );
  assert.strictEqual(
    mapAttendanceErrorToUserMessage({ code: 'GPS_ACCURACY_FAILED' }),
    ATTENDANCE_ERROR_MESSAGES.GPS_ACCURACY_FAILED
  );
  assert.strictEqual(
    mapAttendanceErrorToUserMessage({ code: 'MOCK_LOCATION_SUSPECTED' }),
    ATTENDANCE_ERROR_MESSAGES.MOCK_LOCATION_SUSPECTED
  );
  assert.strictEqual(
    mapAttendanceErrorToUserMessage({ code: 'TOKEN_EXPIRED' }),
    ATTENDANCE_ERROR_MESSAGES.TOKEN_EXPIRED
  );
  assert.strictEqual(
    mapAttendanceErrorToUserMessage({ code: 'DUPLICATE_ATTENDANCE' }),
    ATTENDANCE_ERROR_MESSAGES.DUPLICATE_ATTENDANCE
  );
  // GeolocationPositionError numeric code 1 => Permission Denied
  assert.strictEqual(
    mapAttendanceErrorToUserMessage({ code: 1 }),
    ATTENDANCE_ERROR_MESSAGES.LOCATION_PERMISSION_DENIED
  );
  // MediaDevices NotAllowedError => Camera permission denied
  assert.strictEqual(
    mapAttendanceErrorToUserMessage({ name: 'NotAllowedError' }),
    ATTENDANCE_ERROR_MESSAGES.CAMERA_PERMISSION_DENIED
  );
});

test('Attendance Security Helpers — RBAC admin gating, exception categories & verification method labeling', () => {
  for (const adminRole of ['ADMINISTRATOR', 'HOSPITAL_DIRECTOR', 'HR_MANAGER', 'DEVELOPER']) {
    assert.strictEqual(canManageAttendanceSecurity(adminRole), true, `${adminRole} must be allowed to manage geofences`);
  }
  for (const staffRole of ['DOCTOR', 'NURSE', 'PHARMACIST', 'RECEPTIONIST', 'PATIENT']) {
    assert.strictEqual(canManageAttendanceSecurity(staffRole), false, `${staffRole} must not manage geofence policies`);
  }

  assert.ok(EXCEPTION_CATEGORIES.length >= 7, 'All 7 controlled exception categories must be available');
  assert.strictEqual(formatVerificationMethodLabel('LIVE_GEOFENCE_CAMERA'), 'Live Geofence + Camera');
  assert.strictEqual(formatVerificationMethodLabel('ADMIN_OVERRIDE_EXCEPTION'), 'Admin Override (Exception)');
});
