#!/bin/bash
set -eu
: "${BT:?Android Build Tools 35 directory}" "${JAR:?android.jar}" "${STORE:?signing keystore}" "${KS_PASS:?password}"
D=$(mktemp -d)
trap 'rm -rf "$D"' EXIT
mkdir -p "$D/res/drawable" "$D/classes" out
cp web/icon-192.png "$D/res/drawable/icon.png"
if [ -n "${ECJ:-}" ];then
 java -jar "$ECJ" -1.8 -proc:none -classpath "$JAR" -d "$D/classes" android/*.java
else
 javac -source 8 -target 8 -classpath "$JAR" -d "$D/classes" android/*.java
fi
"$BT/d8" --min-api 26 --lib "$JAR" --output "$D" "$D"/classes/app/echolocal/notes/*.class
"$BT/aapt" package -f -M android/AndroidManifest.xml -S "$D/res" -I "$JAR" -A web -F "$D/a.apk"
(cd "$D"; zip -q a.apk classes.dex)
"$BT/zipalign" -f 4 "$D/a.apk" "$D/b.apk"
"$BT/apksigner" sign --ks "$STORE" --ks-pass env:KS_PASS --out out/EchoLocal-Android.apk "$D/b.apk"
"$BT/apksigner" verify --verbose out/EchoLocal-Android.apk
