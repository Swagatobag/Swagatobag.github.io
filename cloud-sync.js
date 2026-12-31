/* ==========================================================================
   Swagato Bag — Optional Firebase Firestore Multi-Device Cloud Sync
   Stores/restores all mdpl_* lab registers under users/{uid}/workspace/backup
   (explicitly excludes sensitive local keys like mdpl_update_token_v1).
   Includes: single-document batching (no N+1 queries), ownership check,
   client-side rate limiting, and Circuit Breaker resilience.
   ========================================================================== */
import { app, auth } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

const LAST_SYNC_KEY = 'mdpl_last_cloud_sync_v1';
const EXCLUDED_KEYS = new Set(['mdpl_update_token_v1', 'mdpl_last_cloud_sync_v1', 'mdpl_auto_backup_v1', 'mdpl_error_log_v1']);

let fsModule = null;
async function getFirestoreApi() {
  if (fsModule) return fsModule;
  const mod = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js");
  fsModule = { db: mod.getFirestore(app), ...mod };
  return fsModule;
}

function checkRate(action) {
  if (window.LabResilience && typeof window.LabResilience.rateLimit === 'function') {
    const r = window.LabResilience.rateLimit(action, 6, 60000);
    if (!r.allowed) throw new Error(`Too many sync requests — try again in ${r.retryAfterSec}s.`);
  }
}

async function runProtected(fn) {
  if (window.LabResilience && typeof window.LabResilience.withCircuitBreaker === 'function') {
    return window.LabResilience.withCircuitBreaker('firestore', fn, { threshold: 3, cooldownMs: 30000 });
  }
  return fn();
}

function collectLocalData() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith('mdpl_') && !EXCLUDED_KEYS.has(k)) {
      data[k] = localStorage.getItem(k);
    }
  }
  return data;
}

async function waitForUser() {
  if (auth.currentUser) return auth.currentUser;
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(auth, (u) => {
      unsub();
      resolve(u || null);
    });
    setTimeout(() => { try { unsub(); } catch (e) {} resolve(auth.currentUser || null); }, 2500);
  });
}

function saveLastSync(ts) {
  try { localStorage.setItem(LAST_SYNC_KEY, ts); } catch (e) {}
}

function b64Encode(bytes) {
  let bin = '';
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin);
}

function b64Decode(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveAesKey(passphrase, salt) {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptObject(obj, passphrase) {
  if (!crypto || !crypto.subtle) throw new Error('Web Crypto API unavailable in this browser.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(obj));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
  return { _alg: 'AES-GCM-256', _salt: b64Encode(salt), _iv: b64Encode(iv), _enc: b64Encode(cipher) };
}

async function decryptObject(encMap, passphrase) {
  if (!crypto || !crypto.subtle) throw new Error('Web Crypto API unavailable in this browser.');
  if (!encMap || !encMap._enc || !encMap._iv || !encMap._salt) throw new Error('Malformed encrypted cloud backup.');
  try {
    const key = await deriveAesKey(passphrase, b64Decode(encMap._salt));
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64Decode(encMap._iv) }, key, b64Decode(encMap._enc));
    return JSON.parse(new TextDecoder().decode(plain));
  } catch (e) {
    throw new Error('Could not decrypt backup — check your encryption passphrase.');
  }
}

const REALTIME_PREF_KEY = 'mdpl_realtime_sync_v1';
const DEVICE_ID_KEY = 'mdpl_device_id_v1';

let realtimeUnsub = null;
let realtimeActive = false;
let isApplyingRemote = false;
let lastKnownRemoteTs = '';
let pushDebounceTimer = null;
let storageHookInstalled = false;
let origSetItem = null;
let sessionPassphrase = '';
let currentStatus = { state: 'idle', msg: 'Manual sync mode', queued: 0, updatedAt: '' };

function getDeviceId() {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = 'dev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch (e) {
    return 'dev_local';
  }
}

function isRealtimeEnabled() {
  try { return localStorage.getItem(REALTIME_PREF_KEY) === '1'; } catch (e) { return false; }
}

function setRealtimePref(on) {
  try { localStorage.setItem(REALTIME_PREF_KEY, on ? '1' : '0'); } catch (e) {}
}

function isOnlineNow() {
  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.isOnline === 'function') {
      return Boolean(window.AndroidBridge.isOnline());
    }
  } catch (e) {}
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

async function emitStatus(state, msg, updatedAt) {
  let queued = 0;
  try {
    if (window.AppCache && window.AppCache.getQueueCount) {
      queued = await window.AppCache.getQueueCount();
    }
  } catch (e) {}
  currentStatus = {
    state: state || currentStatus.state,
    msg: msg || '',
    queued,
    updatedAt: updatedAt || currentStatus.updatedAt || (function () { try { return localStorage.getItem(LAST_SYNC_KEY) || ''; } catch (e) { return ''; } })(),
    realtime: realtimeActive
  };
  try {
    if (typeof window.__onCloudSyncStatus === 'function') window.__onCloudSyncStatus(currentStatus);
    window.dispatchEvent(new CustomEvent('mdpl:sync-status', { detail: currentStatus }));
  } catch (e) {}
}

function isSyncableKey(k) {
  return Boolean(
    k && k.startsWith('mdpl_') &&
    !EXCLUDED_KEYS.has(k) &&
    k !== REALTIME_PREF_KEY &&
    k !== DEVICE_ID_KEY
  );
}

function applyDataMapLocally(data, remoteTs) {
  const keys = Object.keys(data || {}).filter(isSyncableKey);
  isApplyingRemote = true;
  try {
    keys.forEach((k) => {
      const val = String(data[k]);
      if (val.length <= 400000 && localStorage.getItem(k) !== val) {
        if (origSetItem) origSetItem.call(localStorage, k, val);
        else localStorage.setItem(k, val);
      }
    });
    if (window.LabUtils && window.LabUtils.cache) window.LabUtils.cache.clear();
    if (data.mdpl_theme && window.MDPL && window.MDPL.setTheme) window.MDPL.setTheme(data.mdpl_theme);
    if (remoteTs) {
      lastKnownRemoteTs = remoteTs;
      saveLastSync(remoteTs);
    }
  } finally {
    isApplyingRemote = false;
  }
  return keys.length;
}

function scheduleAutoPush(changedKey) {
  if (!realtimeActive || isApplyingRemote) return;
  if (!isOnlineNow()) {
    if (window.AppCache && window.AppCache.enqueueSync) {
      window.AppCache.enqueueSync('local_write', changedKey).then(() => {
        emitStatus('offline', 'Offline — change queued for auto-sync');
      });
    }
    return;
  }
  clearTimeout(pushDebounceTimer);
  emitStatus('syncing', 'Syncing local change…');
  pushDebounceTimer = setTimeout(async () => {
    try {
      await window.CloudSync.pushToCloud(sessionPassphrase, { silent: true });
      if (window.AppCache && window.AppCache.clearQueue) await window.AppCache.clearQueue();
      emitStatus('live', 'Live synced across devices');
    } catch (e) {
      if (window.AppCache && window.AppCache.enqueueSync) {
        await window.AppCache.enqueueSync('retry', changedKey);
      }
      emitStatus('warn', 'Sync delayed — queued to retry');
    }
  }, 2200);
}

function installStorageHook() {
  if (storageHookInstalled) return;
  try {
    origSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      origSetItem.call(this, key, value);
      if (this === localStorage && realtimeActive && !isApplyingRemote && isSyncableKey(String(key))) {
        scheduleAutoPush(String(key));
      }
    };
    storageHookInstalled = true;
  } catch (e) {}
}

async function flushOfflineQueue() {
  if (!realtimeActive || !isOnlineNow()) return;
  let count = 0;
  try {
    if (window.AppCache && window.AppCache.getQueueCount) {
      count = await window.AppCache.getQueueCount();
    }
  } catch (e) {}
  if (count <= 0) return;
  emitStatus('syncing', `Flushing ${count} queued change(s)…`);
  try {
    await window.CloudSync.pushToCloud(sessionPassphrase, { silent: true });
    if (window.AppCache && window.AppCache.clearQueue) await window.AppCache.clearQueue();
    emitStatus('live', 'Back online — queued changes synced');
  } catch (e) {
    emitStatus('warn', 'Reconnect sync failed — will retry');
  }
}

window.addEventListener('online', () => { flushOfflineQueue(); });
window.addEventListener('offline', () => { if (realtimeActive) emitStatus('offline', 'Offline — queuing changes locally'); });
window.__mdplFlushSyncQueue = flushOfflineQueue;

window.CloudSync = {
  getLastSync() {
    try { return localStorage.getItem(LAST_SYNC_KEY) || ''; } catch (e) { return ''; }
  },
  getStatus() {
    return { ...currentStatus };
  },
  isRealtimeEnabled,
  isRealtimeActive() {
    return realtimeActive;
  },
  async getCurrentUserEmail() {
    const u = await waitForUser();
    return u ? (u.email || u.uid) : '';
  },
  async pushToCloud(passphrase, opts) {
    if (!opts || !opts.silent) checkRate('cloud_push');
    const user = await waitForUser();
    if (!user || !user.uid) throw new Error('Sign in with your Portal Login account first.');
    const pass = typeof passphrase === 'string' ? passphrase.trim() : '';
    if (pass && pass.length < 8) throw new Error('Encryption passphrase must be at least 8 characters.');
    if (pass) sessionPassphrase = pass;
    return runProtected(async () => {
      const { db, doc, setDoc } = await getFirestoreApi();
      const rawData = collectLocalData();
      const updatedAt = new Date().toISOString();
      const payload = {
        app: 'SwagatoBag-LabWorkspace',
        ownerUid: user.uid,
        deviceId: getDeviceId(),
        updatedAt,
        email: user.email || '',
        encrypted: Boolean(pass),
        data: pass ? await encryptObject(rawData, pass) : rawData
      };
      await setDoc(doc(db, 'users', user.uid, 'workspace', 'backup'), payload);
      lastKnownRemoteTs = updatedAt;
      saveLastSync(updatedAt);
      if (window.AppCache && window.AppCache.clearQueue) await window.AppCache.clearQueue();
      if (!opts || !opts.silent) emitStatus(realtimeActive ? 'live' : 'idle', 'Pushed to cloud server', updatedAt);
      return { count: Object.keys(rawData).length, updatedAt, encrypted: payload.encrypted };
    });
  },
  async pullFromCloud(passphrase) {
    checkRate('cloud_pull');
    const user = await waitForUser();
    if (!user || !user.uid) throw new Error('Sign in with your Portal Login account first.');
    const pass = typeof passphrase === 'string' ? passphrase.trim() : '';
    if (pass) sessionPassphrase = pass;
    return runProtected(async () => {
      const { db, doc, getDoc } = await getFirestoreApi();
      const snap = await getDoc(doc(db, 'users', user.uid, 'workspace', 'backup'));
      if (!snap.exists()) throw new Error('No cloud backup found yet — tap Push Local → Cloud first.');
      const payload = snap.data() || {};
      if (payload.ownerUid && payload.ownerUid !== user.uid) {
        throw new Error('Ownership check failed — refusing to restore foreign workspace data.');
      }
      let data = payload.data || {};
      if (payload.encrypted || data._enc) {
        if (!pass) throw new Error('This cloud backup is encrypted — enter your encryption passphrase to restore.');
        data = await decryptObject(data, pass);
      }
      const ts = payload.updatedAt || new Date().toISOString();
      const count = applyDataMapLocally(data, ts);
      emitStatus(realtimeActive ? 'live' : 'idle', 'Restored from cloud server', ts);
      return { count, updatedAt: ts, encrypted: Boolean(payload.encrypted) };
    });
  },
  async enableRealtimeSync(passphrase) {
    const pass = typeof passphrase === 'string' ? passphrase.trim() : '';
    if (pass && pass.length < 8) throw new Error('Encryption passphrase must be at least 8 characters.');
    if (pass) sessionPassphrase = pass;
    const user = await waitForUser();
    if (!user || !user.uid) throw new Error('Sign in with your Portal Login account first.');

    setRealtimePref(true);
    installStorageHook();

    if (realtimeUnsub) { try { realtimeUnsub(); } catch (e) {} realtimeUnsub = null; }

    const { db, doc, onSnapshot } = await getFirestoreApi();
    realtimeActive = true;
    emitStatus('syncing', 'Connecting to realtime server…');

    const myDevice = getDeviceId();
    realtimeUnsub = onSnapshot(
      doc(db, 'users', user.uid, 'workspace', 'backup'),
      async (snap) => {
        if (!snap.exists()) {
          emitStatus('live', 'Realtime connected (waiting for first push)');
          return;
        }
        const payload = snap.data() || {};
        if (payload.ownerUid && payload.ownerUid !== user.uid) return;
        const remoteTs = payload.updatedAt || '';
        // Ignore echoes from our own device or already-applied snapshots
        if (payload.deviceId === myDevice && remoteTs === lastKnownRemoteTs) {
          emitStatus('live', 'Live synced across devices', remoteTs);
          return;
        }
        if (remoteTs && lastKnownRemoteTs && remoteTs <= lastKnownRemoteTs) {
          emitStatus('live', 'Live synced across devices', remoteTs);
          return;
        }
        let data = payload.data || {};
        if (payload.encrypted || data._enc) {
          if (!sessionPassphrase) {
            emitStatus('warn', 'Encrypted cloud update received — enter passphrase');
            return;
          }
          try {
            data = await decryptObject(data, sessionPassphrase);
          } catch (e) {
            emitStatus('warn', 'Passphrase mismatch for incoming update');
            return;
          }
        }
        const count = applyDataMapLocally(data, remoteTs);
        emitStatus('live', `Live update applied (${count} stores)`, remoteTs);
        window.dispatchEvent(new CustomEvent('mdpl:cloud-updated', { detail: { count, updatedAt: remoteTs } }));
      },
      (err) => {
        if (window.LabResilience) window.LabResilience.reportError(err, 'firestore_realtime');
        emitStatus(isOnlineNow() ? 'warn' : 'offline', isOnlineNow() ? 'Realtime listener paused' : 'Offline — queuing changes locally');
      }
    );

    if (isOnlineNow()) await flushOfflineQueue();
    return true;
  },
  disableRealtimeSync() {
    setRealtimePref(false);
    realtimeActive = false;
    clearTimeout(pushDebounceTimer);
    if (realtimeUnsub) { try { realtimeUnsub(); } catch (e) {} realtimeUnsub = null; }
    emitStatus('idle', 'Manual sync mode');
  }
};

// Auto-resume realtime sync when user previously enabled it
if (isRealtimeEnabled()) {
  setTimeout(() => {
    window.CloudSync.enableRealtimeSync('').catch(() => {});
  }, 1200);
}
