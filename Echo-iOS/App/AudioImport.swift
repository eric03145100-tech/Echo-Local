import AVFoundation
import Foundation

enum AudioImport {
    // File providers can take time to download or unlock an iCloud document.
    // Keep the coordinated read, security scope and validation off the UI actor.
    static func stage(_ source: URL, progress: @escaping @Sendable (Double) -> Void) async throws -> URL {
        try Task.checkCancellation()
        guard source.isFileURL, source.pathExtension.lowercased() == "m4a" else {
            throw CocoaError(.fileReadUnsupportedScheme)
        }
        let files = FileManager.default
        let temp = files.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".m4a")
        let access = source.startAccessingSecurityScopedResource()
        defer { if access { source.stopAccessingSecurityScopedResource() } }
        let coordinator = NSFileCoordinator()
        do {
            try await withTaskCancellationHandler(operation: {
                try Task.checkCancellation()
                var coordinationError: NSError?
                var transferError: Error?
                coordinator.coordinate(readingItemAt: source, options: .withoutChanges, error: &coordinationError) { local in
                    do { try copy(local, to: temp, progress: progress) }
                    catch { transferError = error }
                }
                try Task.checkCancellation()
                if let error = coordinationError { throw error }
                if let error = transferError { throw error }
            }, onCancel: { coordinator.cancel() })
            // Verify the copied audio can actually be decoded before it becomes
            // a library entry. Don't transcode, alter channels or touch the original.
            let file = try AVAudioFile(forReading: temp)
            guard file.length > 0, file.processingFormat.channelCount > 0,
                  let pcm = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: 4096)
            else { throw CocoaError(.fileReadCorruptFile) }
            try file.read(into: pcm)
            guard pcm.frameLength > 0 else { throw CocoaError(.fileReadCorruptFile) }
            try Task.checkCancellation()
            return temp
        } catch {
            try? files.removeItem(at: temp)
            throw error
        }
    }

    private static func copy(_ source: URL, to temp: URL, progress: (Double) -> Void) throws {
        try Task.checkCancellation()
        let input = try FileHandle(forReadingFrom: source)
        defer { try? input.close() }
        let bytes = try input.seekToEnd()
        guard bytes > 0 else { throw CocoaError(.fileReadCorruptFile) }
        try input.seek(toOffset: 0)
        try Data().write(to: temp, options: .withoutOverwriting)
        let output = try FileHandle(forWritingTo: temp)
        defer { try? output.close() }
        var written: UInt64 = 0
        while let block = try input.read(upToCount: 1024 * 1024), !block.isEmpty {
            try Task.checkCancellation()
            try output.write(contentsOf: block)
            written += UInt64(block.count)
            progress(min(1, Double(written) / Double(bytes)))
        }
        guard written == bytes else { throw CocoaError(.fileReadCorruptFile) }
        try output.synchronize()
    }

    // Rename only after the owner has checked for cancellation on the main actor.
    // Keep the original title searchable and leave room for note/photo suffixes.
    static func install(_ staged: URL, source: URL, folder: URL) throws -> URL {
        var name = ""
        for character in source.deletingPathExtension().lastPathComponent {
            guard name.utf8.count + character.utf8.count <= 120 else { break }
            name.append(character)
        }
        let id = "Echo-\(Int(Date().timeIntervalSince1970))-\(UUID().uuidString)"
        let result = folder.appendingPathComponent("\(id)-匯入-\(name).m4a")
        #if os(iOS)
        try FileManager.default.setAttributes([.protectionKey: FileProtectionType.completeUnlessOpen], ofItemAtPath: staged.path)
        #endif
        try FileManager.default.moveItem(at: staged, to: result)
        return result
    }
}
