import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MapPin, Camera, Shield, ShieldAlert, CheckCircle, Clock, Lock, Unlock,
  RefreshCw, Users, Settings, AlertTriangle, FileText, X, SwitchCamera,
  Building2, PlusCircle, Trash2, ExternalLink, History, Download, Eye, Edit3, BarChart3
} from 'lucide-react';
import { api, getClientDeviceFingerprint } from '../services/api.service';
import {
  EXCEPTION_CATEGORIES,
  CANONICAL_ATTENDANCE_STATUSES,
  ATTENDANCE_STATUS_META,
  canManageAttendanceSecurity,
  isCameraCaptureUnlocked,
  getRemainingTokenSeconds,
  mapAttendanceErrorToUserMessage,
  formatVerificationMethodLabel,
  formatDutyDuration
} from '../utils/attendanceSecurity.helpers';

function resolveSessionUser(propUser) {
  if (propUser && propUser.id) return propUser;
  try {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem('gbs_user');
    return raw ? JSON.parse(raw) : null;
  } catch (_e) {
    return null;
  }
}

function requestFreshBrowserGps(timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const err = new Error('Your browser or device does not support Geolocation.');
      err.code = 'GPS_ACCURACY_FAILED';
      reject(err);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyMeters: Math.round((position.coords.accuracy || 0) * 10) / 10,
          readingTimestamp: new Date(position.timestamp || Date.now()).toISOString()
        });
      },
      (geoErr) => {
        reject(geoErr);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: timeoutMs
      }
    );
  });
}

export default function AttendanceSecurityPanel({
  mode = 'embedded',
  isOpen = true,
  onClose,
  currentUser = null,
  currentRole = null,
  onAttendanceUpdated
}) {
  const activeUser = resolveSessionUser(currentUser);
  const effectiveRole = currentRole || activeUser?.role || '';
  const isAdminManager = canManageAttendanceSecurity(effectiveRole);

  const [activeSubTab, setActiveSubTab] = useState('CLOCK'); // 'CLOCK' | 'REGISTER' | 'LOCATIONS' | 'POLICY_ASSIGN' | 'MONITORING'
  const [loading, setLoading] = useState(false);
  const [statusData, setStatusData] = useState(null);
  const [myExceptions, setMyExceptions] = useState([]);

  // Staff Clock-In / Clock-Out Live State
  const [selectedAction, setSelectedAction] = useState('CLOCK_IN');
  const [dutyStartNote, setDutyStartNote] = useState('');
  const [gpsReading, setGpsReading] = useState(null);
  const [verifyingGps, setVerifyingGps] = useState(false);
  const [captureSession, setCaptureSession] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [submittingBypass, setSubmittingBypass] = useState(false);

  // Admin Live 8-Status Register, Reports & Correction State
  const [registerData, setRegisterData] = useState(null);
  const [registerFilters, setRegisterFilters] = useState({
    date: new Date().toISOString().slice(0, 10),
    status: 'ALL',
    search: '',
    department: 'ALL',
    locationId: 'ALL'
  });
  const [reportPeriod, setReportPeriod] = useState('daily');
  const [reportData, setReportData] = useState(null);
  const [runningMissedSweep, setRunningMissedSweep] = useState(false);
  const [evidenceRow, setEvidenceRow] = useState(null);
  const [correctingRow, setCorrectingRow] = useState(null);
  const [correctionForm, setCorrectionForm] = useState({
    clockInTime: '',
    clockOutTime: '',
    correctionReason: ''
  });
  const [savingCorrection, setSavingCorrection] = useState(false);

  // Live Camera Stream State (Strictly locked until captureSession token is active)
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState('user');
  const [capturedPhotoData, setCapturedPhotoData] = useState('');
  const [submittingAttendance, setSubmittingAttendance] = useState(false);

  // Feedback Messages
  const [errorBanner, setErrorBanner] = useState('');
  const [successBanner, setSuccessBanner] = useState('');

  // Exception Request Form (Staff)
  const [showExceptionForm, setShowExceptionForm] = useState(false);
  const [exceptionForm, setExceptionForm] = useState({
    actionType: 'CLOCK_IN',
    exceptionCategory: 'GPS_SIGNAL_FAILURE',
    reason: '',
    supportingEvidence: ''
  });
  const [submittingException, setSubmittingException] = useState(false);

  // Admin / HR Console State
  const [adminSummary, setAdminSummary] = useState(null);
  const [locations, setLocations] = useState([]);
  const [policy, setPolicy] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [staffDirectory, setStaffDirectory] = useState([]);
  const [securityEvents, setSecurityEvents] = useState([]);
  const [verifications, setVerifications] = useState([]);
  const [adminExceptions, setAdminExceptions] = useState([]);
  const [reviewNotesMap, setReviewNotesMap] = useState({});
  const [expandedHistoryLocId, setExpandedHistoryLocId] = useState(null);

  // New Location Form
  const [newLocation, setNewLocation] = useState({
    name: '',
    branchCode: 'MAIN',
    address: '',
    latitude: '',
    longitude: '',
    radiusMeters: 100,
    maxAccuracyMeters: 50
  });
  const [capturingAdminGps, setCapturingAdminGps] = useState(false);
  const [savingLocation, setSavingLocation] = useState(false);

  // New Assignment Form
  const [assignForm, setAssignForm] = useState({
    userId: '',
    locationId: '',
    isPrimary: true
  });
  const [savingAssignment, setSavingAssignment] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach((t) => t.stop());
      } catch (_e) { }
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch (_e) { }
    }
    setCameraActive(false);
  }, []);

  const resetCaptureFlow = useCallback(() => {
    stopCameraStream();
    setCaptureSession(null);
    setCapturedPhotoData('');
  }, [stopCameraStream]);

  // Load Staff Attendance Status
  const loadStaffStatus = useCallback(async () => {
    if (!activeUser) return;
    setLoading(true);
    try {
      const [statusRes, excRes] = await Promise.all([
        api.getMyAttendanceSecurityStatus(),
        api.getMyAttendanceExceptions().catch(() => [])
      ]);
      if (statusRes) {
        setStatusData(statusRes);
        if (statusRes.todayStatus?.nextRecommendedAction) {
          setSelectedAction(statusRes.todayStatus.nextRecommendedAction);
          setExceptionForm((prev) => ({
            ...prev,
            actionType: statusRes.todayStatus.nextRecommendedAction
          }));
        }
      }
      setMyExceptions(Array.isArray(excRes) ? excRes : []);
    } catch (err) {
      setErrorBanner(mapAttendanceErrorToUserMessage(err));
    } finally {
      setLoading(false);
    }
  }, [activeUser?.id]);

  const loadRegisterAndReports = useCallback(
    async (overrideFilters = null, overridePeriod = null) => {
      if (!isAdminManager) return;
      const f = overrideFilters || registerFilters;
      const p = overridePeriod || reportPeriod;
      try {
        const [regRes, repRes] = await Promise.all([
          api
            .getAdminAttendanceRegister({
              date: f.date,
              status: f.status !== 'ALL' ? f.status : undefined,
              search: f.search || undefined,
              department: f.department !== 'ALL' ? f.department : undefined,
              locationId: f.locationId !== 'ALL' ? f.locationId : undefined
            })
            .catch(() => null),
          api
            .getAttendanceReports({
              period: p,
              date: f.date,
              department: f.department !== 'ALL' ? f.department : undefined,
              locationId: f.locationId !== 'ALL' ? f.locationId : undefined
            })
            .catch(() => null)
        ]);
        if (regRes) setRegisterData(regRes);
        if (repRes) setReportData(repRes);
      } catch (_e) {}
    },
    [isAdminManager, registerFilters, reportPeriod]
  );

  // Load Admin / HR Governance Data
  const loadAdminData = useCallback(async () => {
    if (!isAdminManager) return;
    try {
      const [sumRes, locRes, polRes, assignRes, evRes, verRes, excRes, usersRes] = await Promise.all([
        api.getAttendanceSecuritySummary().catch(() => null),
        api.getAttendanceLocations().catch(() => []),
        api.getAttendancePolicy().catch(() => null),
        api.getAttendanceAssignments().catch(() => []),
        api.getAttendanceSecurityEvents({ limit: 60 }).catch(() => []),
        api.getAttendanceVerifications({ limit: 60 }).catch(() => []),
        api.getAttendanceExceptions().catch(() => []),
        api.getUsers().catch(() => [])
      ]);
      if (sumRes) setAdminSummary(sumRes);
      setLocations(Array.isArray(locRes) ? locRes : []);
      if (polRes) setPolicy(polRes);
      setAssignments(Array.isArray(assignRes) ? assignRes : []);
      setSecurityEvents(Array.isArray(evRes) ? evRes : []);
      setVerifications(Array.isArray(verRes) ? verRes : []);
      setAdminExceptions(Array.isArray(excRes) ? excRes : []);
      const uList = Array.isArray(usersRes) ? usersRes : (usersRes?.users || []);
      setStaffDirectory(uList.filter((u) => (u.role?.name || u.role) !== 'PATIENT'));
      await loadRegisterAndReports();
    } catch (_e) { }
  }, [isAdminManager, loadRegisterAndReports]);

  useEffect(() => {
    if (mode === 'modal' && !isOpen) {
      resetCaptureFlow();
      return;
    }
    loadStaffStatus();
    if (isAdminManager) {
      loadAdminData();
    }
    return () => {
      stopCameraStream();
    };
  }, [mode, isOpen, loadStaffStatus, loadAdminData, isAdminManager, resetCaptureFlow, stopCameraStream]);

  // Live 1-second token expiration countdown & automatic camera shutdown on expiry
  useEffect(() => {
    if (!captureSession) return undefined;
    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (!isCameraCaptureUnlocked(captureSession, current)) {
        stopCameraStream();
        setCaptureSession(null);
        setCapturedPhotoData('');
        setErrorBanner(
          'Your location verification expired. Please re-verify your location before taking your attendance photo.'
        );
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [captureSession, stopCameraStream]);

  // Attach active MediaStream to <video> element once rendered
  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive, captureSession]);

  const startLiveCamera = useCallback(async (facing = cameraFacingMode, sessionOverride = null) => {
    const activeSession = sessionOverride || captureSession;
    if (!isCameraCaptureUnlocked(activeSession, Date.now())) {
      setErrorBanner('Location authorization is required before the camera can open.');
      return;
    }
    stopCameraStream();
    setCapturedPhotoData('');
    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Live camera access is not supported on this browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 640 },
          height: { ideal: 480 }
        },
        audio: false
      });
      streamRef.current = stream;
      setCameraFacingMode(facing);
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch (camErr) {
      setErrorBanner(mapAttendanceErrorToUserMessage(camErr));
      setCameraActive(false);
    }
  }, [cameraFacingMode, captureSession, stopCameraStream]);

  // Step 1: Verify Fresh GPS & Request Server-Issued Capture Authorization Token
  const handleVerifyLocationAndAuthorize = async () => {
    setErrorBanner('');
    setSuccessBanner('');
    resetCaptureFlow();
    setVerifyingGps(true);
    try {
      const coords = await requestFreshBrowserGps();
      setGpsReading(coords);

      const authRes = await api.authorizeAttendanceCapture({
        actionType: selectedAction,
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracyMeters: coords.accuracyMeters,
        readingTimestamp: coords.readingTimestamp,
        deviceFingerprint: getClientDeviceFingerprint()
      });

      setCaptureSession(authRes);
      setNowMs(Date.now());
      setSuccessBanner(
        `Location verified at ${authRes.location?.name} (${authRes.distanceMeters}m from center). Live camera unlocked for ${authRes.ttlSeconds}s.`
      );

      // Automatically start live camera ONLY AFTER backend issued a valid captureToken
      if (statusData?.policy?.requireLiveCamera !== false) {
        await startLiveCamera(cameraFacingMode, authRes);
      }
    } catch (err) {
      setCaptureSession(null);
      setErrorBanner(mapAttendanceErrorToUserMessage(err));
    } finally {
      setVerifyingGps(false);
    }
  };

  // Step 2: Capture Live Frame from Video Element (Zero Gallery Upload)
  const handleCaptureLivePhoto = () => {
    setErrorBanner('');
    if (!isCameraCaptureUnlocked(captureSession, Date.now())) {
      resetCaptureFlow();
      setErrorBanner('Your location verification expired. Please re-verify your location.');
      return;
    }
    const videoEl = videoRef.current;
    if (!videoEl || !cameraActive) {
      setErrorBanner('Live camera preview is not active. Start the camera first.');
      return;
    }
    const width = videoEl.videoWidth || 640;
    const height = videoEl.videoHeight || 480;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(videoEl, 0, 0, width, height);

    // Subtle forensic timestamp watermark in bottom corner
    ctx.fillStyle = 'rgba(9, 24, 48, 0.72)';
    ctx.fillRect(0, height - 28, width, 28);
    ctx.fillStyle = '#E7CF88';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(
      `GBS LIVE ATTENDANCE • ${captureSession.actionType} • ${captureSession.location?.branchCode || 'SITE'} • ${new Date().toISOString()}`,
      10,
      height - 10
    );

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    setCapturedPhotoData(dataUrl);
    stopCameraStream();
  };

  // Step 3: Submit Verified Clock-In / Clock-Out with Option B Fresh GPS Re-Check
  const handleSubmitVerifiedAttendance = async () => {
    setErrorBanner('');
    setSuccessBanner('');
    if (!isCameraCaptureUnlocked(captureSession, Date.now())) {
      resetCaptureFlow();
      setErrorBanner('Your location verification expired. Please re-verify your location.');
      return;
    }
    if (statusData?.policy?.requireLiveCamera !== false && !capturedPhotoData) {
      setErrorBanner('Please capture your live camera verification photo before submitting.');
      return;
    }

    setSubmittingAttendance(true);
    try {
      // Option B: Fresh submit-time GPS re-check right before backend submission
      let submitCoords = gpsReading;
      if (statusData?.policy?.requireSubmitTimeRecheck !== false) {
        try {
          submitCoords = await requestFreshBrowserGps(10000);
          setGpsReading(submitCoords);
        } catch (recheckErr) {
          throw recheckErr;
        }
      }

      const payload = {
        captureToken: captureSession.captureToken,
        photoProofData: capturedPhotoData || undefined,
        cameraFacingMode,
        latitude: submitCoords?.latitude,
        longitude: submitCoords?.longitude,
        accuracyMeters: submitCoords?.accuracyMeters,
        readingTimestamp: submitCoords?.readingTimestamp || new Date().toISOString(),
        deviceFingerprint: getClientDeviceFingerprint(),
        department: activeUser?.role || effectiveRole || 'GENERAL',
        dutyStartNote: dutyStartNote.trim() || undefined
      };

      const res = captureSession.actionType === 'CLOCK_OUT'
        ? await api.submitVerifiedClockOut(payload)
        : await api.submitVerifiedClockIn(payload);

      resetCaptureFlow();
      setDutyStartNote('');
      setSuccessBanner(
        `${res.actionType === 'CLOCK_OUT' ? 'Clock-Out' : 'Clock-In'} verified at ${res.verification?.locationName} (${res.attendance?.attendanceNumber}).`
      );
      await loadStaffStatus();
      if (isAdminManager) await loadAdminData();
      if (typeof onAttendanceUpdated === 'function') onAttendanceUpdated();
    } catch (err) {
      setErrorBanner(mapAttendanceErrorToUserMessage(err));
    } finally {
      setSubmittingAttendance(false);
    }
  };

  const handlePanelBypass = async () => {
    setErrorBanner('');
    setSuccessBanner('');
    setSubmittingBypass(true);
    try {
      const res = await api.recordAttendanceBypass({
        department: activeUser?.role || effectiveRole || 'GENERAL',
        dutyStartNote: dutyStartNote.trim() || undefined,
        latitude: gpsReading?.latitude,
        longitude: gpsReading?.longitude,
        accuracyMeters: gpsReading?.accuracyMeters,
        deviceFingerprint: getClientDeviceFingerprint()
      });
      setSuccessBanner(
        `Bypass recorded (${res.attendance?.attendanceNumber}). You are NOT marked present and your Hospital Administrator has been alerted.`
      );
      await loadStaffStatus();
      if (isAdminManager) await loadAdminData();
      if (typeof onAttendanceUpdated === 'function') onAttendanceUpdated();
    } catch (err) {
      setErrorBanner(mapAttendanceErrorToUserMessage(err));
    } finally {
      setSubmittingBypass(false);
    }
  };

  const handleRunMissedClockOutSweep = async () => {
    setErrorBanner('');
    setSuccessBanner('');
    setRunningMissedSweep(true);
    try {
      const res = await api.runMissedClockOutSweep({});
      setSuccessBanner(
        `Missed Clock-Out sweep completed: evaluated ${res.evaluatedCount} open shift(s), flagged ${res.flaggedCount} as MISSED_CLOCK_OUT.`
      );
      await loadAdminData();
    } catch (err) {
      setErrorBanner(mapAttendanceErrorToUserMessage(err));
    } finally {
      setRunningMissedSweep(false);
    }
  };

  const handleSubmitRecordCorrection = async (e) => {
    e.preventDefault();
    if (!correctingRow) return;
    setErrorBanner('');
    setSuccessBanner('');
    setSavingCorrection(true);
    try {
      const updated = await api.correctAttendanceRecord(correctingRow.id, {
        clockInTime: correctionForm.clockInTime || undefined,
        clockOutTime: correctionForm.clockOutTime || undefined,
        correctionReason: correctionForm.correctionReason.trim()
      });
      setSuccessBanner(
        `Record ${updated.attendanceNumber} updated to APPROVED_CORRECTION with original history preserved.`
      );
      setCorrectingRow(null);
      setCorrectionForm({ clockInTime: '', clockOutTime: '', correctionReason: '' });
      await loadAdminData();
    } catch (err) {
      setErrorBanner(mapAttendanceErrorToUserMessage(err));
    } finally {
      setSavingCorrection(false);
    }
  };

  const handleExportRegisterCsv = () => {
    const rows = registerData?.records || [];
    if (rows.length === 0) return;
    const headers = [
      'Attendance Number', 'Staff Name', 'Role', 'Department', 'Workplace',
      'Canonical Status', 'Clock-In', 'Clock-Out', 'Duty Duration (min)',
      'Bypassed Earlier', 'Correction Reason', 'Corrected By'
    ];
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csvLines = [
      headers.map(escapeCsv).join(','),
      ...rows.map((r) =>
        [
          r.attendanceNumber || 'N/A',
          r.staffName,
          r.staffRole,
          r.department,
          r.locationName,
          r.canonicalStatus,
          r.clockInTime || '',
          r.clockOutTime || (r.canonicalStatus === 'MISSED_CLOCK_OUT' ? 'NOT CLOCKED OUT' : ''),
          r.dutyDurationMinutes ?? '',
          r.hadBypassEarlierToday ? 'YES' : 'NO',
          r.correctionReason || '',
          r.correctedBy || ''
        ].map(escapeCsv).join(',')
      )
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gbs-attendance-register-${registerFilters.date || 'live'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportReportCsv = () => {
    const staffRows = reportData?.staffSummary || [];
    if (staffRows.length === 0) return;
    const headers = [
      'Staff Name', 'Role', 'Department', 'Total Entries', 'Clocked In/Out',
      'Late Arrivals', 'Bypasses', 'Missed Clock-Outs', 'Approved Corrections',
      'Pending Verifications', 'Total Hours Worked'
    ];
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csvLines = [
      headers.map(escapeCsv).join(','),
      ...staffRows.map((s) =>
        [
          s.staffName, s.staffRole, s.department, s.totalEntries, s.clockedInOrOut,
          s.lateArrivals, s.bypasses, s.missedClockOuts, s.approvedCorrections,
          s.pendingVerifications, s.totalHoursWorked
        ].map(escapeCsv).join(',')
      )
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gbs-attendance-report-${reportPeriod}-${registerFilters.date || 'live'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Staff Controlled Exception Submission
  const handleSubmitException = async (e) => {
    e.preventDefault();
    setErrorBanner('');
    setSuccessBanner('');
    setSubmittingException(true);
    try {
      const created = await api.submitAttendanceException({
        ...exceptionForm,
        department: activeUser?.role || effectiveRole || 'GENERAL'
      });
      setSuccessBanner(
        `Exception request ${created.requestCode} submitted for Administrator review. Standard attendance rules remain protected.`
      );
      setExceptionForm((prev) => ({ ...prev, reason: '', supportingEvidence: '' }));
      setShowExceptionForm(false);
      await loadStaffStatus();
      if (isAdminManager) await loadAdminData();
    } catch (err) {
      setErrorBanner(mapAttendanceErrorToUserMessage(err));
    } finally {
      setSubmittingException(false);
    }
  };

  // Admin: Capture Current GPS for New Location
  const handleCaptureAdminLocationGps = async () => {
    setErrorBanner('');
    setCapturingAdminGps(true);
    try {
      const coords = await requestFreshBrowserGps();
      setNewLocation((prev) => ({
        ...prev,
        latitude: String(coords.latitude.toFixed(6)),
        longitude: String(coords.longitude.toFixed(6))
      }));
      setSuccessBanner(`Captured current GPS coordinates (${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}, ±${coords.accuracyMeters}m).`);
    } catch (err) {
      setErrorBanner(mapAttendanceErrorToUserMessage(err));
    } finally {
      setCapturingAdminGps(false);
    }
  };

  // Admin: Save New Location
  const handleCreateLocation = async (e) => {
    e.preventDefault();
    setErrorBanner('');
    setSuccessBanner('');
    setSavingLocation(true);
    try {
      const created = await api.createAttendanceLocation({
        name: newLocation.name.trim(),
        branchCode: newLocation.branchCode.trim().toUpperCase() || 'MAIN',
        address: newLocation.address.trim(),
        latitude: Number(newLocation.latitude),
        longitude: Number(newLocation.longitude),
        radiusMeters: Number(newLocation.radiusMeters) || 100,
        maxAccuracyMeters: Number(newLocation.maxAccuracyMeters) || 50
      });
      setSuccessBanner(`Authorized geofence "${created.name}" (${created.locationCode}) saved.`);
      setNewLocation({
        name: '',
        branchCode: 'MAIN',
        address: '',
        latitude: '',
        longitude: '',
        radiusMeters: 100,
        maxAccuracyMeters: 50
      });
      await Promise.all([loadAdminData(), loadStaffStatus()]);
    } catch (err) {
      setErrorBanner(mapAttendanceErrorToUserMessage(err));
    } finally {
      setSavingLocation(false);
    }
  };

  const handleToggleLocationStatus = async (loc) => {
    setErrorBanner('');
    const nextStatus = loc.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await api.updateAttendanceLocation(loc.id, { status: nextStatus });
      setSuccessBanner(`Updated ${loc.name} status to ${nextStatus}.`);
      await Promise.all([loadAdminData(), loadStaffStatus()]);
    } catch (err) {
      setErrorBanner(mapAttendanceErrorToUserMessage(err));
    }
  };

  const handleAssignEmployee = async (e) => {
    e.preventDefault();
    if (!assignForm.userId || !assignForm.locationId) return;
    setErrorBanner('');
    setSavingAssignment(true);
    try {
      await api.assignEmployeeAttendanceLocation(assignForm);
      setSuccessBanner('Staff branch assignment saved.');
      setAssignForm({ userId: '', locationId: '', isPrimary: true });
      await Promise.all([loadAdminData(), loadStaffStatus()]);
    } catch (err) {
      setErrorBanner(mapAttendanceErrorToUserMessage(err));
    } finally {
      setSavingAssignment(false);
    }
  };

  const handleRemoveAssignment = async (id) => {
    setErrorBanner('');
    try {
      await api.removeAttendanceAssignment(id);
      setSuccessBanner('Staff branch assignment removed.');
      await Promise.all([loadAdminData(), loadStaffStatus()]);
    } catch (err) {
      setErrorBanner(mapAttendanceErrorToUserMessage(err));
    }
  };

  const handleSavePolicy = async (e) => {
    e.preventDefault();
    if (!policy) return;
    setErrorBanner('');
    setSavingPolicy(true);
    try {
      const updated = await api.updateAttendancePolicy({
        enforceGeofence: Boolean(policy.enforceGeofence),
        requireAccuracyValidation: Boolean(policy.requireAccuracyValidation),
        maxAccuracyMeters: Number(policy.maxAccuracyMeters),
        maxLocationAgeSeconds: Number(policy.maxLocationAgeSeconds),
        requireLiveCamera: Boolean(policy.requireLiveCamera),
        detectMockLocations: Boolean(policy.detectMockLocations),
        requireSubmitTimeRecheck: Boolean(policy.requireSubmitTimeRecheck),
        tokenTtlSeconds: Number(policy.tokenTtlSeconds),
        allowManualOverride: Boolean(policy.allowManualOverride),
        allowOfflineExceptionQueue: Boolean(policy.allowOfflineExceptionQueue),
        retentionDays: Number(policy.retentionDays),
        officialReportingTime: policy.officialReportingTime || '07:30',
        officialClosingTime: policy.officialClosingTime || '17:00',
        lateArrivalGraceMinutes: Number(policy.lateArrivalGraceMinutes ?? 15),
        clockOutGraceMinutes: Number(policy.clockOutGraceMinutes ?? 30),
        clockOutReminderEnabled: Boolean(policy.clockOutReminderEnabled !== false),
        requirePostLoginGate: Boolean(policy.requirePostLoginGate !== false),
        institutionTimezone: policy.institutionTimezone || 'UTC'
      });
      setPolicy(updated);
      setSuccessBanner('Organization attendance security policy updated.');
      await loadStaffStatus();
    } catch (err) {
      setErrorBanner(mapAttendanceErrorToUserMessage(err));
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleReviewException = async (excId, decision) => {
    setErrorBanner('');
    try {
      const notes = reviewNotesMap[excId] || '';
      const reviewed = await api.reviewAttendanceException(excId, { decision, reviewNotes: notes });
      setSuccessBanner(
        `Exception ${reviewed.requestCode} marked ${reviewed.status} (Audit Ref: ${reviewed.auditReference}).`
      );
      await Promise.all([loadAdminData(), loadStaffStatus()]);
      if (typeof onAttendanceUpdated === 'function') onAttendanceUpdated();
    } catch (err) {
      setErrorBanner(mapAttendanceErrorToUserMessage(err));
    }
  };

  if (mode === 'modal' && !isOpen) return null;

  const cameraUnlocked = isCameraCaptureUnlocked(captureSession, nowMs);
  const remainingSec = getRemainingTokenSeconds(captureSession, nowMs);

  const panelBody = (
    <div
      className="glass-panel"
      style={{
        padding: '20px',
        border: '1px solid var(--border-gold)',
        background: 'linear-gradient(180deg, rgba(9,24,48,0.97) 0%, rgba(12,28,54,0.96) 100%)',
        color: '#F7F5EF'
      }}
    >
      {/* Header Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          paddingBottom: '14px',
          marginBottom: '16px',
          borderBottom: '1px solid rgba(194,155,79,0.28)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: 'rgba(194,155,79,0.16)',
              border: '1px solid #C29B4F',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#E7CF88'
            }}
          >
            <MapPin size={20} />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#E7CF88', fontWeight: 800 }}>
              GBS Geolocation &amp; Live Camera Attendance Security Engine
            </h3>
            <div style={{ fontSize: '0.76rem', color: '#BAA479' }}>
              Server-enforced GPS boundary verification → single-use camera authorization → live photo proof
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => {
              loadStaffStatus();
              if (isAdminManager) loadAdminData();
            }}
            className="btn-outline-gold"
            style={{ padding: '6px 10px', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          >
            <RefreshCw size={13} /> Refresh
          </button>
          {mode === 'modal' && typeof onClose === 'function' && (
            <button
              type="button"
              onClick={() => {
                resetCaptureFlow();
                onClose();
              }}
              aria-label="Close Attendance Security Window"
              className="btn-outline-gold"
              style={{ padding: '6px 10px', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              <X size={14} /> Close
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
        <button
          type="button"
          onClick={() => setActiveSubTab('CLOCK')}
          className={activeSubTab === 'CLOCK' ? 'btn-gold' : 'btn-outline-gold'}
          style={{ fontSize: '0.78rem', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <Camera size={14} /> 1. Live Clock-In / Clock-Out
        </button>

        {isAdminManager && (
          <>
            <button
              type="button"
              onClick={() => {
                setActiveSubTab('REGISTER');
                loadRegisterAndReports();
              }}
              className={activeSubTab === 'REGISTER' ? 'btn-gold' : 'btn-outline-gold'}
              style={{ fontSize: '0.78rem', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <BarChart3 size={14} /> 2. Live Register &amp; Reports ({registerData?.count ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('LOCATIONS')}
              className={activeSubTab === 'LOCATIONS' ? 'btn-gold' : 'btn-outline-gold'}
              style={{ fontSize: '0.78rem', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Building2 size={14} /> 3. Workplace Geofences ({locations.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('POLICY_ASSIGN')}
              className={activeSubTab === 'POLICY_ASSIGN' ? 'btn-gold' : 'btn-outline-gold'}
              style={{ fontSize: '0.78rem', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Settings size={14} /> 4. Duty Schedule, Branches &amp; Policy
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('MONITORING')}
              className={activeSubTab === 'MONITORING' ? 'btn-gold' : 'btn-outline-gold'}
              style={{ fontSize: '0.78rem', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <ShieldAlert size={14} /> 5. Security Audit &amp; Exceptions ({adminSummary?.pendingExceptions ?? 0} Pending)
            </button>
          </>
        )}
      </div>

      {/* Banners */}
      {errorBanner && (
        <div
          role="alert"
          style={{
            padding: '10px 14px',
            marginBottom: '14px',
            borderRadius: '8px',
            background: 'rgba(239,68,68,0.16)',
            border: '1px solid #ef4444',
            color: '#fecaca',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <AlertTriangle size={16} style={{ flexShrink: 0, color: '#f87171' }} />
          <span>{errorBanner}</span>
        </div>
      )}
      {successBanner && (
        <div
          role="status"
          style={{
            padding: '10px 14px',
            marginBottom: '14px',
            borderRadius: '8px',
            background: 'rgba(16,185,129,0.16)',
            border: '1px solid #10b981',
            color: '#a7f3d0',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <CheckCircle size={16} style={{ flexShrink: 0, color: '#34d399' }} />
          <span>{successBanner}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: STAFF LIVE GEOLOCATION + CAMERA CLOCK-IN / CLOCK-OUT           */}
      {/* ===================================================================== */}
      {activeSubTab === 'CLOCK' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Privacy & Purpose Notice */}
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              background: 'rgba(194,155,79,0.1)',
              border: '1px solid rgba(194,155,79,0.35)',
              fontSize: '0.76rem',
              color: '#F7F5EF',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px'
            }}
          >
            <Shield size={15} style={{ color: '#E7CF88', flexShrink: 0, marginTop: '2px' }} />
            <div>
              <strong style={{ color: '#E7CF88' }}>Privacy &amp; Compliance Notice:</strong> Your GPS coordinates and
              live camera photo are collected strictly at Clock-In and Clock-Out to verify authorized workplace
              presence. Gallery uploads are disabled; all verification decisions are enforced on the hospital server.
            </div>
          </div>

          {/* Shift Status & Assigned Locations */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
            <div style={{ padding: '14px', borderRadius: '10px', background: 'rgba(6,14,28,0.72)', border: '1px solid rgba(194,155,79,0.25)' }}>
              <div style={{ fontSize: '0.74rem', color: '#BAA479', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                Current Shift Status
              </div>
              {loading && !statusData ? (
                <div style={{ fontSize: '0.82rem', color: '#BAA479' }}>Loading verified shift status...</div>
              ) : (
                <>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: statusData?.todayStatus?.isClockedIn ? '#34d399' : '#E7CF88' }}>
                    {statusData?.todayStatus?.isClockedIn
                      ? `On Duty (Clocked In at ${statusData.todayStatus.openAttendance?.clockInTime})`
                      : statusData?.todayStatus?.hasCompletedShiftToday
                        ? 'Shift Completed Today'
                        : 'Not Clocked In Yet'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#cbd5e1', marginTop: '4px' }}>
                    Staff: <strong>{statusData?.employee?.name || `${activeUser?.firstName || ''} ${activeUser?.lastName || ''}`.trim()}</strong> ({effectiveRole})
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                    {(() => {
                      const stKey = statusData?.todayStatus?.canonicalStatus || 'NOT_CLOCKED_IN';
                      const stMeta = ATTENDANCE_STATUS_META[stKey] || ATTENDANCE_STATUS_META.NOT_CLOCKED_IN;
                      return (
                        <span className="badge" style={{ background: stMeta.bg, color: stMeta.color }}>
                          Status: {stMeta.label}
                        </span>
                      );
                    })()}
                    <span className="badge" style={{ background: 'rgba(194,155,79,0.18)', color: '#E7CF88' }}>
                      Duty: {statusData?.dutySchedule?.officialReportingTime || '07:30'} – {statusData?.dutySchedule?.officialClosingTime || '17:00'}
                    </span>
                    {statusData?.todayStatus?.dutyDurationMinutes > 0 && (
                      <span className="badge" style={{ background: 'rgba(56,189,248,0.16)', color: '#7dd3fc' }}>
                        Duration: {formatDutyDuration(statusData.todayStatus.dutyDurationMinutes)}
                      </span>
                    )}
                    <span className="badge" style={{ background: 'rgba(16,185,129,0.16)', color: '#6ee7b7' }}>
                      Geofence: {statusData?.policy?.enforceGeofence !== false ? 'REQUIRED' : 'ADVISORY'}
                    </span>
                    <span className="badge" style={{ background: 'rgba(56,189,248,0.16)', color: '#7dd3fc' }}>
                      GPS ≤ {statusData?.policy?.maxAccuracyMeters ?? 50}m
                    </span>
                  </div>
                  {!statusData?.todayStatus?.isClockedIn && !statusData?.todayStatus?.hasCompletedShiftToday && !statusData?.todayStatus?.bypassedToday && (
                    <div style={{ marginTop: '10px' }}>
                      <button
                        type="button"
                        disabled={submittingBypass}
                        onClick={handlePanelBypass}
                        className="btn-outline-gold"
                        style={{ padding: '5px 10px', fontSize: '0.72rem', borderColor: '#f87171', color: '#fecaca' }}
                      >
                        {submittingBypass ? 'Recording Bypass...' : 'Bypass (Not Marked Present — Alerts Admin)'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            <div style={{ padding: '14px', borderRadius: '10px', background: 'rgba(6,14,28,0.72)', border: '1px solid rgba(194,155,79,0.25)' }}>
              <div style={{ fontSize: '0.74rem', color: '#BAA479', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                Authorized Workplace Zones ({statusData?.assignedLocations?.length || 0})
              </div>
              {statusData?.assignedLocations?.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '115px', overflowY: 'auto' }}>
                  {statusData.assignedLocations.map((loc) => (
                    <div
                      key={loc.id}
                      style={{
                        fontSize: '0.76rem',
                        padding: '6px 8px',
                        borderRadius: '6px',
                        background: 'rgba(194,155,79,0.08)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px'
                      }}
                    >
                      <div>
                        <strong style={{ color: '#fff' }}>{loc.name}</strong>{' '}
                        <span style={{ color: '#E7CF88', fontFamily: 'var(--font-mono)' }}>[{loc.branchCode}]</span>
                      </div>
                      <span style={{ color: '#86efac', fontSize: '0.72rem', whiteSpace: 'nowrap' }}>
                        Radius: {loc.radiusMeters}m
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '0.78rem', color: '#fca5a5' }}>
                  No active workplace geofence locations configured yet. Ask your Hospital Administrator to add a facility location.
                </div>
              )}
            </div>
          </div>

          {/* 2-Step Locked Verification Workflow */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
            {/* Step 1: Location Verification Gate */}
            <div style={{ padding: '16px', borderRadius: '10px', background: 'rgba(6,14,28,0.8)', border: '1px solid rgba(194,155,79,0.35)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h4 style={{ margin: 0, fontSize: '0.92rem', color: '#E7CF88', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <MapPin size={16} /> Step 1: Verify Workplace Location
                </h4>
                <span className="badge" style={{ background: cameraUnlocked ? 'rgba(16,185,129,0.2)' : 'rgba(194,155,79,0.2)', color: cameraUnlocked ? '#6ee7b7' : '#E7CF88' }}>
                  {cameraUnlocked ? 'AUTHORIZED' : 'LOCKED'}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAction('CLOCK_IN');
                    resetCaptureFlow();
                  }}
                  className={selectedAction === 'CLOCK_IN' ? 'btn-gold' : 'btn-outline-gold'}
                  style={{ flex: 1, padding: '8px', fontSize: '0.8rem', justifyContent: 'center' }}
                >
                  Clock In (Start Shift)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAction('CLOCK_OUT');
                    resetCaptureFlow();
                  }}
                  className={selectedAction === 'CLOCK_OUT' ? 'btn-gold' : 'btn-outline-gold'}
                  style={{ flex: 1, padding: '8px', fontSize: '0.8rem', justifyContent: 'center' }}
                >
                  Clock Out (End Shift)
                </button>
              </div>

              {selectedAction === 'CLOCK_IN' && (
                <div style={{ marginBottom: '10px' }}>
                  <label style={{ display: 'block', fontSize: '0.72rem', color: '#BAA479', marginBottom: '3px' }}>
                    Optional Duty Start Note / Unit Assignment
                  </label>
                  <input
                    type="text"
                    value={dutyStartNote}
                    onChange={(e) => setDutyStartNote(e.target.value)}
                    placeholder="e.g. Surgical Ward Morning Shift"
                    style={{ width: '100%', padding: '7px 9px', fontSize: '0.78rem' }}
                  />
                </div>
              )}

              <button
                type="button"
                disabled={verifyingGps}
                onClick={handleVerifyLocationAndAuthorize}
                className="btn-gold"
                style={{ width: '100%', padding: '10px 14px', fontSize: '0.86rem', justifyContent: 'center', fontWeight: 800 }}
              >
                <MapPin size={16} />{' '}
                {verifyingGps
                  ? 'Reading GPS & Verifying on Server...'
                  : `Verify My GPS & Unlock Camera for ${selectedAction === 'CLOCK_OUT' ? 'Clock-Out' : 'Clock-In'}`}
              </button>

              {gpsReading && (
                <div style={{ marginTop: '10px', padding: '8px 10px', borderRadius: '6px', background: 'rgba(15,27,49,0.8)', fontSize: '0.74rem', fontFamily: 'var(--font-mono)', color: '#cbd5e1' }}>
                  GPS: {gpsReading.latitude.toFixed(6)}, {gpsReading.longitude.toFixed(6)} • Accuracy: ±{gpsReading.accuracyMeters}m
                </div>
              )}

              {cameraUnlocked && captureSession && (
                <div style={{ marginTop: '10px', padding: '10px', borderRadius: '8px', background: 'rgba(16,185,129,0.14)', border: '1px solid #10b981', fontSize: '0.78rem', color: '#a7f3d0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 700 }}>
                    <span>✓ Zone: {captureSession.location?.name}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', color: '#E7CF88' }}>
                      Expires in {remainingSec}s
                    </span>
                  </div>
                  <div style={{ fontSize: '0.72rem', marginTop: '4px', color: '#d1fae5' }}>
                    Session: {captureSession.sessionCode} • Distance: {captureSession.distanceMeters}m
                  </div>
                </div>
              )}
            </div>

            {/* Step 2: Live Camera Capture (STRICTLY LOCKED WITHOUT VALID SERVER TOKEN) */}
            <div style={{ padding: '16px', borderRadius: '10px', background: 'rgba(6,14,28,0.8)', border: cameraUnlocked ? '1px solid #10b981' : '1px solid rgba(239,68,68,0.4)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h4 style={{ margin: 0, fontSize: '0.92rem', color: cameraUnlocked ? '#6ee7b7' : '#fca5a5', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {cameraUnlocked ? <Unlock size={16} /> : <Lock size={16} />} Step 2: Live Camera Proof
                </h4>
                <span style={{ fontSize: '0.72rem', color: '#BAA479' }}>No Gallery Upload Allowed</span>
              </div>

              {!cameraUnlocked ? (
                <div
                  style={{
                    padding: '28px 16px',
                    textAlign: 'center',
                    borderRadius: '8px',
                    background: 'rgba(15,23,42,0.75)',
                    border: '1px dashed rgba(239,68,68,0.45)',
                    color: '#cbd5e1',
                    fontSize: '0.8rem'
                  }}
                >
                  <Lock size={28} style={{ color: '#f87171', marginBottom: '8px' }} />
                  <div style={{ fontWeight: 700, color: '#fff', marginBottom: '4px' }}>
                    Camera Locked Until Location Is Verified
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#BAA479' }}>
                    Complete Step 1 inside an authorized hospital zone to receive a single-use server capture token.
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {capturedPhotoData ? (
                    <div style={{ position: 'relative', borderRadius: '8px', overflow: 'hidden', border: '1px solid #10b981' }}>
                      <img
                        src={capturedPhotoData}
                        alt="Live attendance verification snapshot"
                        style={{ width: '100%', maxHeight: '240px', objectFit: 'cover', display: 'block' }}
                      />
                    </div>
                  ) : (
                    <div style={{ position: 'relative', borderRadius: '8px', overflow: 'hidden', background: '#000', minHeight: '190px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        style={{ width: '100%', maxHeight: '240px', objectFit: 'cover', display: cameraActive ? 'block' : 'none' }}
                      />
                      {!cameraActive && (
                        <button
                          type="button"
                          onClick={() => startLiveCamera(cameraFacingMode)}
                          className="btn-gold"
                          style={{ padding: '8px 14px', fontSize: '0.8rem' }}
                        >
                          <Camera size={15} /> Open Live Camera Preview
                        </button>
                      )}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {!capturedPhotoData ? (
                      <>
                        <button
                          type="button"
                          onClick={handleCaptureLivePhoto}
                          disabled={!cameraActive}
                          className="btn-gold"
                          style={{ flex: 1, padding: '8px 12px', fontSize: '0.8rem', justifyContent: 'center' }}
                        >
                          <Camera size={15} /> Capture Live Photo
                        </button>
                        <button
                          type="button"
                          onClick={() => startLiveCamera(cameraFacingMode === 'user' ? 'environment' : 'user')}
                          className="btn-outline-gold"
                          style={{ padding: '8px 10px', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                        >
                          <SwitchCamera size={14} /> {cameraFacingMode === 'user' ? 'Rear Cam' : 'Front Cam'}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={submittingAttendance}
                          onClick={handleSubmitVerifiedAttendance}
                          className="btn-gold"
                          style={{ flex: 2, padding: '10px 14px', fontSize: '0.84rem', justifyContent: 'center', fontWeight: 800 }}
                        >
                          <CheckCircle size={15} />{' '}
                          {submittingAttendance
                            ? 'Verifying Location & Saving...'
                            : `Submit Verified ${captureSession.actionType === 'CLOCK_OUT' ? 'Clock-Out' : 'Clock-In'}`}
                        </button>
                        <button
                          type="button"
                          disabled={submittingAttendance}
                          onClick={() => startLiveCamera(cameraFacingMode)}
                          className="btn-outline-gold"
                          style={{ flex: 1, padding: '10px 10px', fontSize: '0.78rem', justifyContent: 'center' }}
                        >
                          Retake Photo
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Controlled Exception Request Section */}
          <div style={{ padding: '14px', borderRadius: '10px', background: 'rgba(6,14,28,0.68)', border: '1px solid rgba(194,155,79,0.22)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#E7CF88' }}>
                  GPS, Camera, or Authorized Offsite Duty Issue?
                </div>
                <div style={{ fontSize: '0.74rem', color: '#BAA479' }}>
                  Submit an audited Attendance Exception Request for Hospital Administrator approval (never silently bypasses geofencing).
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowExceptionForm((prev) => !prev)}
                className="btn-outline-gold"
                style={{ fontSize: '0.76rem', padding: '6px 12px' }}
              >
                <FileText size={14} /> {showExceptionForm ? 'Hide Exception Form' : 'Request Attendance Exception'}
              </button>
            </div>

            {showExceptionForm && (
              <form onSubmit={handleSubmitException} style={{ marginTop: '12px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', color: '#BAA479', marginBottom: '4px' }}>Action Type</label>
                  <select
                    value={exceptionForm.actionType}
                    onChange={(e) => setExceptionForm((p) => ({ ...p, actionType: e.target.value }))}
                    style={{ width: '100%', padding: '7px' }}
                  >
                    <option value="CLOCK_IN">Clock-In</option>
                    <option value="CLOCK_OUT">Clock-Out</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', color: '#BAA479', marginBottom: '4px' }}>Exception Category</label>
                  <select
                    value={exceptionForm.exceptionCategory}
                    onChange={(e) => setExceptionForm((p) => ({ ...p, exceptionCategory: e.target.value }))}
                    style={{ width: '100%', padding: '7px' }}
                  >
                    {EXCEPTION_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.72rem', color: '#BAA479', marginBottom: '4px' }}>Detailed Reason (Minimum 6 Characters)</label>
                  <textarea
                    required
                    minLength={6}
                    rows={2}
                    value={exceptionForm.reason}
                    onChange={(e) => setExceptionForm((p) => ({ ...p, reason: e.target.value }))}
                    placeholder="Explain why GPS or live camera verification could not complete..."
                    style={{ width: '100%', padding: '8px' }}
                  />
                </div>
                <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <input
                    type="text"
                    value={exceptionForm.supportingEvidence}
                    onChange={(e) => setExceptionForm((p) => ({ ...p, supportingEvidence: e.target.value }))}
                    placeholder="Optional reference (e.g. ambulance dispatch ID, supervisor name)"
                    style={{ flex: 1, padding: '7px 10px' }}
                  />
                  <button type="submit" disabled={submittingException} className="btn-gold" style={{ padding: '8px 16px', fontSize: '0.78rem' }}>
                    {submittingException ? 'Submitting...' : 'Submit Exception for Review'}
                  </button>
                </div>
              </form>
            )}

            {myExceptions.length > 0 && (
              <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#cbd5e1' }}>My Exception Requests ({myExceptions.length})</div>
                {myExceptions.slice(0, 5).map((ex) => (
                  <div
                    key={ex.id}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '6px',
                      background: 'rgba(15,27,49,0.65)',
                      fontSize: '0.74rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '6px'
                    }}
                  >
                    <span>
                      <strong style={{ color: '#E7CF88', fontFamily: 'var(--font-mono)' }}>{ex.requestCode}</strong> • {ex.actionType} ({ex.exceptionCategory.replace(/_/g, ' ')})
                    </span>
                    <span className="badge" style={{
                      background: ex.status === 'APPROVED' ? '#143823' : (ex.status === 'REJECTED' ? '#3d1414' : '#3d3014'),
                      color: ex.status === 'APPROVED' ? '#86efac' : (ex.status === 'REJECTED' ? '#fca5a5' : '#fde047')
                    }}>
                      {ex.status}{ex.auditReference ? ` • ${ex.auditReference}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Employee Recent Verified Attendance Records */}
          {statusData?.recentVerifications?.length > 0 && (
            <div style={{ padding: '14px', borderRadius: '10px', background: 'rgba(6,14,28,0.68)', border: '1px solid rgba(194,155,79,0.22)' }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#E7CF88', marginBottom: '8px' }}>
                My Recent Attendance Verification Trail
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table" style={{ fontSize: '0.75rem' }}>
                  <thead>
                    <tr>
                      <th>Action</th>
                      <th>Method</th>
                      <th>Workplace Zone</th>
                      <th>Distance</th>
                      <th>Photo Hash</th>
                      <th>Server Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {statusData.recentVerifications.map((v) => (
                      <tr key={v.id}>
                        <td style={{ fontWeight: 700, color: '#fff' }}>{v.actionType}</td>
                        <td>
                          <span className="badge" style={{
                            background: v.verificationMethod === 'LIVE_GEOFENCE_CAMERA' ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)',
                            color: v.verificationMethod === 'LIVE_GEOFENCE_CAMERA' ? '#6ee7b7' : '#fde047'
                          }}>
                            {formatVerificationMethodLabel(v.verificationMethod)}
                          </span>
                        </td>
                        <td>{v.locationName}</td>
                        <td>{v.submitDistanceMeters !== null && v.submitDistanceMeters !== undefined ? `${v.submitDistanceMeters}m` : 'Override'}</td>
                        <td style={{ fontFamily: 'var(--font-mono)', color: '#BAA479' }}>
                          {v.photoSha256 ? `${v.photoSha256.slice(0, 12)}...` : '—'}
                        </td>
                        <td>{new Date(v.serverTimestamp).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2 (ADMIN): LIVE 8-STATUS ATTENDANCE REGISTER & DAILY/WEEKLY/MONTHLY REPORTS */}
      {/* ===================================================================== */}
      {activeSubTab === 'REGISTER' && isAdminManager && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* All 8 Canonical Status KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px' }}>
            {CANONICAL_ATTENDANCE_STATUSES.map((stKey) => {
              const meta = ATTENDANCE_STATUS_META[stKey];
              const countVal = registerData?.statusCounts?.[stKey] ?? 0;
              const isActiveFilter = registerFilters.status === stKey;
              return (
                <button
                  key={stKey}
                  type="button"
                  onClick={() => {
                    const next = { ...registerFilters, status: isActiveFilter ? 'ALL' : stKey };
                    setRegisterFilters(next);
                    loadRegisterAndReports(next, reportPeriod);
                  }}
                  style={{
                    padding: '10px 8px',
                    borderRadius: '8px',
                    background: isActiveFilter ? meta.bg : 'rgba(6,14,28,0.82)',
                    border: isActiveFilter ? `1px solid ${meta.color}` : '1px solid rgba(194,155,79,0.24)',
                    textAlign: 'center',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: meta.color, fontFamily: 'var(--font-mono)' }}>
                    {countVal}
                  </div>
                  <div style={{ fontSize: '0.64rem', color: '#e2e8f0', textTransform: 'uppercase', marginTop: '2px' }}>
                    {meta.label}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Register Filter Controls & Actions */}
          <div
            style={{
              padding: '12px',
              borderRadius: '10px',
              background: 'rgba(6,14,28,0.8)',
              border: '1px solid rgba(194,155,79,0.3)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: '8px',
              alignItems: 'end'
            }}
          >
            <div>
              <label style={{ display: 'block', fontSize: '0.7rem', color: '#BAA479', marginBottom: '3px' }}>Date</label>
              <input
                type="date"
                value={registerFilters.date}
                onChange={(e) => {
                  const next = { ...registerFilters, date: e.target.value };
                  setRegisterFilters(next);
                  loadRegisterAndReports(next, reportPeriod);
                }}
                style={{ width: '100%', padding: '6px' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.7rem', color: '#BAA479', marginBottom: '3px' }}>Staff Name / Code</label>
              <input
                type="text"
                value={registerFilters.search}
                onChange={(e) => setRegisterFilters((p) => ({ ...p, search: e.target.value }))}
                placeholder="Search staff..."
                style={{ width: '100%', padding: '6px' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.7rem', color: '#BAA479', marginBottom: '3px' }}>Status</label>
              <select
                value={registerFilters.status}
                onChange={(e) => {
                  const next = { ...registerFilters, status: e.target.value };
                  setRegisterFilters(next);
                  loadRegisterAndReports(next, reportPeriod);
                }}
                style={{ width: '100%', padding: '6px' }}
              >
                <option value="ALL">All 8 Statuses</option>
                {CANONICAL_ATTENDANCE_STATUSES.map((st) => (
                  <option key={st} value={st}>{ATTENDANCE_STATUS_META[st].label}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.7rem', color: '#BAA479', marginBottom: '3px' }}>Workplace Zone</label>
              <select
                value={registerFilters.locationId}
                onChange={(e) => {
                  const next = { ...registerFilters, locationId: e.target.value };
                  setRegisterFilters(next);
                  loadRegisterAndReports(next, reportPeriod);
                }}
                style={{ width: '100%', padding: '6px' }}
              >
                <option value="ALL">All Workplaces</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => loadRegisterAndReports(registerFilters, reportPeriod)}
                className="btn-gold"
                style={{ padding: '7px 10px', fontSize: '0.74rem' }}
              >
                Apply
              </button>
              <button
                type="button"
                onClick={handleExportRegisterCsv}
                className="btn-outline-gold"
                style={{ padding: '7px 10px', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <Download size={13} /> CSV
              </button>
            </div>
            <div>
              <button
                type="button"
                disabled={runningMissedSweep}
                onClick={handleRunMissedClockOutSweep}
                className="btn-outline-gold"
                style={{ width: '100%', padding: '7px 10px', fontSize: '0.73rem', borderColor: '#f87171', color: '#fecaca' }}
              >
                {runningMissedSweep ? 'Scanning...' : 'Run Missed Clock-Out Check'}
              </button>
            </div>
          </div>

          {/* Live Staff Attendance Register Table */}
          <div style={{ padding: '14px', borderRadius: '10px', background: 'rgba(6,14,28,0.8)', border: '1px solid rgba(194,155,79,0.28)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
              <h4 style={{ margin: 0, fontSize: '0.9rem', color: '#E7CF88' }}>
                Live Attendance Register ({registerData?.count ?? 0} Rows • Duty: {registerData?.dutySchedule?.officialReportingTime || '07:30'}–{registerData?.dutySchedule?.officialClosingTime || '17:00'})
              </h4>
            </div>
            <div style={{ overflowX: 'auto', maxHeight: '340px' }}>
              <table className="data-table" style={{ fontSize: '0.74rem' }}>
                <thead>
                  <tr>
                    <th>Staff Member</th>
                    <th>Role / Dept</th>
                    <th>Workplace</th>
                    <th>Status</th>
                    <th>Clock-In</th>
                    <th>Clock-Out</th>
                    <th>Duration</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(!registerData?.records || registerData.records.length === 0) ? (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: '16px', color: '#BAA479' }}>
                        No attendance register entries match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    registerData.records.map((row) => {
                      const stMeta = ATTENDANCE_STATUS_META[row.canonicalStatus] || ATTENDANCE_STATUS_META.NOT_CLOCKED_IN;
                      const isRealRecord = Boolean(row.attendanceNumber);
                      return (
                        <tr key={row.id}>
                          <td>
                            <strong style={{ color: '#fff' }}>{row.staffName}</strong>
                            {row.attendanceNumber && (
                              <div style={{ fontSize: '0.67rem', color: '#BAA479', fontFamily: 'var(--font-mono)' }}>
                                {row.attendanceNumber}
                              </div>
                            )}
                            {row.hadBypassEarlierToday && row.canonicalStatus !== 'BYPASSED' && (
                              <span className="badge" style={{ marginTop: '2px', background: 'rgba(239,68,68,0.2)', color: '#fca5a5', fontSize: '0.62rem' }}>
                                Bypassed Earlier Today
                              </span>
                            )}
                          </td>
                          <td>{row.staffRole}</td>
                          <td>
                            {row.locationName}
                            {row.dutyStartNote && (
                              <div style={{ fontSize: '0.68rem', color: '#cbd5e1' }}>Note: {row.dutyStartNote}</div>
                            )}
                          </td>
                          <td>
                            <span className="badge" style={{ background: stMeta.bg, color: stMeta.color }}>
                              {stMeta.label}
                            </span>
                            {row.originalStatusBeforeCorrection && (
                              <div style={{ fontSize: '0.65rem', color: '#d8b4fe', marginTop: '2px' }}>
                                Original: {row.originalStatusBeforeCorrection}
                              </div>
                            )}
                          </td>
                          <td style={{ fontFamily: 'var(--font-mono)' }}>{row.clockInTime || '—'}</td>
                          <td style={{ fontFamily: 'var(--font-mono)' }}>
                            {row.clockOutTime ? (
                              row.clockOutTime
                            ) : row.canonicalStatus === 'MISSED_CLOCK_OUT' ? (
                              <span style={{ color: '#fca5a5', fontWeight: 700 }}>Not Clocked Out</span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td>{formatDutyDuration(row.dutyDurationMinutes)}</td>
                          <td>
                            <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                              {row.verifications?.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setEvidenceRow(row)}
                                  className="btn-outline-gold"
                                  style={{ padding: '3px 7px', fontSize: '0.68rem', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                                >
                                  <Eye size={11} /> Evidence
                                </button>
                              )}
                              {isRealRecord && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCorrectingRow(row);
                                    setCorrectionForm({
                                      clockInTime: row.clockInTime && row.clockInTime !== '--:--' ? row.clockInTime : '',
                                      clockOutTime: row.clockOutTime || '',
                                      correctionReason: ''
                                    });
                                  }}
                                  className="btn-outline-gold"
                                  style={{ padding: '3px 7px', fontSize: '0.68rem', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                                >
                                  <Edit3 size={11} /> Amend
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Inline Evidence Preview Drawer */}
            {evidenceRow && (
              <div style={{ marginTop: '12px', padding: '12px', borderRadius: '8px', background: 'rgba(15,27,49,0.9)', border: '1px solid #C29B4F' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <strong style={{ color: '#E7CF88', fontSize: '0.84rem' }}>
                    Workplace Evidence — {evidenceRow.staffName} ({evidenceRow.attendanceNumber})
                  </strong>
                  <button type="button" onClick={() => setEvidenceRow(null)} className="btn-outline-gold" style={{ padding: '3px 8px', fontSize: '0.7rem' }}>
                    Close
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                  {evidenceRow.verifications.map((v) => (
                    <div key={v.id} style={{ padding: '10px', borderRadius: '8px', background: 'rgba(6,14,28,0.8)', border: '1px solid rgba(194,155,79,0.25)', fontSize: '0.73rem' }}>
                      <div style={{ fontWeight: 700, color: '#fff' }}>{v.actionType} • {formatVerificationMethodLabel(v.verificationMethod)}</div>
                      <div style={{ color: '#BAA479' }}>{new Date(v.serverTimestamp).toLocaleString()}</div>
                      {v.submitLatitude !== null && v.submitLongitude !== null && (
                        <div style={{ fontFamily: 'var(--font-mono)', marginTop: '4px', color: '#7dd3fc' }}>
                          GPS: {Number(v.submitLatitude).toFixed(5)}, {Number(v.submitLongitude).toFixed(5)} ({v.submitDistanceMeters ?? '—'}m)
                        </div>
                      )}
                      {v.photoProofData && (
                        <img
                          src={v.photoProofData}
                          alt={`Verified attendance evidence for ${evidenceRow.staffName}`}
                          style={{ width: '100%', maxHeight: '160px', objectFit: 'cover', borderRadius: '6px', marginTop: '6px', border: '1px solid #10b981' }}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Inline Authorized Correction Form (Preserves Original History) */}
            {correctingRow && (
              <form
                onSubmit={handleSubmitRecordCorrection}
                style={{ marginTop: '12px', padding: '12px', borderRadius: '8px', background: 'rgba(88,28,135,0.2)', border: '1px solid #a855f7', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '8px' }}
              >
                <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ color: '#e9d5ff', fontSize: '0.84rem' }}>
                    Authorized Attendance Correction — {correctingRow.staffName} ({correctingRow.attendanceNumber}, Current: {correctingRow.canonicalStatus})
                  </strong>
                  <button type="button" onClick={() => setCorrectingRow(null)} className="btn-outline-gold" style={{ padding: '3px 8px', fontSize: '0.7rem' }}>
                    Cancel
                  </button>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.7rem', color: '#e9d5ff' }}>Corrected Clock-In (HH:MM)</label>
                  <input
                    type="time"
                    value={correctionForm.clockInTime}
                    onChange={(e) => setCorrectionForm((p) => ({ ...p, clockInTime: e.target.value }))}
                    style={{ width: '100%', padding: '6px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.7rem', color: '#e9d5ff' }}>Corrected Clock-Out (HH:MM)</label>
                  <input
                    type="time"
                    value={correctionForm.clockOutTime}
                    onChange={(e) => setCorrectionForm((p) => ({ ...p, clockOutTime: e.target.value }))}
                    style={{ width: '100%', padding: '6px' }}
                  />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.7rem', color: '#e9d5ff' }}>Mandatory Audit Reason (Minimum 6 Characters) *</label>
                  <input
                    required
                    minLength={6}
                    type="text"
                    value={correctionForm.correctionReason}
                    onChange={(e) => setCorrectionForm((p) => ({ ...p, correctionReason: e.target.value }))}
                    placeholder="Explain reason for authorized correction (original status and timestamps remain preserved)"
                    style={{ width: '100%', padding: '7px' }}
                  />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <button type="submit" disabled={savingCorrection} className="btn-gold" style={{ padding: '7px 14px', fontSize: '0.78rem' }}>
                    {savingCorrection ? 'Saving Correction...' : 'Approve & Save Correction (Retain History)'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Daily / Weekly / Monthly Attendance Reports */}
          <div style={{ padding: '14px', borderRadius: '10px', background: 'rgba(6,14,28,0.8)', border: '1px solid rgba(194,155,79,0.28)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
              <h4 style={{ margin: 0, fontSize: '0.9rem', color: '#E7CF88' }}>
                Attendance Analytics Reports (Daily / Weekly / Monthly)
              </h4>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {[
                  ['daily', 'Daily Report'],
                  ['weekly', 'Weekly Report'],
                  ['monthly', 'Monthly Report']
                ].map(([pKey, pLabel]) => (
                  <button
                    key={pKey}
                    type="button"
                    onClick={() => {
                      setReportPeriod(pKey);
                      loadRegisterAndReports(registerFilters, pKey);
                    }}
                    className={reportPeriod === pKey ? 'btn-gold' : 'btn-outline-gold'}
                    style={{ padding: '5px 10px', fontSize: '0.74rem' }}
                  >
                    {pLabel}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleExportReportCsv}
                  className="btn-outline-gold"
                  style={{ padding: '5px 10px', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <Download size={13} /> Export Report CSV
                </button>
              </div>
            </div>

            {reportData?.summary && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '8px', marginBottom: '12px' }}>
                {[
                  { label: 'Total Entries', val: reportData.summary.totalRecords, color: '#E7CF88' },
                  { label: 'Punctuality Rate', val: `${reportData.summary.punctualityRatePct}%`, color: '#34d399' },
                  { label: 'Recorded Hours', val: `${reportData.summary.totalHoursWorked}h`, color: '#38bdf8' },
                  { label: 'Late Arrivals', val: reportData.summary.lateCount, color: '#fdba74' },
                  { label: 'Bypasses', val: reportData.summary.statusCounts?.BYPASSED ?? 0, color: '#fca5a5' },
                  { label: 'Missed Clock-Outs', val: reportData.summary.statusCounts?.MISSED_CLOCK_OUT ?? 0, color: '#f87171' },
                  { label: 'Corrections', val: reportData.summary.statusCounts?.APPROVED_CORRECTION ?? 0, color: '#e9d5ff' }
                ].map((m) => (
                  <div key={m.label} style={{ padding: '8px 10px', borderRadius: '8px', background: 'rgba(15,27,49,0.75)', textAlign: 'center' }}>
                    <div style={{ fontSize: '1.1rem', fontWeight: 800, color: m.color, fontFamily: 'var(--font-mono)' }}>{m.val}</div>
                    <div style={{ fontSize: '0.66rem', color: '#BAA479', textTransform: 'uppercase' }}>{m.label}</div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ overflowX: 'auto', maxHeight: '220px' }}>
              <table className="data-table" style={{ fontSize: '0.73rem' }}>
                <thead>
                  <tr>
                    <th>Staff Member</th>
                    <th>Dept / Role</th>
                    <th>Shifts</th>
                    <th>Late</th>
                    <th>Bypasses</th>
                    <th>Missed Out</th>
                    <th>Corrections</th>
                    <th>Total Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {(!reportData?.staffSummary || reportData.staffSummary.length === 0) ? (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', color: '#BAA479', padding: '12px' }}>
                        No attendance report entries found for this {reportPeriod} period.
                      </td>
                    </tr>
                  ) : (
                    reportData.staffSummary.map((s) => (
                      <tr key={s.staffId}>
                        <td style={{ fontWeight: 700, color: '#fff' }}>{s.staffName}</td>
                        <td>{s.staffRole}</td>
                        <td>{s.totalEntries}</td>
                        <td style={{ color: s.lateArrivals > 0 ? '#fdba74' : '#cbd5e1' }}>{s.lateArrivals}</td>
                        <td style={{ color: s.bypasses > 0 ? '#fca5a5' : '#cbd5e1' }}>{s.bypasses}</td>
                        <td style={{ color: s.missedClockOuts > 0 ? '#f87171' : '#cbd5e1', fontWeight: s.missedClockOuts > 0 ? 700 : 400 }}>{s.missedClockOuts}</td>
                        <td>{s.approvedCorrections}</td>
                        <td style={{ fontFamily: 'var(--font-mono)', color: '#7dd3fc' }}>{s.totalHoursWorked}h</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: ADMIN / HR WORKPLACE GEOFENCE LOCATIONS                        */}
      {/* ===================================================================== */}
      {activeSubTab === 'LOCATIONS' && isAdminManager && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <form
            onSubmit={handleCreateLocation}
            style={{
              padding: '16px',
              borderRadius: '10px',
              background: 'rgba(6,14,28,0.8)',
              border: '1px solid rgba(194,155,79,0.35)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: '10px'
            }}
          >
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <h4 style={{ margin: 0, fontSize: '0.9rem', color: '#E7CF88' }}>
                <PlusCircle size={15} style={{ verticalAlign: 'middle' }} /> Configure Authorized Hospital Branch / Geofence Zone
              </h4>
              <button
                type="button"
                disabled={capturingAdminGps}
                onClick={handleCaptureAdminLocationGps}
                className="btn-outline-gold"
                style={{ fontSize: '0.76rem', padding: '6px 12px' }}
              >
                <MapPin size={14} /> {capturingAdminGps ? 'Capturing GPS...' : 'Capture My Current GPS Location'}
              </button>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', color: '#BAA479', marginBottom: '3px' }}>Facility / Branch Name *</label>
              <input
                required
                type="text"
                value={newLocation.name}
                onChange={(e) => setNewLocation((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Main Teaching Hospital Campus"
                style={{ width: '100%', padding: '7px' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', color: '#BAA479', marginBottom: '3px' }}>Branch Code *</label>
              <input
                required
                type="text"
                value={newLocation.branchCode}
                onChange={(e) => setNewLocation((p) => ({ ...p, branchCode: e.target.value }))}
                placeholder="MAIN / ANNEX-2"
                style={{ width: '100%', padding: '7px' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', color: '#BAA479', marginBottom: '3px' }}>Address / Landmark</label>
              <input
                type="text"
                value={newLocation.address}
                onChange={(e) => setNewLocation((p) => ({ ...p, address: e.target.value }))}
                placeholder="Street / Campus Wing"
                style={{ width: '100%', padding: '7px' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', color: '#BAA479', marginBottom: '3px' }}>Latitude (-90 to 90) *</label>
              <input
                required
                type="number"
                step="any"
                value={newLocation.latitude}
                onChange={(e) => setNewLocation((p) => ({ ...p, latitude: e.target.value }))}
                placeholder="5.603717"
                style={{ width: '100%', padding: '7px' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', color: '#BAA479', marginBottom: '3px' }}>Longitude (-180 to 180) *</label>
              <input
                required
                type="number"
                step="any"
                value={newLocation.longitude}
                onChange={(e) => setNewLocation((p) => ({ ...p, longitude: e.target.value }))}
                placeholder="-0.186964"
                style={{ width: '100%', padding: '7px' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', color: '#BAA479', marginBottom: '3px' }}>Allowed Radius (Meters) *</label>
              <input
                required
                type="number"
                min={5}
                max={5000}
                value={newLocation.radiusMeters}
                onChange={(e) => setNewLocation((p) => ({ ...p, radiusMeters: e.target.value }))}
                style={{ width: '100%', padding: '7px' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', color: '#BAA479', marginBottom: '3px' }}>Max GPS Accuracy (Meters)</label>
              <input
                required
                type="number"
                min={5}
                max={500}
                value={newLocation.maxAccuracyMeters}
                onChange={(e) => setNewLocation((p) => ({ ...p, maxAccuracyMeters: e.target.value }))}
                style={{ width: '100%', padding: '7px' }}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button type="submit" disabled={savingLocation} className="btn-gold" style={{ width: '100%', padding: '8px 12px', fontSize: '0.8rem', justifyContent: 'center' }}>
                {savingLocation ? 'Saving...' : 'Save Geofence Location'}
              </button>
            </div>
          </form>

          {/* Configured Locations Table */}
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ fontSize: '0.77rem' }}>
              <thead>
                <tr>
                  <th>Code / Branch</th>
                  <th>Location Name</th>
                  <th>GPS Coordinates</th>
                  <th>Radius / Accuracy</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {locations.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '18px', color: '#BAA479' }}>
                      No authorized workplace geofences configured yet. Add your primary hospital location above.
                    </td>
                  </tr>
                ) : (
                  locations.map((loc) => (
                    <React.Fragment key={loc.id}>
                      <tr>
                        <td style={{ fontFamily: 'var(--font-mono)', color: '#E7CF88' }}>
                          {loc.locationCode}
                          <div style={{ fontSize: '0.68rem', color: '#BAA479' }}>Branch: {loc.branchCode}</div>
                        </td>
                        <td>
                          <strong style={{ color: '#fff' }}>{loc.name}</strong>
                          {loc.address && <div style={{ fontSize: '0.7rem', color: '#BAA479' }}>{loc.address}</div>}
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }}>
                          {Number(loc.latitude).toFixed(6)}, {Number(loc.longitude).toFixed(6)}
                          <div>
                            <a
                              href={`https://www.google.com/maps?q=${loc.latitude},${loc.longitude}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: '#38bdf8', fontSize: '0.7rem', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                            >
                              Verify on Map <ExternalLink size={11} />
                            </a>
                          </div>
                        </td>
                        <td>
                          <strong>{loc.radiusMeters}m</strong> radius
                          <div style={{ fontSize: '0.7rem', color: '#BAA479' }}>GPS ≤ {loc.maxAccuracyMeters}m</div>
                        </td>
                        <td>
                          <span className="badge" style={{
                            background: loc.status === 'ACTIVE' ? '#143823' : '#3d1414',
                            color: loc.status === 'ACTIVE' ? '#86efac' : '#fca5a5'
                          }}>
                            {loc.status}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => handleToggleLocationStatus(loc)}
                              className="btn-outline-gold"
                              style={{ fontSize: '0.7rem', padding: '3px 8px' }}
                            >
                              {loc.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setExpandedHistoryLocId((prev) => (prev === loc.id ? null : loc.id))}
                              className="btn-outline-gold"
                              style={{ fontSize: '0.7rem', padding: '3px 8px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                            >
                              <History size={11} /> History
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expandedHistoryLocId === loc.id && (
                        <tr>
                          <td colSpan={6} style={{ background: 'rgba(6,14,28,0.88)', padding: '10px 14px' }}>
                            <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#E7CF88', marginBottom: '6px' }}>
                              Location Modification History ({Array.isArray(loc.modificationHistory) ? loc.modificationHistory.length : 0})
                            </div>
                            {Array.isArray(loc.modificationHistory) && loc.modificationHistory.length > 0 ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.72rem', color: '#cbd5e1' }}>
                                {loc.modificationHistory.map((h, idx) => (
                                  <div key={idx}>
                                    [{new Date(h.at).toLocaleString()}] <strong>{h.action}</strong> by {h.by} — ({h.latitude}, {h.longitude}), radius {h.radiusMeters}m
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div style={{ fontSize: '0.72rem', color: '#BAA479' }}>Configured by {loc.configuredBy || 'Administrator'}</div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: STAFF BRANCH ASSIGNMENTS & SECURITY POLICY                     */}
      {/* ===================================================================== */}
      {activeSubTab === 'POLICY_ASSIGN' && isAdminManager && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
          {/* Staff Branch Assignments */}
          <div style={{ padding: '16px', borderRadius: '10px', background: 'rgba(6,14,28,0.8)', border: '1px solid rgba(194,155,79,0.3)' }}>
            <h4 style={{ margin: '0 0 10px 0', fontSize: '0.9rem', color: '#E7CF88', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Users size={15} /> Staff-to-Branch Geofence Assignments ({assignments.length})
            </h4>
            <p style={{ fontSize: '0.73rem', color: '#BAA479', margin: '0 0 12px 0' }}>
              Staff with explicit branch assignments may ONLY clock in/out at their assigned branch(es). Unassigned staff may use any active organization branch.
            </p>
            <form onSubmit={handleAssignEmployee} style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
              <select
                required
                value={assignForm.userId}
                onChange={(e) => setAssignForm((p) => ({ ...p, userId: e.target.value }))}
                style={{ width: '100%', padding: '7px' }}
              >
                <option value="">-- Select Hospital Staff Member --</option>
                {staffDirectory.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.firstName} {u.lastName} ({u.role?.name || u.role})
                  </option>
                ))}
              </select>
              <select
                required
                value={assignForm.locationId}
                onChange={(e) => setAssignForm((p) => ({ ...p, locationId: e.target.value }))}
                style={{ width: '100%', padding: '7px' }}
              >
                <option value="">-- Select Approved Workplace Branch --</option>
                {locations.filter((l) => l.status === 'ACTIVE').map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} [{l.branchCode}] ({l.radiusMeters}m)
                  </option>
                ))}
              </select>
              <button type="submit" disabled={savingAssignment} className="btn-gold" style={{ padding: '8px 12px', fontSize: '0.78rem', justifyContent: 'center' }}>
                {savingAssignment ? 'Assigning...' : 'Assign Staff to Branch'}
              </button>
            </form>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '240px', overflowY: 'auto' }}>
              {assignments.map((a) => (
                <div
                  key={a.id}
                  style={{
                    padding: '7px 10px',
                    borderRadius: '6px',
                    background: 'rgba(15,27,49,0.75)',
                    fontSize: '0.75rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                >
                  <div>
                    <strong style={{ color: '#fff' }}>{a.employeeName}</strong>
                    <div style={{ fontSize: '0.7rem', color: '#E7CF88' }}>
                      → {a.location?.name} [{a.location?.branchCode}]
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveAssignment(a.id)}
                    aria-label={`Remove branch assignment for ${a.employeeName}`}
                    className="btn-outline-gold"
                    style={{ padding: '4px 7px', fontSize: '0.7rem', color: '#fca5a5' }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
              {assignments.length === 0 && (
                <div style={{ fontSize: '0.75rem', color: '#BAA479', textAlign: 'center', padding: '12px' }}>
                  No explicit branch restrictions configured yet.
                </div>
              )}
            </div>
          </div>

          {/* Organization Security Policy Controls */}
          <div style={{ padding: '16px', borderRadius: '10px', background: 'rgba(6,14,28,0.8)', border: '1px solid rgba(194,155,79,0.3)' }}>
            <h4 style={{ margin: '0 0 12px 0', fontSize: '0.9rem', color: '#E7CF88', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Shield size={15} /> Organization Attendance Security Policy
            </h4>
            {policy ? (
              <form onSubmit={handleSavePolicy} style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.78rem' }}>
                {[
                  ['enforceGeofence', 'Enforce Strict Workplace Geofence Boundary'],
                  ['requireAccuracyValidation', 'Require GPS Accuracy & Freshness Validation'],
                  ['requireLiveCamera', 'Require Live Camera Picture Proof (Block Gallery)'],
                  ['detectMockLocations', 'Block Suspected Mock / Spoofed GPS Locations'],
                  ['requireSubmitTimeRecheck', 'Option B: Re-Verify Fresh GPS at Final Submit'],
                  ['requirePostLoginGate', 'Show Staff Reporting Clock-In / Bypass Gate After Login'],
                  ['clockOutReminderEnabled', 'Send Automatic Closing-Time Clock-Out Reminder'],
                  ['allowManualOverride', 'Allow Audited Exception Requests & Admin Override'],
                  ['allowOfflineExceptionQueue', 'Allow Offline Attendance Queue (Strictly PENDING_VERIFICATION)']
                ].map(([key, label]) => (
                  <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: '#F7F5EF' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(policy[key])}
                      onChange={(e) => setPolicy((p) => ({ ...p, [key]: e.target.checked }))}
                    />
                    <span>{label}</span>
                  </label>
                ))}

                <div style={{ marginTop: '4px', padding: '10px', borderRadius: '8px', background: 'rgba(15,27,49,0.72)', border: '1px solid rgba(194,155,79,0.28)' }}>
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#E7CF88', marginBottom: '8px' }}>
                    Official Institutional Duty Schedule &amp; Missed Clock-Out Rules
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.7rem', color: '#BAA479' }}>Official Reporting Time</label>
                      <input
                        type="time"
                        value={policy.officialReportingTime || '07:30'}
                        onChange={(e) => setPolicy((p) => ({ ...p, officialReportingTime: e.target.value }))}
                        style={{ width: '100%', padding: '6px' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.7rem', color: '#BAA479' }}>Official Closing Time</label>
                      <input
                        type="time"
                        value={policy.officialClosingTime || '17:00'}
                        onChange={(e) => setPolicy((p) => ({ ...p, officialClosingTime: e.target.value }))}
                        style={{ width: '100%', padding: '6px' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.7rem', color: '#BAA479' }}>Late Arrival Grace (min)</label>
                      <input
                        type="number"
                        min={0}
                        max={240}
                        value={policy.lateArrivalGraceMinutes ?? 15}
                        onChange={(e) => setPolicy((p) => ({ ...p, lateArrivalGraceMinutes: e.target.value }))}
                        style={{ width: '100%', padding: '6px' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.7rem', color: '#BAA479' }}>Clock-Out Grace (min)</label>
                      <input
                        type="number"
                        min={0}
                        max={360}
                        value={policy.clockOutGraceMinutes ?? 30}
                        onChange={(e) => setPolicy((p) => ({ ...p, clockOutGraceMinutes: e.target.value }))}
                        style={{ width: '100%', padding: '6px' }}
                      />
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '4px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.7rem', color: '#BAA479' }}>Max GPS Accuracy (m)</label>
                    <input
                      type="number"
                      min={5}
                      max={500}
                      value={policy.maxAccuracyMeters}
                      onChange={(e) => setPolicy((p) => ({ ...p, maxAccuracyMeters: e.target.value }))}
                      style={{ width: '100%', padding: '6px' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.7rem', color: '#BAA479' }}>Max GPS Age (sec)</label>
                    <input
                      type="number"
                      min={10}
                      max={300}
                      value={policy.maxLocationAgeSeconds}
                      onChange={(e) => setPolicy((p) => ({ ...p, maxLocationAgeSeconds: e.target.value }))}
                      style={{ width: '100%', padding: '6px' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.7rem', color: '#BAA479' }}>Camera Token TTL (sec)</label>
                    <input
                      type="number"
                      min={30}
                      max={300}
                      value={policy.tokenTtlSeconds}
                      onChange={(e) => setPolicy((p) => ({ ...p, tokenTtlSeconds: e.target.value }))}
                      style={{ width: '100%', padding: '6px' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.7rem', color: '#BAA479' }}>Photo Retention (days)</label>
                    <input
                      type="number"
                      min={30}
                      max={3650}
                      value={policy.retentionDays}
                      onChange={(e) => setPolicy((p) => ({ ...p, retentionDays: e.target.value }))}
                      style={{ width: '100%', padding: '6px' }}
                    />
                  </div>
                </div>

                <button type="submit" disabled={savingPolicy} className="btn-gold" style={{ marginTop: '6px', padding: '9px 14px', fontSize: '0.8rem', justifyContent: 'center' }}>
                  {savingPolicy ? 'Saving Security Policy...' : 'Save Organization Security Policy'}
                </button>
              </form>
            ) : (
              <div style={{ color: '#BAA479', fontSize: '0.78rem' }}>Loading policy configuration...</div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: ADMIN SECURITY EVENTS, VERIFICATIONS & EXCEPTION OVERRIDES     */}
      {/* ===================================================================== */}
      {activeSubTab === 'MONITORING' && isAdminManager && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Summary KPI Row */}
          {adminSummary && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '10px' }}>
              {[
                { label: 'Active Branches', val: adminSummary.activeLocations, color: '#E7CF88' },
                { label: 'Verified Clock-Ins', val: adminSummary.verifiedClockIns, color: '#34d399' },
                { label: 'Verified Clock-Outs', val: adminSummary.verifiedClockOuts, color: '#38bdf8' },
                { label: 'Admin Overrides', val: adminSummary.approvedOverrides, color: '#fbbf24' },
                { label: 'Pending Exceptions', val: adminSummary.pendingExceptions, color: '#f59e0b' },
                { label: 'Rejected Attempts', val: adminSummary.rejectedAttempts, color: '#fca5a5' },
                { label: 'Suspicious Alerts', val: adminSummary.suspiciousEvents, color: '#ef4444' }
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '8px',
                    background: 'rgba(6,14,28,0.8)',
                    border: '1px solid rgba(194,155,79,0.25)',
                    textAlign: 'center'
                  }}
                >
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: kpi.color, fontFamily: 'var(--font-mono)' }}>{kpi.val}</div>
                  <div style={{ fontSize: '0.68rem', color: '#BAA479', textTransform: 'uppercase' }}>{kpi.label}</div>
                </div>
              ))}
            </div>
          )}

          {/* Pending Exceptions Review Queue */}
          <div style={{ padding: '14px', borderRadius: '10px', background: 'rgba(6,14,28,0.8)', border: '1px solid rgba(245,158,11,0.35)' }}>
            <h4 style={{ margin: '0 0 10px 0', fontSize: '0.88rem', color: '#fde047' }}>
              Attendance Exception Requests &amp; Audited Override Queue ({adminExceptions.length})
            </h4>
            {adminExceptions.length === 0 ? (
              <div style={{ fontSize: '0.76rem', color: '#BAA479' }}>No attendance exception requests filed.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {adminExceptions.map((ex) => (
                  <div
                    key={ex.id}
                    style={{
                      padding: '10px',
                      borderRadius: '8px',
                      background: 'rgba(15,27,49,0.75)',
                      border: '1px solid rgba(194,155,79,0.2)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '10px',
                      fontSize: '0.76rem'
                    }}
                  >
                    <div style={{ flex: 1, minWidth: '220px' }}>
                      <div>
                        <strong style={{ color: '#E7CF88', fontFamily: 'var(--font-mono)' }}>{ex.requestCode}</strong> •{' '}
                        <strong style={{ color: '#fff' }}>{ex.employeeName}</strong> ({ex.actionType})
                      </div>
                      <div style={{ color: '#fde047', fontSize: '0.72rem' }}>
                        {ex.exceptionCategory.replace(/_/g, ' ')}
                      </div>
                      <div style={{ color: '#cbd5e1', marginTop: '2px' }}>{ex.reason}</div>
                    </div>

                    {ex.status === 'PENDING_REVIEW' ? (
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <input
                          type="text"
                          value={reviewNotesMap[ex.id] || ''}
                          onChange={(e) => setReviewNotesMap((p) => ({ ...p, [ex.id]: e.target.value }))}
                          placeholder="Review note..."
                          style={{ padding: '5px 8px', fontSize: '0.74rem', width: '160px' }}
                        />
                        <button
                          type="button"
                          onClick={() => handleReviewException(ex.id, 'APPROVED')}
                          className="btn-gold"
                          style={{ padding: '5px 10px', fontSize: '0.72rem' }}
                        >
                          Approve Override
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewException(ex.id, 'REJECTED')}
                          className="btn-outline-gold"
                          style={{ padding: '5px 10px', fontSize: '0.72rem', color: '#fca5a5' }}
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="badge" style={{
                        background: ex.status === 'APPROVED' ? '#143823' : '#3d1414',
                        color: ex.status === 'APPROVED' ? '#86efac' : '#fca5a5'
                      }}>
                        {ex.status} • {ex.auditReference || ex.reviewedBy}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Verification Audit Trail */}
          <div style={{ padding: '14px', borderRadius: '10px', background: 'rgba(6,14,28,0.8)', border: '1px solid rgba(194,155,79,0.25)' }}>
            <h4 style={{ margin: '0 0 10px 0', fontSize: '0.88rem', color: '#E7CF88' }}>
              Verified Attendance Records (Live Geofence+Camera vs Admin Override)
            </h4>
            <div style={{ overflowX: 'auto', maxHeight: '240px' }}>
              <table className="data-table" style={{ fontSize: '0.74rem' }}>
                <thead>
                  <tr>
                    <th>Staff</th>
                    <th>Action</th>
                    <th>Verification Method</th>
                    <th>Location</th>
                    <th>Distance</th>
                    <th>Photo Proof</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {verifications.length === 0 ? (
                    <tr><td colSpan={7} style={{ textAlign: 'center', color: '#BAA479' }}>No attendance verifications logged yet.</td></tr>
                  ) : (
                    verifications.map((v) => (
                      <tr key={v.id}>
                        <td style={{ fontWeight: 600, color: '#fff' }}>{v.employeeName}</td>
                        <td>{v.actionType}</td>
                        <td>
                          <span className="badge" style={{
                            background: v.verificationMethod === 'LIVE_GEOFENCE_CAMERA' ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)',
                            color: v.verificationMethod === 'LIVE_GEOFENCE_CAMERA' ? '#6ee7b7' : '#fde047'
                          }}>
                            {formatVerificationMethodLabel(v.verificationMethod)}
                          </span>
                        </td>
                        <td>{v.locationName}</td>
                        <td>{v.submitDistanceMeters !== null && v.submitDistanceMeters !== undefined ? `${v.submitDistanceMeters}m` : 'Override'}</td>
                        <td style={{ fontFamily: 'var(--font-mono)' }}>{v.hasPhotoProof ? `SHA256:${String(v.photoSha256 || '').slice(0, 10)}` : 'N/A'}</td>
                        <td>{new Date(v.serverTimestamp).toLocaleString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Security & Rejection Events Log */}
          <div style={{ padding: '14px', borderRadius: '10px', background: 'rgba(6,14,28,0.8)', border: '1px solid rgba(239,68,68,0.3)' }}>
            <h4 style={{ margin: '0 0 10px 0', fontSize: '0.88rem', color: '#fca5a5' }}>
              Security &amp; Boundary Enforcement Events ({securityEvents.length})
            </h4>
            <div style={{ overflowX: 'auto', maxHeight: '240px' }}>
              <table className="data-table" style={{ fontSize: '0.73rem' }}>
                <thead>
                  <tr>
                    <th>Severity</th>
                    <th>Event Type</th>
                    <th>Staff</th>
                    <th>Details</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {securityEvents.length === 0 ? (
                    <tr><td colSpan={5} style={{ textAlign: 'center', color: '#BAA479' }}>No security events logged yet.</td></tr>
                  ) : (
                    securityEvents.map((ev) => (
                      <tr key={ev.id}>
                        <td>
                          <span className="badge" style={{
                            background: ev.severity === 'CRITICAL' || ev.severity === 'HIGH' ? 'rgba(239,68,68,0.22)' : (ev.severity === 'WARNING' ? 'rgba(245,158,11,0.2)' : 'rgba(16,185,129,0.18)'),
                            color: ev.severity === 'CRITICAL' || ev.severity === 'HIGH' ? '#fca5a5' : (ev.severity === 'WARNING' ? '#fde047' : '#6ee7b7')
                          }}>
                            {ev.severity}
                          </span>
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)', color: '#E7CF88' }}>{ev.eventType}</td>
                        <td>{ev.employeeName || '—'}</td>
                        <td style={{ maxWidth: '380px' }}>{ev.message}</td>
                        <td>{new Date(ev.createdAt).toLocaleString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (mode === 'modal') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="GBS Geolocation and Live Camera Attendance Security"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9500,
          background: 'rgba(4, 10, 22, 0.84)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px',
          overflowY: 'auto'
        }}
      >
        <div style={{ width: '100%', maxWidth: '1080px', maxHeight: '92vh', overflowY: 'auto' }}>
          {panelBody}
        </div>
      </div>
    );
  }

  return panelBody;
}
