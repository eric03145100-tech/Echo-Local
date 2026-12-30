#!/bin/bash
# Build from the exact Echo 1.0 checkout. All signing identities stay off CI.
set -euo pipefail
cd "${1:-.}"
out="$PWD/out"
mkdir -p "$out"
cd Echo-iOS
tmp=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/echo-ios.XXXXXXXX")
proof="$tmp/proof"
mkdir "$proof"
device=""
cleanup() {
  if [[ -n "$device" ]]; then xcrun simctl shutdown "$device" >/dev/null 2>&1 || true; fi
  rm -rf "$tmp"
}
trap cleanup EXIT
report() { printf '%s\n' "$*" | tee -a "$proof/tests.txt"; }
report "Echo Local 1.0 (9) / $(git rev-parse HEAD)"
report "$(xcodebuild -version)"
report "Apple CI host $(uname -m)"
plutil -lint Info.plist
bash Tests/InstallTests.sh | tee -a "$proof/tests.txt"
for name in Assistant VoiceGain; do
  xcrun swiftc -parse-as-library -target "$(uname -m)-apple-macosx13.0" \
    "App/$name.swift" "Tests/${name}Tests.swift" -o "$tmp/$name"
  "$tmp/$name" | tee -a "$proof/tests.txt"
  report "PASS $name"
done

cat > "$tmp/check.py" <<'PY'
import sys, plistlib
with open(sys.argv[1], "rb") as f:
    p=plistlib.load(f)
assert p["CFBundleShortVersionString"]=="1.0" and str(p["CFBundleVersion"])=="9"
assert p["CFBundleIdentifier"]=="tw.echo.study.recorder"
assert set(map(int,p["UIDeviceFamily"])) == {1,2}
assert "audio" in p["UIBackgroundModes"]
for key in ["NSCameraUsageDescription","NSMicrophoneUsageDescription","NSSpeechRecognitionUsageDescription"]:
    assert p[key].strip()
for suffix in ("","~ipad"):
    orientations=p["UISupportedInterfaceOrientations"+suffix]
    assert all("UIInterfaceOrientation"+s in orientations for s in ("Portrait","LandscapeLeft","LandscapeRight"))
print("PASS 1.0 (9), iPhone+iPad, orientations declared, background audio mode and usage descriptions")
PY

project=(-project EchoRecorder.xcodeproj -scheme EchoRecorder)
xcodebuild -quiet "${project[@]}" -configuration Release -destination 'generic/platform=iOS' \
  -derivedDataPath "$tmp/device" CODE_SIGNING_ALLOWED=NO build
app="$tmp/device/Build/Products/Release-iphoneos/EchoRecorder.app"
python3 "$tmp/check.py" "$app/Info.plist" | tee -a "$proof/tests.txt"
test -x "$app/EchoRecorder"
cmp App/academic.json "$app/academic.json"
xcrun lipo "$app/EchoRecorder" -verify_arch arm64
test ! -e "$app/embedded.mobileprovision"
ipa="$out/EchoLocal-1.0-iPhone-iPad-unsigned.ipa"
(
  cd "$tmp"
  mkdir Payload
  ditto "$app" Payload/EchoRecorder.app
  ditto -c -k --keepParent Payload "$ipa"
  unzip -tq "$ipa"
  unzip -p "$ipa" Payload/EchoRecorder.app/EchoRecorder | cmp - "$app/EchoRecorder"
)
report "PASS unsigned iOS release archive, arm64 and embedded vocabulary"
report "$(cd "$out" && shasum -a 256 "$(basename "$ipa")")"

cat > "$tmp/pick.py" <<'PY'
import json, sys, subprocess, re
def listing(name):
    return json.loads(subprocess.check_output(["xcrun","simctl","list",name,"-j"]))[name]
runtimes = [r for r in listing("runtimes") if r.get("isAvailable") and r["name"].startswith("iOS ") and int(r["version"].split(".")[0])>=16]
runtimes.sort(key=lambda r:tuple(map(int,re.findall(r"\d+",r["version"]))))
all_devices=listing("devices")
for family in ("iPhone","iPad"):
    def score(d):
        name=d["name"]
        return (name=="iPhone 16 Pro Max", "iPad Pro" in name, "Pro Max" in name, "13-inch" in name or "12.9-inch" in name)
    found=False
    for r in runtimes:
        devices=[d for d in all_devices.get(r["identifier"],[]) if d.get("isAvailable") and d["name"].startswith(family)]
        if devices:
            d=max(devices,key=score)
            print(family,d["udid"],d["name"]+" / "+r["name"],sep="|")
            found=True
            break
    if found: continue
    for r in runtimes:
        types = [t for t in r.get("supportedDeviceTypes",[]) if t["name"].startswith(family)]
        if not types: continue
        t=max(types,key=score)
        uid=subprocess.check_output(["xcrun","simctl","create","Echo QA "+family,t["identifier"],r["identifier"]],text=True).strip()
        print(family,uid,t["name"]+" / "+r["name"],sep="|")
        found=True
        break
    if not found: sys.exit("Missing iOS Simulator runtime for "+family)
PY
if ! python3 "$tmp/pick.py" > "$tmp/devices"; then
  latest=$(ls -d /Applications/Xcode_*.app | sort -V | tail -1)
  export DEVELOPER_DIR="$latest/Contents/Developer"
  report "Simulator $(xcodebuild -version)"
  python3 "$tmp/pick.py" > "$tmp/devices"
fi
cat "$tmp/devices"
xcodebuild -quiet "${project[@]}" -configuration Debug -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' ARCHS="$(uname -m)" ONLY_ACTIVE_ARCH=YES \
  -derivedDataPath "$tmp/sim" CODE_SIGNING_ALLOWED=NO build
app="$tmp/sim/Build/Products/Debug-iphonesimulator/EchoRecorder.app"
python3 "$tmp/check.py" "$app/Info.plist" | tee -a "$proof/tests.txt"
bundle=$(plutil -extract CFBundleIdentifier raw "$app/Info.plist")
while IFS='|' read -r family udid model <&3; do
  [[ "$udid" =~ ^[0-9A-Fa-f-]+$ ]]
  device="$udid"
  report "Testing $model"
  xcrun simctl bootstatus "$device" -b > "$tmp/boot-$family.log" || { tail -30 "$tmp/boot-$family.log"; exit 1; }
  xcrun simctl install "$device" "$app"
  installed=$(xcrun simctl get_app_container "$device" "$bundle" app)
  cmp "$installed/EchoRecorder" "$app/EchoRecorder"
  launched=$(xcrun simctl launch "$device" "$bundle" -AppleLanguages '(zh-Hant)' -AppleLocale zh_TW)
  echo "$launched"
  pid=${launched##* }
  [[ "$pid" =~ ^[0-9]+$ ]]
  sleep 12
  kill -0 "$pid"
  screenshot="$proof/$family.png"
  xcrun simctl io "$device" screenshot "$screenshot"
  test -s "$screenshot"
  kill -0 "$pid"
  report "PASS $model / installed, launched, alive after 12 seconds"
  sips -g pixelWidth -g pixelHeight "$screenshot" | tail -2 | tee -a "$proof/tests.txt"
  report "$(cd "$proof" && shasum -a 256 "$family.png")"
  xcrun simctl shutdown "$device"
  device=""
done 3< "$tmp/devices"
test -s "$proof/iPhone.png" && test -s "$proof/iPad.png" || exit 1
report "Only Simulator launches were tested. No physical device signing, recording, lock screen, speech recognition or rotation test."
(cd "$proof" && zip -q "$out/EchoLocal-1.0-Apple-Tests.zip" tests.txt iPhone.png iPad.png)

cat > "$out/EchoLocal-1.0-iPhone-iPad-Install.txt" <<'TXT'
Echo Local 1.0（組建 9）｜iPhone、iPad 個人安裝
適用於 iOS 或 iPadOS 16 以上。先備份錄音、手記和照片。若已安裝舊版，請保留原本的 Team 與 Bundle Identifier，避免資料分散到另一份 App。

有 Mac 和 Xcode
1. 從下方下載 EchoLocal-1.0-iOS-Xcode.zip，解壓後開啟 Echo-iOS 資料夾。
   https://github.com/eric03145100-tech/Echo-Local/releases/download/v1.0.0/EchoLocal-1.0-iOS-Xcode.zip
2. 在 Xcode 登入自己的 Apple 帳號。將裝置接到 Mac，解鎖、信任電腦，依 Xcode 提示配對及啟用開發者模式。請勿把密碼、簽章或描述檔上傳到 GitHub。
3. 在專案目錄執行 Install.command。第一次請依提示在 Xcode 的 Signing & Capabilities 勾選 Automatically manage signing 並選擇自己的 Personal Team，回到安裝工具按 Return。
4. 選擇自己的裝置，核對裝置與識別碼再輸入 INSTALL。安裝工具會使用 Xcode 在這台 Mac 上建置並簽署。另一台裝置請重複安裝。若工具無法使用，直接在 Xcode 開啟 EchoRecorder.xcodeproj、確認該團隊及個人唯一識別碼、選實機按 Run。
5. 免費 Personal Team 的開發描述檔自核發起有效 7 天。到期後請以相同團隊及識別碼重新建置安裝。個人測試無須購買開發者會員。安裝後先試錄、鎖定螢幕、解鎖、停止、回聽和匯出，再進行重要錄音。
   https://developer.apple.com/help/account/basics/about-your-developer-account/

只有 iPhone 或 iPad
使用 Safari 開啟 https://eric03145100-tech.github.io/Echo-Local/ 並選「分享 → 加入主畫面」。網頁版需保持畫面開啟，瀏覽器可能在鎖屏時暫停錄音。原生 App 與網頁版的資料分開。要整理手記，先在原生 App 匯出 TXT，再到網頁版的「雙向同步」匯入原錄音日與文字檔。

下載清單中的 unsigned.ipa 是未簽署的實機建置檔，不能直接點選安裝。一般使用者請採用上方的 Xcode 專案。Apple-Tests.zip 內含模擬器啟動畫面和檢查紀錄，未涵蓋真機收音或背景行為。
TXT
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
  cat "$proof/tests.txt" >> "$GITHUB_STEP_SUMMARY"
fi
