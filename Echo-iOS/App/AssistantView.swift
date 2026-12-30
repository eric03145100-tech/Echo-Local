import SwiftUI

struct AssistantView: View {
    let files: [URL]
    @Environment(\.dismiss) private var dismiss
    @State private var online = false
    @State private var key = ""
    @State private var provider: Provider = .free
    @State private var accounts: [Provider: Account] = [:]
    @State private var model = ""
    @State private var status = ""
    @State private var loading = false

    private struct Account {
        let key: String
        let models: [String]
    }
    @State private var draft = ""
    @State private var confirm = false
    @State private var turns: [Turn] = []
    @State private var job: Task<Void, Never>?

    private struct Turn: Identifiable {
        let id = UUID()
        let question: String
        let source: String
        var answer: String?
    }

    private var question: String { draft.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var credential: String { key.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Toggle("允許聯網", isOn: $online)
                    if online { connections }
                } footer: {
                    Text(online
                        ? "使用開發者 API 金鑰。聊天訂閱不保證有 API 額度。助理只傳本次問題。詞庫聯網由「詞庫」另行設定。關閉聯網或離開助理會清除全部金鑰。"
                        : "離線查找已加入的文字筆記。試問「作業何時交？」或輸入兩字以上的關鍵字。錄音與照片不會自動轉成文字。詞庫的聯網設定獨立。")
                }
                ForEach(turns.reversed()) { turn in
                    Section {
                        Text(verbatim: turn.question).font(.headline)
                        if let answer = turn.answer {
                            Text(verbatim: answer).textSelection(.enabled)
                        } else {
                            ProgressView("處理中")
                        }
                    } header: {
                        Text(verbatim: turn.source)
                    }
                }
            }
            .scrollDismissesKeyboard(.interactively)
            .safeAreaInset(edge: .bottom) { composer }
            .navigationTitle("Echo AI 助理")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("完成") { dismiss() }
                }
            }
            .onChange(of: online) { _ in
                reset()
                draft = ""
            }
            .onChange(of: provider) { _ in
                key = ""
                status = ""
                model = provider == .free ? accounts[provider]?.models.first ?? "" : ""
            }
            .onDisappear { reset(); online = false }
            .alert("傳給 " + provider.rawValue + "？", isPresented: $confirm) {
                Button("取消", role: .cancel) {}
                Button(provider == .free ? "只傳這一題" : "我已確認不計費，送出") { send(confirmedFree: true) }
            } message: {
                Text(model + "\n" + costNotice + "\n\n" + question)
            }
        }
    }

    private var costNotice: String {
        provider == .free
            ? "只使用免費路由，問題送出後無法撤回。"
            : "此 API 可能計費。Echo 無法驗證帳單或免費餘額，請先確認此專案不會扣款，無法確認請取消。"
    }

    @ViewBuilder private var connections: some View {
        Picker("服務", selection: $provider) {
            ForEach(Provider.allCases, id: \.self) { service in
                Text(service.rawValue).tag(service)
            }
        }.disabled(job != nil)
        if let account = accounts[provider] {
            Picker("模型", selection: $model) {
                Text("請選擇").tag("")
                ForEach(account.models, id: \.self) { id in Text(verbatim: id).tag(id) }
            }.disabled(job != nil)
            Text(costNotice).font(.footnote)
            Button("中斷連結並清除金鑰", role: .destructive) {
                cancel()
                accounts.removeValue(forKey: provider)
                status = ""
                model = ""
            }
        } else {
            SecureField("輸入 " + provider.rawValue + " 的 API 金鑰", text: $key)
                .textInputAutocapitalization(.never).autocorrectionDisabled()
                .disabled(job != nil)
            if loading {
                ProgressView("正在讀取模型清單")
            } else {
                Button("連結並讀取模型清單") { connect() }
                    .disabled(job != nil || credential.isEmpty)
            }
        }
        if !status.isEmpty { Text(status).font(.footnote) }
    }

    private func connect() {
        let target = provider, token = credential
        guard online, job == nil, !token.isEmpty else { return }
        guard token.utf8.count <= 1024, token.utf8.allSatisfy({ (33...126).contains($0) }) else {
            status = "金鑰格式不正確。"
            return
        }
        if (token.hasPrefix("sk-ant-") && target != .claude) ||
            (token.hasPrefix("sk-or-") && target != .free) ||
            (token.hasPrefix("sk-") && !token.hasPrefix("sk-ant-") && !token.hasPrefix("sk-or-") && target != .openAI) ||
            ((token.hasPrefix("AIza") || token.hasPrefix("AQ.")) && target != .gemini) ||
            token.hasPrefix("sk-ant-oat") {
            status = "請使用所選服務的開發者 API 金鑰。"
            return
        }
        loading = true
        status = ""
        job = Task { @MainActor in
            let choices = try? await target.models(key: token)
            guard !Task.isCancelled else { return }
            loading = false
            job = nil
            guard online, target == provider else { return }
            guard let choices = choices, !choices.isEmpty else {
                status = "沒有可列出的文字模型，請檢查連線、權限與金鑰。"
                return
            }
            accounts[target] = Account(key: token, models: choices)
            model = target == .free ? FreeChat.model : ""
            status = target == .free ? "公開清單已載入，金鑰在提問時驗證。" : "清單僅列出文字模型候選，實際使用以服務回覆為準。"
            key = ""
        }
    }

    private var composer: some View {
        HStack {
            TextField(online ? "詢問一般問題" : "搜尋本機筆記", text: $draft, axis: .vertical)
                .lineLimit(1...4).textFieldStyle(.roundedBorder).disabled(job != nil)
                .onChange(of: draft) { value in
                    if value.count > 2000 { draft = String(value.prefix(2000)) }
                }
            if job != nil {
                Button("停止") { cancel() }.frame(minWidth: 44, minHeight: 44)
            } else {
                Button(online ? "提問" : "查找") {
                    if online { confirm = true } else { send(confirmedFree: false) }
                }
                .buttonStyle(.borderedProminent).controlSize(.large)
                .disabled(question.isEmpty || (online && accounts[provider]?.models.contains(model) != true))
            }
        }.padding().background(.bar)
    }

    private func cancel() {
        guard let job = job else { return }
        job.cancel()
        self.job = nil
        if !loading && !turns.isEmpty { turns[turns.count - 1].answer = "已停止。" }
        loading = false
    }

    private func reset() {
        cancel()
        accounts.removeAll()
        key = ""
        provider = .free
        model = ""
        status = ""
        confirm = false
    }

    private func send(confirmedFree: Bool) {
        let input = question, cloud = online, target = provider, chosen = model
        guard !input.isEmpty, job == nil else { return }
        let token: String
        if cloud {
            guard confirmedFree, let account = accounts[target], account.models.contains(chosen) else { return }
            token = account.key
        } else { token = "" }
        draft = ""
        let source = cloud ? target.rawValue + " · " + chosen : "離線 · 本機筆記"
        turns.append(Turn(question: input, source: source))
        job = Task { @MainActor in
            let answer: String
            do {
                if cloud {
                    answer = try await target.answer(input, key: token, model: chosen, confirmedFree: confirmedFree)
                } else {
                    answer = try await NoteSearch.answer(input, files: files)
                }
            } catch {
                answer = "暫時無法連線。可關閉聯網，改查本機筆記。"
            }
            guard !Task.isCancelled else { return }
            turns[turns.count - 1].answer = answer
            job = nil
        }
    }
}
