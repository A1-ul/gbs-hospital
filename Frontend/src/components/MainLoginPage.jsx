import React, { useState, useEffect, useRef } from 'react';
import {
  Lock, Mail, AlertCircle, CheckCircle, Check, Zap, KeyRound,
  ArrowLeft, Globe, Languages, Sun, Moon, Contrast, Activity, Shield, Video,
  Download, Smartphone, RefreshCw, X, Building2, Eye, EyeOff, Handshake,
  TrendingUp, Headphones, UserPlus, LogIn
} from 'lucide-react';
import RolePresentationVoiceAssistant from './RolePresentationVoiceAssistant';
import UniversalOnboardingWizardModal from './UniversalOnboardingWizardModal';
import { api } from '../services/api.service';
import { connectionManager, CONNECTION_STATES } from '../services/connection.manager';
import { pwaInstaller } from '../services/pwa.install';
import { ROLES, ROLE_CATEGORIES } from './Header';
import { useLocale } from '../context/LocaleContext';
import { useTheme } from '../context/ThemeContext';

export default function MainLoginPage({
  onLoginSuccess,
  onOpenDeveloperPortal,
  facilityBranding,
  demoModeEnabled = false,
  initialRole = 'DOCTOR'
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
  const { themeMode, setThemeMode, themes } = useTheme();

  // Step 32 Developer Isolation: DEVELOPER is strictly excluded from visible Main Login roles
  const selectableRoles = ROLES.filter((r) => r.id !== 'DEVELOPER');
  const safeInitialRole =
    initialRole && initialRole !== 'DEVELOPER' && selectableRoles.some((r) => r.id === initialRole)
      ? initialRole
      : 'DOCTOR';

  const [mode, setMode] = useState('signin'); // signin | signup | forgot
  const [selectedRole, setSelectedRole] = useState(safeInitialRole);
  const [roleCategory, setRoleCategory] = useState('ALL');
  const [email, setEmail] = useState(() => {
    try {
      return (typeof window !== 'undefined' && localStorage.getItem('gbs_remembered_email')) || '';
    } catch (_e) {
      return '';
    }
  });
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return Boolean(typeof window !== 'undefined' && localStorage.getItem('gbs_remembered_email'));
    } catch (_e) {
      return false;
    }
  });
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');

  // Forgot / Reset Password
  const [resetRequested, setResetRequested] = useState(false);
  const [resetTokenInput, setResetTokenInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [devResetHint, setDevResetHint] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [connState, setConnState] = useState(() => connectionManager.getState());
  const [pwaState, setPwaState] = useState(() => pwaInstaller.getState());
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [showOnboardingModal, setShowOnboardingModal] = useState(false);
  const [installNotice, setInstallNotice] = useState('');
  const [showWalkthroughGuide, setShowWalkthroughGuide] = useState(false);

  // Discreet Hidden Developer Entry on Main Login Page (zero public UI exposure)
  const logoTapRef = useRef({ count: 0, lastAt: 0 });

  useEffect(() => {
    const unsubConn = connectionManager.subscribe((next) => setConnState(next));
    const unsubPwa = pwaInstaller.subscribe((next) => setPwaState(next));
    connectionManager.start();
    pwaInstaller.init();
    return () => {
      if (typeof unsubConn === 'function') unsubConn();
      if (typeof unsubPwa === 'function') unsubPwa();
    };
  }, []);

  const handleInstallAppClick = async () => {
    setInstallNotice('');
    const result = await pwaInstaller.triggerInstall();
    if (result?.outcome === 'accepted') {
      setInstallNotice('GBS Hospital App installed cleanly on your device. Future upgrades sync automatically.');
    } else if (result?.outcome === 'already_installed') {
      setInstallNotice('GBS Hospital App is already installed and connected to automatic live upgrades.');
    } else if (result?.outcome === 'manual_guide') {
      setShowInstallGuide(true);
    }
  };

  // Discreet keyboard shortcut (Ctrl+Shift+Alt+D) on Main Login Page
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.ctrlKey && e.shiftKey && e.altKey && (e.key === 'D' || e.key === 'd')) {
        e.preventDefault();
        if (typeof onOpenDeveloperPortal === 'function') {
          onOpenDeveloperPortal();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onOpenDeveloperPortal]);

  const handleCrestHiddenAccess = () => {
    const now = Date.now();
    if (now - logoTapRef.current.lastAt > 2800) {
      logoTapRef.current.count = 1;
    } else {
      logoTapRef.current.count += 1;
    }
    logoTapRef.current.lastAt = now;

    if (logoTapRef.current.count >= 5) {
      logoTapRef.current.count = 0;
      if (typeof onOpenDeveloperPortal === 'function') {
        onOpenDeveloperPortal();
      }
    }
  };

  const currentRoleObj =
    selectableRoles.find((r) => r.id === selectedRole) || selectableRoles[0];
  const visibleCategoryRoles = selectableRoles.filter(
    (r) => roleCategory === 'ALL' || r.category === roleCategory
  );

  const rawBrandLogo = facilityBranding?.logoUrl;
  const officialLogoSrc =
    rawBrandLogo && !rawBrandLogo.includes('photo-1587351021759')
      ? rawBrandLogo
      : '/gbs-official-logo.png';
  const activeHospitalName =
    facilityBranding?.hospitalName || 'GBS Premier Specialist Teaching Hospital';
  const activeHospitalMotto =
    facilityBranding?.motto || facilityBranding?.facilityTagline || 'Smart Healthcare, Better Care.';

  const handleStartSupervisedDemo = async () => {
    if (!demoModeEnabled || selectedRole === 'DEVELOPER') return;
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const res = await api.startDemoSession(selectedRole);
      localStorage.setItem('gbs_token', res.token);
      localStorage.setItem('gbs_user', JSON.stringify(res.user));
      localStorage.setItem('gbs_role', res.user?.role || selectedRole);
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err.message || 'Supervised training session is not available.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      if (!resetRequested) {
        const res = await api.forgotPassword(email.trim());
        setResetRequested(true);
        setDevResetHint(res?.devVerificationToken || null);
        setSuccessMsg(
          res?.message ||
            'Password reset request recorded. Enter your recovery code below to set a new password.'
        );
      } else {
        if (newPasswordInput !== confirmNewPassword) {
          setError('New password and confirmation do not match.');
          setLoading(false);
          return;
        }
        const res = await api.resetPassword({
          email: email.trim(),
          resetToken: resetTokenInput.trim(),
          newPassword: newPasswordInput
        });
        setSuccessMsg(res?.message || 'Password updated successfully. You may now sign in.');
        setResetRequested(false);
        setResetTokenInput('');
        setNewPasswordInput('');
        setConfirmNewPassword('');
        setDevResetHint(null);
        setPassword('');
        setMode('signin');
      }
    } catch (err) {
      setError(err.message || 'Password recovery failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (mode === 'forgot') {
      return handleForgotSubmit(e);
    }

    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      if (mode === 'signup') {
        const res = await api.signup({
          email: email.trim(),
          password,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim(),
          role: selectedRole
        });
        const approvalNotice =
          selectedRole === 'ADMINISTRATOR'
            ? 'Institutional Administrator account submitted. Awaiting GBS Platform approval before activation.'
            : 'Registration submitted successfully. Awaiting Hospital Administrator approval before activation.';
        setSuccessMsg(res.message || approvalNotice);
        setPassword('');
      } else {
        const res = await api.login(email.trim(), password);
        if (res?.user?.role === 'DEVELOPER') {
          await api.logout().catch(() => {});
          localStorage.removeItem('gbs_token');
          localStorage.removeItem('gbs_user');
          setError('Authorized system engineering accounts must sign in through the unlisted security portal.');
          setLoading(false);
          return;
        }
        localStorage.setItem('gbs_token', res.token);
        localStorage.setItem('gbs_user', JSON.stringify(res.user));
        localStorage.setItem('gbs_role', res.user?.role || selectedRole);
        if (rememberMe) {
          localStorage.setItem('gbs_remembered_email', email.trim());
        } else {
          localStorage.removeItem('gbs_remembered_email');
        }
        onLoginSuccess(res.user);
      }
    } catch (err) {
      setError(err.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const liveConnStatus = connState?.overallStatus || CONNECTION_STATES.CHECKING;
  const connColor =
    liveConnStatus === CONNECTION_STATES.ONLINE
      ? '#34d399'
      : liveConnStatus === CONNECTION_STATES.CHECKING
        ? '#38bdf8'
        : liveConnStatus === CONNECTION_STATES.DEGRADED
          ? '#fbbf24'
          : '#f87171';
  const connLabel =
    liveConnStatus === CONNECTION_STATES.ONLINE
      ? 'System Online'
      : liveConnStatus === CONNECTION_STATES.CHECKING
        ? 'Connecting...'
        : liveConnStatus === CONNECTION_STATES.DEGRADED
          ? 'Reconnecting'
          : 'Offline';

  const isSignUp = mode === 'signup';
  const isForgot = mode === 'forgot';
  const isLightTheme = themeMode === 'light';
  const authCardBg = isLightTheme ? '#F7F5EF' : '#091830';
  const authInputBg = isLightTheme ? '#FFFFFF' : '#091830';
  const authInputText = isLightTheme ? '#1B1A1B' : '#F7F5EF';
  const authHeadingColor = isLightTheme ? '#091830' : '#E7CF88';
  const authLabelColor = isLightTheme ? '#745418' : '#E7CF88';
  const authMutedColor = isLightTheme ? '#333B48' : '#D8D2C5';
  const authSubBg = isLightTheme ? '#FFFFFF' : 'rgba(9, 24, 48, 0.9)';

  return (
    <div
      data-role={selectedRole}
      style={{
        minHeight: '100vh',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: '#091830',
        color: '#F7F5EF',
        overflowX: 'hidden'
      }}
    >
      {/* Clear Real-Life Hospital & Selected Role Full-Page Background */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          overflow: 'hidden',
          pointerEvents: 'none'
        }}
      >
        <img
          key={currentRoleObj.loginBg || '/assets/images/hospital_hero_exterior.jpg'}
          src={currentRoleObj.loginBg || '/assets/images/hospital_hero_exterior.jpg'}
          alt={`${currentRoleObj.dept || 'Hospital'} Real-Life View`}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: 0.44,
            transition: 'opacity 0.35s ease'
          }}
          onError={(e) => {
            e.target.src = '/assets/images/hospital_hero_exterior.jpg';
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(135deg, rgba(9, 24, 48, 0.90) 0%, rgba(9, 24, 48, 0.72) 50%, rgba(9, 24, 48, 0.93) 100%)'
          }}
        />
      </div>

      {/* Top Official Brand & Accessibility Control Bar */}
      <header
        style={{
          position: 'relative',
          zIndex: 5,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          padding: '14px 24px',
          background: 'rgba(9, 24, 48, 0.92)',
          borderBottom: '1px solid rgba(194, 155, 79, 0.35)',
          backdropFilter: 'blur(10px)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {/* Official GBS Crest Logo — Discreet 5-tap hidden engineering access trigger (zero public text/tooltip) */}
          <button
            type="button"
            onClick={handleCrestHiddenAccess}
            aria-label="GBS Official Hospital Emblem"
            style={{
              width: '50px',
              height: '50px',
              minWidth: '50px',
              borderRadius: '10px',
              border: '1.5px solid #C29B4F',
              background: '#091830',
              padding: '3px',
              cursor: 'default',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.65)'
            }}
          >
            <img
              src="/gbs-official-logo.png"
              alt="GBS Official Company Logo"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                display: 'block',
                borderRadius: '6px'
              }}
            />
          </button>
          <div>
            <div
              style={{
                fontSize: '0.72rem',
                fontWeight: 800,
                color: '#E7CF88',
                letterSpacing: '0.09em',
                textTransform: 'uppercase'
              }}
            >
              GBS HOSPITAL MANAGEMENT SYSTEM
            </div>
            <div style={{ fontSize: '1.08rem', fontWeight: 800, color: '#FFFFFF' }}>
              {activeHospitalName}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#BAA479' }}>
              {activeHospitalMotto} • {activeCountry.flag} {activeCountry.name} ({activeCountry.currencyCode})
            </div>
          </div>
        </div>

        {/* Live Status, Language, Country & Theme Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => connectionManager.checkNow()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 10px',
              borderRadius: '999px',
              fontSize: '0.72rem',
              fontWeight: 700,
              background: '#091830',
              border: `1px solid ${connColor}`,
              color: connColor,
              cursor: 'pointer'
            }}
          >
            <Activity size={12} />
            {connLabel}
          </button>

          {/* Mandatory Cross-Device Install App Control on Main Login Page */}
          {pwaState.isInstalled ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '5px 10px',
                borderRadius: '999px',
                fontSize: '0.72rem',
                fontWeight: 700,
                background: 'rgba(16, 185, 129, 0.16)',
                border: '1px solid rgba(52, 211, 153, 0.6)',
                color: '#34d399'
              }}
            >
              <CheckCircle size={12} /> App Installed
            </span>
          ) : (
            <button
              type="button"
              onClick={handleInstallAppClick}
              data-testid="install-app-btn"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '999px',
                fontSize: '0.74rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #C29B4F 0%, #E7CF88 100%)',
                border: '1px solid #E7CF88',
                color: '#091830',
                cursor: 'pointer',
                boxShadow: '0 2px 10px rgba(194, 155, 79, 0.35)'
              }}
            >
              <Download size={13} /> Install App
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowOnboardingModal(true)}
            className="btn-outline-gold"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '5px 11px',
              borderRadius: '999px',
              fontSize: '0.72rem',
              fontWeight: 700
            }}
          >
            <Building2 size={13} /> Register Organization
          </button>

          {pwaState.updateAvailable && (
            <button
              type="button"
              onClick={() => pwaInstaller.applyPendingUpgrade()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '5px 10px',
                borderRadius: '999px',
                fontSize: '0.72rem',
                fontWeight: 700,
                background: 'rgba(56, 189, 248, 0.18)',
                border: '1px solid #38bdf8',
                color: '#7dd3fc',
                cursor: 'pointer'
              }}
            >
              <RefreshCw size={12} /> Upgrade Ready — Tap to Refresh
            </button>
          )}

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.74rem', color: '#E7CF88' }}>
            <Languages size={14} />
            <select
              aria-label="Select interface language"
              value={languageCode}
              onChange={(e) => setLanguage(e.target.value)}
              style={{
                padding: '5px 8px',
                borderRadius: '6px',
                background: '#091830',
                border: '1px solid rgba(194, 155, 79, 0.55)',
                color: '#F7F5EF',
                fontSize: '0.74rem'
              }}
            >
              {languages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.nativeName}
                </option>
              ))}
            </select>
          </label>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.74rem', color: '#E7CF88' }}>
            <Globe size={14} />
            <select
              aria-label="Select hospital country"
              value={countryCode}
              onChange={(e) => setCountry(e.target.value)}
              style={{
                padding: '5px 8px',
                borderRadius: '6px',
                background: '#091830',
                border: '1px solid rgba(194, 155, 79, 0.55)',
                color: '#F7F5EF',
                fontSize: '0.74rem',
                maxWidth: '175px'
              }}
            >
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.name} ({c.currencyCode})
                </option>
              ))}
            </select>
          </label>

          <div style={{ display: 'inline-flex', gap: '4px', background: '#091830', padding: '3px', borderRadius: '7px', border: '1px solid rgba(194, 155, 79, 0.5)' }}>
            {(themes || [{ id: 'dark', label: 'Dark' }, { id: 'light', label: 'Light' }, { id: 'high-contrast', label: 'Contrast' }]).map((tm) => {
              const active = themeMode === tm.id;
              return (
                <button
                  key={tm.id}
                  type="button"
                  onClick={() => setThemeMode(tm.id)}
                  aria-label={`Switch display mode to ${tm.label}`}
                  style={{
                    padding: '4px 8px',
                    borderRadius: '5px',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    background: active ? '#C29B4F' : 'transparent',
                    color: active ? '#091830' : '#E7CF88'
                  }}
                >
                  {tm.id === 'dark' && <Moon size={11} />}
                  {tm.id === 'light' && <Sun size={11} />}
                  {tm.id === 'high-contrast' && <Contrast size={11} />}
                  <span>{tm.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Centered Login & Role Showcase Stage */}
      <main
        style={{
          position: 'relative',
          zIndex: 4,
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '28px 20px'
        }}
      >
        <div
          className="glass-panel"
          style={{
            width: '100%',
            maxWidth: '1120px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
            borderRadius: '16px',
            overflow: 'hidden',
            border: '1.5px solid #C29B4F',
            boxShadow: '0 28px 70px rgba(0, 0, 0, 0.85), 0 0 36px rgba(194, 155, 79, 0.22)',
            background: 'rgba(9, 24, 48, 0.94)'
          }}
        >
          {/* Left Panel: Official GBS Brand Hero Showcase + 4 Blueprint Trust Pillars (Uses Actual System Official Logo) */}
          <div
            style={{
              position: 'relative',
              minHeight: '540px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              padding: '30px 28px',
              borderRight: '1px solid rgba(194, 155, 79, 0.28)',
              background: '#091830'
            }}
          >
            <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
              <img
                src={currentRoleObj.loginBg || '/assets/images/hospital_hero_exterior.jpg'}
                alt={currentRoleObj.dept || currentRoleObj.name}
                style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.62 }}
                onError={(e) => {
                  e.target.src = '/assets/images/hospital_hero_exterior.jpg';
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background:
                    'linear-gradient(to top, rgba(9, 24, 48, 0.96) 16%, rgba(9, 24, 48, 0.56) 54%, rgba(9, 24, 48, 0.88) 100%)'
                }}
              />
            </div>

            <div style={{ position: 'relative', zIndex: 2 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '16px' }}>
                <img
                  src={officialLogoSrc}
                  alt="GBS Official Hospital Emblem"
                  onError={(e) => { e.target.src = '/gbs-official-logo.png'; }}
                  style={{
                    width: '72px',
                    height: '72px',
                    borderRadius: '50%',
                    objectFit: 'contain',
                    border: '2px solid #E7CF88',
                    background: 'rgba(9, 24, 48, 0.92)',
                    padding: '4px',
                    boxShadow: '0 8px 22px rgba(0,0,0,0.65)'
                  }}
                />
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#E7CF88', letterSpacing: '0.09em', textTransform: 'uppercase' }}>
                    GBS HOSPITAL MANAGEMENT SYSTEM
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#D8D2C5', fontStyle: 'italic' }}>
                    {activeHospitalMotto}
                  </div>
                </div>
              </div>

              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#F7F5EF' }}>
                {t('login.welcomeTo', 'Welcome to')}
              </div>
              <h1
                className="header-3d"
                style={{ fontSize: '2.05rem', fontWeight: 900, margin: '4px 0 12px', color: '#E7CF88', lineHeight: 1.15 }}
              >
                {activeHospitalName}
              </h1>

              {/* 3 Blueprint Trust Badges */}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                {['Secure', 'Reliable', 'Innovative'].map((pill) => (
                  <span
                    key={pill}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 12px',
                      borderRadius: '999px',
                      background: 'rgba(194, 155, 79, 0.22)',
                      border: '1px solid #C29B4F',
                      color: '#F7F5EF',
                      fontSize: '0.74rem',
                      fontWeight: 700
                    }}
                  >
                    <Check size={12} style={{ color: '#E7CF88' }} /> {pill}
                  </span>
                ))}
              </div>

              <p style={{ fontSize: '0.9rem', color: '#F7F5EF', lineHeight: 1.5, maxWidth: '440px' }}>
                Your trusted partner in delivering world-class hospital care &amp; management solutions.
              </p>
            </div>

            <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '14px',
                  padding: '13px',
                  borderRadius: '12px',
                  background: 'rgba(9, 24, 48, 0.88)',
                  border: '1px solid rgba(194, 155, 79, 0.45)'
                }}
              >
                <div
                  style={{
                    width: '68px',
                    height: '68px',
                    borderRadius: '50%',
                    border: '2px solid #C29B4F',
                    overflow: 'hidden',
                    flexShrink: 0
                  }}
                >
                  <img
                    src={currentRoleObj.img}
                    alt={currentRoleObj.name}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    onError={(e) => {
                      e.target.src = '/assets/images/portrait_doctor.jpg';
                    }}
                  />
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#E7CF88', textTransform: 'uppercase' }}>
                    {currentRoleObj.dept || 'Authorized Hospital Portal'}
                  </div>
                  <div style={{ fontSize: '0.96rem', fontWeight: 700, color: '#FFFFFF', marginTop: '2px' }}>
                    {currentRoleObj.name}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#D6D3CB', marginTop: '2px' }}>
                    {currentRoleObj.desc}
                  </div>
                </div>
              </div>

              {/* 4 Blueprint Feature Pillars Bar */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                  gap: '8px',
                  padding: '10px',
                  borderRadius: '12px',
                  background: 'rgba(9, 24, 48, 0.9)',
                  border: '1px solid rgba(194, 155, 79, 0.42)',
                  textAlign: 'center',
                  fontSize: '0.7rem'
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', color: '#E7CF88' }}>
                  <Shield size={16} />
                  <strong style={{ color: '#FFFFFF' }}>Secure Access</strong>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', color: '#E7CF88' }}>
                  <Handshake size={16} />
                  <strong style={{ color: '#FFFFFF' }}>Trusted Partner</strong>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', color: '#E7CF88' }}>
                  <TrendingUp size={16} />
                  <strong style={{ color: '#FFFFFF' }}>High Performance</strong>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', color: '#E7CF88' }}>
                  <Headphones size={16} />
                  <strong style={{ color: '#FFFFFF' }}>24/7 Support</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Right Panel: Blueprint "Sign In to Your Account" Medallion Card */}
          <div style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '12px', background: authCardBg, color: authInputText }}>
            {/* Centered Official System Crest Medallion & Greeting */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={handleCrestHiddenAccess}
                aria-label="GBS System Emblem"
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '50%',
                  border: '2px solid #C29B4F',
                  background: '#091830',
                  padding: '4px',
                  cursor: 'default',
                  boxShadow: '0 6px 20px rgba(9, 24, 48, 0.38)'
                }}
              >
                <img
                  src={officialLogoSrc}
                  alt="GBS Official Hospital Emblem"
                  onError={(e) => { e.target.src = '/gbs-official-logo.png'; }}
                  style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: '50%' }}
                />
              </button>
              <h2 style={{ margin: '2px 0 0', fontSize: '1.28rem', fontWeight: 800, color: authHeadingColor }}>
                {isSignUp
                  ? 'Create Staff / Patient Account'
                  : isForgot
                    ? 'Reset Your Password'
                    : 'Sign In to Your Account'}
              </h2>
              <p style={{ margin: 0, fontSize: '0.76rem', color: authMutedColor }}>
                Select your role and enter your credentials to continue
              </p>
            </div>

            {/* Mode Tabs */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError(null);
                  setSuccessMsg(null);
                }}
                className={mode === 'signin' ? 'btn-gold' : 'btn-outline-gold'}
                style={{ flex: '1 1 100px', padding: '8px 10px', fontSize: '0.8rem', fontWeight: 700 }}
              >
                <LogIn size={13} /> {t('auth.signIn', 'Sign In')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                  setSuccessMsg(null);
                }}
                className={mode === 'signup' ? 'btn-gold' : 'btn-outline-gold'}
                style={{ flex: '1 1 120px', padding: '8px 10px', fontSize: '0.8rem', fontWeight: 700 }}
              >
                <UserPlus size={13} /> {t('auth.register', 'Create Account')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setError(null);
                  setSuccessMsg(null);
                }}
                className={mode === 'forgot' ? 'btn-gold' : 'btn-outline-gold'}
                style={{ flex: '1 1 100px', padding: '8px 10px', fontSize: '0.8rem', fontWeight: 700 }}
              >
                <KeyRound size={13} /> Reset Password
              </button>
            </div>

            {/* Role Dropdown + Visual Role Grid (DEVELOPER Strictly Excluded) */}
            {!isForgot && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: authLabelColor, marginBottom: '4px' }}>
                    Select Your Role *
                  </label>
                  <select
                    aria-label="Select Your Role"
                    value={selectedRole}
                    onChange={(e) => {
                      setSelectedRole(e.target.value);
                      setError(null);
                    }}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      background: authInputBg,
                      border: '1.5px solid #C29B4F',
                      color: authInputText,
                      fontSize: '0.86rem',
                      fontWeight: 600
                    }}
                  >
                    {selectableRoles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} — {r.dept}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: authLabelColor, textTransform: 'uppercase' }}>
                    Quick Role Picker ({selectableRoles.length} Portals)
                  </span>
                  <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                    {[
                      { id: 'ALL', short: 'All', icon: '⭐' },
                      { id: 'EXECUTIVE', short: 'Leadership', icon: '🏛️' },
                      { id: 'PHYSICIANS', short: 'Doctors', icon: '🩺' },
                      { id: 'NURSING_DIAGNOSTICS', short: 'Nursing & Lab', icon: '🏥' },
                      { id: 'OPERATIONS', short: 'Operations', icon: '📋' }
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setRoleCategory(cat.id)}
                        style={{
                          padding: '2px 8px',
                          borderRadius: '10px',
                          fontSize: '0.65rem',
                          fontWeight: roleCategory === cat.id ? 700 : 600,
                          border: roleCategory === cat.id ? '1px solid #C29B4F' : '1px solid rgba(194,155,79,0.45)',
                          background: roleCategory === cat.id ? '#091830' : authInputBg,
                          color: roleCategory === cat.id ? '#E7CF88' : authHeadingColor,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {cat.icon} {cat.short}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(128px, 1fr))',
                    gap: '6px',
                    maxHeight: '112px',
                    overflowY: 'auto',
                    padding: '4px',
                    borderRadius: '8px',
                    background: authSubBg,
                    border: '1px solid rgba(194, 155, 79, 0.38)'
                  }}
                >
                  {visibleCategoryRoles.map((r) => {
                    const isSelected = selectedRole === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setSelectedRole(r.id);
                          setError(null);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '7px',
                          padding: '5px 7px',
                          borderRadius: '7px',
                          border: isSelected ? '1.5px solid #C29B4F' : '1px solid rgba(194, 155, 79, 0.3)',
                          background: isSelected
                            ? (isLightTheme ? '#091830' : 'rgba(194, 155, 79, 0.24)')
                            : (isLightTheme ? '#F7F5EF' : '#091830'),
                          color: isSelected
                            ? (isLightTheme ? '#E7CF88' : '#FFFFFF')
                            : (isLightTheme ? '#1B1A1B' : '#F7F5EF'),
                          cursor: 'pointer',
                          textAlign: 'left',
                          fontSize: '0.71rem',
                          fontWeight: isSelected ? 700 : 500
                        }}
                      >
                        <img
                          src={r.img}
                          alt={r.name}
                          style={{
                            width: '22px',
                            height: '22px',
                            borderRadius: '50%',
                            objectFit: 'cover',
                            border: isSelected ? '1.5px solid #E7CF88' : '1px solid rgba(194, 155, 79, 0.45)',
                            flexShrink: 0
                          }}
                        />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {r.name}
                        </span>
                        {isSelected && <Check size={11} style={{ marginLeft: 'auto', color: '#E7CF88', flexShrink: 0 }} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Alerts */}
            {error && (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  background: isLightTheme ? '#FEF2F2' : '#091830',
                  border: '1.5px solid #B91C1C',
                  color: isLightTheme ? '#991B1B' : '#FCA5A5',
                  fontSize: '0.8rem'
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  background: isLightTheme ? '#ECFDF5' : '#091830',
                  border: '1.5px solid #047857',
                  color: isLightTheme ? '#065F46' : '#6EE7B7',
                  fontSize: '0.8rem'
                }}
              >
                <CheckCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {isSignUp && (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <input
                      type="text"
                      required
                      placeholder="First Name *"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '8px',
                        background: authInputBg,
                        border: '1.5px solid #C29B4F',
                        color: authInputText,
                        fontSize: '0.86rem'
                      }}
                    />
                    <input
                      type="text"
                      required
                      placeholder="Last Name *"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '8px',
                        background: authInputBg,
                        border: '1.5px solid #C29B4F',
                        color: authInputText,
                        fontSize: '0.86rem'
                      }}
                    />
                  </div>
                  <input
                    type="tel"
                    placeholder={`Phone Number (${activeCountry.dialCode}...)`}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: authInputBg,
                      border: '1.5px solid #C29B4F',
                      color: authInputText,
                      fontSize: '0.86rem'
                    }}
                  />
                </>
              )}

              <div style={{ position: 'relative' }}>
                <Mail
                  size={15}
                  style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: authLabelColor }}
                />
                <input
                  type="email"
                  required
                  autoComplete="username"
                  placeholder="Username or Email Address *"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px 10px 36px',
                    borderRadius: '8px',
                    background: authInputBg,
                    border: '1.5px solid #C29B4F',
                    color: authInputText,
                    fontSize: '0.88rem'
                  }}
                />
              </div>

              {!isForgot && (
                <div style={{ position: 'relative' }}>
                  <Lock
                    size={15}
                    style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: authLabelColor }}
                  />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={isSignUp ? 8 : 1}
                    autoComplete={isSignUp ? 'new-password' : 'current-password'}
                    placeholder={isSignUp ? 'Create Password (min 8 characters) *' : 'Password *'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 38px 10px 36px',
                      borderRadius: '8px',
                      background: authInputBg,
                      border: '1.5px solid #C29B4F',
                      color: authInputText,
                      fontSize: '0.88rem'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    style={{
                      position: 'absolute',
                      right: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'transparent',
                      border: 'none',
                      color: authLabelColor,
                      cursor: 'pointer',
                      padding: '2px'
                    }}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              )}

              {!isSignUp && !isForgot && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', gap: '8px', flexWrap: 'wrap' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: authMutedColor, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                    />
                    <span style={{ whiteSpace: 'nowrap' }}>Remember Me</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError(null);
                      setSuccessMsg(null);
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: authHeadingColor,
                      cursor: 'pointer',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      textDecoration: 'underline'
                    }}
                  >
                    Forgot Password?
                  </button>
                </div>
              )}

              {isForgot && resetRequested && (
                <>
                  {devResetHint && (
                    <div style={{ fontSize: '0.75rem', padding: '8px 10px', borderRadius: '6px', background: 'rgba(194, 155, 79, 0.16)', border: '1px solid #C29B4F', color: authHeadingColor }}>
                      Non-production recovery code: <strong>{devResetHint}</strong>
                    </div>
                  )}
                  <input
                    type="text"
                    required
                    placeholder="Enter Recovery Code *"
                    value={resetTokenInput}
                    onChange={(e) => setResetTokenInput(e.target.value)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: authInputBg,
                      border: '1.5px solid #C29B4F',
                      color: authInputText,
                      fontSize: '0.86rem'
                    }}
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <input
                      type="password"
                      required
                      minLength={8}
                      placeholder="New Password *"
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '8px',
                        background: authInputBg,
                        border: '1.5px solid #C29B4F',
                        color: authInputText,
                        fontSize: '0.86rem'
                      }}
                    />
                    <input
                      type="password"
                      required
                      minLength={8}
                      placeholder="Confirm New Password *"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '8px',
                        background: authInputBg,
                        border: '1.5px solid #C29B4F',
                        color: authInputText,
                        fontSize: '0.86rem'
                      }}
                    />
                  </div>
                </>
              )}

              {isSignUp && (
                <div style={{ fontSize: '0.73rem', color: authHeadingColor, padding: '7px 10px', borderRadius: '6px', background: 'rgba(194, 155, 79, 0.16)', border: '1px solid #C29B4F' }}>
                  {selectedRole === 'ADMINISTRATOR'
                    ? 'Institutional Administrator accounts require GBS Platform approval prior to activation.'
                    : `Registering as ${currentRoleObj.name}. Hospital Administrator approval is required before login.`}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                style={{
                  width: '100%',
                  padding: '11px',
                  fontSize: '0.92rem',
                  fontWeight: 800,
                  marginTop: '2px',
                  borderRadius: '8px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  cursor: loading ? 'wait' : 'pointer',
                  background: isLightTheme
                    ? 'linear-gradient(135deg, #091830 0%, #0E2346 100%)'
                    : 'linear-gradient(135deg, #C29B4F 0%, #E7CF88 100%)',
                  color: isLightTheme ? '#E7CF88' : '#091830',
                  border: '1.5px solid #C29B4F',
                  boxShadow: '0 6px 18px rgba(9, 24, 48, 0.35)'
                }}
              >
                <LogIn size={16} />{' '}
                {loading
                  ? 'Verifying...'
                  : isSignUp
                    ? `Register for ${currentRoleObj.name} Role`
                    : isForgot
                      ? resetRequested
                        ? 'Confirm New Password'
                        : 'Send Password Recovery Code'
                      : `Login to ${currentRoleObj.name}`}
              </button>

              {isForgot && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setResetRequested(false);
                    setError(null);
                  }}
                  className="btn-outline-gold"
                  style={{ width: '100%', padding: '8px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                >
                  <ArrowLeft size={14} /> Back to Sign In
                </button>
              )}
            </form>

            {/* OR Divider + Create / Organization / Walkthrough */}
            {!isForgot && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: authLabelColor, fontSize: '0.7rem', fontWeight: 700 }}>
                <span style={{ flex: 1, height: '1px', background: 'rgba(194, 155, 79, 0.38)' }} />
                <span>OR</span>
                <span style={{ flex: 1, height: '1px', background: 'rgba(194, 155, 79, 0.38)' }} />
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  setMode(isSignUp ? 'signin' : 'signup');
                  setError(null);
                  setSuccessMsg(null);
                }}
                className="btn-outline-gold"
                style={{ padding: '8px 10px', fontSize: '0.76rem', fontWeight: 700, justifyContent: 'center' }}
              >
                <UserPlus size={14} /> {isSignUp ? 'Back to Sign In' : 'Create Account'}
              </button>
              <button
                type="button"
                onClick={() => setShowWalkthroughGuide(true)}
                className="btn-outline-gold"
                style={{ padding: '8px 10px', fontSize: '0.76rem', fontWeight: 700, justifyContent: 'center' }}
              >
                <Video size={14} /> Role &amp; Voice Guide
              </button>
            </div>

            {/* Supervised Interactive Training Demo Launcher */}
            {demoModeEnabled && !isForgot && (
              <div
                style={{
                  paddingTop: '10px',
                  borderTop: '1px solid rgba(194, 155, 79, 0.35)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}
              >
                <div style={{ fontSize: '0.72rem', color: authMutedColor, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Practice safely with the live-parity Training Demo:</span>
                  <span style={{ color: authLabelColor, fontWeight: 700 }}>10 Entries Trial</span>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleStartSupervisedDemo}
                  className="btn-outline-gold"
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px'
                  }}
                >
                  <Zap size={14} /> Launch Supervised Demo as {currentRoleObj.name}
                </button>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '0.72rem', color: authMutedColor, paddingTop: '2px' }}>
              <Shield size={13} style={{ color: isLightTheme ? '#047857' : '#34d399' }} />
              <span>Secure &amp; Trusted • Protected Healthcare Access</span>
            </div>
          </div>
        </div>
      </main>

      {/* Clean Blueprint Footer Strip */}
      <footer
        style={{
          position: 'relative',
          zIndex: 4,
          padding: '12px 24px 62px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          fontSize: '0.74rem',
          color: '#D8D2C5',
          background: 'rgba(9, 24, 48, 0.94)',
          borderTop: '2px solid #C29B4F'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Globe size={13} style={{ color: '#E7CF88' }} /> gbs-hospital-system.onrender.com
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Mail size={13} style={{ color: '#E7CF88' }} /> support@gbshospital.com
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Headphones size={13} style={{ color: '#E7CF88' }} /> 24/7 Support
          </span>
        </div>
        <div style={{ fontWeight: 800, color: '#E7CF88' }}>
          Build a Smarter Future Together • {activeLanguage.nativeName}
        </div>
      </footer>
      {/* Interactive Role Presentational Walkthrough & AI Voice Assistant */}
      <RolePresentationVoiceAssistant
        isOpen={showWalkthroughGuide}
        onClose={() => setShowWalkthroughGuide(false)}
        currentRole={selectedRole}
        isDeveloperAuthenticated={false}
        facilityBranding={facilityBranding}
        isDemoSession={demoModeEnabled}
      />

      {/* Live Install Confirmation Toast */}
      {installNotice && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '18px',
            right: '18px',
            zIndex: 60,
            maxWidth: '380px',
            padding: '12px 16px',
            borderRadius: '10px',
            background: '#091830',
            border: '1.5px solid #C29B4F',
            color: '#F7F5EF',
            fontSize: '0.8rem',
            boxShadow: '0 10px 30px rgba(0,0,0,0.65)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}
        >
          <CheckCircle size={16} style={{ color: '#34d399', flexShrink: 0 }} />
          <span>{installNotice}</span>
          <button
            type="button"
            aria-label="Close notice"
            onClick={() => setInstallNotice('')}
            style={{ background: 'transparent', border: 'none', color: '#E7CF88', cursor: 'pointer', padding: '2px' }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Cross-Device Install App Guide Modal (iOS Safari / Desktop / Android) */}
      {showInstallGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install GBS Hospital App"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 70,
            background: 'rgba(9, 24, 48, 0.92)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '460px',
              background: '#091830',
              border: '1.5px solid #C29B4F',
              borderRadius: '14px',
              padding: '22px',
              color: '#F7F5EF',
              boxShadow: '0 20px 60px rgba(0,0,0,0.75)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Smartphone size={18} style={{ color: '#E7CF88' }} />
                <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#E7CF88' }}>Install GBS Hospital App</h3>
              </div>
              <button
                type="button"
                aria-label="Close install guide"
                onClick={() => setShowInstallGuide(false)}
                style={{ background: 'transparent', border: 'none', color: '#E7CF88', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: '0.82rem', color: '#BAA479', lineHeight: 1.5 }}>
              Install the full GBS Hospital Management System directly on your phone, tablet, or computer. It stays connected to live hospital records and upgrades automatically whenever new versions are published.
            </p>
            <div style={{ background: '#091830', border: '1px solid rgba(194, 155, 79, 0.45)', borderRadius: '10px', padding: '14px', fontSize: '0.8rem', lineHeight: 1.65 }}>
              {pwaState.platform === 'ios' ? (
                <>
                  <strong style={{ color: '#E7CF88' }}>On iPhone / iPad (Safari):</strong>
                  <ol style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
                    <li>Tap the <strong>Share</strong> icon in Safari’s bottom toolbar.</li>
                    <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                    <li>Tap <strong>Add</strong> — GBS Hospital opens full-screen and updates automatically.</li>
                  </ol>
                </>
              ) : pwaState.platform === 'android' ? (
                <>
                  <strong style={{ color: '#E7CF88' }}>On Android (Chrome / Edge):</strong>
                  <ol style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
                    <li>Tap the browser menu (<strong>⋮</strong>) in the top-right corner.</li>
                    <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                    <li>Confirm <strong>Install</strong> — updates arrive automatically.</li>
                  </ol>
                </>
              ) : (
                <>
                  <strong style={{ color: '#E7CF88' }}>On Windows / macOS / Linux (Chrome / Edge):</strong>
                  <ol style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
                    <li>Click the <strong>Install</strong> icon on the right side of the browser address bar (or open Menu → <strong>Cast, save, and share → Install page as app</strong>).</li>
                    <li>Click <strong>Install</strong> to launch GBS Hospital as a standalone desktop app with automatic upgrades.</li>
                  </ol>
                </>
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '14px' }}>
              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                className="btn-gold"
                style={{ padding: '7px 16px', fontSize: '0.8rem', fontWeight: 700 }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      <UniversalOnboardingWizardModal
        open={showOnboardingModal}
        onClose={() => setShowOnboardingModal(false)}
      />
    </div>
  );
}
