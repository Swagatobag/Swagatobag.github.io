package com.swagatobag.labworkspace;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.AlertDialog;
import android.app.KeyguardManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Swagato Bag — Clinical Lab Workspace Android App
 * Serves bundled web workspace from assets/www/ over virtual HTTPS origin
 * (https://appassets.androidplatform.net/) so ES Modules (Firebase Auth),
 * WebRTC camera barcode scanning, 3D Canvas, and localStorage work reliably.
 */
public class MainActivity extends Activity {

    private static final String APP_HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + APP_HOST + "/index.html";
    private static final int REQ_CAMERA = 1001;
    private static final int REQ_FILE_CHOOSER = 1002;
    private static final int REQ_APP_LOCK = 1004;

    private WebView webView;
    private FrameLayout splashOverlay;
    private boolean splashDismissed = false;
    private boolean lockPassed = false;
    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private PermissionRequest pendingWebPermission;
    private ValueCallback<Uri[]> filePathCallback;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        setTheme(R.style.AppTheme);
        super.onCreate(savedInstanceState);

        applySystemBars("#16110e", false);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#16110e"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#16110e"));
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        root.addView(webView, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        splashOverlay = buildSplashOverlay();
        root.addView(splashOverlay, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        setContentView(root);

        // Safety fallback so splash never lingers longer than 2.4s
        uiHandler.postDelayed(this::dismissSplash, 2400);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= 23) {
            s.setOffscreenPreRaster(true);
        }

        WebView.setWebContentsDebuggingEnabled(false);
        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");

        webView.setWebViewClient(new LocalAssetWebViewClient());
        webView.setWebChromeClient(new LabWebChromeClient());
        registerNetworkMonitor();

        // Handle Blob / Data / HTTP downloads triggered by CSV & JSON export buttons
        webView.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
            if (url == null) return;
            if (url.startsWith("http://") || url.startsWith("https://")) {
                openExternal(Uri.parse(url));
            } else {
                Toast.makeText(this, "Preparing file export...", Toast.LENGTH_SHORT).show();
            }
        });

        // Android 13+ predictive back support
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                this::handleBack
            );
        }

        if (savedInstanceState != null) {
            lockPassed = savedInstanceState.getBoolean("lockPassed", false);
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(resolveStartUrl(getIntent()));
        }

        maybePromptAppLock();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String target = resolveStartUrl(intent);
        if (webView != null && target != null && !target.equals(START_URL)) {
            webView.loadUrl(target);
        }
    }

    private String resolveStartUrl(Intent intent) {
        if (intent == null || intent.getData() == null) return START_URL;
        Uri data = intent.getData();
        if ("labworkspace".equalsIgnoreCase(data.getScheme()) && "open".equalsIgnoreCase(data.getHost())) {
            String path = data.getPath();
            if (path != null && path.startsWith("/")) path = path.substring(1);
            if (path != null && path.matches("^[a-z0-9-]+\\.html$")) {
                return "https://" + APP_HOST + "/" + path;
            }
        }
        return START_URL;
    }

    private FrameLayout buildSplashOverlay() {
        FrameLayout overlay = new FrameLayout(this);
        overlay.setBackgroundColor(Color.parseColor("#16110e"));
        overlay.setClickable(true);

        ImageView bg = new ImageView(this);
        bg.setImageResource(R.drawable.splash_art);
        bg.setScaleType(ImageView.ScaleType.CENTER_CROP);
        overlay.addView(bg, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        LinearLayout bottom = new LinearLayout(this);
        bottom.setOrientation(LinearLayout.VERTICAL);
        bottom.setGravity(Gravity.CENTER_HORIZONTAL);
        int padH = dp(32);
        int padBottom = dp(64);
        bottom.setPadding(padH, dp(24), padH, padBottom);
        GradientDrawable scrim = new GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            new int[]{Color.TRANSPARENT, Color.parseColor("#CC16110e"), Color.parseColor("#F516110e")}
        );
        bottom.setBackground(scrim);

        TextView title = new TextView(this);
        title.setText("Lab Workspace");
        title.setTextColor(Color.parseColor("#faf4ee"));
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 26);
        title.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        title.setLetterSpacing(0.02f);
        bottom.addView(title);

        TextView sub = new TextView(this);
        sub.setText("Clinical Diagnostics · Offline Ready");
        sub.setTextColor(Color.parseColor("#e7d5c4"));
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        sub.setPadding(0, dp(4), 0, dp(20));
        bottom.addView(sub);

        ProgressBar bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setIndeterminate(true);
        bar.setIndeterminateTintList(ColorStateList.valueOf(Color.parseColor("#d9804a")));
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(dp(180), dp(4));
        bottom.addView(bar, blp);

        FrameLayout.LayoutParams flp = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM);
        overlay.addView(bottom, flp);
        return overlay;
    }

    private int dp(int v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }

    private void dismissSplash() {
        if (splashDismissed || splashOverlay == null) return;
        splashDismissed = true;
        splashOverlay.animate()
            .alpha(0f)
            .setDuration(360)
            .withEndAction(() -> {
                if (splashOverlay != null) {
                    splashOverlay.setVisibility(View.GONE);
                    splashOverlay = null;
                }
                applySystemBars("#16110e", false);
            })
            .start();
    }

    private boolean isAppLockEnabled() {
        return getSharedPreferences("lab_prefs", MODE_PRIVATE).getBoolean("app_lock_enabled", false);
    }

    private void maybePromptAppLock() {
        if (lockPassed || !isAppLockEnabled()) return;
        KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
        if (km == null || !km.isKeyguardSecure()) return;
        @SuppressWarnings("deprecation")
        Intent intent = km.createConfirmDeviceCredentialIntent(
            "Unlock Lab Workspace",
            "Verify with fingerprint, face, or PIN to access your laboratory tools"
        );
        if (intent != null) {
            try {
                startActivityForResult(intent, REQ_APP_LOCK);
            } catch (Exception e) {
                lockPassed = true;
            }
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        outState.putBoolean("lockPassed", lockPassed);
        if (webView != null) webView.saveState(outState);
    }

    private long lastBackPressMs = 0L;

    private void handleBack() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        long now = System.currentTimeMillis();
        if (now - lastBackPressMs < 2000L) {
            finish();
        } else {
            lastBackPressMs = now;
            Toast.makeText(this, "Press back again to exit", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        handleBack();
    }

    private void applySystemBars(String hexColor, boolean isLight) {
        try {
            int color = Color.parseColor(hexColor);
            Window window = getWindow();
            window.setStatusBarColor(color);
            window.setNavigationBarColor(color);
            if (Build.VERSION.SDK_INT >= 30) {
                WindowInsetsController ctrl = window.getInsetsController();
                if (ctrl != null) {
                    int flags = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                              | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                    ctrl.setSystemBarsAppearance(isLight ? flags : 0, flags);
                }
            } else if (Build.VERSION.SDK_INT >= 23) {
                int vis = window.getDecorView().getSystemUiVisibility();
                if (isLight) {
                    vis |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                } else {
                    vis &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                }
                window.getDecorView().setSystemUiVisibility(vis);
            }
        } catch (Exception ignored) {}
    }

    private void openExternal(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "No app found to open link.", Toast.LENGTH_SHORT).show();
        }
    }

    private void injectNativeHooks(WebView view) {
        String js = "(function(){"
            + "if(window.__androidHooksDone)return;window.__androidHooksDone=true;"
            // Override window.print to launch native Android PrintManager (PDF / Printer)
            + "window.print=function(){if(window.AndroidBridge&&AndroidBridge.printPage){AndroidBridge.printPage();}};"
            // Intercept anchor downloads for blob: CSV/JSON exports so they save to Android Downloads
            + "var origClick=HTMLAnchorElement.prototype.click;"
            + "HTMLAnchorElement.prototype.click=function(){"
            + "  var href=this.getAttribute('href')||this.href||'';"
            + "  var dl=this.getAttribute('download');"
            + "  if(dl&&href.indexOf('blob:')===0&&window.AndroidBridge){"
            + "    var fname=dl||'export.txt';"
            + "    fetch(href).then(function(r){return r.blob();}).then(function(b){"
            + "      var rd=new FileReader();"
            + "      rd.onloadend=function(){"
            + "        var res=String(rd.result||'');var idx=res.indexOf(',');"
            + "        var b64=idx>=0?res.slice(idx+1):res;"
            + "        AndroidBridge.saveBase64File(fname,b.type||'application/octet-stream',b64);"
            + "      };rd.readAsDataURL(b);"
            + "    }).catch(function(){AndroidBridge.showToast('Download failed.');});"
            + "    return;"
            + "  }"
            + "  return origClick.apply(this,arguments);"
            + "};"
            // Sync Android status/nav bar color with Light/Dark theme toggle
            + "function syncBars(){"
            + "  var light=document.documentElement.getAttribute('data-theme')==='light';"
            + "  if(window.AndroidBridge&&AndroidBridge.setTheme){AndroidBridge.setTheme(light?'#faf6f1':'#16110e',light);}"
            + "}"
            + "syncBars();"
            + "try{new MutationObserver(syncBars).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});}catch(e){}"
            + "})();";
        view.evaluateJavascript(js, null);
    }

    // ---------- Local Virtual HTTPS Asset Server + Offline Vendor Interceptor ----------
    private WebResourceResponse serveVendorAsset(String assetSubPath, String mime) {
        try {
            InputStream is = getAssets().open("www/" + assetSubPath);
            Map<String, String> headers = new HashMap<>();
            headers.put("Access-Control-Allow-Origin", "*");
            headers.put("Cache-Control", "public, max-age=86400");
            return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, is);
        } catch (IOException e) {
            return null;
        }
    }

    private WebResourceResponse tryInterceptOfflineCdn(Uri uri) {
        String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.US) : "";
        String path = uri.getPath() != null ? uri.getPath() : "";
        if ("fonts.googleapis.com".equals(host) && path.startsWith("/css")) {
            return serveVendorAsset("vendor/fonts/google-fonts.css", "text/css");
        }
        if ("cdnjs.cloudflare.com".equals(host) && path.startsWith("/ajax/libs/font-awesome/6.4.0/")) {
            String rel = path.substring("/ajax/libs/font-awesome/6.4.0/".length());
            if (!rel.contains("..")) {
                return serveVendorAsset("vendor/fontawesome/" + rel, guessMime(rel));
            }
        }
        if ("cdn.jsdelivr.net".equals(host)) {
            if (path.startsWith("/npm/chart.js")) {
                return serveVendorAsset("vendor/js/chart.umd.min.js", "application/javascript");
            }
            if (path.startsWith("/npm/chartjs-plugin-annotation")) {
                return serveVendorAsset("vendor/js/chartjs-plugin-annotation.min.js", "application/javascript");
            }
            if (path.startsWith("/npm/qrcode-generator")) {
                return serveVendorAsset("vendor/js/qrcode.min.js", "application/javascript");
            }
            if (path.startsWith("/npm/html5-qrcode")) {
                return serveVendorAsset("vendor/js/html5-qrcode.min.js", "application/javascript");
            }
        }
        if ("unpkg.com".equals(host) && path.startsWith("/html5-qrcode")) {
            return serveVendorAsset("vendor/js/html5-qrcode.min.js", "application/javascript");
        }
        return null;
    }

    private class LocalAssetWebViewClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri == null) return super.shouldInterceptRequest(view, request);

            if (!APP_HOST.equalsIgnoreCase(uri.getHost())) {
                WebResourceResponse offline = tryInterceptOfflineCdn(uri);
                if (offline != null) return offline;
                return super.shouldInterceptRequest(view, request);
            }

            String path = uri.getPath();
            if (path == null || path.isEmpty() || "/".equals(path)) {
                path = "/index.html";
            }
            // Strip leading slash and prevent path traversal
            if (path.startsWith("/")) path = path.substring(1);
            if (path.contains("..")) {
                return textResponse(403, "Forbidden", "text/plain", "Forbidden");
            }

            // Clean stub for Vercel Speed Insights & Service Worker inside offline APK
            if (path.startsWith("_vercel/")) {
                return textResponse(200, "OK", "application/javascript", "/* vercel stub in android app */");
            }
            if ("sw.js".equals(path)) {
                return textResponse(200, "OK", "application/javascript", "self.addEventListener('install',()=>self.skipWaiting());");
            }

            AssetManager am = getAssets();
            String assetPath = "www/" + path;
            try {
                InputStream is = am.open(assetPath);
                String mime = guessMime(path);
                Map<String, String> headers = new HashMap<>();
                headers.put("Access-Control-Allow-Origin", path.startsWith("vendor/") ? "*" : ("https://" + APP_HOST));
                headers.put("Cache-Control", path.startsWith("vendor/") ? "public, max-age=86400" : "public, max-age=3600");
                return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, is);
            } catch (IOException e) {
                // Support extensionless cleanUrls like /dashboard -> dashboard.html
                if (!path.contains(".")) {
                    try {
                        InputStream is = am.open("www/" + path + ".html");
                        Map<String, String> headers = new HashMap<>();
                        headers.put("Access-Control-Allow-Origin", "https://" + APP_HOST);
                        return new WebResourceResponse("text/html", "UTF-8", 200, "OK", headers, is);
                    } catch (IOException ignored) {}
                }
                return textResponse(404, "Not Found", "text/plain", "Not found: " + path);
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri == null) return false;
            String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.US) : "";
            String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.US) : "";

            if ("mailto".equals(scheme) || "tel".equals(scheme) || "sms".equals(scheme) || "whatsapp".equals(scheme)) {
                openExternal(uri);
                return true;
            }
            if (("http".equals(scheme) || "https".equals(scheme)) && !APP_HOST.equals(host)) {
                openExternal(uri);
                return true;
            }
            return false;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            injectNativeHooks(view);
            uiHandler.postDelayed(MainActivity.this::dismissSplash, 260);
        }
    }

    private WebResourceResponse textResponse(int code, String reason, String mime, String body) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Access-Control-Allow-Origin", "*");
        return new WebResourceResponse(
            mime,
            "UTF-8",
            code,
            reason,
            headers,
            new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8))
        );
    }

    private String guessMime(String path) {
        String lower = path.toLowerCase(Locale.US);
        if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".xml")) return "application/xml";
        if (lower.endsWith(".txt")) return "text/plain";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }

    // ---------- Camera, File Picker, JS Alert / Confirm ----------
    private class LabWebChromeClient extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            runOnUiThread(() -> {
                String[] requested = request.getResources();
                boolean needsCamera = false;
                for (String r : requested) {
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) {
                        needsCamera = true;
                        break;
                    }
                }
                if (needsCamera) {
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                    } else {
                        pendingWebPermission = request;
                        requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA);
                    }
                } else {
                    request.grant(requested);
                }
            });
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(null);
            }
            filePathCallback = callback;
            try {
                Intent intent = params.createIntent();
                startActivityForResult(intent, REQ_FILE_CHOOSER);
                return true;
            } catch (ActivityNotFoundException e) {
                filePathCallback = null;
                Toast.makeText(MainActivity.this, "No file picker available.", Toast.LENGTH_SHORT).show();
                return false;
            }
        }

        @Override
        public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
            new AlertDialog.Builder(MainActivity.this)
                .setTitle("Lab Workspace")
                .setMessage(message)
                .setPositiveButton("OK", (d, w) -> result.confirm())
                .setOnCancelListener(d -> result.confirm())
                .show();
            return true;
        }

        @Override
        public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
            new AlertDialog.Builder(MainActivity.this)
                .setTitle("Lab Workspace")
                .setMessage(message)
                .setPositiveButton("OK", (d, w) -> result.confirm())
                .setNegativeButton("Cancel", (d, w) -> result.cancel())
                .setOnCancelListener(d -> result.cancel())
                .show();
            return true;
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_CAMERA && pendingWebPermission != null) {
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (granted) {
                pendingWebPermission.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            } else {
                pendingWebPermission.deny();
                Toast.makeText(this, "Camera permission denied — use Upload Photo or USB Gun tab.", Toast.LENGTH_LONG).show();
            }
            pendingWebPermission = null;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_APP_LOCK) {
            if (resultCode == Activity.RESULT_OK) {
                lockPassed = true;
            } else {
                finish();
            }
            return;
        }
        if (requestCode == REQ_FILE_CHOOSER && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null) {
                String dataString = data.getDataString();
                if (data.getClipData() != null) {
                    List<Uri> uris = new ArrayList<>();
                    for (int i = 0; i < data.getClipData().getItemCount(); i++) {
                        uris.add(data.getClipData().getItemAt(i).getUri());
                    }
                    results = uris.toArray(new Uri[0]);
                } else if (dataString != null) {
                    results = new Uri[]{Uri.parse(dataString)};
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    // ---------- Native JS Bridge (Print, File Export, Theme Sync) ----------
    private class AndroidBridge {
        @JavascriptInterface
        public void printPage() {
            runOnUiThread(() -> {
                PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (pm == null || webView == null) return;
                String jobName = "LabWorkspace_" + System.currentTimeMillis();
                PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(jobName);
                pm.print(jobName, adapter, new PrintAttributes.Builder().build());
            });
        }

        @JavascriptInterface
        public void saveBase64File(String fileName, String mimeType, String base64Data) {
            try {
                String safeName = (fileName == null || fileName.trim().isEmpty())
                    ? "lab_export_" + System.currentTimeMillis()
                    : fileName.replaceAll("[^a-zA-Z0-9._-]", "_");
                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                String mime = (mimeType == null || mimeType.trim().isEmpty()) ? "application/octet-stream" : mimeType;

                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    cv.put(MediaStore.Downloads.MIME_TYPE, mime);
                    cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    ContentResolver cr = getContentResolver();
                    Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri != null) {
                        try (OutputStream os = cr.openOutputStream(uri)) {
                            if (os != null) os.write(bytes);
                        }
                    }
                } else {
                    File dlDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    if (!dlDir.exists()) dlDir.mkdirs();
                    File out = new File(dlDir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(out)) {
                        fos.write(bytes);
                    }
                }
                showToast("Saved to Downloads: " + safeName);
            } catch (Exception e) {
                showToast("Could not save file: " + e.getMessage());
            }
        }

        @JavascriptInterface
        public void setTheme(String hexColor, boolean isLight) {
            runOnUiThread(() -> applySystemBars(hexColor, isLight));
        }

        @JavascriptInterface
        public void showToast(String msg) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, msg, Toast.LENGTH_LONG).show());
        }

        @JavascriptInterface
        public String getAppInfo() {
            try {
                PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                long vCode = Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
                boolean canInstall = Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls();
                JSONObject info = new JSONObject();
                info.put("isAndroid", true);
                info.put("packageName", getPackageName());
                info.put("versionName", pi.versionName != null ? pi.versionName : "1.0.0");
                info.put("versionCode", vCode);
                info.put("canInstall", canInstall);
                info.put("offlineBundled", true);
                return info.toString();
            } catch (Exception e) {
                return "{\"isAndroid\":true,\"versionName\":\"1.0.0\",\"versionCode\":1,\"canInstall\":false,\"offlineBundled\":true}";
            }
        }

        @JavascriptInterface
        public boolean isOnline() {
            try {
                ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
                if (cm == null) return true;
                if (Build.VERSION.SDK_INT >= 23) {
                    Network net = cm.getActiveNetwork();
                    if (net == null) return false;
                    NetworkCapabilities caps = cm.getNetworkCapabilities(net);
                    return caps != null && (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                        || caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
                        || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET));
                }
                @SuppressWarnings("deprecation")
                NetworkInfo ni = cm.getActiveNetworkInfo();
                return ni != null && ni.isConnected();
            } catch (Exception e) {
                return true;
            }
        }

        @JavascriptInterface
        public void haptic(String type) {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v == null || !v.hasVibrator()) return;
                long ms = "heavy".equals(type) || "error".equals(type) ? 45 : ("success".equals(type) ? 30 : 18);
                if (Build.VERSION.SDK_INT >= 26) {
                    v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    @SuppressWarnings("deprecation")
                    long legacyMs = ms;
                    v.vibrate(legacyMs);
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void shareText(String title, String text) {
            runOnUiThread(() -> {
                try {
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("text/plain");
                    if (title != null && !title.isEmpty()) send.putExtra(Intent.EXTRA_SUBJECT, title);
                    send.putExtra(Intent.EXTRA_TEXT, text != null ? text : "");
                    startActivity(Intent.createChooser(send, title != null && !title.isEmpty() ? title : "Share via"));
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "No share app available.", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public boolean getAppLockEnabled() {
            return isAppLockEnabled();
        }

        @JavascriptInterface
        public boolean setAppLockEnabled(boolean enabled) {
            if (enabled) {
                KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
                if (km == null || !km.isKeyguardSecure()) {
                    return false;
                }
            }
            getSharedPreferences("lab_prefs", MODE_PRIVATE).edit().putBoolean("app_lock_enabled", enabled).apply();
            if (enabled) lockPassed = true; // don't lock immediately right while toggling in Settings
            return true;
        }

        @JavascriptInterface
        public long getNativeCacheBytes() {
            try {
                return computeDirSize(getCacheDir());
            } catch (Exception e) {
                return 0L;
            }
        }

        @JavascriptInterface
        public void clearNativeCache() {
            runOnUiThread(() -> {
                try {
                    if (webView != null) webView.clearCache(true);
                    deleteDirContents(getCacheDir());
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void openInstallPermissionSettings() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 26) {
                    try {
                        Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()));
                        startActivity(intent);
                        Toast.makeText(MainActivity.this, "Enable 'Allow from this source', then return and tap Install.", Toast.LENGTH_LONG).show();
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "Open Android Settings → Apps → Special app access → Install unknown apps.", Toast.LENGTH_LONG).show();
                    }
                }
            });
        }

        private volatile String lastExpectedSha256 = "";

        private String getStoredUpdateToken() {
            return getSharedPreferences("lab_secrets", MODE_PRIVATE).getString("update_token", "");
        }

        @JavascriptInterface
        public void saveUpdateToken(String token) {
            String clean = token == null ? "" : token.trim();
            SharedPreferences.Editor ed = getSharedPreferences("lab_secrets", MODE_PRIVATE).edit();
            if (clean.isEmpty()) ed.remove("update_token");
            else ed.putString("update_token", clean);
            ed.apply();
        }

        @JavascriptInterface
        public boolean hasUpdateToken() {
            return !getStoredUpdateToken().isEmpty();
        }

        @JavascriptInterface
        public void clearUpdateToken() {
            getSharedPreferences("lab_secrets", MODE_PRIVATE).edit().remove("update_token").apply();
        }

        @JavascriptInterface
        public void checkForUpdate(String token) {
            String passed = token == null ? "" : token.trim();
            final String authToken = !passed.isEmpty() ? passed : getStoredUpdateToken();
            new Thread(() -> {
                JSONObject out = new JSONObject();
                try {
                    String relUrl = "https://api.github.com/repos/Swagatobag/Swagatobag.github.io/releases/tags/latest";
                    HttpResult res = openFollowingRedirects(relUrl, "application/vnd.github+json", authToken);
                    if (res.code == 404 || res.code == 401 || res.code == 403) {
                        if (res.conn != null) res.conn.disconnect();
                        out.put("ok", false);
                        out.put("authRequired", res.code == 401 || res.code == 403 || (res.code == 404 && authToken.isEmpty()));
                        if (res.code == 404) {
                            out.put("error", authToken.isEmpty()
                                ? "Release not found — make sure the repo is public and the 'latest' release is published."
                                : "Release not found (HTTP 404). Verify the 'latest' release exists and token has read access.");
                        } else if (res.code == 403) {
                            out.put("error", authToken.isEmpty()
                                ? "GitHub API rate limit reached (HTTP 403). Retry later, open Releases, or add an optional token."
                                : "GitHub rejected token or rate-limited request (HTTP 403). Check token permissions.");
                        } else {
                            out.put("error", "GitHub rejected token (HTTP 401). Clear or replace the saved token.");
                        }
                        emitJs("window.__onAppUpdateChecked", out.toString());
                        return;
                    }
                    if (res.code != 200) {
                        if (res.conn != null) res.conn.disconnect();
                        out.put("ok", false);
                        out.put("error", "GitHub returned HTTP " + res.code);
                        emitJs("window.__onAppUpdateChecked", out.toString());
                        return;
                    }

                    String body = readAll(res.conn.getInputStream());
                    res.conn.disconnect();
                    JSONObject rel = new JSONObject(body);
                    String relName = rel.optString("name", "");
                    String relNotes = rel.optString("body", "");
                    String htmlUrl = rel.optString("html_url", "https://github.com/Swagatobag/Swagatobag.github.io/releases/tag/latest");

                    String apkUrl = "";
                    String assetApiUrl = "";
                    long apkSize = 0;
                    String updatedAt = rel.optString("published_at", "");
                    String versionJsonApiUrl = "";

                    JSONArray assets = rel.optJSONArray("assets");
                    if (assets != null) {
                        for (int i = 0; i < assets.length(); i++) {
                            JSONObject a = assets.getJSONObject(i);
                            String nm = a.optString("name", "");
                            if ("LabWorkspace.apk".equalsIgnoreCase(nm)) {
                                apkUrl = a.optString("browser_download_url", "");
                                assetApiUrl = a.optString("url", "");
                                apkSize = a.optLong("size", 0);
                                updatedAt = a.optString("updated_at", updatedAt);
                            } else if ("version.json".equalsIgnoreCase(nm)) {
                                versionJsonApiUrl = a.optString("url", "");
                            }
                        }
                    }

                    String latestVersionName = "";
                    long latestVersionCode = 0;
                    String expectedSha = "";

                    // Prefer version.json metadata when uploaded by CI (includes SHA-256 checksum)
                    if (!versionJsonApiUrl.isEmpty() && isAllowedGitHubApiUrl(versionJsonApiUrl)) {
                        try {
                            HttpResult vr = openFollowingRedirects(versionJsonApiUrl, "application/octet-stream", authToken);
                            if (vr.code == 200) {
                                JSONObject vj = new JSONObject(readAll(vr.conn.getInputStream()));
                                latestVersionName = vj.optString("versionName", "");
                                latestVersionCode = vj.optLong("versionCode", 0);
                                expectedSha = vj.optString("sha256", "").trim().toLowerCase(Locale.US);
                                if (!expectedSha.matches("^[0-9a-f]{64}$")) expectedSha = "";
                                if (vj.has("notes") && !vj.optString("notes").isEmpty()) relNotes = vj.optString("notes");
                                if (vj.has("updatedAt") && !vj.optString("updatedAt").isEmpty()) updatedAt = vj.optString("updatedAt");
                            }
                            if (vr.conn != null) vr.conn.disconnect();
                        } catch (Exception ignored) {}
                    }
                    lastExpectedSha256 = expectedSha;

                    // Fallback: parse v1.0.x from release title
                    if (latestVersionName.isEmpty()) {
                        Matcher m = Pattern.compile("v?(\\d+\\.\\d+\\.(\\d+))").matcher(relName);
                        if (m.find()) {
                            latestVersionName = m.group(1);
                            try { latestVersionCode = Long.parseLong(m.group(2)); } catch (Exception ignored) {}
                        }
                    }

                    out.put("ok", true);
                    out.put("releaseName", relName);
                    out.put("versionName", latestVersionName.isEmpty() ? "latest" : latestVersionName);
                    out.put("versionCode", latestVersionCode);
                    out.put("apkUrl", apkUrl);
                    out.put("assetApiUrl", assetApiUrl);
                    out.put("apkSize", apkSize);
                    out.put("sha256Verified", !expectedSha.isEmpty());
                    out.put("updatedAt", updatedAt);
                    out.put("notes", relNotes);
                    out.put("htmlUrl", htmlUrl);
                    emitJs("window.__onAppUpdateChecked", out.toString());
                } catch (Exception e) {
                    try {
                        out.put("ok", false);
                        out.put("error", e.getMessage() != null ? e.getMessage() : "Network error");
                    } catch (Exception ignored) {}
                    emitJs("window.__onAppUpdateChecked", out.toString());
                }
            }).start();
        }

        @JavascriptInterface
        public void downloadAndInstallUpdate(String apkUrl, String assetApiUrl, String token) {
            if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                emitProgress("permission", 0, "Allow 'Install unknown apps' for Lab Workspace first, then tap Install again.");
                openInstallPermissionSettings();
                return;
            }
            String passed = token == null ? "" : token.trim();
            final String authToken = !passed.isEmpty() ? passed : getStoredUpdateToken();
            final boolean useApi = !authToken.isEmpty() && assetApiUrl != null && !assetApiUrl.trim().isEmpty();
            final String targetUrl = useApi ? assetApiUrl.trim() : (apkUrl != null ? apkUrl.trim() : "");
            if (targetUrl.isEmpty()) {
                emitProgress("error", 0, "No APK download URL available.");
                return;
            }
            if (useApi ? !isAllowedGitHubApiUrl(targetUrl) : !isAllowedDownloadStartUrl(targetUrl)) {
                emitProgress("error", 0, "Blocked untrusted update download URL.");
                return;
            }

            new Thread(() -> {
                HttpURLConnection conn = null;
                try {
                    emitProgress("downloading", 2, "Connecting to GitHub...");
                    HttpResult res = openFollowingRedirects(
                        targetUrl,
                        useApi ? "application/octet-stream" : "application/vnd.android.package-archive",
                        useApi ? authToken : ""
                    );
                    conn = res.conn;
                    if (res.code != 200) {
                        emitProgress("error", 0, "Download failed (HTTP " + res.code + "). Retry later or open Releases in browser.");
                        return;
                    }

                    long total = conn.getContentLengthLong();
                    File outFile = ApkFileProvider.getUpdateFile(MainActivity.this);
                    File tmpFile = new File(outFile.getParentFile(), "LabWorkspace.apk.part");
                    long downloaded = 0;
                    int lastPct = -1;
                    byte[] header = new byte[4];
                    int headerRead = 0;
                    MessageDigest sha256 = MessageDigest.getInstance("SHA-256");

                    try (InputStream is = conn.getInputStream(); FileOutputStream fos = new FileOutputStream(tmpFile)) {
                        byte[] buf = new byte[16384];
                        int n;
                        while ((n = is.read(buf)) != -1) {
                            if (headerRead < 4) {
                                int copy = Math.min(4 - headerRead, n);
                                System.arraycopy(buf, 0, header, headerRead, copy);
                                headerRead += copy;
                            }
                            sha256.update(buf, 0, n);
                            fos.write(buf, 0, n);
                            downloaded += n;
                            if (total > 0) {
                                int pct = (int) Math.min(100, (downloaded * 100L) / total);
                                if (pct != lastPct) {
                                    lastPct = pct;
                                    emitProgress("downloading", pct, String.format(Locale.US, "Downloading update… %d%% (%.2f / %.2f MB)", pct, downloaded / 1048576.0, total / 1048576.0));
                                }
                            } else {
                                emitProgress("downloading", 50, String.format(Locale.US, "Downloading update… %.2f MB", downloaded / 1048576.0));
                            }
                        }
                    }

                    // Validate ZIP/APK magic header (PK\x03\x04) and minimum size
                    boolean validApk = downloaded > 50000 && headerRead == 4
                        && header[0] == 0x50 && header[1] == 0x4B && header[2] == 0x03 && header[3] == 0x04;
                    if (!validApk) {
                        tmpFile.delete();
                        emitProgress("error", 0, "Downloaded file is not a valid APK (unexpected response from server).");
                        return;
                    }

                    // Verify SHA-256 checksum against CI-published version.json when available
                    String expected = lastExpectedSha256;
                    if (expected != null && !expected.isEmpty()) {
                        byte[] digest = sha256.digest();
                        StringBuilder hex = new StringBuilder(64);
                        for (byte b : digest) hex.append(String.format(Locale.US, "%02x", b & 0xff));
                        if (!hex.toString().equals(expected)) {
                            tmpFile.delete();
                            emitProgress("error", 0, "Security check failed: APK SHA-256 checksum mismatch.");
                            return;
                        }
                    }

                    if (outFile.exists()) outFile.delete();
                    if (!tmpFile.renameTo(outFile)) {
                        emitProgress("error", 0, "Could not finalize downloaded APK.");
                        return;
                    }

                    emitProgress("installing", 100, "Verified & launching Android updater… Tap Update to replace old version.");
                    runOnUiThread(() -> launchApkInstaller());
                } catch (Exception e) {
                    emitProgress("error", 0, "Update error: " + (e.getMessage() != null ? e.getMessage() : "unknown"));
                } finally {
                    if (conn != null) conn.disconnect();
                }
            }).start();
        }

        @JavascriptInterface
        public boolean getRemindersEnabled() {
            return getSharedPreferences("lab_prefs", MODE_PRIVATE).getBoolean("daily_reminders", false);
        }

        @JavascriptInterface
        public void setDailyReminders(boolean enabled) {
            runOnUiThread(() -> {
                SharedPreferences prefs = getSharedPreferences("lab_prefs", MODE_PRIVATE);
                prefs.edit().putBoolean("daily_reminders", enabled).apply();
                if (enabled && Build.VERSION.SDK_INT >= 33) {
                    if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                        requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1003);
                    }
                }
                scheduleDailyReminder(101, 9, 0, "Morning Lab Check (9:00 AM)", "Log AM fridge/room temp and start daily analyzer SOP checks.", enabled);
                scheduleDailyReminder(102, 18, 0, "Evening Lab Check (6:00 PM)", "Log PM cold-chain temp, check open CAPAs & shift handover.", enabled);
                Toast.makeText(MainActivity.this, enabled ? "Daily 9 AM & 6 PM reminders enabled!" : "Daily reminders turned off.", Toast.LENGTH_SHORT).show();
            });
        }
    }

    private void scheduleDailyReminder(int id, int hour, int minute, String title, String body, boolean enable) {
        AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent intent = new Intent(this, ReminderReceiver.class);
        intent.putExtra("id", id);
        intent.putExtra("title", title);
        intent.putExtra("body", body);
        int flags = Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pi = PendingIntent.getBroadcast(this, id, intent, flags);
        if (!enable) {
            am.cancel(pi);
            return;
        }
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, hour);
        cal.set(Calendar.MINUTE, minute);
        cal.set(Calendar.SECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis()) {
            cal.add(Calendar.DAY_OF_YEAR, 1);
        }
        am.setInexactRepeating(AlarmManager.RTC_WAKEUP, cal.getTimeInMillis(), AlarmManager.INTERVAL_DAY, pi);
    }

    private static class HttpResult {
        int code;
        HttpURLConnection conn;
        HttpResult(int c, HttpURLConnection h) { code = c; conn = h; }
    }

    private static boolean isAllowedHttpsUrl(URL u) {
        int port = u.getPort();
        return "https".equalsIgnoreCase(u.getProtocol()) && (port == -1 || port == 443);
    }

    private static boolean isAllowedGitHubApiUrl(String rawUrl) {
        try {
            URL u = new URL(rawUrl);
            return isAllowedHttpsUrl(u)
                && "api.github.com".equalsIgnoreCase(u.getHost())
                && u.getPath() != null
                && u.getPath().startsWith("/repos/Swagatobag/Swagatobag.github.io/");
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean isAllowedDownloadStartUrl(String rawUrl) {
        try {
            URL u = new URL(rawUrl);
            String host = u.getHost() != null ? u.getHost().toLowerCase(Locale.US) : "";
            String path = u.getPath() != null ? u.getPath() : "";
            if (!isAllowedHttpsUrl(u)) return false;
            if ("github.com".equals(host)) {
                return path.startsWith("/Swagatobag/Swagatobag.github.io/");
            }
            return "api.github.com".equals(host) && path.startsWith("/repos/Swagatobag/Swagatobag.github.io/");
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean isAllowedRedirectHost(String hostRaw) {
        if (hostRaw == null) return false;
        String host = hostRaw.toLowerCase(Locale.US);
        return "api.github.com".equals(host)
            || "github.com".equals(host)
            || "objects.githubusercontent.com".equals(host)
            || "release-assets.githubusercontent.com".equals(host)
            || "github-releases.githubusercontent.com".equals(host)
            || host.endsWith(".githubusercontent.com")
            || host.endsWith(".amazonaws.com");
    }

    private HttpResult openFollowingRedirects(String startUrl, String accept, String bearerToken) throws IOException {
        String currentUrl = startUrl;
        for (int hops = 0; hops < 6; hops++) {
            URL target = new URL(currentUrl);
            if (!isAllowedHttpsUrl(target)) {
                throw new IOException("Blocked non-HTTPS update URL");
            }
            String host = target.getHost() != null ? target.getHost().toLowerCase(Locale.US) : "";
            if (hops == 0 ? !("api.github.com".equals(host) || "github.com".equals(host)) : !isAllowedRedirectHost(host)) {
                throw new IOException("Blocked untrusted redirect host: " + host);
            }
            HttpURLConnection conn = (HttpURLConnection) target.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "LabWorkspace-Android/1.0");
            if (accept != null && !accept.isEmpty()) conn.setRequestProperty("Accept", accept);
            // Send Authorization strictly on initial hop to api.github.com repo path (never on redirects!)
            if (hops == 0 && bearerToken != null && !bearerToken.isEmpty() && isAllowedGitHubApiUrl(currentUrl)) {
                conn.setRequestProperty("Authorization", "Bearer " + bearerToken);
            }
            int code = conn.getResponseCode();
            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) return new HttpResult(code, null);
                currentUrl = new URL(target, loc).toString();
                continue;
            }
            return new HttpResult(code, conn);
        }
        throw new IOException("Too many redirects");
    }

    private String readAll(InputStream is) throws IOException {
        StringBuilder sb = new StringBuilder();
        try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
            String line;
            while ((line = br.readLine()) != null) sb.append(line).append('\n');
        }
        return sb.toString();
    }

    private void emitProgress(String state, int pct, String msg) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("state", state);
            obj.put("pct", pct);
            obj.put("msg", msg);
            emitJs("window.__onAppUpdateProgress", obj.toString());
        } catch (Exception ignored) {}
    }

    private void emitJs(String fnName, String jsonArg) {
        runOnUiThread(() -> {
            if (webView == null) return;
            String js = "if(typeof " + fnName + "==='function'){" + fnName + "(" + jsonArg + ");}";
            webView.evaluateJavascript(js, null);
        });
    }

    private void launchApkInstaller() {
        try {
            Uri apkUri = ApkFileProvider.getUpdateUri();
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(this, "Could not launch installer: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private ConnectivityManager.NetworkCallback networkCallback;

    private void registerNetworkMonitor() {
        if (Build.VERSION.SDK_INT < 24) return;
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return;
            networkCallback = new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(Network network) {
                    emitJs("window.__onNetworkChange", "true");
                }

                @Override
                public void onLost(Network network) {
                    emitJs("window.__onNetworkChange", "false");
                }
            };
            cm.registerDefaultNetworkCallback(networkCallback);
        } catch (Exception ignored) {}
    }

    private void unregisterNetworkMonitor() {
        if (Build.VERSION.SDK_INT < 24 || networkCallback == null) return;
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm != null) cm.unregisterNetworkCallback(networkCallback);
        } catch (Exception ignored) {}
        networkCallback = null;
    }

    private long computeDirSize(File dir) {
        if (dir == null || !dir.exists()) return 0L;
        long total = 0L;
        File[] children = dir.listFiles();
        if (children == null) return 0L;
        for (File f : children) {
            if (f.isDirectory()) total += computeDirSize(f);
            else total += f.length();
        }
        return total;
    }

    private void deleteDirContents(File dir) {
        if (dir == null || !dir.exists()) return;
        File[] children = dir.listFiles();
        if (children == null) return;
        for (File f : children) {
            if (f.isDirectory()) {
                if ("updates".equals(f.getName())) continue;
                deleteDirContents(f);
            }
            f.delete();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onDestroy() {
        unregisterNetworkMonitor();
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
