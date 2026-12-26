# ics-builder 專案規則

此為獨立的 GitHub Pages Web App（行事曆邀請檔產生器 ICS Builder，Top 100 #095）。先讀相鄰的 `../webapp-kit/AGENTS.md` 及其共用章節；無法存取時讀 [完整規則快照](docs/WEBAPP-RULES.md)。用繁體中文（台灣）溝通。

- 每次施工先從共用庫檢查規範更新並閱讀 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（必先完整讀完第一、二層，絕不擅改真人原話與憲法）、`docs/RIGHTS.md` 與 Git 工作區。
- 開發與驗收指令：
  - `node tools/prepare-preview.mjs`（預先編號並重建 `offline.html`）
  - `node --test tools/verify.mjs`（規範檢查 + RFC 5545 核心單元測試）
  - `node tools/preview.mjs`（啟動本機預覽）
- 交付重點：
  - 版號來源 `version.js` 嚴格保持 `const RELEASE = 'v001';` 格式；Beta 試作期於頁首畫面低調顯示 `v001 · Beta`（旁接純文字 `by TaiOne`）。
  - Beta 階段採繁中 (`zh-TW`) + 英文 (`en`) 完整雙語 UI；`tools/directory-names.json` 已填妥全 18 語系名稱。轉正前須補齊其餘 16 介面語系並通過 5 角色黑盒假人驗貨（Persona QA）。
  - 保留 `sw.js` 雙快取隔離（瀏覽器自動查版 vs 主畫面手動更新）、`download.js` 離線單檔下載與 `versions.js` 歷史版本。
  - **GH 單線解耦**：首發建倉、推送與公開清單投遞統一由「GH 發布員」處理；日常改版依既有授權流程進行。

## 本專案特有需求

- 類別：(C) 可泛化全球生產力工具（不加硬地區限定標記）。
- 80/20 純淨核心：免註冊、零廣告、純前端 100% 本機運作，支援標準 RFC 5545 `.ics` 產生與 Google / Outlook.com / Microsoft 365 / Yahoo Calendar 一鍵加入連結。
- 輸出引擎（`ics-core.js`）嚴格遵守：CRLF 換行、UTF-8 ≤75 octets 安全折行（不切斷中文字/emoji）、全天活動 `DTEND` exclusive +1 天、`VTIMEZONE` + `TZID`（由 `Intl.DateTimeFormat` 精確計算偏移與 DST 轉折）。
- 零外部 CDN、零後端、無 40MB+ 模型與 COOP/COEP 限制，完整相容 iOS Safari 與離線 `file://` 單檔開啟。
- 內建活動草稿自動保存與常用範本 JSON 備份匯出／匯入；所有 `localStorage` 讀取具損毀容錯自癒。
