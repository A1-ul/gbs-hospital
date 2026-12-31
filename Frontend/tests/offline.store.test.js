import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createOfflineStore,
  isOfflineCacheEligible,
  isOfflineMutationEligible
} from '../src/services/offline.store.js';
import { createConnectionManager, CONNECTION_STATES } from '../src/services/connection.manager.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

test('1. Scoped offline read cache isolates hospital & user records cleanly', () => {
  const store = createOfflineStore({ storage: createMemoryStorage() });
  const scopeA = { scopeKey: 'DOCTOR:u1:hospA', role: 'DOCTOR', userId: 'u1', hospitalId: 'hospA' };
  const scopeB = { scopeKey: 'DOCTOR:u2:hospB', role: 'DOCTOR', userId: 'u2', hospitalId: 'hospB' };

  assert.equal(store.saveCachedRead('/patients', [{ id: 'pA' }], scopeA), true);
  assert.equal(isOfflineCacheEligible('GET', '/auth/me'), false);
  assert.equal(isOfflineCacheEligible('GET', '/patients'), true);

  const hitA = store.getCachedRead('/patients', scopeA);
  assert.equal(hitA?.cached, true);
  assert.deepEqual(hitA?.data, [{ id: 'pA' }]);

  const missB = store.getCachedRead('/patients', scopeB);
  assert.equal(missB, null);
});

test('2. Mutation eligibility blocks auth, payments & developer endpoints while queueing safe operational records', () => {
  assert.equal(isOfflineMutationEligible('POST', '/auth/login'), false);
  assert.equal(isOfflineMutationEligible('POST', '/payments/initiate'), false);
  assert.equal(isOfflineMutationEligible('PATCH', '/payments/developer/methods'), false);
  assert.equal(isOfflineMutationEligible('POST', '/rcce/developer/remote/purge'), false);
  assert.equal(isOfflineMutationEligible('POST', '/patients'), true);
  assert.equal(isOfflineMutationEligible('PATCH', '/clinical/encounters/1/vitals'), true);

  const store = createOfflineStore({ storage: createMemoryStorage() });
  const scope = { scopeKey: 'NURSE:n1:hospA', role: 'NURSE', userId: 'n1', hospitalId: 'hospA' };

  const q1 = store.queueMutation({
    method: 'POST',
    endpoint: '/patients',
    body: { firstName: 'Kofi', lastName: 'Mensah' },
    idempotencyKey: 'idem-kofi-1',
    scope
  });
  // Duplicate idempotencyKey must deduplicate instead of creating duplicate queued writes
  const q2 = store.queueMutation({
    method: 'POST',
    endpoint: '/patients',
    body: { firstName: 'Kofi', lastName: 'Mensah' },
    idempotencyKey: 'idem-kofi-1',
    scope
  });
  assert.equal(q1.id, q2.id);
  assert.equal(store.getSnapshot().pendingCount, 1);

  const snapshotBackup = store.exportOfflineBackupSnapshot();
  assert.equal(snapshotBackup.offlineSummary.pendingCount, 1);
  assert.equal(snapshotBackup.queuedOfflineRecords.length, 1);
});

test('3. syncOutbox uploads queued records to cloud, triggers checkpoint & isolates 4xx rejections cleanly', async () => {
  const store = createOfflineStore({ storage: createMemoryStorage() });
  const scope = { scopeKey: 'GUEST:anon:default', role: 'GUEST', userId: 'anon', hospitalId: 'default' };

  store.queueMutation({ method: 'POST', endpoint: '/patients', body: { firstName: 'Ama' }, idempotencyKey: 'k1', scope });
  store.queueMutation({ method: 'POST', endpoint: '/clinical/notes', body: { note: 'bad' }, idempotencyKey: 'k2', scope });

  let checkpointPayload = null;
  const result = await store.syncOutbox({
    replayRequest: async (item) => {
      if (item.endpoint === '/clinical/notes') {
        const err = new Error('Validation failed');
        err.status = 422;
        throw err;
      }
      return { ok: true };
    },
    onCheckpoint: async (cp) => {
      checkpointPayload = cp;
    }
  });

  assert.equal(result.syncedCount, 1);
  assert.equal(result.failedCount, 1);
  assert.equal(result.remainingCount, 1);
  assert.equal(checkpointPayload?.syncedCount, 1);
  assert.equal(store.getSnapshot().outbox[0].status, 'SYNC_ERROR');
});

test('4. connectionManager triggers onRecovery callback automatically when transitioning back to ONLINE', async () => {
  let healthy = false;
  let recoveryTriggered = 0;

  const cm = createConnectionManager({
    attachBrowserEvents: false,
    normalIntervalMs: 60000,
    backoffScheduleMs: [50, 100],
    offlineThreshold: 2,
    onOnlineRecovered: () => {
      recoveryTriggered += 1;
    },
    fetchImpl: async () => {
      if (!healthy) {
        return {
          ok: false,
          status: 503,
          json: async () => ({
            overallStatus: 'OFFLINE',
            centralEngine: 'ONLINE',
            database: 'offline',
            databaseStatus: 'OFFLINE'
          })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: 'healthy',
          overallStatus: 'ONLINE',
          centralEngine: 'ONLINE',
          database: 'connected',
          databaseStatus: 'ONLINE',
          databaseLatencyMs: 2,
          uptime: 20
        })
      };
    }
  });

  await cm.checkNow();
  assert.equal(cm.getState().overallStatus, CONNECTION_STATES.DEGRADED);
  assert.equal(recoveryTriggered, 0);

  healthy = true;
  await cm.checkNow();
  assert.equal(cm.getState().overallStatus, CONNECTION_STATES.ONLINE);
  assert.equal(recoveryTriggered, 1);
  cm.stop();
});
