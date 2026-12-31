/**
 * GBS Hospital Management System — Frontend Automated Smoke & Blueprint Verification Suite
 * Runnable via `npm test` (Node built-in test runner, zero external mocks)
 * LOCATION: Frontend/tests/smoke.roles-and-dashboards.test.js
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, '..');
const SRC_DIR = path.join(FRONTEND_ROOT, 'src');
const PUBLIC_DIR = path.join(FRONTEND_ROOT, 'public');
const DIST_DIR = path.join(FRONTEND_ROOT, 'dist');

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

test('1. Header.jsx defines exact 16 Master Blueprint roles with zero SUPER_ADMIN', () => {
  const headerSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'Header.jsx'), 'utf8');
  const expectedRoles = [
    'ADMINISTRATOR', 'HOSPITAL_DIRECTOR', 'DEVELOPER', 'DOCTOR', 'SURGEON',
    'DENTIST', 'EYE_DOCTOR', 'RADIOLOGIST', 'NURSE', 'PHARMACIST',
    'LAB_TECHNICIAN', 'RECEPTIONIST', 'FOLDER_RETRIEVER', 'ACCOUNTANT',
    'HR_MANAGER', 'PATIENT'
  ];

  for (const role of expectedRoles) {
    assert.ok(headerSrc.includes(`id: '${role}'`), `Missing Blueprint role in Header.jsx: ${role}`);
  }
  assert.ok(!headerSrc.includes("id: 'SUPER_ADMIN'"), 'SUPER_ADMIN must remain retired');
});

test('2. App.jsx exposes hidden /developer-portal gate and RoleLoginModal excludes DEVELOPER', () => {
  const appSrc = fs.readFileSync(path.join(SRC_DIR, 'App.jsx'), 'utf8');
  const modalSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'RoleLoginModal.jsx'), 'utf8');
  const robotsTxt = fs.readFileSync(path.join(PUBLIC_DIR, 'robots.txt'), 'utf8');

  assert.ok(appSrc.includes('/developer-portal'), 'Hidden /developer-portal route must exist in App.jsx');
  assert.ok(modalSrc.includes("r.id !== 'DEVELOPER'"), 'Public RoleLoginModal must exclude DEVELOPER');
  assert.ok(robotsTxt.includes('Disallow: /developer-portal'), 'robots.txt must disallow /developer-portal');
  assert.ok(robotsTxt.includes('Disallow: /api/'), 'robots.txt must disallow /api/');
});

test('3. Every referenced real-life image exists (>5KB) in Frontend/public and compiled Frontend/dist', () => {
  const srcFiles = walkFiles(SRC_DIR).filter((f) => /\.(js|jsx|css)$/i.test(f));
  const refs = new Set();
  const re = /\/assets\/images\/([a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp|ico))/g;

  for (const f of srcFiles) {
    const content = fs.readFileSync(f, 'utf8');
    let m;
    while ((m = re.exec(content)) !== null) {
      refs.add(m[1]);
    }
  }

  assert.ok(refs.size >= 40, `Expected >= 40 real-life photographic assets, found ${refs.size}`);
  for (const img of refs) {
    const pubPath = path.join(PUBLIC_DIR, 'assets', 'images', img);
    const distPath = path.join(DIST_DIR, 'assets', 'images', img);
    assert.ok(fs.existsSync(pubPath), `Missing public image: ${img}`);
    assert.ok(fs.existsSync(distPath), `Missing dist image: ${img}`);
    assert.ok(fs.statSync(pubPath).size > 5000, `Public image too small/corrupt: ${img}`);
    assert.ok(fs.statSync(distPath).size > 5000, `Dist image too small/corrupt: ${img}`);
  }
});

test('4. Zero client credentials, zero localhost URLs, zero empty files, and zero Loan/Police contamination in Frontend/src', () => {
  const forbidden = [
    'ROLE_CREDENTIALS_MAP',
    'DevBootstrap123!',
    'Admin123',
    'Doctor123',
    'localhost:',
    '127.0.0.1',
    'Loan System',
    'Police System'
  ];

  const srcFiles = walkFiles(SRC_DIR).filter((f) => /\.(js|jsx|css|html)$/i.test(f));
  assert.ok(srcFiles.length >= 25, 'Frontend/src should contain active application modules');

  for (const f of srcFiles) {
    assert.ok(fs.statSync(f).size > 0, `Zero-byte file detected: ${f}`);
    const content = fs.readFileSync(f, 'utf8');
    for (const pat of forbidden) {
      assert.ok(!content.includes(pat), `Forbidden pattern "${pat}" found in ${f}`);
    }
  }
});

test('5. Compiled Vite production bundle exists in Frontend/dist with non-empty HTML, JS & CSS', () => {
  const indexHtml = path.join(DIST_DIR, 'index.html');
  assert.ok(fs.existsSync(indexHtml), 'Frontend/dist/index.html missing');
  assert.ok(fs.statSync(indexHtml).size > 300, 'Frontend/dist/index.html unexpectedly small');

  const distAssets = walkFiles(path.join(DIST_DIR, 'assets'));
  assert.ok(distAssets.some((f) => f.endsWith('.js') && fs.statSync(f).size > 50000), 'Compiled JS bundle missing');
  assert.ok(distAssets.some((f) => f.endsWith('.css') && fs.statSync(f).size > 2000), 'Compiled CSS bundle missing');
});

test('6. Zero browser hover tooltips (title= attributes) remain in Frontend/src UI components', () => {
  const jsxFiles = walkFiles(SRC_DIR).filter((f) => /\.jsx$/i.test(f));
  const offending = [];
  for (const f of jsxFiles) {
    const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (/(?<!\.)\btitle\s*=\s*["'{]/.test(line) && !/<iframe\b/i.test(line)) {
        offending.push(`${path.relative(SRC_DIR, f)}:${idx + 1}`);
      }
    });
  }
  assert.deepEqual(offending, [], `UI hover tooltips found: ${offending.join(', ')}`);
});

test('7. Global page navigation & async scroll restoration manager is wired (excluding Developer Dashboard)', () => {
  const navMgr = fs.readFileSync(path.join(SRC_DIR, 'services', 'navigation.manager.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(SRC_DIR, 'App.jsx'), 'utf8');
  const detailSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'UniversalDetailPage.jsx'), 'utf8');

  assert.ok(navMgr.includes("scrollRestoration = 'manual'"), 'Manual scrollRestoration required');
  assert.ok(navMgr.includes('isDeveloperRoute'), 'Developer Dashboard exclusion helper required');
  assert.ok(navMgr.includes('MutationObserver'), 'Async-aware scroll restoration required');
  assert.ok(appSrc.includes('handleNavigateBack'), 'Unified Back button handler required in App.jsx');
  assert.ok(appSrc.includes('restoreScrollSnapshot'), 'Scroll restoration required on popstate');
  assert.ok(!detailSrc.includes("window.scrollTo({ top: 0, behavior: 'smooth' })"), 'UniversalDetailPage must not override scroll restoration');
});

test('8. Multilingual 10-language engine (incl. Arabic RTL) & 50 international countries are wired end-to-end', () => {
  const translationsSrc = fs.readFileSync(path.join(SRC_DIR, 'i18n', 'translations.js'), 'utf8');
  const countriesSrc = fs.readFileSync(path.join(SRC_DIR, 'i18n', 'countries.js'), 'utf8');
  const localeCtxSrc = fs.readFileSync(path.join(SRC_DIR, 'context', 'LocaleContext.jsx'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(SRC_DIR, 'main.jsx'), 'utf8');
  const headerSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'Header.jsx'), 'utf8');
  const appSrc = fs.readFileSync(path.join(SRC_DIR, 'App.jsx'), 'utf8');
  const moduleViewsSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'ModuleViews.jsx'), 'utf8');

  for (const lang of ['en', 'fr', 'es', 'pt', 'ar', 'sw', 'tw', 'de', 'hi', 'zh']) {
    assert.ok(translationsSrc.includes(`code: '${lang}'`), `Missing supported language: ${lang}`);
  }
  assert.ok(translationsSrc.includes("dir: 'rtl'"), 'Arabic RTL direction metadata required');

  const countryMatches = countriesSrc.match(/\{\s*code:\s*'[A-Z]{2}'/g) || [];
  assert.ok(countryMatches.length >= 50, `Expected >= 50 international countries, found ${countryMatches.length}`);
  for (const region of ['Africa', 'Europe', 'Americas', 'Middle East', 'Asia-Pacific']) {
    assert.ok(countriesSrc.includes(`'${region}'`), `Missing global region: ${region}`);
  }

  assert.ok(localeCtxSrc.includes('document.documentElement.dir'), 'LocaleContext must sync HTML RTL/LTR direction');
  assert.ok(mainSrc.includes('LocaleProvider'), 'main.jsx must wrap App in LocaleProvider');
  assert.ok(headerSrc.includes('useLocale'), 'Header.jsx must expose live Language and Country switchers');
  assert.ok(appSrc.includes('useLocale'), 'App.jsx must consume LocaleContext translations');
  assert.ok(moduleViewsSrc.includes('INTERNATIONAL_COUNTRIES'), 'Tenant registration modal must offer international countries selector');
});

test('9. Organized All-Tabs Directory exposes all 25 hospital modules + gated Developer NOC + expandable Staff Role Grid', () => {
  const navModalSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'AllTabsNavigatorModal.jsx'), 'utf8');
  const appSrc = fs.readFileSync(path.join(SRC_DIR, 'App.jsx'), 'utf8');
  const headerSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'Header.jsx'), 'utf8');

  const requiredModules = [
    'PATIENTS', 'CLINICAL', 'WARDS', 'ICU', 'PHARMACY', 'SURGERY', 'DENTAL', 'EYE_CLINIC',
    'EMERGENCY', 'LABORATORY', 'RADIOLOGY', 'BLOOD_BANK', 'MORTUARY', 'BIOMEDICAL',
    'BILLING', 'NHIA_CLAIMS', 'PROCUREMENT', 'HR', 'QUALITY', 'EXECUTIVE_BI',
    'OPERATIONS_HUB', 'PATIENT_PORTAL', 'VOICE_AUTH', 'AI_SAFETY', 'TELEMEDICINE'
  ];

  for (const mod of requiredModules) {
    assert.ok(navModalSrc.includes(`key: '${mod}'`), `Missing module in AllTabsNavigatorModal: ${mod}`);
  }
  assert.ok(navModalSrc.includes('entry.devOnly && !isDeveloperAuthenticated'), 'Developer NOC must stay strictly gated inside AllTabsNavigatorModal');
  assert.ok(appSrc.includes('AllTabsNavigatorModal'), 'App.jsx must mount AllTabsNavigatorModal');
  assert.ok(headerSrc.includes('expandAllRolesGrid'), 'Header.jsx must provide Show All Roles Grid toggle so zero portals hide off-screen');
});

test('10. File 2 compliance: UniversalDetailPage i18n/No-Records empty state, 8-field Deployment Registry UI & Render-Only policy', () => {
  const udpSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'UniversalDetailPage.jsx'), 'utf8');
  const devPanelSrc = fs.readFileSync(path.join(SRC_DIR, 'modules', 'developer', 'DeveloperAdvancedOpsPanel.jsx'), 'utf8');

  assert.ok(udpSrc.includes('useLocale'), 'UniversalDetailPage must consume useLocale() for multilingual support');
  assert.ok(udpSrc.includes('No records available'), 'UniversalDetailPage must display standardized "No records available" empty state');
  assert.ok(udpSrc.includes('getInternationalProfile'), 'UniversalDetailPage must hydrate International Profile for Hospital & System Info');
  assert.ok(devPanelSrc.includes('getDeveloperDeploymentRegistry'), 'DeveloperAdvancedOpsPanel must render the live 8-field GBS Central Deployment Registry');

  // Render-only hosting check across Frontend/src
  const srcFiles = walkFiles(SRC_DIR).filter((f) => /\.(js|jsx|css)$/i.test(f));
  for (const f of srcFiles) {
    const content = fs.readFileSync(f, 'utf8');
    assert.ok(!/\b(vercel|netlify|railway)\b/i.test(content), `Non-Render hosting reference found in ${f}`);
  }
});

test('11. File 3 compliance: SystemFeedbackBrain code/requestId tracking & complete 8-tab RcceDeveloperConsole', () => {
  const brainSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'SystemFeedbackBrain.jsx'), 'utf8');
  const rcceSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'RcceDeveloperConsole.jsx'), 'utf8');

  assert.ok(brainSrc.includes('code: payload?.code'), 'SystemFeedbackBrain must preserve RCCE response code');
  assert.ok(brainSrc.includes('requestId: payload?.requestId'), 'SystemFeedbackBrain must preserve RCCE requestId');
  assert.ok(brainSrc.includes('useLocale'), 'SystemFeedbackBrain must support multilingual locale context');
  assert.ok(brainSrc.includes('No records available'), 'SystemFeedbackBrain must use standardized No records available empty state');

  for (const tabId of ['OVERVIEW', 'PRIVACY_GRANTS', 'PERMISSIONS', 'EVENTS', 'CATALOGUE', 'CONFIGS', 'ERRORS', 'AUDITS']) {
    assert.ok(rcceSrc.includes(`id: '${tabId}'`), `Missing RCCE Developer Console tab: ${tabId}`);
  }
  assert.ok(rcceSrc.includes('getRcceEvents'), 'RcceDeveloperConsole must load persisted System Events');
  assert.ok(rcceSrc.includes('getRcceCatalogue'), 'RcceDeveloperConsole must load Predefined Response Catalogue');
  assert.ok(rcceSrc.includes('updateRcceConfig'), 'RcceDeveloperConsole must allow saving authorized System Configurations');
  assert.ok(rcceSrc.includes('chainedLinksVerified'), 'RcceDeveloperConsole must display hardened SHA-256 chain link telemetry');
  assert.ok(rcceSrc.includes('No records available'), 'RcceDeveloperConsole must use standardized No records available empty states');
});

test('12. File 4 compliance: Connection Manager truthful 503 offline state, Header Retry & 8-card Developer Connection Diagnostics', () => {
  const connSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'connection.manager.js'), 'utf8');
  const headerSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'Header.jsx'), 'utf8');
  const devPanelSrc = fs.readFileSync(path.join(SRC_DIR, 'modules', 'developer', 'DeveloperAdvancedOpsPanel.jsx'), 'utf8');

  assert.ok(
    connSrc.includes('nextFailures >= offlineThreshold ? CONNECTION_STATES.OFFLINE : CONNECTION_STATES.DEGRADED'),
    'connection.manager.js must transition repeated 503 offline probes truthfully from DEGRADED to OFFLINE'
  );
  assert.ok(connSrc.includes('AbortController'), 'connection.manager.js must enforce request timeouts via AbortController');
  assert.ok(connSrc.includes('sanitizeConnectionReason'), 'connection.manager.js must sanitize failure reasons');
  assert.ok(headerSrc.includes('connectionManager.checkNow()'), 'Header.jsx must provide instant Retry action when degraded/offline');

  const requiredDevCards = [
    '1. Frontend Status',
    '2. Central Engine (GBS-RCCE)',
    '3. Database Status (PostgreSQL)',
    '4. API Response Time',
    '5. Last Successful Connection',
    '6. Last Failure Reason',
    '7. Server Uptime',
    '8. Recent Connection Errors',
  ];
  for (const label of requiredDevCards) {
    assert.ok(devPanelSrc.includes(label), `Missing Developer Connection Diagnostics card: ${label}`);
  }
});

test('13. File 5 compliance: Cross-browser page navigation, role-scoped history, filter persistence & Developer exclusion', () => {
  const navSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'navigation.manager.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(SRC_DIR, 'App.jsx'), 'utf8');
  const udpSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'UniversalDetailPage.jsx'), 'utf8');

  assert.ok(navSrc.includes('export function safeScrollTo'), 'navigation.manager.js must provide iOS/Safari-safe safeScrollTo');
  assert.ok(navSrc.includes('export function savePageViewState'), 'navigation.manager.js must persist per-page search/filter view state');
  assert.ok(navSrc.includes('export function saveRouteFallbackSnapshot'), 'navigation.manager.js must persist route fallback scroll snapshots');
  assert.ok(navSrc.includes("moduleKey === 'DEVELOPER_NOC' || moduleKey === 'DEVELOPER_PORTAL'"), 'Developer Dashboard must remain strictly excluded');

  assert.ok(appSrc.includes('VALID_MODULE_KEYS'), 'App.jsx must guard parseUrlRoute against invalid /module/... paths');
  assert.ok(appSrc.includes('setActiveModule(targetMod, { role: r })'), 'App.jsx must stamp destination role on dashboard switches');
  assert.ok(appSrc.includes('canRestoreRole'), 'App.jsx onPopState must enforce RBAC permissions when restoring role history');
  assert.ok(udpSrc.includes('savePageViewState') && udpSrc.includes('loadPageViewState'), 'UniversalDetailPage must restore filter & category state across navigation');
});

test('14. File 6 compliance: Developer infrastructure alerts, PostgreSQL cache/query/backup cards & scalability report', () => {
  const devPanelSrc = fs.readFileSync(path.join(SRC_DIR, 'modules', 'developer', 'DeveloperAdvancedOpsPanel.jsx'), 'utf8');
  const reportPath = path.resolve(SRC_DIR, '..', '..', 'documentation', 'DATABASE_POOL_AND_SCALABILITY_REPORT.md');

  assert.ok(devPanelSrc.includes('clusterHealth?.alerts?.activeAlerts'), 'DeveloperAdvancedOpsPanel must render live 80%/95% infrastructure threshold alerts');
  assert.ok(devPanelSrc.includes('cacheHitRatioPct'), 'DeveloperAdvancedOpsPanel must display PostgreSQL buffer cache hit ratio');
  assert.ok(devPanelSrc.includes('slowQueries'), 'DeveloperAdvancedOpsPanel must display live slow-query telemetry');
  assert.ok(devPanelSrc.includes('backupStatus'), 'DeveloperAdvancedOpsPanel must display backup snapshot status');
  assert.ok(devPanelSrc.includes('scalingRecommendation'), 'DeveloperAdvancedOpsPanel must display dynamic Render scaling recommendation');
  assert.ok(fs.existsSync(reportPath), 'documentation/DATABASE_POOL_AND_SCALABILITY_REPORT.md must exist');
});

test('15. File 7 compliance: Universal HTTP status handler (204/405/408/413/422/429/501-504), global ErrorBoundary & Portfolio Registry', () => {
  const apiSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'api.service.js'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(SRC_DIR, 'main.jsx'), 'utf8');
  const ebSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'ErrorBoundary.jsx'), 'utf8');
  const docPath = path.resolve(SRC_DIR, '..', '..', 'documentation', 'GBS_UNIVERSAL_RELIABILITY_AND_PORTFOLIO_REGISTRY.md');

  assert.ok(apiSrc.includes('export function getFriendlyHttpErrorTitle'), 'api.service.js must export getFriendlyHttpErrorTitle');
  assert.ok(apiSrc.includes('response.status === 204'), 'api.service.js must handle HTTP 204 No Content cleanly');
  for (const statusCode of ['case 405:', 'case 408:', 'case 409:', 'case 413:', 'case 422:', 'case 429:', 'case 501:', 'case 503:']) {
    assert.ok(apiSrc.includes(statusCode), `Missing universal HTTP status mapping in api.service.js: ${statusCode}`);
  }
  assert.ok(mainSrc.includes('<ErrorBoundary>'), 'main.jsx must wrap App in global ErrorBoundary');
  assert.ok(ebSrc.includes('getDerivedStateFromError') && ebSrc.includes('componentDidCatch'), 'ErrorBoundary must catch unhandled React exceptions safely');
  assert.ok(fs.existsSync(docPath), 'documentation/GBS_UNIVERSAL_RELIABILITY_AND_PORTFOLIO_REGISTRY.md must exist');
});

test('16. File 8 Phase 8.1 compliance: Official GBS lossless company logo, multi-res favicon/PWA icons & undistorted placement', () => {
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const icoMagic = Buffer.from([0x00, 0x00, 0x01, 0x00]);

  const officialPngs = ['gbs-official-logo.png', 'hospital-logo.png', 'logo.png'];
  for (const name of officialPngs) {
    const pubPath = path.join(PUBLIC_DIR, name);
    const distPath = path.join(DIST_DIR, name);
    assert.ok(fs.existsSync(pubPath), `Missing official logo PNG in public/: ${name}`);
    assert.ok(fs.existsSync(distPath), `Missing official logo PNG in dist/: ${name}`);
    const buf = fs.readFileSync(pubPath);
    assert.ok(buf.subarray(0, 8).equals(pngMagic), `${name} must be a genuine lossless PNG (not a JPEG renamed .png)`);
    assert.ok(buf.length > 1000000, `${name} must retain full high-resolution lossless quality (>1MB)`);
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    assert.strictEqual(width, 1024, `${name} width must be unmodified 1024px`);
    assert.strictEqual(height, 1024, `${name} height must be unmodified 1024px`);
  }

  for (const [iconName, expectedSize] of [
    ['favicon-32x32.png', 32],
    ['apple-touch-icon.png', 180],
    ['icon-192.png', 192],
    ['icon-512.png', 512],
  ]) {
    const p = path.join(PUBLIC_DIR, iconName);
    assert.ok(fs.existsSync(p), `Missing derived official icon in public/: ${iconName}`);
    assert.ok(fs.existsSync(path.join(DIST_DIR, iconName)), `Missing derived official icon in dist/: ${iconName}`);
    const buf = fs.readFileSync(p);
    assert.ok(buf.subarray(0, 8).equals(pngMagic), `${iconName} must be a genuine PNG`);
    assert.strictEqual(buf.readUInt32BE(16), expectedSize, `${iconName} width must be ${expectedSize}px`);
    assert.strictEqual(buf.readUInt32BE(20), expectedSize, `${iconName} height must be ${expectedSize}px`);
  }

  const icoBuf = fs.readFileSync(path.join(PUBLIC_DIR, 'favicon.ico'));
  assert.ok(icoBuf.subarray(0, 4).equals(icoMagic), 'favicon.ico must be a valid ICO container');

  const htmlSrc = fs.readFileSync(path.resolve(SRC_DIR, '..', 'index.html'), 'utf8');
  const manifestSrc = fs.readFileSync(path.join(PUBLIC_DIR, 'manifest.json'), 'utf8');
  const headerSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'Header.jsx'), 'utf8');
  const loginSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'RoleLoginModal.jsx'), 'utf8');
  const devGateSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'DeveloperPortalGate.jsx'), 'utf8');
  const ebSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'ErrorBoundary.jsx'), 'utf8');

  assert.ok(htmlSrc.includes('/favicon-32x32.png') && htmlSrc.includes('/gbs-official-logo.png') && htmlSrc.includes('/apple-touch-icon.png'), 'index.html must reference official GBS icons & favicon');
  assert.ok(manifestSrc.includes('/icon-192.png') && manifestSrc.includes('/icon-512.png') && manifestSrc.includes('#091830'), 'manifest.json must reference official GBS PWA icons & Navy theme');
  assert.ok(headerSrc.includes('/gbs-official-logo.png') && headerSrc.includes("objectFit: 'contain'"), 'Header.jsx must display official GBS logo without clipping');
  assert.ok(loginSrc.includes('/gbs-official-logo.png'), 'RoleLoginModal.jsx must display official GBS logo');
  assert.ok(devGateSrc.includes('/gbs-official-logo.png'), 'DeveloperPortalGate.jsx must display official GBS logo');
  assert.ok(ebSrc.includes('/gbs-official-logo.png'), 'ErrorBoundary.jsx must display official GBS logo');
});

test('17. File 8 Phase 8.3 compliance: All-Users Voice/Video Calling, Incoming Ringing & Live Multi-Camera WebRTC Rooms', () => {
  const webrtcSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'webrtc.service.js'), 'utf8');
  const apiSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'api.service.js'), 'utf8');
  const liveRoomSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'LiveMediaRoomModal.jsx'), 'utf8');
  const callHubSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'CallCenterModal.jsx'), 'utf8');
  const ringSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'IncomingCallBanner.jsx'), 'utf8');
  const headerSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'Header.jsx'), 'utf8');
  const appSrc = fs.readFileSync(path.join(SRC_DIR, 'App.jsx'), 'utf8');
  const opsSrc = fs.readFileSync(path.join(SRC_DIR, 'modules', 'operations', 'OperationsSuiteView.jsx'), 'utf8');
  const teleSrc = fs.readFileSync(path.join(SRC_DIR, 'modules', 'telemedicine', 'TelemedicineGisView.jsx'), 'utf8');

  assert.ok(webrtcSrc.includes('getUserMedia') && webrtcSrc.includes('getDisplayMedia') && webrtcSrc.includes('createWebRtcRoomClient'), 'webrtc.service.js must implement real browser getUserMedia, getDisplayMedia & multi-peer RTCPeerConnection');
  assert.ok(apiSrc.includes('/communications/directory') && apiSrc.includes('/communications/calls') && apiSrc.includes('/communications/conferences'), 'api.service.js must wire all communications endpoints');

  assert.ok(liveRoomSrc.includes('<video') && liveRoomSrc.includes('Live Self-View') && liveRoomSrc.includes('remotePeers.map'), 'LiveMediaRoomModal.jsx must render both live Self-View camera and remote participant live camera grid');
  assert.ok(callHubSrc.includes('Voice Call') && callHubSrc.includes('Video Call') && callHubSrc.includes('Start & Open Camera'), 'CallCenterModal.jsx must provide one-click Voice Call, Video Call & Camera Conference controls');
  assert.ok(ringSrc.includes('Answer Video') && ringSrc.includes('Voice Only') && ringSrc.includes('Decline'), 'IncomingCallBanner.jsx must provide Answer Video, Voice Only & Decline buttons');

  assert.ok(headerSrc.includes('gbs:call_event') && headerSrc.includes('gbs:webrtc_signal') && headerSrc.includes('onOpenCallCenter'), 'Header.jsx must forward calling/WebRTC SSE events and display the Voice & Video Calls launcher');
  assert.ok(appSrc.includes('<CallCenterModal') && appSrc.includes('<IncomingCallBanner') && appSrc.includes('<LiveMediaRoomModal'), 'App.jsx must render CallCenterModal, IncomingCallBanner & LiveMediaRoomModal globally');
  assert.ok(opsSrc.includes('joinCommunicationRoom') && opsSrc.includes('Join Camera'), 'OperationsSuiteView.jsx must launch the live multi-camera conference room');
  assert.ok(teleSrc.includes('acquireLocalMedia') && teleSrc.includes('<video') && !teleSrc.includes('HR: 74 bpm'), 'TelemedicineGisView.jsx must use real live browser camera instead of static placeholder image/vitals');
});

test('18. File 9 compliance: Zero native browser alert/confirm/prompt, zero dead handlers, 100% API route parity, 12-Phase Scorecard & Report', () => {
  const allSrcFiles = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(jsx?|tsx?)$/.test(entry.name)) allSrcFiles.push(full);
    }
  })(SRC_DIR);

  for (const filePath of allSrcFiles) {
    const text = fs.readFileSync(filePath, 'utf8');
    assert.ok(!/\b(?:window\.)?(?:alert|confirm|prompt)\s*\(/.test(text), `Native blocking browser popup forbidden in ${path.relative(SRC_DIR, filePath)}`);
    assert.ok(!/onClick=\{\s*\(\)\s*=>\s*\{\s*\}\s*\}/.test(text), `Dead empty onClick handler forbidden in ${path.relative(SRC_DIR, filePath)}`);
  }

  // Verify every API route prefix called by Frontend/src/services/api.service.js is mounted in Backend/src/routes/index.js
  const apiSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'api.service.js'), 'utf8');
  const backendIdxSrc = fs.readFileSync(path.resolve(SRC_DIR, '..', '..', 'Backend', 'src', 'routes', 'index.js'), 'utf8');
  const mounted = new Set([...backendIdxSrc.matchAll(/registerRoute\(\s*["'](\/[^"']+)["']/g)].map((m) => m[1]));
  mounted.add('/rcce');
  for (const m of apiSrc.matchAll(/request(?:Envelope)?\s*\(\s*[`'"](\/[^`'"?$]+)/g)) {
    const seg = '/' + m[1].replace(/^\/+/, '').split('/')[0];
    assert.ok(mounted.has(seg), `Frontend API prefix ${seg} is not mounted in Backend/src/routes/index.js`);
  }

  const devPanelSrc = fs.readFileSync(path.join(SRC_DIR, 'modules', 'developer', 'DeveloperAdvancedOpsPanel.jsx'), 'utf8');
  assert.ok(devPanelSrc.includes('getDeveloperWorkingSystemAudit') && devPanelSrc.includes('12-Phase Working-System Verification Scorecard'), 'DeveloperAdvancedOpsPanel must render live 12-Phase Working-System Scorecard');

  const reportPath = path.resolve(SRC_DIR, '..', '..', 'documentation', 'GBS_12_PHASE_WORKING_SYSTEM_VERIFICATION_REPORT.md');
  assert.ok(fs.existsSync(reportPath), 'documentation/GBS_12_PHASE_WORKING_SYSTEM_VERIFICATION_REPORT.md must exist');
});

test('19. File 10 compliance: Official GBS Brand Colour Standardisation, Light/Dark/High-Contrast/Text-Size Switcher, Hospital Membership ID Card & WCAG 2.2 AA Report', () => {
  const themeCss = fs.readFileSync(path.join(SRC_DIR, 'styles', 'theme.css'), 'utf8');
  const globalsCss = fs.readFileSync(path.join(SRC_DIR, 'styles', 'globals.css'), 'utf8');
  const themeCtx = fs.readFileSync(path.join(SRC_DIR, 'context', 'ThemeContext.jsx'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(SRC_DIR, 'main.jsx'), 'utf8');
  const appSrc = fs.readFileSync(path.join(SRC_DIR, 'App.jsx'), 'utf8');
  const headerSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'Header.jsx'), 'utf8');
  const apiSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'api.service.js'), 'utf8');
  const idCardModalSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'HospitalMembershipCardModal.jsx'), 'utf8');
  const moduleViewsSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'ModuleViews.jsx'), 'utf8');
  const patientPortalSrc = fs.readFileSync(path.join(SRC_DIR, 'modules', 'patient-portal', 'PatientPortalView.jsx'), 'utf8');

  // 1. Official 6 GBS Brand Colours locked
  for (const hex of ['#091830', '#C29B4F', '#E7CF88', '#BAA479', '#F7F5EF', '#1B1A1B']) {
    assert.ok(themeCss.includes(hex) && globalsCss.includes(hex) && themeCtx.includes(hex), `Missing official GBS brand colour ${hex}`);
  }

  // 2. Zero off-brand wine-red gradients anywhere in Frontend/src
  const allSrcFiles = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(css|jsx?|tsx?)$/.test(entry.name)) allSrcFiles.push(full);
    }
  })(SRC_DIR);
  for (const filePath of allSrcFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    assert.ok(
      !/(?:7f1d1d|450a0a|881337|4c0519|127\s*,\s*29\s*,\s*29)/i.test(content),
      `Legacy off-brand wine-red colour found in ${path.relative(SRC_DIR, filePath)}`
    );
  }

  // 3. ThemeProvider + data-role + Header Display & Accessibility Switcher wired
  assert.ok(mainSrc.includes('<ThemeProvider>'), 'main.jsx must wrap App inside ThemeProvider');
  assert.ok(appSrc.includes('data-role={currentRole}'), 'App.jsx must stamp data-role={currentRole} on root container');
  assert.ok(headerSrc.includes('useTheme') && headerSrc.includes('setThemeMode') && headerSrc.includes('setTextSize'), 'Header.jsx must expose Light/Dark/High-Contrast & Text-Size controls');

  // 4. Official Hospital Registration / Membership ID Card wired across Frontend & Backend
  assert.ok(apiSrc.includes('getPatientMembershipCard') && apiSrc.includes('getUserMembershipCard') && apiSrc.includes('getMyMembershipCard'), 'api.service.js must wire all 3 membership card endpoints');
  assert.ok(idCardModalSrc.includes('handlePrintCard') && idCardModalSrc.includes('handleDownloadPng') && idCardModalSrc.includes('VerificationMatrixSvg'), 'HospitalMembershipCardModal.jsx must render Front/Back card with Print, PNG Download & SVG Seal');
  assert.ok(appSrc.includes('<HospitalMembershipCardModal') && appSrc.includes('gbsOpenPatientMembershipCard') && appSrc.includes('gbsOpenUserMembershipCard') && appSrc.includes('gbsOpenMyMembershipCard'), 'App.jsx must host HospitalMembershipCardModal & global launchers');
  assert.ok(headerSrc.includes('My ID Card') && headerSrc.includes('gbsOpenUserMembershipCard'), 'Header.jsx must provide My ID Card & Staff Directory ID Card launchers');
  assert.ok(moduleViewsSrc.includes('Generate Registration ID Card') && moduleViewsSrc.includes('gbsOpenPatientMembershipCard'), 'ModuleViews.jsx PatientManagementView must provide Registration ID Card generation');
  assert.ok(patientPortalSrc.includes('My Hospital ID Card'), 'PatientPortalView.jsx must provide My Hospital ID Card launcher');

  const backendServicePath = path.resolve(SRC_DIR, '..', '..', 'Backend', 'src', 'modules', 'patients', 'services', 'membership-card.service.js');
  assert.ok(fs.existsSync(backendServicePath), 'Backend membership-card.service.js must exist');

  // 5. Published WCAG 2.2 AA Accessibility & Contrast Audit Report
  const auditReportPath = path.resolve(SRC_DIR, '..', '..', 'documentation', 'GBS_ACCESSIBILITY_CONTRAST_AUDIT_REPORT.md');
  assert.ok(fs.existsSync(auditReportPath), 'documentation/GBS_ACCESSIBILITY_CONTRAST_AUDIT_REPORT.md must exist');
  const auditReportText = fs.readFileSync(auditReportPath, 'utf8');
  assert.ok(auditReportText.includes('WCAG 2.2 AA') && auditReportText.includes('#091830') && auditReportText.includes('42 / 42'), 'Accessibility Contrast Audit Report must contain verified WCAG 2.2 AA results');
});

test('20. File 1 Gap Fix (Phase 1): Dedicated Real-Life Main Login Page with Hidden Developer Entry & Strict Approval Separation', () => {
  const mainLoginPath = path.join(SRC_DIR, 'components', 'MainLoginPage.jsx');
  assert.ok(fs.existsSync(mainLoginPath), 'Frontend/src/components/MainLoginPage.jsx must exist');
  const mainLoginSrc = fs.readFileSync(mainLoginPath, 'utf8');
  const appSrc = fs.readFileSync(path.join(SRC_DIR, 'App.jsx'), 'utf8');
  const headerSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'Header.jsx'), 'utf8');

  // 1. MainLoginPage renders real-life imagery, official GBS logo, excludes DEVELOPER from visible roles, and has discreet hidden Developer trigger
  assert.ok(mainLoginSrc.includes("r.id !== 'DEVELOPER'"), 'MainLoginPage must strictly exclude DEVELOPER from visible role selector');
  assert.ok(mainLoginSrc.includes('/gbs-official-logo.png'), 'MainLoginPage must render the official lossless GBS logo');
  assert.ok(mainLoginSrc.includes('handleCrestHiddenAccess') && mainLoginSrc.includes('onOpenDeveloperPortal'), 'MainLoginPage must wire discreet hidden Developer access trigger');
  assert.ok(mainLoginSrc.includes('handleStartSupervisedDemo'), 'MainLoginPage must offer Supervised Demo Mode entry');
  assert.ok(appSrc.includes('if (!currentUser)') && appSrc.includes('<MainLoginPage'), 'App.jsx must render MainLoginPage for unauthenticated sessions');

  // 2. Header.jsx reflects strict Developer vs Hospital Admin approval separation
  assert.ok(headerSrc.includes('Developer Approval Only') && headerSrc.includes('Hospital Admin Only'), 'Header.jsx must reflect strict Developer (Tenant Admins) vs Hospital Admin (Staff) approval separation');
});

test('21. File 1 Gap Fix (Phase 2): Complete Tenant Onboarding Form, Command Center & Tenant Analytics Center', () => {
  const apiSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'api.service.js'), 'utf8');
  const mvSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'ModuleViews.jsx'), 'utf8');

  for (const method of ['verifyTenantContact', 'resetTenantAdmin', 'resetTenantSubscription', 'getTenantUsage', 'getTenantAnalytics']) {
    assert.ok(apiSrc.includes(method), `api.service.js must wire ${method}`);
  }
  for (const field of ['Business License Number', 'Tax Identification Number (TIN)', 'Authorized Representative Information', 'Enterprise Tenant Analytics Center', 'Reset Admin', 'Reset Sub', 'Verify Contact']) {
    assert.ok(mvSrc.includes(field), `ModuleViews.jsx must include "${field}"`);
  }
});

test('22. File 1 Gap Fix (Phase 3): Real Migration Parsers for Excel (.xlsx/.xls), SQL Dumps & REST API Payloads', () => {
  const migViewSrc = fs.readFileSync(path.join(SRC_DIR, 'modules', 'migration', 'MigrationView.jsx'), 'utf8');
  const parserPath = path.resolve(SRC_DIR, '..', '..', 'Backend', 'src', 'modules', 'migration', 'helpers', 'migration-parsers.js');
  const parserSrc = fs.readFileSync(parserPath, 'utf8');

  assert.ok(migViewSrc.includes('.xlsx,.xls,.csv,.tsv,.json,.sql,.txt'), 'MigrationView must accept Excel, SQL, CSV, TSV, and JSON files');
  assert.ok(migViewSrc.includes('readAsDataURL'), 'MigrationView must read binary .xlsx workbooks via readAsDataURL');
  for (const fn of ['parseExcel', 'parseSqlDump', 'parseApiPayload', 'parseMigrationInput']) {
    assert.ok(parserSrc.includes(`function ${fn}`), `Backend migration-parsers.js must implement real ${fn}()`);
  }
});

test('23. File 1 Gap Fix (Phase 4): Interactive Role Presentational Walkthrough & AI Voice Assistant', () => {
  const voiceCompPath = path.join(SRC_DIR, 'components', 'RolePresentationVoiceAssistant.jsx');
  const dataPath = path.join(SRC_DIR, 'data', 'roleWalkthroughs.js');
  assert.ok(fs.existsSync(voiceCompPath), 'RolePresentationVoiceAssistant.jsx must exist');
  assert.ok(fs.existsSync(dataPath), 'roleWalkthroughs.js must exist');

  const voiceSrc = fs.readFileSync(voiceCompPath, 'utf8');
  const appSrc = fs.readFileSync(path.join(SRC_DIR, 'App.jsx'), 'utf8');
  const mainLoginSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'MainLoginPage.jsx'), 'utf8');

  assert.ok(voiceSrc.includes('speechSynthesis') && voiceSrc.includes('SpeechRecognition'), 'RolePresentationVoiceAssistant must wire Web Speech Synthesis and Voice Recognition');
  assert.ok(voiceSrc.includes('getVisibleRoleWalkthroughs(isDeveloperAuthenticated)'), 'RolePresentationVoiceAssistant must enforce strict Developer isolation');
  assert.ok(appSrc.includes('<RolePresentationVoiceAssistant') && appSrc.includes('Voice &amp; Video Guide'), 'App.jsx must mount RolePresentationVoiceAssistant & Voice & Video Guide launcher');
  assert.ok(mainLoginSrc.includes('<RolePresentationVoiceAssistant'), 'MainLoginPage.jsx must expose Role Walkthrough & AI Voice Guide for learners');
});

test('24. File 1 Gap Fix (Phase 5): Organized Production Server Startup Log & Zero-Byte File Hygiene', () => {
  const serverPath = path.resolve(SRC_DIR, '..', '..', 'Backend', 'src', 'server.js');
  const serverSrc = fs.readFileSync(serverPath, 'utf8');
  assert.ok(serverSrc.includes('function buildStartupBanner') && serverSrc.includes('getLanIpv4Addresses'), 'Backend server.js must render organized startup banner with LAN/Mobile URLs');
  assert.ok(serverSrc.includes('dbConnected') && serverSrc.includes('dbLatencyMs'), 'Backend server.js startup banner must display live verified DB status and latency');

  // Verify previously empty zero-byte env files are cleaned
  const repoRoot = path.resolve(SRC_DIR, '..', '..');
  for (const rel of ['Backend/.env.test', 'Frontend/.env', 'Frontend/.env.test']) {
    const p = path.join(repoRoot, rel);
    if (fs.existsSync(p)) {
      assert.ok(fs.statSync(p).size > 0, `Zero-byte env file should not exist: ${rel}`);
    }
  }
});

test('25. Folder 2 Gap Fix (Phase 2.1): Zero Hardcoded Sample Actor Names or Non-Zero Empty Fallbacks', () => {
  const mvSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'ModuleViews.jsx'), 'utf8');
  const udpSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'UniversalDetailPage.jsx'), 'utf8');

  assert.ok(mvSrc.includes('function getSignedInActorName'), 'ModuleViews.jsx must resolve actor identity from the signed-in session');
  for (const forbiddenSample of [
    'Storekeeper Boateng',
    'QA Inspector E. Mensah',
    'Prof. Kwame Asante',
    'Dr. Yaw Addo',
    'MRSA (Methicillin-Resistant Staphylococcus aureus)'
  ]) {
    assert.ok(!mvSrc.includes(forbiddenSample), `Hardcoded sample value still present in ModuleViews.jsx: ${forbiddenSample}`);
  }
  assert.ok(!udpSrc.includes('totalTenants ?? 1'), 'UniversalDetailPage.jsx must default empty totalTenants to 0, never 1');
});

test('26. Folder 3 (Phase 3.3): Geolocation-Restricted Live Camera Attendance Security UI, Zero Gallery Bypass & 18-Endpoint Parity', () => {
  const apiSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'api.service.js'), 'utf8');
  const panelPath = path.join(SRC_DIR, 'components', 'AttendanceSecurityPanel.jsx');
  const helperPath = path.join(SRC_DIR, 'utils', 'attendanceSecurity.helpers.js');
  const mvSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'ModuleViews.jsx'), 'utf8');
  const headerSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'Header.jsx'), 'utf8');
  const appSrc = fs.readFileSync(path.join(SRC_DIR, 'App.jsx'), 'utf8');

  assert.ok(fs.existsSync(panelPath), 'Frontend/src/components/AttendanceSecurityPanel.jsx must exist');
  assert.ok(fs.existsSync(helperPath), 'Frontend/src/utils/attendanceSecurity.helpers.js must exist');

  const panelSrc = fs.readFileSync(panelPath, 'utf8');

  // 1. All 18 Attendance Security API methods wired
  for (const method of [
    'getMyAttendanceSecurityStatus',
    'authorizeAttendanceCapture',
    'submitVerifiedClockIn',
    'submitVerifiedClockOut',
    'submitAttendanceException',
    'getMyAttendanceExceptions',
    'getAttendanceSecuritySummary',
    'getAttendanceLocations',
    'createAttendanceLocation',
    'updateAttendanceLocation',
    'getAttendancePolicy',
    'updateAttendancePolicy',
    'getAttendanceAssignments',
    'assignEmployeeAttendanceLocation',
    'removeAttendanceAssignment',
    'getAttendanceSecurityEvents',
    'getAttendanceVerifications',
    'getAttendanceExceptions',
    'reviewAttendanceException'
  ]) {
    assert.ok(apiSrc.includes(method), `api.service.js must wire ${method}`);
  }

  // 2. Strict camera lock, live GPS & getUserMedia, Option B re-check, privacy disclosure, and ZERO gallery file upload
  assert.ok(panelSrc.includes('isCameraCaptureUnlocked('), 'AttendanceSecurityPanel must enforce strict server captureToken lock');
  assert.ok(panelSrc.includes('navigator.geolocation.getCurrentPosition'), 'AttendanceSecurityPanel must request fresh browser GPS coordinates');
  assert.ok(panelSrc.includes('navigator.mediaDevices.getUserMedia'), 'AttendanceSecurityPanel must use live camera stream');
  assert.ok(!/type\s*=\s*["']file["']/i.test(panelSrc), 'AttendanceSecurityPanel must NEVER allow gallery file uploads');
  assert.ok(panelSrc.includes('Privacy &amp; Compliance Notice') || panelSrc.includes('Privacy & Compliance Notice'), 'AttendanceSecurityPanel must display clear privacy disclosure');
  assert.ok(panelSrc.includes('LIVE_GEOFENCE_CAMERA') && panelSrc.includes('formatVerificationMethodLabel'), 'AttendanceSecurityPanel must clearly distinguish LIVE_GEOFENCE_CAMERA vs ADMIN_OVERRIDE_EXCEPTION');
  assert.ok(panelSrc.includes('Capture My Current GPS Location'), 'Admin geofence manager must offer Capture My Current GPS Location');

  // 3. Integrated into existing HRManagementView + global Header / App launcher
  assert.ok(mvSrc.includes('<AttendanceSecurityPanel'), 'HRManagementView must embed AttendanceSecurityPanel');
  assert.ok(headerSrc.includes('onOpenAttendanceSecurity') && headerSrc.includes('Clock In / Out'), 'Header must expose 1-click Clock In / Out launcher');
  assert.ok(appSrc.includes('<AttendanceSecurityPanel') && appSrc.includes('showAttendanceModal'), 'App.jsx must mount AttendanceSecurityPanel modal');

  // 4. Published Folder 3 documentation
  const docPath = path.resolve(SRC_DIR, '..', '..', 'documentation', 'GBS_GEOLOCATION_CAMERA_ATTENDANCE_ENGINE.md');
  assert.ok(fs.existsSync(docPath), 'documentation/GBS_GEOLOCATION_CAMERA_ATTENDANCE_ENGINE.md must exist');
  const docText = fs.readFileSync(docPath, 'utf8');
  assert.ok(docText.includes('LIVE_GEOFENCE_CAMERA') && docText.includes('ADMIN_OVERRIDE_EXCEPTION') && docText.includes('Act 843'), 'Attendance Security documentation must cover verification methods and Act 843 compliance');
});

test('27. Phase 2 Full-System 10-Language i18n: All 15 module views wired with useLocale + lossless whole-DOM translator', () => {
  const catalogPath = path.join(SRC_DIR, 'i18n', 'phraseCatalog.js');
  const domPath = path.join(SRC_DIR, 'i18n', 'domTranslator.js');
  const localeCtx = fs.readFileSync(path.join(SRC_DIR, 'context', 'LocaleContext.jsx'), 'utf8');
  assert.ok(fs.existsSync(catalogPath), 'Frontend/src/i18n/phraseCatalog.js must exist');
  assert.ok(fs.existsSync(domPath), 'Frontend/src/i18n/domTranslator.js must exist');
  assert.ok(localeCtx.includes('applyDomTranslation') && localeCtx.includes('startDomTranslationObserver'), 'LocaleContext must run lossless whole-DOM translation');

  const modulesDir = path.join(SRC_DIR, 'modules');
  const modFiles = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith('.jsx')) modFiles.push(full);
    }
  };
  walk(modulesDir);
  assert.equal(modFiles.length, 15, `Expected 15 module dashboards, found ${modFiles.length}`);
  for (const mf of modFiles) {
    assert.ok(fs.readFileSync(mf, 'utf8').includes('useLocale'), `Missing useLocale in ${path.relative(SRC_DIR, mf)}`);
  }
});

test('28. Phase 3 Admin Onboarding-to-Current-Date Entries Ledger & Step 7 Drop-List-Only Role Counts', () => {
  const execView = fs.readFileSync(path.join(SRC_DIR, 'modules', 'executive', 'ExecutiveAdminBiView.jsx'), 'utf8');
  const apiSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'api.service.js'), 'utf8');
  assert.ok(apiSrc.includes('getAdminEntriesLedger') && apiSrc.includes('/admin/entries-ledger'), 'api.service.js must expose getAdminEntriesLedger -> /admin/entries-ledger');
  assert.ok(execView.includes('Complete System Entries Ledger (Day of Onboarding to Current Date)'), 'ExecutiveAdminBiView must render the onboarding-to-current-date entries ledger');
  assert.ok(execView.includes('handleToggleRoleCountsList') && execView.includes('Check Registered Users by Role'), 'ExecutiveAdminBiView must keep per-role counts behind explicit Step 7 drop-list button click');
  assert.ok(execView.includes('handleExportLedgerCsv'), 'ExecutiveAdminBiView must provide CSV export for Admin auditing');

  // Lock truthful MainLoginPage connectionManager.start() + overallStatus pill (no false Offline flash)
  const mainLoginSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'MainLoginPage.jsx'), 'utf8');
  assert.ok(mainLoginSrc.includes('connectionManager.start()'), 'MainLoginPage must start connectionManager on mount');
  assert.ok(mainLoginSrc.includes('connState?.overallStatus') && !mainLoginSrc.includes('connState?.state'), 'MainLoginPage must read connState.overallStatus instead of undefined connState.state');
});

test('29. Folder 2 Cross-Device Installable PWA: MainLoginPage Install App, auto-upgrade sw.js, no-cache Backend headers & zero blueprint asset in public/', () => {
  const mainLoginSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'MainLoginPage.jsx'), 'utf8');
  const mainJsxSrc = fs.readFileSync(path.join(SRC_DIR, 'main.jsx'), 'utf8');
  const indexHtml = fs.readFileSync(path.resolve(SRC_DIR, '..', 'index.html'), 'utf8');
  const backendAppSrc = fs.readFileSync(path.resolve(SRC_DIR, '..', '..', 'Backend', 'src', 'app.js'), 'utf8');

  assert.ok(mainLoginSrc.includes('Install App') && mainLoginSrc.includes('handleInstallAppClick'), 'MainLoginPage must expose prominent Install App button');
  assert.ok(mainLoginSrc.includes('Upgrade Ready') && mainLoginSrc.includes('applyPendingUpgrade'), 'MainLoginPage must support automatic live Render upgrade prompt');
  assert.ok(mainJsxSrc.includes('initPwaSupport()'), 'main.jsx must register PWA installer & Service Worker at boot');
  assert.ok(indexHtml.includes('apple-mobile-web-app-capable') && indexHtml.includes('manifest.json'), 'index.html must include cross-device PWA meta tags & manifest link');
  assert.ok(backendAppSrc.includes('Service-Worker-Allowed') && backendAppSrc.includes('no-cache, no-store, must-revalidate'), 'Backend app.js must serve sw.js & manifest.json with strict no-cache auto-upgrade headers');

  // Folder 2 Page 19 rule: Do not include blueprint image inside the deployed system public folder
  const publicDir = path.resolve(SRC_DIR, '..', 'public');
  const walk = (d, out = []) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p, out);
      else out.push(e.name.toLowerCase());
    }
    return out;
  };
  const publicNames = walk(publicDir);
  assert.equal(publicNames.some((n) => n.includes('blueprint')), false, 'System blueprint image must NOT be bundled inside Frontend/public/');
});

test('30. Folder 3 Complete Attendance Engine: Post-Login Gate, Bypass Alert, Missed Clock-Out Scheduler & 8-Status Register/Reports', () => {
  const gatePath = path.join(SRC_DIR, 'components', 'StaffReportingClockInGate.jsx');
  assert.ok(fs.existsSync(gatePath), 'StaffReportingClockInGate.jsx must exist');
  const gateSrc = fs.readFileSync(gatePath, 'utf8');
  assert.ok(gateSrc.includes('Staff Reporting & Workplace Evidence Clock-In'), 'Gate must render canonical reporting heading');
  assert.ok(gateSrc.includes('Submit Proof & Clock In') && gateSrc.includes('Bypass (Not Marked Present)'), 'Gate must expose Submit Proof & Clock In and Bypass controls');
  assert.ok(gateSrc.includes('Retry Live Location') && gateSrc.includes('Bypass and Access Dashboard'), 'Gate must provide retry and bypass controls for outside-workplace handling');

  const appSrc = fs.readFileSync(path.join(SRC_DIR, 'App.jsx'), 'utf8');
  assert.ok(appSrc.includes('StaffReportingClockInGate') && appSrc.includes('shouldShowPostLoginAttendanceGate'), 'App.jsx must wire post-login StaffReportingClockInGate');
  assert.ok(appSrc.includes('Clock-Out Reminder') && appSrc.includes('clockOutReminder'), 'App.jsx must display closing-time Clock-Out Reminder banner');

  const panelSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'AttendanceSecurityPanel.jsx'), 'utf8');
  assert.ok(panelSrc.includes('Live Attendance Register') && panelSrc.includes('Daily Report') && panelSrc.includes('Weekly Report') && panelSrc.includes('Monthly Report'), 'AttendanceSecurityPanel must expose 8-status Live Register and Daily/Weekly/Monthly reports');
  assert.ok(panelSrc.includes('officialReportingTime') && panelSrc.includes('officialClosingTime') && panelSrc.includes('clockOutGraceMinutes'), 'AttendanceSecurityPanel must expose Admin duty schedule settings');

  const apiSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'api.service.js'), 'utf8');
  const routesSrc = fs.readFileSync(path.resolve(SRC_DIR, '..', '..', 'Backend', 'src', 'modules', 'attendance-security', 'attendance-security.routes.js'), 'utf8');
  for (const endpoint of ['/bypass', '/offline-queue', '/register', '/reports', '/missed-clock-out/run']) {
    assert.ok(routesSrc.includes(endpoint), `Backend attendance-security.routes.js must define ${endpoint}`);
    assert.ok(apiSrc.includes(`/attendance-security${endpoint}`), `Frontend api.service.js must call /attendance-security${endpoint}`);
  }
  assert.ok(routesSrc.includes('/records/:id/correct') && apiSrc.includes('/correct'), 'Authorized record correction endpoint must match frontend and backend');

  const serverSrc = fs.readFileSync(path.resolve(SRC_DIR, '..', '..', 'Backend', 'src', 'server.js'), 'utf8');
  assert.ok(serverSrc.includes('runMissedClockOutSweep'), 'Backend server.js must schedule automatic Missed Clock-Out sweep');

  const dutyEnginePath = path.resolve(SRC_DIR, '..', '..', 'enterprise-framework', 'gbs-attendance-security', 'duty-schedule.engine.js');
  assert.ok(fs.existsSync(dutyEnginePath), 'Shared CommonJS duty-schedule.engine.js must exist in enterprise-framework');
});

test('31. Folder 4 Enterprise Data Migration Centre: Tenant Admin + Developer Access, Document Scanner, 16 Stages, Reconciliation, Cutover & Certificate', () => {
  const appSrc = fs.readFileSync(path.join(SRC_DIR, 'App.jsx'), 'utf8');
  assert.ok(
    appSrc.includes('isMigrationAdminAuthorized') && appSrc.includes("activeModule === 'MIGRATION'"),
    'App.jsx must grant BOTH Developer and Institutional Administrators/Directors access to MIGRATION'
  );

  const execBiSrc = fs.readFileSync(path.join(SRC_DIR, 'modules', 'executive', 'ExecutiveAdminBiView.jsx'), 'utf8');
  assert.ok(execBiSrc.includes('GBS Data Migration Centre') && execBiSrc.includes('onOpenMigration'), 'ExecutiveAdminBiView must expose GBS Data Migration Centre launcher for Tenant Admins');

  const migViewSrc = fs.readFileSync(path.join(SRC_DIR, 'modules', 'migration', 'MigrationView.jsx'), 'utf8');
  assert.ok(migViewSrc.includes('Document Scanner & OCR Extractor') && migViewSrc.includes('Scan Using Camera'), 'MigrationView must include Document Scanner & OCR Extractor');
  assert.ok(migViewSrc.includes('7-Category Source Data Assessment') && migViewSrc.includes('Isolated Test Migration'), 'MigrationView must expose 7-category Source Profiling and Isolated Test Migration');
  assert.ok(migViewSrc.includes('Financial Reconciliation') && migViewSrc.includes('Institutional Cutover') && migViewSrc.includes('Completion Certificate'), 'MigrationView must expose Reconciliation, Cutover & Completion Certificate');

  const apiSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'api.service.js'), 'utf8');
  const routesSrc = fs.readFileSync(path.resolve(SRC_DIR, '..', '..', 'Backend', 'src', 'modules', 'migration', 'routes', 'migration.routes.js'), 'utf8');
  for (const seg of ['/products', '/scan-document', '/profile', '/role-mapping', '/integrity-check', '/test-migration', '/backup-checkpoint', '/resume', '/reconcile', '/cutover', '/issues', '/certificate']) {
    assert.ok(routesSrc.includes(seg), `Backend migration.routes.js must define ${seg}`);
    assert.ok(apiSrc.includes(seg), `Frontend api.service.js must call /migration${seg}`);
  }

  const centreIndex = path.resolve(SRC_DIR, '..', '..', 'enterprise-framework', 'gbs-migration-centre', 'index.js');
  assert.ok(fs.existsSync(centreIndex), 'Shared CommonJS enterprise-framework/gbs-migration-centre/index.js must exist');
});

test('32. Folder 6 Professional Multi-Gateway Payment Engine: Method Toggles, Clearance, Webhook Retry, Reports Filter & Zero Secret Leaks', () => {
  const apiSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'api.service.js'), 'utf8');
  const billingSrc = fs.readFileSync(path.join(SRC_DIR, 'modules', 'finance', 'BillingPaymentsView.jsx'), 'utf8');
  const portalSrc = fs.readFileSync(path.join(SRC_DIR, 'modules', 'patient-portal', 'PatientPortalView.jsx'), 'utf8');
  const devPanelSrc = fs.readFileSync(path.join(SRC_DIR, 'modules', 'developer', 'DeveloperAdvancedOpsPanel.jsx'), 'utf8');
  const routesSrc = fs.readFileSync(path.resolve(SRC_DIR, '..', '..', 'Backend', 'src', 'modules', 'payments', 'payments.routes.js'), 'utf8');

  for (const method of [
    'getPatientFinancialClearance',
    'reconcilePendingPayments',
    'getDeveloperPaymentMethods',
    'updateDeveloperPaymentMethods',
    'retryPaymentWebhook'
  ]) {
    assert.ok(apiSrc.includes(method), `api.service.js must expose ${method}`);
  }

  for (const seg of ['/clearance/:patientId', '/reconcile-pending', '/developer/methods', '/developer/webhooks/:eventId/retry']) {
    assert.ok(routesSrc.includes(seg), `payments.routes.js must mount ${seg}`);
  }

  assert.ok(billingSrc.includes('reconcilePendingPayments') && billingSrc.includes('Report period'), 'BillingPaymentsView must expose batch reconciliation and period filters');
  assert.ok(portalSrc.includes('getPatientFinancialClearance') && portalSrc.includes('activeMethods.map'), 'PatientPortalView must display live Financial Clearance and filter disabled payment methods');
  assert.ok(devPanelSrc.includes('updateDeveloperPaymentMethods') && devPanelSrc.includes('retryPaymentWebhook'), 'DeveloperAdvancedOpsPanel must expose dynamic payment method toggles and webhook retry controls');

  for (const src of [apiSrc, billingSrc, portalSrc, devPanelSrc]) {
    assert.ok(!/sk_live_|sk_test_|PAYSTACK_SECRET_KEY|HUBTEL_CLIENT_SECRET/i.test(src), 'Frontend payment code must never contain secret API keys');
  }

  const docPath = path.resolve(SRC_DIR, '..', '..', 'documentation', 'PAYMENT_ENGINE_INTEGRATION_REPORT.md');
  assert.ok(fs.existsSync(docPath), 'documentation/PAYMENT_ENGINE_INTEGRATION_REPORT.md must exist');
});

test('33. Folder 7 Offline Diagnose Central Engine: Scoped Offline Cache, Cloud Auto-Sync Outbox, Header Controls & Diagnostics', () => {
  const storePath = path.join(SRC_DIR, 'services', 'offline.store.js');
  assert.ok(fs.existsSync(storePath), 'Frontend/src/services/offline.store.js must exist');
  const storeSrc = fs.readFileSync(storePath, 'utf8');
  const apiSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'api.service.js'), 'utf8');
  const cmSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'connection.manager.js'), 'utf8');
  const headerSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'Header.jsx'), 'utf8');
  const devSrc = fs.readFileSync(path.join(SRC_DIR, 'modules', 'developer', 'DeveloperAdvancedOpsPanel.jsx'), 'utf8');
  const healthRoutes = fs.readFileSync(path.resolve(SRC_DIR, '..', '..', 'Backend', 'src', 'routes', 'health.routes.js'), 'utf8');

  assert.ok(storeSrc.includes('saveCachedRead') && storeSrc.includes('queueMutation') && storeSrc.includes('syncOutbox'), 'offline.store.js must provide cache, queue, and sync');
  assert.ok(apiSrc.includes('syncPendingOfflineData') && apiSrc.includes('recordOfflineSyncCheckpoint'), 'api.service.js must wire offline replay & cloud sync checkpoint');
  assert.ok(cmSrc.includes('onRecovery'), 'connection.manager.js must support onRecovery auto-sync callbacks');
  assert.ok(headerSrc.includes('Sync Offline Data Now') && headerSrc.includes('Export Backup JSON'), 'Header.jsx must expose offline sync and backup export controls');
  assert.ok(devSrc.includes('Offline-to-Cloud Sync'), 'DeveloperAdvancedOpsPanel.jsx must display Card #9 Offline-to-Cloud Sync telemetry');
  assert.ok(healthRoutes.includes('/offline-sync/status') && healthRoutes.includes('/offline-sync/checkpoint'), 'health.routes.js must expose offline-sync status and checkpoint endpoints');
});

test('34. Folder 8 Universal Biometric Onboarding Engine & 3-Month Trial / Paid Renewal Lifecycle', () => {
  const wizardPath = path.join(SRC_DIR, 'components', 'UniversalOnboardingWizardModal.jsx');
  assert.ok(fs.existsSync(wizardPath), 'Frontend/src/components/UniversalOnboardingWizardModal.jsx must exist');
  const wizardSrc = fs.readFileSync(wizardPath, 'utf8');
  const loginSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'MainLoginPage.jsx'), 'utf8');
  const moduleViewsSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'ModuleViews.jsx'), 'utf8');
  const billingSrc = fs.readFileSync(path.join(SRC_DIR, 'modules', 'finance', 'BillingPaymentsView.jsx'), 'utf8');
  const apiSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'api.service.js'), 'utf8');

  for (const sector of ['HOSPITAL', 'SCHOOL', 'CHURCH', 'BANK', 'WAREHOUSE', 'COMPANY', 'GOVERNMENT']) {
    assert.ok(wizardSrc.includes(sector), `UniversalOnboardingWizardModal must support sector ${sector}`);
  }
  assert.ok(wizardSrc.includes('getUserMedia') && wizardSrc.includes('biometricConsentAccepted'), 'Wizard must include live camera verification & explicit biometric consent');
  assert.ok(wizardSrc.includes('alternativeVerificationUsed'), 'Wizard must include camera-unavailable alternative fallback');
  assert.ok(wizardSrc.includes('3_MONTH_TRIAL') && wizardSrc.includes('LIFETIME'), 'Wizard must expose 3-Month Free Trial and 4/8/12/Lifetime options');
  assert.ok(loginSrc.includes('UniversalOnboardingWizardModal') && loginSrc.includes('Register Organization'), 'MainLoginPage.jsx must wire Register Organization wizard');
  assert.ok(moduleViewsSrc.includes('Approve (3-Mo Trial)') && moduleViewsSrc.includes('+4 Months') && moduleViewsSrc.includes('+12 Months'), 'Developer Tenant Console must expose 3-Month Trial and 4/8/12/Lifetime controls');
  assert.ok(billingSrc.includes('4_MONTHS') && billingSrc.includes('8_MONTHS') && billingSrc.includes('12_MONTHS') && billingSrc.includes('LIFETIME'), 'BillingPaymentsView must offer 4/8/12-Month & Lifetime renewal packages');
  assert.ok(apiSrc.includes('getOnboardingCatalogue') && apiSrc.includes('sendOnboardingOtp') && apiSrc.includes('verifyOnboardingOtp'), 'api.service.js must expose Folder 8 onboarding endpoints');
});

test('35. Folder 9 Page Navigation Engine: Global Image Lightbox, Sub-Tab ?tab= Routing, Guide Page, Scroll Top/Bottom/Back & Currency FX', () => {
  const lightboxPath = path.join(SRC_DIR, 'components', 'ImagePreviewModal.jsx');
  const fxPath = path.join(SRC_DIR, 'i18n', 'exchangeRates.js');
  assert.ok(fs.existsSync(lightboxPath), 'Frontend/src/components/ImagePreviewModal.jsx must exist');
  assert.ok(fs.existsSync(fxPath), 'Frontend/src/i18n/exchangeRates.js must exist');

  const lightboxSrc = fs.readFileSync(lightboxPath, 'utf8');
  const appSrc = fs.readFileSync(path.join(SRC_DIR, 'App.jsx'), 'utf8');
  const navSrc = fs.readFileSync(path.join(SRC_DIR, 'services', 'navigation.manager.js'), 'utf8');
  const detailSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'UniversalDetailPage.jsx'), 'utf8');
  const modalSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'AllTabsNavigatorModal.jsx'), 'utf8');
  const localeSrc = fs.readFileSync(path.join(SRC_DIR, 'context', 'LocaleContext.jsx'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(SRC_DIR, 'styles', 'globals.css'), 'utf8');

  assert.ok(lightboxSrc.includes('ZoomIn') && lightboxSrc.includes('RotateCw') && lightboxSrc.includes('gbsOpenImagePreview'), 'ImagePreviewModal must provide interactive image zoom & preview');
  assert.ok(appSrc.includes('ImagePreviewModal') && appSrc.includes("params.get('tab')") && appSrc.includes('VIEW_OPERATING_GUIDE'), 'App.jsx must mount ImagePreviewModal, parse ?tab=, and route Quick Guide to its own page');
  assert.ok(navSrc.includes('scrollPageToTop') && navSrc.includes('scrollPageToBottom') && navSrc.includes('isDeveloperRoute'), 'navigation.manager.js must provide Top/Bottom scroll helpers and Developer exclusion');
  assert.ok(detailSrc.includes('VIEW_OPERATING_GUIDE') && detailSrc.includes('scrollPageToBottom') && detailSrc.includes('Back to Top'), 'UniversalDetailPage.jsx must render guide view and top/bottom scroll controls');
  assert.ok(modalSrc.includes('subTab: sub'), 'AllTabsNavigatorModal.jsx must pass clicked subTab into module URL navigation');
  assert.ok(localeSrc.includes('convertCurrency') && localeSrc.includes('exchangeRates'), 'LocaleContext.jsx must provide FX currency conversion');
  assert.ok(cssSrc.includes('-webkit-overflow-scrolling: touch') && cssSrc.includes('cursor: zoom-in'), 'globals.css must harden mobile touch scrolling and clickable image cursor');
});

test('36. Folder 10 Blueprint UI & UX Dashboards and Main Login Page: Unified Whole-Page Scroll, Official Crest, Role Guides & Developer Isolation', () => {
  const shellPath = path.join(SRC_DIR, 'components', 'BlueprintDashboardShell.jsx');
  assert.ok(fs.existsSync(shellPath), 'Frontend/src/components/BlueprintDashboardShell.jsx must exist');

  const shellSrc = fs.readFileSync(shellPath, 'utf8');
  const appSrc = fs.readFileSync(path.join(SRC_DIR, 'App.jsx'), 'utf8');
  const loginSrc = fs.readFileSync(path.join(SRC_DIR, 'components', 'MainLoginPage.jsx'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(SRC_DIR, 'styles', 'globals.css'), 'utf8');

  // 1. Unified non-sticky BlueprintDashboardShell (Developer excluded via isDeveloperRoute)
  assert.ok(shellSrc.includes('ROLE_DIRECTION_GUIDES') && shellSrc.includes('BlueprintOverviewPanels'), 'BlueprintDashboardShell must define Role Guides and BlueprintOverviewPanels');
  assert.ok(shellSrc.includes('/gbs-official-logo.png') && shellSrc.includes('INTELLIGENCE TALKS TO WISDOM'), 'BlueprintDashboardShell must display the official GBS crest and motto');
  assert.ok(shellSrc.includes('Analytics Overview') && shellSrc.includes('Quick Actions') && shellSrc.includes('System Status'), 'BlueprintOverviewPanels must render Analytics Overview, Quick Actions, and System Status');
  assert.ok(appSrc.includes('BlueprintDashboardShell') && appSrc.includes('if (isDeveloperRoute(activeModule))') && appSrc.includes('<BlueprintOverviewPanels'), 'App.jsx must wrap institutional routes in BlueprintDashboardShell while keeping Developer isolated');

  // 2. Whole-dashboard scrolling CSS (zero sticky/fixed sidebar freeze)
  const sidebarCssMatch = cssSrc.match(/\.gbs-blueprint-sidebar\s*\{[\s\S]*?\}/);
  assert.ok(sidebarCssMatch && !/position\s*:\s*(?:fixed|sticky)/i.test(sidebarCssMatch[0]), 'Blueprint sidebar must move with full dashboard on scroll (never position: fixed/sticky)');

  // 3. Redesigned Main Login Page with official crest, Trust Pillars, Role dropdown (excluding DEVELOPER), Remember Me & Show Password
  assert.ok(loginSrc.includes('Sign In to Your Account') && loginSrc.includes('Select Your Role *'), 'MainLoginPage must render Blueprint Sign In card and Role dropdown');
  assert.ok(loginSrc.includes('Secure Access') && loginSrc.includes('Trusted Partner') && loginSrc.includes('High Performance') && loginSrc.includes('24/7 Support'), 'MainLoginPage must display the 4 Blueprint Trust Pillars');
  assert.ok(loginSrc.includes('Remember Me') && loginSrc.includes('showPassword') && loginSrc.includes('/gbs-official-logo.png'), 'MainLoginPage must support Remember Me, password visibility toggle, and exact official GBS crest');
  assert.ok(loginSrc.includes("r.id !== 'DEVELOPER'"), 'MainLoginPage must strictly keep DEVELOPER excluded from public Role dropdown');
});
