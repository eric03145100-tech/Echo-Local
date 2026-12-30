import AVFoundation
import Foundation

// Process an independent mono copy, leaving the microphone and source file untouched.
enum VoiceGain {
    static func copyURL(for source: URL) -> URL {
        source.appendingPathExtension("voice.wav")
    }

    // The non-actor async function runs off the UI actor. The temporary file stays
    // outside Documents until its WAV header and frame count have been checked.
    static func makeCopy(of source: URL) async throws -> URL {
        try Task.checkCancellation()
        let files = FileManager.default
        let temp = files.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".wav")
        defer { try? files.removeItem(at: temp) }
        let written = try render(source, to: temp)
        let verify = try AVAudioFile(forReading: temp)
        guard written > 0, verify.length == written else { throw CocoaError(.fileWriteUnknown) }
        try Task.checkCancellation()
        let destination = copyURL(for: source)
        // moveItem refuses to replace an existing file, including a previous copy.
        try files.moveItem(at: temp, to: destination)
        return destination
    }

    private static func render(_ source: URL, to temp: URL) throws -> AVAudioFramePosition {
        let input = try AVAudioFile(forReading: source, commonFormat: .pcmFormatFloat32, interleaved: false)
        let hz = input.processingFormat.sampleRate
        let frames = input.length
        guard (1...2).contains(input.processingFormat.channelCount), (8000...192000).contains(hz),
              frames > 0, frames < 2_147_480_000 else { throw CocoaError(.fileReadCorruptFile) }
        let settings: [String: Any] = [
            AVFormatIDKey: kAudioFormatLinearPCM, AVNumberOfChannelsKey: 1,
            AVSampleRateKey: hz, AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false,
            AVLinearPCMIsBigEndianKey: false, AVLinearPCMIsNonInterleaved: false
        ]
        let output = try AVAudioFile(forWriting: temp, settings: settings,
                                     commonFormat: .pcmFormatFloat32, interleaved: false)
        // 20 ms windows. Preserve the filter state through every block.
        let size = AVAudioFrameCount(hz / 50)
        guard let buffer = AVAudioPCMBuffer(pcmFormat: input.processingFormat, frameCapacity: size),
              let channels = buffer.floatChannelData,
              let mono = AVAudioPCMBuffer(pcmFormat: output.processingFormat, frameCapacity: size),
              let channel = mono.floatChannelData?[0] else { throw CocoaError(.fileReadCorruptFile) }
        var dsp = Processor(rate: hz)
        var total: AVAudioFramePosition = 0
        while total < frames {
            try Task.checkCancellation()
            try input.read(into: buffer, frameCount: min(size, AVAudioFrameCount(frames - total)))
            guard buffer.frameLength > 0 else { throw CocoaError(.fileReadCorruptFile) }
            let count = Int(buffer.frameLength)
            mono.frameLength = buffer.frameLength
            if buffer.format.channelCount == 2 {
                for i in 0..<count { channel[i] = (channels[0][i] + channels[1][i]) * 0.5 }
            } else {
                channel.update(from: channels[0], count: count)
            }
            dsp.apply(channel, count: count)
            try output.write(from: mono)
            total += AVAudioFramePosition(buffer.frameLength)
        }
        return total
    }

    private struct Processor {
        let pole: Float
        var previous: Float = 0
        var filtered: Float = 0
        var gain: Float = 1
        var floor: Float = 0.0006

        init(rate: Double) {
            pole = Float(exp(-2 * Double.pi * 80 / rate))
        }

        mutating func apply(_ x: UnsafeMutablePointer<Float>, count: Int) {
            var power: Float = 0
            var peak: Float = 0
            for i in 0..<count {
                let raw = x[i].isFinite ? x[i] : 0
                filtered = pole * (filtered + raw - previous)
                previous = raw
                x[i] = filtered
                power += filtered * filtered
                peak = max(peak, abs(filtered))
            }
            let rms = sqrt(power / Float(count))
            // A soft gate avoids boosting pauses. Floor moves down quickly,
            // up slowly and is bounded so a sustained voice does not vanish.
            let reference = min(0.003, max(0.0005, rms))
            floor += (reference - floor) * (reference < floor ? 0.30 : 0.009)
            let presence = min(1, max(0, (rms / floor - 1.6) / 2.4))
            let target = min(15.8489, max(1, 0.085 / max(0.0001, rms)))
            let wanted = 1 + presence * (target - 1)
            let ceiling: Float = 0.89 / max(0.0001, peak)
            let end = min(ceiling, gain + (wanted - gain) * (wanted > gain ? 0.23 : 0.70))
            // Protect the entire window from a sudden peak, including its first sample.
            let start = min(ceiling, gain)
            let delta = (end - start) / Float(count)
            for i in 0..<count { x[i] *= start + Float(i + 1) * delta }
            gain = end
        }
    }
}
