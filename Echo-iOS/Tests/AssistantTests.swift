import Foundation

// Standalone offline checks. No URLSession request or API key is involved.
@main enum AssistantTests {
    static func main() async throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: folder) }
        let file = folder.appendingPathComponent("test.m4a")
        let notes = folder.appendingPathComponent("test.txt")
        try "[12s] 作業星期四交\n[27s] 舞台燈光".write(to: notes, atomically: true, encoding: .utf8)
        let known = try await NoteSearch.answer("請問作業何時交？", files: [file])
        precondition(known.contains("[12s] 作業星期四交") && known.contains("test.m4a"))
        precondition(!known.contains("舞台燈光"))
        let unknown = try await NoteSearch.answer("戲劇史考試範圍？", files: [file])
        precondition(unknown == NoteSearch.unknown)
        let noFiles = try await NoteSearch.answer("作業", files: [])
        precondition(noFiles == NoteSearch.unknown)
        func route(_ prices: String) -> Bool {
            let data = Data("{\"data\":[{\"id\":\"openrouter/free\",\"pricing\":\(prices)}]}".utf8)
            return FreeChat.hasFreeRoute(data)
        }
        precondition(route(#"{"prompt":"0","completion":"0.00","image":0}"#))
        precondition(!route(#"{"prompt":"0","completion":"0","request":"0.00001"}"#))
        precondition(!route(#"{"prompt":"0"}"#))
        precondition(!route(#"{"prompt":false,"completion":0}"#))
        let body = try FreeChat.payload("測試")
        let text = String(decoding: body, as: UTF8.self)
        precondition(text.contains("測試") && !text.contains("作業星期四交") && !text.contains("test.m4a"))
        // Fixture responses only. Reject audio/image models and hostile model paths.
        let fixtures: [(Provider, String, String, String, String, String)] = [
            (.openAI, "gpt-5", "api.openai.com", "Authorization",
             #"{"data":[{"id":"gpt-5"},{"id":"gpt-realtime"},{"id":"text-embedding-3-large"},{"id":"gpt-image-1"}]}"#,
             #"{"output":[{"type":"message","content":[{"type":"output_text","text":"ok"}]}]}"#),
            (.claude, "claude-sonnet-test", "api.anthropic.com", "x-api-key",
             #"{"data":[{"id":"claude-sonnet-test"},{"id":"claude-../bad"}],"has_more":true,"last_id":"abc"}"#,
             #"{"content":[{"type":"thinking","text":"hidden"},{"type":"text","text":"ok"}]}"#),
            (.gemini, "gemini-test", "generativelanguage.googleapis.com", "x-goog-api-key",
             #"{"models":[{"name":"models/gemini-test","supportedGenerationMethods":["generateContent"]},{"name":"models/gemini-tts","supportedGenerationMethods":["generateContent"]},{"name":"models/gemini-other","supportedGenerationMethods":["embedContent"]}],"nextPageToken":"abc"}"#,
             #"{"candidates":[{"content":{"parts":[{"thought":true,"text":"hidden"},{"text":"ok"}]}}]}"#),
            (.free, FreeChat.model, "openrouter.ai", "Authorization",
             #"{"data":[{"id":"openrouter/free","pricing":{"prompt":"0","completion":"0"}}]}"#,
             #"{"choices":[{"message":{"content":"ok"}}]}"#)
        ]
        for (service, model, host, header, page, response) in fixtures {
            let result = try service.catalogPage(Data(page.utf8))
            precondition(result.models == [model])
            if service == .gemini || service == .claude { precondition(result.next == "abc") }
            let dummy = "test-credential"
            let list = service.catalogRequest(key: dummy, cursor: result.next)
            precondition(list.url?.host == host && list.httpMethod == "GET")
            precondition(list.url?.absoluteString.contains(dummy) == false)
            let post = try service.chatRequest("hello", key: dummy, model: model)
            precondition(post.url?.host == host && post.httpMethod == "POST")
            precondition(post.value(forHTTPHeaderField: header)?.contains(dummy) == true)
            precondition(post.url?.absoluteString.contains(dummy) == false)
            let body = String(decoding: post.httpBody ?? Data(), as: UTF8.self)
            precondition(body.contains("hello") && !body.contains(dummy))
            let answer = try service.reply(Data(response.utf8))
            precondition(answer == "ok")
            let declined = try await service.answer("hello", key: dummy, model: model, confirmedFree: false)
            precondition(declined.contains("未送出"))
        }
        print("Assistant checks passed")
    }
}
