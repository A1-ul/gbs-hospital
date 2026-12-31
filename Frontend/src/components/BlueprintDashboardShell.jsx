import React, { useState, useEffect } from 'react';
import {
  Home, Users, Stethoscope, CreditCard, BarChart3, Settings, ShieldCheck,
  Bell, HelpCircle, Menu, Sun, Moon, Contrast, Calendar, Clock, Maximize2,
  Minimize2, UserPlus, FilePlus2, FileSpreadsheet, ClipboardList, Activity,
  CheckCircle2, ArrowRight, Database, Server, Wifi, ChevronRight, ChevronDown,
  Globe, Languages, Type, Video, LogOut, LogIn, Layers, Phone, Mic, ChevronUp
} from 'lucide-react';
import { connectionManager, CONNECTION_STATES } from '../services/connection.manager';
import { offlineStore } from '../services/offline.store';
import { useLocale } from '../context/LocaleContext';
import { useTheme } from '../context/ThemeContext';
import { ROLES } from './Header';
import { scrollPageToTop, scrollPageToBottom } from '../services/navigation.manager';

const ROLE_DIRECTION_GUIDES = Object.freeze({
  ADMINISTRATOR: {
    heading: 'Hospital Administrator Guide',
    summary: 'Manage staff accounts, review new registrations, set up attendance rules, monitor billing, and check daily performance.',
    quickRoute: 'EXECUTIVE_BI',
    departments: [
      { key: 'EXECUTIVE_BI', label: 'Executive & Staff Governance' },
      { key: 'HR', label: 'Staff, Shifts & Attendance' },
      { key: 'BILLING', label: 'Billing & Payments' },
      { key: 'PATIENTS', label: 'Patients & Folders' },
      { key: 'OPERATIONS_HUB', label: 'Meetings, Docs & Facility' }
    ]
  },
  HOSPITAL_DIRECTOR: {
    heading: 'Hospital Director Guide',
    summary: 'Review hospital-wide bed occupancy, clinical outcomes, revenue trends, and quality audits across departments.',
    quickRoute: 'EXECUTIVE_BI',
    departments: [
      { key: 'EXECUTIVE_BI', label: 'Director BI & KPIs' },
      { key: 'QUALITY', label: 'Safety & Quality Checks' },
      { key: 'BILLING', label: 'Finance & NHIS Revenue' },
      { key: 'OPERATIONS_HUB', label: 'Clinical Boards & Docs' }
    ]
  },
  DOCTOR: {
    heading: 'Medical Doctor Guide',
    summary: 'Open checked-in patients, review triage vitals, save diagnosis notes, prescribe medicines, and order lab or scan tests.',
    quickRoute: 'CLINICAL',
    departments: [
      { key: 'CLINICAL', label: 'Doctor Consultation & OPD' },
      { key: 'PATIENTS', label: 'Patients & Medical Folders' },
      { key: 'WARDS', label: 'Wards & Admitted Patients' },
      { key: 'LABORATORY', label: 'Lab Orders & Results' },
      { key: 'RADIOLOGY', label: 'X-Rays, CT & MRI Scans' },
      { key: 'PHARMACY', label: 'Prescriptions & Medicines' }
    ]
  },
  SURGEON: {
    heading: 'Surgeon Guide',
    summary: 'Manage operating room schedules, complete WHO safety checklists, write operative notes, and monitor post-op recovery.',
    quickRoute: 'SURGERY',
    departments: [
      { key: 'SURGERY', label: 'Surgery & Operating Rooms' },
      { key: 'WARDS', label: 'Inpatient Wards & Recovery' },
      { key: 'ICU', label: 'ICU Live Telemetry' },
      { key: 'BLOOD_BANK', label: 'Blood Bank & Cross-Match' }
    ]
  },
  NURSE: {
    heading: 'Nurse Guide',
    summary: 'Record triage vitals (BP, temperature, NEWS2), manage ward care charts, and coordinate patient medication rounds.',
    quickRoute: 'CLINICAL',
    departments: [
      { key: 'CLINICAL', label: 'Nurse Triage & OPD Queue' },
      { key: 'WARDS', label: 'Wards & Bed Matrix' },
      { key: 'ICU', label: 'ICU Vitals Monitor' },
      { key: 'EMERGENCY', label: 'Emergency Triage Bays' }
    ]
  },
  PHARMACIST: {
    heading: 'Pharmacist Guide',
    summary: 'Verify doctor prescriptions, dispense medicines safely with FEFO checks, and restock low formulary batches.',
    quickRoute: 'PHARMACY',
    departments: [
      { key: 'PHARMACY', label: 'Pharmacy & Dispensing' },
      { key: 'PROCUREMENT', label: 'Supplies & Purchasing' },
      { key: 'CLINICAL', label: 'OPD Prescriptions' }
    ]
  },
  LAB_TECHNICIAN: {
    heading: 'Lab Technician Guide',
    summary: 'Collect barcoded patient samples, run diagnostic lab panels, flag panic values, and publish verified lab results.',
    quickRoute: 'LABORATORY',
    departments: [
      { key: 'LABORATORY', label: 'Laboratory & Pathology' },
      { key: 'BLOOD_BANK', label: 'Blood Bank & Screening' },
      { key: 'CLINICAL', label: 'Incoming Doctor Orders' }
    ]
  },
  RADIOLOGIST: {
    heading: 'Radiologist Guide',
    summary: 'Process STAT X-ray, CT, MRI, and ultrasound imaging studies and publish signed radiology reports.',
    quickRoute: 'RADIOLOGY',
    departments: [
      { key: 'RADIOLOGY', label: 'Radiology & PACS Scans' },
      { key: 'CLINICAL', label: 'Doctor Scan Orders' },
      { key: 'EMERGENCY', label: 'Emergency STAT Imaging' }
    ]
  },
  DENTIST: {
    heading: 'Dentist Guide',
    summary: 'Open the 32-tooth FDI dental chart, record oral treatments and procedures, and manage dental visits.',
    quickRoute: 'DENTAL',
    departments: [
      { key: 'DENTAL', label: 'Dental Clinic & Chart' },
      { key: 'PATIENTS', label: 'Patient MPI & Folders' },
      { key: 'BILLING', label: 'Dental Billing' }
    ]
  },
  EYE_DOCTOR: {
    heading: 'Eye Doctor Guide',
    summary: 'Record Snellen visual acuity (OD/OS), check eye pressure for glaucoma alerts, and issue refraction prescriptions.',
    quickRoute: 'EYE_CLINIC',
    departments: [
      { key: 'EYE_CLINIC', label: 'Eye Clinic & Refraction' },
      { key: 'PATIENTS', label: 'Patient MPI & Folders' },
      { key: 'BILLING', label: 'Optometry Billing' }
    ]
  },
  RECEPTIONIST: {
    heading: 'Front Desk Receptionist Guide',
    summary: 'Register new patients, search existing hospital folders, issue check-in tokens, and direct visitors smoothly.',
    quickRoute: 'PATIENTS',
    departments: [
      { key: 'PATIENTS', label: 'Register Patient & MPI' },
      { key: 'CLINICAL', label: 'OPD Check-In Queue' },
      { key: 'BILLING', label: 'Front Desk Receipts' }
    ]
  },
  FOLDER_RETRIEVER: {
    heading: 'File Archivist Guide',
    summary: 'Locate physical paper patient folders, track deliveries to consultation rooms, and record returns.',
    quickRoute: 'PATIENTS',
    departments: [
      { key: 'PATIENTS', label: 'Folder Queue & Archive' },
      { key: 'CLINICAL', label: 'OPD Room Deliveries' }
    ]
  },
  ACCOUNTANT: {
    heading: 'Accountant Guide',
    summary: 'Create patient invoices, collect Cash/Card/Mobile Money/Bank payments, print receipts, and settle NHIS claims.',
    quickRoute: 'BILLING',
    departments: [
      { key: 'BILLING', label: 'Billing & Payment Methods' },
      { key: 'NHIA_CLAIMS', label: 'NHIS Insurance Claims' },
      { key: 'PROCUREMENT', label: 'Supplier Invoices' }
    ]
  },
  HR_MANAGER: {
    heading: 'HR Manager Guide',
    summary: 'Approve staff rosters, monitor GPS & live camera Clock-In/Out attendance, verify licenses, and decide leave requests.',
    quickRoute: 'HR',
    departments: [
      { key: 'HR', label: 'Staff, Shifts & Attendance' },
      { key: 'OPERATIONS_HUB', label: 'Meetings & HR Documents' },
      { key: 'QUALITY', label: 'Staff Safety & Audits' }
    ]
  },
  PATIENT: {
    heading: 'Patient Portal Guide',
    summary: 'View your hospital visits, prescriptions, lab summaries, clearance status, Official ID Card, and bills.',
    quickRoute: 'PATIENT_PORTAL',
    departments: [
      { key: 'PATIENT_PORTAL', label: 'My Health & Visits' },
      { key: 'TELEMEDICINE', label: 'Video Doctor Visits' },
      { key: 'BILLING', label: 'My Hospital Bills' }
    ]
  }
});

/**
 * GBS HOSPITAL MANAGEMENT SYSTEM
 * Folder 10 Unified Blueprint Dashboard Shell (Non-Developer Institutional Roles)
 *
 * Whole-page scroll layout: Sidebar + Header Strip + Content + Footer scroll together as one page.
 */
export function BlueprintDashboardShell({
  activeModule,
  onSelectModule,
  onOpenDetail,
  onOpenAllTabs,
  onOpenAttendance,
  onOpenCallCenter,
  onOpenVoiceGuide,
  onOpenMyIdCard,
  onOpenLogin,
  onLogout,
  currentRole,
  currentUser,
  facilityBranding,
  recentNotificationsCount = 0,
  incomingCallsCount = 0,
  children
}) {
  const {
    t,
    languageCode,
    activeLanguage,
    languages,
    setLanguage,
    countryCode,
    activeCountry,
    countries,
    setCountry
  } = useLocale();
  const { themeMode, textSize, setThemeMode, setTextSize, textSizes } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [opsExpanded, setOpsExpanded] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [clockText, setClockText] = useState(() => new Date().toLocaleTimeString());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [connState, setConnState] = useState(() => connectionManager.getState());

  useEffect(() => {
    const timer = setInterval(() => {
      setClockText(new Date().toLocaleTimeString());
    }, 1000);
    const unsub = connectionManager.subscribe((next) => setConnState(next));
    return () => {
      clearInterval(timer);
      if (typeof unsub === 'function') unsub();
    };
  }, []);

  const toggleFullscreen = () => {
    if (typeof document === 'undefined') return;
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.();
        setIsFullscreen(true);
      } else {
        document.exitFullscreen?.();
        setIsFullscreen(false);
      }
    } catch (_err) {}
  };

  const roleGuide = ROLE_DIRECTION_GUIDES[currentRole] || ROLE_DIRECTION_GUIDES.ADMINISTRATOR;
  const rawLogoUrl = facilityBranding?.logoUrl;
  const logoSrc =
    rawLogoUrl && !rawLogoUrl.includes('photo-1587351021759')
      ? rawLogoUrl
      : '/gbs-official-logo.png';
  const systemTitle = facilityBranding?.hospitalName || facilityBranding?.mainSystemName || 'GBS HOSPITAL MANAGEMENT SYSTEM';
  const motto = facilityBranding?.motto || 'Build • Manage • Innovate';
  const isOnline = connState?.overallStatus === CONNECTION_STATES.ONLINE || connState?.status === CONNECTION_STATES.ONLINE;

  const sidebarItems = [
    { key: 'OVERVIEW', label: t('bp.home', 'Home'), icon: Home, hasSub: true, action: () => onSelectModule('OVERVIEW') },
    { key: 'USERS_ACCESS', label: t('bp.usersAccess', 'Users & Access'), icon: Users, hasSub: true, action: () => onOpenAllTabs?.() },
    { key: 'OPERATIONS', label: t('bp.operations', 'Operations'), icon: Stethoscope, hasSub: true, action: () => setOpsExpanded((p) => !p) },
    { key: 'BILLING', label: t('bp.finance', 'Finance'), icon: CreditCard, hasSub: true, action: () => onSelectModule('BILLING') },
    { key: 'VIEW_REPORTS', label: t('bp.reportsAnalytics', 'Reports & Analytics'), icon: BarChart3, hasSub: false, action: () => onOpenDetail({ detailType: 'VIEW_REPORTS', moduleKey: activeModule, recordId: 'live', title: `${activeModule} — Reports & Analytics` }) },
    { key: 'SETTINGS', label: t('bp.settings', 'Settings'), icon: Settings, hasSub: true, action: () => setSettingsOpen((p) => !p) },
    { key: 'ATTENDANCE', label: t('bp.security', 'Security'), icon: ShieldCheck, hasSub: true, action: () => onOpenAttendance?.() },
    { key: 'VIEW_NOTIFICATIONS', label: t('bp.notifications', 'Notifications'), icon: Bell, hasSub: false, badge: recentNotificationsCount, action: () => onOpenDetail({ detailType: 'VIEW_NOTIFICATIONS', moduleKey: activeModule, recordId: 'all' }) },
    { key: 'VIEW_OPERATING_GUIDE', label: t('bp.helpSupport', 'Help & Support'), icon: HelpCircle, hasSub: false, action: () => onOpenDetail({ detailType: 'VIEW_OPERATING_GUIDE', moduleKey: activeModule, recordId: 'guide', title: `${activeModule} — Help & Support` }) }
  ];

  const todayFormatted = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });

  const actorDisplayName = currentUser
    ? `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.email
    : `${currentRole.replace(/_/g, ' ')}`;

  const matchedRoleObj = ROLES.find((r) => r.id === currentRole);
  const actorAvatarSrc = matchedRoleObj?.img || '/assets/images/portrait_admin.jpg';

  return (
    <div className="gbs-blueprint-shell">
      {/* Left Navigation Sidebar — Blueprint Deep Burgundy & Gold, Scrolls Together with Entire Dashboard */}
      {sidebarOpen && (
        <aside className="gbs-blueprint-sidebar" aria-label="Dashboard Primary Navigation">
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '6px', paddingBottom: '16px', borderBottom: '1px solid rgba(231, 207, 136, 0.28)' }}>
            <img
              src={logoSrc}
              alt="GBS Hospital Official Crest"
              data-previewable="true"
              onError={(e) => { e.target.src = '/gbs-official-logo.png'; }}
              style={{
                width: '74px',
                height: '74px',
                objectFit: 'contain',
                borderRadius: '50%',
                background: '#3A050A',
                border: '2.5px solid #E7CF88',
                padding: '4px',
                boxShadow: '0 6px 18px rgba(0, 0, 0, 0.35)'
              }}
            />
            <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#FFFDF9', letterSpacing: '0.06em', marginTop: '2px' }}>
              GBS
            </div>
            <div style={{ fontSize: '0.62rem', fontWeight: 700, color: '#E7CF88', textTransform: 'uppercase', letterSpacing: '0.08em', lineHeight: 1.35 }}>
              INTELLIGENCE TALKS<br />TO WISDOM
            </div>
          </div>

          <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '14px' }}>
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const isSelected =
                activeModule === item.key ||
                (item.key === 'OPERATIONS' && opsExpanded) ||
                (item.key === 'SETTINGS' && settingsOpen);
              return (
                <React.Fragment key={item.key}>
                  <button
                    type="button"
                    onClick={item.action}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: isSelected ? '1px solid rgba(244, 206, 116, 0.65)' : '1px solid transparent',
                      background: isSelected
                        ? 'linear-gradient(90deg, rgba(217, 138, 22, 0.34) 0%, rgba(110, 13, 20, 0.25) 100%)'
                        : 'transparent',
                      color: isSelected ? '#F4CE74' : '#FFFDF9',
                      fontSize: '0.82rem',
                      fontWeight: isSelected ? 800 : 600,
                      textAlign: 'left',
                      cursor: 'pointer'
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <Icon size={16} style={{ color: isSelected ? '#F4CE74' : '#FFFDF9', flexShrink: 0 }} />
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>
                    </span>
                    {item.badge > 0 ? (
                      <span style={{ fontSize: '0.66rem', fontWeight: 800, padding: '1px 7px', borderRadius: '999px', background: '#EF4444', color: '#FFFFFF' }}>
                        {item.badge}
                      </span>
                    ) : item.hasSub && isSelected ? (
                      <ChevronDown size={13} style={{ color: '#F4CE74' }} />
                    ) : item.hasSub ? (
                      <ChevronRight size={13} style={{ color: '#E8D9C5', opacity: 0.85 }} />
                    ) : null}
                  </button>

                  {item.key === 'OPERATIONS' && opsExpanded && (
                    <div style={{ paddingLeft: '14px', display: 'flex', flexDirection: 'column', gap: '3px', marginBottom: '4px' }}>
                      {(roleGuide.departments || []).map((dept) => (
                        <button
                          key={dept.key}
                          type="button"
                          onClick={() => onSelectModule(dept.key)}
                          style={{
                            padding: '6px 10px',
                            borderRadius: '7px',
                            border: 'none',
                            background: activeModule === dept.key ? 'rgba(217, 138, 22, 0.28)' : 'rgba(255, 255, 255, 0.06)',
                            color: activeModule === dept.key ? '#F4CE74' : '#FBF5EA',
                            fontSize: '0.73rem',
                            textAlign: 'left',
                            cursor: 'pointer'
                          }}
                        >
                          • {dept.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => onOpenAllTabs?.()}
                        style={{
                          padding: '6px 10px',
                          borderRadius: '7px',
                          border: '1px solid rgba(231, 207, 136, 0.4)',
                          background: 'rgba(217, 138, 22, 0.16)',
                          color: '#F4CE74',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          textAlign: 'left',
                          cursor: 'pointer'
                        }}
                      >
                        + All 25 Departments Directory
                      </button>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </nav>

          {/* Sidebar System Controls (Blueprint Pill Toggles) & Brand Card */}
          <div style={{ marginTop: 'auto', paddingTop: '14px', borderTop: '1px solid rgba(231, 207, 136, 0.26)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#FFFDF9', letterSpacing: '0.03em' }}>
              {t('bp.systemControls', 'System Controls')}
            </div>

            <button
              type="button"
              onClick={() => setThemeMode('light')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                background: 'transparent',
                border: 'none',
                color: '#FBF5EA',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
                padding: '2px 0'
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <Sun size={15} style={{ color: '#F4CE74' }} /> Light Mode
              </span>
              <span
                style={{
                  width: '36px',
                  height: '20px',
                  borderRadius: '999px',
                  background: themeMode === 'light' ? '#E59E23' : 'rgba(255,255,255,0.22)',
                  padding: '2px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: themeMode === 'light' ? 'flex-end' : 'flex-start',
                  transition: 'all 0.2s ease'
                }}
              >
                <span style={{ width: '16px', height: '16px', borderRadius: '50%', background: '#FFFDF9', display: 'block' }} />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setThemeMode('dark')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                background: 'transparent',
                border: 'none',
                color: '#FBF5EA',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
                padding: '2px 0'
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <Moon size={15} style={{ color: '#F4CE74' }} /> Dark Mode
              </span>
              <span
                style={{
                  width: '36px',
                  height: '20px',
                  borderRadius: '999px',
                  background: themeMode === 'dark' ? '#E59E23' : 'rgba(255,255,255,0.22)',
                  padding: '2px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: themeMode === 'dark' ? 'flex-end' : 'flex-start',
                  transition: 'all 0.2s ease'
                }}
              >
                <span style={{ width: '16px', height: '16px', borderRadius: '50%', background: '#FFFDF9', display: 'block' }} />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setThemeMode(themeMode === 'high-contrast' ? 'light' : 'high-contrast')}
              style={{
                width: '100%',
                padding: '5px 8px',
                borderRadius: '7px',
                border: themeMode === 'high-contrast' ? '1px solid #FFE07D' : '1px solid rgba(231, 207, 136, 0.3)',
                background: themeMode === 'high-contrast' ? '#E7CF88' : 'rgba(255,255,255,0.06)',
                color: themeMode === 'high-contrast' ? '#2B0509' : '#E8D9C5',
                fontSize: '0.7rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                cursor: 'pointer'
              }}
            >
              <Contrast size={12} /> High Contrast Mode
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', padding: '9px', borderRadius: '10px', background: 'rgba(0, 0, 0, 0.22)', border: '1px solid rgba(231, 207, 136, 0.28)' }}>
              <img
                src={logoSrc}
                alt="GBS Crest"
                style={{ width: '30px', height: '30px', borderRadius: '50%', objectFit: 'contain', border: '1px solid #E7CF88', flexShrink: 0 }}
              />
              <div style={{ fontSize: '0.67rem', color: '#E8D9C5', lineHeight: 1.3 }}>
                Powered by <strong style={{ color: '#F4CE74', display: 'block' }}>GBS Hospital Management</strong>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* Right Workspace Column */}
      <div className="gbs-blueprint-workspace">
        {/* Clean Single-Row Top Workspace Bar (Exact Blueprint Header Card) */}
        <div className="gbs-blueprint-header-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setSidebarOpen((s) => !s)}
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: themeMode === 'light' ? '#FAF0DF' : '#5A0A10',
                border: '1px solid #E8D4B4',
                color: themeMode === 'light' ? '#5A0A10' : '#F4CE74',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
              aria-label="Toggle dashboard sidebar navigation"
            >
              <Menu size={18} />
            </button>
            <div>
              <div style={{ fontSize: '1.12rem', fontWeight: 900, color: themeMode === 'light' ? '#5A0A10' : '#F4CE74', letterSpacing: '0.02em' }}>
                {systemTitle}
              </div>
              <div style={{ fontSize: '0.76rem', color: themeMode === 'light' ? '#8B131C' : '#E8D9C5', fontStyle: 'italic', fontWeight: 600 }}>
                {motto} • {t(`role.${currentRole}`, currentRole.replace(/_/g, ' '))} • {activeCountry.flag} {activeCountry.name}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span
              style={{
                padding: '7px 12px',
                borderRadius: '10px',
                background: themeMode === 'light' ? '#FAF0DF' : '#4D060B',
                border: '1px solid #E8D4B4',
                fontSize: '0.76rem',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                color: themeMode === 'light' ? '#3B070B' : '#FBF5EA'
              }}
            >
              <Calendar size={14} style={{ color: '#6E0D14' }} /> {todayFormatted}
            </span>
            <span
              style={{
                padding: '6px 12px',
                borderRadius: '10px',
                background: themeMode === 'light' ? '#FAF0DF' : '#4D060B',
                border: '1px solid #E8D4B4',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                color: themeMode === 'light' ? '#5A0A10' : '#F4CE74'
              }}
            >
              <Clock size={14} />
              <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
                <strong style={{ fontSize: '0.78rem', fontFamily: 'var(--font-mono)' }}>{clockText}</strong>
                <span style={{ fontSize: '0.62rem', color: themeMode === 'light' ? '#6E5E54' : '#E8D9C5' }}>{activeCountry.currencyCode} • Live</span>
              </span>
            </span>
            <button
              type="button"
              onClick={() => onOpenDetail({ detailType: 'VIEW_NOTIFICATIONS', moduleKey: activeModule, recordId: 'all' })}
              style={{
                position: 'relative',
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: themeMode === 'light' ? '#FFFDF9' : '#4D060B',
                border: '1px solid #E8D4B4',
                color: themeMode === 'light' ? '#5A0A10' : '#F4CE74',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
              aria-label="Open notifications"
            >
              <Bell size={16} />
              {recentNotificationsCount > 0 && (
                <span style={{ position: 'absolute', top: '-4px', right: '-4px', minWidth: '17px', height: '17px', borderRadius: '999px', background: '#DC2626', color: '#FFFFFF', fontSize: '0.65rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px' }}>
                  {recentNotificationsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: themeMode === 'light' ? '#FFFDF9' : '#4D060B',
                border: '1px solid #E8D4B4',
                color: themeMode === 'light' ? '#5A0A10' : '#F4CE74',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
              aria-label="Toggle full screen"
            >
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen((p) => !p)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '4px 10px 4px 4px',
                borderRadius: '999px',
                background: themeMode === 'light' ? '#FAF0DF' : '#5A0A10',
                border: '1.5px solid #D98A16',
                color: themeMode === 'light' ? '#3B070B' : '#FBF5EA',
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              <img
                src={actorAvatarSrc}
                alt={actorDisplayName}
                style={{ width: '30px', height: '30px', borderRadius: '50%', objectFit: 'cover', border: '1.5px solid #D98A16' }}
                onError={(e) => { e.target.src = '/gbs-official-logo.png'; }}
              />
              <span style={{ maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{actorDisplayName}</span>
              {settingsOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          </div>
        </div>

        {/* Clean Collapsible Settings, Language, Country & Account Tools Bar (Hidden until toggled, zero header clutter) */}
        {settingsOpen && (
          <div
            className="glass-panel"
            style={{
              padding: '12px 16px',
              marginBottom: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
              borderColor: '#C29B4F'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.74rem', color: 'var(--text-main)' }}>
                <Languages size={14} style={{ color: 'var(--gold-400)' }} />
                <select
                  aria-label="Select display language"
                  value={languageCode}
                  onChange={(e) => setLanguage(e.target.value)}
                  style={{ width: 'auto', padding: '4px 8px', fontSize: '0.74rem' }}
                >
                  {languages.map((l) => (
                    <option key={l.code} value={l.code}>{l.nativeName}</option>
                  ))}
                </select>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.74rem', color: 'var(--text-main)' }}>
                <Globe size={14} style={{ color: 'var(--gold-400)' }} />
                <select
                  aria-label="Select country and currency"
                  value={countryCode}
                  onChange={(e) => setCountry(e.target.value)}
                  style={{ width: 'auto', padding: '4px 8px', fontSize: '0.74rem' }}
                >
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>{c.flag} {c.name} ({c.currencyCode})</option>
                  ))}
                </select>
              </label>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Type size={13} style={{ color: 'var(--gold-400)' }} />
                {(textSizes || []).map((sz) => (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() => setTextSize(sz.id)}
                    className={textSize === sz.id ? 'btn-gold' : 'btn-outline-gold'}
                    style={{ padding: '3px 7px', fontSize: '0.7rem' }}
                  >
                    {sz.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => onOpenAllTabs?.()} className="btn-outline-gold" style={{ padding: '4px 10px', fontSize: '0.73rem' }}>
                <Layers size={13} /> All Departments &amp; Roles
              </button>
              <button type="button" onClick={() => onOpenVoiceGuide?.()} className="btn-outline-gold" style={{ padding: '4px 10px', fontSize: '0.73rem' }}>
                <Mic size={13} /> Voice &amp; Video Guide
              </button>
              <button type="button" onClick={() => onOpenMyIdCard?.()} className="btn-outline-gold" style={{ padding: '4px 10px', fontSize: '0.73rem' }}>
                My ID Card
              </button>
              <button type="button" onClick={() => onOpenAttendance?.()} className="btn-outline-gold" style={{ padding: '4px 10px', fontSize: '0.73rem' }}>
                Clock In / Out
              </button>
              {currentUser ? (
                <button type="button" onClick={() => onLogout?.()} className="btn-danger" style={{ padding: '4px 10px', fontSize: '0.73rem' }}>
                  <LogOut size={13} /> Sign Out
                </button>
              ) : (
                <button type="button" onClick={() => onOpenLogin?.(currentRole)} className="btn-gold" style={{ padding: '4px 10px', fontSize: '0.73rem' }}>
                  <LogIn size={13} /> Sign In
                </button>
              )}
            </div>
          </div>
        )}

        {/* Active Page Content (Row 1 KPIs -> Row 2 Analytics/Quick Actions/Status -> Row 3 Activities/Calendar/Notifications Directly Below Header) */}
        {children}

        {/* Simple English Role Movement & Directions Bar (Tucked Cleanly Below Blueprint Grid) */}
        <div
          className="glass-panel"
          style={{
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            borderLeft: '4px solid #D98A16'
          }}
        >
          <div style={{ fontSize: '0.8rem', color: 'var(--text-main)' }}>
            <strong style={{ color: 'var(--text-gold)' }}>{roleGuide.heading}:</strong>{' '}
            <span style={{ color: 'var(--text-muted)' }}>{roleGuide.summary}</span>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => onSelectModule(roleGuide.quickRoute || 'CLINICAL')}
              className="btn-gold"
              style={{ padding: '5px 12px', fontSize: '0.74rem' }}
            >
              Open My Workspace <ArrowRight size={13} />
            </button>
            <button
              type="button"
              onClick={() => onOpenCallCenter?.()}
              className="btn-outline-gold"
              style={{ padding: '5px 10px', fontSize: '0.74rem' }}
            >
              <Phone size={13} /> HD Video / Call {incomingCallsCount > 0 ? `(${incomingCallsCount})` : ''}
            </button>
          </div>
        </div>

        {/* Blueprint Bottom Status & Copyright Bar */}
        <footer className="gbs-blueprint-footer no-print">
          <div>
            © {new Date().getFullYear()} <strong style={{ color: themeMode === 'light' ? '#5A0A10' : '#E7CF88' }}>GBS Hospital Management System</strong>. All Rights Reserved.
          </div>
          <div style={{ fontWeight: 900, fontStyle: 'italic', color: themeMode === 'light' ? '#6E0D14' : '#F4CE74', letterSpacing: '0.05em' }}>
            “INTELLIGENCE TALKS TO WISDOM”
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => scrollPageToTop()}
              style={{ background: 'transparent', border: '1px solid #E8D4B4', borderRadius: '6px', padding: '2px 8px', color: 'inherit', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
              aria-label="Scroll to top of page"
            >
              ↑ Top
            </button>
            <button
              type="button"
              onClick={() => scrollPageToBottom()}
              style={{ background: 'transparent', border: '1px solid #E8D4B4', borderRadius: '6px', padding: '2px 8px', color: 'inherit', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
              aria-label="Scroll to bottom of page"
            >
              ↓ Bottom
            </button>
            <button
              type="button"
              onClick={() => onOpenDetail({ detailType: 'VIEW_SYSTEM_INFORMATION', moduleKey: activeModule, recordId: 'live' })}
              style={{ background: 'transparent', border: 'none', color: 'inherit', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
            >
              Privacy
            </button>
            <span>|</span>
            <button
              type="button"
              onClick={() => onOpenDetail({ detailType: 'VIEW_OPERATING_GUIDE', moduleKey: activeModule, recordId: 'guide' })}
              style={{ background: 'transparent', border: 'none', color: 'inherit', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
            >
              Terms
            </button>
            <span>|</span>
            <button
              type="button"
              onClick={() => onOpenVoiceGuide?.()}
              style={{ background: 'transparent', border: 'none', color: 'inherit', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
            >
              Support
            </button>
            <span>|</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 800, color: isOnline ? 'var(--status-online)' : 'var(--status-warning)' }}>
              <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: 'currentColor', display: 'inline-block' }} />
              {isOnline ? 'Online' : (connState?.overallStatus || connState?.status || 'Checking')}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}

/**
 * Blueprint Template Row 1 (4 KPI Cards with Alternating Burgundy/Gold Circles & Golden Rising Mini-Bars)
 * Row 2 (Analytics Overview | 3x2 Quick Actions Tiles | System Status)
 * AND Row 3 (Recent Activities | Calendar | Notifications)
 */
export function BlueprintOverviewPanels({
  globalStats,
  activeModule,
  onSelectModule,
  onOpenDetail,
  onOpenAttendance,
  onOpenAllTabs,
  recentAuditLogs = [],
  recentNotifications = []
}) {
  const { t } = useLocale();
  const { themeMode } = useTheme();
  const isLightMode = themeMode === 'light';
  const [periodWindow, setPeriodWindow] = useState('30D');
  const [connState, setConnState] = useState(() => connectionManager.getState());
  const [offlineState, setOfflineState] = useState(() => offlineStore.getSnapshot());

  useEffect(() => {
    const u1 = connectionManager.subscribe((s) => setConnState(s));
    const u2 = offlineStore.subscribe((s) => setOfflineState(s));
    return () => {
      if (typeof u1 === 'function') u1();
      if (typeof u2 === 'function') u2();
    };
  }, []);

  const kpiCards = [
    {
      label: t('overview.visitsToday', 'Total Patients & Visits'),
      value: (globalStats.totalPatients ?? globalStats.opdToday ?? 0).toLocaleString(),
      trend: `↑ ${globalStats.opdToday ?? 0} today`,
      icon: Users,
      circleBg: 'linear-gradient(135deg, #7A1118 0%, #48060B 100%)',
      onClick: () => onOpenDetail({ detailType: 'VIEW_RECORDS', moduleKey: 'CLINICAL', recordId: 'opd-today', title: 'Patient Visits Today' })
    },
    {
      label: t('overview.admittedPatients', 'Total Operations & Admissions'),
      value: (globalStats.admissions ?? globalStats.totalConsultations ?? 0).toLocaleString(),
      trend: `● ${globalStats.occupiedBeds ?? 0}/${globalStats.totalBeds ?? 0} beds`,
      icon: Activity,
      circleBg: 'linear-gradient(135deg, #F2A922 0%, #D97706 100%)',
      onClick: () => onOpenDetail({ detailType: 'VIEW_RECORDS', moduleKey: 'WARDS', recordId: 'admissions-census', title: 'Admitted Patients & Wards' })
    },
    {
      label: 'System Health',
      value: connState?.layers?.database === 'ONLINE' ? '99.9%' : 'Checking',
      trend: `↑ ${globalStats.surgeries ?? 0} scheduled care`,
      icon: ShieldCheck,
      circleBg: 'linear-gradient(135deg, #7A1118 0%, #48060B 100%)',
      onClick: () => onOpenDetail({ detailType: 'VIEW_SYSTEM_INFORMATION', moduleKey: activeModule, recordId: 'live' })
    },
    {
      label: t('overview.patientsSentHome', 'Discharges & Billing'),
      value: (globalStats.discharges ?? globalStats.totalInvoices ?? 0).toLocaleString(),
      trend: `↑ ${globalStats.totalInvoices ?? 0} invoices`,
      icon: FileSpreadsheet,
      circleBg: 'linear-gradient(135deg, #F2A922 0%, #D97706 100%)',
      onClick: () => onOpenDetail({ detailType: 'VIEW_RECORDS', moduleKey: 'WARDS', recordId: 'discharges-cleared', title: 'Discharged & Cleared Patients' })
    }
  ];

  const chartSeries = [
    { label: 'OPD', value: Number(globalStats.opdToday || 0), prev: Number(globalStats.totalConsultations || 0) },
    { label: 'Patients', value: Number(globalStats.totalPatients || 0), prev: Number(globalStats.totalFolders || 0) },
    { label: 'Admitted', value: Number(globalStats.admissions || 0), prev: Number(globalStats.discharges || 0) },
    { label: 'Pharmacy', value: Number(globalStats.totalPrescriptions || 0), prev: Number(globalStats.pendingPrescriptions || 0) },
    { label: 'Lab', value: Number(globalStats.totalLabOrders || 0), prev: Number(globalStats.totalRadiologyOrders || 0) },
    { label: 'Bills', value: Number(globalStats.totalInvoices || 0), prev: Number(globalStats.surgeries || 0) }
  ];
  const maxVal = Math.max(10, ...chartSeries.flatMap((d) => [d.value, d.prev]));

  const currentPoints = chartSeries
    .map((d, i) => `${34 + i * 72},${136 - Math.round((d.value / maxVal) * 102)}`)
    .join(' ');
  const prevPoints = chartSeries
    .map((d, i) => `${34 + i * 72},${136 - Math.round((d.prev / maxVal) * 102)}`)
    .join(' ');
  const currentAreaPoints = `34,136 ${currentPoints} ${34 + (chartSeries.length - 1) * 72},136`;

  const quickActions = [
    { label: 'Register Patient', icon: UserPlus, onClick: () => onSelectModule('PATIENTS') },
    { label: 'Create Record', icon: FilePlus2, onClick: () => onSelectModule('CLINICAL') },
    { label: 'Generate Report', icon: BarChart3, onClick: () => onOpenDetail({ detailType: 'VIEW_REPORTS', moduleKey: activeModule, recordId: 'live' }) },
    { label: 'Clock In / Out', icon: ShieldCheck, onClick: () => onOpenAttendance?.() },
    { label: 'View Logs', icon: ClipboardList, onClick: () => onOpenDetail({ detailType: 'VIEW_HISTORY', moduleKey: activeModule, recordId: 'audit-trail' }) },
    { label: 'Get Support', icon: HelpCircle, onClick: () => onOpenAllTabs?.() }
  ];

  const todayDateObj = new Date();
  const statusRows = [
    { label: 'Database', ok: connState?.layers?.database === 'ONLINE', value: connState?.layers?.database || 'Online' },
    { label: 'Hospital Server', ok: connState?.layers?.backend === 'ONLINE', value: connState?.layers?.backend || 'Online' },
    { label: 'Security Engine', ok: connState?.layers?.centralEngine === 'ONLINE', value: 'Active' },
    { label: 'Sync Queue', ok: true, value: `${offlineState?.pendingCount || 0} Pending` }
  ];

  const scheduleEvents = [
    { dot: '#DC2626', time: '08:00 AM - 04:00 PM', title: `OPD Clinics (${globalStats.opdToday ?? 0} visits today)` },
    { dot: '#2563EB', time: 'Morning / Afternoon', title: `Operating Rooms (${globalStats.surgeries ?? 0} scheduled)` },
    { dot: '#D98A16', time: '24/7 Active', title: `Wards & Beds (${globalStats.occupiedBeds ?? 0}/${globalStats.totalBeds ?? 0} occupied)` }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Blueprint Row 1: 4 Equal KPI Summary Cards with Alternating Burgundy & Gold Circles + Mini Gold Bars */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: '14px',
                padding: '14px 16px',
                boxShadow: 'var(--shadow-card)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                cursor: 'pointer',
                textAlign: 'left'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    background: kpi.circleBg,
                    color: '#FFFDF9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    boxShadow: '0 4px 12px rgba(77, 6, 11, 0.22)'
                  }}
                >
                  <Icon size={22} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {kpi.label}
                  </div>
                  <div style={{ fontSize: '1.55rem', fontWeight: 900, color: 'var(--text-main)', lineHeight: 1.15 }}>
                    {kpi.value}
                  </div>
                  <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--status-online)', marginTop: '2px' }}>
                    {kpi.trend}
                  </div>
                </div>
              </div>

              {/* Blueprint Ascending 5-Bar Gold Mini Sparkline */}
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '3px', height: '34px', flexShrink: 0 }} aria-hidden="true">
                {[10, 15, 20, 26, 33].map((h, i) => (
                  <span
                    key={h}
                    style={{
                      width: '5px',
                      height: `${h}px`,
                      borderRadius: '2px 2px 0 0',
                      background: `rgba(217, 138, 22, ${0.42 + i * 0.14})`
                    }}
                  />
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {/* Blueprint Row 2: Analytics Overview (Wide) | Quick Actions (3x2 Tiles) | System Status */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(295px, 1fr))', gap: '16px' }}>
        {/* 1. Analytics Overview Panel */}
        <div className="gbs-blueprint-card">
          <div className="gbs-blueprint-card-header">
            <h3>
              <BarChart3 size={16} /> {t('bp.analyticsOverview', 'Analytics Overview')}
            </h3>
            <select
              aria-label="Analytics period selector"
              value={periodWindow}
              onChange={(e) => setPeriodWindow(e.target.value)}
              style={{
                width: 'auto',
                padding: '4px 10px',
                fontSize: '0.74rem',
                background: '#FFFDF9',
                color: '#5A0A10',
                fontWeight: 700,
                border: '1px solid #E8D4B4',
                borderRadius: '8px'
              }}
            >
              <option value="TODAY">Today Live</option>
              <option value="7D">Last 7 Days</option>
              <option value="30D">Last 30 Days</option>
            </select>
          </div>
          <div className="gbs-blueprint-card-body">
            <div style={{ display: 'flex', justifyContent: 'center', gap: '18px', fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-main)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#E59E23', display: 'inline-block' }} /> This Period
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#6E0D14', display: 'inline-block' }} /> Previous Period
              </span>
            </div>
            <svg viewBox="0 0 430 165" style={{ width: '100%', height: 'auto', overflow: 'visible' }} role="img" aria-label="Hospital Live Operations Overview Chart">
              <defs>
                <linearGradient id="gbsBlueprintArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F2A922" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#FBF5EA" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {[28, 64, 100, 136].map((y) => (
                <line key={y} x1="22" y1={y} x2="412" y2={y} stroke={isLightMode ? '#EFE2CE' : 'rgba(231,207,136,0.18)'} strokeWidth="1" />
              ))}
              <polygon fill="url(#gbsBlueprintArea)" points={currentAreaPoints} />
              <polyline fill="none" stroke={isLightMode ? '#6E0D14' : '#E7CF88'} strokeWidth="2.5" points={prevPoints} />
              <polyline fill="none" stroke="#E59E23" strokeWidth="3" points={currentPoints} />
              {chartSeries.map((d, i) => {
                const x = 34 + i * 72;
                const cy = 136 - Math.round((d.value / maxVal) * 102);
                const py = 136 - Math.round((d.prev / maxVal) * 102);
                return (
                  <g key={d.label}>
                    <circle cx={x} cy={py} r="4" fill={isLightMode ? '#6E0D14' : '#E7CF88'} stroke="#FFFDF9" strokeWidth="1.5" />
                    <circle cx={x} cy={cy} r="4.5" fill="#E59E23" stroke="#FFFDF9" strokeWidth="1.5" />
                    <text x={x} y="156" textAnchor="middle" fill={isLightMode ? '#554840' : '#E7CF88'} fontSize="9.5" fontWeight="700">
                      {d.label}
                    </text>
                  </g>
                );
              })}
            </svg>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.71rem', color: 'var(--text-muted)', marginTop: 'auto' }}>
              <span>{periodWindow} Hospital Window</span>
              <span>Patients: {globalStats.totalPatients ?? 0} • Bills: {globalStats.totalInvoices ?? 0}</span>
            </div>
          </div>
        </div>

        {/* 2. Quick Actions — Blueprint 3x2 Cream Tiles with Burgundy Icons */}
        <div className="gbs-blueprint-card">
          <div className="gbs-blueprint-card-header">
            <h3>
              <FileSpreadsheet size={16} /> {t('bp.quickActions', 'Quick Actions')}
            </h3>
            <span style={{ fontSize: '0.7rem', color: '#E7CF88' }}>6 Shortcuts</span>
          </div>
          <div className="gbs-blueprint-card-body">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '9px', height: '100%' }}>
              {quickActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.label}
                    type="button"
                    onClick={act.onClick}
                    className="gbs-quick-tile"
                  >
                    <Icon size={24} style={{ color: isLightMode ? '#6E0D14' : '#F4CE74' }} />
                    <span style={{ fontSize: '0.74rem', fontWeight: 700, lineHeight: 1.25 }}>{act.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3. System Status */}
        <div className="gbs-blueprint-card">
          <div className="gbs-blueprint-card-header">
            <h3>
              <ShieldCheck size={16} /> {t('bp.systemStatus', 'System Status')}
            </h3>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#86EFAC' }}>
              {todayDateObj.toLocaleDateString(undefined, { day: '2-digit', month: 'short' })}
            </span>
          </div>
          <div className="gbs-blueprint-card-body">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
              {statusRows.map((row) => (
                <div
                  key={row.label}
                  style={{
                    padding: '6px 4px',
                    borderBottom: '1px solid var(--border-subtle)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '0.78rem'
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)', fontWeight: 600 }}>
                    <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: row.ok ? '#16A34A' : '#2563EB', display: 'inline-block' }} />
                    {row.label}
                  </span>
                  <span
                    style={{
                      padding: '2px 10px',
                      borderRadius: '999px',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      background: isLightMode ? '#DCFCE7' : 'rgba(22, 163, 74, 0.22)',
                      color: isLightMode ? '#15803D' : '#86EFAC'
                    }}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>

            <div
              style={{
                marginTop: 'auto',
                padding: '9px 12px',
                borderRadius: '10px',
                background: isLightMode ? '#FAF6E8' : 'rgba(22, 163, 74, 0.16)',
                border: '1px solid rgba(22, 163, 74, 0.35)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.75rem',
                color: isLightMode ? '#15803D' : '#86EFAC'
              }}
            >
              <CheckCircle2 size={17} style={{ flexShrink: 0 }} />
              <div>
                <strong style={{ display: 'block', color: isLightMode ? '#1B1A1B' : '#FFFDF9' }}>All Systems Secure</strong>
                <span style={{ fontSize: '0.68rem' }}>Last Scan: {clockTextNow()}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Blueprint Row 3: Recent Activities | Calendar | Notifications */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(295px, 1fr))', gap: '16px' }}>
        {/* Recent Activities */}
        <div className="gbs-blueprint-card">
          <div className="gbs-blueprint-card-header">
            <h3>
              <ClipboardList size={16} /> Recent Activities
            </h3>
            <button
              type="button"
              onClick={() => onOpenDetail({ detailType: 'VIEW_HISTORY', moduleKey: 'OVERVIEW', recordId: 'audit-trail' })}
              style={{ background: 'transparent', border: 'none', color: '#FFFDF9', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
            >
              View All →
            </button>
          </div>
          <div className="gbs-blueprint-card-body">
            {recentAuditLogs.length === 0 ? (
              <div style={{ padding: '18px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                No recent activity recorded yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {recentAuditLogs.slice(0, 4).map((log, i) => (
                  <div key={log.id} style={{ padding: '6px 4px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '0.77rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                      <span style={{ width: '20px', height: '20px', borderRadius: '50%', background: i % 2 === 0 ? '#16A34A' : '#2563EB', color: '#FFF', fontSize: '0.68rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        ✓
                      </span>
                      <span style={{ fontWeight: 600, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {log.action}: {log.description}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenDetail({ detailType: 'VIEW_DETAILS', moduleKey: log.module || 'AUDIT', recordId: log.id, title: log.action, recordData: log })}
                      style={{ background: 'transparent', border: 'none', color: 'var(--text-gold)', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}
                    >
                      Open
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Calendar / Today's Schedule */}
        <div className="gbs-blueprint-card">
          <div className="gbs-blueprint-card-header">
            <h3>
              <Calendar size={16} /> Calendar
            </h3>
            <button
              type="button"
              onClick={() => onOpenDetail({ detailType: 'VIEW_RECORDS', moduleKey: 'SURGERY', recordId: 'surgeries-scheduled', title: 'Hospital Calendar & Scheduled Care' })}
              style={{ background: 'transparent', border: 'none', color: '#FFFDF9', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
            >
              View Calendar →
            </button>
          </div>
          <div className="gbs-blueprint-card-body">
            <div style={{ display: 'grid', gridTemplateColumns: '94px 1fr', gap: '14px', alignItems: 'center', height: '100%' }}>
              <div style={{ padding: '8px', textAlign: 'center', borderRight: '1.5px solid #D9C29B' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  {todayDateObj.toLocaleDateString(undefined, { weekday: 'short' })}
                </div>
                <div style={{ fontSize: '2.2rem', fontWeight: 900, color: isLightMode ? '#6E0D14' : '#F4CE74', lineHeight: 1.05 }}>
                  {String(todayDateObj.getDate()).padStart(2, '0')}
                </div>
                <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  {todayDateObj.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {scheduleEvents.map((ev) => (
                  <div key={ev.title} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.75rem' }}>
                    <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: ev.dot, marginTop: '5px', flexShrink: 0 }} />
                    <div>
                      <div style={{ fontWeight: 800, color: isLightMode ? '#5A0A10' : '#F4CE74' }}>{ev.time}</div>
                      <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>{ev.title}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Notifications */}
        <div className="gbs-blueprint-card">
          <div className="gbs-blueprint-card-header">
            <h3 style={{ gap: '8px' }}>
              <Bell size={16} /> Notifications
              <span style={{ minWidth: '18px', height: '18px', borderRadius: '999px', background: '#DC2626', color: '#FFFFFF', fontSize: '0.68rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0 5px' }}>
                {recentNotifications.length}
              </span>
            </h3>
            <button
              type="button"
              onClick={() => onOpenDetail({ detailType: 'VIEW_NOTIFICATIONS', moduleKey: 'OVERVIEW', recordId: 'all' })}
              style={{ background: 'transparent', border: 'none', color: '#FFFDF9', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
            >
              View All →
            </button>
          </div>
          <div className="gbs-blueprint-card-body">
            {recentNotifications.length === 0 ? (
              <div style={{ padding: '18px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                No new alerts right now.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {recentNotifications.slice(0, 4).map((n, idx) => (
                  <div key={n.id} style={{ padding: '6px 4px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '0.77rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                      <span style={{ width: '20px', height: '20px', borderRadius: '50%', background: idx === 0 ? '#DC2626' : idx === 1 ? '#2563EB' : '#16A34A', color: '#FFF', fontSize: '0.68rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        {idx === 0 ? '!' : idx === 1 ? 'i' : '✓'}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {n.title}
                        </div>
                        <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {n.message}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenDetail({ detailType: 'VIEW_DETAILS', moduleKey: 'NOTIFICATIONS', recordId: n.id, title: n.title, recordData: n })}
                      style={{ background: 'transparent', border: 'none', color: 'var(--text-gold)', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}
                    >
                      Open
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function clockTextNow() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
