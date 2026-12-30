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

window.CloudSync = {
  getLastSync() {
    try { return localStorage.getItem(LAST_SYNC_KEY) || ''; } catch (e) { return ''; }
  },
  async getCurrentUserEmail() {
    const u = await waitForUser();
    return u ? (u.email || u.uid) : '';
  },
  async pushToCloud() {
    checkRate('cloud_push');
    const user = await waitForUser();
    if (!user || !user.uid) throw new Error('Sign in with your Portal Login account first.');
    return runProtected(async () => {
      const { db, doc, setDoc } = await getFirestoreApi();
      const payload = {
        app: 'SwagatoBag-LabWorkspace',
        ownerUid: user.uid,
        updatedAt: new Date().toISOString(),
        email: user.email || '',
        data: collectLocalData()
      };
      await setDoc(doc(db, 'users', user.uid, 'workspace', 'backup'), payload);
      saveLastSync(payload.updatedAt);
      return { count: Object.keys(payload.data).length, updatedAt: payload.updatedAt };
    });
  },
  async pullFromCloud() {
    checkRate('cloud_pull');
    const user = await waitForUser();
    if (!user || !user.uid) throw new Error('Sign in with your Portal Login account first.');
    return runProtected(async () => {
      const { db, doc, getDoc } = await getFirestoreApi();
      const snap = await getDoc(doc(db, 'users', user.uid, 'workspace', 'backup'));
      if (!snap.exists()) throw new Error('No cloud backup found yet — tap Push Local → Cloud first.');
      const payload = snap.data() || {};
      if (payload.ownerUid && payload.ownerUid !== user.uid) {
        throw new Error('Ownership check failed — refusing to restore foreign workspace data.');
      }
      const data = payload.data || {};
      const keys = Object.keys(data).filter(k => k.startsWith('mdpl_') && !EXCLUDED_KEYS.has(k));
      keys.forEach((k) => {
        const val = String(data[k]);
        if (val.length <= 400000) localStorage.setItem(k, val);
      });
      if (window.LabUtils && window.LabUtils.cache) window.LabUtils.cache.clear();
      if (data.mdpl_theme && window.MDPL && window.MDPL.setTheme) window.MDPL.setTheme(data.mdpl_theme);
      const ts = payload.updatedAt || new Date().toISOString();
      saveLastSync(ts);
      return { count: keys.length, updatedAt: ts };
    });
  }
};
