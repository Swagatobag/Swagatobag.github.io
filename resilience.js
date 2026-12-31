/* ==========================================================================
   Swagato Bag — Resilience, Rate Limiting & Error Monitoring Module
   Provides:
     - Circuit Breaker (CLOSED -> OPEN -> HALF_OPEN) for external API/sync calls
     - Sliding-window client-side Rate Limiter (login, sync, update checks)
     - Fetch wrapper with AbortController timeout + exponential backoff retries
     - Global Error Monitoring ring buffer (mdpl_error_log_v1, capped at 50)
   ========================================================================== */
(function (root) {
  'use strict';

  const ERR_KEY = 'mdpl_error_log_v1';
  const MAX_ERRORS = 50;
  const circuits = new Map();
  const rateBuckets = new Map();

  // ---------- Error Monitoring Ring Buffer ----------
  function readErrors() {
    try {
      const raw = localStorage.getItem(ERR_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  const SECRET_PATTERNS = [
    /github_pat_[A-Za-z0-9_]+/g,
    /\bgh[pousr]_[A-Za-z0-9]{16,}\b/g,
    /\bAIza[0-9A-Za-z_-]{20,}\b/g,
    /\bsk-(?:proj-)?[A-Za-z0-9_-]{16,}\b/g,
    /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
    /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g,
    /\bBearer\s+\S+/gi,
    /([?&]|\b)(password|passwd|pwd|secret|api[_-]?key|apikey|access[_-]?token|auth[_-]?token|id[_-]?token|token|authorization)\s*([:=])\s*(?:"[^"]*"|'[^']*'|[^\s&'",;]+)/gi
  ];

  function redactSecrets(text) {
    let out = String(text == null ? '' : text);
    for (let i = 0; i < SECRET_PATTERNS.length; i++) {
      const rx = SECRET_PATTERNS[i];
      if (i === SECRET_PATTERNS.length - 1) {
        out = out.replace(rx, '$1$2$3[REDACTED]');
      } else {
        out = out.replace(rx, '[REDACTED]');
      }
    }
    return out;
  }

  function reportError(err, context) {
    try {
      const list = readErrors();
      const msg = (err && (err.message || err.reason)) ? String(err.message || err.reason) : String(err || 'Unknown error');
      // Avoid logging noisy expected local Vercel speed-insights 404 or secret tokens
      if (msg.includes('_vercel/speed-insights')) return;
      const safeMsg = redactSecrets(msg).slice(0, 300);
      list.unshift({
        ts: new Date().toISOString(),
        page: (typeof location !== 'undefined' && location.pathname) ? (location.pathname.split('/').pop() || 'index.html') : 'node',
        context: String(context || 'runtime').slice(0, 60),
        message: safeMsg
      });
      if (list.length > MAX_ERRORS) list.length = MAX_ERRORS;
      localStorage.setItem(ERR_KEY, JSON.stringify(list));
    } catch (e) {}
  }

  function clearErrors() {
    try { localStorage.removeItem(ERR_KEY); } catch (e) {}
  }

  // ---------- Sliding-Window Rate Limiter ----------
  function rateLimit(action, maxHits, windowMs) {
    const key = String(action || 'default');
    const max = Math.max(1, maxHits || 5);
    const win = Math.max(1000, windowMs || 60000);
    const now = Date.now();
    const hits = (rateBuckets.get(key) || []).filter((t) => now - t < win);
    if (hits.length >= max) {
      rateBuckets.set(key, hits);
      const retryAfterSec = Math.ceil((win - (now - hits[0])) / 1000);
      return { allowed: false, remaining: 0, retryAfterSec };
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    return { allowed: true, remaining: max - hits.length, retryAfterSec: 0 };
  }

  // ---------- Circuit Breaker ----------
  function getCircuit(name, opts) {
    if (!circuits.has(name)) {
      circuits.set(name, {
        name,
        state: 'CLOSED', // CLOSED | OPEN | HALF_OPEN
        failures: 0,
        threshold: (opts && opts.threshold) || 3,
        cooldownMs: (opts && opts.cooldownMs) || 30000,
        nextTryAt: 0,
        lastError: ''
      });
    }
    return circuits.get(name);
  }

  async function withCircuitBreaker(name, fn, opts) {
    const cb = getCircuit(name, opts);
    const now = Date.now();
    if (cb.state === 'OPEN') {
      if (now < cb.nextTryAt) {
        const waitSec = Math.ceil((cb.nextTryAt - now) / 1000);
        const err = new Error(`Service "${name}" temporarily paused (retry in ${waitSec}s).`);
        err.code = 'CIRCUIT_OPEN';
        throw err;
      }
      cb.state = 'HALF_OPEN';
    }
    try {
      const res = await fn();
      cb.failures = 0;
      cb.state = 'CLOSED';
      cb.lastError = '';
      return res;
    } catch (err) {
      cb.failures++;
      cb.lastError = err && err.message ? err.message : String(err);
      if (cb.failures >= cb.threshold || cb.state === 'HALF_OPEN') {
        cb.state = 'OPEN';
        cb.nextTryAt = Date.now() + cb.cooldownMs;
      }
      reportError(err, `circuit:${name}`);
      throw err;
    }
  }

  function getCircuitStates() {
    return Array.from(circuits.values()).map((c) => ({
      name: c.name,
      state: c.state,
      failures: c.failures,
      lastError: c.lastError
    }));
  }

  // ---------- Fetch with Timeout + Retry + Circuit Breaker ----------
  async function safeFetch(url, options, config) {
    const cfg = config || {};
    const timeoutMs = cfg.timeoutMs || 10000;
    const retries = cfg.retries != null ? cfg.retries : 1;
    const circuitName = cfg.circuitName || (() => {
      try { return new URL(url, root.location ? root.location.href : 'https://localhost').host; } catch (e) { return 'network'; }
    })();

    return withCircuitBreaker(circuitName, async () => {
      let lastErr;
      for (let attempt = 0; attempt <= retries; attempt++) {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
        try {
          const res = await fetch(url, ctrl ? { ...(options || {}), signal: ctrl.signal } : options);
          if (timer) clearTimeout(timer);
          if (res.status >= 500 && attempt < retries) {
            await new Promise((r) => setTimeout(r, 300 * Math.pow(2, attempt)));
            continue;
          }
          return res;
        } catch (err) {
          if (timer) clearTimeout(timer);
          lastErr = err;
          if (attempt < retries) {
            await new Promise((r) => setTimeout(r, 300 * Math.pow(2, attempt)));
          }
        }
      }
      throw lastErr || new Error('Network request failed');
    }, cfg);
  }

  // ---------- Auto-Hook Browser Error Listeners ----------
  if (typeof window !== 'undefined' && !window.__mdplErrHooked) {
    window.__mdplErrHooked = true;
    window.addEventListener('error', (e) => {
      if (e && e.target && (e.target.tagName === 'SCRIPT' || e.target.tagName === 'LINK')) {
        const src = e.target.src || e.target.href || '';
        if (src && !src.includes('_vercel/speed-insights')) reportError('Resource failed: ' + src, 'resource');
        return;
      }
      reportError((e && (e.error || e.message)) || 'Script error', 'window.error');
    }, true);
    window.addEventListener('unhandledrejection', (e) => {
      reportError((e && e.reason) || 'Unhandled promise rejection', 'promise');
    });
  }

  const LabResilience = {
    ERR_KEY,
    redactSecrets,
    reportError,
    getErrors: readErrors,
    clearErrors,
    rateLimit,
    withCircuitBreaker,
    getCircuitStates,
    safeFetch
  };

  root.LabResilience = LabResilience;
  if (typeof module !== 'undefined' && module.exports) module.exports = LabResilience;
})(typeof window !== 'undefined' ? window : globalThis);
