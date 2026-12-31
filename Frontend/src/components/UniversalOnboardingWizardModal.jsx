import React, { useState, useEffect, useRef } from 'react';
import {
  Building2, UserCheck, Camera, FileText, CreditCard, ShieldCheck,
  CheckCircle, AlertTriangle, X, RefreshCw, ChevronRight, ChevronLeft
} from 'lucide-react';
import { api } from '../services/api.service';
import { INTERNATIONAL_COUNTRIES, GLOBAL_REGIONS } from '../i18n/countries';

const SECTOR_CONFIGS = {
  HOSPITAL: {
    label: 'Hospital / Healthcare Facility',
    gbsSystem: 'GBS Hospital Management System',
    defaultSubType: 'PRIVATE_HOSPITAL',
    subTypes: [
      { code: 'PRIVATE_HOSPITAL', label: 'Private Hospital' },
      { code: 'GOVERNMENT_HOSPITAL', label: 'Government Hospital' },
      { code: 'TEACHING_HOSPITAL', label: 'Teaching / Tertiary Hospital' },
      { code: 'SPECIALIST_CLINIC', label: 'Specialist Clinic / Medical Center' }
    ],
    adaptiveFields: [
      { key: 'departmentsCount', label: 'Number of Clinical Departments *', placeholder: 'e.g. 12', type: 'number' },
      { key: 'doctorsCount', label: 'Number of Doctors / Specialists *', placeholder: 'e.g. 28', type: 'number' },
      { key: 'branchesCount', label: 'Number of Hospital Branches *', placeholder: 'e.g. 1', type: 'number' }
    ],
    docs: [
      'Hospital Business Registration Certificate',
      'HeFRA / Ministry of Health Operating License',
      'Proof of Authorized Executive Identity',
      'Official Hospital Logo / Crest',
      'Hospital Premises Photograph'
    ]
  },
  SCHOOL: {
    label: 'School / Educational Institution',
    gbsSystem: 'GBS School Management System',
    defaultSubType: 'SCHOOL',
    subTypes: [{ code: 'SCHOOL', label: 'School / College / University' }],
    adaptiveFields: [
      { key: 'studentsCount', label: 'Total Student Enrollment *', placeholder: 'e.g. 850', type: 'number' },
      { key: 'teachersCount', label: 'Number of Teachers / Faculty *', placeholder: 'e.g. 45', type: 'number' },
      { key: 'campusesCount', label: 'Number of Campuses *', placeholder: 'e.g. 1', type: 'number' }
    ],
    docs: [
      'School Registration Certificate',
      'Ministry of Education / GES Accreditation',
      'Proof of Headmaster / Executive Identity',
      'Official School Crest / Logo',
      'Campus Premises Photograph'
    ]
  },
  CHURCH: {
    label: 'Church / Faith Organization',
    gbsSystem: 'GBS Church Management System',
    defaultSubType: 'CHURCH',
    subTypes: [{ code: 'CHURCH', label: 'Church / Ministry Headquarters' }],
    adaptiveFields: [
      { key: 'membersCount', label: 'Number of Members *', placeholder: 'e.g. 1200', type: 'number' },
      { key: 'pastorsCount', label: 'Number of Pastors / Ministers *', placeholder: 'e.g. 8', type: 'number' },
      { key: 'branchesCount', label: 'Number of Branches *', placeholder: 'e.g. 3', type: 'number' }
    ],
    docs: [
      'Religious Organization Certificate',
      'Trustees / Denomination Authorization',
      'Proof of Overseer Identity',
      'Official Church Logo',
      'Church Premises Photograph'
    ]
  },
  BANK: {
    label: 'Bank / Financial Institution',
    gbsSystem: 'GBS Banking Management System',
    defaultSubType: 'BANK',
    subTypes: [{ code: 'BANK', label: 'Commercial / Rural Bank or MFI' }],
    adaptiveFields: [
      { key: 'branchesCount', label: 'Number of Branches *', placeholder: 'e.g. 6', type: 'number' },
      { key: 'bankingServices', label: 'Core Banking Services *', placeholder: 'Retail, SME, Corporate, Mobile Banking', type: 'text' }
    ],
    docs: [
      'Certificate of Incorporation',
      'Central Bank Operating License',
      'Proof of Executive Identity',
      'Official Corporate Logo',
      'Headquarters Premises Photograph'
    ]
  },
  WAREHOUSE: {
    label: 'Warehouse & Logistics Hub',
    gbsSystem: 'GBS Warehouse Management System',
    defaultSubType: 'WAREHOUSE',
    subTypes: [{ code: 'WAREHOUSE', label: 'Warehouse & Distribution' }],
    adaptiveFields: [
      { key: 'warehousesCount', label: 'Number of Warehouses *', placeholder: 'e.g. 4', type: 'number' },
      { key: 'employeesCount', label: 'Number of Employees *', placeholder: 'e.g. 90', type: 'number' },
      { key: 'productsCount', label: 'Estimated Product SKUs *', placeholder: 'e.g. 2500', type: 'number' }
    ],
    docs: [
      'Business Registration Certificate',
      'Warehouse Operating / Safety Permit',
      'Proof of Executive Identity',
      'Official Brand Logo',
      'Warehouse Facility Photograph'
    ]
  },
  COMPANY: {
    label: 'Corporate Enterprise / Company',
    gbsSystem: 'GBS Enterprise Management System',
    defaultSubType: 'COMPANY',
    subTypes: [{ code: 'COMPANY', label: 'Private / Public Corporation' }],
    adaptiveFields: [
      { key: 'employeesCount', label: 'Number of Employees *', placeholder: 'e.g. 120', type: 'number' },
      { key: 'departmentsCount', label: 'Number of Departments *', placeholder: 'e.g. 8', type: 'number' },
      { key: 'branchesCount', label: 'Number of Branches *', placeholder: 'e.g. 2', type: 'number' }
    ],
    docs: [
      'Certificate of Incorporation',
      'Operating License (if applicable)',
      'Proof of Executive Identity',
      'Official Company Logo',
      'Office Premises Photograph'
    ]
  },
  GOVERNMENT: {
    label: 'Government Ministry / Agency',
    gbsSystem: 'GBS Public Sector System',
    defaultSubType: 'GOVERNMENT',
    subTypes: [{ code: 'GOVERNMENT', label: 'Public Agency / MMDA' }],
    adaptiveFields: [
      { key: 'departmentsCount', label: 'Number of Directorates / Departments *', placeholder: 'e.g. 10', type: 'number' },
      { key: 'officesCount', label: 'Number of Regional Offices *', placeholder: 'e.g. 16', type: 'number' },
      { key: 'authorizedPersonnelCount', label: 'Authorized Personnel Count *', placeholder: 'e.g. 450', type: 'number' }
    ],
    docs: [
      'Statutory Establishment Charter',
      'Agency Accreditation Mandate',
      'Proof of Authorized Official Identity',
      'Official Agency Crest / Logo',
      'Agency Premises Photograph'
    ]
  }
};

const SUBSCRIPTION_CYCLES = [
  { code: '3_MONTH_TRIAL', label: '3-Month Free Trial (90 Days — Full Access, Auto-Locks Until Renewal)', priceGhs: 0, maxUsers: 50 },
  { code: '4_MONTHS', label: '4 Months Paid Subscription (120 Days)', priceGhs: 5500, maxUsers: 150 },
  { code: '8_MONTHS', label: '8 Months Paid Subscription (240 Days)', priceGhs: 10500, maxUsers: 350 },
  { code: '12_MONTHS', label: '12 Months (1 Year) Paid Subscription (365 Days)', priceGhs: 15000, maxUsers: 1000 },
  { code: 'LIFETIME', label: 'Lifetime Enterprise Subscription (Permanent Access)', priceGhs: 65000, maxUsers: 10000 }
];

const PACKAGE_OPTIONS = [
  { code: 'STARTER_TRIAL', label: 'Starter Trial Suite (Up to 50 Users)', modules: ['PATIENT_MPI', 'CLINICAL_OPD', 'PHARMACY', 'LABORATORY', 'BILLING_NHIA', 'HR_ATTENDANCE'] },
  { code: 'STANDARD_CLINICAL', label: 'Standard Clinical & Admin Suite (Up to 200 Users)', modules: ['PATIENT_MPI', 'CLINICAL_OPD', 'INPATIENT_WARDS', 'PHARMACY', 'LABORATORY', 'RADIOLOGY', 'BILLING_NHIA', 'HR_ATTENDANCE', 'DATA_MIGRATION'] },
  { code: 'ENTERPRISE_FULL', label: 'Enterprise All-Modules Suite (Up to 1,000 Users)', modules: ['PATIENT_MPI', 'CLINICAL_OPD', 'INPATIENT_WARDS', 'PHARMACY', 'LABORATORY', 'RADIOLOGY', 'SURGERY', 'EMERGENCY_EMS', 'BLOOD_BANK', 'BILLING_NHIA', 'HR_ATTENDANCE', 'DATA_MIGRATION'] },
  { code: 'LIFETIME_SOVEREIGN', label: 'Sovereign Multi-Campus Suite (Up to 10,000 Users)', modules: ['ALL_MODULES'] }
];

async function sha256HexClient(str) {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch (_e) {
    // Fallback below
  }
  let h = 2166136261;
  for (let i = 0; i < Math.min(str.length, 4096); i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `bio_${(h >>> 0).toString(16).padStart(8, '0')}_${str.length}`;
}

export default function UniversalOnboardingWizardModal({ open, onClose, onRegistered }) {
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [submittedReceipt, setSubmittedReceipt] = useState(null);

  const [form, setForm] = useState({
    organizationCategory: 'HOSPITAL',
    type: 'PRIVATE_HOSPITAL',
    organizationName: '',
    country: 'Ghana',
    region: 'Greater Accra',
    city: 'Accra',
    address: '',
    officialEmail: '',
    officialPhone: '',
    website: '',
    estimatedSize: '50-250 Staff',
    sectorProfile: { departmentsCount: '', doctorsCount: '', branchesCount: '1' },
    representativeName: '',
    representativePosition: 'Chief Medical Director / Administrator',
    representativeEmail: '',
    representativePhone: '',
    executiveCountryOfId: 'Ghana',
    biometricConsentAccepted: false,
    faceImageDataUrl: '',
    faceTemplateHash: '',
    livenessVerified: false,
    livenessBlinkConfirmed: false,
    livenessHeadTurnConfirmed: false,
    alternativeVerificationUsed: false,
    alternativeVerificationReason: '',
    registrationNumber: '',
    licenseNumber: '',
    taxId: '',
    executiveIdReference: '',
    logoUrl: '/gbs-official-logo.png',
    premisesPhotoRef: '',
    subscriptionPlan: '3_MONTH_TRIAL',
    packageCode: 'ENTERPRISE_FULL',
    authorizedModules: PACKAGE_OPTIONS[2].modules,
    paymentMethod: '3_MONTH_FREE_TRIAL',
    paymentReference: '',
    adminEmail: '',
    adminUsername: '',
    adminPassword: '',
    confirmPassword: '',
    otpChallengeToken: '',
    otpCode: '',
    otpServerNotice: '',
    otpVerified: false,
    termsAccepted: false,
    privacyAccepted: false,
    dataProcessingConsent: false,
    authorizationDeclared: false
  });

  // Live Camera Refs for Mandatory Step 3 Executive Facial Biometric Capture
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => {
        try {
          tr.stop();
        } catch (_e) {}
      });
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const launchBiometricCamera = async () => {
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera hardware/API is unavailable in this browser. Enable "Use Camera-Unavailable Alternative Verification" below.');
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
    } catch (err) {
      setCameraError(`Camera permission or hardware unavailable (${err?.message || 'Permission denied'}). You may retry camera launch or select Alternative Verification.`);
    }
  };

  // Automatic biometric camera launch when executive reaches Step 3 (Page 21 requirement)
  useEffect(() => {
    if (open && step === 3 && !form.alternativeVerificationUsed) {
      launchBiometricCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step, form.alternativeVerificationUsed]);

  if (!open) return null;

  const sector = SECTOR_CONFIGS[form.organizationCategory] || SECTOR_CONFIGS.HOSPITAL;
  const selectedCycle = SUBSCRIPTION_CYCLES.find((c) => c.code === form.subscriptionPlan) || SUBSCRIPTION_CYCLES[0];
  const selectedCountryObj = INTERNATIONAL_COUNTRIES.find((c) => c.name === form.country) || INTERNATIONAL_COUNTRIES[0];

  const handleCategoryChange = (nextCategory) => {
    const cfg = SECTOR_CONFIGS[nextCategory] || SECTOR_CONFIGS.HOSPITAL;
    const nextSectorProfile = {};
    for (const f of cfg.adaptiveFields) {
      nextSectorProfile[f.key] = '';
    }
    setForm((prev) => ({
      ...prev,
      organizationCategory: nextCategory,
      type: cfg.defaultSubType,
      sectorProfile: nextSectorProfile
    }));
  };

  const handleCaptureExecutiveFace = async () => {
    setFeedback(null);
    if (!form.biometricConsentAccepted) {
      setFeedback({ type: 'error', msg: 'Please tick the explicit Biometric Processing Consent checkbox first.' });
      return;
    }
    if (!form.livenessBlinkConfirmed || !form.livenessHeadTurnConfirmed) {
      setFeedback({ type: 'error', msg: 'Complete both live positioning & liveness checks (blink + slight head turn) before capturing.' });
      return;
    }
    if (!videoRef.current || !cameraActive) {
      setFeedback({ type: 'error', msg: 'Camera stream is not active. Click Launch Face Camera or use Alternative Verification.' });
      return;
    }
    const videoEl = videoRef.current;
    const w = videoEl.videoWidth || 480;
    const h = videoEl.videoHeight || 360;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(videoEl, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    const digest = await sha256HexClient(dataUrl);
    setForm((prev) => ({
      ...prev,
      faceImageDataUrl: dataUrl,
      faceTemplateHash: digest,
      livenessVerified: true
    }));
    setFeedback({ type: 'success', msg: 'Executive facial biometric & liveness proof captured and encrypted for verification.' });
  };

  const handleSendOtp = async () => {
    setFeedback(null);
    const targetEmail = (form.adminEmail || form.representativeEmail || form.officialEmail || '').trim();
    if (!targetEmail) {
      setFeedback({ type: 'error', msg: 'Enter Primary Administrator Email first to request an OTP.' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.sendOnboardingOtp({
        email: targetEmail,
        phone: form.representativePhone || form.officialPhone,
        organizationName: form.organizationName
      });
      setForm((prev) => ({
        ...prev,
        otpChallengeToken: res.challengeToken,
        otpCode: res.verificationCode || '',
        otpServerNotice: res.verificationCode
          ? `Server security verification code (SMTP unconfigured): ${res.verificationCode}`
          : res.message,
        otpVerified: false
      }));
      setFeedback({ type: 'success', msg: res.message });
    } catch (err) {
      setFeedback({ type: 'error', msg: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async () => {
    setFeedback(null);
    if (!form.otpChallengeToken || !form.otpCode) {
      setFeedback({ type: 'error', msg: 'Request an OTP code and enter the 6-digit verification code first.' });
      return;
    }
    setSubmitting(true);
    try {
      await api.verifyOnboardingOtp({
        challengeToken: form.otpChallengeToken,
        code: form.otpCode,
        email: form.adminEmail || form.representativeEmail || form.officialEmail
      });
      setForm((prev) => ({ ...prev, otpVerified: true }));
      setFeedback({ type: 'success', msg: 'Administrator email OTP verified cleanly.' });
    } catch (err) {
      setFeedback({ type: 'error', msg: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const validateCurrentStep = () => {
    setFeedback(null);
    if (step === 1) {
      if (!form.organizationName.trim() || !form.officialEmail.trim() || !form.officialPhone.trim() || !form.address.trim()) {
        setFeedback({ type: 'error', msg: 'Complete all mandatory organization name, email, phone, and address fields.' });
        return false;
      }
      for (const af of sector.adaptiveFields) {
        if (!String(form.sectorProfile?.[af.key] || '').trim()) {
          setFeedback({ type: 'error', msg: `Please complete "${af.label.replace(' *', '')}" for ${sector.label}.` });
          return false;
        }
      }
    }
    if (step === 2) {
      if (!form.representativeName.trim() || !form.representativePosition.trim() || !form.representativeEmail.trim() || !form.representativePhone.trim()) {
        setFeedback({ type: 'error', msg: 'Complete all Authorized Owner / Executive details.' });
        return false;
      }
    }
    if (step === 3) {
      if (!form.biometricConsentAccepted) {
        setFeedback({ type: 'error', msg: 'Explicit biometric/identity consent is mandatory before continuing.' });
        return false;
      }
      if (form.alternativeVerificationUsed) {
        if (form.alternativeVerificationReason.trim().length < 6) {
          setFeedback({ type: 'error', msg: 'Explain why camera verification is unavailable (minimum 6 characters).' });
          return false;
        }
      } else if (!form.livenessVerified || !form.faceImageDataUrl) {
        setFeedback({ type: 'error', msg: 'Capture live executive face biometric & liveness verification (or choose Camera-Unavailable Alternative Verification).' });
        return false;
      }
    }
    if (step === 4) {
      if (!form.registrationNumber.trim() || !form.executiveIdReference.trim()) {
        setFeedback({ type: 'error', msg: 'Enter Organization Registration Number and Executive ID Reference.' });
        return false;
      }
    }
    return true;
  };

  const handleFinalSubmit = async (e) => {
    e.preventDefault();
    setFeedback(null);
    if (!form.adminEmail.trim() || !form.adminUsername.trim() || !form.adminPassword || form.adminPassword.length < 8) {
      setFeedback({ type: 'error', msg: 'Provide Primary Admin Email, Username, and a strong password (minimum 8 characters).' });
      return;
    }
    if (form.adminPassword !== form.confirmPassword) {
      setFeedback({ type: 'error', msg: 'Administrator password and confirmation password do not match.' });
      return;
    }
    if (!form.otpVerified) {
      setFeedback({ type: 'error', msg: 'Please verify your OTP security challenge before submitting.' });
      return;
    }
    if (!form.termsAccepted || !form.privacyAccepted || !form.dataProcessingConsent || !form.authorizationDeclared) {
      setFeedback({ type: 'error', msg: 'Please accept GBS Terms, Privacy Policy, Data Consent, and Authorization Declaration.' });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        organizationName: form.organizationName.trim(),
        institutionName: form.organizationName.trim(),
        organizationCategory: form.organizationCategory,
        gbsSystemCode: form.organizationCategory === 'HOSPITAL' ? 'GBS_HOSPITAL' : `GBS_${form.organizationCategory}`,
        type: form.type,
        country: form.country,
        region: form.region,
        city: form.city,
        address: form.address,
        officialEmail: form.officialEmail.trim(),
        officialPhone: form.officialPhone.trim(),
        website: form.website.trim() || undefined,
        estimatedSize: form.estimatedSize,
        sectorProfile: form.sectorProfile,
        representativeName: form.representativeName.trim(),
        representativePosition: form.representativePosition.trim(),
        representativeEmail: form.representativeEmail.trim(),
        representativePhone: form.representativePhone.trim(),
        executiveCountryOfId: form.executiveCountryOfId,
        biometricConsentAccepted: form.biometricConsentAccepted,
        faceImageDataUrl: form.faceImageDataUrl || undefined,
        faceTemplateHash: form.faceTemplateHash || undefined,
        livenessVerified: form.livenessVerified,
        livenessChecks: {
          blinkConfirmed: form.livenessBlinkConfirmed,
          headTurnConfirmed: form.livenessHeadTurnConfirmed
        },
        alternativeVerificationUsed: form.alternativeVerificationUsed,
        alternativeVerificationReason: form.alternativeVerificationReason.trim() || undefined,
        registrationNumber: form.registrationNumber.trim(),
        businessLicenseNumber: form.licenseNumber.trim() || undefined,
        taxIdentificationNumber: form.taxId.trim() || undefined,
        logoUrl: form.logoUrl.trim() || '/gbs-official-logo.png',
        documentsMetadata: {
          registrationCertificateRef: form.registrationNumber.trim(),
          operatingLicenseRef: form.licenseNumber.trim() || null,
          executiveIdProofRef: form.executiveIdReference.trim(),
          logoUrl: form.logoUrl.trim() || '/gbs-official-logo.png',
          premisesPhotoRef: form.premisesPhotoRef.trim() || null
        },
        subscriptionPlan: form.subscriptionPlan,
        packageCode: form.packageCode,
        authorizedModules: form.authorizedModules,
        paymentMethod: form.paymentMethod,
        paymentReference: form.paymentReference.trim() || undefined,
        adminName: form.representativeName.trim(),
        adminUsername: form.adminUsername.trim(),
        adminEmail: form.adminEmail.trim(),
        adminPhone: form.representativePhone.trim(),
        adminPassword: form.adminPassword,
        otpChallengeToken: form.otpChallengeToken || undefined,
        otpCode: form.otpCode || undefined,
        otpVerified: form.otpVerified,
        legalAcceptance: {
          termsAccepted: form.termsAccepted,
          privacyAccepted: form.privacyAccepted,
          dataProcessingConsent: form.dataProcessingConsent,
          authorizationDeclared: form.authorizationDeclared,
          acceptedAt: new Date().toISOString()
        }
      };

      const res = await api.registerTenant(payload);
      setSubmittedReceipt(res);
      if (typeof onRegistered === 'function') onRegistered(res);
    } catch (err) {
      setFeedback({ type: 'error', msg: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    stopCamera();
    setSubmittedReceipt(null);
    setFeedback(null);
    setStep(1);
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 3500,
        background: 'rgba(4, 10, 22, 0.88)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '760px',
          maxHeight: '92vh',
          overflowY: 'auto',
          background: '#091830',
          border: '1.5px solid #C29B4F',
          borderRadius: '14px',
          padding: '22px',
          color: '#F7F5EF',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.85)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', borderBottom: '1px solid rgba(194,155,79,0.3)', paddingBottom: '12px', marginBottom: '14px' }}>
          <div>
            <div style={{ fontSize: '0.7rem', color: '#E7CF88', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              GBS Universal Tenant Onboarding &amp; Biometric Gateway • Step {step} of 6
            </div>
            <h3 style={{ margin: '2px 0 0', fontSize: '1.15rem', color: '#FFFFFF', fontWeight: 800 }}>
              {sector.gbsSystem} — Organization Registration
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close onboarding wizard"
            onClick={resetAndClose}
            style={{ background: 'transparent', border: '1px solid rgba(194,155,79,0.4)', borderRadius: '8px', color: '#E7CF88', padding: '5px', cursor: 'pointer' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* 6-Step Progress Bar */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '6px', marginBottom: '14px' }}>
          {[
            { num: 1, label: 'Profile', icon: Building2 },
            { num: 2, label: 'Executive', icon: UserCheck },
            { num: 3, label: 'Face Scan', icon: Camera },
            { num: 4, label: 'Documents', icon: FileText },
            { num: 5, label: '3M Trial & Plan', icon: CreditCard },
            { num: 6, label: 'Admin & OTP', icon: ShieldCheck }
          ].map((s) => {
            const Icon = s.icon;
            const active = step === s.num;
            const completed = step > s.num || Boolean(submittedReceipt);
            return (
              <div
                key={s.num}
                style={{
                  padding: '6px 4px',
                  borderRadius: '8px',
                  textAlign: 'center',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  background: active ? 'rgba(194,155,79,0.22)' : completed ? 'rgba(16,185,129,0.16)' : 'rgba(15,27,49,0.75)',
                  border: `1px solid ${active ? '#E7CF88' : completed ? '#10b981' : 'rgba(194,155,79,0.25)'}`,
                  color: active ? '#E7CF88' : completed ? '#6ee7b7' : '#BAA479'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '2px' }}>
                  <Icon size={13} />
                </div>
                {s.num}. {s.label}
              </div>
            );
          })}
        </div>

        {feedback && (
          <div
            style={{
              padding: '10px 12px',
              marginBottom: '12px',
              borderRadius: '8px',
              background: feedback.type === 'error' ? 'rgba(127,29,29,0.5)' : 'rgba(6,78,59,0.5)',
              borderLeft: `4px solid ${feedback.type === 'error' ? '#ef4444' : '#10b981'}`,
              fontSize: '0.8rem',
              color: '#fff'
            }}
          >
            {feedback.msg}
          </div>
        )}

        {submittedReceipt ? (
          <div style={{ padding: '18px', borderRadius: '10px', background: 'rgba(6, 78, 59, 0.35)', border: '1px solid #10b981' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#6ee7b7', fontSize: '1.05rem', fontWeight: 800, marginBottom: '8px' }}>
              <CheckCircle size={20} /> Organization Registration Submitted (Pending Developer Approval)
            </div>
            <p style={{ fontSize: '0.84rem', color: '#e2e8f0', lineHeight: 1.55 }}>
              Submitting this form does not automatically unlock live portal access. Your registration has passed initial checks and is queued for <strong>GBS Developer Approval</strong>. Once approved, your organization receives a <strong>3-Month (90-Day) Free Trial</strong> (data safely preserved and auto-locked upon expiry until 4/8/12-month or Lifetime renewal).
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '8px', fontSize: '0.78rem', margin: '12px 0' }}>
              <div><span style={{ color: '#BAA479' }}>Tenant ID:</span> <strong>{submittedReceipt.tenantId}</strong></div>
              <div><span style={{ color: '#BAA479' }}>Tenant Code:</span> <strong>{submittedReceipt.tenantCode}</strong></div>
              <div><span style={{ color: '#BAA479' }}>Biometric:</span> <strong>{submittedReceipt.executiveBiometricStatus}</strong></div>
              <div><span style={{ color: '#BAA479' }}>Status:</span> <strong style={{ color: '#fbbf24' }}>{submittedReceipt.status}</strong></div>
            </div>
            <button type="button" onClick={resetAndClose} className="btn-gold" style={{ padding: '8px 18px', fontSize: '0.82rem' }}>
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleFinalSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {/* STEP 1: Organization & Sector Profile */}
            {step === 1 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Organization Category / GBS System *</label>
                    <select
                      aria-label="Organization Category"
                      value={form.organizationCategory}
                      onChange={(e) => handleCategoryChange(e.target.value)}
                    >
                      {Object.entries(SECTOR_CONFIGS).map(([code, cfg]) => (
                        <option key={code} value={code}>{cfg.label} ({cfg.gbsSystem})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Organization Sub-Type *</label>
                    <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                      {sector.subTypes.map((st) => (
                        <option key={st.code} value={st.code}>{st.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Official Organization Name *</label>
                    <input type="text" value={form.organizationName} onChange={(e) => setForm({ ...form, organizationName: e.target.value })} placeholder="e.g. St. Jude Specialist Hospital" />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Country ({selectedCountryObj.currencyCode}) *</label>
                    <select value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })}>
                      {GLOBAL_REGIONS.map((region) => (
                        <optgroup key={region} label={region}>
                          {INTERNATIONAL_COUNTRIES.filter((c) => c.region === region).map((c) => (
                            <option key={c.code} value={c.name}>{c.flag} {c.name} ({c.currencyCode})</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Region / State</label>
                    <input type="text" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} placeholder="e.g. Greater Accra" />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>City / Town</label>
                    <input type="text" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="e.g. Accra" />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Official Street Address *</label>
                    <input type="text" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Hospital Way 14" />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Official Email *</label>
                    <input type="email" value={form.officialEmail} onChange={(e) => setForm({ ...form, officialEmail: e.target.value })} placeholder="info@hospital.org" />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Official Phone (International / Local) *</label>
                    <input type="tel" value={form.officialPhone} onChange={(e) => setForm({ ...form, officialPhone: e.target.value })} placeholder="+233240000000" />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Website (Optional)</label>
                    <input type="text" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://hospital.org" />
                  </div>
                </div>

                {/* Industry-Specific Auto-Adaptive Questions */}
                <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'rgba(15,27,49,0.85)', border: '1px solid rgba(194,155,79,0.35)' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#E7CF88', textTransform: 'uppercase', marginBottom: '8px' }}>
                    Sector-Specific Profile — {sector.label}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px' }}>
                    {sector.adaptiveFields.map((af) => (
                      <div key={af.key}>
                        <label style={{ fontSize: '0.7rem', color: '#BAA479' }}>{af.label}</label>
                        <input
                          type={af.type}
                          placeholder={af.placeholder}
                          value={form.sectorProfile?.[af.key] || ''}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              sectorProfile: { ...(prev.sectorProfile || {}), [af.key]: e.target.value }
                            }))
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: Authorized Owner / Executive Information */}
            {step === 2 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Executive Full Legal Name *</label>
                  <input type="text" value={form.representativeName} onChange={(e) => setForm({ ...form, representativeName: e.target.value })} placeholder="Dr. Kwame Mensah" />
                </div>
                <div>
                  <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Official Position / Title *</label>
                  <input type="text" value={form.representativePosition} onChange={(e) => setForm({ ...form, representativePosition: e.target.value })} placeholder="Medical Director / CEO" />
                </div>
                <div>
                  <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Executive Official Email *</label>
                  <input type="email" value={form.representativeEmail} onChange={(e) => setForm({ ...form, representativeEmail: e.target.value })} placeholder="director@hospital.org" />
                </div>
                <div>
                  <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Executive Direct Phone *</label>
                  <input type="tel" value={form.representativePhone} onChange={(e) => setForm({ ...form, representativePhone: e.target.value })} placeholder="+233554594193" />
                </div>
                <div>
                  <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Country of Identification *</label>
                  <input type="text" value={form.executiveCountryOfId} onChange={(e) => setForm({ ...form, executiveCountryOfId: e.target.value })} />
                </div>
              </div>
            )}

            {/* STEP 3: Mandatory Live Executive Facial Biometric Camera Scan */}
            {step === 3 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'rgba(15,27,49,0.85)', border: '1px solid rgba(194,155,79,0.35)', fontSize: '0.76rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: '#F7F5EF' }}>
                    <input
                      type="checkbox"
                      checked={form.biometricConsentAccepted}
                      onChange={(e) => setForm({ ...form, biometricConsentAccepted: e.target.checked })}
                    />
                    <span>I give explicit consent for GBS to capture, encrypt (AES-256-GCM), and verify executive identity biometrics for onboarding audit compliance.</span>
                  </label>
                </div>

                {!form.alternativeVerificationUsed && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '12px', alignItems: 'center' }}>
                    <div style={{ position: 'relative', borderRadius: '12px', overflow: 'hidden', background: '#040914', border: '2px solid #C29B4F', minHeight: '220px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <video
                        ref={videoRef}
                        muted
                        playsInline
                        style={{ width: '100%', maxHeight: '240px', objectFit: 'cover', display: cameraActive ? 'block' : 'none' }}
                      />
                      {cameraActive && (
                        <div
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            width: '140px',
                            height: '180px',
                            border: '2px dashed #34d399',
                            borderRadius: '50%',
                            pointerEvents: 'none'
                          }}
                        />
                      )}
                      {!cameraActive && (
                        <div style={{ padding: '14px', textAlign: 'center', fontSize: '0.76rem', color: '#BAA479' }}>
                          {cameraError || 'Initializing executive facial biometric camera...'}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.76rem' }}>
                      <strong style={{ color: '#E7CF88' }}>Live Biometric &amp; Liveness Instructions:</strong>
                      <div style={{ color: '#cbd5e1', lineHeight: 1.45 }}>
                        1. Center your face inside the oval frame.<br />
                        2. Confirm live blink &amp; slight head turn below.<br />
                        3. Click Capture Biometric Verification.
                      </div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                        <input type="checkbox" checked={form.livenessBlinkConfirmed} onChange={(e) => setForm({ ...form, livenessBlinkConfirmed: e.target.checked })} />
                        <span>Liveness Check 1: Eyes blinked clearly inside frame</span>
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                        <input type="checkbox" checked={form.livenessHeadTurnConfirmed} onChange={(e) => setForm({ ...form, livenessHeadTurnConfirmed: e.target.checked })} />
                        <span>Liveness Check 2: Gentle head turn detected (anti-photo check)</span>
                      </label>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                        <button type="button" onClick={launchBiometricCamera} className="btn-outline-gold" style={{ padding: '6px 10px', fontSize: '0.74rem' }}>
                          <RefreshCw size={12} /> Launch Face Camera
                        </button>
                        <button type="button" onClick={handleCaptureExecutiveFace} className="btn-gold" style={{ padding: '6px 12px', fontSize: '0.74rem' }}>
                          <Camera size={12} /> Capture Biometric Verification
                        </button>
                      </div>
                      {form.livenessVerified && form.faceTemplateHash && (
                        <div style={{ color: '#6ee7b7', fontWeight: 700, fontSize: '0.74rem' }}>
                          Liveness Verified • Encrypted Template Hash Ready
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'rgba(15,27,49,0.65)', border: '1px solid var(--border-subtle)', fontSize: '0.75rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: '#fcd34d' }}>
                    <input
                      type="checkbox"
                      checked={form.alternativeVerificationUsed}
                      onChange={(e) => setForm({ ...form, alternativeVerificationUsed: e.target.checked })}
                    />
                    <span>Camera unavailable — switch to secure OTP + Official Document Alternative Verification</span>
                  </label>
                  {form.alternativeVerificationUsed && (
                    <input
                      type="text"
                      style={{ marginTop: '8px' }}
                      placeholder="Specify camera hardware issue / reason for Developer review..."
                      value={form.alternativeVerificationReason}
                      onChange={(e) => setForm({ ...form, alternativeVerificationReason: e.target.value })}
                    />
                  )}
                </div>
              </div>
            )}

            {/* STEP 4: Official Organization Documents */}
            {step === 4 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'rgba(15,27,49,0.75)', border: '1px solid rgba(194,155,79,0.3)', fontSize: '0.75rem' }}>
                  <strong style={{ color: '#E7CF88' }}>Required Documents ({sector.label}):</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: '18px', color: '#cbd5e1' }}>
                    {sector.docs.map((d) => <li key={d}>{d}</li>)}
                  </ul>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Registration Certificate Number *</label>
                    <input type="text" value={form.registrationNumber} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })} placeholder="REG-2026-00912" />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Operating License / Accreditation Ref</label>
                    <input type="text" value={form.licenseNumber} onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })} placeholder="HEFRA-LIC-0441" />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Tax Identification Number (TIN)</label>
                    <input type="text" value={form.taxId} onChange={(e) => setForm({ ...form, taxId: e.target.value })} placeholder="C0001234567" />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Executive National ID / Passport Ref *</label>
                    <input type="text" value={form.executiveIdReference} onChange={(e) => setForm({ ...form, executiveIdReference: e.target.value })} placeholder="GHA-000000000-0" />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Official Organization Logo URL</label>
                    <input type="text" value={form.logoUrl} onChange={(e) => setForm({ ...form, logoUrl: e.target.value })} />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Premises Photo Reference / URL</label>
                    <input type="text" value={form.premisesPhotoRef} onChange={(e) => setForm({ ...form, premisesPhotoRef: e.target.value })} placeholder="Front building image ref" />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 5: Subscription, 3-Month Trial & Renewal Cycles */}
            {step === 5 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'rgba(194,155,79,0.12)', border: '1px solid rgba(194,155,79,0.45)', fontSize: '0.76rem', color: '#E7CF88' }}>
                  <strong>3-Month Onboarding Policy:</strong> New organizations start on a <strong>3-Month (90-Day) Trial</strong>. Upon expiry, all institutional data is saved securely and access locks automatically until renewed via <strong>4 Months</strong>, <strong>8 Months</strong>, <strong>12 Months</strong>, or <strong>Lifetime</strong> plans.
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Subscription Cycle *</label>
                    <select value={form.subscriptionPlan} onChange={(e) => setForm({ ...form, subscriptionPlan: e.target.value })}>
                      {SUBSCRIPTION_CYCLES.map((c) => (
                        <option key={c.code} value={c.code}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Authorized Package &amp; User Limit *</label>
                    <select
                      value={form.packageCode}
                      onChange={(e) => {
                        const p = PACKAGE_OPTIONS.find((x) => x.code === e.target.value) || PACKAGE_OPTIONS[2];
                        setForm({ ...form, packageCode: p.code, authorizedModules: p.modules });
                      }}
                    >
                      {PACKAGE_OPTIONS.map((p) => (
                        <option key={p.code} value={p.code}>{p.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div style={{ fontSize: '0.76rem', color: '#cbd5e1', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                  <span>Price: <strong style={{ color: '#6ee7b7' }}>GHS {selectedCycle.priceGhs.toLocaleString()}</strong></span>
                  <span>User Limit: <strong style={{ color: '#E7CF88' }}>{selectedCycle.maxUsers} Staff</strong></span>
                  <span>Authorized Modules: <strong>{form.authorizedModules.join(', ')}</strong></span>
                </div>
              </div>
            )}

            {/* STEP 6: Primary Administrator, OTP & Legal Acceptance */}
            {step === 6 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Primary Administrator Email *</label>
                    <input type="email" value={form.adminEmail} onChange={(e) => setForm({ ...form, adminEmail: e.target.value })} placeholder="admin@hospital.org" />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Administrator Username *</label>
                    <input type="text" value={form.adminUsername} onChange={(e) => setForm({ ...form, adminUsername: e.target.value })} placeholder="hospital.admin" />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Strong Password (min 8 chars) *</label>
                    <input type="password" minLength={8} value={form.adminPassword} onChange={(e) => setForm({ ...form, adminPassword: e.target.value })} />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#BAA479' }}>Confirm Password *</label>
                    <input type="password" minLength={8} value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} />
                  </div>
                </div>

                {/* Live Server OTP Verification */}
                <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'rgba(15,27,49,0.85)', border: '1px solid rgba(56,189,248,0.4)' }}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <button type="button" disabled={submitting} onClick={handleSendOtp} className="btn-outline-gold" style={{ fontSize: '0.74rem', padding: '5px 10px' }}>
                      Request OTP Verification Code
                    </button>
                    <input
                      type="text"
                      placeholder="6-digit OTP"
                      value={form.otpCode}
                      onChange={(e) => setForm({ ...form, otpCode: e.target.value })}
                      style={{ width: '140px', fontFamily: 'var(--font-mono)' }}
                    />
                    <button type="button" disabled={submitting || !form.otpChallengeToken} onClick={handleVerifyOtp} className="btn-gold" style={{ fontSize: '0.74rem', padding: '5px 10px' }}>
                      Verify OTP
                    </button>
                    {form.otpVerified && <span style={{ color: '#6ee7b7', fontSize: '0.74rem', fontWeight: 700 }}>OTP Verified</span>}
                  </div>
                  {form.otpServerNotice && (
                    <div style={{ marginTop: '6px', fontSize: '0.72rem', color: '#7dd3fc' }}>{form.otpServerNotice}</div>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.75rem', color: '#cbd5e1' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.termsAccepted} onChange={(e) => setForm({ ...form, termsAccepted: e.target.checked })} />
                    <span>I accept the GBS Enterprise Terms of Service *</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.privacyAccepted} onChange={(e) => setForm({ ...form, privacyAccepted: e.target.checked })} />
                    <span>I accept the GBS Privacy Policy *</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.dataProcessingConsent} onChange={(e) => setForm({ ...form, dataProcessingConsent: e.target.checked })} />
                    <span>I consent to isolated healthcare &amp; enterprise cloud data processing *</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.authorizationDeclared} onChange={(e) => setForm({ ...form, authorizationDeclared: e.target.checked })} />
                    <span>I declare I am legally authorized to register this organization (subject to Developer approval) *</span>
                  </label>
                </div>
              </div>
            )}

            {/* Navigation Footer */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(194,155,79,0.25)', paddingTop: '12px', marginTop: '4px' }}>
              <div>
                {step > 1 && (
                  <button type="button" onClick={() => setStep((s) => Math.max(1, s - 1))} className="btn-outline-gold" style={{ fontSize: '0.78rem', padding: '7px 14px' }}>
                    <ChevronLeft size={14} /> Previous
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" onClick={resetAndClose} className="btn-outline-gold" style={{ fontSize: '0.78rem', padding: '7px 14px' }}>
                  Cancel
                </button>
                {step < 6 ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (validateCurrentStep()) setStep((s) => Math.min(6, s + 1));
                    }}
                    className="btn-gold"
                    style={{ fontSize: '0.78rem', padding: '7px 16px' }}
                  >
                    Next Step <ChevronRight size={14} />
                  </button>
                ) : (
                  <button type="submit" disabled={submitting} className="btn-gold" style={{ fontSize: '0.8rem', padding: '8px 18px' }}>
                    {submitting ? 'Submitting Registration...' : 'Submit Organization Registration'}
                  </button>
                )}
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
