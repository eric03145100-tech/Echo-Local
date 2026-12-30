"""Native Windows and macOS Echo Local release packaging. Run at project root."""
import hashlib
import http.client
import json
import os
from pathlib import Path
import platform
import plistlib
import shutil
import socket
import subprocess as sp
import sys
import tempfile
import time
import zipfile

HOST, PORT = '127.0.0.1', 48931
ORIGIN = 'http://127.0.0.1:48931'
APP = 'Echo Local.app'
WIN_EXE = 'EchoLocal.exe'
ROOT = Path.cwd()
OUT = ROOT / 'out'
VERSION = os.environ.get('ECHO_VERSION', '1.0')
BUILD = {'1.0': '1000', '1.0.1': '1001', '1.0.2': '1002'}[VERSION]

# All paths come from environment variables, not interpolation into PowerShell code.
WINDOWS_INSTALL = r"""@echo off
setlocal
set "ECHO_INSTALL_SOURCE=%~dp0"
set "ECHO_INSTALL_TEST="
if /i "%~1"=="--test" set "ECHO_INSTALL_TEST=%~dp0InstallTest"
powershell.exe -NoLogo -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $bin=Join-Path $env:LOCALAPPDATA 'Programs\Echo Local'; $links=[Environment]::GetFolderPath('Programs'); if($env:ECHO_INSTALL_TEST){ $bin=Join-Path $env:ECHO_INSTALL_TEST 'Echo Local'; $links=$env:ECHO_INSTALL_TEST }; [IO.Directory]::CreateDirectory($bin) | Out-Null; $exe=Join-Path $bin 'EchoLocal.exe'; Copy-Item -LiteralPath (Join-Path $env:ECHO_INSTALL_SOURCE 'EchoLocal.exe') -Destination $exe -Force; $w=New-Object -ComObject WScript.Shell; $lnk=$w.CreateShortcut((Join-Path $links 'Echo Local.lnk')); $lnk.TargetPath=$exe; $lnk.WorkingDirectory=$bin; $lnk.Description='Echo Local @VERSION@'; $lnk.Save(); $target=$w.CreateShortcut((Join-Path $links 'Echo Local.lnk')).TargetPath; if(-not [IO.File]::Exists($target)){ throw 'Shortcut destination does not exist' }; if((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ne (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash){ throw 'Incorrect shortcut target' }; if($env:ECHO_INSTALL_TEST){ [IO.File]::WriteAllText((Join-Path $links 'target.txt'), $target) }"
if errorlevel 1 (
 echo Installation failed. Quit Echo Local before installing.
 if not defined ECHO_INSTALL_TEST pause
 exit /b 1
)
echo Echo Local @VERSION@ installed. Launch it from Start.
if not defined ECHO_INSTALL_TEST pause
exit /b 0
""".replace("@VERSION@", VERSION)

MAC_INSTALL = """#!/bin/sh
set -eu
cd "$(dirname "$0")"
dest="$HOME/Applications"
if [ "${1:-}" = "--test" ]; then dest="$PWD/InstallTest"; fi
mkdir -p "$dest"
target="$dest/Echo Local.app"
if [ -e "$target" ] || [ -L "$target" ]; then
  echo "已存在 Echo Local.app。請先結束舊版，將舊版移到其他位置，並重新執行安裝。"
  exit 1
fi
/usr/bin/ditto 'Echo Local.app' "$target"
/usr/bin/codesign --verify --strict --deep "$target"
echo "安裝完成。請開啟 $target"
"""

# Cocoa owns the localhost server, gives the user a real Quit menu, and keeps
# microphone usage associated with the app bundle on macOS.
LAUNCHER = r"""
#import <Cocoa/Cocoa.h>
#include <string.h>
#include <unistd.h>
@interface EchoApp : NSObject <NSApplicationDelegate>
@property (strong) NSTask *server;
@end

static NSURL *serverURL(void) {
    return [[[NSBundle mainBundle] bundleURL] URLByAppendingPathComponent:@"Contents/Helpers/EchoServer"];
}

@implementation EchoApp
- (void)showNotes:(id)sender {
    [[NSWorkspace sharedWorkspace] openURL:[NSURL URLWithString:@"http://127.0.0.1:48931/"]];
}
- (BOOL)applicationShouldHandleReopen:(NSApplication *)app hasVisibleWindows:(BOOL)visible {
    if (self.server.running) [self showNotes:nil];
    return YES;
}
- (void)applicationDidFinishLaunching:(NSNotification *)notification {
    NSMenu *bar = [NSMenu new];
    NSMenuItem *root = [bar addItemWithTitle:@"Echo Local" action:nil keyEquivalent:@""];
    NSMenu *menu = [[NSMenu alloc] initWithTitle:@"Echo Local"];
    [menu addItemWithTitle:@"開啟筆記" action:@selector(showNotes:) keyEquivalent:@"o"].target = self;
    [menu addItem:[NSMenuItem separatorItem]];
    [menu addItemWithTitle:@"結束 Echo Local" action:@selector(terminate:) keyEquivalent:@"q"];
    root.submenu = menu;
    NSApp.mainMenu = bar;
    self.server = [NSTask new];
    self.server.executableURL = serverURL();
    self.server.terminationHandler = ^(NSTask *task){
        dispatch_async(dispatch_get_main_queue(), ^{
            NSAlert *a = [NSAlert new];
            a.messageText = @"Echo Local 已停止。請確認沒有其他版本正在執行。";
            [a runModal];
            [NSApp terminate:nil];
        });
    };
    NSError *error = nil;
    if (![self.server launchAndReturnError:&error]) {
        [NSApp presentError:error];
        [NSApp terminate:nil];
    }
}
- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication *)sender {
    if (self.server.running) {
        NSAlert *a = [NSAlert new];
        a.messageText = @"已停止錄音並儲存了嗎？";
        [a addButtonWithTitle:@"繼續使用"];
        [a addButtonWithTitle:@"結束"];
        if ([a runModal] != NSAlertSecondButtonReturn) return NSTerminateCancel;
        self.server.terminationHandler = nil;
        [self.server terminate];
        [self.server waitUntilExit];
    }
    return NSTerminateNow;
}
@end

int main(int argc, char **argv) {
    @autoreleasepool {
        if (argc == 2 && strcmp(argv[1],"--self-test")==0) {
            // Same embedded server as the interactive app, no browser or GUI in CI.
            const char *path = serverURL().fileSystemRepresentation;
            execl(path, path, "--self-test", (char *)NULL);
            return 126;
        }
        NSApplication *application = [NSApplication sharedApplication];
        [application setActivationPolicy:NSApplicationActivationPolicyRegular];
        EchoApp *delegate = [EchoApp new];
        application.delegate = delegate;
        [application run];
        return delegate.server.terminationStatus;
    }
}
"""

COMMON = """
啟動後會由預設瀏覽器開啟 http://127.0.0.1:48931/ 。請只開一個版本。
在「講義」整理課堂筆記，確認期限後匯出 ICS。可另存 Word、Markdown 及 EML。
開啟同步面板。可離線交換加密 .esync 檔，也可選用已有的私人 WebDAV 空間。
筆記保存在當前瀏覽器與網址下。網頁版和桌面版使用不同網址，換裝置或瀏覽器前請備份。
背景錄音另存在家目錄的 EchoLocal 資料夾。請先取得錄音同意，短錄並回聽，確認儲存後再關閉程式。
系統睡眠、權限或強制結束可能中斷錄音。連網及第三方模型均為選用，請自行核對服務費用。
本機測試包未取得發行商憑證，作業系統可能阻止執行。請勿關閉系統防護。
如無法執行，可使用網頁版 https://eric03145100-tech.github.io/Echo-Local/
"""

WIN_NOTES = f"""Echo Local {VERSION}　Windows x64

請先解壓縮，備份筆記並結束正在執行的舊版。
安裝請雙擊 Install.cmd，完成後在開始功能表選 Echo Local。
程式會複製到 %LOCALAPPDATA%\\Programs\\Echo Local。移除時可刪除該程式及其開始功能表捷徑。
若希望直接使用，可從解壓後的資料夾啟動 EchoLocal.exe。
使用期間請保留命令視窗。確認錄音已經儲存後，在命令視窗按 Ctrl+C 結束。未經 Authenticode 簽署。
"""

MAC_NOTES = f"""Echo Local {VERSION}　macOS 13 以上

請先解壓縮，備份筆記並結束正在執行的舊版。
可將 Echo Local.app 拖到「應用程式」，或執行 Install.command 安裝至家目錄的 Applications。
開啟 Echo Local.app 即可使用。關掉網頁後可點 Dock 圖示再開。結束時請先儲存，再選 Echo Local 選單的「結束」。
採用本機臨時簽名（ad hoc），未經 Apple 公證。
"""

def check(ok, msg):
    if not ok:
        raise RuntimeError(msg)


def run(*cmd, **kwargs):
    return sp.run(list(map(str, cmd)), check=True, **kwargs)


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest() if hasattr(hashlib, 'file_digest') else hashlib.sha256(f.read()).hexdigest()


def build_go(output, arch, osname):
    output.parent.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ, CGO_ENABLED='0', GOARCH=arch, GOOS=osname)
    run('go', 'build', '-trimpath', '-ldflags=-s -w -buildid=', '-o', output,
        'main.go', 'background.go', env=env)
    info = run('go', 'version', '-m', output, capture_output=True, text=True).stdout
    check(f'GOARCH={arch}' in info and f'GOOS={osname}' in info, 'Wrong build architecture')
    print(info)


def mac(stage, tmp, archive, arch):
    (stage / 'README.txt').write_text(MAC_NOTES + COMMON, encoding='utf-8')
    script = stage / 'Install.command'
    script.write_text(MAC_INSTALL, encoding='utf-8')
    script.chmod(0o755)
    app = stage / APP
    content = app / 'Contents'
    helper = content / 'Helpers' / 'EchoServer'
    universal = VERSION == '1.0.2'
    if universal:
        helper.parent.mkdir(parents=True, exist_ok=True)
        for cpu in ['amd64', 'arm64']:
            build_go(tmp / cpu, cpu, 'darwin')
        run('xcrun', 'lipo', '-create', tmp / 'amd64', tmp / 'arm64', '-output', helper)
    else:
        build_go(helper, arch, 'darwin')
    run('codesign', '--force', '--sign', '-', '--timestamp=none', helper)
    manifest = dict(CFBundleName='Echo Local', CFBundleDisplayName='Echo Local',
                    CFBundleIdentifier='app.echolocal.desktop', CFBundlePackageType='APPL',
                    CFBundleExecutable='EchoLocal', CFBundleShortVersionString=VERSION,
                    CFBundleVersion=BUILD, CFBundleInfoDictionaryVersion='6.0',
                    LSMinimumSystemVersion='13.0', NSHighResolutionCapable=True,
                    NSMicrophoneUsageDescription='錄製課堂音訊，儲存在這台 Mac。')
    (content / 'Info.plist').write_bytes(plistlib.dumps(manifest))
    run('plutil', '-lint', content / 'Info.plist')
    source = tmp / 'launcher.m'
    source.write_text(LAUNCHER, encoding='utf-8')
    exe = content / 'MacOS' / 'EchoLocal'
    exe.parent.mkdir()
    native = 'arm64' if arch == 'arm64' else 'x86_64'
    cpus = ['x86_64', 'arm64'] if universal else [native]
    flags = [flag for cpu in cpus for flag in ['-arch', cpu]]
    run('xcrun', 'clang', *flags, '-mmacosx-version-min=13.0',
        '-fobjc-arc', '-fblocks', '-framework', 'Cocoa', source, '-o', exe)
    for target in (exe, helper):
        run('xcrun', 'lipo', target, '-verify_arch', *cpus)
    run('codesign', '--force', '--sign', '-', '--timestamp=none', app)
    run('codesign', '--verify', '--strict', '--deep', app)
    run('ditto', '-c', '-k', '--keepParent', stage, archive)
    unpack = tmp / 'unpack'
    run('ditto', '-x', '-k', archive, unpack)
    extracted = unpack / stage.name
    run('./Install.command', '--test', cwd=extracted)
    installed = extracted / 'InstallTest' / APP
    run('codesign', '--verify', '--strict', '--deep', installed)
    check(digest(helper) == digest(installed / helper.relative_to(app)), 'Installed server differs')
    return installed / exe.relative_to(app)


def windows(stage, tmp, archive):
    (stage / 'README.txt').write_text(WIN_NOTES + COMMON, encoding='utf-8-sig')
    (stage / 'Install.cmd').write_text(WINDOWS_INSTALL, encoding='ascii')
    exe = stage / WIN_EXE
    build_go(exe, 'amd64', 'windows')
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as z:
        for file in sorted(stage.iterdir()):
            z.write(file, file.relative_to(stage.parent))
    unpack = tmp / 'unpack'
    with zipfile.ZipFile(archive) as z:
        z.extractall(unpack)
    extracted = unpack / stage.name
    run('cmd.exe', '/D', '/C', 'Install.cmd', '--test', cwd=extracted)
    installed = extracted / 'InstallTest' / 'Echo Local' / WIN_EXE
    check((extracted / 'InstallTest' / 'Echo Local.lnk').is_file(), 'Missing shortcut')
    # Shell links can expand an 8.3 path such as RUNNER~1. Compare file
    # identity, not the two path strings. Also check the binary hash.
    target = (extracted / 'InstallTest' / 'target.txt').read_text(encoding='utf-8-sig')
    check(installed.samefile(target), 'The shortcut does not target the installed file')
    check(digest(exe) == digest(installed), 'Installed EXE differs')
    return installed


def probe(exe):
    # Refuse to test an existing instance on the same port.
    with socket.socket() as s:
        s.bind((HOST, PORT))
    with sp.Popen([str(exe), '--self-test'], cwd=exe.parent) as proc:
        conn = http.client.HTTPConnection(HOST, PORT, timeout=30)
        try:
            for _ in range(120):
                check(proc.poll() is None, 'Installed binary stopped before startup')
                try:
                    conn.connect()
                    break
                except OSError:
                    time.sleep(.25)
            else:
                raise RuntimeError('No response from installed app')
            files = [p for p in sorted(Path('web').rglob('*')) if p.is_file() and
                     not any(x.startswith(('.', '_')) for x in p.relative_to('web').parts)]
            check({'sync-panel.mjs','notes-core.mjs','app.js','index.html','deadlines.mjs'} <=
                  {p.name for p in files}, 'Incomplete Echo build')
            for path in files:
                rel = path.relative_to('web').as_posix()
                conn.request('GET', '/' if rel == 'index.html' else '/' + rel)
                r = conn.getresponse()
                check(r.status == 200, f'{rel} HTTP {r.status}')
                if path.suffix in ('.js', '.mjs', '.wasm'):
                    mime = 'application/wasm' if path.suffix == '.wasm' else 'text/javascript'
                    check(r.headers.get_content_type() == mime, 'Incorrect MIME ' + rel)
                body = r.read()
                check(hashlib.sha256(body).hexdigest() == digest(path), 'Wrong bytes ' + rel)
                if rel == 'index.html':
                    check(f'<title>Echo Local {VERSION}' in body.decode(), 'Wrong Echo version')
                if rel == 'manifest.webmanifest':
                    check(json.loads(body)['name'].startswith(f'Echo Local {VERSION}'), 'Wrong manifest')
            conn.request('POST', '/background', b'status', {'Origin': ORIGIN, 'X-Echo': 'local'})
            r = conn.getresponse()
            check(r.status == 200 and r.read().decode() == '待命', 'Background status check failed')
            conn.request('POST', '/background', b'status')
            r = conn.getresponse()
            check(r.status == 403, 'Unapproved background control accepted')
            r.read()
            check(proc.poll() is None, 'Server exited unexpectedly')
            print(f'PASS installed Echo {VERSION}, matched', len(files),
                  'embedded files and checked background status and request gating.')
            print('No microphone or browser permission was requested. GUI interaction not tested.')
        finally:
            conn.close()
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(8)
                except sp.TimeoutExpired:
                    proc.kill()
                    proc.wait()


def main():
    win = sys.platform == 'win32'
    arch = {'x86_64':'amd64','amd64':'amd64','arm64':'arm64'}.get(platform.machine().lower())
    check((win and arch == 'amd64') or (sys.platform == 'darwin' and arch), 'Unsupported host')
    label = 'Windows' if win else 'Mac-' + ('Universal' if VERSION == '1.0.2' else arch)
    OUT.mkdir(exist_ok=True)
    name = f'EchoLocal-{VERSION}-{label}.zip'
    archive = OUT / name
    check(not archive.exists(), 'Use a fresh out directory to avoid replacing files.')
    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d)
        stage = tmp / f'Echo Local {VERSION}'
        stage.mkdir()
        exe = windows(stage, tmp, archive) if win else mac(stage, tmp, archive, arch)
        probe(exe)
        with zipfile.ZipFile(archive) as z:
            check(z.testzip() is None, 'Invalid ZIP')
    print(digest(archive), name)


if __name__ == '__main__':
    main()
