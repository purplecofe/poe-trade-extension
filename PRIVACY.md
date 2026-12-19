# Privacy Policy / 隱私權政策 — PoE Trade 繁體中文化與交易助手 (PoE1 / PoE2)

**Last updated / 最後更新日期：** 2026-12-20

---

## English

### Overview
**PoE Trade 繁體中文化與交易助手 (PoE1 / PoE2)** ("the Extension") is a community-developed, third-party Chrome extension for the official Path of Exile 1 and 2 trade websites (`https://www.pathofexile.com/trade/*`, `https://www.pathofexile.com/trade2/*`, and `https://pathofexile2.com/trade/*`). It is not affiliated with or endorsed by Grinding Gear Games.

### What Data Is Stored Locally
To provide its features, the Extension stores the following data **strictly on your device** using `chrome.storage.local`:
- Display preferences (e.g., Traditional Chinese / English toggle, mod highlight toggle, currency equivalent toggle, and target currency).
- Cached Traditional Chinese / English trade dictionary data fetched from official Path of Exile 1 and 2 static endpoints.
- Cached per-league currency exchange rates fetched from `poe.ninja` (for both PoE1 and PoE2).
- User-created search bookmarks and folders (stored separately per game).
- Local search history generated while using the Path of Exile 1 or 2 trade site (stored separately per game).
- Path of Building 1 and 2 (PoB1 / PoB2) build export codes and parsed summaries pasted by you into the sidebar.

### How Data Is Used
- All stored data is used solely to render localization overlays, highlight matching mods, show currency equivalent estimates, manage bookmarks/history, and run local PoB1/PoB2 item comparisons directly inside your browser.
- PoB1 and PoB2 item comparison calculations execute **entirely locally** using bundled WebAssembly engines inside the Extension's offscreen document. Your build codes and item stats are never uploaded to any external server.

### Third-Party Network Requests
The Extension does **not** use cookies, analytics, telemetry, ads, or tracking scripts. It only makes read-only requests to the following public endpoints:
- `https://www.pathofexile.com/api/trade/*` — Official Path of Exile 1 English stat and currency definitions for updating the local PoE1 dictionary.
- `https://www.pathofexile.com/api/trade2/*` — Official Path of Exile 2 English stat and currency definitions for updating the local PoE2 dictionary.
- `https://pathofexile.tw/api/trade/*` — Official Path of Exile 1 Traditional Chinese stat and currency definitions for updating the local PoE1 dictionary.
- `https://pathofexile.tw/api/trade2/*` — Official Path of Exile 2 Traditional Chinese stat and currency definitions for updating the local PoE2 dictionary.
- `https://poe.ninja/poe1/api/*` — Public per-league Path of Exile 1 currency exchange rates.
- `https://poe.ninja/poe2/api/*` — Public per-league Path of Exile 2 currency exchange rates.

These requests do not include your personal information, account credentials, bookmarks, search history, or PoB build codes.

### Data Sharing & Transmission
- The Extension does **not** collect, sell, share, or transmit any personal data, account credentials, or browsing history outside the supported Path of Exile 1 and 2 trade pages.
- The Extension does **not** use `chrome.storage.sync`; nothing is synced to Google servers or any developer-operated server.

### Data Retention and Deletion
- All locally stored data remains on your device until you clear it or uninstall the Extension.
- You can export or remove your bookmarks and history inside the Extension sidebar at any time.
- Uninstalling the Extension automatically deletes all data stored in `chrome.storage.local`.

### Changes to This Policy
If the Extension's data practices change in a future release, this policy will be updated with a revised "Last updated" date before the update is published to the Chrome Web Store.

### Contact
For privacy questions or concerns, please leave a comment on the page where this policy is published.

---

## 繁體中文

### 簡介
**PoE Trade 繁體中文化與交易助手 (PoE1 / PoE2)**（以下簡稱「本擴充功能」）為社群開發的第三方 Chrome 擴充功能，僅作用於 Path of Exile 1 與 2 官方交易市集頁面（`https://www.pathofexile.com/trade/*`、`https://www.pathofexile.com/trade2/*` 與 `https://pathofexile2.com/trade/*`）。本專案非 Grinding Gear Games 官方產品。

### 儲存於本機的資料
為提供各項功能，本擴充功能僅透過 `chrome.storage.local` 將下列資料儲存於**你的裝置本機**：
- 顯示偏好設定（例如中／英文切換、命中詞綴高亮開關、通貨等值換算開關與目標幣種）。
- 自官方 Path of Exile 1 與 2 靜態端點取得的繁中／英文詞庫快取。
- 自 `poe.ninja` 取得的各賽季 PoE1／PoE2 通貨匯率快取。
- 使用者自行建立的搜尋書籤與分類資料夾（PoE1 與 PoE2 分開儲存）。
- 在交易市集頁面產生的本機歷史搜尋紀錄（PoE1 與 PoE2 分開儲存）。
- 使用者自行貼上至側欄的 Path of Building 1 與 2（PoB1／PoB2）構築匯出碼與解析摘要。

### 資料用途
- 上述資料僅用於在你的瀏覽器中顯示中文化介面、高亮命中詞綴、換算通貨等值、管理書籤與歷史紀錄，以及執行本機 PoB1／PoB2 試裝比較。
- PoB1 與 PoB2 試裝比較透過擴充功能內建的 WebAssembly 引擎完全在**本機**執行，你的構築碼與裝備數值不會上傳至任何外部伺服器。

### 第三方網路連線
本擴充功能**不使用** Cookie、分析追蹤、遙測或廣告程式碼，僅會對以下公開端點發出唯讀請求：
- `https://www.pathofexile.com/api/trade/*`：取得官方 Path of Exile 1 英文詞綴與通貨定義以更新本機 PoE1 詞庫。
- `https://www.pathofexile.com/api/trade2/*`：取得官方 Path of Exile 2 英文詞綴與通貨定義以更新本機 PoE2 詞庫。
- `https://pathofexile.tw/api/trade/*`：取得官方 Path of Exile 1 繁體中文詞綴與通貨定義以更新本機 PoE1 詞庫。
- `https://pathofexile.tw/api/trade2/*`：取得官方 Path of Exile 2 繁體中文詞綴與通貨定義以更新本機 PoE2 詞庫。
- `https://poe.ninja/poe1/api/*`：取得各賽季公開 PoE1 通貨匯率行情。
- `https://poe.ninja/poe2/api/*`：取得各賽季公開 PoE2 通貨匯率行情。

上述請求不包含任何個人資料、帳號憑證、書籤、搜尋紀錄或 PoB 構築碼。

### 資料分享與傳輸
- 本擴充功能**不會**收集、販售、分享或傳輸任何個人資料、帳號憑證，以及上述交易市集以外的瀏覽紀錄。
- 本擴充功能**不使用** `chrome.storage.sync`，不會將資料同步至 Google 或任何開發者伺服器。

### 資料保留與刪除
- 所有本機資料會保留在你的裝置中，直到你自行清除或移除本擴充功能。
- 你可隨時在側欄中匯出或刪除書籤與歷史紀錄。
- 移除本擴充功能後，`chrome.storage.local` 內的所有資料會由瀏覽器自動刪除。

### 政策變更
若未來版本的資料處理方式有所變更，我們會在發布至 Chrome Web Store 前更新本政策及上方的「最後更新日期」。

### 聯絡方式
若對本隱私權政策有任何疑問，請在本政策的發布頁面留言。
