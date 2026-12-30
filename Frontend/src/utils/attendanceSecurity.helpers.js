/**
 * GBS Universal Geolocation & Camera Attendance Security — Frontend Helpers
 * Enforces Section 7 clear plain-language failure guidance, strict camera token gating,
 * and role-scoped administration controls.
 */

export const OUTSIDE_WORKPLACE_MESSAGE =
  "Workplace location not verified. You are outside your institution's approved reporting location. Move to your assigned workplace and retry, or bypass attendance to access your dashboard without being marked present.";

export const CANONICAL_ATTENDANCE_STATUSES = [
  'NOT_CLOCKED_IN',
  'CLOCKED_IN',
  'PENDING_VERIFICATION',
  'LATE',
  'BYPASSED',
  'CLOCKED_OUT',
  'MISSED_CLOCK_OUT',
  'APPROVED_CORRECTION'
];

export const ATTENDANCE_STATUS_META = {
  NOT_CLOCKED_IN: { label: 'Not Clocked In', bg: 'rgba(100,116,139,0.22)', color: '#cbd5e1' },
  CLOCKED_IN: { label: 'Clocked In', bg: 'rgba(16,185,129,0.2)', color: '#6ee7b7' },
  PENDING_VERIFICATION: { label: 'Pending Verification', bg: 'rgba(245,158,11,0.22)', color: '#fde047' },
  LATE: { label: 'Late Arrival', bg: 'rgba(249,115,22,0.24)', color: '#fdba74' },
  BYPASSED: { label: 'Bypassed (Not Present)', bg: 'rgba(239,68,68,0.24)', color: '#fca5a5' },
  CLOCKED_OUT: { label: 'Clocked Out', bg: 'rgba(56,189,248,0.2)', color: '#7dd3fc' },
  MISSED_CLOCK_OUT: { label: 'Missed Clock-Out', bg: 'rgba(220,38,38,0.3)', color: '#fecaca' },
  APPROVED_CORRECTION: { label: 'Approved Correction', bg: 'rgba(168,85,247,0.24)', color: '#e9d5ff' }
};

export const ATTENDANCE_ERROR_MESSAGES = {
  LOCATION_PERMISSION_DENIED:
    'Location access is required to clock in or clock out. Please enable location permissions for this site and try again.',
  OUTSIDE_GEOFENCE: OUTSIDE_WORKPLACE_MESSAGE,
  GPS_ACCURACY_FAILED:
    'Your GPS signal is too weak or inaccurate to verify your location. Move to an open area and try again.',
  STALE_LOCATION:
    'Your location reading is too old. Refresh your GPS location and try again.',
  MOCK_LOCATION_SUSPECTED:
    'Your location could not be trusted. Disable any mock location or VPN/GPS spoofing tool and try again.',
  UNAUTHORIZED_BRANCH:
    'You are not assigned to clock in or clock out at this workplace branch.',
  TOKEN_EXPIRED:
    'Your location verification expired. Please re-verify your location before taking your attendance photo.',
  TOKEN_INVALID:
    'Location authorization is required before attendance can be submitted.',
  TOKEN_REUSED:
    'This verification token has already been used. Please re-verify your location to submit a new attendance action.',
  TOKEN_MISMATCH:
    'Your capture authorization does not match this user, device, or attendance action. Please re-verify your location.',
  DUPLICATE_ATTENDANCE:
    'You have already recorded this attendance action for your current shift.',
  NO_OPEN_CLOCK_IN:
    'You must have an active verified clock-in before clocking out.',
  CAMERA_PERMISSION_DENIED:
    'Camera access is required to capture your live attendance verification photo.',
  NO_ACTIVE_LOCATIONS:
    'No active authorized workplace geofence locations are configured for your organization. Contact your Administrator.',
  DUPLICATE_IMAGE_HASH:
    'This attendance photograph has already been used. Please capture a fresh live photo with your camera.',
  INVALID_CAMERA_PROOF:
    'A fresh live camera photograph is required to complete attendance verification.'
};

export const EXCEPTION_CATEGORIES = [
  { value: 'GPS_SIGNAL_FAILURE', label: 'GPS Signal Failure (Indoor / Signal Blocked)' },
  { value: 'CAMERA_MALFUNCTION', label: 'Device Camera Malfunction' },
  { value: 'DEVICE_MALFUNCTION', label: 'Device Hardware / Browser Malfunction' },
  { value: 'INTERNET_INTERRUPTION', label: 'Temporary Internet Interruption' },
  { value: 'EMERGENCY_OFFSITE_DUTY', label: 'Emergency Offsite Clinical Duty / Ambulance' },
  { value: 'AUTHORIZED_OFFSITE', label: 'Authorized Offsite Hospital Assignment' },
  { value: 'APPROVED_REMOTE_WORK', label: 'Approved Remote Work Duty' }
];

export const ATTENDANCE_ADMIN_ROLES = [
  'ADMINISTRATOR',
  'HOSPITAL_DIRECTOR',
  'HR_MANAGER',
  'DEVELOPER'
];

export function canManageAttendanceSecurity(role) {
  return ATTENDANCE_ADMIN_ROLES.includes(String(role || '').toUpperCase());
}

export function isCameraCaptureUnlocked(captureSession, nowMs = Date.now()) {
  if (!captureSession || typeof captureSession !== 'object') return false;
  if (!captureSession.captureToken || typeof captureSession.captureToken !== 'string') return false;
  if (!captureSession.expiresAt) return false;
  const expiresAtMs = new Date(captureSession.expiresAt).getTime();
  if (!Number.isFinite(expiresAtMs)) return false;
  return expiresAtMs > nowMs;
}

export function getRemainingTokenSeconds(captureSession, nowMs = Date.now()) {
  if (!captureSession || !captureSession.expiresAt) return 0;
  const expiresAtMs = new Date(captureSession.expiresAt).getTime();
  if (!Number.isFinite(expiresAtMs)) return 0;
  return Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000));
}

export function mapAttendanceErrorToUserMessage(err) {
  if (!err) return 'Attendance verification failed. Please try again.';

  // 1. Canonical Backend / Engine error codes
  const code = String(err.code || '').toUpperCase();
  if (code && ATTENDANCE_ERROR_MESSAGES[code]) {
    return ATTENDANCE_ERROR_MESSAGES[code];
  }

  // 2. Browser GeolocationPositionError numeric codes
  if (typeof err.code === 'number') {
    if (err.code === 1) return ATTENDANCE_ERROR_MESSAGES.LOCATION_PERMISSION_DENIED;
    if (err.code === 2) return ATTENDANCE_ERROR_MESSAGES.GPS_ACCURACY_FAILED;
    if (err.code === 3) {
      return 'Could not obtain a fresh GPS reading before timeout. Move closer to a window or open area and try again.';
    }
  }

  // 3. Browser MediaDevices / Camera permission errors
  const errName = String(err.name || '');
  if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
    return ATTENDANCE_ERROR_MESSAGES.CAMERA_PERMISSION_DENIED;
  }
  if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
    return 'No active camera was detected on this device. Connect a camera or submit an Attendance Exception Request.';
  }
  if (errName === 'NotReadableError' || errName === 'TrackStartError') {
    return 'Your camera is currently busy in another application. Close other camera apps and try again.';
  }

  return err.message || 'Could not complete attendance verification. Please try again.';
}

export function formatVerificationMethodLabel(method) {
  if (method === 'LIVE_GEOFENCE_CAMERA') return 'Live Geofence + Camera';
  if (method === 'ADMIN_OVERRIDE_EXCEPTION') return 'Admin Override (Exception)';
  if (method === 'BYPASS_NOT_PRESENT') return 'Bypassed (Not Present)';
  if (method === 'OFFLINE_PENDING_REVIEW') return 'Offline Queue (Pending Review)';
  return String(method || 'Unknown').replace(/_/g, ' ');
}

export function formatDutyDuration(minutes) {
  const mins = Number(minutes);
  if (!Number.isFinite(mins) || mins <= 0) return '—';
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  if (h === 0) return `${m}m`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function shouldShowPostLoginAttendanceGate(user, statusData) {
  if (!user || !user.id) return false;
  const role = String(user.role || '').toUpperCase();
  if (!role || role === 'PATIENT' || role === 'DEVELOPER') return false;
  if (!statusData || !statusData.todayStatus) return false;
  return Boolean(statusData.todayStatus.requiresPostLoginGate);
}
