import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MapPin, Camera, Shield, ShieldAlert, CheckCircle, Clock, Lock, Unlock,
  RefreshCw, AlertTriangle, SwitchCamera, Building2, ArrowRight, WifiOff
} from 'lucide-react';
import { api, getClientDeviceFingerprint } from '../services/api.service';
import {
  OUTSIDE_WORKPLACE_MESSAGE,
  isCameraCaptureUnlocked,
  getRemainingTokenSeconds,
  mapAttendanceErrorToUserMessage
} from '../utils/attendanceSecurity.helpers';
import { useLocale } from '../context/LocaleContext';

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
      (geoErr) => reject(geoErr),
      { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs }
    );
  });
}

export default function StaffReportingClockInGate({
  currentUser,
  facilityBranding,
  statusData,
  onCompleted,
  onBypassed
}) {
  const { t } = useLocale();
  const [liveNow, setLiveNow] = useState(() => new Date());
  const [dutyStartNote, setDutyStartNote] = useState('');
  const [bypassReason, setBypassReason] = useState('');
  const [gpsReading, setGpsReading] = useState(null);
  const [checkingGps, setCheckingGps] = useState(false);
  const [outsideWorkplace, setOutsideWorkplace] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [captureSession, setCaptureSession] = useState(null);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState('user');
  const [capturedPhotoData, setCapturedPhotoData] = useState('');
  const [submittingClockIn, setSubmittingClockIn] = useState(false);
  const [submittingBypass, setSubmittingBypass] = useState(false);
  const [submittingOffline, setSubmittingOffline] = useState(false);
  const [showBypassConfirm, setShowBypassConfirm] = useState(false);
  const autoCheckedRef = useRef(false);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      } catch (_e) {}
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch (_e) {}
    }
    setCameraActive(false);
  }, []);

  // Live ticking clock & token expiry monitor
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setLiveNow(now);
      if (captureSession && !isCameraCaptureUnlocked(captureSession, now.getTime())) {
        stopCameraStream();
        setCaptureSession(null);
        setCapturedPhotoData('');
        setLocationError(
          'Your location verification expired. Please retry live location before taking your attendance photo.'
        );
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [captureSession, stopCameraStream]);

  useEffect(() => {
    return () => stopCameraStream();
  }, [stopCameraStream]);

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive, captureSession]);

  const startLiveCamera = useCallback(
    async (facing = cameraFacingMode, sessionOverride = null) => {
      const activeSession = sessionOverride || captureSession;
      if (!isCameraCaptureUnlocked(activeSession, Date.now())) {
        setLocationError('Location authorization is required before the live camera can open.');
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
        setLocationError(mapAttendanceErrorToUserMessage(camErr));
        setCameraActive(false);
      }
    },
    [cameraFacingMode, captureSession, stopCameraStream]
  );

  const runLiveLocationVerification = useCallback(async () => {
    setLocationError('');
    setStatusMessage('');
    setOutsideWorkplace(false);
    stopCameraStream();
    setCaptureSession(null);
    setCapturedPhotoData('');
    setCheckingGps(true);
    try {
      const coords = await requestFreshBrowserGps();
      setGpsReading(coords);

      const authRes = await api.authorizeAttendanceCapture({
        actionType: 'CLOCK_IN',
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracyMeters: coords.accuracyMeters,
        readingTimestamp: coords.readingTimestamp,
        deviceFingerprint: getClientDeviceFingerprint()
      });

      setCaptureSession(authRes);
      setStatusMessage(
        `Workplace location verified at ${authRes.location?.name} (${authRes.distanceMeters}m from center). Live camera unlocked for ${authRes.ttlSeconds}s.`
      );

      if (statusData?.policy?.requireLiveCamera !== false) {
        await startLiveCamera(cameraFacingMode, authRes);
      }
    } catch (err) {
      const code = String(err?.code || '').toUpperCase();
      if (code === 'OUTSIDE_GEOFENCE' || code === 'UNAUTHORIZED_BRANCH') {
        setOutsideWorkplace(true);
        setLocationError(OUTSIDE_WORKPLACE_MESSAGE);
      } else {
        setLocationError(mapAttendanceErrorToUserMessage(err));
      }
    } finally {
      setCheckingGps(false);
    }
  }, [cameraFacingMode, startLiveCamera, statusData?.policy?.requireLiveCamera, stopCameraStream]);

  // Automatic live GPS check immediately on gate load (Pages 18-19)
  useEffect(() => {
    if (autoCheckedRef.current) return;
    autoCheckedRef.current = true;
    runLiveLocationVerification();
  }, [runLiveLocationVerification]);

  const handleCaptureLivePhoto = () => {
    setLocationError('');
    if (!isCameraCaptureUnlocked(captureSession, Date.now())) {
      stopCameraStream();
      setCaptureSession(null);
      setLocationError('Your location verification expired. Please retry live location.');
      return;
    }
    const videoEl = videoRef.current;
    if (!videoEl || !cameraActive) {
      setLocationError('Start the live camera preview first before capturing your photo.');
      return;
    }
    const width = videoEl.videoWidth || 640;
    const height = videoEl.videoHeight || 480;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(videoEl, 0, 0, width, height);

    ctx.fillStyle = 'rgba(9, 24, 48, 0.78)';
    ctx.fillRect(0, height - 28, width, 28);
    ctx.fillStyle = '#E7CF88';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(
      `GBS STAFF REPORTING • CLOCK_IN • ${captureSession.location?.branchCode || 'SITE'} • ${new Date().toISOString()}`,
      10,
      height - 10
    );

    setCapturedPhotoData(canvas.toDataURL('image/jpeg', 0.82));
    stopCameraStream();
  };

  const handleSubmitProofAndClockIn = async () => {
    setLocationError('');
    if (!isCameraCaptureUnlocked(captureSession, Date.now())) {
      setCaptureSession(null);
      setLocationError('Your location verification expired. Please retry live location.');
      return;
    }
    if (statusData?.policy?.requireLiveCamera !== false && !capturedPhotoData) {
      setLocationError('Capture your live camera photo first before clocking in.');
      return;
    }

    setSubmittingClockIn(true);
    try {
      let submitCoords = gpsReading;
      if (statusData?.policy?.requireSubmitTimeRecheck !== false) {
        submitCoords = await requestFreshBrowserGps(10000);
        setGpsReading(submitCoords);
      }

      const res = await api.submitVerifiedClockIn({
        captureToken: captureSession.captureToken,
        photoProofData: capturedPhotoData || undefined,
        cameraFacingMode,
        latitude: submitCoords?.latitude,
        longitude: submitCoords?.longitude,
        accuracyMeters: submitCoords?.accuracyMeters,
        readingTimestamp: submitCoords?.readingTimestamp || new Date().toISOString(),
        deviceFingerprint: getClientDeviceFingerprint(),
        department: currentUser?.role || 'GENERAL',
        dutyStartNote: dutyStartNote.trim() || undefined
      });

      stopCameraStream();
      if (typeof onCompleted === 'function') onCompleted(res);
    } catch (err) {
      setLocationError(mapAttendanceErrorToUserMessage(err));
    } finally {
      setSubmittingClockIn(false);
    }
  };

  const handleConfirmBypass = async () => {
    setLocationError('');
    setSubmittingBypass(true);
    try {
      const res = await api.recordAttendanceBypass({
        department: currentUser?.role || 'GENERAL',
        reason: bypassReason.trim() || undefined,
        dutyStartNote: dutyStartNote.trim() || undefined,
        latitude: gpsReading?.latitude,
        longitude: gpsReading?.longitude,
        accuracyMeters: gpsReading?.accuracyMeters,
        deviceFingerprint: getClientDeviceFingerprint()
      });
      stopCameraStream();
      if (typeof onBypassed === 'function') onBypassed(res);
    } catch (err) {
      setLocationError(mapAttendanceErrorToUserMessage(err));
    } finally {
      setSubmittingBypass(false);
    }
  };

  const handleQueueOfflinePending = async () => {
    setLocationError('');
    setSubmittingOffline(true);
    try {
      const res = await api.submitOfflinePendingAttendance({
        actionType: 'CLOCK_IN',
        department: currentUser?.role || 'GENERAL',
        dutyStartNote: dutyStartNote.trim() || undefined,
        reason: 'Offline workplace reporting queued strictly as PENDING_VERIFICATION for Admin review.',
        latitude: gpsReading?.latitude,
        longitude: gpsReading?.longitude,
        accuracyMeters: gpsReading?.accuracyMeters,
        capturedAt: new Date().toISOString(),
        deviceFingerprint: getClientDeviceFingerprint()
      });
      stopCameraStream();
      if (typeof onCompleted === 'function') onCompleted(res);
    } catch (err) {
      setLocationError(mapAttendanceErrorToUserMessage(err));
    } finally {
      setSubmittingOffline(false);
    }
  };

  const fullName =
    statusData?.employee?.name ||
    `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim() ||
    currentUser?.email ||
    'Hospital Staff';
  const institutionName =
    statusData?.institution?.name ||
    facilityBranding?.hospitalName ||
    'GBS Hospital Institution';
  const dutySchedule = statusData?.dutySchedule || {
    officialReportingTime: '07:30',
    officialClosingTime: '17:00',
    lateArrivalGraceMinutes: 15
  };
  const assignedLocations = Array.isArray(statusData?.assignedLocations) ? statusData.assignedLocations : [];
  const cameraUnlocked = isCameraCaptureUnlocked(captureSession, liveNow.getTime());
  const remainingSec = getRemainingTokenSeconds(captureSession, liveNow.getTime());
  const dayAndDateStr = liveNow.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
  const tickingTimeStr = liveNow.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  const isBrowserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Staff Reporting and Workplace Evidence Clock-In"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9800,
        background: 'rgba(4, 10, 22, 0.94)',
        backdropFilter: 'blur(8px)',
        overflowY: 'auto',
        padding: '20px 14px',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center'
      }}
    >
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '920px',
          margin: 'auto 0',
          padding: '22px',
          border: '1px solid #C29B4F',
          background: 'linear-gradient(180deg, rgba(9,24,48,0.98) 0%, rgba(12,28,54,0.98) 100%)',
          color: '#F7F5EF'
        }}
      >
        {/* Top Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            borderBottom: '1px solid rgba(194,155,79,0.32)',
            paddingBottom: '14px',
            marginBottom: '16px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'rgba(194,155,79,0.18)',
                border: '1px solid #C29B4F',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#E7CF88'
              }}
            >
              <Shield size={22} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#E7CF88', fontWeight: 800 }}>
                {t('attendance.gateTitle', 'Staff Reporting & Workplace Evidence Clock-In')}
              </h2>
              <div style={{ fontSize: '0.78rem', color: '#BAA479' }}>
                {institutionName} • Live GPS Workplace Verification + Live Camera Evidence
              </div>
            </div>
          </div>

          <div
            style={{
              textAlign: 'right',
              padding: '8px 12px',
              borderRadius: '10px',
              background: 'rgba(6,14,28,0.75)',
              border: '1px solid rgba(194,155,79,0.3)'
            }}
          >
            <div style={{ fontSize: '0.74rem', color: '#BAA479' }}>{dayAndDateStr}</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#E7CF88', fontFamily: 'var(--font-mono)' }}>
              {tickingTimeStr}
            </div>
          </div>
        </div>

        {/* Staff Details + Official Duty Schedule */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '12px',
            marginBottom: '16px'
          }}
        >
          <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'rgba(6,14,28,0.72)', border: '1px solid rgba(194,155,79,0.25)' }}>
            <div style={{ fontSize: '0.7rem', color: '#BAA479', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>
              Reporting Staff Profile
            </div>
            <div style={{ fontSize: '1rem', fontWeight: 800, color: '#fff' }}>{fullName}</div>
            <div style={{ fontSize: '0.78rem', color: '#E7CF88', marginTop: '2px' }}>
              Role / Position: <strong>{String(currentUser?.role || 'STAFF').replace(/_/g, ' ')}</strong>
            </div>
            <div style={{ fontSize: '0.75rem', color: '#cbd5e1', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Building2 size={13} style={{ color: '#E7CF88' }} />
              <span>
                Assigned Workplace:{' '}
                {assignedLocations.length > 0
                  ? assignedLocations.map((l) => `${l.name} (${l.radiusMeters}m)`).join(', ')
                  : 'Institution Primary Campus'}
              </span>
            </div>
          </div>

          <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'rgba(6,14,28,0.72)', border: '1px solid rgba(194,155,79,0.25)' }}>
            <div style={{ fontSize: '0.7rem', color: '#BAA479', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>
              Official Institutional Duty Schedule
            </div>
            <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginTop: '6px' }}>
              <div>
                <div style={{ fontSize: '0.68rem', color: '#BAA479' }}>Official Reporting Time</div>
                <div style={{ fontSize: '1rem', fontWeight: 800, color: '#6ee7b7', fontFamily: 'var(--font-mono)' }}>
                  <Clock size={14} style={{ verticalAlign: 'middle' }} /> {dutySchedule.officialReportingTime}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.68rem', color: '#BAA479' }}>Official Closing Time</div>
                <div style={{ fontSize: '1rem', fontWeight: 800, color: '#7dd3fc', fontFamily: 'var(--font-mono)' }}>
                  <Clock size={14} style={{ verticalAlign: 'middle' }} /> {dutySchedule.officialClosingTime}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.68rem', color: '#BAA479' }}>Late Grace</div>
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#E7CF88' }}>
                  +{dutySchedule.lateArrivalGraceMinutes ?? 15} min
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Optional Duty Start Note */}
        <div style={{ marginBottom: '14px' }}>
          <label style={{ display: 'block', fontSize: '0.74rem', color: '#BAA479', marginBottom: '4px' }}>
            Optional Duty Start Note / Unit Assignment
          </label>
          <input
            type="text"
            value={dutyStartNote}
            onChange={(e) => setDutyStartNote(e.target.value)}
            placeholder="e.g. Morning Ward Round — Pediatric Wing, OPD Triage Desk 2"
            style={{ width: '100%', padding: '8px 10px', fontSize: '0.82rem' }}
          />
        </div>

        {/* Outside Workplace / Location Error Alert */}
        {locationError && (
          <div
            role="alert"
            style={{
              padding: '12px 14px',
              marginBottom: '14px',
              borderRadius: '10px',
              background: 'rgba(239,68,68,0.16)',
              border: '1px solid #ef4444',
              color: '#fecaca',
              fontSize: '0.84rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
              <AlertTriangle size={18} style={{ color: '#f87171', flexShrink: 0, marginTop: '2px' }} />
              <div>
                <div style={{ fontWeight: 700, color: '#fff', marginBottom: '3px' }}>
                  {outsideWorkplace ? 'Workplace Location Not Verified' : 'Location / Camera Verification Notice'}
                </div>
                <div>{locationError}</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' }}>
              <button
                type="button"
                disabled={checkingGps}
                onClick={runLiveLocationVerification}
                className="btn-gold"
                style={{ padding: '7px 14px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <RefreshCw size={14} /> {checkingGps ? 'Checking GPS...' : 'Retry Live Location'}
              </button>
              <button
                type="button"
                onClick={() => setShowBypassConfirm(true)}
                className="btn-outline-gold"
                style={{ padding: '7px 14px', fontSize: '0.8rem', borderColor: '#f87171', color: '#fecaca' }}
              >
                Bypass and Access Dashboard
              </button>
              {isBrowserOffline && statusData?.policy?.allowOfflineExceptionQueue !== false && (
                <button
                  type="button"
                  disabled={submittingOffline}
                  onClick={handleQueueOfflinePending}
                  className="btn-outline-gold"
                  style={{ padding: '7px 14px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <WifiOff size={14} /> {submittingOffline ? 'Queueing...' : 'Queue Offline (Pending Verification)'}
                </button>
              )}
            </div>
          </div>
        )}

        {statusMessage && (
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
            <CheckCircle size={16} style={{ color: '#34d399', flexShrink: 0 }} />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Step 1 + Step 2 Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: '14px',
            marginBottom: '16px'
          }}
        >
          {/* Step 1: GPS Location Status */}
          <div style={{ padding: '14px', borderRadius: '10px', background: 'rgba(6,14,28,0.8)', border: '1px solid rgba(194,155,79,0.32)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h4 style={{ margin: 0, fontSize: '0.9rem', color: '#E7CF88', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <MapPin size={15} /> Step 1: Live Workplace GPS
              </h4>
              <span
                className="badge"
                style={{
                  background: cameraUnlocked ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)',
                  color: cameraUnlocked ? '#6ee7b7' : '#fde047'
                }}
              >
                {checkingGps ? 'DETECTING...' : cameraUnlocked ? 'VERIFIED' : 'PENDING'}
              </span>
            </div>

            <button
              type="button"
              disabled={checkingGps}
              onClick={runLiveLocationVerification}
              className="btn-gold"
              style={{ width: '100%', padding: '9px 12px', fontSize: '0.82rem', justifyContent: 'center', fontWeight: 700 }}
            >
              <RefreshCw size={14} /> {checkingGps ? 'Verifying Live GPS on Server...' : 'Retry Live Location'}
            </button>

            {gpsReading && (
              <div style={{ marginTop: '10px', padding: '8px 10px', borderRadius: '6px', background: 'rgba(15,27,49,0.75)', fontSize: '0.73rem', fontFamily: 'var(--font-mono)', color: '#cbd5e1' }}>
                GPS: {gpsReading.latitude.toFixed(6)}, {gpsReading.longitude.toFixed(6)} • ±{gpsReading.accuracyMeters}m
              </div>
            )}

            {cameraUnlocked && captureSession && (
              <div style={{ marginTop: '10px', padding: '10px', borderRadius: '8px', background: 'rgba(16,185,129,0.14)', border: '1px solid #10b981', fontSize: '0.76rem', color: '#a7f3d0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                  <span>✓ {captureSession.location?.name}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: '#E7CF88' }}>{remainingSec}s left</span>
                </div>
                <div style={{ fontSize: '0.7rem', marginTop: '3px' }}>
                  Distance: {captureSession.distanceMeters}m • Session: {captureSession.sessionCode}
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Live Camera Proof */}
          <div
            style={{
              padding: '14px',
              borderRadius: '10px',
              background: 'rgba(6,14,28,0.8)',
              border: cameraUnlocked ? '1px solid #10b981' : '1px solid rgba(239,68,68,0.4)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h4 style={{ margin: 0, fontSize: '0.9rem', color: cameraUnlocked ? '#6ee7b7' : '#fca5a5', display: 'flex', alignItems: 'center', gap: '6px' }}>
                {cameraUnlocked ? <Unlock size={15} /> : <Lock size={15} />} Step 2: Live Camera Evidence
              </h4>
              <span style={{ fontSize: '0.7rem', color: '#BAA479' }}>Live Capture Only</span>
            </div>

            {!cameraUnlocked ? (
              <div style={{ padding: '24px 12px', textAlign: 'center', borderRadius: '8px', background: 'rgba(15,23,42,0.75)', border: '1px dashed rgba(239,68,68,0.45)', fontSize: '0.78rem', color: '#cbd5e1' }}>
                <Lock size={24} style={{ color: '#f87171', marginBottom: '6px' }} />
                <div style={{ fontWeight: 700, color: '#fff' }}>Camera Locked Until Workplace Verified</div>
                <div style={{ fontSize: '0.72rem', color: '#BAA479', marginTop: '3px' }}>
                  Once your live GPS confirms you are at your assigned hospital location, your camera opens automatically.
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {capturedPhotoData ? (
                  <img
                    src={capturedPhotoData}
                    alt="Live workplace verification proof"
                    style={{ width: '100%', maxHeight: '210px', objectFit: 'cover', borderRadius: '8px', border: '1px solid #10b981' }}
                  />
                ) : (
                  <div style={{ position: 'relative', borderRadius: '8px', overflow: 'hidden', background: '#000', minHeight: '175px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      style={{ width: '100%', maxHeight: '210px', objectFit: 'cover', display: cameraActive ? 'block' : 'none' }}
                    />
                    {!cameraActive && (
                      <button
                        type="button"
                        onClick={() => startLiveCamera(cameraFacingMode)}
                        className="btn-gold"
                        style={{ padding: '8px 14px', fontSize: '0.8rem' }}
                      >
                        <Camera size={15} /> Open Live Camera
                      </button>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {!capturedPhotoData ? (
                    <>
                      <button
                        type="button"
                        disabled={!cameraActive}
                        onClick={handleCaptureLivePhoto}
                        className="btn-gold"
                        style={{ flex: 1, padding: '8px 12px', fontSize: '0.8rem', justifyContent: 'center' }}
                      >
                        <Camera size={15} /> Capture Live Photo
                      </button>
                      <button
                        type="button"
                        onClick={() => startLiveCamera(cameraFacingMode === 'user' ? 'environment' : 'user')}
                        className="btn-outline-gold"
                        style={{ padding: '8px 10px', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        <SwitchCamera size={14} /> {cameraFacingMode === 'user' ? 'Rear' : 'Front'}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={submittingClockIn}
                        onClick={handleSubmitProofAndClockIn}
                        className="btn-gold"
                        style={{ flex: 2, padding: '10px 14px', fontSize: '0.84rem', justifyContent: 'center', fontWeight: 800 }}
                      >
                        <CheckCircle size={15} />{' '}
                        {submittingClockIn ? 'Verifying & Clocking In...' : 'Submit Proof & Clock In'}
                      </button>
                      <button
                        type="button"
                        disabled={submittingClockIn}
                        onClick={() => startLiveCamera(cameraFacingMode)}
                        className="btn-outline-gold"
                        style={{ flex: 1, padding: '10px 10px', fontSize: '0.78rem', justifyContent: 'center' }}
                      >
                        Retake
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bypass (Not Marked Present) Governance Box */}
        <div
          style={{
            padding: '14px',
            borderRadius: '10px',
            background: 'rgba(239,68,68,0.08)',
            border: '1px solid rgba(239,68,68,0.35)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ flex: 1, minWidth: '240px' }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#fca5a5', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <ShieldAlert size={15} /> Need Dashboard Access Without Marking Attendance?
              </div>
              <div style={{ fontSize: '0.74rem', color: '#e2e8f0', marginTop: '3px' }}>
                Choosing <strong>Bypass (Not Marked Present)</strong> grants dashboard access without marking you present, records a <strong>BYPASSED</strong> event in the live attendance register, and automatically alerts your Hospital Administrator. You can still complete a verified Clock-In later upon arriving at your workplace (your bypass history remains recorded).
              </div>
            </div>
            {!showBypassConfirm && (
              <button
                type="button"
                onClick={() => setShowBypassConfirm(true)}
                className="btn-outline-gold"
                style={{ padding: '8px 14px', fontSize: '0.8rem', borderColor: '#f87171', color: '#fecaca', whiteSpace: 'nowrap' }}
              >
                Bypass (Not Marked Present) <ArrowRight size={14} style={{ verticalAlign: 'middle' }} />
              </button>
            )}
          </div>

          {showBypassConfirm && (
            <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid rgba(239,68,68,0.28)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <input
                type="text"
                value={bypassReason}
                onChange={(e) => setBypassReason(e.target.value)}
                placeholder="Optional note for Administrator (e.g. Accessing urgent schedule remotely before arrival)"
                style={{ width: '100%', padding: '8px 10px', fontSize: '0.8rem' }}
              />
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  disabled={submittingBypass}
                  onClick={handleConfirmBypass}
                  className="btn-outline-gold"
                  style={{
                    padding: '8px 16px',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    background: 'rgba(239,68,68,0.24)',
                    borderColor: '#ef4444',
                    color: '#fff'
                  }}
                >
                  {submittingBypass ? 'Recording Bypass & Alerting Admin...' : 'Confirm Bypass & Access Dashboard (Not Marked Present)'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowBypassConfirm(false)}
                  className="btn-outline-gold"
                  style={{ padding: '8px 12px', fontSize: '0.78rem' }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
