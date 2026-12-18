# PoE2 Trade 繁體中文化與交易助手 — Chrome Web Store Listing Guide

**Last Updated:** 2026-12-19
**Version:** 0.1.0

## Store Listing Copy

### Name
PoE2 Trade 繁體中文化與交易助手

### Short Summary (<= 132 chars)
為 Path of Exile 2 官方交易市集提供繁體中文／中英雙顯切換、書籤分類、歷史搜尋紀錄、命中詞綴高亮與通貨等值換算。

### Detailed Description
在 Path of Exile 2 官方交易市集網頁直接加入完整的繁體中文支援與交易效率工具：

- **繁體中文／中英雙顯切換**：即時將裝備詞綴、基底名稱、通貨名稱與介面標籤顯示為繁體中文或中英雙語對照，也可一鍵切換回英文原文。
- **命中詞綴高亮**：自動標記符合當前搜尋條件與權重設定的詞綴，無論在中文、雙語或英文模式下皆能清楚辨識。
- **通貨等值換算**：依據各賽季即時行情，在商品價格旁顯示崇高石、神聖石或混沌石等值參考，並支援點擊切換基準幣種。
- **書籤分類管理**：將常用搜尋條件整理進自訂分類夾，支援重播查詢條件及本機 JSON 備份匯入／匯出。
- **歷史搜尋紀錄**：自動記錄最近搜尋條件與結果數量，方便隨時回溯或轉存書籤。
- **詞綴中英雙語反查**：在右側可收合面板內輸入繁中或英文關鍵字，快速尋找並複製對應詞綴。
- **搜尋結果快捷篩選（`+`／`−`）**：在搜尋結果的詞綴旁直接點擊 `+` 或 `−`，立即將該詞綴加入搜尋條件（AND）或排除清單（NOT），無需重新整理頁面或手動複製貼上。

## Permissions Justification

- `storage`: Stores user display preferences, localized trade dictionary cache, per-league currency rate caches, saved search bookmarks, and search history locally in the browser.
- `alarms`: Schedules periodic cleanup of expired currency rate caches and rate-limit cooldown timestamps in the background.

### Host Permissions Justification
- `https://www.pathofexile.com/trade2/*`: Injects localization overlays, search bookmarks drawer, mod highlights, and currency equivalent badges directly onto the official Path of Exile 2 trade website.
- `https://www.pathofexile.com/api/trade2/*`: Fetches the official English stat and currency definitions to align term IDs when refreshing the local translation dictionary.
- `https://pathofexile.tw/api/trade2/*`: Fetches the official Traditional Chinese stat and currency definitions to keep the local translation dictionary up to date.
- `https://poe.ninja/poe2/api/*`: Fetches per-league Path of Exile 2 currency exchange rates for displaying equivalent item prices.

## Privacy & Data Use
- All user bookmarks, search history, and settings are stored strictly locally on the user's device via browser local storage.
- No personal data, account credentials, browsing history outside `pathofexile.com/trade2`, or analytics telemetry are collected or transmitted to any third-party server.
- External network requests are made only to official Path of Exile 2 trade static data endpoints (for dictionary updates) and `poe.ninja` (for public league currency exchange rates).

## Version History
- **0.1.0 (2026-12-18)**: Initial release with Traditional Chinese / bilingual localization, stat hit highlighting, league-isolated currency equivalents, categorized bookmarks with JSON export/import, search history, and bilingual stat lookup.
