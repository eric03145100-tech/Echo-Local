Echo Local uses FFmpeg 8.1.4 (https://ffmpeg.org/), copyright the FFmpeg
developers, under the GNU Lesser General Public License v2.1 or later.
The decoder module and its C interface in this folder are distributed
under the same terms. See LICENSE.txt. There is no warranty.

The complete unmodified library source is included in ffmpeg-8.1.4.tar.xz
from https://ffmpeg.org/releases/ffmpeg-8.1.4.tar.xz. The bridge uses Asyncify to read file ranges and wait for each batch of
PCM to be accepted by the page before continuing. The module uses
libavformat, libavcodec, libswresample and libavutil. Network protocols,
GPL components, nonfree components and external codec libraries are disabled.

To rebuild or replace this independent WebAssembly module, source the
Emscripten 4.0.20 environment (https://emscripten.org/) on Linux and run
"bash build.sh" from this folder. Supply an empty working directory as the
first argument to keep the source tree and object files for changes.
The build script verifies the original compressed source on extraction.
Edit the extracted tree or decode.c, then run the script again with the
same working directory to relink. Serve decoder.mjs and decoder.wasm
next to each other under codec/. To update a desktop build, replace these
files under web/codec/ in the Echo Local repository, run python3 cache.py
and rebuild with bash desktop.sh and Go. For an existing local installation,
this folder is served under /codec/ while the app is running.

本機影音解碼使用 FFmpeg 8.1.4，依 LGPL 2.1 或更新版本授權。
完整原始碼、重建指令與授權條款都收在這個資料夾。
