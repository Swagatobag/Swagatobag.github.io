/* ==========================================================================
   Swagato Bag — Optional Firebase Firestore Multi-Device Cloud Sync
   Stores/restores all mdpl_* lab registers under users/{uid}/workspace/backup
   (explicitly excludes sensitive local keys like mdpl_update_token_v1).
   Lazy-loads Firestore v10.12.0 only when requested.
   ========================================================================== */
import { app, auth } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

const LAST_SYNC_KEY = 'mdpl_last_cloud_sync_v1';
const EXCLUDED_KEYS = new Set(['mdpl_update_token_v1', 'mdpl_last_cloud_sync_v1']);

let fsModule = null;
async function getFirestoreApi() {
  if (fsModule) return fsModule;
  const mod = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js");
  fsModule = { db: mod.getFirestore(app), ...mod };
  return fsModule;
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
    const user = await waitForUser();
    if (!user) throw new Error('Sign in with your Portal Login account first.');
    const { db, doc, setDoc } = await getFirestoreApi();
    const payload = {
      app: 'SwagatoBag-LabWorkspace',
      updatedAt: new Date().toISOString(),
      email: user.email || '',
      data: collectLocalData()
    };
    await setDoc(doc(db, 'users', user.uid, 'workspace', 'backup'), payload);
    saveLastSync(payload.updatedAt);
    return { count: Object.keys(payload.data).length, updatedAt: payload.updatedAt };
  },
  async pullFromCloud() {
    const user = await waitForUser();
    if (!user) throw new Error('Sign in with your Portal Login account first.');
    const { db, doc, getDoc } = await getFirestoreApi();
    const snap = await getDoc(doc(db, 'users', user.uid, 'workspace', 'backup'));
    if (!snap.exists()) throw new Error('No cloud backup found yet — tap Push Local → Cloud first.');
    const payload = snap.data() || {};
    const data = payload.data || {};
    const keys = Object.keys(data).filter(k => k.startsWith('mdpl_') && !EXCLUDED_KEYS.has(k));
    keys.forEach((k) => localStorage.setItem(k, String(data[k])));
    if (data.mdpl_theme && window.MDPL && window.MDPL.setTheme) window.MDPL.setTheme(data.mdpl_theme);
    const ts = payload.updatedAt || new Date().toISOString();
    saveLastSync(ts);
    return { count: keys.length, updatedAt: ts };
  }
};
