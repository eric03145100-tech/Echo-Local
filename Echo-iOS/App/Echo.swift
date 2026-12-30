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
    @Published var recordings: [Lecture] = []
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
        // Read each sidecar once per refresh, never on each search keystroke.
        let urls = files
        Task {
            let rows = await Task.detached(priority: .userInitiated) {
                urls.map { Lecture(url: $0) }
            }.value
            if files == urls { recordings = rows }
        }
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
    @State private var query = ""
    @State private var review: Lecture?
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

    private var keyword: String { query.trimmingCharacters(in: .whitespacesAndNewlines) }

    private func addNote() {
        let text = note.trimmingCharacters(in: .whitespacesAndNewlines)
        if !text.isEmpty { c.mark(text); note = "" }
    }

    private var recording: some View {
        List {
            Section {
                TimelineView(.periodic(from: .now, by: 1)) { _ in
                    HStack {
                        Label(c.paused ? "已暫停" : "錄音中", systemImage: c.paused ? "pause.circle" : "record.circle")
                            .foregroundColor(c.paused ? .secondary : .red)
                        Spacer()
                        Text(clockLabel(c.seconds)).font(.title2.monospacedDigit().bold())
                    }
                }
                HStack {
                    Button { c.toggle() } label: {
                        Label(c.paused ? "繼續" : "暫停", systemImage: c.paused ? "play.fill" : "pause.fill")
                            .frame(maxWidth: .infinity, minHeight: 32)
                    }.buttonStyle(.borderedProminent)
                    Button(role: .destructive) { confirm = true } label: {
                        Label("結束", systemImage: "stop.fill").frame(maxWidth: .infinity, minHeight: 32)
                    }.buttonStyle(.bordered)
                }
            }
            Section {
                HStack {
                    TextField("寫下重點或作業", text: $note).submitLabel(.done).onSubmit(addNote)
                    Button("加入", action: addNote).buttonStyle(.borderless).frame(minHeight: 44)
                        .disabled(note.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
                HStack {
                    Button { c.mark("重點") } label: {
                        Label("標記", systemImage: "bookmark").frame(maxWidth: .infinity, minHeight: 44)
                    }
                    Button { showCamera = true } label: {
                        Label("拍照", systemImage: "camera").frame(maxWidth: .infinity, minHeight: 44)
                    }.disabled(!UIImagePickerController.isSourceTypeAvailable(.camera))
                }.buttonStyle(.borderless)
            }
            if !c.marks.isEmpty {
                Section("最新筆記") {
                    ForEach(Array(c.marks.indices.reversed()), id: \.self) { i in
                        NoteRow(mark: LectureMark(c.marks[i]))
                    }
                }
            }
        }.scrollDismissesKeyboard(.interactively)
    }

    private var library: some View {
        let results = c.recordings.filter { $0.matches(keyword) }
        return List {
            Section {
                HStack {
                    Image(systemName: "magnifyingglass").foregroundColor(.secondary)
                    TextField("搜尋筆記、日期或檔名", text: $query)
                    if !query.isEmpty {
                        Button { query = "" } label: {
                            Image(systemName: "xmark.circle.fill").frame(width: 44, height: 44)
                        }.accessibilityLabel("清除搜尋").buttonStyle(.borderless)
                    }
                }.frame(minHeight: 44)
                if results.isEmpty {
                    Text(keyword.isEmpty ? "錄完第一堂課，就能點筆記回聽。" : "找不到相符的錄音或筆記。")
                        .foregroundColor(.secondary)
                }
                ForEach(results) { item in
                    Button { review = item } label: {
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text(item.title).font(.headline).foregroundColor(.primary)
                                Spacer()
                                Image(systemName: "play.circle").font(.title2)
                            }
                            if let mark = item.filtered(keyword).first ?? item.marks.first {
                                NoteRow(mark: mark).lineLimit(2)
                            } else {
                                Text(item.url.lastPathComponent).font(.subheadline).foregroundColor(.secondary)
                            }
                        }.padding(.vertical, 6)
                    }
                }
            } header: {
                Text("錄音資料庫").font(.title2.bold()).foregroundColor(.primary)
            }
        }.scrollDismissesKeyboard(.immediately)
    }

    var body: some View {
        VStack(spacing: 0) {
            if !c.warning.isEmpty {
                Button { c.warning = "" } label: {
                    HStack { Text(c.warning).multilineTextAlignment(.leading); Image(systemName: "xmark") }
                        .font(.callout).padding(8)
                }.accessibilityHint("點一下關閉提示")
            }
            if c.recorder != nil { recording } else { library }
            HStack(spacing: 14) {
                Button { showVocabulary = true } label: {
                    Label("詞庫", systemImage: "book").frame(minHeight: 44)
                }
                Spacer()
                Button { showAssistant = true } label: {
                    Label("詢問 AI 助理", systemImage: "bubble.left.and.bubble.right").frame(minHeight: 44)
                }
            }.padding(.horizontal)
            if c.recorder == nil {
                Button { query = ""; c.begin() } label: {
                    Label("開始錄音", systemImage: "mic.fill").font(.headline)
                        .frame(maxWidth: .infinity, minHeight: 36)
                }.buttonStyle(.borderedProminent).disabled(c.requesting)
                    .padding(.horizontal).padding(.bottom, 6)
            }
        }.onAppear { c.refresh() }
        .sheet(item: $review) { item in
            LectureReview(lecture: item, filter: keyword) {
                review = nil
                c.audit(item.url)
            }
        }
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

private func clockLabel(_ seconds: Int) -> String {
    let minutes = String(format: "%02d:%02d", seconds / 60 % 60, seconds % 60)
    return seconds >= 3600 ? "\(seconds / 3600):" + minutes : minutes
}

struct LectureMark {
    let time: Int
    let text: String
    init(_ line: String) {
        if line.first == "[", let end = line.range(of: "s]"),
           let value = Int(line[line.index(after: line.startIndex)..<end.lowerBound]), value >= 0 {
            time = value
            text = String(line[end.upperBound...]).trimmingCharacters(in: .whitespaces)
        } else {
            time = 0
            text = line
        }
    }
}

struct Lecture: Identifiable {
    let url: URL
    var id: URL { url }
    let title: String
    let marks: [LectureMark]
    var notes: URL { url.deletingPathExtension().appendingPathExtension("txt") }
    init(url: URL) {
        self.url = url
        let resources = try? url.resourceValues(forKeys: [.creationDateKey])
        if let date = resources?.creationDate {
            let format = DateFormatter()
            format.locale = Locale(identifier: "zh_TW")
            format.dateFormat = "yyyy/MM/dd EEE HH:mm"
            title = format.string(from: date)
        } else {
            title = url.deletingPathExtension().lastPathComponent
        }
        let path = url.deletingPathExtension().appendingPathExtension("txt")
        let raw = (try? String(contentsOf: path, encoding: .utf8)) ?? ""
        marks = raw.split(whereSeparator: { $0.isNewline }).map { LectureMark(String($0)) }
    }
    func filtered(_ query: String) -> [LectureMark] {
        query.isEmpty ? marks : marks.filter { $0.text.localizedStandardContains(query) }
    }
    func matches(_ query: String) -> Bool {
        query.isEmpty || title.localizedStandardContains(query) || url.lastPathComponent.localizedStandardContains(query)
            || marks.contains { $0.text.localizedStandardContains(query) }
    }
}

private struct NoteRow: View {
    let mark: LectureMark
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            Text(clockLabel(mark.time)).font(.subheadline.monospacedDigit()).foregroundColor(.accentColor)
            Text(mark.text).foregroundColor(.primary).multilineTextAlignment(.leading)
        }
    }
}

private struct LectureReview: View {
    let lecture: Lecture
    @State var filter: String
    let audit: () -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var player: AVAudioPlayer?
    @State private var position: Double = 0
    @State private var playing = false
    @State private var rate: Float = 1
    @State private var errorText = ""
    private let ticker = Timer.publish(every: 0.25, on: .main, in: .common).autoconnect()

    private func load() {
        if lecture.filtered(filter).isEmpty { filter = "" }
        do {
            let audio = try AVAudioPlayer(contentsOf: lecture.url)
            audio.enableRate = true
            player = audio
        } catch { errorText = "無法開啟音檔，仍可查看筆記。" }
    }
    private func seek(_ seconds: Double) {
        guard let audio = player else { return }
        position = min(audio.duration, max(0, seconds))
        audio.currentTime = position
    }
    private func play() {
        guard let audio = player else { return }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback)
            try session.setActive(true)
            if position >= audio.duration { seek(0) }
            audio.rate = rate
            playing = audio.play()
            errorText = playing ? "" : "無法播放，請檢查音檔。"
        } catch { errorText = error.localizedDescription }
    }
    private var controls: some View {
        VStack(spacing: 4) {
            Slider(value: Binding(get: { position }, set: { seek($0) }),
                   in: 0...max(0.01, player?.duration ?? 0))
                .accessibilityLabel("錄音進度")
            HStack {
                Text(clockLabel(Int(position)))
                Spacer()
                Text(clockLabel(Int(player?.duration ?? 0)))
            }.font(.caption.monospacedDigit()).foregroundColor(.secondary)
            HStack {
                Button { seek(position - 10) } label: {
                    Image(systemName: "gobackward.10").frame(width: 44, height: 44)
                }.accessibilityLabel("倒退十秒")
                Spacer()
                Button {
                    if playing { player?.pause(); playing = false } else { play() }
                } label: {
                    Image(systemName: playing ? "pause.circle.fill" : "play.circle.fill")
                        .font(.system(size: 48))
                }.accessibilityLabel(playing ? "暫停" : "播放")
                Spacer()
                Button { seek(position + 10) } label: {
                    Image(systemName: "goforward.10").frame(width: 44, height: 44)
                }.accessibilityLabel("快轉十秒")
                Spacer()
                Menu {
                    ForEach([Float(0.75), 1, 1.25, 1.5, 2], id: \.self) { speed in
                        Button("\(speed.formatted())×") { rate = speed; player?.rate = speed }
                    }
                } label: {
                    Text("\(rate.formatted())×").font(.headline).frame(minWidth: 44, minHeight: 44)
                }.accessibilityHint("調整播放速度")
            }.font(.title2).buttonStyle(.borderless)
        }.disabled(player == nil)
    }
    var body: some View {
        NavigationStack {
            List {
                if !errorText.isEmpty { Text(errorText).foregroundColor(.red) }
                Section { controls }
                Section("點筆記回聽") {
                    HStack {
                        TextField("搜尋這堂課的筆記", text: $filter)
                        if !filter.isEmpty {
                            Button("清除") { filter = "" }.buttonStyle(.borderless)
                        }
                    }.frame(minHeight: 44)
                    let notes = lecture.filtered(filter)
                    if notes.isEmpty {
                        Text(lecture.marks.isEmpty ? "這段錄音沒有筆記。" : "找不到相符的筆記。")
                            .foregroundColor(.secondary)
                    }
                    ForEach(notes.indices, id: \.self) { i in
                        let mark = notes[i]
                        Button {
                            seek(Double(mark.time))
                            play()
                        } label: {
                            NoteRow(mark: mark).frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                        }.disabled(player == nil)
                    }
                }
                Section {
                    ShareLink("匯出錄音", item: lecture.url)
                    if !lecture.marks.isEmpty { ShareLink("匯出筆記", item: lecture.notes) }
                    Button("檢查音長與靜音", action: audit)
                }
            }
            .scrollDismissesKeyboard(.immediately)
            .navigationTitle(lecture.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("完成") { dismiss() } } }
        }
        .onAppear(perform: load)
        .onReceive(ticker) { _ in
            guard playing, let audio = player else { return }
            playing = audio.isPlaying
            position = audio.currentTime
        }
        .onDisappear {
            player?.stop()
            player = nil
            playing = false
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        }
    }
}
