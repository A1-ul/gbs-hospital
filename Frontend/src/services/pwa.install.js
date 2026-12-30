/**
 * GBS Hospital Management System — Cross-Device PWA Installer & Auto-Upgrade Engine
 * Captures browser install prompts across Android, Windows, macOS & Chrome/Edge,
 * provides clear iOS Safari / desktop Home Screen installation guidance, and
 * automatically checks for & applies live Render upgrades via /sw.js.
 */

const UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000;

export function detectInstallPlatform(userAgent = '') {
  const ua = String(
    userAgent || (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  ).toLowerCase();
  if (/iphone|ipad|ipod/.test(ua) || (ua.includes('macintosh') && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1)) {
    return 'ios';
  }
  if (/android/.test(ua)) {
    return 'android';
  }
  return 'desktop';
}

export function isRunningStandalone(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false;
  try {
    if (win.matchMedia && win.matchMedia('(display-mode: standalone)').matches) {
      return true;
    }
    if (win.navigator && win.navigator.standalone === true) {
      return true;
    }
  } catch (_e) {
    // Ignore restricted matchMedia contexts
  }
  return false;
}

export function createPwaController(env = {}) {
  const win = env.window !== undefined ? env.window : (typeof window !== 'undefined' ? window : null);
  const nav = env.navigator !== undefined ? env.navigator : (typeof navigator !== 'undefined' ? navigator : null);
  const doc = env.document !== undefined ? env.document : (typeof document !== 'undefined' ? document : null);

  let deferredPrompt = null;
  let swRegistration = null;
  let initialized = false;
  let updateTimer = null;
  let reloadingForUpgrade = false;
  const listeners = new Set();

  let state = {
    isInstalled: isRunningStandalone(win),
    canNativeInstall: false,
    platform: detectInstallPlatform(nav?.userAgent || ''),
    swSupported: Boolean(nav && 'serviceWorker' in nav),
    swRegistered: false,
    updateAvailable: false,
    lastUpgradeCheckAt: null,
    installOutcome: null
  };

  function getSnapshot() {
    return { ...state };
  }

  function emit() {
    const snap = getSnapshot();
    listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch (_e) {
        // Ignore subscriber error
      }
    });
  }

  function setState(patch) {
    state = { ...state, ...patch };
    emit();
  }

  function handleBeforeInstallPrompt(event) {
    if (event && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
    deferredPrompt = event;
    setState({
      canNativeInstall: true,
      isInstalled: isRunningStandalone(win)
    });
  }

  function handleAppInstalled() {
    deferredPrompt = null;
    setState({
      isInstalled: true,
      canNativeInstall: false,
      installOutcome: 'accepted'
    });
  }

  async function checkForAppUpgrade() {
    if (!swRegistration || typeof swRegistration.update !== 'function') {
      return false;
    }
    try {
      await swRegistration.update();
      setState({ lastUpgradeCheckAt: new Date().toISOString() });
      return true;
    } catch (_e) {
      return false;
    }
  }

  function applyPendingUpgrade() {
    if (swRegistration?.waiting) {
      swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
      return true;
    }
    if (win && win.location && typeof win.location.reload === 'function') {
      win.location.reload();
      return true;
    }
    return false;
  }

  async function registerServiceWorker() {
    if (!nav || !('serviceWorker' in nav) || typeof nav.serviceWorker.register !== 'function') {
      return null;
    }
    try {
      const reg = await nav.serviceWorker.register('/sw.js', {
        scope: '/',
        updateViaCache: 'none'
      });
      swRegistration = reg;
      setState({
        swRegistered: true,
        lastUpgradeCheckAt: new Date().toISOString()
      });

      if (reg.waiting) {
        setState({ updateAvailable: true });
      }

      if (typeof reg.addEventListener === 'function') {
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing || typeof installing.addEventListener !== 'function') return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && nav.serviceWorker.controller) {
              setState({ updateAvailable: true });
            }
          });
        });
      }

      if (typeof nav.serviceWorker.addEventListener === 'function') {
        nav.serviceWorker.addEventListener('controllerchange', () => {
          if (reloadingForUpgrade) return;
          reloadingForUpgrade = true;
          setState({ updateAvailable: false });
          // Automatically reload installed app when a newly deployed Render version activates
          if (win && win.location && typeof win.location.reload === 'function') {
            win.location.reload();
          }
        });
      }

      return reg;
    } catch (_err) {
      return null;
    }
  }

  function init() {
    if (initialized) return getSnapshot();
    initialized = true;

    if (win && typeof win.addEventListener === 'function') {
      win.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      win.addEventListener('appinstalled', handleAppInstalled);
      win.addEventListener('focus', () => {
        checkForAppUpgrade();
      });
    }

    if (doc && typeof doc.addEventListener === 'function') {
      doc.addEventListener('visibilitychange', () => {
        if (doc.visibilityState === 'visible') {
          checkForAppUpgrade();
        }
      });
    }

    registerServiceWorker();

    if (typeof setInterval === 'function' && !env.disablePolling) {
      updateTimer = setInterval(() => {
        checkForAppUpgrade();
      }, UPDATE_CHECK_INTERVAL_MS);
    }

    return getSnapshot();
  }

  async function triggerInstall() {
    if (state.isInstalled || isRunningStandalone(win)) {
      setState({ isInstalled: true, canNativeInstall: false });
      return { outcome: 'already_installed', platform: state.platform };
    }

    if (deferredPrompt && typeof deferredPrompt['prompt'] === 'function') {
      try {
        const invokeNativeInstall = deferredPrompt['prompt'];
        await invokeNativeInstall.call(deferredPrompt);
        const choice = await deferredPrompt.userChoice;
        const outcome = choice?.outcome === 'accepted' ? 'accepted' : 'dismissed';
        if (outcome === 'accepted') {
          deferredPrompt = null;
          setState({ isInstalled: true, canNativeInstall: false, installOutcome: outcome });
        } else {
          setState({ installOutcome: outcome });
        }
        return { outcome, platform: state.platform };
      } catch (_err) {
        return { outcome: 'manual_guide', platform: state.platform };
      }
    }

    return { outcome: 'manual_guide', platform: state.platform };
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    try {
      listener(getSnapshot());
    } catch (_e) {
      // Ignore subscriber error
    }
    return () => listeners.delete(listener);
  }

  function destroy() {
    if (updateTimer) {
      clearInterval(updateTimer);
      updateTimer = null;
    }
    initialized = false;
  }

  return {
    init,
    destroy,
    getState: getSnapshot,
    subscribe,
    triggerInstall,
    checkForAppUpgrade,
    applyPendingUpgrade,
    registerServiceWorker
  };
}

export const pwaInstaller = createPwaController();

export function initPwaSupport() {
  return pwaInstaller.init();
}

export default pwaInstaller;
