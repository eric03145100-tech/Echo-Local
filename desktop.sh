#!/bin/sh
set -eu
mkdir -p out
for name in linux-amd64 windows-amd64 darwin-arm64 darwin-amd64; do
 os=${name%-*}
 arch=${name#*-}
 target="out/EchoLocal-$name"
 if [ "$os" = windows ];then target="$target.exe";fi
 CGO_ENABLED=0 GOOS=$os GOARCH=$arch go build -trimpath -ldflags="-s -w -buildid=" -o "$target" main.go background.go
done
