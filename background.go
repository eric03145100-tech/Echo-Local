package main

import (
	_ "embed"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sync"
	"time"
)

//go:embed record.ps1
var win string

//go:embed record.jxa
var mac string
var mu sync.Mutex
var state = "待命"
var stop string

func background(w http.ResponseWriter, r *http.Request) {
	mu.Lock()
	defer mu.Unlock()
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	if runtime.GOOS == "linux" {
		io.WriteString(w, "unsupported")
		return
	}
	b, _ := io.ReadAll(io.LimitReader(r.Body, 10))
	if string(b) == "start" && stop == "" {
		home, e := os.UserHomeDir()
		dir := filepath.Join(home, "EchoLocal")
		if e != nil || os.MkdirAll(dir, 0700) != nil {
			http.Error(w, "folder", 500)
			return
		}
		tmp, e := os.MkdirTemp("", "echomic-")
		if e != nil {
			http.Error(w, "tmp", 500)
			return
		}
		stop = filepath.Join(tmp, "stop")
		path := filepath.Join(dir, "Echo-"+time.Now().Format("20060102-150405.000")+".wav")
		state = "啟動中"
		go capture(path, tmp, stop)
	} else if string(b) == "stop" && stop != "" {
		if os.WriteFile(stop, nil, 0600) != nil {
			http.Error(w, "stop", 500)
			return
		}
		state = "正在儲存"
	}
	io.WriteString(w, state)
}
func capture(path, tmp, signal string) {
	defer os.RemoveAll(tmp)
	var cmd *exec.Cmd
	ready := filepath.Join(tmp, "ready")
	if runtime.GOOS == "windows" {
		cmd = exec.Command(filepath.Join(os.Getenv("SystemRoot"), "System32", "WindowsPowerShell", "v1.0", "powershell.exe"), "-NoProfile", "-NonInteractive", "-Command", win)
		cmd.Env = append(os.Environ(), "ECHO_WAV="+path, "ECHO_STOP="+signal, "ECHO_READY="+ready)
	} else {
		cmd = exec.Command("/usr/bin/caffeinate", "-i", "/usr/bin/osascript", "-l", "JavaScript", "-e", mac, path, signal, ready)
	}
	cmd.Stderr = os.Stderr
	done := make(chan error, 1)
	go func() { done <- cmd.Run() }()
	timer := time.NewTicker(300 * time.Millisecond)
	defer timer.Stop()
	for {
		select {
		case err := <-done:
			mu.Lock()
			stop = ""
			state = "已儲存至 EchoLocal"
			if f, e := os.Stat(path); err != nil || e != nil || f.Size() <= 44 {
				state = "未成功，請檢查麥克風權限及空間"
			}
			mu.Unlock()
			return
		case <-timer.C:
			if _, e := os.Stat(ready); e == nil {
				mu.Lock()
				if state == "啟動中" {
					state = "錄音中"
				}
				mu.Unlock()
			}
		}
	}
}
