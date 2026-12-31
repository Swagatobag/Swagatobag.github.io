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

window.CloudSync = {
  getLastSync() {
    try { return localStorage.getItem(LAST_SYNC_KEY) || ''; } catch (e) { return ''; }
  },
  async getCurrentUserEmail() {
    const u = await waitForUser();
    return u ? (u.email || u.uid) : '';
  },
  async pushToCloud(passphrase) {
    checkRate('cloud_push');
    const user = await waitForUser();
    if (!user || !user.uid) throw new Error('Sign in with your Portal Login account first.');
    const pass = typeof passphrase === 'string' ? passphrase.trim() : '';
    if (pass && pass.length < 8) throw new Error('Encryption passphrase must be at least 8 characters.');
    return runProtected(async () => {
      const { db, doc, setDoc } = await getFirestoreApi();
      const rawData = collectLocalData();
      const payload = {
        app: 'SwagatoBag-LabWorkspace',
        ownerUid: user.uid,
        updatedAt: new Date().toISOString(),
        email: user.email || '',
        encrypted: Boolean(pass),
        data: pass ? await encryptObject(rawData, pass) : rawData
      };
      await setDoc(doc(db, 'users', user.uid, 'workspace', 'backup'), payload);
      saveLastSync(payload.updatedAt);
      return { count: Object.keys(rawData).length, updatedAt: payload.updatedAt, encrypted: payload.encrypted };
    });
  },
  async pullFromCloud(passphrase) {
    checkRate('cloud_pull');
    const user = await waitForUser();
    if (!user || !user.uid) throw new Error('Sign in with your Portal Login account first.');
    const pass = typeof passphrase === 'string' ? passphrase.trim() : '';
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
      const keys = Object.keys(data).filter(k => k.startsWith('mdpl_') && !EXCLUDED_KEYS.has(k));
      keys.forEach((k) => {
        const val = String(data[k]);
        if (val.length <= 400000) localStorage.setItem(k, val);
      });
      if (window.LabUtils && window.LabUtils.cache) window.LabUtils.cache.clear();
      if (data.mdpl_theme && window.MDPL && window.MDPL.setTheme) window.MDPL.setTheme(data.mdpl_theme);
      const ts = payload.updatedAt || new Date().toISOString();
      saveLastSync(ts);
      return { count: keys.length, updatedAt: ts, encrypted: Boolean(payload.encrypted) };
    });
  }
};
