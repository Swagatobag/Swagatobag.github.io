/* ==========================================================================
   Swagato Bag — Shared Clinical Lab Utilities
   Includes: escaping, safe JSON + in-memory TTL/LRU cache (prevents N+1 reads),
   debounce, input validation/sanitization, pagination, skeleton loaders,
   secure cookie helper, toast, CSV export, and date math.
   ========================================================================== */
(function (root) {
  'use strict';

  const CACHE_MAX = 60;
  const memCache = new Map(); // key -> { val, exp }

  const cache = {
    get(key) {
      const hit = memCache.get(key);
      if (!hit) return undefined;
      if (hit.exp && Date.now() > hit.exp) {
        memCache.delete(key);
        return undefined;
      }
      // Refresh LRU order
      memCache.delete(key);
      memCache.set(key, hit);
      return hit.val;
    },
    set(key, val, ttlMs) {
      if (memCache.size >= CACHE_MAX) {
        const oldest = memCache.keys().next().value;
        if (oldest !== undefined) memCache.delete(oldest);
      }
      memCache.set(key, { val, exp: ttlMs ? Date.now() + ttlMs : 0 });
      return val;
    },
    del(key) { memCache.delete(key); },
    clear() { memCache.clear(); },
    stats() { return { entries: memCache.size, max: CACHE_MAX }; }
  };

  function debounce(fn, delayMs) {
    let timer = null;
    const d = Math.max(40, delayMs || 200);
    return function debounced(...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), d);
    };
  }

  function sanitizeText(val, maxLen) {
    const clean = String(val == null ? '' : val)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim();
    return maxLen ? clean.slice(0, maxLen) : clean;
  }

  const validate = {
    text(v, opts) {
      const o = opts || {};
      const s = sanitizeText(v, o.max || 200);
      if (o.required && !s) return { ok: false, value: '', error: (o.label || 'Field') + ' is required.' };
      if (o.min && s.length < o.min) return { ok: false, value: s, error: `${o.label || 'Field'} must be at least ${o.min} chars.` };
      return { ok: true, value: s, error: '' };
    },
    number(v, opts) {
      const o = opts || {};
      const n = Number(v);
      if (v === '' || v == null || !Number.isFinite(n)) return { ok: false, value: NaN, error: `${o.label || 'Value'} must be a valid number.` };
      if (o.min != null && n < o.min) return { ok: false, value: n, error: `${o.label || 'Value'} must be ≥ ${o.min}.` };
      if (o.max != null && n > o.max) return { ok: false, value: n, error: `${o.label || 'Value'} must be ≤ ${o.max}.` };
      return { ok: true, value: n, error: '' };
    },
    isoDate(v) {
      const s = sanitizeText(v, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return { ok: false, value: '', error: 'Use YYYY-MM-DD date format.' };
      const d = new Date(s + 'T00:00:00Z');
      return !isNaN(d.getTime()) ? { ok: true, value: s, error: '' } : { ok: false, value: '', error: 'Invalid calendar date.' };
    },
    phone(v) {
      const digits = String(v || '').replace(/\D/g, '');
      return digits.length >= 10 && digits.length <= 15
        ? { ok: true, value: digits, error: '' }
        : { ok: false, value: digits, error: 'Enter a valid 10–15 digit phone number.' };
    },
    email(v) {
      const s = sanitizeText(v, 160);
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)
        ? { ok: true, value: s, error: '' }
        : { ok: false, value: s, error: 'Enter a valid email address.' };
    }
  };

  function paginate(items, page, pageSize) {
    const arr = Array.isArray(items) ? items : [];
    const size = Math.max(1, pageSize || 15);
    const totalPages = Math.max(1, Math.ceil(arr.length / size));
    const current = Math.min(totalPages, Math.max(1, parseInt(page, 10) || 1));
    const start = (current - 1) * size;
    return {
      items: arr.slice(start, start + size),
      page: current,
      pageSize: size,
      totalItems: arr.length,
      totalPages,
      startIdx: start
    };
  }

  function renderPagination(container, meta, onChange) {
    if (!container) return;
    if (!meta || meta.totalPages <= 1) {
      container.innerHTML = '';
      container.style.display = 'none';
      return;
    }
    container.style.display = 'flex';
    container.className = 'pagination-bar';
    container.innerHTML = `
      <button type="button" class="btn-secondary pg-btn" data-pg="${meta.page - 1}" ${meta.page <= 1 ? 'disabled' : ''}>
        <i class="fa-solid fa-chevron-left"></i> Prev
      </button>
      <span class="pg-info">Page <strong>${meta.page}</strong> of ${meta.totalPages} · ${meta.totalItems} records</span>
      <button type="button" class="btn-secondary pg-btn" data-pg="${meta.page + 1}" ${meta.page >= meta.totalPages ? 'disabled' : ''}>
        Next <i class="fa-solid fa-chevron-right"></i>
      </button>
    `;
    container.querySelectorAll('[data-pg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = parseInt(btn.dataset.pg, 10);
        if (next >= 1 && next <= meta.totalPages && typeof onChange === 'function') onChange(next);
      });
    });
  }

  function renderSkeletonRows(tbody, cols, rows) {
    if (!tbody) return;
    const c = Math.max(1, cols || 5);
    const r = Math.max(1, rows || 4);
    tbody.innerHTML = Array.from({ length: r }, () =>
      `<tr>${Array.from({ length: c }, () => '<td><div class="skeleton skel-line"></div></td>').join('')}</tr>`
    ).join('');
  }

  function setSecureCookie(name, value, days) {
    if (typeof document === 'undefined') return false;
    const maxAge = Math.max(0, Math.round((days || 7) * 86400));
    const secureFlag = (typeof location !== 'undefined' && location.protocol === 'https:') ? '; Secure' : '';
    document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(String(value))}; Max-Age=${maxAge}; Path=/; SameSite=Strict${secureFlag}`;
    return true;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  function safeJSON(key, fallback) {
    const cached = cache.get('ls:' + key);
    if (cached !== undefined) return cached;
    try {
      const raw = localStorage.getItem(key);
      const val = raw ? JSON.parse(raw) : fallback;
      cache.set('ls:' + key, val, 1500); // Short 1.5s cache eliminates repeated N+1 JSON.parse loops
      return val;
    } catch (e) {
      return fallback;
    }
  }

  function saveJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      cache.set('ls:' + key, val, 1500);
      return true;
    } catch (e) {
      cache.del('ls:' + key);
      if (root.LabResilience) root.LabResilience.reportError(e, 'saveJSON:' + key);
      return false;
    }
  }

  function showToast(msg, duration = 2500) {
    let t = document.getElementById('toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.className = 'toast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), duration);
  }

  function exportCSV(filename, rows) {
    const csv = rows.map(r => r.map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function daysUntil(isoDate) {
    if (!isoDate) return NaN;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(isoDate + 'T00:00:00');
    return Math.ceil((target - today) / 86400000);
  }

  root.LabUtils = {
    esc,
    safeJSON,
    saveJSON,
    showToast,
    exportCSV,
    daysUntil,
    cache,
    debounce,
    sanitizeText,
    validate,
    paginate,
    renderPagination,
    renderSkeletonRows,
    setSecureCookie
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = root.LabUtils;
})(typeof window !== 'undefined' ? window : globalThis);
