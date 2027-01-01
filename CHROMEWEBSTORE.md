# PoE Trade 繁體中文化與交易助手 (PoE1 / PoE2) — Chrome Web Store Listing Guide

**Last Updated:** 2027-01-02
**Version:** 0.3.2

## Store Listing Copy

### Name
PoE Trade 繁體中文化與交易助手 (PoE1 / PoE2)

### Short Summary (<= 132 chars)
為 Path of Exile 1 與 2 官方交易市集提供繁體中文化、中英文切換、書籤分類、歷史紀錄、命中詞綴高亮、詞綴階級、通貨等值換算與 PoB 裝備試穿比較。

### Detailed Description
在 Path of Exile 1 與 2 官方交易市集（`pathofexile.com/trade`、`pathofexile.com/trade2` 與 `pathofexile2.com/trade`）直接加入完整的繁體中文支援、交易效率工具與本機 PoB 試裝比較功能，讓你更直覺地搜尋裝備、比價與評估提升幅度。

#### 主要功能
- **繁體中文／中英文切換**：中文模式顯示裝備名稱、詞綴中英對照與介面繁體中文（含搜尋條件選單、上架時間與結果數量），也可透過工具列或側欄一鍵切換回英文。PoE1 與 PoE2 各自擁有獨立詞庫。
- **命中詞綴高亮**：自動標記符合當前搜尋條件與權重設定的詞綴，無論在中文或英文模式下皆能清楚辨識。
- **通貨等值換算**：依據 `poe.ninja` 各賽季公開行情，在商品價格旁顯示崇高石、神聖石、混沌石或雙幣種等值參考，並可依個人習慣切換基準幣種（PoE1 與 PoE2 各自依賽季隔離）。
- **搜尋結果快捷篩選（`+`／`−`）**：在搜尋結果的詞綴旁直接點擊 `+` 或 `−`，立即將該詞綴加入搜尋條件（AND）或排除清單（NOT），無需重新整理頁面或手動複製貼上。
- **詞綴階級快速選單**：新增詞綴條件時，自動依裝備部位與詞綴顯示階級（Tier）分組選單，快速帶入對應數值區間。
- **PoB 試裝比較（本機運算）**：於側欄「PoB」分頁貼上 Path of Building 1 或 2 構築匯出碼後，即可在對應遊戲的搜尋結果點擊「比較」開啟試裝視窗，直接查看換裝前後的數值差異與變化百分比，並支援多裝備欄位切換比較。
- **複製裝備資訊**：在搜尋結果點擊「複製」圖示，即可將裝備以遊戲內 Ctrl+C 的文字格式複製到剪貼簿，可直接貼到桌面版 Path of Building 1 或 2。
- **書籤分類管理**：將常用搜尋條件整理進自訂分類夾，支援一鍵重播查詢條件及本機 JSON 備份匯入／匯出（PoE1 與 PoE2 資料分開儲存）。
- **歷史搜尋紀錄**：自動記錄最近搜尋條件與結果數量，方便隨時回溯、重查或轉存書籤。

#### 快速操作
- **擴充功能圖示彈窗**：快速切換中文／英文顯示、命中高亮、匯率換算開關與目標幣種，並可手動更新本地翻譯詞庫，以及快速開啟 PoE1 或 PoE2 市集。
- **右側浮動側欄**：點擊右側品牌圖示按鈕展開，整合「書籤」、「歷史」、「設定」、「PoB」四大分頁，隨時管理常用條件與構築資料。

#### 隱私與資料安全
- 所有書籤、歷史紀錄、偏好設定與 PoB 構築資料皆僅儲存於你的瀏覽器本機，PoB 試裝計算亦透過內建 WebAssembly 引擎完全在本機執行。
- 不收集個人資料、帳號憑證、其他網站的瀏覽紀錄，亦不包含任何分析或追蹤程式碼。
- 僅連線至 Path of Exile 官方交易市集靜態資料端點（更新中英詞庫）與 `poe.ninja` 公開匯率 API（取得各賽季通貨行情）。

#### 備註
- 本擴充功能為社群開發的第三方工具，非 Grinding Gear Games 官方產品，僅在 `https://www.pathofexile.com/trade/*`、`https://www.pathofexile.com/trade2/*` 與 `https://pathofexile2.com/trade/*` 頁面運作。

## Single Purpose Statement
Provides Traditional Chinese localization, trading utilities (bookmarks, history, highlights, currency equivalents, quick filters, tier selectors), and local Path of Building 1 & 2 item comparisons for the official Path of Exile 1 and 2 trade websites.

## Permissions Justification

- `storage`: Stores user display preferences, localized PoE1/PoE2 trade dictionary caches, per-league currency rate caches, game-separated saved search bookmarks and search history, and user-pasted PoB1/PoB2 build codes/summaries strictly locally in the browser (`chrome.storage.local`).
- `alarms`: Schedules periodic cleanup of expired currency rate caches and rate-limit cooldown timestamps in the background.
- `offscreen`: Hosts a hidden offscreen document running a Web Worker with the bundled Path of Building 1 & 2 WebAssembly engines (`wasmoon` / Lua) to perform local item-comparison calculations (one game engine at a time) without blocking the trade page or exceeding service worker constraints.

### Content Security Policy Note
- `'wasm-unsafe-eval'`: Required by the bundled Path of Building 1 & 2 WebAssembly engines to instantiate and execute local build/item comparison calculations offline inside the extension's offscreen worker. No remote code is fetched, loaded, or evaluated.

### Host Permissions Justification
- `https://www.pathofexile.com/trade/*`: Injects localization overlays, search bookmarks drawer, mod highlights, currency equivalent badges, quick-filter buttons, tier selectors, and the PoB1 comparison modal onto the official Path of Exile 1 trade website, and lets the background worker check whether a supported trade tab is still open to keep the local PoB engine alive.
- `https://www.pathofexile.com/trade2/*`: Injects the same localization overlays, trading utilities, and PoB2 comparison modal onto the official Path of Exile 2 trade website, and checks whether a supported trade tab is still open.
- `https://pathofexile2.com/trade/*`: Injects the same localization overlays, trading utilities, and PoB2 comparison modal on the Path of Exile 2 standalone trade domain, and checks whether a supported trade tab is still open.
- `https://www.pathofexile.com/api/trade/*`: Fetches official Path of Exile 1 English stat and currency definitions (read-only) to align term IDs when refreshing the local PoE1 dictionary.
- `https://www.pathofexile.com/api/trade2/*`: Fetches official Path of Exile 2 English stat and currency definitions (read-only) to align term IDs when refreshing the local PoE2 dictionary.
- `https://pathofexile.tw/api/trade/*`: Fetches official Path of Exile 1 Traditional Chinese stat and currency definitions (read-only) to keep the local PoE1 dictionary up to date.
- `https://pathofexile.tw/api/trade2/*`: Fetches official Path of Exile 2 Traditional Chinese stat and currency definitions (read-only) to keep the local PoE2 dictionary up to date.
- `https://poe.ninja/poe1/api/*`: Fetches public per-league Path of Exile 1 currency exchange rates (read-only) for displaying equivalent item prices.
- `https://poe.ninja/poe2/api/*`: Fetches public per-league Path of Exile 2 currency exchange rates (read-only) for displaying equivalent item prices.

## Privacy & Data Use
- All user bookmarks, search history, settings, and imported Path of Building 1 & 2 build data are stored strictly locally on the user's device via browser local storage.
- PoB item comparisons execute entirely locally inside the extension's bundled WebAssembly engines; build codes and item stats are never uploaded to any external server.
- No personal data, account credentials, browsing history outside `pathofexile.com/trade`, `pathofexile.com/trade2`, and `pathofexile2.com/trade`, or analytics telemetry are collected or transmitted to any third-party server.
- External network requests are made only to official Path of Exile 1 and 2 trade static data endpoints (for dictionary updates) and `poe.ninja` (for public league currency exchange rates).

## Version History
- **0.3.2 (2027-01-02)**: Updated the bundled PoB2 engine to v0.28.0, decoded PoE2 gzipped query slugs into readable Traditional Chinese history titles with automatic repair for existing entries, and prevented URL navigation races from overwriting captured searches.
- **0.3.1 (2026-12-24)**: Displayed Chinese (English) bilingual labels in item search, stat filter, item category, and item rarity dropdowns, and added compound unique/parenthetical item name translation across PoE1 and PoE2.
- **0.3.0 (2026-12-22)**: Added a copy-item button on search results that copies the item in the in-game Ctrl+C text format, ready to paste into desktop Path of Building 1 or 2.
- **0.2.0 (2026-12-20)**: Added full Path of Exile 1 trade site support (`www.pathofexile.com/trade`) with dedicated Traditional Chinese dictionary, stat tiers, currency exchange rates, separate bookmarks/history storage, and local Path of Building 1 item comparison; replaced the sidebar toggle text with the extension brand icon.
- **0.1.0 (2026-12-19)**: Initial release with Traditional Chinese / English toggle (with bilingual mod display in Chinese mode), stat hit highlighting, league-isolated currency equivalents, quick-filter (`+`/`−`) buttons, stat tier quick selector, local PoB2 item comparison modal, categorized bookmarks with JSON export/import, and search history.
