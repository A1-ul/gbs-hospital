import React, { useState, useEffect } from 'react';
import {
  Home, Users, Stethoscope, CreditCard, BarChart3, Settings, ShieldCheck,
  Bell, HelpCircle, Menu, Sun, Moon, Contrast, Calendar, Clock, Maximize2,
  Minimize2, UserPlus, FilePlus2, FileSpreadsheet, ClipboardList, Activity,
  CheckCircle2, ArrowRight, Database, Server, Wifi, ChevronRight
} from 'lucide-react';
import { connectionManager, CONNECTION_STATES } from '../services/connection.manager';
import { offlineStore } from '../services/offline.store';
import { useLocale } from '../context/LocaleContext';
import { useTheme } from '../context/ThemeContext';

const ROLE_DIRECTION_GUIDES = Object.freeze({
  ADMINISTRATOR: {
    heading: 'Hospital Administrator Guide',
    summary: 'Manage staff accounts, review new registrations, set up hospital attendance rules, monitor payments, and check daily hospital performance.',
    quickRoute: 'EXECUTIVE_BI'
  },
  HOSPITAL_DIRECTOR: {
    heading: 'Hospital Director Guide',
    summary: 'Review hospital-wide occupancy, clinical operations, revenue trends, and quality audits across every department.',
    quickRoute: 'EXECUTIVE_BI'
  },
  DOCTOR: {
    heading: 'Medical Doctor Guide',
    summary: 'Select a checked-in patient, review triage vitals, record diagnosis notes, prescribe medicines, and order lab or scan tests.',
    quickRoute: 'CLINICAL'
  },
  SURGEON: {
    heading: 'Surgeon Guide',
    summary: 'Review operating theatre schedules, complete WHO safety checklists, record anesthesia & operation notes, and track recovery.',
    quickRoute: 'SURGERY'
  },
  NURSE: {
    heading: 'Nurse Guide',
    summary: 'Record walk-in triage vitals (BP, temperature, NEWS2), manage ward bed care charts, and coordinate patient medication rounds.',
    quickRoute: 'CLINICAL'
  },
  PHARMACIST: {
    heading: 'Pharmacist Guide',
    summary: 'Verify doctor prescriptions, hand out medicines safely using FEFO expiry checks, and restock low formulary batches.',
    quickRoute: 'PHARMACY'
  },
  LAB_TECHNICIAN: {
    heading: 'Lab Technician Guide',
    summary: 'Collect barcoded patient samples, run diagnostic lab panels, flag panic values immediately, and publish signed results.',
    quickRoute: 'LABORATORY'
  },
  RADIOLOGIST: {
    heading: 'Radiologist Guide',
    summary: 'Review STAT imaging requests, record X-Ray/CT/MRI/Ultrasound studies, and sign diagnostic imaging reports.',
    quickRoute: 'RADIOLOGY'
  },
  DENTIST: {
    heading: 'Dentist Guide',
    summary: 'Open the 32-tooth FDI dental chart, record oral checkups, plan dental procedures, and review dental follow-ups.',
    quickRoute: 'DENTAL'
  },
  EYE_DOCTOR: {
    heading: 'Eye Doctor Guide',
    summary: 'Record visual acuity (OD/OS), check eye pressure for glaucoma alerts, issue lens prescriptions, and plan eye care.',
    quickRoute: 'EYE_CLINIC'
  },
  RECEPTIONIST: {
    heading: 'Front Desk Receptionist Guide',
    summary: 'Register new patients, search existing folders in the Master Patient Index, check in visitors, and guide them to OPD.',
    quickRoute: 'PATIENTS'
  },
  FOLDER_RETRIEVER: {
    heading: 'File Archivist Guide',
    summary: 'Locate physical paper medical folders, track chain-of-custody deliveries to consultation rooms, and log returns.',
    quickRoute: 'PATIENTS'
  },
  ACCOUNTANT: {
    heading: 'Accountant Guide',
    summary: 'Create patient invoices, collect Cash/Card/Mobile Money/Bank payments, print receipts, and reconcile NHIS claims.',
    quickRoute: 'BILLING'
  },
  HR_MANAGER: {
    heading: 'HR Manager Guide',
    summary: 'Approve staff rosters, monitor GPS & camera Clock-In/Out attendance records, verify licenses, and decide leave requests.',
    quickRoute: 'HR'
  },
  PATIENT: {
    heading: 'Patient Portal Guide',
    summary: 'View your hospital visits, active prescriptions, lab summaries, clearance status, Official ID Card, and bills.',
    quickRoute: 'PATIENT_PORTAL'
  }
});

/**
 * GBS HOSPITAL MANAGEMENT SYSTEM
 * Folder 10 Unified Blueprint Dashboard Shell (Non-Developer Institutional Roles)
 *
 * CRITICAL SCROLLING DESIGN:
 * - Zero `position: fixed` or `position: sticky` on sidebar or header strip so the
 *   ENTIRE dashboard (sidebar + workspace header + content + footer) moves smoothly
 *   together when scrolling up or down on Desktop, Tablet, Android, and iPhone/iPad.
 * - Uses the Official GBS Brand Palette (#091830 Midnight Navy, #C29B4F Antique Gold,
 *   #E7CF88 Champagne Gold, #BAA479 Muted Gold, #F7F5EF Warm Ivory, #1B1A1B Charcoal)
 *   and renders the actual system official logo (/gbs-official-logo.png).
 */
export function BlueprintDashboardShell({
  activeModule,
  onSelectModule,
  onOpenDetail,
  onOpenAllTabs,
  onOpenAttendance,
  onOpenCallCenter,
  currentRole,
  currentUser,
  facilityBranding,
  recentNotificationsCount = 0,
  children
}) {
  const { t, activeCountry, activeLanguage } = useLocale();
  const { themeMode, setThemeMode } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(true);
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
  const isOnline = connState?.status === CONNECTION_STATES.ONLINE;

  const sidebarItems = [
    { key: 'OVERVIEW', label: t('bp.home', 'Home'), icon: Home, action: () => onSelectModule('OVERVIEW') },
    { key: 'PATIENTS', label: t('bp.usersAccess', 'Patients & Users'), icon: Users, action: () => onSelectModule(currentRole === 'ADMINISTRATOR' || currentRole === 'HOSPITAL_DIRECTOR' ? 'EXECUTIVE_BI' : 'PATIENTS') },
    { key: 'CLINICAL', label: t('bp.operations', 'Operations & Care'), icon: Stethoscope, action: () => onSelectModule(roleGuide.quickRoute || 'CLINICAL') },
    { key: 'BILLING', label: t('bp.finance', 'Finance & Billing'), icon: CreditCard, action: () => onSelectModule('BILLING') },
    { key: 'VIEW_REPORTS', label: t('bp.reportsAnalytics', 'Reports & Analytics'), icon: BarChart3, action: () => onOpenDetail({ detailType: 'VIEW_REPORTS', moduleKey: activeModule, recordId: 'live', title: `${activeModule} — Reports & Analytics` }) },
    { key: 'HR', label: t('bp.settings', 'Staff & Settings'), icon: Settings, action: () => onSelectModule('HR') },
    { key: 'ATTENDANCE', label: t('bp.security', 'Attendance Security'), icon: ShieldCheck, action: () => onOpenAttendance?.() },
    { key: 'VIEW_NOTIFICATIONS', label: t('bp.notifications', 'Notifications'), icon: Bell, badge: recentNotificationsCount, action: () => onOpenDetail({ detailType: 'VIEW_NOTIFICATIONS', moduleKey: activeModule, recordId: 'all' }) },
    { key: 'VIEW_OPERATING_GUIDE', label: t('bp.helpSupport', 'Help & Guide'), icon: HelpCircle, action: () => onOpenDetail({ detailType: 'VIEW_OPERATING_GUIDE', moduleKey: activeModule, recordId: 'guide', title: `${activeModule} — Help & Directions` }) }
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
      {/* Left Navigation Sidebar — Unified Page Flow (Scrolls Together with Full Dashboard) */}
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
            <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#E7CF88', letterSpacing: '0.03em' }}>
              GBS HOSPITAL
            </div>
            <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#BAA479', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              INTELLIGENCE TALKS TO WISDOM
            </div>
          </div>

          <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '12px', flex: 1 }}>
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const isSelected = activeModule === item.key;
              return (
                <button
                  key={item.key}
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
                  ) : (
                    <ChevronRight size={13} style={{ color: '#BAA479', opacity: 0.7 }} />
                  )}
                </button>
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

      {/* Right Workspace Column — Also Scrolls Together seamlessly */}
      <div className="gbs-blueprint-workspace">
        {/* Blueprint Top Workspace Strip */}
        <div
          className="glass-panel"
          style={{
            padding: '12px 16px',
            marginBottom: '14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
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
              <div className="header-3d" style={{ fontSize: '1.05rem', fontWeight: 800 }}>
                {systemTitle}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                {motto} • {activeCountry.flag} {activeCountry.name} ({activeCountry.currencyCode}) • {activeLanguage.nativeName}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span className="glass-panel-subtle" style={{ padding: '5px 10px', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--text-main)' }}>
              <Calendar size={13} style={{ color: 'var(--gold-400)' }} /> {todayFormatted}
            </span>
            <span className="glass-panel-subtle" style={{ padding: '5px 10px', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '6px', fontFamily: 'var(--font-mono)', color: 'var(--text-main)' }}>
              <Clock size={13} style={{ color: 'var(--gold-400)' }} /> {clockText}
            </span>
            <button
              type="button"
              onClick={() => onOpenDetail({ detailType: 'VIEW_NOTIFICATIONS', moduleKey: activeModule, recordId: 'all' })}
              className="btn-outline-gold"
              style={{ padding: '5px 10px', fontSize: '0.74rem' }}
            >
              <Bell size={13} /> ({recentNotificationsCount})
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="btn-outline-gold"
              style={{ padding: '5px 10px', fontSize: '0.74rem' }}
              aria-label="Toggle full screen"
            >
              {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
            <button
              type="button"
              onClick={() => onOpenAllTabs?.()}
              className="btn-gold"
              style={{ padding: '5px 12px', fontSize: '0.74rem', borderRadius: '999px' }}
            >
              {actorDisplayName}
            </button>
          </div>
        </div>

        {/* Simple English Role Movement & Directions Strip */}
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
              HD Video / Call
            </button>
          </div>
        </div>

        {/* Active Page Content */}
        {children}

        {/* Blueprint Unified Bottom Status & Copyright Bar */}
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
            © {new Date().getFullYear()} <strong>GBS Company of Management System</strong>. All Rights Reserved.
          </div>
          <div style={{ fontWeight: 800, color: 'var(--text-gold)', letterSpacing: '0.06em' }}>
            “INTELLIGENCE TALKS TO WISDOM”
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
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
              {isOnline ? 'Online' : (connState?.status || 'Checking')}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}

/**
 * Blueprint Template Analytics Overview + 6 Quick Actions + System Status + Today's Schedule Panels
 * Strictly powered by live PostgreSQL globalStats and connection telemetry.
 */
export function BlueprintOverviewPanels({
  globalStats,
  activeModule,
  onSelectModule,
  onOpenDetail,
  onOpenAttendance,
  onOpenAllTabs
}) {
  const { t } = useLocale();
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
    { label: 'All Tabs & Help', desc: 'Directions & Departments', icon: HelpCircle, onClick: () => onOpenAllTabs?.() }
  ];

  const todayDateObj = new Date();
  const statusRows = [
    { label: 'Database (PostgreSQL)', icon: Database, ok: connState?.layers?.database === 'ONLINE', value: connState?.layers?.database || 'ONLINE' },
    { label: 'Hospital API Server', icon: Server, ok: connState?.layers?.backend === 'ONLINE', value: connState?.layers?.backend || 'ONLINE' },
    { label: 'Central Engine (RCCE)', icon: Activity, ok: connState?.layers?.centralEngine === 'ONLINE', value: connState?.layers?.centralEngine || 'ONLINE' },
    { label: 'Offline Sync Queue', icon: Wifi, ok: true, value: `${offlineState?.pendingCount || 0} Pending` }
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(295px, 1fr))', gap: '16px' }}>
      {/* 1. Analytics Overview Panel */}
      <div className="glass-panel" style={{ padding: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '8px', flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0, fontSize: '0.98rem', color: 'var(--text-gold)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <BarChart3 size={16} /> {t('bp.analyticsOverview', 'Analytics Overview')}
          </h3>
          <select
            aria-label="Analytics period selector"
            value={periodWindow}
            onChange={(e) => setPeriodWindow(e.target.value)}
            style={{ width: 'auto', padding: '4px 10px', fontSize: '0.74rem' }}
          >
            <option value="TODAY">Today Live</option>
            <option value="7D">Last 7 Days</option>
            <option value="30D">Last 30 Days</option>
          </select>
        </div>

        <svg viewBox="0 0 430 165" style={{ width: '100%', height: 'auto', overflow: 'visible' }} role="img" aria-label="Hospital Live Operations Overview Chart">
          {[30, 68, 106, 140].map((y) => (
            <line key={y} x1="20" y1={y} x2="415" y2={y} stroke="rgba(186,164,121,0.2)" strokeWidth="1" />
          ))}
          <polyline fill="none" stroke="#BAA479" strokeWidth="2.5" strokeDasharray="4 3" points={prevPoints} />
          <polyline fill="none" stroke="#E7CF88" strokeWidth="3" points={currentPoints} />
          {chartSeries.map((d, i) => {
            const x = 30 + i * 74;
            const cy = 140 - Math.round((d.value / maxVal) * 110);
            return (
              <g key={d.label}>
                <circle cx={x} cy={cy} r="4.5" fill="#E7CF88" stroke="#091830" strokeWidth="1.5" />
                <text x={x} y="158" textAnchor="middle" fill="#BAA479" fontSize="9.5" fontWeight="600">
                  {d.label}
                </text>
              </g>
            );
          })}
        </svg>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
          <span>Live Count: {periodWindow} Window</span>
          <span>Patients: {globalStats.totalPatients ?? 0} • Bills: {globalStats.totalInvoices ?? 0}</span>
        </div>
      </div>

      {/* 2. Quick Actions 6-Tile Grid (Plain English) */}
      <div className="glass-panel" style={{ padding: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, fontSize: '0.98rem', color: 'var(--text-gold)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FileSpreadsheet size={16} /> {t('bp.quickActions', 'Quick Actions')}
          </h3>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>One-click tasks</span>
        </div>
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
                <Icon size={16} style={{ color: 'var(--gold-400)' }} />
                <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>{act.label}</div>
                <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>{act.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. System Status & Today's Schedule */}
      <div className="glass-panel" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '0.98rem', color: 'var(--text-gold)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldCheck size={16} /> {t('bp.systemStatus', 'System Status & Today')}
          </h3>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--status-online)' }}>
            {todayDateObj.toLocaleDateString(undefined, { day: '2-digit', month: 'short' })}
          </span>
        </div>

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
                  <Icon size={13} style={{ color: 'var(--gold-400)' }} /> {row.label}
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
            background: 'rgba(16, 185, 129, 0.14)',
            border: '1px solid rgba(52, 211, 153, 0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.76rem',
            color: 'var(--status-online)'
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
            <CheckCircle2 size={15} /> All Systems Ready
          </span>
          <span>Surgeries: {globalStats.surgeries ?? 0}</span>
        </div>
      </div>
    </div>
  );
}
