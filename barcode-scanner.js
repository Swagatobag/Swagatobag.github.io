/* ==========================================================================
   Swagato Bag — Reagent Barcode Scanner Module
   Shared between admin.html (Quick Add) and reagent-inventory.html.
   Supports:
     1) Live rear camera scanning (via html5-qrcode CDN, lazy-loaded)
     2) Barcode photo / image upload scanning (works on mobile & desktop)
     3) USB / Bluetooth HID handheld barcode scanners + manual paste
   Parses GS1-128 / GS1 DataMatrix / QR AIs, JSON, key=value, pipe-delimited,
   and plain Code-128 / Code-39 / EAN-13 labels with local catalog memory.
   ========================================================================== */
(function (root) {
  'use strict';

  const INV_KEY = 'mdpl_reagent_inventory_v1';
  const CATALOG_KEY = 'mdpl_barcode_catalog_v1';
  const HTML5_QRCODE_CDN = 'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js';
  const ANALYZERS = [
    'Mindray BS240E',
    'Mindray CL900i',
    'Bio-Rad D-10',
    'Bensphera H33s',
    'Erba EM200',
    'Erba H360 / Maglumi 800',
    'General Lab'
  ];
  const TEMPS = ['2–8°C', '15–25°C', '-20°C'];

  const SAMPLE_BARCODES = [
    {
      label: 'GS1 Glucose Kit',
      code: '(01)06944918001234(17)270630(10)BS24-GL09(30)2'
    },
    {
      label: 'Pipe TSH Pack',
      code: 'TSH CLIA Reagent Pack|TSH-2612|2027-04-15|1|Mindray CL900i'
    }
  ];

  // ---------- Safe Storage & Utility Fallbacks ----------
  function esc(s) {
    if (root.LabUtils && typeof root.LabUtils.esc === 'function') return root.LabUtils.esc(s);
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  function safeJSON(key, fallback) {
    if (root.LabUtils && typeof root.LabUtils.safeJSON === 'function') return root.LabUtils.safeJSON(key, fallback);
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function saveJSON(key, val) {
    if (root.LabUtils && typeof root.LabUtils.saveJSON === 'function') return root.LabUtils.saveJSON(key, val);
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (e) {
      return false;
    }
  }

  function toast(msg) {
    if (root.LabUtils && typeof root.LabUtils.showToast === 'function') {
      root.LabUtils.showToast(msg, 2800);
      return;
    }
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
    t._timer = setTimeout(() => t.classList.remove('show'), 2800);
  }

  function playBeep() {
    try {
      const AudioCtx = root.AudioContext || root.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1046.5, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
      setTimeout(() => { try { ctx.close(); } catch (e) {} }, 250);
    } catch (e) {}
  }

  // ---------- Date Parsing Helpers ----------
  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function lastDayOfMonth(year, month1to12) {
    return new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
  }

  function normalizeYYMMDD(s) {
    if (!/^\d{6}$/.test(s)) return '';
    const yy = parseInt(s.slice(0, 2), 10);
    const mm = parseInt(s.slice(2, 4), 10);
    let dd = parseInt(s.slice(4, 6), 10);
    if (mm < 1 || mm > 12) return '';
    const year = yy >= 70 ? 1900 + yy : 2000 + yy;
    const maxDay = lastDayOfMonth(year, mm);
    if (dd === 0) dd = maxDay; // GS1 rule: day 00 = last day of month
    if (dd < 1 || dd > maxDay) return '';
    return `${year}-${pad2(mm)}-${pad2(dd)}`;
  }

  function normalizeDate(raw) {
    if (!raw) return '';
    const s = String(raw).trim();
    if (/^\d{4}[-/]\d{2}[-/]\d{2}$/.test(s)) {
      const [y, m, d] = s.split(/[-/]/).map(Number);
      if (m >= 1 && m <= 12 && d >= 1 && d <= lastDayOfMonth(y, m)) {
        return `${y}-${pad2(m)}-${pad2(d)}`;
      }
      return '';
    }
    if (/^\d{2}[-/]\d{2}[-/]\d{4}$/.test(s)) {
      const [d, m, y] = s.split(/[-/]/).map(Number);
      if (m >= 1 && m <= 12 && d >= 1 && d <= lastDayOfMonth(y, m)) {
        return `${y}-${pad2(m)}-${pad2(d)}`;
      }
      return '';
    }
    if (/^\d{6}$/.test(s)) return normalizeYYMMDD(s);
    if (/^\d{8}$/.test(s)) {
      const y = parseInt(s.slice(0, 4), 10);
      const m = parseInt(s.slice(4, 6), 10);
      const d = parseInt(s.slice(6, 8), 10);
      if (y >= 2000 && y <= 2099 && m >= 1 && m <= 12 && d >= 1 && d <= lastDayOfMonth(y, m)) {
        return `${y}-${pad2(m)}-${pad2(d)}`;
      }
    }
    return '';
  }

  function matchAnalyzer(input) {
    if (!input) return '';
    const q = String(input).trim().toLowerCase();
    const exact = ANALYZERS.find((a) => a.toLowerCase() === q);
    if (exact) return exact;
    const partial = ANALYZERS.find((a) => a.toLowerCase().includes(q) || q.includes(a.toLowerCase().split(' ')[0]));
    return partial || '';
  }

  function normalizeTemp(input) {
    if (!input) return '';
    const s = String(input).toLowerCase();
    if (s.includes('-20') || s.includes('freez')) return '-20°C';
    if (s.includes('15') || s.includes('25') || s.includes('room') || s.includes('rt')) return '15–25°C';
    if (s.includes('2') || s.includes('8') || s.includes('fridg') || s.includes('cold')) return '2–8°C';
    return '';
  }

  // ---------- Barcode Catalog Memory ----------
  function getCatalog() {
    if (typeof localStorage === 'undefined') return {};
    const c = safeJSON(CATALOG_KEY, {});
    return c && typeof c === 'object' && !Array.isArray(c) ? c : {};
  }

  function saveCatalog(map) {
    if (typeof localStorage === 'undefined') return false;
    return saveJSON(CATALOG_KEY, map);
  }

  function lookupCode(code) {
    if (!code) return null;
    const cat = getCatalog();
    const clean = String(code).trim();
    return cat[clean] || cat[clean.replace(/^0+/, '')] || null;
  }

  function learnMapping(code, entry) {
    const clean = String(code || '').trim();
    if (!clean || !entry || !entry.name) return false;
    const cat = getCatalog();
    cat[clean] = {
      name: String(entry.name).trim(),
      analyzer: entry.analyzer || 'Mindray BS240E',
      temp: entry.temp || '2–8°C',
      openStab: entry.openStab || '',
      min: Number.isFinite(entry.min) ? Math.max(0, entry.min) : 1
    };
    return saveCatalog(cat);
  }

  function removeMapping(code) {
    const cat = getCatalog();
    delete cat[code];
    return saveCatalog(cat);
  }

  // ---------- GS1 & Multi-Format Reagent Barcode Parser ----------
  function parseGS1Parenthesized(s) {
    const matches = [...s.matchAll(/\((\d{2,4})\)([^()]*)/g)];
    if (!matches.length) return null;
    const out = { format: 'GS1-128 / DataMatrix', gtin: '', lot: '', expiry: '', qty: null, serial: '' };
    let hit = false;
    for (const m of matches) {
      const ai = m[1];
      const val = m[2].replace(/\x1d/g, '').trim();
      if (ai === '01' || ai === '02') { out.gtin = val; hit = true; }
      else if (ai === '17') { out.expiry = normalizeYYMMDD(val); hit = true; }
      else if (ai === '15' && !out.expiry) { out.expiry = normalizeYYMMDD(val); hit = true; }
      else if (ai === '10') { out.lot = val; hit = true; }
      else if (ai === '21') { out.serial = val; hit = true; }
      else if (ai === '30' || ai === '37') {
        const n = parseInt(val, 10);
        if (!isNaN(n) && n >= 0) out.qty = n;
        hit = true;
      }
    }
    return hit ? out : null;
  }

  function parseGS1Raw(rawStr) {
    // Strip leading AIM symbology identifier (e.g. ]C1, ]d2, ]Q3, ]e0) and leading FNC1
    let s = rawStr.replace(/^\][A-Za-z]\d/, '').replace(/^\x1d+/, '');
    // Must start with a recognized GS1 AI pattern (01 + 14 digits, or 17/15/11 + 6 digits, or 10 + sep)
    if (!/^(01\d{14}|02\d{14}|(17|15)\d{6})/.test(s)) return null;

    const out = { format: 'GS1 Raw AI', gtin: '', lot: '', expiry: '', qty: null, serial: '' };
    let i = 0;
    let guard = 0;
    let foundAny = false;

    while (i < s.length && guard++ < 25) {
      if (s[i] === '\x1d') { i++; continue; }
      const ai2 = s.slice(i, i + 2);
      const ai3 = s.slice(i, i + 3);

      // Fixed-length AIs
      if (ai2 === '01' || ai2 === '02') {
        const val = s.slice(i + 2, i + 16);
        if (/^\d{14}$/.test(val)) { out.gtin = val; i += 16; foundAny = true; continue; }
      }
      if (ai2 === '17' || ai2 === '15' || ai2 === '11' || ai2 === '13') {
        const val = s.slice(i + 2, i + 8);
        if (/^\d{6}$/.test(val)) {
          if (ai2 === '17' || (ai2 === '15' && !out.expiry)) out.expiry = normalizeYYMMDD(val);
          i += 8;
          foundAny = true;
          continue;
        }
      }
      if (ai2 === '20') { i += 4; foundAny = true; continue; }

      // Variable-length AIs terminated by \x1d or end of string
      if (ai2 === '10' || ai2 === '21' || ai2 === '30' || ai2 === '37') {
        const rest = s.slice(i + 2);
        const sepIdx = rest.indexOf('\x1d');
        const val = sepIdx >= 0 ? rest.slice(0, sepIdx) : rest;
        if (ai2 === '10') out.lot = val.trim();
        else if (ai2 === '21') out.serial = val.trim();
        else {
          const n = parseInt(val, 10);
          if (!isNaN(n) && n >= 0) out.qty = n;
        }
        foundAny = true;
        i += 2 + val.length + (sepIdx >= 0 ? 1 : 0);
        continue;
      }

      if (ai3 === '240' || ai3 === '241' || ai3 === '250') {
        const rest = s.slice(i + 3);
        const sepIdx = rest.indexOf('\x1d');
        const val = sepIdx >= 0 ? rest.slice(0, sepIdx) : rest;
        i += 3 + val.length + (sepIdx >= 0 ? 1 : 0);
        foundAny = true;
        continue;
      }

      // Unknown trailing content — stop cleanly without corrupting extracted fields
      break;
    }

    return foundAny && (out.gtin || out.lot || out.expiry) ? out : null;
  }

  function parseKeyValue(s) {
    if (!/[=:]/.test(s) || !/[;|,\n]/.test(s)) return null;
    const parts = s.split(/[;|,\n]+/).map((p) => p.trim()).filter(Boolean);
    const out = { format: 'Key-Value Label', gtin: '', name: '', analyzer: '', lot: '', temp: '', qty: null, expiry: '', openStab: '' };
    let matched = 0;
    for (const part of parts) {
      const idx = part.search(/[=:]/);
      if (idx <= 0) continue;
      const k = part.slice(0, idx).trim().toLowerCase();
      const v = part.slice(idx + 1).trim();
      if (!v) continue;
      if (/^(name|reagent|kit|item|product)$/.test(k)) { out.name = v; matched++; }
      else if (/^(lot|batch|ln)$/.test(k)) { out.lot = v; matched++; }
      else if (/^(exp|expiry|ed|useby)$/.test(k)) { out.expiry = normalizeDate(v); matched++; }
      else if (/^(qty|count|packs|units)$/.test(k)) {
        const n = parseInt(v, 10);
        if (!isNaN(n) && n >= 0) { out.qty = n; matched++; }
      } else if (/^(an|analyzer|inst|instrument|machine)$/.test(k)) { out.analyzer = matchAnalyzer(v) || v; matched++; }
      else if (/^(temp|storage|t)$/.test(k)) { out.temp = normalizeTemp(v) || v; matched++; }
      else if (/^(gtin|code|ref|sku|cat)$/.test(k)) { out.gtin = v; matched++; }
      else if (/^(stab|open|openstab)$/.test(k)) { out.openStab = v; matched++; }
    }
    return matched >= 2 ? out : null;
  }

  function parseDelimited(s) {
    if (!s.includes('|') && !s.includes(';')) return null;
    const sep = s.includes('|') ? '|' : ';';
    const parts = s.split(sep).map((p) => p.trim()).filter((p) => p.length > 0);
    if (parts.length < 2) return null;
    const out = { format: 'Delimited Label', gtin: '', name: '', analyzer: '', lot: '', temp: '', qty: null, expiry: '', openStab: '' };
    // Pattern: NAME | LOT | EXP | [QTY] | [ANALYZER] | [TEMP]
    if (parts.length === 2) {
      const d = normalizeDate(parts[1]);
      if (d) { out.lot = parts[0]; out.expiry = d; return out; }
      out.name = parts[0]; out.lot = parts[1]; return out;
    }
    out.name = parts[0];
    out.lot = parts[1];
    out.expiry = normalizeDate(parts[2]);
    if (parts[3] !== undefined) {
      const q = parseInt(parts[3], 10);
      if (!isNaN(q) && q >= 0 && /^\d+$/.test(parts[3])) out.qty = q;
      else out.analyzer = matchAnalyzer(parts[3]);
    }
    if (parts[4] !== undefined && !out.analyzer) out.analyzer = matchAnalyzer(parts[4]);
    if (parts[5] !== undefined) out.temp = normalizeTemp(parts[5]);
    return out;
  }

  function parseBarcode(rawInput, catalogOverride) {
    const rawStr = String(rawInput == null ? '' : rawInput).replace(/[\r\n\t]+/g, ' ').trim();
    const cleaned = rawStr.replace(/\x1d/g, ' ').replace(/\s+/g, ' ').trim();
    const result = {
      raw: cleaned,
      format: 'Plain Barcode',
      lookupKey: '',
      gtin: '',
      name: '',
      analyzer: '',
      lot: '',
      temp: '',
      qty: 1,
      min: 1,
      expiry: '',
      openStab: '',
      catalogMatched: false
    };
    if (!cleaned) return result;

    let parsed = null;

    // 1. JSON payload
    if (cleaned.startsWith('{') && cleaned.endsWith('}')) {
      try {
        const obj = JSON.parse(cleaned);
        parsed = {
          format: 'JSON QR Label',
          gtin: String(obj.gtin || obj.code || obj.ref || '').trim(),
          name: String(obj.name || obj.reagent || obj.kit || '').trim(),
          analyzer: matchAnalyzer(obj.analyzer || obj.instrument || ''),
          lot: String(obj.lot || obj.batch || '').trim(),
          temp: normalizeTemp(obj.temp || obj.storage || ''),
          qty: obj.qty != null ? parseInt(obj.qty, 10) : null,
          expiry: normalizeDate(obj.expiry || obj.exp || ''),
          openStab: String(obj.openStab || obj.openStability || '').trim()
        };
      } catch (e) {}
    }

    // 2. GS1 parenthesized
    if (!parsed && /\(\d{2,4}\)/.test(rawStr)) {
      parsed = parseGS1Parenthesized(rawStr);
    }

    // 3. GS1 raw AI string (with or without FNC1 \x1d)
    if (!parsed) {
      parsed = parseGS1Raw(String(rawInput).replace(/[\r\n]+/g, '').trim());
    }

    // 4. Key-value string
    if (!parsed) {
      parsed = parseKeyValue(cleaned);
    }

    // 5. Pipe / semicolon delimited
    if (!parsed) {
      parsed = parseDelimited(cleaned);
    }

    if (parsed) {
      Object.keys(parsed).forEach((k) => {
        if (parsed[k] !== null && parsed[k] !== undefined && parsed[k] !== '') result[k] = parsed[k];
      });
    } else {
      // Plain barcode (EAN-13 / UPC / Code-128 / Code-39)
      if (/^\d{8}$|^\d{12,14}$/.test(cleaned)) {
        result.format = cleaned.length === 13 ? 'EAN-13' : (cleaned.length === 14 ? 'GTIN-14' : 'UPC / Numeric');
        result.gtin = cleaned;
      } else {
        result.format = 'Code-128 / Code-39';
        result.lot = cleaned;
      }
    }

    // Determine best lookup key for catalog auto-memory
    result.lookupKey = result.gtin || (!parsed ? cleaned : '');

    // Apply catalog match if remembered
    const catalog = catalogOverride || getCatalog();
    const match = (result.gtin && (catalog[result.gtin] || catalog[result.gtin.replace(/^0+/, '')])) ||
                  (result.lookupKey && catalog[result.lookupKey]) ||
                  (cleaned && catalog[cleaned]);
    if (match) {
      result.catalogMatched = true;
      if (!result.name && match.name) result.name = match.name;
      if (!result.analyzer && match.analyzer) result.analyzer = match.analyzer;
      if (!result.temp && match.temp) result.temp = match.temp;
      if (!result.openStab && match.openStab) result.openStab = match.openStab;
      if (Number.isFinite(match.min)) result.min = match.min;
    }

    if (!Number.isFinite(result.qty) || result.qty < 0) result.qty = 1;
    if (!result.analyzer) result.analyzer = 'Mindray BS240E';
    if (!result.temp) result.temp = '2–8°C';
    return result;
  }

  // ---------- Inventory Persistence ----------
  function upsertInventoryItem(item, opts) {
    const options = opts || {};
    const list = safeJSON(INV_KEY, []);
    const qty = Math.max(0, parseInt(item.qty, 10) || 1);
    const min = Math.max(0, parseInt(item.min, 10) || 1);
    const name = String(item.name || '').trim();
    const lot = String(item.lot || '').trim();
    const analyzer = item.analyzer || 'Mindray BS240E';
    const temp = item.temp || '2–8°C';
    const expiry = String(item.expiry || '').trim();
    const openStab = String(item.openStab || '').trim();

    if (options.incrementIfExists !== false) {
      const idx = list.findIndex((it) =>
        String(it.lot || '').trim().toLowerCase() === lot.toLowerCase() &&
        String(it.name || '').trim().toLowerCase() === name.toLowerCase()
      );
      if (idx >= 0) {
        list[idx].qty = Math.max(0, (parseInt(list[idx].qty, 10) || 0) + qty);
        if (expiry && !list[idx].expiry) list[idx].expiry = expiry;
        if (openStab && !list[idx].openStab) list[idx].openStab = openStab;
        saveJSON(INV_KEY, list);
        return { saved: true, merged: true, item: list[idx] };
      }
    }

    const entry = { name, analyzer, lot, temp, qty, min, expiry, openStab };
    list.unshift(entry);
    saveJSON(INV_KEY, list);
    return { saved: true, merged: false, item: entry };
  }

  // ---------- Lazy Loader for html5-qrcode ----------
  let libPromise = null;
  function loadHtml5Qrcode() {
    if (root.Html5Qrcode) return Promise.resolve(root.Html5Qrcode);
    if (libPromise) return libPromise;
    libPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = HTML5_QRCODE_CDN;
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.onload = () => {
        if (root.Html5Qrcode) resolve(root.Html5Qrcode);
        else reject(new Error('Scanner library loaded without Html5Qrcode global.'));
      };
      s.onerror = () => {
        libPromise = null;
        reject(new Error('Could not load camera scanner library (check internet connection). Use USB/Manual tab instead.'));
      };
      document.head.appendChild(s);
    });
    return libPromise;
  }

  // ---------- Scanner Modal UI ----------
  let overlayEl = null;
  let html5Scanner = null;
  let activeMode = 'camera';
  let isScanning = false;
  let lastScanText = '';
  let lastScanTime = 0;
  let currentParsed = null;
  let currentOpts = {};
  let scanCountSession = 0;

  function ensureModal() {
    if (overlayEl) return overlayEl;
    overlayEl = document.createElement('div');
    overlayEl.id = 'reagentScanOverlay';
    overlayEl.className = 'scan-modal-overlay';
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.setAttribute('aria-modal', 'true');
    overlayEl.setAttribute('aria-labelledby', 'scanModalTitle');

    const analyzerOpts = ANALYZERS.map((a) => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
    const tempOpts = TEMPS.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
    const sampleBtns = SAMPLE_BARCODES.map((b, i) =>
      `<button type="button" class="preset-btn" data-sample-idx="${i}"><i class="fa-solid fa-flask"></i> Try: ${esc(b.label)}</button>`
    ).join('');

    overlayEl.innerHTML = `
      <div class="scan-modal-box">
        <div class="scan-modal-header">
          <div>
            <h3 id="scanModalTitle"><i class="fa-solid fa-barcode"></i> Scan Reagent Barcode</h3>
            <p class="scan-modal-sub">Supports GS1-128, DataMatrix, QR, Code-128, EAN-13 &amp; USB barcode guns</p>
          </div>
          <button type="button" class="btn-icon-sm scan-close-btn" id="scanCloseBtn" aria-label="Close scanner"><i class="fa-solid fa-xmark"></i></button>
        </div>

        <div class="scan-mode-tabs" role="tablist">
          <button type="button" class="cat-btn active" data-scan-tab="camera" role="tab"><i class="fa-solid fa-camera"></i> Live Camera</button>
          <button type="button" class="cat-btn" data-scan-tab="photo" role="tab"><i class="fa-solid fa-image"></i> Upload Photo</button>
          <button type="button" class="cat-btn" data-scan-tab="manual" role="tab"><i class="fa-solid fa-keyboard"></i> USB Gun / Paste</button>
        </div>

        <div class="scan-options-row">
          <label class="scan-check">
            <input type="checkbox" id="scanAutoSave" checked />
            <span>Auto-save to inventory on scan</span>
          </label>
          <label class="scan-check">
            <input type="checkbox" id="scanMergeLot" checked />
            <span>If Lot # exists, add Qty instead of duplicating</span>
          </label>
        </div>

        <!-- Mode: Live Camera -->
        <div id="scanPaneCamera" class="scan-pane">
          <div class="scan-camera-shell">
            <div id="scanCameraViewport"></div>
            <div id="scanCameraStatus" class="scan-status-msg">
              <i class="fa-solid fa-camera"></i> Click <strong>Start Camera</strong> to scan a reagent label.
            </div>
          </div>
          <div class="scan-camera-controls">
            <select id="scanCameraSelect" class="scan-select" style="display:none;" aria-label="Select camera"></select>
            <button type="button" class="action-btn" id="scanStartCamBtn" style="width:auto;"><i class="fa-solid fa-video"></i> Start Camera</button>
            <button type="button" class="btn-secondary" id="scanStopCamBtn" style="display:none;"><i class="fa-solid fa-stop"></i> Stop</button>
          </div>
        </div>

        <!-- Mode: Upload Photo -->
        <div id="scanPanePhoto" class="scan-pane" style="display:none;">
          <label class="scan-dropzone" for="scanPhotoInput">
            <i class="fa-solid fa-cloud-arrow-up"></i>
            <strong>Choose or take a photo of the reagent barcode</strong>
            <span>Sharp close-up photos work best for small DataMatrix or Code-128 labels</span>
            <input type="file" id="scanPhotoInput" accept="image/*" style="display:none;" />
          </label>
          <div id="scanPhotoStatus" class="scan-inline-note" style="display:none;"></div>
        </div>

        <!-- Mode: USB HID Gun / Manual -->
        <div id="scanPaneManual" class="scan-pane" style="display:none;">
          <div class="form-group">
            <label for="scanManualInput">USB / Bluetooth Scanner Input or Raw Barcode Text</label>
            <div class="scan-manual-row">
              <input type="text" id="scanManualInput" placeholder="Scan with handheld gun or paste e.g. (01)06944918001234(17)270630(10)LOT123" autocomplete="off" />
              <button type="button" class="action-btn" id="scanParseBtn" style="width:auto;"><i class="fa-solid fa-wand-magic-sparkles"></i> Parse</button>
            </div>
          </div>
          <div class="preset-pills" style="margin-top:0.55rem;">${sampleBtns}</div>
        </div>

        <!-- Session Banner -->
        <div id="scanFeedbackBanner" class="scan-feedback" style="display:none;"></div>

        <!-- Parsed Preview & Confirm Card -->
        <div id="scanPreviewCard" class="scan-preview-card" style="display:none;">
          <div class="scan-preview-head">
            <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
              <strong style="font-family:var(--font-display); font-size:0.95rem;">Decoded Label</strong>
              <span class="rule-badge badge-pass" id="scanFormatBadge">GS1</span>
              <span class="rule-badge badge-warn" id="scanCatalogBadge" style="display:none;">Remembered</span>
            </div>
            <code id="scanRawCode" class="scan-raw-code"></code>
          </div>
          <div class="scan-preview-grid">
            <div class="form-group">
              <label for="spName">Reagent Name *</label>
              <input type="text" id="spName" placeholder="e.g. Glucose HK Kit" />
            </div>
            <div class="form-group">
              <label for="spAnalyzer">Analyzer</label>
              <select id="spAnalyzer">${analyzerOpts}</select>
            </div>
            <div class="form-group">
              <label for="spLot">Lot # *</label>
              <input type="text" id="spLot" placeholder="LOT-001" />
            </div>
            <div class="form-group">
              <label for="spQty">Qty</label>
              <input type="number" id="spQty" min="0" value="1" />
            </div>
            <div class="form-group">
              <label for="spExpiry">Expiry *</label>
              <input type="date" id="spExpiry" />
            </div>
            <div class="form-group">
              <label for="spTemp">Storage</label>
              <select id="spTemp">${tempOpts}</select>
            </div>
          </div>
          <div class="scan-preview-actions">
            <span class="scan-catalog-hint" id="scanCatalogHint"></span>
            <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
              <button type="button" class="btn-secondary" id="spFillOnlyBtn"><i class="fa-solid fa-pen-to-square"></i> Fill Form Only</button>
              <button type="button" class="action-btn" id="spSaveBtn" style="width:auto;"><i class="fa-solid fa-plus"></i> Save &amp; Remember</button>
            </div>
          </div>
        </div>

        <!-- Saved Barcode Memory -->
        <details class="scan-memory-drawer" id="scanMemoryDrawer">
          <summary><i class="fa-solid fa-bookmark"></i> Remembered Barcode Catalog (<span id="scanCatalogCount">0</span>)</summary>
          <div id="scanCatalogList" class="scan-catalog-list"></div>
        </details>
      </div>
    `;

    document.body.appendChild(overlayEl);

    // Events
    overlayEl.addEventListener('click', (e) => {
      if (e.target === overlayEl) close();
    });
    document.getElementById('scanCloseBtn').addEventListener('click', close);

    overlayEl.querySelectorAll('[data-scan-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchMode(btn.dataset.scanTab));
    });

    document.getElementById('scanStartCamBtn').addEventListener('click', () => startCamera());
    document.getElementById('scanStopCamBtn').addEventListener('click', () => stopCamera());
    document.getElementById('scanCameraSelect').addEventListener('change', (e) => {
      if (isScanning) startCamera(e.target.value);
    });

    document.getElementById('scanPhotoInput').addEventListener('change', handlePhotoUpload);
    document.getElementById('scanParseBtn').addEventListener('click', () => {
      const val = document.getElementById('scanManualInput').value;
      if (!val.trim()) return showFeedback('Paste or scan a barcode string first.', 'warn');
      handleDecodedText(val, 'manual');
    });
    document.getElementById('scanManualInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const val = e.target.value;
        if (val.trim()) handleDecodedText(val, 'manual');
      }
    });

    overlayEl.querySelectorAll('[data-sample-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sample = SAMPLE_BARCODES[parseInt(btn.dataset.sampleIdx, 10)];
        document.getElementById('scanManualInput').value = sample.code;
        handleDecodedText(sample.code, 'sample');
      });
    });

    document.getElementById('spSaveBtn').addEventListener('click', saveFromPreview);
    document.getElementById('spFillOnlyBtn').addEventListener('click', () => {
      const item = readPreviewItem();
      if (typeof currentOpts.onFill === 'function') currentOpts.onFill(item);
      if (item.lookupKey && item.name) learnMapping(item.lookupKey, item);
      renderCatalogList();
      toast('Barcode details filled into form.');
      close();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && overlayEl && overlayEl.classList.contains('open')) close();
    });

    return overlayEl;
  }

  function showFeedback(msg, type) {
    const el = document.getElementById('scanFeedbackBanner');
    if (!el) return;
    el.className = `scan-feedback scan-feedback-${type || 'info'}`;
    el.innerHTML = msg;
    el.style.display = 'block';
  }

  function hideFeedback() {
    const el = document.getElementById('scanFeedbackBanner');
    if (el) el.style.display = 'none';
  }

  function switchMode(mode) {
    activeMode = mode;
    overlayEl.querySelectorAll('[data-scan-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.scanTab === mode);
    });
    document.getElementById('scanPaneCamera').style.display = mode === 'camera' ? '' : 'none';
    document.getElementById('scanPanePhoto').style.display = mode === 'photo' ? '' : 'none';
    document.getElementById('scanPaneManual').style.display = mode === 'manual' ? '' : 'none';

    if (mode !== 'camera') stopCamera();
    if (mode === 'manual') {
      setTimeout(() => {
        const inp = document.getElementById('scanManualInput');
        if (inp) inp.focus();
      }, 60);
    }
  }

  async function startCamera(deviceIdOverride) {
    const statusEl = document.getElementById('scanCameraStatus');
    const startBtn = document.getElementById('scanStartCamBtn');
    const stopBtn = document.getElementById('scanStopCamBtn');
    const selectEl = document.getElementById('scanCameraSelect');

    if (typeof location !== 'undefined' && location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
      statusEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Camera requires <strong>HTTPS</strong>. Use <em>Upload Photo</em> or <em>USB Gun / Paste</em> tab.';
      return;
    }

    statusEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Loading camera scanner...';
    startBtn.disabled = true;

    try {
      await stopCamera();
      const Html5Qrcode = await loadHtml5Qrcode();
      if (!html5Scanner) {
        const formats = root.Html5QrcodeSupportedFormats ? [
          root.Html5QrcodeSupportedFormats.CODE_128,
          root.Html5QrcodeSupportedFormats.CODE_39,
          root.Html5QrcodeSupportedFormats.CODE_93,
          root.Html5QrcodeSupportedFormats.EAN_13,
          root.Html5QrcodeSupportedFormats.EAN_8,
          root.Html5QrcodeSupportedFormats.UPC_A,
          root.Html5QrcodeSupportedFormats.UPC_E,
          root.Html5QrcodeSupportedFormats.ITF,
          root.Html5QrcodeSupportedFormats.QR_CODE,
          root.Html5QrcodeSupportedFormats.DATA_MATRIX
        ].filter((f) => f !== undefined) : undefined;
        html5Scanner = new Html5Qrcode('scanCameraViewport', formats ? { formatsToSupport: formats, verbose: false } : false);
      }

      // Populate camera list when possible
      try {
        const cams = await Html5Qrcode.getCameras();
        if (cams && cams.length > 1) {
          selectEl.innerHTML = cams.map((c) => `<option value="${esc(c.id)}">${esc(c.label || 'Camera')}</option>`).join('');
          if (deviceIdOverride) selectEl.value = deviceIdOverride;
          selectEl.style.display = '';
        }
      } catch (e) {}

      const cameraConfig = deviceIdOverride || { facingMode: 'environment' };
      await html5Scanner.start(
        cameraConfig,
        { fps: 10, qrbox: { width: 280, height: 150 }, aspectRatio: 1.777 },
        (decodedText) => {
          const now = Date.now();
          if (decodedText === lastScanText && now - lastScanTime < 2200) return;
          lastScanText = decodedText;
          lastScanTime = now;
          handleDecodedText(decodedText, 'camera');
        },
        () => {}
      );

      isScanning = true;
      statusEl.innerHTML = '<i class="fa-solid fa-circle-dot" style="color:var(--accent-emerald);"></i> Scanning live — hold barcode steady inside frame.';
      startBtn.style.display = 'none';
      stopBtn.style.display = '';
    } catch (err) {
      isScanning = false;
      const msg = (err && err.message) ? err.message : String(err || 'Camera unavailable.');
      statusEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> ${esc(msg)} Try <strong>Upload Photo</strong> or <strong>USB Gun / Paste</strong>.`;
    } finally {
      startBtn.disabled = false;
    }
  }

  async function stopCamera() {
    const startBtn = document.getElementById('scanStartCamBtn');
    const stopBtn = document.getElementById('scanStopCamBtn');
    const statusEl = document.getElementById('scanCameraStatus');
    if (html5Scanner && isScanning) {
      try { await html5Scanner.stop(); } catch (e) {}
    }
    isScanning = false;
    if (startBtn) startBtn.style.display = '';
    if (stopBtn) stopBtn.style.display = 'none';
    if (statusEl && activeMode === 'camera') {
      statusEl.innerHTML = '<i class="fa-solid fa-camera"></i> Camera stopped. Click <strong>Start Camera</strong> to resume.';
    }
  }

  async function handlePhotoUpload(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const statusEl = document.getElementById('scanPhotoStatus');
    statusEl.style.display = 'block';
    statusEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Reading barcode from image...';

    try {
      const Html5Qrcode = await loadHtml5Qrcode();
      if (!html5Scanner) {
        html5Scanner = new Html5Qrcode('scanCameraViewport', false);
      }
      const decodedText = await html5Scanner.scanFile(file, false);
      statusEl.innerHTML = `<i class="fa-solid fa-circle-check" style="color:var(--accent-emerald);"></i> Barcode read from <strong>${esc(file.name)}</strong>.`;
      handleDecodedText(decodedText, 'photo');
    } catch (err) {
      statusEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> No barcode detected in that image. Try a sharper, well-lit close-up photo, or paste the label text in <strong>USB Gun / Paste</strong>.';
    } finally {
      e.target.value = '';
    }
  }

  function fillPreview(parsed) {
    currentParsed = parsed;
    document.getElementById('scanPreviewCard').style.display = '';
    document.getElementById('scanFormatBadge').textContent = parsed.format;
    const catBadge = document.getElementById('scanCatalogBadge');
    catBadge.style.display = parsed.catalogMatched ? '' : 'none';
    document.getElementById('scanRawCode').textContent = parsed.raw.length > 52 ? parsed.raw.slice(0, 52) + '…' : parsed.raw;

    document.getElementById('spName').value = parsed.name || '';
    document.getElementById('spAnalyzer').value = ANALYZERS.includes(parsed.analyzer) ? parsed.analyzer : 'Mindray BS240E';
    document.getElementById('spLot').value = parsed.lot || '';
    document.getElementById('spQty').value = String(parsed.qty != null ? parsed.qty : 1);
    document.getElementById('spExpiry').value = parsed.expiry || '';
    document.getElementById('spTemp').value = TEMPS.includes(parsed.temp) ? parsed.temp : '2–8°C';

    const hintEl = document.getElementById('scanCatalogHint');
    if (parsed.lookupKey) {
      hintEl.innerHTML = `<i class="fa-solid fa-bookmark"></i> Key <code>${esc(parsed.lookupKey)}</code> will be remembered for instant future scans.`;
    } else {
      hintEl.textContent = 'Check details, then save to inventory.';
    }
  }

  function readPreviewItem() {
    const base = currentParsed || {};
    return {
      lookupKey: base.lookupKey || base.gtin || '',
      gtin: base.gtin || '',
      name: document.getElementById('spName').value.trim(),
      analyzer: document.getElementById('spAnalyzer').value,
      lot: document.getElementById('spLot').value.trim(),
      qty: Math.max(0, parseInt(document.getElementById('spQty').value, 10) || 1),
      min: Number.isFinite(base.min) ? base.min : 1,
      expiry: document.getElementById('spExpiry').value,
      temp: document.getElementById('spTemp').value,
      openStab: base.openStab || ''
    };
  }

  function handleDecodedText(rawText, source) {
    playBeep();
    const parsed = parseBarcode(rawText);
    fillPreview(parsed);

    const autoSave = document.getElementById('scanAutoSave').checked;
    const mergeLot = document.getElementById('scanMergeLot').checked;

    if (typeof currentOpts.onFill === 'function') {
      currentOpts.onFill(parsed);
    }

    // Only auto-save when essential fields are complete (never silently store blank names/expiry)
    if (autoSave && parsed.name && parsed.lot && parsed.expiry) {
      const res = upsertInventoryItem(parsed, { incrementIfExists: mergeLot });
      if (parsed.lookupKey) learnMapping(parsed.lookupKey, parsed);
      renderCatalogList();
      scanCountSession++;
      const actionMsg = res.merged
        ? `Updated Qty (+${parsed.qty} → <strong>${res.item.qty}</strong>) for <strong>${esc(res.item.name)}</strong> (${esc(res.item.lot)})`
        : `Added <strong>${esc(res.item.name)}</strong> (Lot <code>${esc(res.item.lot)}</code>, Qty ${res.item.qty}, Exp ${esc(res.item.expiry)}) to inventory`;
      showFeedback(`<i class="fa-solid fa-circle-check"></i> ${actionMsg}. <span style="opacity:0.8;">(${scanCountSession} this session)</span>`, 'ok');
      toast(res.merged ? `Qty updated: ${res.item.name} (${res.item.qty})` : `Added to inventory: ${res.item.name}`);
      if (source === 'manual') document.getElementById('scanManualInput').value = '';
      if (typeof currentOpts.onSaved === 'function') currentOpts.onSaved(res.item, res);
    } else {
      const missing = [];
      if (!parsed.name) missing.push('Reagent Name');
      if (!parsed.lot) missing.push('Lot #');
      if (!parsed.expiry) missing.push('Expiry');
      const note = missing.length
        ? `Please enter <strong>${missing.join(', ')}</strong> below and click <strong>Save &amp; Remember</strong>${parsed.lookupKey ? ' (future scans will auto-save!).' : '.'}`
        : `Decoded via ${esc(parsed.format)}. Review and click <strong>Save &amp; Remember</strong>.`;
      showFeedback(`<i class="fa-solid fa-circle-info"></i> ${note}`, 'info');
      const focusId = !parsed.name ? 'spName' : (!parsed.lot ? 'spLot' : (!parsed.expiry ? 'spExpiry' : 'spSaveBtn'));
      setTimeout(() => {
        const target = document.getElementById(focusId);
        if (target) target.focus();
      }, 40);
    }
  }

  function saveFromPreview() {
    const item = readPreviewItem();
    if (!item.name || !item.lot || !item.expiry) {
      showFeedback('<i class="fa-solid fa-triangle-exclamation"></i> Enter <strong>Reagent Name</strong>, <strong>Lot #</strong>, and <strong>Expiry</strong> before saving.', 'warn');
      return;
    }
    const mergeLot = document.getElementById('scanMergeLot').checked;
    const res = upsertInventoryItem(item, { incrementIfExists: mergeLot });
    if (item.lookupKey) learnMapping(item.lookupKey, item);
    renderCatalogList();
    scanCountSession++;

    const actionMsg = res.merged
      ? `Updated Qty (+${item.qty} → <strong>${res.item.qty}</strong>) for <strong>${esc(res.item.name)}</strong> (${esc(res.item.lot)})`
      : `Saved <strong>${esc(res.item.name)}</strong> (Lot <code>${esc(res.item.lot)}</code>, Qty ${res.item.qty})`;
    showFeedback(`<i class="fa-solid fa-circle-check"></i> ${actionMsg}${item.lookupKey ? ' &amp; remembered barcode!' : '.'}`, 'ok');
    toast(res.merged ? `Updated ${res.item.name} Qty → ${res.item.qty}` : `Reagent lot saved!`);

    if (typeof currentOpts.onSaved === 'function') currentOpts.onSaved(res.item, res);
    if (activeMode === 'manual') {
      const inp = document.getElementById('scanManualInput');
      if (inp) { inp.value = ''; inp.focus(); }
    }
  }

  function renderCatalogList() {
    const countEl = document.getElementById('scanCatalogCount');
    const listEl = document.getElementById('scanCatalogList');
    if (!countEl || !listEl) return;
    const cat = getCatalog();
    const entries = Object.entries(cat);
    countEl.textContent = String(entries.length);
    if (!entries.length) {
      listEl.innerHTML = '<p class="scan-empty-note">No saved barcodes yet. Scan a reagent pack and save once to auto-match it next time.</p>';
      return;
    }
    listEl.innerHTML = entries.map(([code, meta]) => `
      <div class="scan-catalog-row">
        <div>
          <strong>${esc(meta.name)}</strong>
          <div class="scan-catalog-meta"><code>${esc(code)}</code> · ${esc(meta.analyzer || '')} · ${esc(meta.temp || '')}</div>
        </div>
        <button type="button" class="btn-icon-sm" data-del-code="${esc(code)}" title="Remove mapping"><i class="fa-solid fa-trash-can"></i></button>
      </div>
    `).join('');
    listEl.querySelectorAll('[data-del-code]').forEach((btn) => {
      btn.addEventListener('click', () => {
        removeMapping(btn.dataset.delCode);
        renderCatalogList();
      });
    });
  }

  function open(opts) {
    currentOpts = opts || {};
    scanCountSession = 0;
    ensureModal();
    hideFeedback();
    document.getElementById('scanPreviewCard').style.display = 'none';
    if (currentOpts.autoSaveDefault !== undefined) {
      document.getElementById('scanAutoSave').checked = !!currentOpts.autoSaveDefault;
    }
    renderCatalogList();
    overlayEl.classList.add('open');
    document.body.style.overflow = 'hidden';
    switchMode(currentOpts.defaultTab || 'camera');
  }

  function close() {
    stopCamera();
    if (overlayEl) overlayEl.classList.remove('open');
    document.body.style.overflow = '';
  }

  const ReagentScanner = {
    INV_KEY,
    CATALOG_KEY,
    ANALYZERS,
    parseBarcode,
    normalizeDate,
    normalizeYYMMDD,
    getCatalog,
    saveCatalog,
    lookupCode,
    learnMapping,
    upsertInventoryItem,
    open,
    close
  };

  root.ReagentScanner = ReagentScanner;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ReagentScanner;
  }
})(typeof window !== 'undefined' ? window : globalThis);
