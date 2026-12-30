package main

import (
	"embed"
	"fmt"
	"io/fs"
	"mime"
	"net"
	"net/http"
	"os"
	"os/exec"
	"runtime"
	"time"
)

//go:embed web
var files embed.FS

func main() {
	const addr = "127.0.0.1:48931"
	const url = "http://" + addr + "/"
	ln, e := net.Listen("tcp", addr)
	if e != nil {
		fmt.Println("Echo Local: port busy. Close the other instance first.")
		return
	}
	root, _ := fs.Sub(files, "web")
	mime.AddExtensionType(".mjs", "text/javascript")
	mime.AddExtensionType(".js", "text/javascript")
	mime.AddExtensionType(".wasm", "application/wasm")
	h := http.FileServer(http.FS(root))
	s := http.Server{ReadHeaderTimeout: 5 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/background" && r.Host == addr && r.Header.Get("Origin") == "http://"+addr && r.Method == "POST" && r.Header.Get("X-Echo") == "local" {
			background(w, r)
			return
		}
		if r.Host != addr || r.Method != "GET" && r.Method != "HEAD" {
			http.Error(w, "Rejected", 403)
			return
		}
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-cache")
		h.ServeHTTP(w, r)
	})}
	fmt.Println("Echo Local • " + url + " • Keep this window open while recording. Ctrl+C to exit.")
	if len(os.Args) == 1 {
		switch runtime.GOOS {
		case "windows":
			exec.Command("rundll32.exe", "url.dll,FileProtocolHandler", url).Start()
		case "darwin":
			exec.Command("open", url).Start()
		default:
			exec.Command("xdg-open", url).Start()
		}
	}
	s.Serve(ln)
}
