# ics-builder 專案交接

> **狀態：本機已驗收提交，待 GH 發布員單線建倉與 Pages 發布**

## 目標與使用情境

- 產品名稱：**ICS Builder（行事曆邀請檔產生器）**（9 人陪審團公投榜 Top 100 #095｜生產力與商業辦公）
- 對標產品：Calendly / Doodle / Cal.com（80/20 純淨核心：免註冊、零廣告、零後端，輸入時間地點與重複規則，秒產標準 `.ics` 檔與 Google / Outlook / Microsoft 365 / Yahoo 行事曆直達連結）
- 分類：(C) 可泛化全球生產力工具（不加硬地區限定標記）
- 當前版本：**`v001 · Beta`**（`version.js` 保持 `const RELEASE = 'v001';`，頁首低調顯示 `v001 · Beta` 與不可點擊純文字 `by TaiOne`）

## 使用者已確認的偏好、專案例外及原因

- 使用者當次已明確授權直接完成實作、自動化驗收、本機 Git 首次提交、填妥 18 語系目錄名稱、登記 Local 清單並釋放鎖。
- **GH 單線解耦鐵律**：嚴禁本對話執行 `gh repo create`、空等 `gh-throttle.mjs` 冷卻、推送 GitHub 或修改 `webApps` 公開清單；統一由常駐窗口「**GH 發布員**」單線排隊建倉、推送、啟用 Pages 與投遞 `directory-queue`。
- **Beta 期雙語 UI 例外**：`locales.js` 提供完整 `en` + `zh-TW` 雙語介面；其餘 16 介面語系待轉正（移除 `Beta`）前補齊並執行 5 角色黑盒假人驗貨（Persona QA）。`tools/directory-names.json` 已先行填妥完整 18 語系公開名稱。

## 檔案分工、資料保存、版本與快取機制

- `ics-core.js`：純邏輯 RFC 5545 產生引擎（零 DOM 依賴，支援瀏覽器全域 `IcsCore` 與 Node CommonJS `require`），涵蓋跳脫、CRLF、UTF-8 ≤75 octets 安全折行、全天 `VALUE=DATE` + exclusive `DTEND` (+1 天)、`VTIMEZONE` + `TZID`（透過 `Intl.DateTimeFormat` 探測 DST 轉折）、UTC `Z`、浮動時間、`RRULE`、`VALARM`、4 平台直達連結、`#e=` 本地分享連結編解碼、範本 JSON 備份驗證。
- `app.js` / `index.html` / `style.css`：桌面（1280×800）雙欄工作台與手機（390×844）單欄 RWD；輸入框 `font-size: 1rem` 防 iOS Safari 縮放，所有按鈕／連結 ≥ 44×44px，純線條 inline SVG 圖示（無 emoji）。
- 資料保存：僅存本機 `localStorage`（鍵名前綴 `ics-builder.`：`language` / `draft` / `templates`），含損毀 JSON 容錯自癒與一鍵 JSON 備份匯出／匯入。
- 快取隔離：沿用 `webapp-kit` `sw.js` 雙快取架構（瀏覽器自動查版 vs 主畫面安裝版手動更新）與 `download.js`（Ctrl+S / ⌘S 下載離線單檔）。

## 單檔離線版產生與驗收、授權和素材來源

- `offline.html` 由 `node tools/prepare-preview.mjs`（呼叫 `tools/offline.mjs`）自動產生，內嵌 CSS/JS/完整 MIT 授權，無外部自動請求（僅精確白名單保留「？」底部 `feedback` 與 4 個官方行事曆 `<a>` 直達連結）。
- `tools/icons.mjs` 原創繪製 180 / 192 / 512 PNG 日曆圖示（深墨綠底 + 暖紙色 + 赤陶重點日）。
- 完整權利與素材清單見 [RIGHTS.md](RIGHTS.md)。授權：MIT License（TaiOne）。

## 共用測試清單（Local）與 GitHub 公開目錄狀態

- **Local 清單（`webapp-kit/catalog.local`）**：於本輪收尾時執行 `node tools/catalog.mjs --add ics-builder` 與 `--refresh` 登記完成。
- **GitHub 公開目錄（`webApps`）**：**尚未登記（待 GH 發布員單線建倉與 Pages 上線後投遞 `directory-queue`）**。
- **`tools/directory-names.json`**：已填妥全 18 語系簡短自然名稱，並通過 `validateDirectoryNames` 驗證。

## 本機預覽、測試、建置及發布指令

```sh
# 預先編號並重建 offline.html
node tools/prepare-preview.mjs

# 規範檢查 + RFC 5545 核心單元測試
node --test tools/verify.mjs

# 啟動本機預覽
node tools/preview.mjs
```

共用庫靜態與煙霧檢查（於 `../webapp-kit` 執行）：
```sh
node tools/stability-lint.mjs ics-builder
node tools/stability-smoke.mjs ics-builder
```

## GitHub 儲存庫、分支、Pages 來源、正式網址（待 GH 發布員執行）

- 預計儲存庫：`peterkuo/ics-builder`（Public，分支 `main` 根目錄，關閉無關設定，啟用 GitHub Pages）
- 預計正式網址：`https://peterkuo.github.io/ics-builder/`
- 預計統計路徑：`https://taione.goatcounter.com/count` 對應 `/ics-builder/`（已於 `site.js` 寫好，僅正式站線上頂層開啟計數一次，排除 `?` 參數與 `#e=` 片段）
- **目前狀態**：僅完成本機 `git init -b main` 與首次提交；無 GitHub 遠端、尚未推送、尚未啟用 Pages。

## 已測項目與結果、實機待測項目

- **自動化單元與規範測試**：`node --test tools/verify.mjs` — **23/23 PASS**（含 RFC 5545 跳脫、UTF-8 75B 折行、全天跨年 `DTEND+1`、`VTIMEZONE+DST`、UTC、浮動時間、RRULE、VALARM、4 平台連結、`#e=` 編解碼與防超長、JSON 備份防損毀、18 語系目錄名稱、GoatCounter 隔離、雙快取 Worker、歷史封存防護、零重複 id、無孤兒控件）。
- **靜態地雷與 SW 一致性**：`stability-lint.mjs ics-builder` — **0 error(s), 0 warn(s)**。
- **通用混沌煙霧測試**：`stability-smoke.mjs ics-builder` — **5/5 gates PASS**（clean load、corrupt localStorage self-heal、desktop/mobile-portrait/mobile-landscape overflow、offline op、rapid clicks）。
- **無頭 Edge CDP E2E 驗收**：`PASS e2e-cdp` — 0 `console.error` / `pageerror` / 失敗請求；桌面 `1280×800` 與手機 `390×844` 零水平溢位、主下載鈕可見且無遮擋、全可見互動控件 ≥44px、雙語切換正常、3 快速範例切換正確（含 `VALUE=DATE` 全天與 `RRULE:FREQ=MONTHLY`）、進階選項／原始碼折疊與說明對話框開合正常、草稿重整還原、分享連結 `#e=` 還原、範本儲存成功、`file://` 實開 `offline.html` 正常。暫存驗證腳本 `_tmp_e2e.mjs` 已刪除。
- **待實機驗證項目**：iOS Safari 主畫面加入與安全區實機表現、Android Chrome 安裝與更新、實際下載 `.ics` 匯入 Apple Calendar / Google Calendar / Outlook 桌面版之複驗。

## 已知限制與下一步

1. **待 GH 發布員執行**：建立 `peterkuo/ics-builder`、推送 `main`、啟用 Pages、線上驗收 `v001 · Beta` 與 GoatCounter 請求、投遞 `directory-queue` 同步 `webApps`。
2. **轉正（移除 `Beta`）前必做**：補齊 `locales.js` 其餘 16 種介面語系，並通過 5 角色黑盒假人驗貨（Persona QA）。
3. **跨平台連結邊界**：Outlook.com / Microsoft 365 / Yahoo URL 不支援重複規則與自訂提醒，介面已主動提示改下載 `.ics` 檔。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-26T16:49:22.562Z
- **GitHub 儲存庫**：https://github.com/peterkuo/ics-builder（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/ics-builder/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs ics-builder --sync --queue` 投遞至 `webApps` 待合批收錄。

## Wave 2 P0/P1 修繕（v002 · Beta，2026-12-27）
- **手機頁首單行化**：將 `<select id="language">` 移入 `#helpDialog` 頂部，手機 `390px` `.topbar` 改為 `flex-wrap: nowrap`（`hdrH=55px`）。
- **移除原生對話框（R099）**：`app.js` 3 處 `confirm`／`prompt`（刪除範本、清空事件、儲存範本命名）全數改為自訂 `<dialog id="confirmDialog">` 與 `<dialog id="templateNameDialog">`。
- **規範合規（R110／R053／R168）**：`#helpDialog` 明確命名並置首位（`site.js` 同步鎖定 `#helpDialog`）；底部補 `#moreApps` 精確連結 `https://peterkuo.github.io/webApps/`（`locales.js` 雙語、`tools/verify.mjs` 與 `tools/history.mjs` 精確白名單同步）；`#copyLink` 加上 `data-role="share"` 並於 `#helpDialog` 頂端補 `#helpShareBtn`（`navigator.share` ＋剪貼簿 fallback）。
- **驗收**：`verify.mjs` 23/23、`stability-lint` 0 error / 0 warn、`stability-smoke` 8/8 gates；已封存 `history/v001.html`。
