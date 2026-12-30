#!/bin/sh
# Builds the Olad Phone app without Gradle or the Android SDK. Needs java 17+, aapt2, zipalign and apksigner (all in Ubuntu),
# and gets the Android classes and the dex tool by itself. The key that signs the app stays out of this repository:
# whoever has it can make updates that phones accept.
#   KEYSTORE=/path/olad.jks KEYPASS=... android/build.sh out.apk
#   SITE=http://10.0.2.2:9000 TEST=1 ...   for a test build that talks to another server
set -eu
OUT=$(realpath -m "${1:-olad.apk}"); cd "$(dirname "$0")"; LIB=${LIB:-$HOME/.cache/olad-android}; W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
get() { [ -f "$LIB/$2" ] || { mkdir -p "$LIB"; curl -fsSL "$1" -o "$LIB/$2.part"; mv "$LIB/$2.part" "$LIB/$2"; }; echo "$3  $LIB/$2" | sha256sum -c --quiet; }
get https://repo1.maven.org/maven2/org/robolectric/android-all/16-robolectric-13921718-2/android-all-16-robolectric-13921718-2.jar android.jar ead18e465e8a4c2b93a59d7d7a68c1830f3cd8f1b6bcdfd96f45d658ba979ce3
# Ubuntu's aapt2 can't read the resources of newer Androids, so those come from Android 13.
get https://repo1.maven.org/maven2/org/robolectric/android-all/13-robolectric-9030017/android-all-13-robolectric-9030017.jar res.jar 6e67dca81d30295e31ee6a28cfb601b6b66aaeaee51a92386ed099a64cea5996
get https://storage.googleapis.com/r8-releases/raw/8.7.18/r8.jar r8.jar badba8e0fd96dc9f41f53a0686f20fc08f1172a9816461fec13b6635b7c883fa
cp -r src res AndroidManifest.xml "$W"; cd "$W"
[ -z "${SITE:-}" ] || sed -i "s#URL = \"[^\"]*\"#URL = \"$SITE\"#" src/ng/olad/phone/Site.java
[ -z "${TEST:-}" ] || sed -i 's/usesCleartextTraffic="false"/usesCleartextTraffic="true"/' AndroidManifest.xml && sed -i 's/TEST = false/TEST = true/' src/ng/olad/phone/Site.java
aapt2 compile --dir res -o res.zip
aapt2 link -I "$LIB/res.jar" --manifest AndroidManifest.xml -o app.apk res.zip
mkdir classes; javac -nowarn --release 11 -classpath "$LIB/android.jar" -d classes $(find src -name '*.java')
java -cp "$LIB/r8.jar" com.android.tools.r8.D8 --release --min-api 30 --lib "$LIB/android.jar" --output . $(find classes -name '*.class')
python3 -c "import zipfile; zipfile.ZipFile('app.apk','a',zipfile.ZIP_DEFLATED).write('classes.dex')"
zipalign -f -p 4 app.apk "$OUT"
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYPASS --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true "$OUT"; rm -f "$OUT.idsig"
apksigner verify "$OUT"; ls -l "$OUT"
