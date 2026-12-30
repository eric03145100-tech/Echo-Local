import AVFoundation
import Foundation

@main struct AudioImportTests {
    static func fixture(_ url: URL) throws {
        let file = try AVAudioFile(forWriting: url, settings: [
            AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44100, AVNumberOfChannelsKey: 2
        ])
        let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: 44100)!
        buffer.frameLength = buffer.frameCapacity
        for i in 0..<Int(buffer.frameLength) {
            buffer.floatChannelData![0][i] = 0
            buffer.floatChannelData![1][i] = 0.1 * Float(sin(2 * Double.pi * 440 * Double(i) / 44100))
        }
        try file.write(from: buffer)
    }

    static func main() async throws {
        let files = FileManager.default
        let dir = files.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try files.createDirectory(at: dir, withIntermediateDirectories: true)
        defer { try? files.removeItem(at: dir) }
        let source = dir.appendingPathComponent("語音備忘錄.m4a")
        try fixture(source)
        let before = try Data(contentsOf: source)
        let notes = source.deletingPathExtension().appendingPathExtension("txt")
        try Data("保留筆記".utf8).write(to: notes)

        var copies = Set<URL>()
        for _ in 0..<2 {
            let temp = try await AudioImport.stage(source) { value in precondition((0...1).contains(value)) }
            let stored = try AudioImport.install(temp, source: source, folder: dir)
            precondition(!files.fileExists(atPath: temp.path))
            let actual = try Data(contentsOf: stored)
            let track = try AVAudioFile(forReading: stored)
            precondition(actual == before && stored != source && track.processingFormat.channelCount == 2)
            copies.insert(stored)
        }
        precondition(copies.count == 2)
        let invalid = dir.appendingPathComponent("空白.M4A")
        try Data().write(to: invalid)
        do {
            _ = try await AudioImport.stage(invalid) { _ in }
            fatalError("Accepted empty audio")
        } catch {}
        try Data("not audio".utf8).write(to: invalid)
        do {
            _ = try await AudioImport.stage(invalid) { _ in }
            fatalError("Accepted invalid audio")
        } catch {}
        let job = Task {
            while !Task.isCancelled { await Task.yield() }
            return try await AudioImport.stage(source) { _ in }
        }
        job.cancel()
        do {
            _ = try await job.value
            fatalError("Cancellation ignored")
        } catch is CancellationError {}
        let after = try Data(contentsOf: source)
        let text = try String(contentsOf: notes, encoding: .utf8)
        precondition(after == before && text == "保留筆記")
        print("PASS M4A import, stereo preserved, duplicate names, invalid files and cancellation")
    }
}
