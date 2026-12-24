/* ==========================================================================
   Shared App Shell: Theme Toggle, Ctrl+K Quick Jump, Lab Branding, PWA SW
   Loaded on every HTML page. Zero external dependencies.
   ========================================================================== */
(function () {
  const THEME_KEY = 'mdpl_theme';
  const SETTINGS_KEY = 'mdpl_lab_settings_v1';

  // Apply theme immediately to avoid flash of wrong theme
  function getTheme() {
    try {
      return localStorage.getItem(THEME_KEY) || 'dark';
    } catch (e) {
      return 'dark';
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'light' ? '#f2f6fb' : '#070b14');
    }
    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
      const icon = btn.querySelector('i');
      if (icon) icon.className = theme === 'light' ? 'fa-solid fa-moon' : 'fa-solid fa-sun';
      btn.setAttribute('title', theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode');
      btn.setAttribute('aria-label', theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode');
    });
  }

  function toggleTheme() {
    const next = getTheme() === 'light' ? 'dark' : 'light';
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    applyTheme(next);
  }

  // Expose helper for settings.html and other pages
  window.MDPL = {
    getTheme,
    setTheme(t) {
      try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
      applyTheme(t);
    },
    getLabSettings() {
      const defaults = {
        labName: 'MDPL Diagnostic Laboratory',
        address: '',
        phone: '+91 8759003758',
        docPrefix: 'LAB',
        defaultStaff: 'SB'
      };
      try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
      } catch (e) {
        return defaults;
      }
    },
    saveLabSettings(obj) {
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(obj)); } catch (e) {}
    },
    openCommandPalette
  };

  // Run before DOMContentLoaded
  applyTheme(getTheme());

  // Command Palette Search Index across all 18 pages + key features
  const NAV_INDEX = [
    { title: 'Home & Portfolio', sub: 'Overview, readiness widget & all modules', href: 'index.html', icon: 'fa-house', cat: 'Home' },
    { title: 'Clinical Calculators (13 Tools)', sub: 'INR, BUN/Cr, ABG, eGFR, Lipids, Anion Gap, De Ritis, Mentzer, Unit Conv, Dilution', href: 'dashboard.html', icon: 'fa-calculator', cat: 'Login' },
    { title: 'QC Matrix & Westgard Rules', sub: 'Levey-Jennings chart, 6 rules, Sigma metric, Bias%, CV%', href: 'qc-matrix.html', icon: 'fa-chart-line', cat: 'Login' },
    { title: 'Analyzer Protocols & SOPs', sub: 'Mindray BS240E/CL900i, Bio-Rad D-10, Bensphera H33s, Erba EM200/H360, Maglumi 800', href: 'analyzers.html', icon: 'fa-microscope', cat: 'Open' },
    { title: 'Safety & BMW SOP', sub: 'Color bins, waste sorter, 1% NaOCl dilution, spill/PEP SOP, order of draw', href: 'safety-sop.html', icon: 'fa-shield-virus', cat: 'Open' },
    { title: 'NABL Critical Panic Alerts', sub: '22 panic thresholds, instant checker, verbal read-back call log', href: 'critical-alerts.html', icon: 'fa-triangle-exclamation', cat: 'Open' },
    { title: 'Verified Credentials Vault', sub: 'DMLT WBSMF record, competency matrix, downloadable brief', href: 'credentials.html', icon: 'fa-certificate', cat: 'Login' },
    { title: 'Reagent & Lot Inventory', sub: 'Lot numbers, expiry alerts, open stability, reorder stock qty', href: 'reagent-inventory.html', icon: 'fa-boxes-stacked', cat: 'Login' },
    { title: 'Cold-Chain & Temp Log', sub: 'AM/PM fridge, freezer, incubator, room temp & humidity chart', href: 'temp-log.html', icon: 'fa-temperature-low', cat: 'Login' },
    { title: 'EQAS / PT & CAPA Register', sub: 'External QC SDI Z-scores & ISO 15189 corrective actions', href: 'eqas-capa.html', icon: 'fa-clipboard-check', cat: 'Login' },
    { title: 'TAT & SLA Monitor', sub: 'STAT vs Routine turnaround times & SLA compliance chart', href: 'tat-monitor.html', icon: 'fa-stopwatch', cat: 'Login' },
    { title: 'Shift Handover & Downtime Log', sub: 'Analyzer status, tickets, pending reruns, WhatsApp brief', href: 'shift-handover.html', icon: 'fa-clipboard-list', cat: 'Login' },
    { title: 'Master Reference Intervals', sub: '35 analytes split by adult male/female, pediatric & tube matrix', href: 'reference-ranges.html', icon: 'fa-book-medical', cat: 'Open' },
    { title: 'Specimen Rejection Guide', sub: 'HIL visual bars, R-01 to R-07 criteria, notice generator', href: 'sample-rejection.html', icon: 'fa-ban', cat: 'Open' },
    { title: 'Microscopy Bench Sheet', sub: 'Urine casts/crystals, stool mount, PBS RBC morphology, Gram stain', href: 'microscopy-bench.html', icon: 'fa-bacterium', cat: 'Open' },
    { title: 'Patient Prep (EN / বাংলা / हिन्दी)', sub: 'Fasting, OGTT, 24-hr urine, MSU, sputum & stool with QR codes', href: 'patient-prep.html', icon: 'fa-person-circle-check', cat: 'Open' },
    { title: 'Printable Blank A4 Forms', sub: 'Maintenance, panic call, temp chart, spill, PEP & rejection forms', href: 'forms.html', icon: 'fa-print', cat: 'Open' },
    { title: 'Settings, Branding & Backup', sub: 'Lab name/header branding, JSON backup/restore & theme', href: 'settings.html', icon: 'fa-gear', cat: 'Open' },
    { title: 'Admin Control Panel', sub: 'Traffic monitor, quick-add hub, lab data overview & security', href: 'admin.html', icon: 'fa-user-shield', cat: 'Admin' },
    // Deep jump shortcuts
    { title: '1% NaOCl Bleach Dilution Calculator', sub: 'Safety SOP bench utility (C1V1 = C2V2)', href: 'safety-sop.html#bleachResult', icon: 'fa-flask', cat: 'Shortcut' },
    { title: 'CLSI Standard Order of Draw', sub: '6-tube draw sequence & inversions', href: 'safety-sop.html', icon: 'fa-vial-circle-check', cat: 'Shortcut' },
    { title: 'Gram Stain Protocol', sub: 'Crystal violet, iodine, decolorizer, safranin', href: 'microscopy-bench.html#gram', icon: 'fa-bacteria', cat: 'Shortcut' },
    { title: 'PBS RBC Morphology Guide', sub: 'Target cells, schistocytes, spherocytes, burr cells', href: 'microscopy-bench.html#pbs', icon: 'fa-droplet', cat: 'Shortcut' }
  ];

  let cmdOverlay = null;
  let cmdInput = null;
  let cmdList = null;
  let selectedIdx = 0;
  let currentMatches = [];

  function ensureCommandPalette() {
    if (cmdOverlay) return;
    cmdOverlay = document.createElement('div');
    cmdOverlay.className = 'cmd-overlay';
    cmdOverlay.setAttribute('role', 'dialog');
    cmdOverlay.setAttribute('aria-modal', 'true');
    cmdOverlay.setAttribute('aria-label', 'Quick Jump Search');
    cmdOverlay.innerHTML = `
      <div class="cmd-box">
        <div class="cmd-input-wrap">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input type="text" id="cmdSearchInput" placeholder="Jump to any page, calculator, SOP, or form..." autocomplete="off" />
          <button type="button" class="btn-icon-sm" id="cmdCloseBtn" aria-label="Close quick jump"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="cmd-list" id="cmdList"></div>
        <div class="cmd-foot">
          <span>Use ↑ ↓ and Enter to open</span>
          <span>Esc to close</span>
        </div>
      </div>
    `;
    document.body.appendChild(cmdOverlay);
    cmdInput = cmdOverlay.querySelector('#cmdSearchInput');
    cmdList = cmdOverlay.querySelector('#cmdList');

    cmdOverlay.addEventListener('click', (e) => {
      if (e.target === cmdOverlay) closeCommandPalette();
    });
    cmdOverlay.querySelector('#cmdCloseBtn').addEventListener('click', closeCommandPalette);
    cmdInput.addEventListener('input', () => {
      selectedIdx = 0;
      renderCmdList();
    });
    cmdInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        selectedIdx = Math.min(currentMatches.length - 1, selectedIdx + 1);
        highlightCmd();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        selectedIdx = Math.max(0, selectedIdx - 1);
        highlightCmd();
      } else if (e.key === 'Enter' && currentMatches[selectedIdx]) {
        e.preventDefault();
        window.location.href = currentMatches[selectedIdx].href;
      } else if (e.key === 'Escape') {
        closeCommandPalette();
      }
    });
  }

  function renderCmdList() {
    const q = cmdInput.value.trim().toLowerCase();
    currentMatches = NAV_INDEX.filter(item =>
      !q || (item.title + ' ' + item.sub + ' ' + item.cat).toLowerCase().includes(q)
    );
    cmdList.innerHTML = '';
    if (!currentMatches.length) {
      cmdList.innerHTML = '<div class="empty-state" style="padding:1.25rem;">No matching pages or tools.</div>';
      return;
    }
    currentMatches.forEach((item, idx) => {
      const a = document.createElement('a');
      a.href = item.href;
      a.className = 'cmd-item' + (idx === selectedIdx ? ' selected' : '');
      a.innerHTML = `
        <div class="cmd-item-left">
          <i class="fa-solid ${item.icon}"></i>
          <div>
            <div class="cmd-item-title">${item.title}</div>
            <div class="cmd-item-sub">${item.sub}</div>
          </div>
        </div>
        <span class="cmd-item-cat">${item.cat}</span>
      `;
      cmdList.appendChild(a);
    });
  }

  function highlightCmd() {
    cmdList.querySelectorAll('.cmd-item').forEach((el, idx) => {
      el.classList.toggle('selected', idx === selectedIdx);
      if (idx === selectedIdx) el.scrollIntoView({ block: 'nearest' });
    });
  }

  function openCommandPalette() {
    ensureCommandPalette();
    cmdOverlay.classList.add('open');
    cmdInput.value = '';
    selectedIdx = 0;
    renderCmdList();
    setTimeout(() => cmdInput.focus(), 10);
  }

  function closeCommandPalette() {
    if (cmdOverlay) cmdOverlay.classList.remove('open');
  }

  function injectHeaderControls() {
    const isHome = document.body.classList.contains('page-home');
    const isSettings = document.body.classList.contains('page-settings');
    const actions = document.querySelector('header:not(.hero) .nav-actions, header:not(.hero) .user-actions');

    const makeSearchBtn = () => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'app-util-btn';
      b.setAttribute('aria-label', 'Quick Jump Search');
      b.innerHTML = '<i class="fa-solid fa-magnifying-glass"></i><span class="app-kbd">Ctrl+K</span>';
      b.addEventListener('click', openCommandPalette);
      return b;
    };

    const makeThemeBtn = () => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'app-util-btn';
      b.setAttribute('data-theme-toggle', '1');
      b.innerHTML = '<i class="fa-solid fa-sun"></i>';
      b.addEventListener('click', toggleTheme);
      return b;
    };

    const makeSettingsLink = () => {
      const a = document.createElement('a');
      a.href = 'settings.html';
      a.className = 'app-util-btn';
      a.setAttribute('title', 'Lab Settings & Backup');
      a.setAttribute('aria-label', 'Lab Settings & Backup');
      a.innerHTML = '<i class="fa-solid fa-gear"></i>';
      return a;
    };

    if (actions) {
      const logoutBtn = actions.querySelector('#logoutBtn');
      const items = [makeSearchBtn(), makeThemeBtn()];
      if (!isSettings) items.push(makeSettingsLink());
      items.forEach(el => {
        if (logoutBtn) actions.insertBefore(el, logoutBtn);
        else actions.appendChild(el);
      });
    } else if (isHome) {
      const container = document.querySelector('.container');
      if (container && !document.querySelector('.home-quick-bar')) {
        const bar = document.createElement('div');
        bar.className = 'home-quick-bar';
        bar.append(makeSearchBtn(), makeThemeBtn(), makeSettingsLink());
        container.insertBefore(bar, container.firstChild);
      }
    }

    applyTheme(getTheme());
  }

  function applyLabBranding() {
    const s = window.MDPL.getLabSettings();
    // Apply custom branding to printable A4 sheets if present
    document.querySelectorAll('.print-sheet-header p').forEach(p => {
      if (s.labName && !p.dataset.branded) {
        p.dataset.branded = '1';
        const extra = [s.labName, s.address, s.phone].filter(Boolean).join(' · ');
        p.textContent = `${extra} — ${p.textContent}`;
      }
    });
    if (s.docPrefix && s.docPrefix !== 'LAB') {
      document.querySelectorAll('.print-sheet-header').forEach(h => {
        h.innerHTML = h.innerHTML.replace(/Doc ID:\s*LAB-/g, `Doc ID: ${s.docPrefix}-`);
      });
    }
    // Prefill default staff initials if empty on temp-log / shift-handover
    const ti = document.getElementById('tempInitials');
    if (ti && !ti.value && s.defaultStaff) ti.value = s.defaultStaff;
  }

  window.MDPL.applyLabBranding = applyLabBranding;

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(() => { /* ignore in dev */ });
    }
  }

  // Global keyboard shortcuts: Ctrl+K / Cmd+K (and / outside inputs)
  document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openCommandPalette();
    } else if (!typing && e.key === '/') {
      e.preventDefault();
      openCommandPalette();
    }
  });

  function recordPageView() {
    const KEY = 'mdpl_analytics_v1';
    try {
      const page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
      const today = new Date().toISOString().slice(0, 10);
      const raw = localStorage.getItem(KEY);
      const data = raw ? JSON.parse(raw) : { totalViews: 0, byPage: {}, byDate: {}, recent: [] };
      data.totalViews = (data.totalViews || 0) + 1;
      data.byPage = data.byPage || {};
      data.byDate = data.byDate || {};
      data.recent = Array.isArray(data.recent) ? data.recent : [];
      data.byPage[page] = (data.byPage[page] || 0) + 1;
      data.byDate[today] = (data.byDate[today] || 0) + 1;
      data.recent.unshift({ page, ts: new Date().toISOString() });
      if (data.recent.length > 40) data.recent.length = 40;
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) { /* storage unavailable */ }
  }

  document.addEventListener('DOMContentLoaded', () => {
    injectHeaderControls();
    applyLabBranding();
    recordPageView();
    registerServiceWorker();
  });

  window.addEventListener('load', applyLabBranding);
})();
