#!/bin/bash
set -e
cd "$(dirname "$0")"
DEVICE=$(xcrun simctl list devices available -j | python3 -c 'import sys,json;print(next(x["udid"] for k,v in json.load(sys.stdin)["devices"].items() if "iOS" in k for x in v if x["name"].startswith("iPhone")))')
open -a Simulator
xcrun simctl bootstatus "$DEVICE" -b
xcodebuild -project EchoRecorder.xcodeproj -scheme EchoRecorder -destination "platform=iOS Simulator,id=$DEVICE" -derivedDataPath "$PWD/Build" CODE_SIGNING_ALLOWED=NO build
xcrun simctl install "$DEVICE" Build/Build/Products/Debug-iphonesimulator/EchoRecorder.app
xcrun simctl launch "$DEVICE" tw.echo.study.recorder
