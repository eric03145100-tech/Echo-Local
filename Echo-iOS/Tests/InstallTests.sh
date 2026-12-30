#!/bin/bash
# Exercise the command's branch logic only. No actual signing or physical device.
set -euo pipefail
cd "$(dirname "$0")/.."
mock=$(mktemp -d "${TMPDIR:-/tmp}/EchoMocks.XXXXXXXX")
trap 'rm -rf "$mock"' EXIT
export TRACE="$mock/trace" TMPDIR="$mock" PATH="$mock:$PATH"
cat > "$mock/xcodebuild" <<'MOCK'
#!/bin/bash
set -eu
echo "$*" >> "$TRACE"
case "$*" in
  *-showBuildSettings*)
    echo "    DEVELOPMENT_TEAM = ${TEAM-TEST000000}"
    echo "    PRODUCT_BUNDLE_IDENTIFIER = ${BUNDLE-tw.echo.study.recorder}" ;;
  *-showdestinations*)
    echo '{ platform:iOS Simulator, id:00008123-1111111111111111, name:iPhone simulator }'
    echo '{ platform:iOS, id:dvtdevice-DVTiPhonePlaceholder-iphoneos:placeholder, name:Any iOS Device }'
    if [ -z "${NONE:-}" ]; then
      echo '{ platform:iOS, arch:arm64, id:00008123-1234567890123456, name:My iPhone }'
      echo '{ platform:iOS, arch:arm64, id:00008123-1234567890123456, name:My iPhone }'
      echo '{ platform:iOS, arch:arm64, id:00008123-1234567890123457, name:My iPad }'
    fi
    echo 'Ineligible destinations'
    echo '{ platform:iOS, id:00008123-2222222222222222, name:Unavailable }' ;;
  *-allowProvisioningUpdates*)
    [ -z "${BAD_BUILD:-}" ] || exit 4
    while [ "$1" != "-derivedDataPath" ]; do shift; done
    app="$2/Build/Products/Debug-iphoneos/EchoRecorder.app"
    mkdir -p "$app"
    if [ -z "${NO_PROFILE:-}" ]; then echo fake > "$app/embedded.mobileprovision";fi ;;
  *) exit 90 ;;
esac
MOCK
printf '%s\n' '#!/bin/bash' 'echo Darwin' > "$mock/uname"
printf '%s\n' '#!/bin/bash' 'echo "xcrun $*" >> "$TRACE"' '[ "$1" = --find ] || [ -z "${BAD_INSTALL:-}" ]' > "$mock/xcrun"
printf '%s\n' '#!/bin/bash' 'echo "verify $*" >> "$TRACE"' '[ -z "${BAD_SIGN:-}" ]' > "$mock/codesign"
printf '%s\n' '#!/bin/bash' 'echo open >> "$TRACE"' > "$mock/open"
chmod +x "$mock"/{uname,xcrun,xcodebuild,codesign,open}
run_case() {
  : > "$TRACE"
  printf '%b\n' "$1" | /bin/bash Install.command > "$mock/out" 2>&1
}
no_install() {
  if run_case "$1" || grep -q 'device install app' "$TRACE";then echo 'Unexpected installation attempt';exit 1;fi
}
no_install '3\nINSTALL'
no_install '1\ncancel'
if grep -q -- '-allowProvisioningUpdates' "$TRACE";then exit 1;fi
no_install '1;exit\nINSTALL'
NONE=1 no_install '1\nINSTALL'
TEAM=bad no_install '2\nINSTALL'
BAD_BUILD=1 no_install '2\nINSTALL'
NO_PROFILE=1 no_install '2\nINSTALL'
BAD_SIGN=1 no_install '2\nINSTALL'
if BAD_INSTALL=1 run_case '2\nINSTALL' || grep -q '已完成裝置安裝' "$mock/out";then exit 1;fi
run_case '2\nINSTALL'
grep -q 'platform=iOS,id=00008123-1234567890123457 ' "$TRACE"
grep -q 'PRODUCT_BUNDLE_IDENTIFIER=tw.echo.study.recorder.personal.TEST000000' "$TRACE"
grep -q 'verify --deep --strict' "$TRACE"
grep -q 'device install app --device 00008123-1234567890123457 ' "$TRACE"
BUNDLE=custom.id run_case '1\nINSTALL'
grep -q 'PRODUCT_BUNDLE_IDENTIFIER=custom.id ' "$TRACE"
grep -q 'device install app --device 00008123-1234567890123456 ' "$TRACE"
echo 'PASS: 11 simulated installer branches'
