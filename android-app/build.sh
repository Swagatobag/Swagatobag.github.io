#!/usr/bin/env bash
set -euo pipefail

# Build Swagato Bag — Clinical Lab Workspace Android APK
# Uses Android SDK build-tools directly (zero Gradle/Maven downloads required).

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
SDK="${ANDROID_HOME:-/opt/android-sdk}"
BUILD_TOOLS="$SDK/build-tools/35.0.0"
PLATFORM_JAR="$SDK/platforms/android-35/android.jar"

APP_SRC="$SCRIPT_DIR/app/src/main"
BUILD_DIR="$SCRIPT_DIR/build"
WWW_DIR="$APP_SRC/assets/www"
OUT_APK="$BUILD_DIR/LabWorkspace.apk"
KEYSTORE="$BUILD_DIR/debug.keystore"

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
  --version-code 1 \
  --version-name "1.0.0" \
  -A "$APP_SRC/assets" \
  "$BUILD_DIR/compiled_res/res.zip"

echo "==> 4. Compiling Java sources..."
javac --release 11 \
  -classpath "$PLATFORM_JAR" \
  -d "$BUILD_DIR/classes" \
  "$BUILD_DIR/gen/com/swagatobag/labworkspace/R.java" \
  "$APP_SRC/java/com/swagatobag/labworkspace/MainActivity.java"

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
  --ks-key-alias androiddebugkey \
  --ks-pass pass:android \
  --key-pass pass:android \
  --out "$OUT_APK" \
  "$BUILD_DIR/aligned.apk"

echo "==> 9. Verifying APK signature..."
"$BUILD_TOOLS/apksigner" verify --print-certs "$OUT_APK" | head -n 6
ls -lh "$OUT_APK"
echo "DONE: $OUT_APK"
