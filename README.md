<img src="src/icons/icon-128.png" alt="" width="96">

# PoE Trade 繁體中文化與交易助手

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/cnaocfiohakacfpkfijffbfeolegdgej?logo=googlechrome&logoColor=white&label=Chrome%20Web%20Store)](https://chromewebstore.google.com/detail/cnaocfiohakacfpkfijffbfeolegdgej)
![Chrome 116+](https://img.shields.io/badge/Chrome-116%2B-4285F4?logo=googlechrome&logoColor=white)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-34A853)
![Path of Exile 1 | 2](https://img.shields.io/badge/Path%20of%20Exile-1%20%7C%202-AF6025)

繁體中文 | [English](README.en.md)

為 Path of Exile 1 與 2 官方交易市集加上繁體中文與交易工具的 Chrome 擴充功能（Manifest V3，Chrome 116 以上）。

![市集詞綴中英對照](store-assets/real-ui/screenshot-1-localization.png)

## 功能

- **中文化**：裝備名稱與介面顯示繁體中文，詞綴與搜尋選單中英對照，可一鍵切回英文。
- **命中高亮**：標出符合目前搜尋條件的詞綴。
- **快捷篩選**：按詞綴旁的 `+` 加入搜尋條件，按 `−` 排除。
- **詞綴階級選單**：依裝備部位列出各階級（Tier）數值，選取後自動帶入。
- **通貨換算**：依 `poe.ninja` 的賽季行情，在價格旁顯示崇高石、神聖石或混沌石等值。
- **PoB 試裝比較**：匯入 Path of Building 構築，直接比較換裝前後的數值，全程在本機計算。
- **複製裝備**：以遊戲內 Ctrl+C 的格式複製裝備資訊，可貼進 PoB。
- **書籤與歷史**：分類保存並重播搜尋，書籤可匯出、匯入 JSON。

PoE1 與 PoE2 的詞庫、匯率、書籤與歷史各自獨立。

| 快捷篩選與階級選單 | PoB 試裝比較 |
| --- | --- |
| ![快捷篩選](store-assets/real-ui/screenshot-2-quick-filter.png) | ![PoB 試裝比較](store-assets/real-ui/screenshot-3-pob.png) |

## 支援網站

| 遊戲 | 網址 |
| --- | --- |
| PoE1 | `https://www.pathofexile.com/trade` |
| PoE2 | `https://www.pathofexile.com/trade2`、`https://pathofexile2.com/trade` |

## 安裝

從 [Chrome Web Store](https://chromewebstore.google.com/detail/cnaocfiohakacfpkfijffbfeolegdgej) 安裝，再開啟或重新整理交易市集頁面。

## 從原始碼安裝

需要 Node.js 22 以上。

```bash
npm ci
npm run build
```

首次建置會從 GitHub 下載 PoB1 與 PoB2 原始碼（合計約 1 GB），存放於 `.cache/pob/`，之後會重複使用。

1. 開啟 `chrome://extensions`，啟用「開發人員模式」。
2. 按「載入未封裝項目」，選擇 `dist/` 資料夾。
3. 開啟或重新整理交易市集頁面。

## 使用方式

- **工具列圖示**：切換中英文、高亮與匯率換算，更新詞庫。
- **頁面右側圖示**：開啟側欄，內有書籤、歷史、設定、PoB 四個分頁。
- **PoB 試裝**：
  1. 在 Path of Building 按「Import/Export Build」→「Generate」，複製匯出碼。
  2. 貼到側欄的「PoB」分頁，按「匯入」。
  3. 在搜尋結果按「比較」。

內建引擎為 PoB1 2.69.1 與 PoB2 0.28.0。PoB1 不含永恆珠寶查詢表，永恆珠寶改變的天賦節點不會列入計算；PoB1 構築僅支援 3.30 天賦樹，其他版本請先在 PoB 轉換再匯出。

## 開發

| 指令 | 用途 |
| --- | --- |
| `npm run build` | 建置到 `dist/`，引擎過期時一併重建 |
| `npm test` | 執行單元測試；尚未建置引擎時會略過引擎測試 |
| `npm run e2e:pob` | 在 Chromium 測試 PoB 試裝，需先建置 |
| `npm run build:dict` | 重新產生 PoE2 詞庫 |
| `npm run build:dict:poe1` | 重新產生 PoE1 詞庫 |
| `npm run build:pob:all` | 重新產生兩個 PoB 引擎 |

執行 E2E 前，先安裝瀏覽器：

```bash
npx playwright install chromium
```

```text
src/background/  service worker：詞庫、匯率與 PoB 請求
src/content/     市集頁面的中文化、側欄與比較視窗
src/core/        翻譯、篩選、階級、換算等共用邏輯
src/data/        內建詞庫
src/offscreen/   執行 PoB 引擎的 offscreen document 與 worker
src/pob/         PoB 的 Lua 驅動程式與執行環境
src/popup/       工具列彈窗
scripts/         建置、詞庫、E2E 與商店素材腳本
tests/           單元測試與 fixtures
```

## 隱私

書籤、歷史、設定與構築資料只存在瀏覽器本機，不含分析或追蹤程式碼。擴充功能只會向官方市集 API 取得詞庫，並向 `poe.ninja` 取得匯率。詳見[隱私權政策](PRIVACY.md)。

## 聲明

本專案為社群開發的第三方工具，與 Grinding Gear Games 無關，亦未獲其認可。

試裝功能使用 [Path of Building](https://github.com/PathOfBuildingCommunity/PathOfBuilding) 與 [Path of Building 2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2)，通貨行情來自 [poe.ninja](https://poe.ninja)。

## 授權

本專案的程式碼採用 [MIT 授權](LICENSE)。
