# Swagato Bag — Clinical Lab Workspace & Portfolio

A static, zero-build clinical laboratory workspace and professional portfolio built with vanilla HTML, CSS, JavaScript, Chart.js, and Firebase Authentication. Designed for daily diagnostic laboratory operations, NABL/ISO 15189 reference workflows, bench-side checklists, and patient preparation handouts.

## Pages (24 Modules + `404.html`)

### Core Clinical Workspace
| Page | Access | Features |
| :--- | :--- | :--- |
| `index.html` | Public | Portfolio, Live Lab Readiness Snapshot, module directory, login modal, local avatar |
| `admin.html` | Admin (Firebase) | Local traffic chart & activity log, Monthly NABL Audit Pack, quick-add hub for 6 registers, backup |
| `dashboard.html` | Auth | 13 calculators & lab math tools (PT/INR, BUN/Cr, ABG pH, eGFR 2021, Lipids, Osmolality, Corrected Ca, RBC Indices, Anion Gap, De Ritis, Mentzer, Unit Converter, C₁V₁ = C₂V₂ Dilution) |
| `qc-matrix.html` | Auth | Levey-Jennings chart, 6 Westgard rules, Sigma metric, Bias%, CV%, TEa%, 6 analyzer profiles, CSV export |
| `analyzers.html` | Public | 6 platforms (BS240E, CL900i, Bio-Rad D-10, Bensphera H33s, EM200, H360/Maglumi 800) with interactive daily SOP checklists & troubleshooting accordions |
| `safety-sop.html` | Public | BMW color segregation, waste sorter, 1% NaOCl dilution calculator, 6-step blood spill SOP, PEP protocol, CLSI order of draw |
| `critical-alerts.html` | Public | 22 NABL panic analytes (incl. Cardiac & Sepsis), instant value checker, verbal read-back call log, LIMS stamp copy |
| `credentials.html` | Auth | DMLT (WBSMF) record, competency matrix, copy contacts, printable summary, `.txt` brief download |

### Lab Operations & NABL Audit
| Page | Access | Features |
| :--- | :--- | :--- |
| `reagent-inventory.html` | Auth | Lot numbers, storage temp, open stability, expiry warnings (`≤30d` / expired), low-stock alerts, CSV export |
| `temp-log.html` | Auth | AM/PM fridge (`2–8°C`), freezer, incubator, room temp & humidity Chart.js trends with excursion alerts & CSV export |
| `eqas-capa.html` | Auth | EQAS/PT SDI (Z-score) grading + ISO 15189 Non-Conformance & CAPA Register |
| `tat-monitor.html` | Auth | STAT vs Routine TAT tracker with SLA compliance KPIs & Chart.js bar chart |
| `shift-handover.html` | Auth | Live analyzer uptime toggles, ticket notes, pending reruns/callbacks, copyable WhatsApp/LIMS handover summary |
| `delta-check.html` | Auth | Pre-release previous vs current result delta check & plausibility auditor (12 analytes) |
| `calibration-amc.html` | Auth | NABL calibration, analyzer PM, and AMC/CMC renewal countdown tracker |
| `staff-compliance.html` | Auth | Staff Hep B vaccination series, Anti-HBs titer, biosafety/vision checks & competency renewals |

### Bench References, Patient Prep & Utility
| Page | Access | Features |
| :--- | :--- | :--- |
| `phlebotomy-planner.html` | Public | Pick tests → exact vacutainer tubes in CLSI Order of Draw, mL volume, fasting & WhatsApp slip |
| `test-directory.html` | Public | Searchable test menu with editable INR rates & WhatsApp patient estimate builder |
| `reference-ranges.html` | Public | 35 searchable reference intervals by adult male/female, pediatric & sample matrix |
| `sample-rejection.html` | Public | HIL visual bars, `R-01`–`R-07` criteria, copyable rejection notice generator & CSV log |
| `microscopy-bench.html` | Public | Urine casts/crystals, PBS RBC morphology, stool microscopy & Gram stain steps |
| `patient-prep.html` | Public | Trilingual (**English / বাংলা / हिन्दी**) prep handouts with WhatsApp copy & inline SVG QR codes |
| `forms.html` | Public | 6 blank printable A4 clipboard templates (Maintenance, Panic Calls, Temp Chart, Spill, PEP, Rejection) |
| `settings.html` | Public | Light/Dark theme, lab name & logo branding, bench idle auto-lock, JSON backup & restore |
| `404.html` | Public | Styled not-found page with quick recovery & `Ctrl+K` command palette |

## Shared Architecture
- **`style.css`** — Unified dark & crisp light theme tokens, responsive layouts, print stylesheet (`@media print`).
- **`utils.js`** — Shared `LabUtils` helpers (`esc`, `safeJSON`, `saveJSON`, `showToast`, `exportCSV`, `daysUntil`).
- **`app.js`** — Theme toggle (`mdpl_theme`), Chart.js theme sync, global `Ctrl+K` / `/` Quick-Jump Command Palette, custom lab branding & logo applicator, bench idle auto-lock, local traffic tracker, PWA Service Worker registration.
- **`firebase-config.js`** — Centralized Firebase v10 Auth initialization.
- **`manifest.json` + `sw.js` (`v3`)** — Installable PWA with safe network-first navigation caching.
- **`robots.txt` + `sitemap.xml`** — SEO indexing rules for public pages (disallows admin/auth-gated pages).

## Local Storage Keys (All Backed Up by `settings.html`)
- `mdpl_qc_v2_*` — QC target parameters & runs per analyzer
- `mdpl_maint_YYYY-MM-DD` — Daily SOP maintenance checks
- `mdpl_reagent_inventory_v1` — Reagent & calibrator lot inventory
- `mdpl_templog_v1_*` — Cold-chain & environment readings
- `mdpl_eqas_v1` / `mdpl_capa_v1` — EQAS cycles & CAPA entries
- `mdpl_tat_v1` — Turnaround time logs
- `mdpl_handover_status_v1` / `mdpl_handover_history_v1` — Analyzer status & saved shift handovers
- `mdpl_critical_call_log_v1` — Critical alert verbal call log
- `mdpl_rejection_log_v1` — Pre-analytical rejection log
- `mdpl_lab_settings_v1` / `mdpl_theme` — Lab branding & theme preference

## Firebase Hardening & Optional Multi-Device Sync
Firebase Web API keys are public client identifiers by design. To lock down the project:
1. **Google Cloud Console → APIs & Services → Credentials**: restrict the Web API key by **HTTP referrers** (`https://*.vercel.app/*`, `https://swagatobag.github.io/*`) and restrict APIs to **Identity Toolkit API** & **Token Service API**.
2. **Firebase Console → Authentication → Settings → Authorized domains**: keep only your deployment domains.
3. **Disable open sign-up** (`User actions → Enable create (sign-up)`) if only approved staff should log in.

If you later enable **Cloud Firestore** to sync logs across multiple devices, start with authenticated-only rules:
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /labs/{labId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.token.email_verified == true;
    }
  }
}
```

## Deployment
- **Vercel**: Static hosting configured via `vercel.json` (`cleanUrls: true`, security headers, asset caching). Speed Insights enabled across all HTML pages.
- **Local Preview**: Run `python3 -m http.server 8000` and open `http://localhost:8000`.
