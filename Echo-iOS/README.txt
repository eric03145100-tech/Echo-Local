Echo Local 9.8（組建 8）｜iPhone 與 iPad
此套件為 iOS 16 以上的原生專案，尚未簽署。要在自己的 iPhone 或 iPad 執行，須在 Mac 上用 Xcode 及自己的 Apple 帳號簽署。另附 Simulator.command 和可選用的 XcodeGen 設定。模擬器的 App 不能安裝到實機。

人聲增益
錄好後在資料庫點一堂課，按「人聲增益」。App 會在本機將單聲道錄音另存為 .m4a.voice.wav，原音、手記與錄音流程不變。先調低播放音量，再切換原音與增益副本。轉寫使用目前選擇的版本，回聽頁底部可匯出原音，副本另有匯出按鈕。若要釋放空間，可在「檔案」移除 .voice.wav，保留 .m4a。
以 20 毫秒為單位處理，低切約 80 Hz，依音量自動調整增益，放大上限 24 dB。停頓時減少增益，限制音量尖峰。背景人聲和風扇聲也可能放大，無法補回漏錄或嚴重破音。每小時約 318 MB，需保留足夠空間，完成前請保持回聽頁開啟。

裝置端轉寫
在回聽頁選擇裝置支援的語言並授權轉寫。只使用 Apple 裝置端辨識，實際支援依系統與已下載的語音資源而定。若沒有合適語言，請匯出錄音，再到 https://eric03145100-tech.github.io/Echo-Local/?audio=open 匯入。台語助手需要電腦。保留原音並核對初稿，關閉前請先複製或分享文字。

錄音後分類
按「開始錄音」即可收音，不用先填資料。按「結束 → 結束並儲存」後，App 先存音檔，再讓你填選用的分類與標籤。按「略過」可稍後到回聽頁選「編輯分類與標籤」。分類限 60 字。可加 20 個標籤，每個限 40 字，多個以逗號或頓號分隔。資料庫能搜尋分類、標籤、日期與筆記。
分類與標籤存於錄音旁的同名 .echo.json。分享單一音檔不含分類與筆記。若用「檔案」手動備份或更名，請一併保留同名的 .m4a、.txt、.echo.json 與板書照片。舊錄音不必轉檔。

快速複習
在「錄音資料庫」搜尋日期（例如 12/30）、檔名或已儲存的筆記。點一堂課，再點有時間的筆記，即可從當時開始回聽。點「清除」顯示整堂課的筆記。可拖曳進度、前後跳 10 秒，或按倍速切換 0.75、1、1.25、1.5、2 倍。關閉回聽頁會停止播放。音檔分享、筆記匯出與靜音檢查在同一頁底部。搜尋全程在本機執行，沒有自動轉錄音檔或辨識照片文字。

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
錄音中或在檔案庫按「詢問 AI 助理」，選擇以下功能。

「裝置端問答」只在裝置上作答，無須 API 金鑰。預設先查已儲存的文字筆記，找不到線索便回答「不清楚」。找到資料時會列出來源，讓你比對模型生成的內容。可關閉「只根據我的筆記」詢問一般問題。每題獨立處理，不查即時網頁，離開畫面即清除問答。詞庫聯網由「詞庫」另行設定。
要使用 Apple 的裝置端生成，請用含 iOS 26 SDK 與 Foundation Models 的 Xcode 26 或更新相容版本建置。裝置需具備相容的 iOS 或 iPadOS 26 以上版本、支援並已啟用 Apple Intelligence，模型須已就緒並支援繁體中文。舊版 SDK 編譯時會略過這項系統模型功能，App 的最低部署版本仍為 16.0。系統模型無法使用時保留本機文字筆記搜尋，不自動轉送給雲端供應商。
https://developer.apple.com/documentation/foundationmodels/systemlanguagemodel
https://developer.apple.com/documentation/xcode-release-notes/xcode-26-release-notes

「開源模型 · Echo 網頁版」會用瀏覽器開啟 https://eric03145100-tech.github.io/Echo-Local/?models=open 。開啟網站可能需網路連線，網址只指定開啟模型選單，不含你的錄音、標籤、筆記、帳號或金鑰。瀏覽器使用獨立資料庫，無法自動存取原生 App 的檔案。

「搜尋筆記與連結其他服務」每次打開都預設關閉聯網，對話只保留到關閉視窗。切換模式會清空輸入框。離線時依關鍵字找出最多三筆本機文字筆記原文，附錄音檔名及時間標記。沒有線索時顯示「不清楚」。請先按「加入」儲存筆記。音檔和照片需另行轉寫。
連結模型
開啟「允許聯網」後，選擇服務並填入自己在該平台建立的開發者 API 金鑰。請勿填入帳號密碼或登入憑證。按「連結並讀取模型清單」後，選取這次要用的模型。可以逐一連結多家，從「服務」選單切換。中斷連結可清掉其中一家的金鑰，重新連結可更新清單。金鑰僅保留在本次助理的記憶體中，不會寫入檔案或備份。
預設提供 OpenRouter 免費路由。它使用公開清單，金鑰會在提問時驗證。每次送出前重新核對 openrouter/free 的公開價格，無法確認零價就停止。
OpenAI GPT、Google Gemini、Anthropic Claude 會用你的金鑰查詢模型清單，再篩選文字模型候選，不進行付費測試。清單不保證有權限、額度或能產生文字。聊天訂閱不保證附帶 API 額度。Echo 無法核實帳單，若啟用可扣款的 API 專案，仍可能產生費用。只在你確認此專案不會扣款後，逐題確認送出。額度不足或出錯時不會自動切換模型。
傳給供應商的使用者內容只含本次問題，筆記、錄音和前文不會自動附上。供應商可能保留提問，請勿填入敏感資訊。此功能不搜尋即時網頁。關閉聯網或離開助理會取消未完成的請求並清空全部金鑰，已傳出的問題無法撤回。聯網開關管控 Echo 助理的對外請求，系統分享或雲端備份由 iOS 的設定決定。

錄音
先取得同意再按「開始錄音」。切到背景時保留麥克風工作階段，回到前景會檢查錄音時間。切換音源、來電或系統中斷後請確認狀態。結束後可檢查音長及近靜音時間。切勿強制結束 App，程序終止後即停止收音。音檔與手記在 App 的 Documents，從「檔案」或分享按鈕匯出。網站與原生收音端不共用資料庫，若需轉寫，請到網站選「音檔 → 匯入錄音」。

驗收
在專案目錄執行 bash Tests/InstallTests.sh 可模擬 11 種安裝流程。這項測試不會連上 Apple、註冊裝置或安裝 App，實際簽署和錄音仍須在自己的裝置上驗證。Mac 可在本目錄執行下列指令檢查筆記搜尋、四家模型清單篩選、請求格式、文字回覆及拒絕送出流程，測試全程離線。
xcrun swiftc -parse-as-library App/VoiceGain.swift Tests/VoiceGainTests.swift -o /tmp/EchoVoiceGainTests && /tmp/EchoVoiceGainTests
xcrun swiftc -parse-as-library App/Assistant.swift Tests/AssistantTests.swift -o /tmp/EchoAssistantTests && /tmp/EchoAssistantTests

另以 Xcode 26 建置，確認不支援 Apple Intelligence 的裝置顯示本機筆記搜尋，在支援且模型就緒的真機驗證離線生成。錄音後先略過分類，到回聽頁填入「生物學」「期中考、作業」，確認重開後可搜尋並回聽。點「開源模型 · Echo 網頁版」時核對網址僅含 models=open。

開啟飛航模式，錄音時加入「作業星期四交」，開啟「搜尋筆記與連結其他服務」詢問「作業何時交？」並核對原文和時間。另查不存在的關鍵字，確認顯示「不清楚」。回到錄音頁，檢查錄音有繼續。測試鎖屏時可在安靜空間播放已知時間碼的連續音源。前景錄 30 秒，鎖屏 90 秒，解鎖再錄 30 秒。檔案應約 150 秒，逐秒確認鎖屏期間有聲且時間碼連續，另測來電、切換耳機、拍照、空間不足和拒絕權限。
