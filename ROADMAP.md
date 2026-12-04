# Vocabulary Lab 2.0 — Final Release 狀態

本次以個人長期使用的穩定版為界，不擴大專案規模；正式資料與部署仍由資料持有人操作。

## 已完成的本機功能

- [x] Phase 4.1：詞義過濾、最近收錄真實時間、今日進度、台北時間、完整 Sheets 讀取、跨裝置 FSRS 設定與資料表 Dry Run。
- [x] Phase 5：每日 5／15／30 分鐘計畫、離線續學、單次報告、FSRS 預覽與記憶狀態。
- [x] Phase 5：英中、中英、拼字、聽辨、聽寫、例句填空、搭配詞、詞性與衍生字測驗；資料不足時略過題目。測驗事件寫入 v2 欄位，只有 Flashcard 改動 FSRS。
- [x] Phase 5：收藏、自訂清單、指定清單翻卡／測驗、依題型與錯誤次數複習；v2 同步保留刪除紀錄與衝突。
- [x] Phase 6：沿用既有 Design System、明暗主題與翻卡動畫；加入 PWA 更新提示，Mock Mode 手機與桌面 E2E 驗收。
- [x] Phase 7：真實事件的日／週／月趨勢、活動日曆、熟悉度與 TOEIC 分布、題型樣本數與正確率、有效計時中位數、錯題、七日到期預測、首次學習與真實新增筆記、保守的規則式建議。
- [x] IndexedDB v1→v3 升級測試、v1/v2/v3 JSON 備份相容、v2 模擬遷移與集合同步回歸測試。

## 尚需資料持有人驗收

- [ ] 正式 Sheets 遷移：依 [SCHEMA.md](SCHEMA.md) 的 Dry Run、私人備份、確認碼與遷移後核對流程執行。
- [ ] 正式 Google OAuth／Sheets、原始 Docs 的每日匯入，並核對 Vocabulary ID、Event ID、設定與收藏清單在第二裝置的結果。
- [ ] GitHub Pages 正式部署、手機瀏覽器及 iOS PWA 實機離線重啟、語音可用性與文字對比。

操作與驗收明細見 [FINAL_CHECKLIST.md](FINAL_CHECKLIST.md)。沒有 Phase 8 規劃。
