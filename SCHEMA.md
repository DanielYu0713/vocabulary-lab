# Vocabulary Lab Schema v2

正式 Google Sheets 遷移只能由資料持有人手動執行。網站在 v1 表格下仍可讀寫單字與事件；v2 完成後才使用新增欄位、設定與收藏清單同步。既有 Vocabulary ID、Event ID、Review Progress、原始欄位及歷史列均不改寫。舊列的建立時間與測驗欄位保持空白。

| 工作表 | v2 欄位 | 主鍵與用途 |
| --- | --- | --- |
| Vocabulary | 原 A:Q；R `Created At (ISO)`；S `Updated At (ISO)` | A Vocabulary ID。舊列 R/S 留空；新字兩欄填入真實匯入時間；只有實質筆記變更才更新 S。 |
| Review Logs | 原 A:H；I `Question Type`；J `Question ID`；K `Response Time (ms)`；L `Selected Answer`；M `Correct Answer`；N `Session ID` | A Event ID。舊事件 I:N 留空。只有 Flashcard 事件更新 FSRS。 |
| Review Progress | 原 A:H | 依 Review Logs 的 Flashcard 事件重算；不存放測驗能力分數。 |
| Learning Settings | `Schema Version`, `Algorithm`, `Daily New Limit`, `Desired Retention`, `Updated At (ISO)`, `Revision` | 單列設定，v2 預設 2、fsrs-v1、15、0.9、修訂版 1。 |
| Favorites | `Vocabulary ID`, `Favorite`, `Updated At (ISO)`, `Revision` | 依 Vocabulary ID 關聯。FALSE 是取消收藏紀錄。 |
| Study Lists | `List ID`, `Name`, `Created At (ISO)`, `Updated At (ISO)`, `Revision`, `Deleted At (ISO)` | List ID 為 UUID；刪除保留 tombstone。 |
| Study List Items | `List ID`, `Vocabulary ID`, `Added At (ISO)`, `Revision`, `Removed At (ISO)` | List ID + Vocabulary ID 唯一；移除保留 tombstone。 |

前端 IndexedDB v3 增加 `favorites`、`lists`、`listItems`；升級時保留原有 `words`、`events`、`meta`、`sessions`，並將舊版單字的星號狀態帶入 Favorites。未知的舊收藏時間保持空白。JSON 備份 v3 包含上述全部資料表與學習設定；v1/v2 備份仍可匯入，按 ID 合併，既有本機事件不被同 ID 備份覆蓋。

## 唯讀 Dry Run 與正式遷移

1. 先在網站「設定與同步」匯出 JSON，另在 Google Sheets 建立一份私人副本。暫停每日 Apps Script 匯入及各裝置同步。
2. 將本機 `apps-script/Code.gs` 與 `apps-script/Migration.gs` 複製到同一個既有 Apps Script 專案。保留既有 `appsscript.json`、Script Properties 與觸發器。確認 `DOC_ID`、`TAB_ID`、`SHEET_ID` 仍指向原有文件與表格。
3. 在 Apps Script 編輯器執行 `dryRunSchemaMigration()`。檢查 `canApply=true`、原工作表欄位與資料筆數、重複 ID、外鍵衝突、預計新增欄位／表、缺少建立時間的舊列數、`sourceFingerprint` 和 `confirmationCode`。Dry Run 不寫入 Sheets。
4. 只有在核對資料無誤後，將該次 `confirmationCode` 存成 Script Property `SCHEMA_MIGRATION_CONFIRMATION`，手動執行 `runSchemaMigration()`。它會鎖定執行、核對指紋與確認碼、先複製 Vocabulary／Review Logs／Review Progress 為 `__VL_v2_時間_名稱` 備份，再補欄位與新表。成功後刪除確認碼。
5. 再執行 `dryRunSchemaMigration()`；確認 v2、沒有待新增欄位／表與 ID 衝突。重複執行 `runSchemaMigration()` 應回報 `changed:false`。接著網站重新同步，檢查字數、Event ID 筆數、設定及收藏清單。

若遷移中斷，先停止所有同步，重新執行 Dry Run。已新增但空白的 v2 表可由新確認碼安全補完；不要手動覆蓋既有欄位。`prepareSchemaRestore()` 會依 Script Property `SCHEMA_RESTORE_BACKUP_PREFIX` 複製備份成預覽表，**不覆蓋正式表**；資料持有人應先比對預覽與正式表，再自行決定還原範圍。備份表不要放入公開 repo。

## 同步與衝突限制

- Review Logs 依 Event ID 去重。網路或 OAuth 中斷時，本機事件留在 IndexedDB；重試先讀雲端 ID 再補傳。v1 只寫原 A:H，v2 才寫 I:N。舊版 PWA 寫入原欄位，不能擦掉 v2 新欄位。
- Learning Settings 使用 revision 與本機 dirty 狀態。若兩端都改過，停止設定同步並要求手動選擇；不自動覆蓋本機設定。
- 收藏與清單依各列 revision 進行讀取、重查、寫入及重試確認。離線修改先保存在本機；刪除／取消以 tombstone 同步。衝突列保留本機 dirty 狀態並在網站提示。
- Google Sheets API 不提供跨列交易或真正的原子 compare-and-swap。兩部裝置極短時間同時寫同一列仍可能競爭；衝突前請匯出兩端 JSON 備份、逐項核對，再選擇要保留的內容。清單刪除與項目移除也可能分批成功，重試會繼續同步剩餘項目。
- v2 欄位只有在完整標題存在時才啟用；部分遷移狀態下網站應停止同步，先完成 Dry Run 與修復。
