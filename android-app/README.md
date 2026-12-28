# Lab Workspace — Android App

Native Android APK wrapper (`com.swagatobag.labworkspace`) bundling all 25 pages of **Swagato Bag — Clinical Lab Workspace** — including the 3D DNA/Atom/Cube Hero design, Light/Dark modes, offline `localStorage` registers, native PDF/Printer support, Downloads CSV/JSON export, and camera/photo **Reagent Barcode Scanner**.

## Features
- **Works Offline:** All HTML, CSS, JS, images, and 3D effects are bundled right inside the APK and served over a secure virtual origin (`https://appassets.androidplatform.net/`).
- **Firebase Auth Ready:** ES Module imports work natively over HTTPS inside the WebView (internet needed only for signing in and loading CDN libraries like Chart.js / Font Awesome / `html5-qrcode`).
- **Camera Barcode Scanning:** Requests Android camera permission automatically when opening the Live Camera barcode scanner.
- **File Picker & Exports:** Supports barcode photo upload, custom lab logo upload, JSON backup restore, and saves CSV/JSON exports directly to Android **Downloads**.
- **Native Print / Save PDF:** `window.print()` triggers Android's PrintManager for A4 Lab Forms and the Monthly NABL Audit Pack.
- **Theme-Synced System Bars:** Android status bar & navigation bar switch automatically between Dark Sapphire (`#091527`) and Light Ice (`#eff6fc`).

## How to Install `LabWorkspace.apk` on Your Phone
1. Copy `LabWorkspace.apk` to your Android phone.
2. Tap the file and allow **Install unknown apps** when prompted.
3. Open **Lab Workspace** from your app drawer.

## Rebuild APK (Anytime You Update the Website)
Requires OpenJDK 11+, Android SDK Platform 35, and Build-Tools 35.0.0:
```bash
chmod +x android-app/build.sh
./android-app/build.sh
```
Output APK: `android-app/build/LabWorkspace.apk`.

> **Note:** For Google Play distribution, sign with your own private release keystore instead of the generated debug keystore.
