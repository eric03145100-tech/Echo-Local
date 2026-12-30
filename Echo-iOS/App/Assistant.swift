import Foundation
import CoreFoundation

enum NoteSearch {
    static let unknown = "不清楚。這部裝置上的筆記沒有足夠線索，試試課堂中的關鍵字。"

    static func terms(_ source: String) -> Set<String> {
        // A Han phrase has no word spaces. Match adjacent characters as pairs.
        var terms = Set<String>()
        var previous: Character?
        var word = ""
        for ch in source.lowercased() + " " {
            if ch.isASCII && (ch.isLetter || ch.isNumber) {
                word.append(ch)
            } else if !word.isEmpty {
                if word.count >= 2 { terms.insert(word) }
                word = ""
            }
            if !ch.isASCII && ch.isLetter {
                if let first = previous { terms.insert(String(first) + String(ch)) }
                previous = ch
            } else {
                previous = nil
            }
        }
        return terms
    }

    static func answer(_ question: String, files: [URL]) async throws -> String {
        var query = question
        for filler in ["請問", "老師說", "多少", "什麼", "幾點", "哪裡", "如何", "怎麼", "何時", "筆記", "有沒有", "是", "的", "嗎"] {
            query = query.replacingOccurrences(of: filler, with: " ")
        }
        let wanted = terms(query)
        guard !wanted.isEmpty else { return unknown }
        var hits: [(score: Int, text: String)] = []
        for file in files {
            try Task.checkCancellation()
            let path = file.deletingPathExtension().appendingPathExtension("txt")
            guard let contents = try? String(contentsOf: path, encoding: .utf8) else { continue }
            for row in contents.split(separator: "\n").reversed() {
                try Task.checkCancellation()
                let line = String(row)
                let body = line.replacingOccurrences(of: #"^\[\d+s\]\s*"#, with: "", options: .regularExpression)
                let score = wanted.intersection(terms(body)).count
                guard score > 0, score * 2 >= wanted.count else { continue }
                let result = line + "\n" + file.lastPathComponent
                let rank = hits.firstIndex { $0.score < score } ?? hits.count
                if rank < 3 {
                    hits.insert((score, result), at: rank)
                    if hits.count > 3 { hits.removeLast() }
                }
            }
        }
        return hits.isEmpty ? unknown : "相關筆記原文\n\n" + hits.map { $0.text }.joined(separator: "\n\n")
    }
}

// Refuse redirects for both model discovery and the authenticated request.
private final class DirectOnly: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

enum FreeChat {
    static let model = "openrouter/free"
    static func hasFreeRoute(_ data: Data) -> Bool {
        guard let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let rows = root["data"] as? [[String: Any]] else { return false }
        return rows.contains { row in
            guard row["id"] as? String == model,
                  let prices = row["pricing"] as? [String: Any],
                  prices["prompt"] != nil, prices["completion"] != nil else { return false }
            return prices.values.allSatisfy { field in
                if let number = field as? NSNumber {
                    return CFGetTypeID(number) != CFBooleanGetTypeID() && number.doubleValue == 0
                }
                guard let raw = field as? String else { return false }
                return raw.range(of: #"^0(\.0+)?$"#, options: .regularExpression) != nil
            }
        }
    }

    static func payload(_ question: String) throws -> Data {
        let request: [String: Any] = [
            "model": model,
            "messages": [
                ["role": "system", "content": "以繁體中文簡潔回答，無法確認時說「不清楚」。你不能讀取使用者筆記、錄音或即時網頁，不要假造資料來源。"],
                ["role": "user", "content": question]
            ],
            "provider": ["max_price": ["prompt": 0, "completion": 0, "request": 0, "image": 0]],
            "stream": false, "max_tokens": 1024
        ]
        return try JSONSerialization.data(withJSONObject: request)
    }

}

enum Provider: String, CaseIterable {
    case free = "OpenRouter 免費"
    case openAI = "OpenAI · GPT"
    case gemini = "Google · Gemini"
    case claude = "Anthropic · Claude"

    private var root: String {
        switch self {
        case .free: return "https://openrouter.ai/api/v1/"
        case .openAI: return "https://api.openai.com/v1/"
        case .gemini: return "https://generativelanguage.googleapis.com/v1beta/"
        case .claude: return "https://api.anthropic.com/v1/"
        }
    }

    private func request(_ url: URL, key: String) -> URLRequest {
        var req = URLRequest(url: url)
        switch self {
        case .free, .openAI: req.setValue("Bearer " + key, forHTTPHeaderField: "Authorization")
        case .gemini: req.setValue(key, forHTTPHeaderField: "x-goog-api-key")
        case .claude:
            req.setValue(key, forHTTPHeaderField: "x-api-key")
            req.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        }
        return req
    }

    func catalogRequest(key: String, cursor: String?) -> URLRequest {
        var url = URLComponents(string: root + "models")!
        if self == .gemini || self == .claude {
            var query = [URLQueryItem(name: self == .gemini ? "pageSize" : "limit", value: "100")]
            if let cursor = cursor {
                query.append(URLQueryItem(name: self == .gemini ? "pageToken" : "after_id", value: cursor))
            }
            url.queryItems = query
        }
        return self == .free ? URLRequest(url: url.url!) : request(url.url!, key: key)
    }

    // List endpoints do not guarantee usable quota or a text response.
    private func candidate(_ id: String) -> Bool {
        if self == .free { return id == FreeChat.model }
        guard id.range(of: #"^[a-zA-Z0-9._-]{1,150}$"#, options: .regularExpression) != nil else { return false }
        let excluded = ["audio", "realtime", "tts", "image", "embedding", "transcribe", "robotics",
                        "vision-preview", "moderation", "deep-research", "search", "instruct", "-live", "video"]
        guard !excluded.contains(where: { id.contains($0) }) else { return false }
        switch self {
        case .openAI:
            return id.hasPrefix("gpt-") || id.hasPrefix("chatgpt-") ||
                id.range(of: #"^o[1-9]"#, options: .regularExpression) != nil
        case .gemini: return id.hasPrefix("gemini-") || id.hasPrefix("gemma-")
        case .claude: return id.hasPrefix("claude-")
        case .free: return false
        }
    }

    func catalogPage(_ data: Data) throws -> (models: [String], next: String?) {
        if self == .free { return (FreeChat.hasFreeRoute(data) ? [FreeChat.model] : [], nil) }
        guard let root = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let rows = root[self == .gemini ? "models" : "data"] as? [[String: Any]] else {
            throw URLError(.cannotParseResponse)
        }
        let models = rows.compactMap { row -> String? in
            if self == .gemini {
                guard let name = row["name"] as? String, name.hasPrefix("models/"),
                      let methods = row["supportedGenerationMethods"] as? [String],
                      methods.contains("generateContent") else { return nil }
                return String(name.dropFirst("models/".count))
            }
            return row["id"] as? String
        }.filter(candidate)
        if self == .gemini { return (models, root["nextPageToken"] as? String) }
        if self == .claude, root["has_more"] as? Bool == true { return (models, root["last_id"] as? String) }
        return (models, nil)
    }

    private func makeSession() -> URLSession {
        let config = URLSessionConfiguration.ephemeral
        config.urlCache = nil
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.timeoutIntervalForResource = 45
        return URLSession(configuration: config, delegate: DirectOnly(), delegateQueue: nil)
    }

    func models(key: String) async throws -> [String] {
        let session = makeSession()
        defer { session.invalidateAndCancel() }
        var models = Set<String>(), seen = Set<String>()
        var cursor: String?
        for _ in 0..<10 {
            try Task.checkCancellation()
            let (data, response) = try await session.data(for: catalogRequest(key: key, cursor: cursor))
            guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
            let page = try catalogPage(data)
            models.formUnion(page.models)
            guard let next = page.next, !next.isEmpty, seen.insert(next).inserted else { break }
            cursor = next
        }
        return models.sorted()
    }

    func chatRequest(_ question: String, key: String, model: String) throws -> URLRequest {
        guard candidate(model) else { throw URLError(.badURL) }
        let system = "請以繁體中文回答，不確定時請說「不清楚」。你無法讀取錄音、筆記或即時網頁。"
        let path: String, body: Data
        switch self {
        case .free:
            path = "chat/completions"
            body = try FreeChat.payload(question)
        case .openAI:
            path = "responses"
            body = try JSONSerialization.data(withJSONObject: [
                "model": model, "instructions": system, "input": question, "max_output_tokens": 1024, "store": false
            ] as [String: Any])
        case .gemini:
            path = "models/" + model + ":generateContent"
            body = try JSONSerialization.data(withJSONObject: [
                "contents": [["role": "user", "parts": [["text": system + "\n\n" + question]]]],
                "generationConfig": ["maxOutputTokens": 1024]
            ] as [String: Any])
        case .claude:
            path = "messages"
            body = try JSONSerialization.data(withJSONObject: [
                "model": model, "system": system, "messages": [["role": "user", "content": question]], "max_tokens": 1024
            ] as [String: Any])
        }
        guard let url = URL(string: root + path) else { throw URLError(.badURL) }
        var req = request(url, key: key)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = body
        return req
    }

    func reply(_ data: Data) throws -> String {
        typealias Row = [String: Any]
        guard let root = try JSONSerialization.jsonObject(with: data) as? Row else { throw URLError(.cannotParseResponse) }
        var parts: [Row] = []
        switch self {
        case .free:
            let choice = (root["choices"] as? [Row])?.first
            if let message = choice?["message"] as? Row, let text = message["content"] as? String {
                parts = [["text": text]]
            }
        case .openAI:
            for entry in root["output"] as? [Row] ?? [] where entry["type"] as? String == "message" {
                parts += (entry["content"] as? [Row] ?? []).filter { $0["type"] as? String == "output_text" }
            }
        case .gemini:
            let content = (root["candidates"] as? [Row])?.first?["content"] as? Row
            parts = (content?["parts"] as? [Row] ?? []).filter { $0["thought"] as? Bool != true }
        case .claude:
            parts = (root["content"] as? [Row] ?? []).filter { $0["type"] as? String == "text" }
        }
        let result = parts.compactMap { $0["text"] as? String }.joined(separator: "\n")
        guard !result.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { throw URLError(.cannotParseResponse) }
        return String(result.prefix(12000))
    }

    func answer(_ question: String, key: String, model: String, confirmedFree: Bool) async throws -> String {
        guard confirmedFree else { return "已取消，問題未送出。" }
        if self == .free {
            let current = try await models(key: key)
            guard current.contains(model) else { return "無法確認免費模型，問題未送出。" }
        }
        let req = try chatRequest(question, key: key, model: model)
        let session = makeSession()
        defer { session.invalidateAndCancel() }
        try Task.checkCancellation()
        let (data, response) = try await session.data(for: req)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else {
            return "請檢查金鑰、模型權限和額度，未自動改用其他模型。"
        }
        return try reply(data)
    }
}
