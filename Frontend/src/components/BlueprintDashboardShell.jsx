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
    { key: 'OVERVIEW', label: t('bp.home', 'Home'), icon: Home, action: () => onSelectModule('OVERVIEW') },
    { key: 'USERS_ACCESS', label: t('bp.usersAccess', 'Users & Access'), icon: Users, action: () => onOpenAllTabs?.() },
    { key: 'OPERATIONS', label: t('bp.operations', 'Operations'), icon: Stethoscope, hasSub: true, action: () => setOpsExpanded((p) => !p) },
    { key: 'BILLING', label: t('bp.finance', 'Finance'), icon: CreditCard, action: () => onSelectModule('BILLING') },
    { key: 'VIEW_REPORTS', label: t('bp.reportsAnalytics', 'Reports & Analytics'), icon: BarChart3, action: () => onOpenDetail({ detailType: 'VIEW_REPORTS', moduleKey: activeModule, recordId: 'live', title: `${activeModule} — Reports & Analytics` }) },
    { key: 'SETTINGS', label: t('bp.settings', 'Settings'), icon: Settings, hasSub: true, action: () => setSettingsOpen((p) => !p) },
    { key: 'ATTENDANCE', label: t('bp.security', 'Security'), icon: ShieldCheck, action: () => onOpenAttendance?.() },
    { key: 'VIEW_NOTIFICATIONS', label: t('bp.notifications', 'Notifications'), icon: Bell, badge: recentNotificationsCount, action: () => onOpenDetail({ detailType: 'VIEW_NOTIFICATIONS', moduleKey: activeModule, recordId: 'all' }) },
    { key: 'VIEW_OPERATING_GUIDE', label: t('bp.helpSupport', 'Help & Support'), icon: HelpCircle, action: () => onOpenDetail({ detailType: 'VIEW_OPERATING_GUIDE', moduleKey: activeModule, recordId: 'guide', title: `${activeModule} — Help & Support` }) }
  ];

  const todayFormatted = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });

  const actorDisplayName = currentUser
    ? `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.email
    : `${currentRole.replace(/_/g, ' ')} Mode`;

  return (
    <div className="gbs-blueprint-shell">
      {/* Left Navigation Sidebar — Scrolls Together with Entire Dashboard */}
      {sidebarOpen && (
        <aside className="gbs-blueprint-sidebar" aria-label="Dashboard Primary Navigation">
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '8px', paddingBottom: '14px', borderBottom: '1px solid rgba(194, 155, 79, 0.28)' }}>
            <img
              src={logoSrc}
              alt="GBS Hospital Official Crest"
              data-previewable="true"
              onError={(e) => { e.target.src = '/gbs-official-logo.png'; }}
              style={{
                width: '68px',
                height: '68px',
                objectFit: 'contain',
                borderRadius: '50%',
                background: 'rgba(9, 24, 48, 0.9)',
                border: '2px solid #C29B4F',
                padding: '4px'
              }}
            />
            <div style={{ fontSize: '0.94rem', fontWeight: 800, color: '#E7CF88', letterSpacing: '0.03em' }}>
              GBS
            </div>
            <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#BAA479', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              INTELLIGENCE TALKS TO WISDOM
            </div>
          </div>

          <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '12px' }}>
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
                      padding: '9px 12px',
                      borderRadius: '9px',
                      border: isSelected ? '1px solid #E7CF88' : '1px solid transparent',
                      background: isSelected
                        ? 'linear-gradient(90deg, rgba(194, 155, 79, 0.28) 0%, rgba(231, 207, 136, 0.12) 100%)'
                        : 'transparent',
                      color: isSelected ? '#E7CF88' : '#F7F5EF',
                      fontSize: '0.8rem',
                      fontWeight: isSelected ? 700 : 500,
                      textAlign: 'left',
                      cursor: 'pointer'
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
                      <Icon size={15} style={{ color: isSelected ? '#E7CF88' : '#C29B4F', flexShrink: 0 }} />
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>
                    </span>
                    {item.badge > 0 ? (
                      <span style={{ fontSize: '0.66rem', fontWeight: 800, padding: '1px 6px', borderRadius: '999px', background: '#C29B4F', color: '#091830' }}>
                        {item.badge}
                      </span>
                    ) : item.hasSub && isSelected ? (
                      <ChevronDown size={13} style={{ color: '#E7CF88' }} />
                    ) : (
                      <ChevronRight size={13} style={{ color: '#BAA479', opacity: 0.7 }} />
                    )}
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
                            background: activeModule === dept.key ? 'rgba(194,155,79,0.22)' : 'rgba(255,255,255,0.04)',
                            color: activeModule === dept.key ? '#E7CF88' : '#D8D2C5',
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
                          border: '1px solid rgba(194,155,79,0.35)',
                          background: 'rgba(194,155,79,0.12)',
                          color: '#E7CF88',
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

          {/* Sidebar System Theme Switcher & Brand Footer */}
          <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid rgba(194, 155, 79, 0.28)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#E7CF88', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {t('bp.systemControls', 'System Controls')}
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setThemeMode('light')}
                className={themeMode === 'light' ? 'btn-gold' : 'btn-outline-gold'}
                style={{ flex: 1, padding: '6px 8px', fontSize: '0.7rem', justifyContent: 'center' }}
              >
                <Sun size={12} /> Light
              </button>
              <button
                type="button"
                onClick={() => setThemeMode('dark')}
                className={themeMode === 'dark' ? 'btn-gold' : 'btn-outline-gold'}
                style={{ flex: 1, padding: '6px 8px', fontSize: '0.7rem', justifyContent: 'center' }}
              >
                <Moon size={12} /> Dark
              </button>
              <button
                type="button"
                onClick={() => setThemeMode('high-contrast')}
                className={themeMode === 'high-contrast' ? 'btn-gold' : 'btn-outline-gold'}
                style={{ padding: '6px 8px', fontSize: '0.7rem', justifyContent: 'center' }}
                aria-label="High Contrast Mode"
              >
                <Contrast size={12} />
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px', padding: '8px', borderRadius: '8px', background: 'rgba(194, 155, 79, 0.1)', border: '1px solid rgba(194, 155, 79, 0.25)' }}>
              <img
                src={logoSrc}
                alt="GBS Crest"
                style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'contain' }}
              />
              <div style={{ fontSize: '0.67rem', color: '#D8D2C5', lineHeight: 1.3 }}>
                Powered by <strong style={{ color: '#E7CF88' }}>GBS Hospital Management System</strong>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* Right Workspace Column */}
      <div className="gbs-blueprint-workspace">
        {/* Clean Single-Row Top Workspace Bar (Direct Blueprint Layout) */}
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
            borderColor: 'var(--border-gold)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setSidebarOpen((s) => !s)}
              className="btn-outline-gold"
              style={{ padding: '6px 10px', fontSize: '0.78rem' }}
              aria-label="Toggle dashboard sidebar navigation"
            >
              <Menu size={15} />
            </button>
            <div>
              <div className="header-3d" style={{ fontSize: '1.08rem', fontWeight: 800 }}>
                {systemTitle}
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                {motto} • {t(`role.${currentRole}`, currentRole.replace(/_/g, ' '))} • {activeCountry.flag} {activeCountry.name} ({activeCountry.currencyCode})
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
            <span className="glass-panel-subtle" style={{ padding: '5px 10px', fontSize: '0.73rem', display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--text-main)' }}>
              <Calendar size={13} style={{ color: 'var(--gold-400)' }} /> {todayFormatted}
            </span>
            <span className="glass-panel-subtle" style={{ padding: '5px 10px', fontSize: '0.73rem', display: 'inline-flex', alignItems: 'center', gap: '5px', fontFamily: 'var(--font-mono)', color: 'var(--text-main)' }}>
              <Clock size={13} style={{ color: 'var(--gold-400)' }} /> {clockText}
            </span>
            <button
              type="button"
              onClick={() => onOpenDetail({ detailType: 'VIEW_NOTIFICATIONS', moduleKey: activeModule, recordId: 'all' })}
              className="btn-outline-gold"
              style={{ padding: '5px 9px', fontSize: '0.73rem' }}
              aria-label="Open notifications"
            >
              <Bell size={13} /> ({recentNotificationsCount})
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="btn-outline-gold"
              style={{ padding: '5px 9px', fontSize: '0.73rem' }}
              aria-label="Toggle full screen"
            >
              {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen((p) => !p)}
              className="btn-gold"
              style={{ padding: '5px 12px', fontSize: '0.74rem', borderRadius: '999px' }}
            >
              {actorDisplayName} {settingsOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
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

        {/* Simple English Role Movement & Directions Bar */}
        <div
          className="glass-panel"
          style={{
            padding: '10px 16px',
            marginBottom: '14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            borderLeft: '4px solid #C29B4F'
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

        {/* Active Page Content */}
        {children}

        {/* Blueprint Bottom Status & Copyright Bar */}
        <footer
          className="glass-panel no-print"
          style={{
            marginTop: '20px',
            padding: '12px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            borderTop: '2px solid #C29B4F',
            fontSize: '0.76rem',
            color: 'var(--text-muted)'
          }}
        >
          <div>
            © {new Date().getFullYear()} <strong>GBS Hospital Management System</strong>. All Rights Reserved.
          </div>
          <div style={{ fontWeight: 800, color: '#E7CF88', letterSpacing: '0.06em' }}>
            “INTELLIGENCE TALKS TO WISDOM”
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => onOpenDetail({ detailType: 'VIEW_SYSTEM_INFORMATION', moduleKey: activeModule, recordId: 'live' })}
              className="btn-outline-gold"
              style={{ padding: '3px 9px', fontSize: '0.7rem' }}
            >
              Privacy &amp; System Health
            </button>
            <button
              type="button"
              onClick={() => onOpenDetail({ detailType: 'VIEW_OPERATING_GUIDE', moduleKey: activeModule, recordId: 'guide' })}
              className="btn-outline-gold"
              style={{ padding: '3px 9px', fontSize: '0.7rem' }}
            >
              Terms &amp; Support
            </button>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 700, color: isOnline ? 'var(--status-online)' : 'var(--status-warning)' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'currentColor', display: 'inline-block' }} />
              {isOnline ? 'Online' : (connState?.overallStatus || connState?.status || 'Checking')}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}

/**
 * Blueprint Template Row 2 (Analytics Overview + 6 Quick Actions + System Status)
 * AND Row 3 (Recent Activities + Calendar Schedule + Notifications)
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

  const chartSeries = [
    { label: 'OPD Visits', value: Number(globalStats.opdToday || 0), prev: Number(globalStats.totalConsultations || 0) },
    { label: 'Patients', value: Number(globalStats.totalPatients || 0), prev: Number(globalStats.totalFolders || 0) },
    { label: 'Admitted', value: Number(globalStats.admissions || 0), prev: Number(globalStats.discharges || 0) },
    { label: 'Pharmacy', value: Number(globalStats.totalPrescriptions || 0), prev: Number(globalStats.pendingPrescriptions || 0) },
    { label: 'Lab Orders', value: Number(globalStats.totalLabOrders || 0), prev: Number(globalStats.totalRadiologyOrders || 0) },
    { label: 'Bills', value: Number(globalStats.totalInvoices || 0), prev: Number(globalStats.surgeries || 0) }
  ];
  const maxVal = Math.max(10, ...chartSeries.flatMap((d) => [d.value, d.prev]));

  const currentPoints = chartSeries
    .map((d, i) => `${30 + i * 74},${140 - Math.round((d.value / maxVal) * 110)}`)
    .join(' ');
  const prevPoints = chartSeries
    .map((d, i) => `${30 + i * 74},${140 - Math.round((d.prev / maxVal) * 110)}`)
    .join(' ');

  const quickActions = [
    { label: 'Register Patient', desc: 'Open MPI & New Folder', icon: UserPlus, onClick: () => onSelectModule('PATIENTS') },
    { label: 'Start Visit / Triage', desc: 'OPD Check-In & Vitals', icon: FilePlus2, onClick: () => onSelectModule('CLINICAL') },
    { label: 'Generate Report', desc: 'Full Department Reports', icon: BarChart3, onClick: () => onOpenDetail({ detailType: 'VIEW_REPORTS', moduleKey: activeModule, recordId: 'live' }) },
    { label: 'Clock In / Out', desc: 'GPS & Live Camera', icon: ShieldCheck, onClick: () => onOpenAttendance?.() },
    { label: 'View Activity Log', desc: 'Live Hospital Audit Trail', icon: ClipboardList, onClick: () => onOpenDetail({ detailType: 'VIEW_HISTORY', moduleKey: activeModule, recordId: 'audit-trail' }) },
    { label: 'All Tabs & Help', desc: 'Departments & Directions', icon: HelpCircle, onClick: () => onOpenAllTabs?.() }
  ];

  const todayDateObj = new Date();
  const statusRows = [
    { label: 'Database (PostgreSQL)', icon: Database, ok: connState?.layers?.database === 'ONLINE', value: connState?.layers?.database || 'ONLINE' },
    { label: 'Hospital API Server', icon: Server, ok: connState?.layers?.backend === 'ONLINE', value: connState?.layers?.backend || 'ONLINE' },
    { label: 'Central Engine (RCCE)', icon: Activity, ok: connState?.layers?.centralEngine === 'ONLINE', value: connState?.layers?.centralEngine || 'ONLINE' },
    { label: 'Offline Sync Queue', icon: Wifi, ok: true, value: `${offlineState?.pendingCount || 0} Pending` }
  ];

  const scheduleEvents = [
    { dot: '#C29B4F', time: '08:00 AM - 04:00 PM', title: `OPD Clinics (${globalStats.opdToday ?? 0} visits today)` },
    { dot: '#38bdf8', time: 'Morning / Afternoon', title: `Operating Rooms (${globalStats.surgeries ?? 0} scheduled)` },
    { dot: '#10b981', time: '24/7 Active', title: `Wards & Beds (${globalStats.occupiedBeds ?? 0}/${globalStats.totalBeds ?? 0} occupied)` }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Blueprint Row 2: Analytics Overview | Quick Actions | System Status */}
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
                background: '#091830',
                color: '#E7CF88',
                border: '1px solid #C29B4F',
                borderRadius: '6px'
              }}
            >
              <option value="TODAY">Today Live</option>
              <option value="7D">Last 7 Days</option>
              <option value="30D">Last 30 Days</option>
            </select>
          </div>
          <div className="gbs-blueprint-card-body">
            <svg viewBox="0 0 430 165" style={{ width: '100%', height: 'auto', overflow: 'visible' }} role="img" aria-label="Hospital Live Operations Overview Chart">
              {[30, 68, 106, 140].map((y) => (
                <line key={y} x1="20" y1={y} x2="415" y2={y} stroke={isLightMode ? 'rgba(9,24,48,0.12)' : 'rgba(186,164,121,0.22)'} strokeWidth="1" />
              ))}
              <polyline fill="none" stroke={isLightMode ? '#091830' : '#BAA479'} strokeWidth="2.5" strokeDasharray="4 3" points={prevPoints} />
              <polyline fill="none" stroke="#C29B4F" strokeWidth="3" points={currentPoints} />
              {chartSeries.map((d, i) => {
                const x = 30 + i * 74;
                const cy = 140 - Math.round((d.value / maxVal) * 110);
                return (
                  <g key={d.label}>
                    <circle cx={x} cy={cy} r="4.5" fill={isLightMode ? '#C29B4F' : '#E7CF88'} stroke="#091830" strokeWidth="1.5" />
                    <text x={x} y="158" textAnchor="middle" fill={isLightMode ? '#1B1A1B' : '#E7CF88'} fontSize="9.5" fontWeight="700">
                      {d.label}
                    </text>
                  </g>
                );
              })}
            </svg>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 'auto' }}>
              <span>Live Count: {periodWindow} Window</span>
              <span>Patients: {globalStats.totalPatients ?? 0} • Bills: {globalStats.totalInvoices ?? 0}</span>
            </div>
          </div>
        </div>

        {/* 2. Quick Actions 6-Tile Grid */}
        <div className="gbs-blueprint-card">
          <div className="gbs-blueprint-card-header">
            <h3>
              <FileSpreadsheet size={16} /> {t('bp.quickActions', 'Quick Actions')}
            </h3>
            <span style={{ fontSize: '0.72rem', color: '#BAA479' }}>One-click tasks</span>
          </div>
          <div className="gbs-blueprint-card-body">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
              {quickActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.label}
                    type="button"
                    onClick={act.onClick}
                    className="glass-panel-subtle"
                    style={{
                      padding: '10px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      gap: '4px',
                      cursor: 'pointer',
                      textAlign: 'left',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-main)'
                    }}
                  >
                    <Icon size={16} style={{ color: 'var(--text-gold)' }} />
                    <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>{act.label}</div>
                    <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>{act.desc}</div>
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
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#34D399' }}>
              {todayDateObj.toLocaleDateString(undefined, { day: '2-digit', month: 'short' })}
            </span>
          </div>
          <div className="gbs-blueprint-card-body">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {statusRows.map((row) => {
                const Icon = row.icon;
                return (
                  <div
                    key={row.label}
                    className="glass-panel-subtle"
                    style={{ padding: '7px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem' }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', color: 'var(--text-main)' }}>
                      <Icon size={13} style={{ color: 'var(--text-gold)' }} /> {row.label}
                    </span>
                    <span style={{ fontWeight: 700, color: row.ok ? 'var(--status-online)' : 'var(--status-warning)' }}>
                      {row.value}
                    </span>
                  </div>
                );
              })}
            </div>

            <div
              style={{
                marginTop: 'auto',
                padding: '9px 12px',
                borderRadius: '8px',
                background: isLightMode ? 'rgba(6, 95, 70, 0.1)' : 'rgba(16, 185, 129, 0.14)',
                border: '1px solid var(--status-online)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '0.76rem',
                color: 'var(--status-online)'
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
                <CheckCircle2 size={15} /> All Systems Secure
              </span>
              <span>Ready</span>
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
              style={{
                padding: '4px 10px',
                fontSize: '0.74rem',
                fontWeight: 700,
                borderRadius: '6px',
                background: 'rgba(194, 155, 79, 0.16)',
                border: '1px solid #C29B4F',
                color: '#E7CF88',
                cursor: 'pointer'
              }}
            >
              View All →
            </button>
          </div>
          <div className="gbs-blueprint-card-body">
            {recentAuditLogs.length === 0 ? (
              <div className="glass-panel-subtle" style={{ padding: '18px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                No recent activity recorded yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {recentAuditLogs.slice(0, 4).map((log) => (
                  <div key={log.id} className="glass-panel-subtle" style={{ padding: '8px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '0.78rem' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {log.action}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {log.description}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenDetail({ detailType: 'VIEW_DETAILS', moduleKey: log.module || 'AUDIT', recordId: log.id, title: log.action, recordData: log })}
                      className="btn-outline-gold"
                      style={{ padding: '3px 8px', fontSize: '0.7rem', flexShrink: 0 }}
                    >
                      Details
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
              style={{
                padding: '4px 10px',
                fontSize: '0.74rem',
                fontWeight: 700,
                borderRadius: '6px',
                background: 'rgba(194, 155, 79, 0.16)',
                border: '1px solid #C29B4F',
                color: '#E7CF88',
                cursor: 'pointer'
              }}
            >
              View Calendar →
            </button>
          </div>
          <div className="gbs-blueprint-card-body">
            <div style={{ display: 'grid', gridTemplateColumns: '92px 1fr', gap: '12px', alignItems: 'center' }}>
              <div className="glass-panel-subtle" style={{ padding: '12px 8px', textAlign: 'center', borderColor: 'var(--border-gold)' }}>
                <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                  {todayDateObj.toLocaleDateString(undefined, { weekday: 'short' })}
                </div>
                <div style={{ fontSize: '1.9rem', fontWeight: 900, color: 'var(--text-gold)', lineHeight: 1.1 }}>
                  {String(todayDateObj.getDate()).padStart(2, '0')}
                </div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  {todayDateObj.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {scheduleEvents.map((ev) => (
                  <div key={ev.title} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.76rem' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: ev.dot, marginTop: '5px', flexShrink: 0 }} />
                    <div>
                      <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>{ev.time}</div>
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
            <h3>
              <Bell size={16} /> Notifications ({recentNotifications.length})
            </h3>
            <button
              type="button"
              onClick={() => onOpenDetail({ detailType: 'VIEW_NOTIFICATIONS', moduleKey: 'OVERVIEW', recordId: 'all' })}
              style={{
                padding: '4px 10px',
                fontSize: '0.74rem',
                fontWeight: 700,
                borderRadius: '6px',
                background: 'rgba(194, 155, 79, 0.16)',
                border: '1px solid #C29B4F',
                color: '#E7CF88',
                cursor: 'pointer'
              }}
            >
              View All →
            </button>
          </div>
          <div className="gbs-blueprint-card-body">
            {recentNotifications.length === 0 ? (
              <div className="glass-panel-subtle" style={{ padding: '18px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                No new alerts right now.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {recentNotifications.slice(0, 4).map((n) => (
                  <div key={n.id} className="glass-panel-subtle" style={{ padding: '8px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '0.78rem' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {n.title}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {n.message}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenDetail({ detailType: 'VIEW_DETAILS', moduleKey: 'NOTIFICATIONS', recordId: n.id, title: n.title, recordData: n })}
                      className="btn-outline-gold"
                      style={{ padding: '3px 8px', fontSize: '0.7rem', flexShrink: 0 }}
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
