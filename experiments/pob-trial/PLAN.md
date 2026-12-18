# PoB 試裝比較：實作計畫

目標：使用者貼上 PoB 匯出碼後，市集每件物品有一個「比較」按鈕，點擊後才計算這件物品的 ΔDPS／ΔEHP，顯示在按鈕上，並在側欄顯示完整比較。數字要與 PoB2 本體一致。

產品決策見 REPORT.md「已決定」一節：
- 只比較目前使用中的武器組。
- DPS 用命中 DPS（TotalDPS），並沿用構築檔裡的設定。
- 構築來源是 PoB 匯出碼。
- 物品上的結果與側欄完整比較都做。2026-12-19 起改成點擊「比較」才計算，見步驟 6。
- 打開市集時就預先載入引擎。

## 資料形狀

```ts
// 存在 chrome.storage.local 的 STORAGE_KEYS.POB_BUILD
type PobBuild = { code: string; xml: string; label: string; importedAt: number; pobVersion: string };

// 引擎輸出（offscreen → SW → 內容腳本）
type PobStats = {
  TotalDPS: number; TotalEHP: number; Life: number; EnergyShield: number;
  FireRes: number; ColdRes: number; LightningRes: number; ChaosRes: number;
  Str: number; Dex: number; Int: number; ReqStr: number; ReqDex: number; ReqInt: number;
  SpiritUnreserved: number;
};
type PobSlotResult = { slot: string; replacing: string | null; stats: PobStats };
type PobItemResult =
  | { id: string; ok: true; slots: PobSlotResult[]; unparsed: string[] }   // slots 為空：目前武器組沒有可放的槽
  | { id: string; ok: false; error: 'UNKNOWN_BASE' | 'ENGINE_ERROR'; detail: string };

// 內容腳本計算的差值（純函式）
type PobDelta = { slot: string; dps: number | null; ehp: number; life: number; res: Record<string, number>; newUnmetReq: string[] };
```

- `dps: null` 表示基準 TotalDPS 為 0，例如純 DoT 構築。這時按鈕上的 DPS 顯示「—」，不改用其他口徑。
- `newUnmetReq` 只列出「這件物品造成的新增屬性缺口」，也就是基準值已滿足、換上後才變成不滿足的屬性。

## 模組邊界

| 模組 | 位置 | 職責 |
|---|---|---|
| 物品轉換器 | `src/core/pob-item.js` | 市集 JSON → PoB 物品文字。實驗中的 `convert.mjs`，加上三項修正。純函式。 |
| 匯出碼解碼 | `src/core/pob-code.js` | base64url → zlib → XML，用 `DecompressionStream`。驗證根節點是 `PathOfBuilding2`。 |
| 差值計算 | `src/core/pob-delta.js` | 基準 `PobStats` 加上比較結果 → `PobDelta`。純函式。 |
| 引擎打包 | `scripts/pob/` | 下載指定版本的 PoB2、驗 SHA-256、轉譯方言（`scripts/pob/pob-dialect.mjs`）、修補 Lua wasm，輸出 `dist/pob/`。 |
| 引擎執行 | `src/offscreen/pob-engine.{html,js}` 與 `pob-driver.lua` | 載入 wasmoon 與 PoB，常駐 Lua 狀態；處理 `LOAD_BUILD` 與 `COMPARE`。 |
| 訊息轉送 | `src/background/service-worker.js` | 新增 `POB_SET_BUILD`、`POB_PRELOAD`、`POB_COMPARE`；確保 offscreen 文件存在。 |
| 比較按鈕 | `src/content/dom-patcher.js`（新函式 `patchPobButton`） | 在物品列加上「比較」按鈕，依狀態顯示文字或 ΔDPS／ΔEHP。 |
| 側欄分頁 | `src/content/shadow-drawer.js`（新增「PoB」分頁） | 匯入匯出碼、顯示構築摘要、單件物品的完整比較表。 |

- `normalizeFetchedEntry` 只保留翻譯所需欄位，所以 isolated 端收到物品時就轉成 PoB 物品文字，存在 `pobItems`。轉不出來的物品沒有按鈕。
- 「只比較使用中的武器組」不需要另外寫程式：driver 原本就只挑 `slot.weaponSet` 等於目前武器組的槽位，這正是 PoB 自己的判斷。

## 技術選擇

**Lua WASM：沿用 npm 的 wasmoon，打包時修補 `glue.wasm`。**
- 修補內容：把 `"-0123456789"` 換成 `"-----------"`。腳本會斷言這個字串在檔案中恰好出現一次，不是一次就中止打包。
- 實驗中這個做法已通過 0.25.0 與 0.26.0 共 26,496 個數值的比對，0 筆不符。
- 從原始碼用 Emscripten 編譯比較乾淨，但需要 emsdk 和另一套建置流程。等 wasmoon 升級導致斷言失敗時再改，不先做。

**PoB 版本：固定 v0.26.0。**
- zip 的 SHA-256 為 `6cd59e91c2f1c4d53728c87c22c810f9fbd3389eabdf1c479f299ca4ae395cc7`。
- 升級 PoB 時要改版本號與雜湊，並重跑第 2 步的測試。

**引擎檔案不進 git。**
- 打包時下載並快取到 `.cache/pob/`，在 `.gitignore` 加上這個路徑。
- 產物在 `.cache/pob/engine/`：`engine.bin` 約 39MB、`engine.idx.json`、`glue.wasm`。第 3 步再讓 `scripts/build.mjs` 複製到 `dist/pob/`。

**授權：** PoB 與 wasmoon 都是 MIT 授權。要附上授權聲明：加 `THIRD_PARTY_NOTICES`，並在 popup 加一行說明。

**Manifest 變更：**
- `permissions` 加 `offscreen`。
- 加入 `content_security_policy.extension_pages`：`script-src 'self' 'wasm-unsafe-eval'; object-src 'self'`。

## 執行流程

1. 使用者在 PoB 分頁貼上匯出碼，內容腳本解碼後送出 `POB_SET_BUILD`。SW 存起來，再轉給 offscreen 的 `LOAD_BUILD`，回傳基準 `PobStats`；失敗時在分頁顯示錯誤。
2. 預先載入：isolated 腳本初始化時送出 `POB_GET_STATE`。如果已存了構築，SW 就建立 offscreen 文件並載入構築。沒有構築時不載入，不佔記憶體。
3. 收到 `ITEMS_CAPTURED` 時，轉換器把每件物品轉成文字，批次送出 `POB_COMPARE`。結果按物品 ID 快取，同一份構築不重算。
4. 小標籤顯示「最佳槽位」的 ΔDPS 與 ΔEHP，最佳槽位以 ΔEHP 和 ΔDPS 的組合決定。戒指這類有兩個可放槽位的物品，在側欄分別列出。
5. 點小標籤會打開 PoB 分頁，顯示該物品在每個槽位的完整差值：DPS、EHP、生命、ES、四抗、新增屬性缺口，以及無法解析的詞綴。

## 實作步驟（每步都以一項檢查結束）

1. **轉換器**（`pob-item.js` 與測試）
   - 檢查：用精簡後的市集素材建立 fixture（移除 `listing` 帳號資料），轉換後的文字與快照一致。
2. **引擎打包與 Node 黃金測試**
   - 內容：`scripts/pob/`、`pob-driver.lua`、`npm run build:pob`。
   - 檢查：`tests/pob-engine.test.mjs` 在 Node 用 wasmoon 跑打包產物，對 2 個構築、約 10 件物品斷言 ΔEHP 和 ΔDPS 等於固定值。固定值取自原生 0.26.0 的執行結果。構築 XML 要先移除角色名稱。
   - 檢查：本地屬性判準測試，比對 PoB 算出的護甲、閃避、傷害與市集顯示值。
3. **匯出碼解碼、SW 轉送、offscreen 引擎與預先載入**
   - 檢查：解碼器的單元測試；`manifest-integrity.test.mjs` 補上 offscreen 權限與 CSP 的檢查。
4. **差值計算、小標籤與側欄分頁**
   - 檢查：`pob-delta.js` 的單元測試，涵蓋 DPS 基準為 0、新增屬性缺口、多槽位三種情況；`dom-patcher` 的測試用 fixture 驗證小標籤的 DOM。
5. **真實擴充功能的端對端測試**
   - 檢查：在 Chrome for Testing 載入 dist，打開市集頁、貼上匯出碼，確認小標籤數字與 Node 黃金測試相同，並記錄冷啟動時間與記憶體。
   - 這一步需要下載 Chrome for Testing（約 150MB），因為正式版 Chrome 不允許 `--load-extension`。到時會先問你。

## 步驟 2 的實作紀錄

- `npm run build:pob` 產出引擎；`tests/pob-engine.test.mjs` 在引擎還沒產出時會跳過，並說明原因。
- 黃金值由 `experiments/pob-trial/gen-golden.mjs` 在 PoB 原生 LuaJIT 上執行同一份 `pob-driver.lua` 產生。
- 兩個構築、14 件物品，wasm 與原生完全一致；14 件物品的本地屬性都和市集顯示值相同。
- 發現：PoB 收到它會拒絕的 XML 後，構築狀態只初始化到一半，之後每次載入都會失敗。
  - driver 先用 PoB 自己的 XML 檢查擋下這類輸入。
  - 如果仍然失敗，會回傳 `restart: true`。第 3 步的 offscreen 收到這個旗標時，要重建 Lua 狀態並重新載入上一個構築。

## 步驟 3 的實作紀錄

- 引擎在 offscreen 文件啟動的 Worker 裡執行，offscreen 只負責轉送訊息。建立原因填 `WORKERS`，和實際用途相符。
- `minimum_chrome_version` 提高到 116，因為用到 `chrome.offscreen.hasDocument`。
- 所有分頁都離開市集後，service worker 會關閉 offscreen 文件，釋放約 0.5～0.7GB 的記憶體。
- 匯出碼在 service worker 解碼。解開後超過 8MB 就拒絕，避免解壓縮炸彈。也會分辨流亡黯道 1 的構築和連結，給出對應的錯誤訊息。
- 驗證範圍：
  - 打包後的 `pob-worker.js` 在 Chromium 頁面中比對黃金值，495 個數值 0 筆不符。
  - 暖機 2.6 秒；載入構築 0.6～0.9 秒；比較 14 件物品 0.3～0.5 秒。
  - service worker 和 offscreen 之間的訊息轉送還沒在真正的擴充功能中測過，留到步驟 5。

## 步驟 4 的實作紀錄

- 小標籤顯示「最佳槽位」的命中 DPS 與 EHP 變化。
  - 有新增的屬性或精魂缺口，或有 PoB 無法解析的詞綴時，加上 ⚠。
  - 點擊或按 Enter 會打開側欄的 PoB 分頁。
- 不顯示小標籤的物品：
  - 通貨、寶石等非裝備：轉換器直接回傳 null，不送去比較。
  - PoB 不認得基底的物品（`UNKNOWN_BASE`）。
- 本分頁匯入構築時也會收到 storage 變更通知，所以用構築 id 判斷，避免同一批物品比較兩次。其他分頁換構築時，本分頁會跟著重新比較。
- 畫面驗證：用真正的側欄和小標籤程式碼，加上黃金值做測試頁。
  - 修正一：槽位名稱被擠成兩行。
  - 修正二：匯入按鈕被 `.links` 的 hover 樣式蓋成白底白字。
  - 真實市集頁面上的完整流程，留到步驟 5 的端對端測試。

## 步驟 5 的端對端測試紀錄

- 指令：`npm run build && npm run e2e:pob`。需要先執行 `npx playwright install chromium`。
- 在 Playwright Chromium 161 裡載入真正的 `dist/` 擴充功能，用模擬的市集頁面和 14 件測試物品，走完整條路徑：content → SW → offscreen → worker → wasm PoB。
- 11 項檢查全部通過（2026-12-18）：
  - 沒有構築時，不顯示小標籤，也不啟動引擎。
  - 貼上連結會被拒絕。
  - 匯入後，構築摘要的 DPS 等於原生 PoB 的值。
  - 14 個小標籤全部等於原生 PoB 黃金值算出的文字。
  - 點小標籤會列出主手和副手兩個槽位。
  - 關掉最後一個市集分頁會關閉引擎；再開市集頁面會預先載入構築。
  - 移除構築會清掉小標籤並關閉引擎。
  - 頁面沒有錯誤。
- 實測時間（單次執行）：
  - 冷啟動匯入到構築摘要出現：3.4 秒；14 個小標籤全部出現：3.7 秒。
  - 引擎已在執行時重新整理頁面，到小標籤全部出現：0.5 秒。
  - 關掉引擎後重開市集頁面，靠預先載入到小標籤出現：3.6 秒。
- 寬度小於 1600px 時，打開的側欄會用遮罩蓋住搜尋結果，所以測試在點小標籤前先按 Esc 關掉側欄。這是既有的設計，不是錯誤。

## 步驟 6：改為點擊才計算（2026-12-19）

- 移除自動比較與價格旁的小標籤。物品載入、匯入或更換構築時，都不再送出比較。
- 每列在市集自己的 `.searchBy` 按鈕右邊加上「比較」按鈕。
  - 位置沿用市集的規則：以 `.row` 定位，`bottom: 8px`，`.copy` 顯示時用兄弟選擇器右移 38px，不需要 JS。
  - 未比較時跟市集按鈕一樣只在 hover 時出現；計算中或有結果時常駐。
  - 結果疊成兩行（DPS／EHP），寬度約減半，少蓋到右邊的物品文字。
- 按鈕只由三個值決定：有沒有構築、物品能不能轉換、`pobById` 裡的比較狀態。
  - 狀態沒有記錄代表還沒比較；其餘是 `{ status: 'pending' }` 或 `summarizePobResult()` 的結果。
  - 結果依物品 id 快取。更換構築只清除結果，不重新計算。
- 頁面載入時直接從 storage 讀構築摘要，按鈕立即可用，不必等引擎。

### 預先載入（A）與點擊時才啟動（B）的比較

方法：`npm run e2e:pob` 的計時，A、B 交替各跑 5 次；記憶體另用一次性腳本，加總測試瀏覽器整個行程樹的 private bytes。測試時 CPU 約 90% 忙碌（使用者的遊戲在執行），所以交替執行，讓兩邊受到相同干擾。

| 指標 | A 預先載入 | B 點擊時才啟動 |
|---|---|---|
| 瀏覽 8 秒後第一次點擊到出結果 | 42 ms（37～43） | 3109 ms（2834～3699） |
| 之後再點另一件 | 34 ms（33～35） | 33 ms（32～53） |
| 開頁後立刻點擊 | 2991 ms（2650～3110） | 3229 ms（2814～3704） |
| 開頁 8 秒、不點擊時引擎是否執行 | 是（5/5） | 否（5/5） |
| 開頁 8 秒、不點擊時行程樹 private bytes | 849～852 MB | 376～410 MB |

- B 的第一次點擊幾乎全花在引擎啟動。冷啟動拆解（3 次）：建立 offscreen 文件 9～10 ms、引擎開機 2560～2840 ms、載入構築 575～752 ms、比較一件 26～27 ms。
- A 的點擊是比較一件（約 26 ms）加上內容腳本 → SW → offscreen → worker 的往返。
- 結論：B 省下約 450 MB，但第一次點擊慢約 3 秒，不是兩方面都勝出，所以保留 A。

### 端對端測試

- 模擬市集頁的列改成真實結構：`.left` 裡依序是 `button.refresh`、`button.copy`（偶數列帶 `hidden`）、`button.searchBy`、物品圖示，並套用市集的按鈕 CSS。
- `npm run e2e:pob` 改成點擊驅動，24 項檢查，包括：
  - 頁面載入、匯入、重新整理、更換構築都不送出比較（在 SW 計算 `POB_COMPARE` 次數）。
  - 每列點一次「比較」只送一件物品，14 件結果都等於原生 PoB 黃金值。
  - 寬度 1024、1280、1920 時，按鈕都在 `.searchBy` 右邊 8px、底部對齊、高 30px；`.copy` 顯示與隱藏的列都檢查。
  - 結果列重新渲染或重新整理後，每列仍只有一個按鈕。
  - 移除構築後按鈕回到未匯入狀態，引擎關閉。

## 已知風險

- **PoB 更新：** 遊戲改版後 PoB 會跟著更新，每次都要重跑第 2 步的測試。
- **記憶體：** 預先載入後，開著市集時約佔 540～740MB 的 wasm 記憶體。
- **無法解析的詞綴：** 約 3.4% 的詞綴行 PoB 尚未支援。側欄會列出這些詞綴，提醒使用者差值可能不完整。
