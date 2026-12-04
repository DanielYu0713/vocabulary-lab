# Vocabulary Lab 2.0 Final Release 驗收清單

## 本機程式與資料保護

- [x] v1/v2 欄位相容；v2 模擬遷移、重複遷移與部分中斷後的 Dry Run 有測試。Apps Script 只在新字與實質筆記更新時寫入時間；舊字建立時間留空。
- [x] IndexedDB v1→v3 測試保留 Word、Event ID、舊收藏；每日計畫 Session 可重新整理與離線續學。
- [x] Review Logs 依 Event ID 去重；測驗事件不改 FSRS；FSRS 排程預覽與實際排程使用同一套 ts-fsrs 規則。
- [x] 收藏與清單的取消／刪除採保留紀錄；v2 模擬同步驗證重試不重複寫入、revision 衝突不覆蓋本機修改。
- [x] 九種測驗題型的保守生成與答案正規化有單元測試；資料不足時不強造題目。
- [x] 統計依真實事件與台北日期計算；舊筆記沒有 Created At 時不補造日期。
- [x] Mock Mode Playwright：手機清單持久化、每日計畫重新整理、完全離線重啟、手機寬度；桌面九種測驗題型與作答回饋、v1 JSON 匯入、v3 匯出、深色模式。
- [x] 複習評分按鈕不再顯示多餘問號；FSRS 四種評分預覽使用可區分的四色，已檢查淺色與深色畫面。
- [x] Card 間距使用一致的 16px 規則；活動日曆標示星期、週期、日期並可點選查看真實事件。語音題重播取消舊發音，逾時可重試或略過。

執行命令：`npm test`、`npm run lint`、`npm run build`、`npm run verify:deploy`。E2E 需先以 `/vocabulary-lab/` base path 和 Mock Mode 建置，啟動 `npm run preview`，再執行 `npm run test:e2e`；瀏覽器需安裝 Chrome。最後請重新使用 `VITE_MOCK_MODE=false` 建置正式版。`verify:deploy` 會核對 base path、manifest、Service Worker、正式模式和輸出內容。

## 正式 Google Sheets v2 遷移（資料持有人操作）

1. 在網站匯出私人 JSON；在 Google Sheets 建立私人副本，核對目前 Vocabulary 與 Review Logs 筆數。暫停同步及 Docs 每日匯入。
2. 將 [Code.gs](apps-script/Code.gs) **替換**既有 Code.gs，將 [Migration.gs](apps-script/Migration.gs) **加入**同一 Apps Script 專案。既有 `appsscript.json` 若已含 DocumentApp、SpreadsheetApp 權限與原觸發器，不需替換。保留原 Script Properties。
3. 先執行 `dryRunSchemaMigration()`；確認 `canApply=true`、所有預計新增欄位／表、資料筆數、衝突 ID、指紋及確認碼。若有衝突先停止。
4. 將本次確認碼設為 Script Property `SCHEMA_MIGRATION_CONFIRMATION`，再手動執行 `runSchemaMigration()`。記下輸出的 `backupPrefix`。
5. 再次執行 Dry Run，確認 v2 完整、舊 ID 與資料筆數不變、舊日期欄保持空白。再次執行遷移函式應為 `changed:false`。
6. 恢復網站同步與每日匯入；在第二裝置驗證設定、收藏、清單、事件去重與待同步筆數。遇到中斷先重跑 Dry Run；還原前使用 `prepareSchemaRestore()` 產生預覽表人工核對。詳細規則見 [SCHEMA.md](SCHEMA.md)。

## GitHub Pages 與手機人工驗收

- [ ] 檢查 `git status`、staging、歷史與 `.gitignore`，確認沒有 `.env.local`、私人筆記、JSON 備份、Token、Client Secret。不要把正式 JSON 放進 repo。
- [ ] 在 GitHub Actions variables 設 `VITE_GOOGLE_CLIENT_ID`、`VITE_SPREADSHEET_ID`；工作流程使用 `VITE_MOCK_MODE=false`、`VITE_BASE_PATH=/vocabulary-lab/`。Pages Source 選 GitHub Actions；OAuth authorized JavaScript origin 加入正式 Pages 網域。
- [ ] 由資料持有人 commit/push 後檢查 build/deploy 各跑一次、只有一份 Pages Artifact，名稱含 run ID 與 attempt；線上網址、manifest、Service Worker scope 均在 `/vocabulary-lab/`。
- [ ] 桌面與手機檢查單字庫、九種測驗、每日計畫、翻卡、統計、明暗主題、按鈕觸控與 reduced motion。
- [ ] 手機先同步並開啟一次網站，再切飛航模式重啟 PWA，確認單字、每日計畫及複習事件仍可用；恢復網路後同步，OAuth 過期時重新授權。
- [ ] iOS 實機確認 PWA 更新提示、離線重啟、語音供應、滑動與文字對比。模擬測試不能代替此步。

## 已知限制

- 正式 Google OAuth、Sheets 遷移、Docs 匯入、跨裝置同時寫入與 iOS 實機尚未由本次本機測試驗證。
- Google Sheets 沒有原子 compare-and-swap；同時改同一列需人工比對兩端備份。舊版 PWA 開啟時可能只識別 v1 欄位，應讓各裝置完成更新後再修改 v2 設定或清單。
- 規則式例句填空只使用可唯一辨識的筆記例句，題目數可能少於設定上限；離線英文語音取決於裝置瀏覽器。
- 歷史事件沒有題型或作答時間時，題型能力與時間指標只使用新事件；舊筆記缺真實建立時間時不列入每日新增筆記數。
