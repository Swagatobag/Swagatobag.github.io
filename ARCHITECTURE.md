# Production Checklist & Architecture Map (Items 1–26)

This repository is a **static HTML/CSS/Vanilla JS clinical laboratory workspace** hosted on **Vercel / GitHub Pages**, packaged as an **Android APK** (`android-app/`), and backed by **Firebase Auth** + optional **Cloud Firestore**.

Below is how each of the 26 production engineering items is handled cleanly and honestly:

| # | Item | Implementation Status | Where It Lives / How It Works |
|---|------|-----------------------|-------------------------------|
| 1 | **Redis Caching** | Client TTL/LRU + Edge/SW Cache | `LabUtils.cache` (in-memory LRU/TTL cache, max 60 entries) in `utils.js`, `sw.js` `v9` cache, and `vercel.json` `Cache-Control`. *(Server-side Redis such as Upstash requires adding a backend API.)* |
| 2 | **Debounce Search** | Implemented | `LabUtils.debounce()` in `utils.js`, active on `Ctrl+K` quick-jump (`app.js`), hamburger drawer search (`app.js`), and `reagent-inventory.html` search. |
| 3 | **Lazy Load Images** | Implemented | `loading="lazy" decoding="async"` on non-hero/print logo images in `app.js` and `admin.html`; `fetchpriority="high"` on Hero avatar. |
| 4 | **Use WebP Photos** | Implemented | `assets/avatar.webp` (**8.4 KB**, down from 463 KB original / 80 KB PNG) & `assets/logo.webp` (**18.7 KB**, down from 38 KB JPG) with PNG/JPG fallbacks (`<picture>`). |
| 5 | **Remove N+1 Queries** | Implemented | Single-document batched Firestore backup (`users/{uid}/workspace/backup`) in `cloud-sync.js` + short-TTL cached JSON reads in `LabUtils.safeJSON()`. |
| 6 | **Brotli Compression** | Edge Hosting | Automatically enabled by Vercel Edge Network & GitHub Pages for HTML/CSS/JS/SVG/JSON. |
| 7 | **Skeleton Loaders** | Implemented | `.skeleton` / `.skel-line` shimmer CSS in `style.css` + `LabUtils.renderSkeletonRows()` helper in `utils.js`. |
| 8 | **Optimistic UI** | Implemented | `reagent-inventory.html` `adjustQty()` and `deleteLot()` apply state changes immediately and roll back with a toast if persistence fails. |
| 9 | **Stop Layout Shift (CLS)** | Implemented | Explicit `width`/`height` and `aspect-ratio: 1/1` on avatars/logos, `min-height` on `.chart-wrapper`, `&display=swap` on Google Fonts. |
| 10 | **Responsive Layout** | Implemented | Fluid grids across Phone (`390px`), Tablet (`768px`), and PC (`1440px`), single-row hamburger header, and `overflow-x: auto` on `.table-card`. |
| 11 | **Empty States** | Implemented | Polished dashed `.empty-state` cards across inventory, outsource, billing, home collection, differential history, and error monitor views. |
| 12 | **Horizontal Scaling** | Edge Hosting | Stateless static architecture scales automatically across global CDN edge nodes with zero single-server bottleneck. |
| 13 | **Block Bots** | Implemented | Hardened `robots.txt` blocking private routes + aggressive scrapers (`Bytespider`, `CCBot`, `GPTBot`, `AhrefsBot`, `SemrushBot`), plus `<meta name="robots" content="noindex, nofollow">` on all 17 private/portal pages. |
| 14 | **Secure Cookies & Headers** | Implemented (+ Edge Note) | `vercel.json` sets `HSTS`, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `COOP`, and `Permissions-Policy`. `LabUtils.setSecureCookie()` enforces `SameSite=Strict; Secure`. *(Firebase Auth uses client token storage; `HttpOnly` cookies require a backend.)* |
| 15 | **Load Balancer** | Edge Hosting | Anycast global load balancing handled automatically by Vercel Edge / GitHub Pages CDN. |
| 16 | **Circuit Breaker** | Implemented | `LabResilience.withCircuitBreaker()` (`CLOSED → OPEN → HALF_OPEN`) + `safeFetch()` exponential backoff & timeout in `resilience.js`, wired into `cloud-sync.js`. |
| 17 | **Check Who Owns the Data** | Implemented | Strict `firestore.rules` (`request.auth != null && request.auth.uid == userId` + schema check + default deny) and client `ownerUid` verification in `cloud-sync.js`. |
| 18 | **Hide Secret Keys** | Verified & Enforced | Zero hardcoded passwords/tokens (verified via repo scan); `*.keystore`, `*.apk`, `.env*` gitignored; `mdpl_update_token_v1` excluded from backups, auto-snapshots, and cloud sync. |
| 19 | **Check All Input** | Implemented | `LabUtils.sanitizeText()` & `LabUtils.validate` (`text`, `number`, `isoDate`, `phone`, `email`) in `utils.js`, wired into `reagent-inventory.html` and `cloud-sync.js`. |
| 20 | **Hash Passwords** | Firebase Auth | Handled server-side by Firebase Authentication using salted **scrypt** hashing (never fake client-side hashing). |
| 21 | **Rate Limiting** | Implemented | Sliding-window `LabResilience.rateLimit()` wired into Portal Login/Register (`index.html`), Admin Login (`admin.html`), and Firestore Sync (`cloud-sync.js`). |
| 22 | **Database Backups** | Implemented | Manual JSON backup/restore + Firestore cloud backup (`settings.html`) + automatic daily rolling local snapshot (`mdpl_auto_backup_v1` in `app.js`) with one-click Restore button in `settings.html`. |
| 23 | **Database Indexes** | Implemented | Composite index definitions ready in `firestore.indexes.json` (`inventory`, `billing`, `outsource`, `temp_logs`). |
| 24 | **Pagination** | Implemented | `LabUtils.paginate()` & `LabUtils.renderPagination()` + `.pagination-bar` CSS, wired into `reagent-inventory.html` (`15 rows/page`). |
| 25 | **Use a CDN** | Implemented | Vercel Global Edge CDN + immutable 1-year `Cache-Control` for `/assets/*` + `preconnect` + jsDelivr/cdnjs/Google Fonts CDNs. |
| 26 | **Error Monitoring** | Implemented | Global `window.error` & `unhandledrejection` ring buffer (`mdpl_error_log_v1`, max 50, secret-redacted) in `resilience.js` + live **System Health & Error Monitor** card in `admin.html`. |
