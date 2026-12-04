# Vocabulary Lab

個人用 TOEIC 單字學習 PWA。正式單字資料在既有私人 Google Sheets；網站在 IndexedDB 保存完整筆記及複習事件。Google Docs 由獨立 Apps Script 唯讀匯入。

## 目前狀態

已實作 Phase 2 的 RWD、單字庫、查詢、Flashcards、IndexedDB、PWA；Phase 3 的 Google OAuth、Sheets 事件同步、Docs 匯入腳本；Phase 4.1 的保守測驗生成、每日任務進度、台北時間同步狀態與開放式 Sheets 讀取範圍。本次新增 Schema v2 遷移規格與唯讀 Dry Run、5／15／30 分鐘離線學習計畫、FSRS 記憶資訊與排程預覽。正式資料表尚未遷移；詳細規格見 [SCHEMA.md](SCHEMA.md)，後續工作見 [ROADMAP.md](ROADMAP.md)。

歷史盤點：當時 `Vocabulary` 表有 102 筆、17 欄；`Review Logs` 原先只有標題。2026-12-01 的唯讀檢查發現指定 Docs 分頁另有 25 個候選新詞。之後使用者回報網站已下載 127 筆單字。本次開發沒有讀取或修改正式表，因此實際遷移筆數仍以新的 Dry Run 為準。

## 本地執行

```bash
npm install
cp .env.example .env.local
npm run dev
npm test
npm run lint
npm run build
npm run preview
```

Windows PowerShell 可用 `Copy-Item .env.example .env.local`。Mock Mode 預設啟用，使用獨立的 `VocabularyLabMock` IndexedDB，只有少量測試單字，不會碰正式 Google Sheets。正式使用請把 `VITE_MOCK_MODE=false`，填入 OAuth Client ID。若沒有本地資料，首次必須連網登入並按「連結並同步」；完成後可離線打開已快取網站。

## 架構

```mermaid
flowchart LR
  D[指定 Google Docs 分頁] -->|唯讀 Docs API| A[Apps Script 匯入]
  A -->|新增或補充| S[既有私人 Google Sheets]
  S <-->|OAuth + Sheets API| W[React PWA]
  W <--> I[IndexedDB: words, events, sessions, meta]
  W --> C[Service Worker: 靜態資源]
```

複習流程：到期事件優先、新字每日上限預設 15 → 翻卡 → Again/Hard/Good/Easy → 立即寫入 IndexedDB → 以 FSRS 重播完整歷史 → 前景同步到 `Review Logs`。舊事件的演算法版本原樣保留；相同 Event ID 僅計一次。`Review Progress` 是從雲端已確認事件重算的快取，原有 Vocabulary ID 不變。測驗正確率只使用測驗事件；每日及連續天數以 `Asia/Taipei` 計算。首頁進度分母是依當日開始前的紀錄判定於今天到期的單字，加上每日上限內的新字；每字當天完成一次計一項，測驗事件不計入。

## Google OAuth 與 Sheets

1. 在 Google Cloud Console 建立或選擇專案，啟用 **Google Sheets API**。
2. 設定 OAuth 同意畫面，若仍在測試模式，將自己的 Google 帳號加入測試使用者。
3. 建立 **Web application** OAuth Client ID。加入本機 JavaScript 來源 `http://localhost:5173`；部署後加入 `https://<你的帳號>.github.io`。無需 Client Secret。
4. 在 `.env.local` 設定 `VITE_GOOGLE_CLIENT_ID`、`VITE_SPREADSHEET_ID`（你現有的 TOEIC Vocabulary Database ID）和 `VITE_MOCK_MODE=false`。試算表必須保持私人，僅授權自己的帳號。前端請求 `spreadsheets` scope，因為需讀單字並寫 Review Logs / Progress；不請求 Drive 或 Docs 權限。
5. 登入同一個能編輯指定試算表的帳號，在設定頁按「連結並同步」。首次下載單字及既有事件。Token 只在記憶體中，重新整理後需重新授權；離線資料仍保留。

同步先讀雲端 Event ID、上傳未出現的本地事件、重新讀取確認、合併去重，再重建進度。重試遇到同一 Event ID 不會重複計算；同一頁的並行同步共用一次請求。**Google Sheets 沒有跨用戶端原子唯一索引**：兩台裝置極短時間同時寫入相同事件仍可能形成實體重複列；讀取與統計按 Event ID 去重。授權失效或網路斷線時本地事件保留；恢復連線且本頁有有效授權時自動重試，否則手動登入同步。讀取使用開放式 `Vocabulary!A:S`、`Review Logs!A:N` 範圍，沒有固定列數上限；舊版工作表仍只寫原有事件欄位。

同步故障排除：若舊版網站顯示 `Google Sheets 400` 並附帶整頁 HTML「找不到網頁」，原因是舊版把 `values/{range}:append` 的方法後綴編碼成 `%3Aappend`。目前版本保留字面上的 `:append`，並只顯示簡短的 API 錯誤。更新本機程式後重啟 `npm run dev` 並重新整理；已部署的網站須重新 build、部署及重新整理。失敗時未確認上傳的本機事件會保留，重試前程式會再按 Event ID 檢查雲端。

`Review Progress` 原欄位沿用。首次正式同步會在 `Review Logs` **H1** 新增 `Algorithm Version`，不改既有 A:G 欄、事件 ID 或舊資料；舊列沒有版本時視為 `srs-v1`，但網站現在一律以 FSRS 重播所有 Flashcard 事件。測驗正誤只進入測驗統計，不參與 FSRS 排程。相同 Event ID 的舊版雲端列與本機擴充資料會合併，保留題型、作答時間和 Session ID；核心事件內容衝突時仍以固定順序選取。v1 時每日新字上限與 Desired Retention 保存在本機；v2 遷移完成後才跨裝置同步，revision 不符會停止並要求選擇保留雲端或本機設定。設定頁的遷移 Dry Run 完全唯讀。

## 每日計畫與 FSRS

首頁或導覽列進入「每日計畫」，選擇 5、15 或 30 分鐘。計畫先排到期單字，再安排每日上限內的新字、弱點複習及可產生唯一答案的測驗。若有足夠作答時間紀錄，使用其中位數估算題數；不足五筆時顯示「初始估計」。同一單字可有不同任務，頁面分別顯示任務數與不重複單字數。每次作答與任務完成狀態在同一筆 IndexedDB 交易中保存；重新整理後可接續未完成的計畫。完成頁顯示實際作答時間、複習單字數、評分分布、測驗正確率與待加強單字。離線時照常學習，連線後依 Event ID 同步事件；v1 雲端表不存新的作答細節欄位。

單字詳細頁顯示 Difficulty、Stability、Retrievability、下次複習、歷史時間軸、未來七天保留曲線及四種評分的排程預覽；沒有 Flashcard 歷史時回想機率顯示「資料不足」。設定頁可調整 Desired Retention 70–97%。預覽與儲存使用同一個 ts-fsrs 排程器和參數，並停用隨機排程偏移。分析頁顯示依現有排程計算的未來七天到期量，未學單字不列入預測。

每日計畫與一般複習的操作列都由左至右顯示「發音、Again、Hard、Good、Easy」。單字的多個詞性與中文詞義以分層清單呈現，常見搭配逐條列出；原始筆記仍完整保留。單字庫的星號表示「收藏」，可用「已收藏」篩選，或在首頁按「複習已收藏」集中練習。收藏目前保存在此裝置，待 Favorites 資料表遷移與同步功能完成後才會跨裝置共享。

### Schema v2 操作順序

1. 在設定頁連結後執行「設定同步遷移 Dry Run」，展開完整報告，檢查 `canApply`、衝突 ID、現有列數、新增欄位／表名與預設值。此步驟不寫入資料。
2. 將 [apps-script/Code.gs](apps-script/Code.gs) 與 [apps-script/Migration.gs](apps-script/Migration.gs) 分別複製到你的 Apps Script 專案。先執行 `dryRunSchemaMigration()`，核對報告並自行建立私人備份。
3. **只有在你確認正式遷移時**，才把最新確認碼填入 Script Property `SCHEMA_MIGRATION_CONFIRMATION`，手動執行 `runSchemaMigration()`。本次開發沒有執行這一步；恢復流程與欄位清單見 [SCHEMA.md](SCHEMA.md)。
4. 遷移後重新開啟網站並同步；v2 事件擴充欄位與設定 revision 才會啟用。舊歷史列的時間與題型欄保持空白。

## Google Docs 自動匯入

1. 在 [Apps Script](https://script.google.com/) 建立綁定於**既有試算表**或獨立專案，貼入 `apps-script/Code.gs`。將 `apps-script/appsscript.json` 貼到專案資訊清單；先於編輯器設定開啟資訊清單顯示。在「專案設定 → 指令碼屬性」新增 `DOC_ID`、`TAB_ID`、`SHEET_ID`，值分別為你提供的 DataCamp & English 文件 ID、「每日英文閱讀」分頁 ID、既有 TOEIC Vocabulary Database 試算表 ID。
2. 此腳本使用內建 `DocumentApp.getTab(TAB_ID)`，不需要安裝進階服務。Apps Script 的 DocumentApp 授權範圍為 `documents`；腳本僅讀取指定分頁的內容，不呼叫任何 Docs 寫入方法。
3. 確認執行帳號能讀指定 Docs、能編輯既有 Sheets。腳本只查找指定 `DOC_ID` 與 `TAB_ID`，不修改 Docs，不讀其他分頁。
4. 將本專案的 `apps-script/Code.gs` **完整重新複製**到 Apps Script 編輯器。此次 `appsscript.json` 沒有更動，既有 Script Properties 和授權可以沿用。
5. 先執行 `dryRunImport()`。它只讀指定 Docs 分頁與 Vocabulary 工作表，不建立工作表、不寫入資料，也不安裝觸發器。日誌輸出 `parsed`、`uniqueTerms`、`matchedExisting`、`added`、`updated`、`skipped`、`reviewCount`、`failedCount`、`duplicateCount`；待確認與失敗項各顯示前 10 筆，更新項顯示前 10 筆欄位差異與簡短預覽。需要分頁看診斷時手動執行 `debugImport(offset, limit)`，每次最多 50 筆，這個函式同樣唯讀。Debug 會顯示待確認項的 Raw Note，請勿公開執行紀錄。
6. **待你確認 Dry Run 結果後**才手動執行 `runImport()`。每天執行的 `installDailyTrigger()` 也須由你另外決定是否安裝。寫入時只更新確有新增內容的欄位，沿用既有 Vocabulary ID，不清除 Review Progress 或 Review Logs。

切塊優先以 DocumentApp 的 Paragraph/ListItem `getHeading()` 為準：只有英文詞條 Heading 3 可開新單字。自動編號可能不在 `getText()` 內，因此編號只是可選的文字前綴；一般文字中的 `1. 詞性` 等標籤不會開新詞條。日期（包含一般文字日期）、文章 Heading 1 和非單字 Heading 3 會結束前一單字區塊。欄位解析支援有／無編號標籤、多種原形與衍生字標籤，以及 `\r`、`\n`、`\u000b` 換行。無法確定的項目保留原始筆記於診斷資料，進入待確認清單。

更新比較會忽略編號、換行、空白及「注意／補充」標籤差異，並檢查原有 Raw Note 與各欄內容。空白解析值不能覆蓋完整筆記。真正新增的詞義、例句、搭配與說明才會列出欄位差異；多益評級衝突及原形／別名命中會待確認。

以目前可讀取的正式資料在本機執行**唯讀規劃**所得：`parsed=128`、`uniqueTerms=127`、`matchedExisting=102`、`added=25`、`updated=1`、`skipped=101`、`duplicateCount=1`。25 筆候選新增來自最後一篇新文章；唯一更新是 `pantry` 在另一篇文章的新增詞義、例句、情境與搭配。這是檢查結果，並未執行匯入。若你預期 Docs 仍只有 102 筆，請先在 Dry Run 核對最後一篇文章是否應納入匯入範圍。

## GitHub Pages

部署前先在本機執行：

```powershell
$env:VITE_BASE_PATH='/vocabulary-lab/'
$env:VITE_MOCK_MODE='false'
npm test
npm run lint
npm run build
npm run verify:deploy
```

`verify:deploy` 會檢查 HTML 資源路徑、PWA manifest、192/512 像素圖示、Service Worker 的 scope 與離線首頁，以及正式產物沒有測試單字或內嵌 OAuth Token。部署工作流程固定使用 `VITE_MOCK_MODE=false`，並在建置前確認 repository 名稱及 `VITE_GOOGLE_CLIENT_ID`、`VITE_SPREADSHEET_ID` Actions variables；缺少設定時會停止部署。這兩個 ID 會進入公開的前端程式碼，不能當成機密憑證。請勿把 Client Secret 或 OAuth Token 放入任何 `VITE_` 變數。

提交前用 `git status --short` 與 `git add -n .` 檢查候選檔案。`.env.local`、`node_modules`、`dist`、本機備份、匯出檔與憑證檔已列入 `.gitignore`；若先前的 commit 已含私人資料，仍須另外清理歷史。GitHub Pages 採用新的網站來源位置，首次同步會從 Sheets 下載既有複習紀錄；同步依 Event ID 去重，避免重新上傳相同紀錄。部署不會修改 Google Docs 或安裝 Apps Script 觸發器。

1. 由你建立 GitHub repository 並推送此專案。**不要**推送 `.env.local`、JSON 備份或私人單字資料；`.gitignore` 已忽略環境檔與 build 產物。
2. 在 Settings → Secrets and variables → Actions 新增變數 `VITE_GOOGLE_CLIENT_ID` 與 `VITE_SPREADSHEET_ID`，值分別為 Web OAuth Client ID 和既有試算表 ID。前端 Client ID 與試算表 ID 會出現在網頁請求中，不能當成秘密；安全性由私人權限和 OAuth 保證。
3. 在 Settings → Pages 將 Source 設為 **GitHub Actions**。推送 `main` 後執行 `.github/workflows/deploy.yml`。
4. 在 Google Cloud Console 的 OAuth JavaScript 來源加入 Pages 網域。首次用網路開啟部署網址並完成同步，再測試離線開啟。PWA `start_url`、scope、Vite base 和 Service Worker fallback 均由 `VITE_BASE_PATH` 控制。網站不使用瀏覽器路由，重新整理不依賴 SPA 404 workaround。

## 備份、安全與限制

設定頁可匯出完整 JSON（v2 包含離線學習 Session）、匯入合併 JSON（接受舊版 v1）、匯出 CSV。清除本機資料或登出前，若有待同步事件會提醒；清除前另有確認。不要把備份放進公開 repository。Google Docs 原文和正式單字不包含於前端 build。Mock 與正式 IndexedDB 分離。

- 本次沒有重新執行正式 OAuth、Sheets 寫入或 Apps Script 遷移；v2 跨裝置同步只用模擬 Sheets API 驗證。iOS PWA 與兩台實機同時寫入仍待驗收。
- Docs 匯入為規則式解析；特殊詞形、同形異義或格式變化須人工確認。Google Sheets 無雲端原子唯一索引。
- 搜尋能識別大小寫、Unicode、常見複數及既有別名；不會自動合併不確定詞形或衍生字。單字內容新增與編輯應先在正式 Sheets 或 Docs 進行。
- Speech Synthesis 取決於瀏覽器及已安裝語音；離線時若語音不可用，其他複習功能仍可用。
- Service Worker 快取網站資源；單字資料由首次授權同步寫入 IndexedDB。未初始化的離線裝置無法取得私人單字。
- 原表沒有單字建立時間，因此目前不顯示每日／每週新增數；首頁改為按字母排序的「單字選讀」，不宣稱最近收錄。筆記日期可能不含年份。分析頁目前提供最近 7 天複習量，尚未加入完整週統計與各多益分類進度圖。

`npm test` 驗證正規化、變形與衍生字分類、事件去重／重播、FSRS 重播、測驗答案唯一性、統計隔離及 Docs 區塊解析。`npm run build` 驗證 TypeScript 與 PWA 輸出。正式 Google 端到端與實機離線測試需在授權後進行。
# Final Release 2.0（本機完成，正式資料待人工驗收）

本版保留原 React／Vite／IndexedDB／Google Sheets／Apps Script 架構。網站在 v1 Sheets 下仍能使用單字、Flashcard 與事件同步；v2 遷移完成後才使用跨裝置學習設定、收藏、自訂清單及測驗事件附加欄位。正式遷移步驟見 [SCHEMA.md](SCHEMA.md)，完整驗收順序見 [FINAL_CHECKLIST.md](FINAL_CHECKLIST.md)。請先匯出私人 JSON 備份，不要將它放入 repository。

- 測驗：英中、中英、拼字、聽辨、聽寫、例句填空、搭配詞、詞性與衍生字。題目只從有足夠筆記的單字生成，缺少可靠答案時略過。聽辨與聽寫需要瀏覽器可用的英文 Speech Synthesis；離線沒有英文語音時可略過該題並改選其他題型。只有 Flashcard 的 Again／Hard／Good／Easy 更新 FSRS。
- 收藏與清單：星號可快速收藏；單字庫可建立、改名、刪除清單，並對清單翻卡或測驗。刪除與取消收藏保留同步狀態。v1 Sheets 時只存在本機，v2 完成後才同步。若 revision 衝突，網站保留本機變更並提示；請先從兩端匯出備份再核對。
- 統計：事件與不重複字數分開；測驗正確率只取測驗事件；答題時間只取有效計時；每日新學字取首次 Flashcard 事件；新增筆記只取真實 Created At。沒有資料顯示「尚無資料」或樣本不足，不補造歷史時間。
- 備份：JSON v3 包含單字、事件、進行中的每日計畫、收藏、清單及設定。仍可匯入 v1/v2 備份；按 ID 合併，既有 Event ID 不被覆蓋。
- PWA：有新版時顯示更新提示，使用者按下更新前保留 IndexedDB 中的事件與 Session。網站核心複習可離線啟動，Google OAuth JavaScript 載入失敗不影響本機資料。OAuth Token 只保留在執行中的記憶體。
- 活動日曆：橫向為週一至週日，縱向為五個週期；每格標示日期，點選後顯示當日事件、翻卡、測驗與不重複單字數。未來日期不計入。
- 語音題：重播會取消先前發音，不累積待播放佇列；語音無法開始或等待過久時可重試或略過，離線且沒有英文語音時不啟動播放。

本機驗收可在 Mock Mode 執行 `npm test`、`npm run lint`、`npm run build`，並以 `VITE_MOCK_MODE=true`、`VITE_BASE_PATH=/vocabulary-lab/` 建置後啟動 `npm run preview`，再執行 `npm run test:e2e`。正式部署前改以 `VITE_MOCK_MODE=false`、`VITE_BASE_PATH=/vocabulary-lab/` 建置並執行 `npm run verify:deploy`。GitHub Actions 的 `deploy.yml` 使用單一 build job、獨立 deploy job，Artifact 名稱含 run ID 與 attempt，並從 Actions variables 取得 OAuth Client ID 與 Spreadsheet ID。Client ID 和 Spreadsheet ID 會出現在瀏覽器請求中，**不可**將 Client Secret、Token 或私人備份放入 `VITE_` 變數或公開檔案。

Google Sheets API 無法提供完整交易與原子條件更新；近乎同時修改同一筆收藏或清單仍可能競爭。遇到衝突時保留本機資料、備份兩端後人工核對。本機模擬與 Playwright 不能替代正式 Google 授權、正式 Sheets 遷移、實際 Docs 匯入或 iOS 實機驗收。
