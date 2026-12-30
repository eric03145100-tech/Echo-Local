import SwiftUI
import AVFoundation
import UIKit
import Combine

@main struct EchoApp: App {
    var body: some Scene { WindowGroup { RecorderView() } }
}

@MainActor final class Capture: ObservableObject {
    @Published var recorder: AVAudioRecorder?
    var resumeAfterInterruption = false
    @Published var paused = false
    @Published var warning = ""
    @Published var files: [URL] = []
    @Published var marks: [String] = []
    @Published var requesting = false
    private var backgroundStart: (Date, TimeInterval)?
    func checkBackground(_ phase: ScenePhase) {
        guard let rec = recorder, !paused else { backgroundStart = nil; return }
        if phase == .background {
            backgroundStart = (Date(), rec.currentTime)
        } else if phase == .active, let prior = backgroundStart {
            backgroundStart = nil
            let lost = Date().timeIntervalSince(prior.0) - (rec.currentTime - prior.1)
            if !rec.isRecording || lost > 1.5 {
                warning = "背景收音可能中斷，請回聽核對"
                mark("背景收音待核對")
                paused = !rec.isRecording
            }
        }
    }
    func audit(_ url: URL) {
        Task {
            do {
                let result = try await Task.detached(priority: .utility) { () throws -> String in
                    let audio = try AVAudioFile(forReading: url)
                    let hz = audio.processingFormat.sampleRate
                    let size = AVAudioFrameCount(hz / 2)
                    guard let buf = AVAudioPCMBuffer(pcmFormat: audio.processingFormat, frameCapacity: size) else { throw CocoaError(.fileReadCorruptFile) }
                    var run = 0, longest = 0
                    while audio.framePosition < audio.length {
                        try audio.read(into: buf, frameCount: size)
                        guard buf.frameLength > 0, let samples = buf.floatChannelData?[0] else { break }
                        var energy: Float = 0
                        for i in 0..<Int(buf.frameLength) { energy += samples[i] * samples[i] }
                        run = energy / Float(buf.frameLength) < 0.000001 ? run + 1 : 0
                        longest = max(longest, run)
                    }
                    return "音長 " + String(Int(Double(audio.length) / hz)) + " 秒，最長近靜音約 " + String(Double(longest) / 2) + " 秒。自然停頓也可能被計入。"
                }.value
                self.warning = result
            } catch { self.warning = "無法分析音檔，請確認檔案完整。" }
        }
    }
    let session = AVAudioSession.sharedInstance()
    let folder = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    var seconds: Int { Int(recorder?.currentTime ?? 0) }
    func refresh() {
        files = ((try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []).filter { $0.pathExtension == "m4a" }.sorted { $0.lastPathComponent > $1.lastPathComponent }
    }
    func begin() {
        guard !requesting, recorder == nil else { return }
        requesting = true
        session.requestRecordPermission { [weak self] granted in
            Task { @MainActor in
                guard let self = self else { return }
                self.requesting = false
                guard granted else { self.warning = "請在設定中允許麥克風"; return }
                do {
                    try self.session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker])
                    try self.session.setActive(true)
                    let url = self.folder.appendingPathComponent("Echo-\(Int(Date().timeIntervalSince1970))-\(UUID().uuidString.prefix(5)).m4a")
                    let rec = try AVAudioRecorder(url: url, settings: [AVFormatIDKey:kAudioFormatMPEG4AAC, AVSampleRateKey:44100, AVNumberOfChannelsKey:1, AVEncoderAudioQualityKey:AVAudioQuality.high.rawValue])
                    guard rec.prepareToRecord() else { throw CocoaError(.fileWriteUnknown) }
                    try FileManager.default.setAttributes([.protectionKey: FileProtectionType.completeUnlessOpen], ofItemAtPath: url.path)
                    guard rec.record() else { throw CocoaError(.fileWriteUnknown) }
                    self.recorder = rec
                    self.paused = false
                    self.marks = []
                    self.warning = ""
                } catch {
                    self.warning = error.localizedDescription
                    try? self.session.setActive(false)
                }
            }
        }
    }
    func toggle() {
        resumeAfterInterruption = false
        guard let rec = recorder else { return }
        if rec.isRecording { rec.pause(); paused = true }
        else {
            do { try session.setActive(true); paused = !rec.record(); warning = paused ? "未能繼續，請檢查麥克風" : "" }
            catch { warning = error.localizedDescription }
        }
    }
    func mark(_ text: String, photo: UIImage? = nil) {
        guard let url = recorder?.url.deletingPathExtension() else { return }
        let time = seconds
        do {
            var label = text
            if let data = photo?.jpegData(compressionQuality: 0.86) {
                let dest = url.appendingPathExtension("\(time)-\(marks.count).jpg")
                try data.write(to: dest, options: .atomic)
                label += " " + dest.lastPathComponent
            }
            marks.append("[\(time)s] " + label)
            try marks.joined(separator: "\n").write(to: url.appendingPathExtension("txt"), atomically: true, encoding: .utf8)
        } catch { warning = error.localizedDescription }
    }
    func stop() {
        resumeAfterInterruption = false
        backgroundStart = nil
        recorder?.stop()
        recorder = nil
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
        refresh()
    }
}
struct Camera: UIViewControllerRepresentable {
    let onImage: (UIImage?) -> Void
    class Delegate: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let owner: Camera
        init(_ c: Camera) { owner = c }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { owner.onImage(nil) }
        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) { owner.onImage(info[.originalImage] as? UIImage) }
    }
    func makeCoordinator() -> Delegate { Delegate(self) }
    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.cameraCaptureMode = .photo
        picker.delegate = context.coordinator
        return picker
    }
    func updateUIViewController(_ uiViewController: UIImagePickerController, context: Context) {}
}
struct RecorderView: View {
    @Environment(\.scenePhase) private var phase
    @StateObject private var c = Capture()
    @State private var note = ""
    @State private var showCamera = false
    @State private var confirm = false
    @State private var showAssistant = false
    @State private var showVocabulary = false
    @StateObject private var vocabulary = Vocabulary()
    @AppStorage("echo.autoVocabulary") private var autoVocabulary = false
    @State private var vocabularyDay = Calendar.current.startOfDay(for: Date())

    private var vocabularyTaskID: String? {
        guard autoVocabulary, phase == .active, let id = vocabulary.selected?.id else { return nil }
        return id + "." + String(vocabularyDay.timeIntervalSince1970)
    }

    var body: some View {
        VStack {
            if !c.warning.isEmpty { Text(c.warning).foregroundColor(.red) }
            if c.recorder != nil {
                TimelineView(.periodic(from: .now, by: 1)) { _ in
                    Text("\(c.paused ? "已暫停" : "錄音中")  \(c.seconds / 60) 分 \(c.seconds % 60) 秒").font(.title2.monospacedDigit())
                }
                List(Array(c.marks.enumerated()), id: \.offset) { row in Text(row.element) }
                HStack {
                    TextField("寫筆記", text: $note).textFieldStyle(.roundedBorder)
                    Button("加入") { c.mark(note); note = "" }.disabled(note.isEmpty)
                }
                HStack {
                    Button("拍照") { showCamera = true }.disabled(!UIImagePickerController.isSourceTypeAvailable(.camera))
                    Button("標記") { c.mark("重點") }
                    Button(c.paused ? "繼續" : "暫停") { c.toggle() }
                    Button("結束", role: .destructive) { confirm = true }
                }.buttonStyle(.bordered)
            } else {
                Button("開始錄音") { c.begin() }.buttonStyle(.borderedProminent).disabled(c.requesting)
                List(c.files, id: \.self) { file in
                    VStack(alignment: .leading) {
                        ShareLink(item: file) { Text(file.lastPathComponent) }.buttonStyle(.borderless)
                        Button("檢查音長與靜音") { c.audit(file) }.buttonStyle(.borderless)
                        let notes = file.deletingPathExtension().appendingPathExtension("txt")
                        if FileManager.default.fileExists(atPath: notes.path) { ShareLink("匯出筆記", item: notes) }
                    }
                }
            }
            HStack(spacing: 24) {
                Button { showVocabulary = true } label: {
                    Label("詞庫", systemImage: "book").frame(minHeight: 44)
                }
                Button { showAssistant = true } label: {
                    Label("詢問 AI 助理", systemImage: "bubble.left.and.bubble.right").frame(minHeight: 44)
                }
            }
        }.padding().onAppear { c.refresh() }
        .sheet(isPresented: $showVocabulary) {
            VocabularyView(book: vocabulary, recording: c.recorder != nil, online: $autoVocabulary) { word in
                note += (note.isEmpty ? "" : " ") + word
            }
        }
        .sheet(isPresented: $showAssistant) {
            AssistantView(files: (c.recorder.map { [$0.url] } ?? []) + c.files)
        }
        .onReceive(NotificationCenter.default.publisher(for: .NSCalendarDayChanged)) { _ in
            vocabularyDay = Calendar.current.startOfDay(for: Date())
        }
        .task(id: vocabularyTaskID) {
            guard vocabularyTaskID != nil, !Task.isCancelled else { return }
            await vocabulary.refresh()
        }
        .onChange(of: phase) { value in c.checkBackground(value) }
        .onReceive(NotificationCenter.default.publisher(for: AVAudioSession.routeChangeNotification)) { n in
            if c.recorder != nil, (n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt) == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue {
                c.warning = "音訊裝置已移除，請確認收音。"
                c.mark("音源切換，請回聽")
                c.paused = !(c.recorder?.isRecording ?? false)
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: AVAudioSession.interruptionNotification)) { n in
            if c.recorder != nil, (n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) == AVAudioSession.InterruptionType.began.rawValue {
                c.resumeAfterInterruption = !c.paused
                c.recorder?.pause()
                c.paused = true
                c.warning = "錄音遭中斷，請確認收音狀態。"
            } else if (n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) == AVAudioSession.InterruptionType.ended.rawValue {
                let opts = AVAudioSession.InterruptionOptions(rawValue: n.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0)
                if c.resumeAfterInterruption && opts.contains(.shouldResume) && c.paused && c.recorder?.isRecording == false {
                    c.toggle()
                    if !c.paused { c.mark("系統中斷後恢復，請回聽") }
                }
                c.resumeAfterInterruption = false
            }
        }
        .fullScreenCover(isPresented: $showCamera) { Camera { photo in if let image = photo { c.mark("板書", photo: image) }; showCamera = false } }
        .confirmationDialog("儲存錄音？", isPresented: $confirm) { Button("結束並儲存") { if !note.isEmpty { c.mark(note); note = "" }; c.stop() } }
    }
}
