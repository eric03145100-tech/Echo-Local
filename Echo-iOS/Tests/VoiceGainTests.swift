import AVFoundation
import Foundation

@main struct VoiceGainTests {
    static func fixture(_ url: URL, aac: Bool = false, stereo: Bool = false) throws {
        let settings: [String: Any] = aac
            ? [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44100, AVNumberOfChannelsKey: stereo ? 2 : 1]
            : [AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 44100, AVNumberOfChannelsKey: 1,
               AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false]
        let file = try AVAudioFile(forWriting: url, settings: settings)
        let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: 44100 * 3 + 71)!
        buffer.frameLength = buffer.frameCapacity
        let data = buffer.floatChannelData![stereo ? 1 : 0]
        for i in 0..<Int(buffer.frameLength) {
            if stereo { buffer.floatChannelData![0][i] = 0 }
            let amplitude: Float = i < 44100 ? 0.0003 : (i < 88200 ? 0.01 : 0.95)
            data[i] = amplitude * Float(sin(2 * Double.pi * 440 * Double(i) / 44100))
        }
        data[88200] = 0.999
        try file.write(from: buffer)
    }

    static func main() async throws {
        let files = FileManager.default
        let dir = files.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try files.createDirectory(at: dir, withIntermediateDirectories: true)
        defer { try? files.removeItem(at: dir) }
        let original = dir.appendingPathComponent("lesson.wav")
        try fixture(original)
        let before = try Data(contentsOf: original)
        let copy = try await VoiceGain.makeCopy(of: original)
        let after = try Data(contentsOf: original)
        precondition(before == after && copy != original)
        let file = try AVAudioFile(forReading: copy)
        precondition(file.length == 44100 * 3 + 71)
        let pcm = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(file.length))!
        try file.read(into: pcm)
        let data = pcm.floatChannelData![0]
        var peak: Float = 0, quiet: Float = 0, speech: Float = 0
        for i in 0..<Int(pcm.frameLength) {
            peak = max(peak, abs(data[i]))
            if i < 44100 { quiet = max(quiet, abs(data[i])) }
            if i >= 66150 && i < 88200 { speech = max(speech, abs(data[i])) }
        }
        precondition(quiet < 0.0005 && speech > 0.08 && speech < 0.16 && peak < 0.891)
        print("Gain WAV test: quiet", quiet, "voice", speech, "peak", peak, "frames", file.length)
        do {
            _ = try await VoiceGain.makeCopy(of: original)
            fatalError("Existing copy overwritten")
        } catch {}
        let recorded = dir.appendingPathComponent("course.m4a")
        try fixture(recorded, aac: true)
        let job = Task {
            while !Task.isCancelled { await Task.yield() }
            return try await VoiceGain.makeCopy(of: recorded)
        }
        job.cancel()
        do {
            _ = try await job.value
            fatalError("Cancellation ignored")
        } catch is CancellationError {}
        precondition(!files.fileExists(atPath: VoiceGain.copyURL(for: recorded).path))
        let result = try await VoiceGain.makeCopy(of: recorded)
        let wav = try AVAudioFile(forReading: result)
        let source = try AVAudioFile(forReading: recorded)
        precondition(wav.length == source.length)
        let stereo = dir.appendingPathComponent("stereo.m4a")
        try fixture(stereo, aac: true, stereo: true)
        let monoCopy = try await VoiceGain.makeCopy(of: stereo)
        let mono = try AVAudioFile(forReading: monoCopy)
        precondition(mono.processingFormat.channelCount == 1)
        let audio = AVAudioPCMBuffer(pcmFormat: mono.processingFormat, frameCapacity: 44100 * 2)!
        try mono.read(into: audio)
        let samples = audio.floatChannelData![0]
        precondition((0..<Int(audio.frameLength)).contains { abs(samples[$0]) > 0.001 })
        print("PASS: right-only stereo AAC contributes to mono copy")
        print("PASS: cancellation, original preserved, no overwrite, AAC to WAV", wav.length)
    }
}
