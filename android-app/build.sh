#!/usr/bin/env bash
set -euo pipefail

# Build Swagato Bag — Clinical Lab Workspace Android APK
# Uses Android SDK build-tools directly (zero Gradle/Maven downloads required).

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/android-sdk}}"
if [ -d "$SDK/build-tools/35.0.0" ]; then
  BUILD_TOOLS="$SDK/build-tools/35.0.0"
else
  BUILD_TOOLS="$(ls -d "$SDK/build-tools/"* | sort -V | tail -n 1)"
fi
if [ -f "$SDK/platforms/android-35/android.jar" ]; then
  PLATFORM_JAR="$SDK/platforms/android-35/android.jar"
else
  PLATFORM_JAR="$(ls -d "$SDK/platforms/android-"*/android.jar | sort -V | tail -n 1)"
fi

APP_SRC="$SCRIPT_DIR/app/src/main"
BUILD_DIR="$SCRIPT_DIR/build"
WWW_DIR="$APP_SRC/assets/www"
OUT_APK="$BUILD_DIR/LabWorkspace.apk"
VERSION_CODE="${VERSION_CODE:-1}"
VERSION_NAME="${VERSION_NAME:-1.0.$VERSION_CODE}"
KEYSTORE="${KEYSTORE_PATH:-$BUILD_DIR/debug.keystore}"
KEYSTORE_PASS="${KEYSTORE_PASS:-android}"
KEY_ALIAS="${KEY_ALIAS:-androiddebugkey}"
KEY_PASS="${KEY_PASS:-android}"

echo "==> 1. Syncing latest web files into assets/www/..."
rm -rf "$WWW_DIR" "$BUILD_DIR"
mkdir -p "$WWW_DIR" "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$BUILD_DIR/compiled_res" "$BUILD_DIR/dex"

# Copy all HTML, CSS, JS, JSON, TXT, XML, and assets/
cp "$ROOT_DIR"/*.html "$WWW_DIR/"
cp "$ROOT_DIR"/*.css "$WWW_DIR/"
cp "$ROOT_DIR"/*.js "$WWW_DIR/"
cp "$ROOT_DIR"/manifest.json "$WWW_DIR/"
cp "$ROOT_DIR"/robots.txt "$WWW_DIR/" 2>/dev/null || true
cp "$ROOT_DIR"/sitemap.xml "$WWW_DIR/" 2>/dev/null || true
cp -r "$ROOT_DIR/assets" "$WWW_DIR/assets"
if [ -d "$SCRIPT_DIR/vendor" ]; then
  cp -r "$SCRIPT_DIR/vendor" "$WWW_DIR/vendor"
fi

echo "==> 1b. Validating synced web assets..."
REQUIRED_FILES=(index.html dashboard.html settings.html style.css app.js app-cache.js auth-config.js utils.js resilience.js firebase-config.js manifest.json vendor/fontawesome/css/all.min.css vendor/fonts/google-fonts.css vendor/js/chart.umd.min.js vendor/js/html5-qrcode.min.js vendor/js/qrcode.min.js)
for req in "${REQUIRED_FILES[@]}"; do
  if [ ! -s "$WWW_DIR/$req" ]; then
    echo "ERROR: Missing or empty required web asset: $req" >&2
    exit 1
  fi
done
# Reject symlinks inside assets/www/
if find "$WWW_DIR" -type l | grep -q .; then
  echo "ERROR: Unexpected symlink detected inside $WWW_DIR" >&2
  exit 1
fi
# Abort if secrets, keystores, or nested APKs/archives ever appear in web assets
if find "$WWW_DIR" -type f \( -name ".env*" -o -name "*.keystore" -o -name "*.jks" -o -name "*.pem" -o -name "*.key" -o -name "*.apk" -o -name "*.p12" \) | grep -q .; then
  echo "ERROR: Forbidden secret/binary file detected inside $WWW_DIR" >&2
  exit 1
fi
# Record SHA-256 integrity manifest in build directory
(cd "$WWW_DIR" && find . -type f | sort | xargs sha256sum > "$BUILD_DIR/assets-manifest.sha256")
echo "    Validated $(wc -l < "$BUILD_DIR/assets-manifest.sha256") web assets."

echo "==> 2. Compiling Android resources with aapt2..."
"$BUILD_TOOLS/aapt2" compile --dir "$APP_SRC/res" -o "$BUILD_DIR/compiled_res/res.zip"

echo "==> 3. Linking APK & generating R.java..."
"$BUILD_TOOLS/aapt2" link \
  -o "$BUILD_DIR/base-unaligned.apk" \
  -I "$PLATFORM_JAR" \
  --manifest "$APP_SRC/AndroidManifest.xml" \
  --java "$BUILD_DIR/gen" \
  --min-sdk-version 24 \
  --target-sdk-version 35 \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  -A "$APP_SRC/assets" \
  "$BUILD_DIR/compiled_res/res.zip"

echo "==> 4. Compiling Java sources..."
javac --release 11 \
  -classpath "$PLATFORM_JAR" \
  -d "$BUILD_DIR/classes" \
  "$BUILD_DIR/gen/com/swagatobag/labworkspace/R.java" \
  "$APP_SRC/java/com/swagatobag/labworkspace/"*.java

echo "==> 5. Converting classes to DEX with d8..."
"$BUILD_TOOLS/d8" \
  --release \
  --lib "$PLATFORM_JAR" \
  --min-api 24 \
  --output "$BUILD_DIR/dex" \
  "$BUILD_DIR/classes/com/swagatobag/labworkspace/"*.class

echo "==> 6. Adding classes.dex into APK..."
cp "$BUILD_DIR/base-unaligned.apk" "$BUILD_DIR/with-dex.apk"
(cd "$BUILD_DIR/dex" && zip -q -u "$BUILD_DIR/with-dex.apk" classes.dex)

echo "==> 7. Zip-aligning APK..."
"$BUILD_TOOLS/zipalign" -f -p 4 "$BUILD_DIR/with-dex.apk" "$BUILD_DIR/aligned.apk"

echo "==> 8. Signing APK..."
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -alias androiddebugkey \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass android -keypass android \
    -dname "CN=Swagato Bag Lab Workspace, O=MDPL, C=IN" >/dev/null 2>&1
fi

"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEYSTORE_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --out "$OUT_APK" \
  "$BUILD_DIR/aligned.apk"

echo "==> 9. Verifying APK signature..."
"$BUILD_TOOLS/apksigner" verify --print-certs "$OUT_APK" | head -n 6
ls -lh "$OUT_APK"
echo "DONE: $OUT_APK"
