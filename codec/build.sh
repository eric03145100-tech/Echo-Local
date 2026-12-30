#!/usr/bin/env bash
# Source the Emscripten 4.0.20 environment before running this file on Linux.
set -euo pipefail
src="$(cd "$(dirname "$0")" && pwd)"
work="${1:-$(mktemp -d)}"
cd "$src"
echo "8155bdaf6640bfcec206d543a152832d1737a225eb64edf7d9e4f912f0f04bac  ffmpeg-8.1.4.tar.xz" | sha256sum -c -
if ! test -f "$work/ffmpeg-8.1.4/ffbuild/config.mak"; then
  tar -xf ffmpeg-8.1.4.tar.xz -C "$work"
  cd "$work/ffmpeg-8.1.4"
  audio="$(sed -n '/^\/\* audio codecs \*\//,/^\/\* subtitles \*\//s/^extern const FFCodec ff_\(.*\)_decoder;.*/\1/p' libavcodec/allcodecs.c | paste -sd,)"
  test -n "$audio"
  emconfigure ./configure --cc=emcc --ar=emar --nm=emnm --ranlib=emranlib --target-os=none --arch=wasm32 \
    --enable-cross-compile --disable-x86asm --disable-asm --disable-pthreads --disable-autodetect \
    --disable-debug --disable-doc --disable-programs --disable-avdevice --disable-avfilter --disable-swscale \
    --disable-network --disable-everything --enable-small --enable-parsers --enable-decoder="$audio" \
    --enable-demuxer=aac,ac3,ac4,aiff,amr,amrnb,amrwb,ape,asf,au,avi,caf,dsf,dss,dts,dtshd,dv,eac3,flac,flv,gsm,gxf,iamf,iff,ircam,loas,matroska,mlp,mov,mp3,mpc,mpc8,mpegps,mpegts,mxf,nut,ogg,oma,qcp,rm,sbc,shorten,sox,spdif,tak,truehd,tta,voc,vqf,w64,wav,wtv,wv,xwma
else
  cd "$work/ffmpeg-8.1.4"
fi
emmake make -j"${JOBS:-4}" libavformat/libavformat.a libavcodec/libavcodec.a libswresample/libswresample.a libavutil/libavutil.a
emcc -Oz -I. "$src/decode.c" libavformat/libavformat.a libavcodec/libavcodec.a libswresample/libswresample.a libavutil/libavutil.a \
  --no-entry -sASYNCIFY -sASYNCIFY_STACK_SIZE=131072 -sSTACK_SIZE=1048576 -sEXPORTED_RUNTIME_METHODS=ccall -sALLOW_MEMORY_GROWTH -sENVIRONMENT=worker -sFILESYSTEM=0 -sMODULARIZE -sEXPORT_ES6 -sEXPORT_NAME=EchoDecoder -o "$src/decoder.mjs"
