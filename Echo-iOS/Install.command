#!/bin/bash
# Local Personal Team install. Credentials and profiles are managed by Xcode.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ "$(uname -s)" == Darwin ]] || fail '請在 Mac 上執行。'
xcrun --find devicectl >/dev/null 2>&1 || fail '請安裝完整 Xcode 並在 Xcode 設定中選取 Command Line Tools。'
project=EchoRecorder.xcodeproj
base=(-project "$project" -scheme EchoRecorder -configuration Debug)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/EchoInstall.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT

read_settings() {
  xcodebuild "${base[@]}" -destination 'generic/platform=iOS' -showBuildSettings > "$tmp/settings"
  team=$(awk '$1=="DEVELOPMENT_TEAM" && $2=="=" {print $3;exit}' "$tmp/settings")
  bundle=$(awk '$1=="PRODUCT_BUNDLE_IDENTIFIER" && $2=="=" {print $3;exit}' "$tmp/settings")
}
read_settings
if [[ -z "$team" ]]; then
  printf '%s\n' '第一次安裝，請在 Xcode 登入自己的 Apple 帳號。' \
    '在 EchoRecorder 的 Signing & Capabilities 勾選 Automatically manage signing，選擇自己的 Personal Team。' \
    '請勿將密碼或憑證貼進終端機。選好後回來按 Return，或按 Control-C 取消。'
  open -a Xcode "$project"
  read -r
  read_settings
fi
[[ "$team" =~ ^[A-Z0-9]{10}$ ]] || fail '無法辨識團隊。請在 Xcode 選定自己的 Personal Team。'
if [[ "$bundle" == tw.echo.study.recorder ]]; then
  bundle="tw.echo.study.recorder.personal.$team"
fi
[[ "$bundle" =~ ^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$ ]] || fail '請檢查專案的 Bundle Identifier。'

# Use the same physical UDID for provisioning, signing and installation. Exclude
# simulator UUIDs, the generic iOS destination and unavailable devices.
LC_ALL=C xcodebuild "${base[@]}" -showdestinations > "$tmp/destinations"
awk '
 /Ineligible destinations/ {exit}
 /platform:[[:space:]]*iOS[[:space:]]*,/ && !/error:/ {
   if (!match($0, /[,{][[:space:]]*id:[[:space:]]*[0-9a-fA-F-]+[[:space:]]*,/)) next
   id=substr($0, RSTART, RLENGTH)
   sub(/^.*id:[[:space:]]*/, "", id); sub(/[[:space:]]*,$/, "", id)
   if (seen[id]++) next
   name=$0; sub(/^.*name:[[:space:]]*/, "", name); sub(/[[:space:]]*}.*/, "", name)
   print id, name
 }' "$tmp/destinations" > "$tmp/physical"
ids=()
while read -r id name; do
  [[ "$id" =~ ^([[:xdigit:]]{8}-[[:xdigit:]]{16}|[[:xdigit:]]{40})$ ]] || continue
  ids+=("$id")
  printf '%s) %s  …%s\n' "${#ids[@]}" "$name" "${id: -6}"
done < "$tmp/physical"
[[ -n "${ids[0]:-}" ]] || fail '沒有可用實機。請先解鎖、連接、信任 Mac，並在 Xcode 檢查配對與開發者模式。'
printf '請輸入自己裝置的編號，直接按 Return 取消。 '
read -r choice
[[ "$choice" =~ ^[1-9][0-9]{0,2}$ ]] && (( choice <= ${#ids[@]} )) || fail '已取消，未安裝。'
udid=${ids[choice-1]}
printf '裝置 …%s  團隊 %s  App %s\n' "${udid: -6}" "$team" "$bundle"
printf '%s\n' '請核對選用的是你自己的免費 Personal Team 和裝置。Xcode 將向 Apple 申請開發簽署並視需要登記裝置。' \
  '若已安裝相同 ID，將更新 App，重要錄音請先匯出。輸入 INSTALL 確認，其他輸入取消。'
read -r answer
[[ "$answer" == INSTALL ]] || fail '已取消，未安裝。'
xcodebuild "${base[@]}" -destination "platform=iOS,id=$udid" -derivedDataPath "$tmp/build" \
  -allowProvisioningUpdates -allowProvisioningDeviceRegistration CODE_SIGN_STYLE=Automatic \
  "DEVELOPMENT_TEAM=$team" "PRODUCT_BUNDLE_IDENTIFIER=$bundle" build \
  || fail '建置或簽署失敗，請在 Xcode 檢查帳號、裝置與簽署訊息。'
app="$tmp/build/Build/Products/Debug-iphoneos/EchoRecorder.app"
[[ -s "$app/embedded.mobileprovision" ]] || fail '找不到開發描述檔，未安裝。'
codesign --verify --deep --strict "$app" || fail '簽章檢查失敗，未安裝。'
xcrun devicectl device install app --device "$udid" "$app" \
  || fail '安裝失敗。請在 Xcode 選擇同一台實機，按 Run 查看原因。'
printf '%s\n' '已完成裝置安裝。請在 iPhone 或 iPad 開啟 Echo Local，授權麥克風並試錄。'
