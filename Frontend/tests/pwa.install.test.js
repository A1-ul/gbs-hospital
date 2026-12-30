import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createPwaController,
  detectInstallPlatform,
  isRunningStandalone
} from '../src/services/pwa.install.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, '..');

test('1. Platform detection accurately identifies iOS, Android, and Desktop devices', () => {
  assert.equal(detectInstallPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), 'ios');
  assert.equal(detectInstallPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8)'), 'android');
  assert.equal(detectInstallPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0'), 'desktop');
  assert.equal(isRunningStandalone({ matchMedia: () => ({ matches: true }) }), true);
  assert.equal(isRunningStandalone({ matchMedia: () => ({ matches: false }), navigator: { standalone: true } }), true);
  assert.equal(isRunningStandalone({ matchMedia: () => ({ matches: false }), navigator: { standalone: false } }), false);
});

test('2. Native beforeinstallprompt capture & triggerInstall transitions cleanly to installed state', async () => {
  const winListeners = {};
  const fakeWin = {
    matchMedia: () => ({ matches: false }),
    addEventListener: (ev, fn) => { winListeners[ev] = fn; },
    location: { reload: () => {} }
  };
  const controller = createPwaController({
    window: fakeWin,
    navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14)' },
    document: { addEventListener: () => {} },
    disablePolling: true
  });

  controller.init();
  assert.equal(controller.getState().canNativeInstall, false);

  let prevented = false;
  let prompted = false;
  winListeners.beforeinstallprompt({
    preventDefault: () => { prevented = true; },
    prompt: async () => { prompted = true; },
    userChoice: Promise.resolve({ outcome: 'accepted' })
  });

  assert.equal(prevented, true);
  assert.equal(controller.getState().canNativeInstall, true);

  const result = await controller.triggerInstall();
  assert.equal(prompted, true);
  assert.equal(result.outcome, 'accepted');
  assert.equal(controller.getState().isInstalled, true);
  controller.destroy();
});

test('3. iOS Safari / browsers without beforeinstallprompt gracefully return manual_guide', async () => {
  const controller = createPwaController({
    window: { matchMedia: () => ({ matches: false }), addEventListener: () => {} },
    navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' },
    document: { addEventListener: () => {} },
    disablePolling: true
  });

  controller.init();
  const res = await controller.triggerInstall();
  assert.equal(res.outcome, 'manual_guide');
  assert.equal(res.platform, 'ios');
  controller.destroy();
});

test('4. Service Worker registration, waiting upgrade detection, SKIP_WAITING & controllerchange auto-reload', async () => {
  let postedMsg = null;
  let reloaded = false;
  let controllerChangeCb = null;
  let registeredPath = null;
  let registeredOpts = null;

  const fakeReg = {
    waiting: { postMessage: (msg) => { postedMsg = msg; } },
    update: async () => {},
    addEventListener: () => {}
  };

  const controller = createPwaController({
    window: {
      matchMedia: () => ({ matches: false }),
      addEventListener: () => {},
      location: { reload: () => { reloaded = true; } }
    },
    navigator: {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0)',
      serviceWorker: {
        controller: {},
        register: async (swPath, opts) => {
          registeredPath = swPath;
          registeredOpts = opts;
          return fakeReg;
        },
        addEventListener: (ev, fn) => {
          if (ev === 'controllerchange') controllerChangeCb = fn;
        }
      }
    },
    document: { addEventListener: () => {} },
    disablePolling: true
  });

  await controller.registerServiceWorker();
  assert.equal(registeredPath, '/sw.js');
  assert.equal(registeredOpts.updateViaCache, 'none');
  assert.equal(controller.getState().swRegistered, true);
  assert.equal(controller.getState().updateAvailable, true);

  controller.applyPendingUpgrade();
  assert.deepEqual(postedMsg, { type: 'SKIP_WAITING' });

  controllerChangeCb();
  assert.equal(reloaded, true);
  assert.equal(controller.getState().updateAvailable, false);
  controller.destroy();
});

test('5. Production sw.js & manifest.json exist in public/ and dist/ with zero /api/ caching and valid install icons', () => {
  for (const base of ['public', 'dist']) {
    const swPath = path.join(FRONTEND_ROOT, base, 'sw.js');
    const manifestPath = path.join(FRONTEND_ROOT, base, 'manifest.json');
    assert.ok(fs.existsSync(swPath), `Missing ${base}/sw.js`);
    assert.ok(fs.existsSync(manifestPath), `Missing ${base}/manifest.json`);

    const swSrc = fs.readFileSync(swPath, 'utf8');
    assert.ok(swSrc.includes('self.skipWaiting()'), `${base}/sw.js must auto-activate via skipWaiting()`);
    assert.ok(swSrc.includes('self.clients.claim()'), `${base}/sw.js must claim clients immediately`);
    assert.ok(swSrc.includes("url.pathname.startsWith('/api/')"), `${base}/sw.js must strictly bypass /api/ routes`);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.start_url, '/');
    assert.equal(manifest.scope, '/');
    assert.equal(manifest.prefer_related_applications, false);
    assert.ok(manifest.icons.some((i) => i.sizes === '192x192' && i.purpose === 'any'));
    assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
  }
});
