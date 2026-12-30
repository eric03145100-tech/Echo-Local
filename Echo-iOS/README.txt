Echo Local 9.2｜iPhone 與 iPad
此套件為 iOS 16 以上的原生專案，尚未簽署。要在自己的 iPhone 或 iPad 執行，須在 Mac 上用 Xcode 及自己的 Apple 帳號簽署。另附 Simulator.command 和可選用的 XcodeGen 設定。模擬器的 App 不能安裝到實機。

免費安裝到自己的裝置
1. 在 Mac 安裝與裝置系統相容的完整 Xcode，開啟 Xcode 完成初始化。在 Settings → Apple Accounts 登入自己的 Apple 帳號。要使用免費方案，請確認有 Personal Team，不必購買會員資格。密碼、驗證碼與簽章私鑰都由你和 Apple 管理，不需提供給 Echo 或任何人。
2. 以傳輸線接上 iPhone 或 iPad，解鎖、信任 Mac，在 Xcode 配對。實機會要求開發者模式，請看過系統的風險說明後自行決定是否啟用。位置在「設定 → 隱私權與安全性 → 開發者模式」，依裝置提示重開機並確認。沒有這個選項時先完成 Xcode 配對。
3. 解壓後開啟 Install.command。也可以在終端機輸入 bash 和一個空格，將 Install.command 拖進去，按 Return。腳本需要 Xcode 的 devicectl。第一次尚未設定團隊時，腳本會開啟專案，請選 EchoRecorder target 的 Signing & Capabilities，勾選 Automatically manage signing，選擇自己的 Personal Team，再回終端機按 Return。
4. 核對列出的實機名稱與識別碼末六碼，輸入編號。只有在確認團隊和裝置都屬於你時才輸入 INSTALL。腳本會請 Xcode 向 Apple 取得開發描述檔、視需要註冊這台裝置，建置、驗證簽章，再安裝。簽署檔不會傳到 GitHub。腳本不會代你登入或加入付費方案，也無法從團隊編號確認會員種類。
5. 在裝置開啟 Echo Local，允許麥克風，先試錄與回聽。免費 Personal Team 的開發描述檔在核發後 7 天到期，屆時需重新建置並安裝。保留同一個 Team 和 Bundle Identifier，以免系統視為另一個 App。重要錄音請事先匯出，切勿為更新而刪除舊 App。

如果無法用腳本
在 Xcode 開啟 EchoRecorder.xcodeproj，使用前述 Team 與自動簽署設定，從最上方選擇實機後按 Run。首次請設一個唯一的 Bundle Identifier。若曾用腳本安裝，請沿用終端機列出的 App ID。腳本遇到原始預設值時，會在建置時附加 .personal. 和所選團隊編號，不更改專案檔。若已自訂 Bundle Identifier，腳本會沿用。先前有同名安裝者應先核對 ID。

Apple 官方說明
https://developer.apple.com/help/account/basics/about-your-developer-account
https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device
https://developer.apple.com/documentation/xcode/interacting-with-devices-using-the-command-line


科目詞庫
按「詞庫」，搜尋科目、領域或關鍵字，點選後就能查看內建詞彙。個人新詞每詞至多 80 字，多個以逗號分隔，依課程與細學類保存在本機。左滑移除個人詞彙。錄音中點詞可插入筆記草稿，回主畫面按「加入」才寫入筆記。尚未接入原生音檔轉寫。
「詞庫」的「聯網自動補詞」預設關閉，開啟後會記住設定。選好科目後，打開 App、回到前景、切換科目或跨日時自動檢查，無需再次打開詞庫。更新時向中文維基百科查詢一個內建主題。每科每天成功查詢一次，依序輪替課名、分類及內建詞彙。僅取相關條目的名稱，最近 100 個留在本機，結果可能無關或缺漏。關閉自動補詞或進入背景會取消進行中的查詢，不會傳出個人新詞、筆記或錄音。助理的「允許聯網」不影響詞庫，關閉助理仍會重設該次助理聯網權限。
學科架構依教育部第 5 次修正學科標準分類 https://stats.moe.gov.tw/bcode/ 。內含 114 學年校系開放資料 https://data.gov.tw/dataset/9622 ，適用政府資料開放授權條款第 1 版 https://data.gov.tw/license 。課名與詞彙由 Echo 整理，並非官方課表。相關條目來源為中文維基百科 https://zh.wikipedia.org/ 。

詢問 AI 助理
錄音中或在檔案庫按「詢問 AI 助理」。每次打開都預設關閉聯網，對話只保留到關閉視窗。切換模式會清空輸入框。離線時依關鍵字找出最多三筆本機文字筆記原文，附錄音檔名及時間標記。沒有線索時顯示「不清楚」。請先按「加入」儲存筆記。音檔和照片需另行轉寫。
連結模型
開啟「允許聯網」後，選擇服務並填入自己在該平台建立的開發者 API 金鑰。請勿填入帳號密碼或登入憑證。按「連結並讀取模型清單」後，選取這次要用的模型。可以逐一連結多家，從「服務」選單切換。中斷連結可清掉其中一家的金鑰，重新連結可更新清單。金鑰僅保留在本次助理的記憶體中，不會寫入檔案或備份。
預設提供 OpenRouter 免費路由。它使用公開清單，金鑰會在提問時驗證。每次送出前重新核對 openrouter/free 的公開價格，無法確認零價就停止。
OpenAI GPT、Google Gemini、Anthropic Claude 會用你的金鑰查詢模型清單，再篩選文字模型候選，不進行付費測試。清單不保證有權限、額度或能產生文字。聊天訂閱不保證附帶 API 額度。Echo 無法核實帳單，若啟用可扣款的 API 專案，仍可能產生費用。只在你確認此專案不會扣款後，逐題確認送出。額度不足或出錯時不會自動切換模型。
傳給供應商的使用者內容只含本次問題，筆記、錄音和前文不會自動附上。供應商可能保留提問，請勿填入敏感資訊。此功能不搜尋即時網頁。關閉聯網或離開助理會取消未完成的請求並清空全部金鑰，已傳出的問題無法撤回。聯網開關管控 Echo 助理的對外請求，系統分享或雲端備份由 iOS 的設定決定。

錄音
先取得同意再按「開始錄音」。切到背景時保留麥克風工作階段，回到前景會檢查錄音時間。切換音源、來電或系統中斷後請確認狀態。結束後可檢查音長及近靜音時間。切勿強制結束 App，程序終止後即停止收音。音檔與手記在 App 的 Documents，從「檔案」或分享按鈕匯出。網站與原生收音端不共用資料庫，若需轉寫，請到網站選「音檔 → 匯入錄音」。

驗收
在專案目錄執行 bash Tests/InstallTests.sh 可模擬 11 種安裝流程。這項測試不會連上 Apple、註冊裝置或安裝 App，實際簽署和錄音仍須在自己的裝置上驗證。Mac 可在本目錄執行下列指令檢查筆記搜尋、四家模型清單篩選、請求格式、文字回覆及拒絕送出流程，測試全程離線。
xcrun swiftc -parse-as-library App/Assistant.swift Tests/AssistantTests.swift -o /tmp/EchoAssistantTests && /tmp/EchoAssistantTests

開啟飛航模式，錄音時加入「作業星期四交」，開啟助理詢問「作業何時交？」並核對原文和時間。另查不存在的關鍵字，確認顯示「不清楚」。回到錄音頁，檢查錄音有繼續。測試鎖屏時可在安靜空間播放已知時間碼的連續音源。前景錄 30 秒，鎖屏 90 秒，解鎖再錄 30 秒。檔案應約 150 秒，逐秒確認鎖屏期間有聲且時間碼連續，另測來電、切換耳機、拍照、空間不足和拒絕權限。
