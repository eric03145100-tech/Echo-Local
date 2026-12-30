#!/usr/bin/env bash
# Run from a checkout of Echo Local on a standard public Ubuntu runner.
# Optional: EXPECTED_APK_SHA256=<digest> bash echo-android.sh ./already-signed.apk
set -euo pipefail
umask 077
export ANDROID_HOME="${ANDROID_HOME:?Android SDK is required}"
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
export ANDROID_SERIAL=emulator-5554
export ECHO_VERSION="${ECHO_VERSION:-1.0}"
base=app.echolocal.notes
case "$ECHO_VERSION" in
    1.0)
        code=1000
        new="$base.v1"
        prior=$base
        previous="9.7"
        previous_tag=v9.7.0
        previous_sha=01478ddd802cb55accf8a354392dc6935e27d70e549f9dff3565832284c42f5e
        ;;
    1.0.1)
        # 1.0 was signed with an ephemeral test key. Preserve both installations.
        code=1001
        new="$base.v101"
        prior="$base.v1"
        previous="1.0"
        previous_tag=v1.0.0
        previous_sha=8db0c4002a161f3f64cfcfbcde8e93270d90bd565605560e7a7616606cc298b7
        ;;
    1.0.2)
        # The test signer changes on every build. Leave 1.0.1 and its data intact.
        code=1002
        new="$base.v102"
        prior="$base.v101"
        previous="1.0.1"
        previous_tag=v1.0.1
        previous_sha=373966b66509d083f27182c92825d2d2c199593a35aea3779d5688ae9bd70982
        ;;
    *) echo "Unsupported version"; exit 1 ;;
esac
root=$PWD
work=$(mktemp -d)
apk="$work/EchoLocal-$ECHO_VERSION-Android.apk"
old="$work/previous.apk"
old_cert=1149be495fdaab6a35e8e295c535cd5db9afb6f35efb8fee71a868ac076f435f
pid=''
finish() {
    code=$?
    trap - EXIT
    if (( code )); then
        if test -s "$work/emulator.log"; then tail -n 35 "$work/emulator.log"; fi
        if [[ -n "$pid" ]]; then timeout 10 adb logcat -d -b crash | tail -n 50 || true; fi
    fi
    if [[ -n "$pid" ]]; then timeout 10 adb emu kill >/dev/null 2>&1 || kill "$pid" 2>/dev/null || true; fi
    rm -rf -- "$work"
    exit "$code"
}
trap finish EXIT
test -s web/sync-panel.mjs && test -s android/Main.java
test -c /dev/kvm
if ! test -w /dev/kvm; then
    sudo chgrp "$(id -gn)" /dev/kvm
    sudo chmod g+rw /dev/kvm
fi
export BT="$ANDROID_HOME/build-tools/35.0.0" JAR="$ANDROID_HOME/platforms/android-35/android.jar"
if [[ ! -x "$BT/apksigner" || ! -s "$JAR" ]]; then
    sdkmanager --install 'build-tools;35.0.0' 'platforms;android-35' </dev/null
fi
if (( $# )); then
    [[ $# == 1 && "${EXPECTED_APK_SHA256:-}" =~ ^[0-9a-f]{64}$ ]]
    cp -- "$1" "$apk"
    printf '%s  %s\n' "$EXPECTED_APK_SHA256" "$apk" | sha256sum -c -
else
    echo "Building a distinct, side-by-side test application. Signing credentials are temporary."
    mkdir -p "$work/src"
    cp -R android "$work/src/"
    ln -s "$root/web" "$work/src/web"
    (
        cd "$work/src"
        sed -i -E -e "s/package=\"app[.]echolocal[.]notes([.]v[0-9]+)?\"/package=\"$new\"/" \
               -e "s/android:label=\"Echo Local( [0-9.]+)?\"/android:label=\"Echo Local $ECHO_VERSION\"/" \
               -e "s/android:versionCode=\"[0-9]*\"/android:versionCode=\"$code\"/" \
               -e "s/android:versionName=\"[0-9.]*\"/android:versionName=\"$ECHO_VERSION\"/" \
               -e 's/android:name="\.Recorder"/android:name="app.echolocal.notes.Recorder"/' \
               -e 's/android:name="\.Main"/android:name="app.echolocal.notes.Main"/' android/AndroidManifest.xml
        STORE="$work/test.p12"
        KS_PASS=$(openssl rand -hex 30)
        export STORE KS_PASS
        keytool -genkeypair -alias echo-1 -keyalg RSA -keysize 3072 -validity 3650 \
            -storetype PKCS12 -keystore "$STORE" -storepass:env KS_PASS -keypass:env KS_PASS \
            -dname "CN=Echo Local $ECHO_VERSION test build" -noprompt
        bash android/build.sh
        mv out/EchoLocal-Android.apk "$apk"
        rm -f -- "$STORE"
    )
fi

# Compare all shipped web/model assets byte-for-byte with the tested source tree.
python3 - "$apk" <<'PY'
from pathlib import Path
from zipfile import ZipFile
import os, sys
with ZipFile(sys.argv[1]) as z:
    names=z.namelist()
    assert len(names)==len(set(names)) and z.getinfo('classes.dex').file_size>0
    files={p.relative_to('web').as_posix():p for p in Path('web').rglob('*') if p.is_file() and p.name!='.nojekyll'}
    assets={n[7:] for n in names if n.startswith('assets/') and not n.endswith('/') and n!='assets/.nojekyll'}
    assert set(files)==assets, sorted(set(files)^assets)
    for name, path in files.items():
        assert z.read('assets/'+name)==path.read_bytes(), name
    assert '<title>Echo Local '+os.environ['ECHO_VERSION'] in z.read('assets/index.html').decode()
    assert {'sync-panel.mjs','notes-panel.mjs','deadlines.mjs','sync-transport.mjs'} <= assets
    print('Exact web assets:', len(assets))
PY
signer() {
    "$BT/apksigner" verify --verbose --print-certs-pem "$1" > "$work/verified.pem" || return 1
    [[ $(grep -c -- '-----BEGIN CERTIFICATE-----' "$work/verified.pem") == 1 ]] || return 1
    openssl x509 -in "$work/verified.pem" -outform DER | sha256sum | cut -d' ' -f1
}
cert=$(signer "$apk")
echo "Signing certificate SHA-256 $cert"
"$BT/zipalign" -c 4 "$apk"
"$BT/aapt" dump badging "$apk" > "$work/manifest"
grep -F "versionCode='$code'" "$work/manifest" | grep -F "versionName='$ECHO_VERSION'"
grep -F "launchable-activity: name='$base.Main'" "$work/manifest"
if [[ $prior == "$base" ]] && grep -Fq "package: name='$base'" "$work/manifest"; then
    [[ $cert == "$old_cert" ]] || { echo "::error::Same package but different signer. Refusing to suggest uninstall."; exit 1; }
    APP=$base
else
    grep -F "package: name='$new'" "$work/manifest"
    APP=$new
fi
export APP
curl --fail --silent --show-error --location --retry 3 --max-time 180 \
   "https://github.com/eric03145100-tech/Echo-Local/releases/download/$previous_tag/EchoLocal-$previous-Android.apk" -o "$old"
printf '%s  %s\n' "$previous_sha" "$old" | sha256sum -c -
previous_cert=$(signer "$old")
if [[ $prior == "$base" ]]; then [[ $previous_cert == "$old_cert" ]]; fi

image='system-images;android-35;google_apis;x86_64'
sdkmanager --install 'platform-tools' 'emulator' "$image" </dev/null
export ANDROID_AVD_HOME="$work/avd"
mkdir -p "$ANDROID_AVD_HOME"
avdmanager create avd -f -n echo35 -k "$image" -p "$ANDROID_AVD_HOME/echo35.avd" -d pixel_6 <<< no
if [[ ! -e "$ANDROID_AVD_HOME/echo35.ini" ]]; then
    test -f "$ANDROID_AVD_HOME/echo35.avd/config.ini"
    printf 'avd.ini.encoding=UTF-8\npath=%s/echo35.avd\ntarget=android-35\n' "$ANDROID_AVD_HOME" > "$ANDROID_AVD_HOME/echo35.ini"
fi
emulator -list-avds | grep -Fx echo35
adb start-server
emulator -avd echo35 -port 5554 -no-window -no-boot-anim -no-snapshot -accel on \
     -gpu swiftshader -memory 3072 -camera-back none -camera-front none >"$work/emulator.log" 2>&1 </dev/null &
pid=$!
timeout 150 adb wait-for-device
for _ in {1..150}; do
    kill -0 "$pid"
    if [[ $(timeout 8 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r') == 1 ]]; then break; fi
    sleep 2
done
[[ $(adb shell getprop sys.boot_completed) == 1 ]]
[[ $(adb shell getprop ro.build.version.sdk) == 35 ]]
[[ $(adb shell getprop ro.product.cpu.abi) == x86_64 ]]
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb shell wm density 350
adb shell settings put system screen_off_timeout 600000
for setting in window_animation_scale transition_animation_scale animator_duration_scale; do
    adb shell settings put global "$setting" 0
done
uid_of() { adb shell pm list packages -U "$1" | awk -v p="package:$1" '$1==p {print $2}'; }
adb install -g "$old"
prior_uid=$(uid_of "$prior")
[[ "$prior_uid" =~ ^uid:[0-9]+$ ]]
if [[ "$APP" == "$prior" ]]; then
    adb install -r -g "$apk"
    mode="In-place update from 9.7.0 with unchanged UID and certificate"
else
    adb install -g "$apk"
    [[ $(uid_of "$APP") =~ ^uid:[0-9]+$ && $(uid_of "$APP") != "$prior_uid" ]]
    adb shell dumpsys package "$prior" | grep -F "versionName=$previous"
    mode="Side-by-side with $previous, preserving the older app and its UID"
fi
[[ $(uid_of "$prior") == "$prior_uid" ]]
echo "$mode"
adb shell dumpsys package "$APP" > "$work/after.txt"
grep -F "versionName=$ECHO_VERSION" "$work/after.txt"
grep -F "versionCode=$code" "$work/after.txt"
grep -F 'android.permission.RECORD_AUDIO: granted=true' "$work/after.txt"
mkdir -p out "$work/proof"
cd "$work/proof"
python3 -u - <<'PY'
import os, re, subprocess, time, xml.etree.ElementTree as ET, wave
from pathlib import Path
app=os.environ['APP']
def adb(*args):
    return subprocess.check_output(['adb',*map(str,args)],timeout=30)
def shell(*args):
    return adb('shell',*args).decode().strip()
def launch():
    info=shell('am','start','-W','-n',app+'/app.echolocal.notes.Main')
    print(info)
    assert 'Status: ok' in info and shell('pidof',app)
def screen(label):
    b=adb('exec-out','screencap','-p')
    assert b.startswith(b'\x89PNG') and len(b)>2000
    Path(label+'.png').write_bytes(b)
    print('Screenshot',label,len(b))
def find(needle, tap=False, budget=48, scroll=False):
    deadline=time.monotonic()+budget
    seen=[]
    count=0
    while time.monotonic()<deadline:
        dump=shell('uiautomator','dump','/sdcard/echo.xml')
        if 'dumped to' not in dump:
            time.sleep(1)
            continue
        seen=[]
        for n in ET.fromstring(adb('exec-out','cat','/sdcard/echo.xml')).iter('node'):
            txt=(n.get('text','')+' '+n.get('content-desc','')).strip()
            if txt:seen.append(txt[:60])
            box=list(map(int,re.findall(r'-?\d+',n.get('bounds',''))))
            if len(box)!=4 or not re.search(needle,txt,re.I):continue
            x,y,X,Y=box
            if X<=x or Y<=y:continue
            if tap:shell('input','tap',(x+X)//2,(y+Y)//2)
            print('UI matched',needle)
            return txt
        if scroll and count<3:
            shell('input','swipe',520,1650,520,1070,350)
            count+=1
        time.sleep(1)
    raise RuntimeError(f'Missing UI {needle}. Saw {seen[:36]}')
def recording():
    s=shell('dumpsys','activity','services',app)
    assert '.Recorder' in s and 'isForeground=true' in s,'Missing foreground service'
def asleep():
    assert re.search('mWakefulness=(Asleep|Dozing)',shell('dumpsys','power'))
launch()
find('背景錄音.*待命')
screen('android-home')
if os.environ['ECHO_VERSION'] in ('1.0.1','1.0.2'):
    find('匯入檔案',True)
    find('選擇檔案')
    screen('android-import')
    find('關閉',True)
find('雙向同步|本篇同步',True,scroll=True)
find('同步密語|匯出 .esync')
screen('android-sync')
# Return to a fresh home screen. This is before starting the audio service.
shell('am','force-stop',app)
launch()
find('背景錄音.*待命',True)
find('開始背景錄音',True)
find('背景錄音.*錄音中')
recording()
shell('input','keyevent','KEYCODE_HOME')
time.sleep(4)
focus=shell('dumpsys','window')+'\n'+shell('dumpsys','activity','activities')
assert re.search(r'(mCurrentFocus=|mResumedActivity|topResumedActivity).*?(launcher|Launcher)',focus)
recording()
shell('input','keyevent','KEYCODE_SLEEP')
time.sleep(2)
asleep()
recording()
time.sleep(8)
asleep()
recording()
shell('input','keyevent','KEYCODE_WAKEUP')
shell('wm','dismiss-keyguard')
launch()
find('背景錄音.*錄音中',True)
find('停止並儲存',True)
find('背景錄音.*已儲存')
screen('android-saved')
find('背景錄音.*已儲存',True)
text=find(r'匯出 Echo-\d+\.wav',True)
name=re.search(r'Echo-\d+\.wav',text)[0]
find(r'^(SAVE|儲存|保存)$',True)
for _ in range(25):
    if name in shell('ls','/sdcard/Download').splitlines():break
    time.sleep(1)
time.sleep(2)
adb('pull','/sdcard/Download/'+name,'echo.wav')
with wave.open('echo.wav') as wav:
    assert (wav.getframerate(),wav.getnchannels(),wav.getsampwidth())==(16000,1,2)
    frames=wav.getnframes()
    pcm=wav.readframes(frames)
    assert frames>=14*16000 and len(pcm)==frames*2
    message='WAV %.2f s, mono 16 kHz PCM16. Nonzero sample bytes %s.'%(frames/16000,sum(bool(b) for b in pcm))
    print(message)
    Path('android-results.txt').write_text(message+'\n')
    if not any(pcm):print('::warning::Virtual microphone was silent. Only WAV format, duration and app state were checked.')
assert shell('pidof',app)
Path('echo.wav').unlink()
PY
cd "$root"
mkdir -p android-check
cp "$work/proof/"*.png "$work/proof/"*.txt android-check/
{
    echo "### Android 15 emulator (x86_64)"
    echo "- App ID $APP"
    echo "- $mode"
    echo "- APK verified, WebView launch and encrypted sync panel opened"
    echo "- Recorder stayed active at Home and while the display slept"
    cat android-check/android-results.txt
    echo "- Virtual device only. No physical microphone or audio quality claim."
    echo "- Certificate SHA-256 $cert"
} | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
cp "$apk" out/
sha256sum "out/${apk##*/}"

