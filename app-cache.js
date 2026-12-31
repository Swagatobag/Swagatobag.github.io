/* ==========================================================================
   Swagato Bag — Modern Persistent App Cache & Offline Sync Queue (IndexedDB)
   Stores:
     - kv:         TTL-cached runtime data & snapshots
     - sync_queue: Pending local lab updates queued while offline for Firestore
   Never stores passwords or GitHub PAT tokens.
   ========================================================================== */
(function (root) {
  'use strict';

  const DB_NAME = 'mdpl_app_cache_v1';
  const DB_VERSION = 1;
  const STORE_KV = 'kv';
  const STORE_QUEUE = 'sync_queue';

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        return reject(new Error('IndexedDB unavailable'));
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          db.createObjectStore(STORE_QUEUE, { keyPath: 'id', autoIncrement: true });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        reject(req.error || new Error('IndexedDB open failed'));
      };
    });
    return dbPromise;
  }

  async function withStore(storeName, mode, fn) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      let reqResult;
      try {
        reqResult = fn(store);
      } catch (e) {
        return reject(e);
      }
      tx.oncomplete = () => resolve(reqResult && 'result' in reqResult ? reqResult.result : reqResult);
      tx.onerror = () => reject(tx.error || new Error('IndexedDB tx failed'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB tx aborted'));
    });
  }

  async function setKV(key, value, ttlMs) {
    try {
      const exp = ttlMs ? Date.now() + ttlMs : 0;
      await withStore(STORE_KV, 'readwrite', (s) => s.put({ key: String(key), value, exp, ts: Date.now() }));
      return true;
    } catch (e) {
      return false;
    }
  }

  async function getKV(key) {
    try {
      const rec = await withStore(STORE_KV, 'readonly', (s) => s.get(String(key)));
      if (!rec) return null;
      if (rec.exp && Date.now() > rec.exp) {
        await withStore(STORE_KV, 'readwrite', (s) => s.delete(String(key)));
        return null;
      }
      return rec.value;
    } catch (e) {
      return null;
    }
  }

  async function clearKV() {
    try {
      await withStore(STORE_KV, 'readwrite', (s) => s.clear());
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---------- Offline Mutation Queue ----------
  async function enqueueSync(reason, changedKey) {
    try {
      await withStore(STORE_QUEUE, 'readwrite', (s) =>
        s.add({
          reason: String(reason || 'update').slice(0, 40),
          key: String(changedKey || '').slice(0, 80),
          ts: Date.now()
        })
      );
      return true;
    } catch (e) {
      return false;
    }
  }

  async function getQueueCount() {
    try {
      return await withStore(STORE_QUEUE, 'readonly', (s) => s.count());
    } catch (e) {
      return 0;
    }
  }

  async function clearQueue() {
    try {
      await withStore(STORE_QUEUE, 'readwrite', (s) => s.clear());
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---------- Storage & Cache Inspector / Cleaner ----------
  function formatBytes(bytes) {
    const b = Math.max(0, Number(bytes) || 0);
    if (b < 1024) return b + ' B';
    if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
    return (b / 1048576).toFixed(2) + ' MB';
  }

  async function getCacheReport() {
    let localBytes = 0;
    let localKeys = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('mdpl_')) {
          localKeys++;
          localBytes += (k.length + (localStorage.getItem(k) || '').length) * 2;
        }
      }
    } catch (e) {}

    let idbQueue = 0;
    let idbKvCount = 0;
    try {
      idbQueue = await getQueueCount();
      idbKvCount = await withStore(STORE_KV, 'readonly', (s) => s.count());
    } catch (e) {}

    let nativeCacheBytes = 0;
    try {
      if (root.AndroidBridge && typeof root.AndroidBridge.getNativeCacheBytes === 'function') {
        nativeCacheBytes = Number(root.AndroidBridge.getNativeCacheBytes()) || 0;
      }
    } catch (e) {}

    let swCaches = 0;
    let estimatedUsage = 0;
    let estimatedQuota = 0;
    try {
      if (typeof caches !== 'undefined') {
        const names = await caches.keys();
        swCaches = names.length;
      }
      if (navigator.storage && typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        estimatedUsage = est.usage || 0;
        estimatedQuota = est.quota || 0;
      }
    } catch (e) {}

    return {
      localKeys,
      localBytes,
      idbQueue,
      idbKvCount,
      swCaches,
      nativeCacheBytes,
      estimatedUsage,
      estimatedQuota
    };
  }

  async function clearRuntimeCaches() {
    await clearKV();
    if (typeof caches !== 'undefined') {
      try {
        const names = await caches.keys();
        await Promise.all(names.map((n) => caches.delete(n)));
      } catch (e) {}
    }
    try {
      if (root.AndroidBridge && typeof root.AndroidBridge.clearNativeCache === 'function') {
        root.AndroidBridge.clearNativeCache();
      }
    } catch (e) {}
    if (root.LabUtils && root.LabUtils.cache) {
      root.LabUtils.cache.clear();
    }
    return true;
  }

  async function refreshAppCache() {
    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      } catch (e) {}
    }
    try {
      if (root.AndroidBridge && typeof root.AndroidBridge.clearNativeCache === 'function') {
        root.AndroidBridge.clearNativeCache();
      }
    } catch (e) {}
    return true;
  }

  const AppCache = {
    DB_NAME,
    setKV,
    getKV,
    clearKV,
    enqueueSync,
    getQueueCount,
    clearQueue,
    getCacheReport,
    clearRuntimeCaches,
    refreshAppCache,
    formatBytes
  };

  root.AppCache = AppCache;
  if (typeof module !== 'undefined' && module.exports) module.exports = AppCache;
})(typeof window !== 'undefined' ? window : globalThis);
