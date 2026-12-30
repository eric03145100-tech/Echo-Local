import Foundation
import SwiftUI

struct Course: Identifiable {
    let code: String
    let area: String
    let field: String
    let name: String
    let words: [String]
    var id: String { code + "." + name }
    var topics: [String] { [name, field] + Array(words.prefix(3)) }

    static func load() -> [Course] {
        struct Group: Decodable { let subjects: [String: [String]] }
        struct Index: Decodable {
            let labels: [String: String]
            let details: [String: Group]
        }
        guard let file = Bundle.main.url(forResource: "academic", withExtension: "json"),
              let data = try? Data(contentsOf: file),
              let index = try? JSONDecoder().decode(Index.self, from: data) else { return [] }
        var courses: [Course] = []
        for code in index.details.keys.sorted() {
            guard let group = index.details[code], let field = index.labels[code],
                  let area = index.labels[String(code.prefix(2))] else { continue }
            for (name, words) in group.subjects.sorted(by: { $0.key < $1.key }) {
                courses.append(Course(code: code, area: area, field: field, name: name, words: words))
            }
        }
        return courses
    }
}

@MainActor final class Vocabulary: ObservableObject {
    let courses = Course.load()
    @Published private(set) var selected: Course?
    @Published private(set) var personal: [String] = []
    @Published private(set) var related: [String] = []
    @Published private(set) var status = ""
    private let store = UserDefaults.standard

    init() {
        let saved = store.string(forKey: "course.id")
        if let item = courses.first(where: { $0.id == saved }) { choose(item) }
    }

    func choose(_ course: Course) {
        selected = course
        store.set(course.id, forKey: "course.id")
        personal = store.stringArray(forKey: "own." + course.id) ?? []
        related = store.stringArray(forKey: "wiki." + course.id) ?? []
        status = ""
    }

    func add(_ value: String) {
        guard let item = selected else { return }
        let separators = CharacterSet(charactersIn: "、，,;；\n")
        for raw in value.components(separatedBy: separators) {
            let word = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !word.isEmpty, word.count <= 80,
                  !personal.contains(word), !item.words.contains(word) else { continue }
            personal.append(word)
        }
        store.set(personal, forKey: "own." + item.id)
    }

    func remove(_ offsets: IndexSet) {
        guard let item = selected else { return }
        personal.remove(atOffsets: offsets)
        store.set(personal, forKey: "own." + item.id)
    }

    // The only query inputs are bundled course names, fields and seed terms.
    func refresh() async {
        guard let item = selected, !Task.isCancelled else { return }
        let key = "updated." + item.id
        if let date = store.object(forKey: key) as? Date, Calendar.current.isDateInToday(date) {
            status = "今天已查詢"
            return
        }
        let next = "topic." + item.id
        let position = max(0, store.integer(forKey: next)) % item.topics.count
        let title = item.topics[position]
        var url = URLComponents(string: "https://zh.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=links&plnamespace=0&pllimit=100&redirects=1")
        url?.queryItems?.append(URLQueryItem(name: "titles", value: title))
        guard let endpoint = url?.url else { return }
        let client = URLSession(configuration: .ephemeral)
        defer { client.invalidateAndCancel() }
        var request = URLRequest(url: endpoint, timeoutInterval: 12)
        request.setValue("EchoLocal/9.2 (https://github.com/eric03145100-tech/Echo-Local)", forHTTPHeaderField: "User-Agent")
        status = "查詢中"
        do {
            let (data, response) = try await client.data(for: request)
            guard !Task.isCancelled, selected?.id == item.id else { return }
            guard (response as? HTTPURLResponse)?.statusCode == 200,
                  response.url?.host == "zh.wikipedia.org", data.count <= 65536,
                  let root = try JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let query = root["query"] as? [String: Any],
                  let pages = query["pages"] as? [[String: Any]], let page = pages.first else {
                throw URLError(.cannotParseResponse)
            }
            let links = page["links"] as? [[String: Any]] ?? []
            let exclude = ["其他","概論","實務","導論","研究","基礎","應用","普通","大學","學系","設計","方法"]
            var hints = Set<String>()
            for seed in item.words + [item.name, item.field] {
                for (a,b) in zip(seed, seed.dropFirst()) {
                    let pair = String(a) + String(b)
                    if !exclude.contains(pair) { hints.insert(pair) }
                }
            }
            var result = related
            for link in links.prefix(100) {
                guard link["ns"] as? Int == 0, let raw = link["title"] as? String, raw.count <= 40 else { continue }
                let word = (raw.applyingTransform(StringTransform("Hans-Hant"), reverse: false) ?? raw)
                    .components(separatedBy: CharacterSet(charactersIn: "（("))[0]
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                guard word.range(of: "^[一-龥A-Za-z]{2,14}$", options: .regularExpression) != nil,
                      word.range(of: "大學|協會|學會|百科|列表|維基|公司|研究所|消歧義|學家$", options: .regularExpression) == nil,
                      word != title, !item.words.contains(word), !result.contains(word),
                      hints.contains(where: { word.contains($0) }) else { continue }
                result.append(word)
            }
            let added = result.count - related.count
            related = Array(result.suffix(100))
            store.set(related, forKey: "wiki." + item.id)
            store.set(position + 1, forKey: next)
            store.set(Date(), forKey: key)
            status = added == 0 ? "今天沒有新詞" : "新增 \(added) 個相關詞"
        } catch {
            if !Task.isCancelled && selected?.id == item.id { status = "更新失敗，保留原有詞庫" }
        }
    }
}

struct VocabularyView: View {
    @ObservedObject var book: Vocabulary
    let recording: Bool
    @Binding var online: Bool
    let insert: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var input = ""
    @State private var searching = false

    var body: some View {
        NavigationStack {
            List {
                Button { searching = true } label: {
                    HStack {
                        Text(book.selected?.name ?? "選擇科目")
                        Spacer()
                        Image(systemName: "magnifyingglass")
                    }
                }
                if let item = book.selected {
                    Section {
                        HStack {
                            TextField("輸入新詞，多個用逗號隔開", text: $input)
                            Button("加入") { book.add(input); input = "" }
                                .buttonStyle(.borderless).disabled(input.trimmingCharacters(in: .whitespaces).isEmpty)
                        }
                        ForEach(book.personal, id: \.self) { word in row(word) }
                            .onDelete { book.remove($0) }
                    } header: { Text("我的詞彙") } footer: {
                        Text(recording ? "點詞可插入筆記草稿。左滑可移除個人詞彙。" : "個人詞彙依科目儲存在本機，左滑可移除。")
                    }
                    Section("內建詞彙 · " + item.field) {
                        ForEach(item.words, id: \.self) { word in row(word) }
                    }
                    Section {
                        Toggle("聯網自動補詞", isOn: $online)
                        if online { Text(book.status).font(.footnote) }
                        ForEach(book.related.filter { !book.personal.contains($0) }, id: \.self) { word in row(word) }
                    } header: { Text("中文維基百科相關詞") } footer: {
                        Text("會記住這項設定。開啟後，前景使用時每日按科目查詢內建主題，不傳個人新詞、錄音或筆記。與助理聯網分開控制。")
                    }
                }
            }
            .navigationTitle("詞庫").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("完成") { dismiss() } } }
            .sheet(isPresented: $searching) { CoursePicker(book: book) }
            .onAppear { searching = book.selected == nil }
            .onChange(of: book.selected?.id) { _ in input = "" }
        }
    }

    @ViewBuilder private func row(_ word: String) -> some View {
        if recording {
            Button(word) { insert(word); dismiss() }
        } else { Text(word).textSelection(.enabled) }
    }
}

private struct CoursePicker: View {
    @ObservedObject var book: Vocabulary
    @Environment(\.dismiss) private var dismiss
    @State private var search = ""

    var body: some View {
        let results = book.courses.filter { course in
            search.isEmpty || ([course.area,course.field,course.name,course.code] + course.words)
                .contains { $0.localizedCaseInsensitiveContains(search) }
        }
        let groups = Dictionary(grouping: results, by: { $0.area })
        NavigationStack {
            List {
                if groups.isEmpty { Text("沒有符合的科目") }
                ForEach(groups.keys.sorted(), id: \.self) { area in
                    Section(area) {
                        ForEach(groups[area] ?? []) { course in
                            Button { book.choose(course); dismiss() } label: {
                                VStack(alignment: .leading) {
                                    Text(course.name)
                                    Text(course.field).foregroundColor(.secondary).font(.caption)
                                }
                            }
                        }
                    }
                }
            }
            .searchable(text: $search, prompt: "科目、領域或關鍵字")
            .navigationTitle("選擇科目").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("取消") { dismiss() } } }
        }
    }
}
