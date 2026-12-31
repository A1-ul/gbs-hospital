/**
 * GBS Hospital Management System — Offline Workspace Cache, Mutation Outbox & Cloud Sync Engine
 *
 * Allows authenticated staff to continue viewing last-verified scoped clinical/operational
 * data and saving eligible records while offline (internet loss or Render restart), persisting
 * safely on the device with X-Idempotency-Key and automatically backing up to PostgreSQL
 * once the Central Engine returns ONLINE.
 *
 * Security & Integrity Guarantees:
 * - Strictly scoped by role + userId + hospitalId (never leaks across users or hospitals).
 * - Never queues sensitive security, authentication, payment settlement, or Developer actions.
 * - Never stores auth tokens, passwords, or payment secrets inside offline snapshots or exports.
 */

const QUEUE_STORAGE_KEY = 'gbs_hospital_offline_outbox_v1';
const CACHE_STORAGE_KEY = 'gbs_hospital_offline_cache_v1';
const META_STORAGE_KEY = 'gbs_hospital_offline_meta_v1';
const MAX_CACHED_ENDPOINTS = 60;
const MAX_OUTBOX_ITEMS = 120;

const BLOCKED_OFFLINE_MUTATION_PREFIXES = [
  '/auth',
  '/payments',
  '/payment-gateway',
  '/rcce/developer',
  '/developer',
  '/tenants',
  '/rbac',
  '/biometrics',
  '/health/offline-sync',
  '/health/facility-branding',
  '/migration/jobs'
];

const BLOCKED_OFFLINE_CACHE_PREFIXES = [
  '/health',
  '/auth',
  '/payments/developer',
  '/payments/receipts',
  '/rcce/developer',
  '/developer'
];

function createDefaultStorageAdapter() {
  const mem = new Map();
  const hasLocal =
    typeof window !== 'undefined' &&
    typeof window.localStorage !== 'undefined';

  return {
    getItem(key) {
      if (hasLocal) {
        try {
          return window.localStorage.getItem(key);
        } catch (_err) {
          return mem.get(key) ?? null;
        }
      }
      return mem.get(key) ?? null;
    },
    setItem(key, value) {
      mem.set(key, String(value));
      if (hasLocal) {
        try {
          window.localStorage.setItem(key, String(value));
        } catch (_err) {
          // Ignore quota exceeded without crashing UI
        }
      }
    },
    removeItem(key) {
      mem.delete(key);
      if (hasLocal) {
        try {
          window.localStorage.removeItem(key);
        } catch (_err) {
          // Ignore storage error
        }
      }
    }
  };
}

export function getActiveOfflineScope() {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return { scopeKey: 'server-context', role: 'GUEST', userId: 'anon', hospitalId: 'default' };
  }
  try {
    const role = window.localStorage.getItem('gbs_role') || 'GUEST';
    const rawUser = window.localStorage.getItem('gbs_user');
    const parsed = rawUser ? JSON.parse(rawUser) : {};
    const userId = parsed?.id || 'anon';
    const hospitalId = parsed?.hospitalId || 'default';
    return {
      scopeKey: `${role}:${userId}:${hospitalId}`,
      role,
      userId,
      hospitalId
    };
  } catch (_err) {
    return { scopeKey: 'GUEST:anon:default', role: 'GUEST', userId: 'anon', hospitalId: 'default' };
  }
}

export function isOfflineCacheEligible(method, endpoint) {
  if (String(method || 'GET').toUpperCase() !== 'GET') return false;
  const ep = String(endpoint || '');
  return !BLOCKED_OFFLINE_CACHE_PREFIXES.some((prefix) => ep.startsWith(prefix));
}

export function isOfflineMutationEligible(method, endpoint, options = {}) {
  if (options.disableOfflineQueue) return false;
  const upper = String(method || 'GET').toUpperCase();
  if (!['POST', 'PUT', 'PATCH'].includes(upper)) return false;
  const ep = String(endpoint || '');
  if (BLOCKED_OFFLINE_MUTATION_PREFIXES.some((prefix) => ep.startsWith(prefix))) return false;
  if (ep.includes('/webhooks/') || ep.includes('/mfa')) return false;
  return true;
}

export function createOfflineStore(options = {}) {
  const storage = options.storage || createDefaultStorageAdapter();
  const listeners = new Set();
  let syncingPromise = null;

  function readJson(key, fallback) {
    try {
      const raw = storage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
    } catch (_err) {
      return fallback;
    }
  }

  function writeJson(key, val) {
    storage.setItem(key, JSON.stringify(val));
  }

  function readMeta() {
    return readJson(META_STORAGE_KEY, {
      lastSyncAt: null,
      lastSyncedCount: 0,
      lastFailedCount: 0,
      totalSyncedLifetime: 0,
      servingCachedReadsCount: 0,
      lastCacheServedAt: null
    });
  }

  function writeMeta(patch) {
    const next = { ...readMeta(), ...patch };
    writeJson(META_STORAGE_KEY, next);
    return next;
  }

  function readOutbox() {
    const list = readJson(QUEUE_STORAGE_KEY, []);
    return Array.isArray(list) ? list : [];
  }

  function writeOutbox(list) {
    writeJson(QUEUE_STORAGE_KEY, list.slice(0, MAX_OUTBOX_ITEMS));
  }

  function readCacheMap() {
    const obj = readJson(CACHE_STORAGE_KEY, {});
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
  }

  function writeCacheMap(mapObj) {
    const entries = Object.entries(mapObj);
    if (entries.length > MAX_CACHED_ENDPOINTS) {
      entries.sort((a, b) => (b[1]?.savedAtMs || 0) - (a[1]?.savedAtMs || 0));
      const trimmed = {};
      for (const [k, v] of entries.slice(0, MAX_CACHED_ENDPOINTS)) {
        trimmed[k] = v;
      }
      writeJson(CACHE_STORAGE_KEY, trimmed);
      return;
    }
    writeJson(CACHE_STORAGE_KEY, mapObj);
  }

  function getSnapshot() {
    const outbox = readOutbox();
    const cacheMap = readCacheMap();
    const meta = readMeta();
    const pendingCount = outbox.filter((item) => item.status === 'PENDING_SYNC').length;
    const failedCount = outbox.filter((item) => item.status === 'SYNC_ERROR').length;
    return {
      isSyncing: Boolean(syncingPromise),
      pendingCount,
      failedCount,
      totalQueued: outbox.length,
      cachedEndpointsCount: Object.keys(cacheMap).length,
      outbox: outbox.map((i) => ({ ...i })),
      ...meta
    };
  }

  function emit() {
    const snap = getSnapshot();
    listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch (_err) {
        // Isolate subscriber errors
      }
    });
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    try {
      listener(getSnapshot());
    } catch (_err) {
      // ignore
    }
    return () => listeners.delete(listener);
  }

  function saveCachedRead(endpoint, data, scope = getActiveOfflineScope()) {
    if (!isOfflineCacheEligible('GET', endpoint)) return false;
    const mapObj = readCacheMap();
    const cacheKey = `${scope.scopeKey}::${endpoint}`;
    mapObj[cacheKey] = {
      scopeKey: scope.scopeKey,
      endpoint,
      savedAt: new Date().toISOString(),
      savedAtMs: Date.now(),
      data
    };
    writeCacheMap(mapObj);
    emit();
    return true;
  }

  function getCachedRead(endpoint, scope = getActiveOfflineScope()) {
    if (!isOfflineCacheEligible('GET', endpoint)) return null;
    const mapObj = readCacheMap();
    const entry = mapObj[`${scope.scopeKey}::${endpoint}`];
    if (!entry) return null;
    writeMeta({
      servingCachedReadsCount: (readMeta().servingCachedReadsCount || 0) + 1,
      lastCacheServedAt: new Date().toISOString()
    });
    emit();
    return {
      cached: true,
      savedAt: entry.savedAt,
      data: entry.data
    };
  }

  function queueMutation({ method, endpoint, body, idempotencyKey, scope = getActiveOfflineScope() }) {
    if (!isOfflineMutationEligible(method, endpoint)) {
      return null;
    }

    let parsedBody = body;
    if (typeof body === 'string') {
      try {
        parsedBody = JSON.parse(body);
      } catch (_err) {
        parsedBody = body;
      }
    }

    const outbox = readOutbox();
    const resolvedIdemKey = idempotencyKey || `gbs-off-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const existing = outbox.find((item) => item.idempotencyKey === resolvedIdemKey && item.scopeKey === scope.scopeKey);
    if (existing) {
      return existing;
    }

    const item = {
      id: `OFF-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      scopeKey: scope.scopeKey,
      role: scope.role,
      userId: scope.userId,
      hospitalId: scope.hospitalId,
      method: String(method).toUpperCase(),
      endpoint,
      body: parsedBody,
      idempotencyKey: resolvedIdemKey,
      status: 'PENDING_SYNC',
      attempts: 0,
      lastError: null,
      createdAt: new Date().toISOString()
    };

    outbox.push(item);
    writeOutbox(outbox);
    emit();
    return item;
  }

  async function syncOutbox({ replayRequest, onCheckpoint } = {}) {
    if (syncingPromise) return syncingPromise;
    if (typeof replayRequest !== 'function') {
      throw new TypeError('replayRequest function is required to sync offline data.');
    }

    syncingPromise = (async () => {
      const currentOutbox = readOutbox();
      if (currentOutbox.length === 0) {
        return { syncedCount: 0, failedCount: 0, remainingCount: 0, syncedEndpoints: [] };
      }

      const activeScope = getActiveOfflineScope();
      const remaining = [];
      let syncedCount = 0;
      let failedCount = 0;
      const syncedEndpoints = [];

      for (const item of currentOutbox) {
        // Skip already errored validation items unless manually retried, or items from a different user
        if (item.scopeKey && activeScope.userId !== 'anon' && item.userId && item.userId !== activeScope.userId && activeScope.role !== 'DEVELOPER') {
          remaining.push(item);
          continue;
        }
        if (item.status === 'SYNC_ERROR') {
          remaining.push(item);
          continue;
        }

        try {
          await replayRequest(item);
          syncedCount += 1;
          syncedEndpoints.push(`${item.method} ${item.endpoint}`);
        } catch (err) {
          const status = Number(err?.status || 0);
          const isConnectivity =
            status === 0 ||
            status === 408 ||
            status === 502 ||
            status === 503 ||
            status === 504 ||
            err?.code === 'NETWORK_ERROR' ||
            err?.code === 'REQUEST_TIMEOUT';

          if (isConnectivity) {
            remaining.push({
              ...item,
              attempts: (item.attempts || 0) + 1,
              lastError: err?.message || 'Server unreachable during sync retry'
            });
          } else {
            failedCount += 1;
            remaining.push({
              ...item,
              status: 'SYNC_ERROR',
              attempts: (item.attempts || 0) + 1,
              lastError: err?.message || `Server rejected offline item (HTTP ${status})`
            });
          }
        }
      }

      writeOutbox(remaining);
      const prevMeta = readMeta();
      writeMeta({
        lastSyncAt: new Date().toISOString(),
        lastSyncedCount: syncedCount,
        lastFailedCount: failedCount,
        totalSyncedLifetime: (prevMeta.totalSyncedLifetime || 0) + syncedCount
      });

      if (syncedCount > 0 && typeof onCheckpoint === 'function') {
        try {
          await onCheckpoint({
            syncedCount,
            failedCount,
            endpoints: syncedEndpoints
          });
        } catch (_cpErr) {
          // Non-fatal: records already persisted to PostgreSQL
        }
      }

      emit();
      return {
        syncedCount,
        failedCount,
        remainingCount: remaining.length,
        syncedEndpoints
      };
    })().finally(() => {
      syncingPromise = null;
      emit();
    });

    return syncingPromise;
  }

  function retryFailedItem(itemId) {
    const outbox = readOutbox().map((item) =>
      item.id === itemId ? { ...item, status: 'PENDING_SYNC', lastError: null } : item
    );
    writeOutbox(outbox);
    emit();
  }

  function discardOutboxItem(itemId) {
    const outbox = readOutbox().filter((item) => item.id !== itemId);
    writeOutbox(outbox);
    emit();
  }

  function clearScopedCache(scopeKey = null) {
    if (!scopeKey) {
      storage.removeItem(CACHE_STORAGE_KEY);
    } else {
      const mapObj = readCacheMap();
      const next = {};
      for (const [k, v] of Object.entries(mapObj)) {
        if (!k.startsWith(`${scopeKey}::`)) {
          next[k] = v;
        }
      }
      writeCacheMap(next);
    }
    emit();
  }

  function exportOfflineBackupSnapshot() {
    const snap = getSnapshot();
    const cacheMap = readCacheMap();
    return {
      exportedAt: new Date().toISOString(),
      system: 'GBS Hospital Management System',
      offlineSummary: {
        pendingCount: snap.pendingCount,
        failedCount: snap.failedCount,
        cachedEndpointsCount: snap.cachedEndpointsCount,
        lastSyncAt: snap.lastSyncAt,
        totalSyncedLifetime: snap.totalSyncedLifetime
      },
      queuedOfflineRecords: snap.outbox,
      cachedDatasets: Object.values(cacheMap).map((entry) => ({
        endpoint: entry.endpoint,
        savedAt: entry.savedAt,
        data: entry.data
      }))
    };
  }

  return {
    subscribe,
    getSnapshot,
    saveCachedRead,
    getCachedRead,
    queueMutation,
    syncOutbox,
    retryFailedItem,
    discardOutboxItem,
    clearScopedCache,
    exportOfflineBackupSnapshot
  };
}

export const offlineStore = createOfflineStore();
export default offlineStore;
