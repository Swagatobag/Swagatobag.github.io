/* ==========================================================================
   Shared App Shell: Theme Toggle, Chart.js Theme Sync, Ctrl+K Quick Jump,
   Lab Branding (+ Optional Logo), Idle Auto-Lock, Traffic Tracker, PWA SW
   ========================================================================== */
(function () {
  const THEME_KEY = 'mdpl_theme';
  const SETTINGS_KEY = 'mdpl_lab_settings_v1';

  function getTheme() {
    try { return localStorage.getItem(THEME_KEY) || 'dark'; } catch (e) { return 'dark'; }
  }

  function syncChartsTheme(theme) {
    if (typeof window.Chart === 'undefined') return;
    const isLight = theme === 'light';
    const tickColor = isLight ? '#6e5548' : '#a99484';
    const gridColor = isLight ? 'rgba(62, 39, 28, 0.08)' : 'rgba(231, 213, 196, 0.08)';
    const legendColor = isLight ? '#2c1e17' : '#decbb9';

    if (Chart.defaults) {
      Chart.defaults.color = tickColor;
      if (Chart.defaults.borderColor !== undefined) Chart.defaults.borderColor = gridColor;
    }

    const instances = Chart.instances ? Object.values(Chart.instances) : [];
    instances.forEach((chart) => {
      if (!chart || !chart.options) return;
      if (chart.options.scales) {
        Object.values(chart.options.scales).forEach((scale) => {
          if (scale.ticks) scale.ticks.color = tickColor;
          if (scale.grid && scale.grid.display !== false) scale.grid.color = gridColor;
        });
      }
      if (chart.options.plugins && chart.options.plugins.legend && chart.options.plugins.legend.labels) {
        chart.options.plugins.legend.labels.color = legendColor;
      }
      try { chart.update('none'); } catch (e) {}
    });
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'light' ? '#faf6f1' : '#16110e');
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      const icon = btn.querySelector('i');
      if (icon) icon.className = theme === 'light' ? 'fa-solid fa-moon' : 'fa-solid fa-sun';
      btn.setAttribute('title', theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode');
      btn.setAttribute('aria-label', theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode');
    });
    syncChartsTheme(theme);
  }

  function toggleTheme() {
    const next = getTheme() === 'light' ? 'dark' : 'light';
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    applyTheme(next);
  }

  function getLabSettings() {
    const defaults = {
      labName: 'MDPL Diagnostic Laboratory',
      address: '',
      phone: '+91 8759003758',
      docPrefix: 'LAB',
      defaultStaff: 'SB',
      showLogoOnForms: false,
      logoDataUrl: '',
      autoLockMins: 30
    };
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
    } catch (e) {
      return defaults;
    }
  }

  let authState = { authorized: false, admin: false, email: '' };

  function isNavItemVisible(item) {
    if (!item) return false;
    if (item.cat === 'Login') return authState.authorized === true;
    if (item.cat === 'Admin') return authState.admin === true;
    return true;
  }

  function applyAuthState(next) {
    const authorized = Boolean(next && next.authorized);
    const admin = Boolean(next && next.admin);
    const email = authorized && next && next.email ? String(next.email).trim() : '';
    authState = { authorized, admin, email };
    if (authorized) document.documentElement.setAttribute('data-auth', 'authorized');
    else document.documentElement.removeAttribute('data-auth');
    if (admin) document.documentElement.setAttribute('data-admin', 'true');
    else document.documentElement.removeAttribute('data-admin');
    try {
      document.querySelectorAll('[data-auth-email]').forEach((el) => {
        el.textContent = email || 'Signed in';
      });
      if (navDrawerInput) {
        const count = NAV_INDEX.filter(isNavItemVisible).length;
        navDrawerInput.placeholder = `Filter ${count} modules...`;
      }
      if (navDrawerBody && navDrawerOverlay && navDrawerOverlay.classList.contains('open')) {
        renderNavDrawer(navDrawerInput ? navDrawerInput.value : '');
      }
      if (cmdList && cmdOverlay && cmdOverlay.classList.contains('open')) {
        renderCmdList();
      }
    } catch (e) {}
  }

  async function portalLogout() {
    nativeHaptic('medium');
    try {
      const [{ auth }, { signOut }] = await Promise.all([
        import('./firebase-config.js'),
        import('https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js')
      ]);
      await signOut(auth);
    } catch (e) {}
    applyAuthState({ authorized: false, admin: false, email: '' });
    closeNavDrawer();
    if (document.getElementById('authCheckOverlay')) {
      window.location.replace('index.html');
    } else if (window.AndroidBridge && typeof window.AndroidBridge.showToast === 'function') {
      window.AndroidBridge.showToast('Signed out of Portal.');
    }
  }

  window.MDPL = {
    getTheme,
    syncChartsTheme,
    setTheme(t) {
      try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
      applyTheme(t);
    },
    getAuthState() { return { ...authState }; },
    setAuthState: applyAuthState,
    logout: portalLogout,
    getLabSettings,
    saveLabSettings(obj) {
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(obj)); } catch (e) {}
    },
    openCommandPalette,
    applyLabBranding
  };

  function isAndroidApp() {
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.getAppInfo === 'function') return true;
      const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
      if (isLocal && new URLSearchParams(location.search).get('native') === '1') return true;
    } catch (e) {}
    return false;
  }

  function nativeHaptic(type) {
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.haptic === 'function') {
        window.AndroidBridge.haptic(type || 'light');
      }
    } catch (e) {}
  }

  function detectPlatform() {
    try {
      if (isAndroidApp()) document.documentElement.setAttribute('data-platform', 'android');
      else document.documentElement.removeAttribute('data-platform');
    } catch (e) {}
  }

  window.MDPL.isAndroidApp = isAndroidApp;
  window.MDPL.haptic = nativeHaptic;

  detectPlatform();
  applyTheme(getTheme());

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
    { title: 'Delta Check & Plausibility Tool', sub: 'Previous vs current result swing auditor before report release', href: 'delta-check.html', icon: 'fa-code-compare', cat: 'Login' },
    { title: 'Calibration, PM & AMC Tracker', sub: 'Pipettes, centrifuges, thermometers & analyzer service due dates', href: 'calibration-amc.html', icon: 'fa-screwdriver-wrench', cat: 'Login' },
    { title: 'Staff Training & Vaccination Log', sub: 'Hep B doses, Anti-HBs titer, competency & biosafety renewals', href: 'staff-compliance.html', icon: 'fa-user-check', cat: 'Login' },
    { title: 'Phlebotomy Tube Planner', sub: 'Pick tests → exact tubes, volume mL, order of draw & transport rules', href: 'phlebotomy-planner.html', icon: 'fa-syringe', cat: 'Open' },
    { title: 'Lab Test Menu & Quote Builder', sub: 'Searchable test directory, editable rates & WhatsApp estimate', href: 'test-directory.html', icon: 'fa-list-check', cat: 'Open' },
    { title: 'Master Reference Intervals', sub: '35 analytes split by adult male/female, pediatric & tube matrix', href: 'reference-ranges.html', icon: 'fa-book-medical', cat: 'Open' },
    { title: 'Specimen Rejection Guide', sub: 'HIL visual bars, R-01 to R-07 criteria, notice generator', href: 'sample-rejection.html', icon: 'fa-ban', cat: 'Open' },
    { title: 'Microscopy Bench Sheet', sub: 'Urine casts/crystals, stool mount, PBS RBC morphology, Gram stain', href: 'microscopy-bench.html', icon: 'fa-bacterium', cat: 'Open' },
    { title: 'Patient Prep (EN / বাংলা / हिन्दी)', sub: 'Fasting, OGTT, 24-hr urine, MSU, sputum & stool with QR codes', href: 'patient-prep.html', icon: 'fa-person-circle-check', cat: 'Open' },
    { title: 'Printable Blank A4 Forms', sub: 'Maintenance, panic call, temp chart, spill, PEP & rejection forms', href: 'forms.html', icon: 'fa-print', cat: 'Open' },
    { title: 'Settings, Branding & Backup', sub: 'Lab name/logo branding, auto-lock, JSON backup/restore & theme', href: 'settings.html', icon: 'fa-gear', cat: 'Open' },
    { title: 'Admin Control Panel', sub: 'Traffic monitor, NABL audit pack, quick-add hub & security', href: 'admin.html', icon: 'fa-user-shield', cat: 'Admin' },
    { title: 'WBC Differential Counter', sub: 'Touch 100/200/500-cell smear counter with ANC/ALC, nRBC & LIMS copy', href: 'diff-counter.html', icon: 'fa-droplet', cat: 'Open' },
    { title: 'Outsource / Referral Tracker', sub: 'Send-out samples, partner labs, overdue alerts & WhatsApp follow-up', href: 'outsource-log.html', icon: 'fa-truck-fast', cat: 'Login' },
    { title: 'Daily Billing Register', sub: 'Cash/UPI/Card collection ledger, discounts, dues & day-end tally', href: 'billing-register.html', icon: 'fa-indian-rupee-sign', cat: 'Login' },
    { title: 'Home Collection Schedule', sub: 'Phlebotomist visits, fasting flag, call button & WhatsApp confirm', href: 'home-collection.html', icon: 'fa-house-medical', cat: 'Login' },
    { title: 'Lot-to-Lot Comparison', sub: 'ISO 15189 paired old/new lot bias, r, regression & verdict', href: 'lot-comparison.html', icon: 'fa-scale-balanced', cat: 'Login' },
    { title: 'QR Label Printer', sub: 'Printable A4 QR reagent & vial stickers scannable into inventory', href: 'label-printer.html', icon: 'fa-qrcode', cat: 'Open' }
  ];

  let cmdOverlay = null, cmdInput = null, cmdList = null, selectedIdx = 0, currentMatches = [];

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

    cmdOverlay.addEventListener('click', (e) => { if (e.target === cmdOverlay) closeCommandPalette(); });
    cmdOverlay.querySelector('#cmdCloseBtn').addEventListener('click', closeCommandPalette);
    let cmdDebounceTimer = null;
    cmdInput.addEventListener('input', () => {
      selectedIdx = 0;
      clearTimeout(cmdDebounceTimer);
      cmdDebounceTimer = setTimeout(renderCmdList, 140);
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
    currentMatches = NAV_INDEX.filter(item => isNavItemVisible(item) && (!q || (item.title + ' ' + item.sub + ' ' + item.cat).toLowerCase().includes(q)));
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

  let navDrawerOverlay = null, navDrawerInput = null, navDrawerBody = null;

  const DRAWER_GROUPS = [
    {
      label: 'Overview & Core Clinical',
      items: ['index.html', 'dashboard.html', 'qc-matrix.html', 'analyzers.html', 'safety-sop.html', 'critical-alerts.html', 'credentials.html']
    },
    {
      label: 'Lab Operations (Portal Login)',
      items: ['reagent-inventory.html', 'temp-log.html', 'eqas-capa.html', 'tat-monitor.html', 'shift-handover.html', 'delta-check.html', 'lot-comparison.html', 'outsource-log.html', 'billing-register.html', 'home-collection.html', 'calibration-amc.html', 'staff-compliance.html']
    },
    {
      label: 'Bench & Patient Tools',
      items: ['diff-counter.html', 'label-printer.html', 'phlebotomy-planner.html', 'test-directory.html', 'reference-ranges.html', 'sample-rejection.html', 'microscopy-bench.html', 'patient-prep.html', 'forms.html']
    },
    {
      label: 'System & Admin',
      items: ['settings.html', 'admin.html']
    }
  ];

  function currentPageFile() {
    const f = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    return f.includes('.') ? f : (f + '.html');
  }

  function renderNavDrawer(filterText) {
    if (!navDrawerBody) return;
    const q = (filterText || '').trim().toLowerCase();
    const cur = currentPageFile();
    const byHref = {};
    NAV_INDEX.forEach((it) => { byHref[it.href.toLowerCase()] = it; });

    if (navDrawerInput) {
      const visibleCount = NAV_INDEX.filter(isNavItemVisible).length;
      navDrawerInput.placeholder = `Filter ${visibleCount} modules...`;
    }

    let html = '';
    DRAWER_GROUPS.forEach((grp) => {
      const matched = grp.items
        .map((href) => byHref[href])
        .filter((it) => it && isNavItemVisible(it) && (!q || (it.title + ' ' + it.sub + ' ' + it.cat).toLowerCase().includes(q)));
      if (!matched.length) return;
      html += `<div class="nd-group-label">${grp.label}</div>`;
      matched.forEach((it) => {
        const active = it.href.toLowerCase() === cur ? ' active' : '';
        const lockBadge = it.cat === 'Login' ? '<span class="nd-badge">Login</span>' : (it.cat === 'Admin' ? '<span class="nd-badge nd-badge-admin">Admin</span>' : '');
        html += `
          <a href="${it.href}" class="nd-link${active}">
            <i class="fa-solid ${it.icon}"></i>
            <span class="nd-link-title">${it.title}</span>
            ${lockBadge}
          </a>`;
      });
    });
    navDrawerBody.innerHTML = html || '<div class="nd-empty">No matching pages.</div>';
  }

  function syncDrawerToggles() {
    if (!navDrawerOverlay) return;
    const tBtn = navDrawerOverlay.querySelector('#ndThemeBtn');
    const light = getTheme() === 'light';
    if (tBtn) {
      tBtn.innerHTML = light
        ? '<i class="fa-solid fa-moon"></i> Dark Mode'
        : '<i class="fa-solid fa-sun"></i> Light Mode';
    }
    const dBtn = navDrawerOverlay.querySelector('#nd3dBtn');
    const on3d = !(window.MDPL3D && window.MDPL3D.isEnabled && !window.MDPL3D.isEnabled());
    if (dBtn) {
      dBtn.classList.toggle('active', on3d);
      dBtn.innerHTML = on3d
        ? '<i class="fa-solid fa-cube"></i> 3D On'
        : '<i class="fa-regular fa-square"></i> 3D Off';
    }
  }

  function ensureNavDrawer() {
    if (navDrawerOverlay) return;
    navDrawerOverlay = document.createElement('div');
    navDrawerOverlay.id = 'appNavDrawerOverlay';
    navDrawerOverlay.className = 'nav-drawer-overlay';
    navDrawerOverlay.setAttribute('aria-hidden', 'true');
    navDrawerOverlay.innerHTML = `
      <aside class="nav-drawer-panel" role="dialog" aria-modal="true" aria-label="Navigation Menu">
        <div class="nd-header">
          <a href="index.html" class="nd-brand">
            <i class="fa-solid fa-flask-vial"></i>
            <span>Lab Workspace</span>
          </a>
          <button type="button" class="btn-icon-sm nd-close" id="ndCloseBtn" aria-label="Close menu">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        <div class="nd-search-wrap">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input type="text" id="ndSearchInput" placeholder="Filter modules..." autocomplete="off" />
        </div>
        <nav class="nd-body" id="ndBody"></nav>
        <div class="nd-dl-wrap" data-web-only>
          <a href="https://github.com/Swagatobag/Swagatobag.github.io/releases/download/latest/LabWorkspace.apk" download="LabWorkspace.apk" class="nd-dl-btn">
            <i class="fa-brands fa-android"></i> Download Android App (APK)
          </a>
        </div>
        <div class="nd-logout-wrap" data-auth-required>
          <div class="nd-logout-meta"><i class="fa-solid fa-circle-check"></i> <span data-auth-email>Signed in</span></div>
          <button type="button" class="nd-logout-btn" id="ndLogoutBtn">
            <i class="fa-solid fa-right-from-bracket"></i> Portal Logout
          </button>
        </div>
        <div class="nd-footer">
          <button type="button" class="nd-foot-btn" id="ndThemeBtn"><i class="fa-solid fa-sun"></i> Light Mode</button>
          <button type="button" class="nd-foot-btn active" id="nd3dBtn"><i class="fa-solid fa-cube"></i> 3D On</button>
        </div>
      </aside>
    `;
    document.body.appendChild(navDrawerOverlay);
    navDrawerInput = navDrawerOverlay.querySelector('#ndSearchInput');
    navDrawerBody = navDrawerOverlay.querySelector('#ndBody');

    const ndLogoutBtn = navDrawerOverlay.querySelector('#ndLogoutBtn');
    if (ndLogoutBtn) {
      ndLogoutBtn.addEventListener('click', () => portalLogout());
    }
    if (authState.email) {
      navDrawerOverlay.querySelectorAll('[data-auth-email]').forEach((el) => { el.textContent = authState.email; });
    }

    navDrawerOverlay.addEventListener('click', (e) => {
      if (e.target === navDrawerOverlay) closeNavDrawer();
    });
    navDrawerOverlay.querySelector('#ndCloseBtn').addEventListener('click', closeNavDrawer);
    let ndDebounceTimer = null;
    navDrawerInput.addEventListener('input', () => {
      clearTimeout(ndDebounceTimer);
      ndDebounceTimer = setTimeout(() => renderNavDrawer(navDrawerInput.value), 140);
    });
    navDrawerOverlay.querySelector('#ndThemeBtn').addEventListener('click', () => {
      toggleTheme();
      syncDrawerToggles();
    });
    navDrawerOverlay.querySelector('#nd3dBtn').addEventListener('click', () => {
      if (window.MDPL3D && typeof window.MDPL3D.setEnabled === 'function') {
        window.MDPL3D.setEnabled(!window.MDPL3D.isEnabled());
        syncDrawerToggles();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && navDrawerOverlay.classList.contains('open')) closeNavDrawer();
    });
  }

  function openNavDrawer() {
    ensureNavDrawer();
    navDrawerInput.value = '';
    renderNavDrawer('');
    syncDrawerToggles();
    navDrawerOverlay.classList.add('open');
    navDrawerOverlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeNavDrawer() {
    if (!navDrawerOverlay) return;
    navDrawerOverlay.classList.remove('open');
    navDrawerOverlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function injectHeaderControls() {
    const isHome = document.body.classList.contains('page-home');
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

    const makeMenuBtn = () => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'app-util-btn hamburger-btn';
      b.setAttribute('aria-label', 'Open navigation menu');
      b.setAttribute('title', 'Menu');
      b.innerHTML = '<i class="fa-solid fa-bars"></i>';
      b.addEventListener('click', openNavDrawer);
      return b;
    };

    if (actions) {
      document.body.classList.add('has-hamburger-header');
      const logoutBtn = actions.querySelector('#logoutBtn');
      const items = [makeSearchBtn(), makeThemeBtn(), makeMenuBtn()];
      items.forEach((el) => {
        if (logoutBtn && el.classList.contains('hamburger-btn')) {
          actions.appendChild(el);
        } else if (logoutBtn) {
          actions.insertBefore(el, logoutBtn);
        } else {
          actions.appendChild(el);
        }
      });
    } else if (isHome) {
      const container = document.querySelector('.container');
      if (container && !document.querySelector('.home-quick-bar')) {
        const bar = document.createElement('div');
        bar.className = 'home-quick-bar home-clean-bar';
        const brandChip = document.createElement('span');
        brandChip.className = 'home-bar-brand';
        brandChip.innerHTML = '<i class="fa-solid fa-flask-vial"></i> Lab Workspace';
        const rightWrap = document.createElement('div');
        rightWrap.className = 'home-bar-actions';
        rightWrap.append(makeSearchBtn(), makeThemeBtn(), makeMenuBtn());
        bar.append(brandChip, rightWrap);
        container.insertBefore(bar, container.firstChild);
      }
    }

    applyTheme(getTheme());
  }

  function applyLabBranding() {
    const s = getLabSettings();
    const logoSrc = s.logoDataUrl || (s.showLogoOnForms ? 'assets/logo.webp' : '');
    document.querySelectorAll('.print-sheet-header').forEach((header) => {
      const p = header.querySelector('p');
      if (p && s.labName && !p.dataset.branded) {
        p.dataset.branded = '1';
        const extra = [s.labName, s.address, s.phone].filter(Boolean).join(' · ');
        p.textContent = `${extra} — ${p.textContent}`;
      }
      if (s.docPrefix && s.docPrefix !== 'LAB' && !header.dataset.prefixDone) {
        header.dataset.prefixDone = '1';
        header.innerHTML = header.innerHTML.replace(/Doc ID:\s*LAB-/g, `Doc ID: ${s.docPrefix}-`);
      }
      if (logoSrc && !header.querySelector('.print-brand-logo')) {
        const img = document.createElement('img');
        img.src = logoSrc;
        img.alt = s.labName || 'Lab logo';
        img.className = 'print-brand-logo';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.width = 54;
        img.height = 54;
        header.insertBefore(img, header.firstChild);
      }
    });
    const ti = document.getElementById('tempInitials');
    if (ti && !ti.value && s.defaultStaff) ti.value = s.defaultStaff;
  }

  function setupIdleAutoLock() {
    // Only protect authenticated workspace pages (those with #authCheckOverlay)
    if (!document.getElementById('authCheckOverlay')) return;
    const mins = parseInt(getLabSettings().autoLockMins, 10);
    if (!mins || mins <= 0) return;

    const timeoutMs = mins * 60 * 1000;
    let timer = null;
    let lockEl = null;

    function showLock() {
      if (!lockEl) {
        lockEl = document.createElement('div');
        lockEl.className = 'idle-lock-overlay';
        lockEl.innerHTML = `
          <div class="idle-lock-card">
            <i class="fa-solid fa-lock" style="font-size:2rem; color:var(--accent-cyan);"></i>
            <h2 style="font-family:var(--font-display); font-size:1.35rem;">Session Paused (${mins}m Idle)</h2>
            <p style="font-size:0.86rem; color:var(--text-muted);">Screen blurred for bench privacy. Resume working or return to Home.</p>
            <div class="toolbar-actions" style="justify-content:center;">
              <button type="button" class="action-btn" style="width:auto;" id="idleUnlockBtn"><i class="fa-solid fa-unlock"></i> Resume Session</button>
              <a href="index.html" class="btn-secondary">Home</a>
            </div>
          </div>
        `;
        document.body.appendChild(lockEl);
        lockEl.querySelector('#idleUnlockBtn').addEventListener('click', () => {
          lockEl.classList.remove('active');
          resetTimer();
        });
      }
      lockEl.classList.add('active');
    }

    function resetTimer() {
      clearTimeout(timer);
      if (lockEl && lockEl.classList.contains('active')) return;
      timer = setTimeout(showLock, timeoutMs);
    }

    ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'].forEach((evt) => {
      document.addEventListener(evt, resetTimer, { passive: true });
    });
    resetTimer();
  }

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
    } catch (e) {}
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController && !refreshing) {
          refreshing = true;
          window.location.reload();
        }
      });
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => { try { reg.update(); } catch (e) {} })
        .catch(() => {});
    }
  }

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

  function load3DEngine() {
    if (window.MDPL3D || document.querySelector('script[src*="effects-3d.js"]')) return;
    const s = document.createElement('script');
    s.src = 'effects-3d.js?v=20270102-ec';
    s.defer = true;
    document.head.appendChild(s);
  }

  function loadVoiceHelper() {
    if (!document.querySelector('[data-voice], #tempNote, #shReruns, #shCallbacks, #shNotes, #hoNote, #callClinician, #qa_t_note')) return;
    if (document.querySelector('script[src*="voice-input.js"]')) return;
    const s = document.createElement('script');
    s.src = 'voice-input.js';
    s.defer = true;
    document.head.appendChild(s);
  }

  function loadCoreHelpers() {
    if (!window.LabResilience && !document.querySelector('script[src*="resilience.js"]')) {
      const s = document.createElement('script');
      s.src = 'resilience.js';
      s.defer = true;
      document.head.appendChild(s);
    }
    if (!window.LabUtils && !document.querySelector('script[src*="utils.js"]')) {
      const s = document.createElement('script');
      s.src = 'utils.js';
      s.defer = true;
      document.head.appendChild(s);
    }
    if (!window.AppCache && !document.querySelector('script[src*="app-cache.js"]')) {
      const s = document.createElement('script');
      s.src = 'app-cache.js';
      s.defer = true;
      document.head.appendChild(s);
    }
    try {
      if (localStorage.getItem('mdpl_realtime_sync_v1') === '1' && !window.CloudSync && !document.querySelector('script[src*="cloud-sync.js"]')) {
        const s = document.createElement('script');
        s.type = 'module';
        s.src = 'cloud-sync.js';
        document.head.appendChild(s);
      }
    } catch (e) {}
  }

  window.__onNetworkChange = function (online) {
    try {
      const pill = document.getElementById('m3OfflinePill');
      if (pill) pill.style.display = online ? 'none' : 'inline-flex';
      if (online && typeof window.__mdplFlushSyncQueue === 'function') {
        window.__mdplFlushSyncQueue();
      }
      window.dispatchEvent(new Event(online ? 'online' : 'offline'));
    } catch (e) {}
  };

  function runDailyAutoBackup() {
    try {
      const KEY = 'mdpl_auto_backup_v1';
      const prevRaw = localStorage.getItem(KEY);
      const prev = prevRaw ? JSON.parse(prevRaw) : null;
      if (prev && prev.ts && (Date.now() - new Date(prev.ts).getTime()) < 86400000) return;
      const data = {};
      let approxBytes = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith('mdpl_')) continue;
        if (k === KEY || k === 'mdpl_update_token_v1' || k === 'mdpl_error_log_v1') continue;
        const v = localStorage.getItem(k) || '';
        approxBytes += k.length + v.length;
        if (approxBytes > 1200000) return; // safety cap (~1.2 MB)
        data[k] = v;
      }
      if (!Object.keys(data).length) return;
      localStorage.setItem(KEY, JSON.stringify({ ts: new Date().toISOString(), count: Object.keys(data).length, data }));
    } catch (e) {}
  }

  function initAuthVisibilitySync() {
    if (window.__mdplAuthSynced) return;
    // index.html updates MDPL.setAuthState directly from its own Firebase Auth module
    if (document.body.classList.contains('page-home')) return;
    window.__mdplAuthSynced = true;
    (async () => {
      try {
        const [{ auth }, { isAdmin, isAuthorizedUser }, { onAuthStateChanged }] = await Promise.all([
          import('./firebase-config.js'),
          import('./auth-config.js'),
          import('https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js')
        ]);
        onAuthStateChanged(auth, (user) => {
          const authorized = Boolean(user && isAuthorizedUser(user));
          const admin = Boolean(user && isAdmin(user));
          applyAuthState({ authorized, admin, email: authorized && user.email ? user.email : '' });
        });
      } catch (e) {
        // Offline or blocked: remain fail-closed (hidden)
        applyAuthState({ authorized: false, admin: false, email: '' });
      }
    })();
  }

  const M3_SHORT_TITLES = {
    'index.html': 'Lab Workspace',
    'analyzers.html': 'Analyzers',
    'critical-alerts.html': 'Panic Alerts',
    'safety-sop.html': 'Safety & BMW',
    'settings.html': 'Settings',
    'diff-counter.html': 'Diff Counter',
    'label-printer.html': 'Label Printer',
    'phlebotomy-planner.html': 'Tube Planner',
    'test-directory.html': 'Test Menu',
    'reference-ranges.html': 'Ref Ranges',
    'sample-rejection.html': 'Rejections',
    'microscopy-bench.html': 'Microscopy',
    'patient-prep.html': 'Patient Prep',
    'forms.html': 'Print Forms',
    'dashboard.html': 'Calculators',
    'qc-matrix.html': 'QC Matrix',
    'credentials.html': 'Credentials',
    'reagent-inventory.html': 'Inventory',
    'temp-log.html': 'Temp Log',
    'eqas-capa.html': 'EQAS & CAPA',
    'tat-monitor.html': 'TAT Monitor',
    'shift-handover.html': 'Handover',
    'delta-check.html': 'Delta Check',
    'calibration-amc.html': 'Calibration',
    'staff-compliance.html': 'Staff Log',
    'outsource-log.html': 'Outsource',
    'billing-register.html': 'Billing',
    'home-collection.html': 'Home Visits',
    'lot-comparison.html': 'Lot Compare',
    'admin.html': 'Admin Panel'
  };

  function getNativePageTitle() {
    const cur = currentPageFile();
    if (M3_SHORT_TITLES[cur]) return M3_SHORT_TITLES[cur];
    const match = NAV_INDEX.find((it) => it.href.toLowerCase() === cur);
    if (match) {
      return match.title.replace(/\s*\([^)]*\)\s*/g, ' ').split('&')[0].trim().slice(0, 20);
    }
    return document.title.split('|')[0].trim().slice(0, 20) || 'Lab Workspace';
  }

  function injectNativeAndroidShell() {
    if (!isAndroidApp() || document.getElementById('m3BottomNav')) return;
    const cur = currentPageFile();
    const isHome = cur === 'index.html';
    const titleText = getNativePageTitle();

    // 1. Native Material 3 Top App Bar
    const topBar = document.createElement('div');
    topBar.id = 'm3TopBar';
    topBar.className = 'm3-top-bar';
    const leftHtml = isHome
      ? `<div class="m3-top-brand"><span class="m3-brand-icon"><i class="fa-solid fa-flask-vial"></i></span><span class="m3-top-title">Lab Workspace</span><span class="m3-offline-pill" id="m3OfflinePill" style="display:none;">Offline</span></div>`
      : `<button type="button" class="m3-icon-btn m3-back-btn" id="m3BackBtn" aria-label="Back"><i class="fa-solid fa-arrow-left"></i></button><span class="m3-top-title m3-sub-title">${titleText}</span>`;

    topBar.innerHTML = `
      <div class="m3-top-left">${leftHtml}</div>
      <div class="m3-top-actions">
        <button type="button" class="m3-icon-btn" id="m3SearchBtn" aria-label="Search"><i class="fa-solid fa-magnifying-glass"></i></button>
        <button type="button" class="m3-icon-btn" data-theme-toggle="1" id="m3ThemeBtn" aria-label="Toggle Theme"><i class="fa-solid fa-sun"></i></button>
        <button type="button" class="m3-icon-btn" id="m3MenuTopBtn" aria-label="Menu"><i class="fa-solid fa-ellipsis-vertical"></i></button>
      </div>
    `;
    document.body.appendChild(topBar);

    const backBtn = topBar.querySelector('#m3BackBtn');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        nativeHaptic('light');
        if (history.length > 1) history.back();
        else location.href = 'index.html';
      });
    }
    topBar.querySelector('#m3SearchBtn').addEventListener('click', () => { nativeHaptic('light'); openCommandPalette(); });
    topBar.querySelector('#m3ThemeBtn').addEventListener('click', () => { nativeHaptic('light'); toggleTheme(); });
    topBar.querySelector('#m3MenuTopBtn').addEventListener('click', () => { nativeHaptic('light'); openNavDrawer(); });

    // 2. Native Material 3 Bottom Navigation Bar (public tabs only; authorized tools inside Menu)
    const tabs = [
      { id: 'home', label: 'Home', icon: 'fa-house', href: 'index.html' },
      { id: 'analyzers', label: 'Analyzers', icon: 'fa-microscope', href: 'analyzers.html' },
      { id: 'alerts', label: 'Alerts', icon: 'fa-triangle-exclamation', href: 'critical-alerts.html' },
      { id: 'settings', label: 'Settings', icon: 'fa-gear', href: 'settings.html' },
      { id: 'menu', label: 'Menu', icon: 'fa-grip', action: 'menu' }
    ];

    const nav = document.createElement('nav');
    nav.id = 'm3BottomNav';
    nav.className = 'm3-bottom-nav';
    nav.setAttribute('aria-label', 'App Navigation');
    nav.innerHTML = tabs.map((t) => {
      const active = t.href && t.href.toLowerCase() === cur ? ' active' : '';
      if (t.action === 'menu') {
        return `<button type="button" class="m3-nav-item" id="m3BottomMenuBtn">
          <span class="m3-nav-pill"><i class="fa-solid ${t.icon}"></i></span>
          <span class="m3-nav-label">${t.label}</span>
        </button>`;
      }
      return `<a href="${t.href}" class="m3-nav-item${active}">
        <span class="m3-nav-pill"><i class="fa-solid ${t.icon}"></i></span>
        <span class="m3-nav-label">${t.label}</span>
      </a>`;
    }).join('');
    document.body.appendChild(nav);

    nav.querySelectorAll('a.m3-nav-item').forEach((a) => {
      a.addEventListener('click', () => nativeHaptic('light'));
    });
    const bottomMenuBtn = nav.querySelector('#m3BottomMenuBtn');
    if (bottomMenuBtn) {
      bottomMenuBtn.addEventListener('click', () => { nativeHaptic('light'); openNavDrawer(); });
    }

    // 3. Offline status pill updater
    function syncOfflinePill() {
      const pill = document.getElementById('m3OfflinePill');
      if (!pill) return;
      let online = navigator.onLine !== false;
      try {
        if (window.AndroidBridge && typeof window.AndroidBridge.isOnline === 'function') {
          online = !!window.AndroidBridge.isOnline();
        }
      } catch (e) {}
      pill.style.display = online ? 'none' : 'inline-flex';
    }
    syncOfflinePill();
    window.addEventListener('online', syncOfflinePill);
    window.addEventListener('offline', syncOfflinePill);

    // 4. Tactile pull-to-refresh gesture at top of scroll
    const ptr = document.createElement('div');
    ptr.id = 'm3Ptr';
    ptr.className = 'm3-ptr';
    ptr.innerHTML = '<i class="fa-solid fa-rotate-right"></i>';
    document.body.appendChild(ptr);

    let startY = 0, pulling = false, pullDist = 0;
    document.addEventListener('touchstart', (e) => {
      if (window.scrollY <= 0 && e.touches.length === 1 && !document.body.style.overflow) {
        startY = e.touches[0].clientY;
        pulling = true;
        pullDist = 0;
      } else {
        pulling = false;
      }
    }, { passive: true });
    document.addEventListener('touchmove', (e) => {
      if (!pulling || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - startY;
      if (dy > 14 && window.scrollY <= 0) {
        pullDist = Math.min(92, dy * 0.65);
        ptr.style.transform = `translate(-50%, ${Math.round(pullDist - 46)}px) rotate(${Math.round(pullDist * 3.5)}deg)`;
        ptr.style.opacity = String(Math.min(1, pullDist / 56));
        ptr.classList.toggle('ready', pullDist >= 60);
      }
    }, { passive: true });
    document.addEventListener('touchend', () => {
      if (!pulling) return;
      pulling = false;
      if (pullDist >= 60) {
        nativeHaptic('medium');
        ptr.classList.add('spinning');
        ptr.style.transform = 'translate(-50%, 14px)';
        setTimeout(() => location.reload(), 260);
      } else {
        ptr.style.transform = 'translate(-50%, -64px)';
        ptr.style.opacity = '0';
        ptr.classList.remove('ready');
      }
    }, { passive: true });

    // 5. Light haptic feedback on key taps
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.portal-tile, .readiness-tile, .action-btn, .btn-secondary, .nd-link, .contact-btn');
      if (btn) nativeHaptic('light');
    }, { passive: true });

    // 6. On Android home page, turn hero email/phone web links into compact mobile chrome cleanly
    applyTheme(getTheme());
  }

  document.addEventListener('DOMContentLoaded', () => {
    detectPlatform();
    loadCoreHelpers();
    if (isAndroidApp()) {
      injectNativeAndroidShell();
    } else {
      injectHeaderControls();
    }
    applyLabBranding();
    recordPageView();
    setupIdleAutoLock();
    initAuthVisibilitySync();
    load3DEngine();
    loadVoiceHelper();
    runDailyAutoBackup();
    registerServiceWorker();
  });

  window.addEventListener('load', () => {
    applyLabBranding();
    syncChartsTheme(getTheme());
    if (window.MDPL3D && window.MDPL3D.refreshTilt) window.MDPL3D.refreshTilt();
  });
})();
