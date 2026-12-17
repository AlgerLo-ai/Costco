# Costco

Costco 藥局 MVM 檔期與表單資料，以及網頁「藥局專用」。

## 網頁

- `web/template.html`：頁面原始碼；`web/index.html` 由 `scripts/build_data.py` 產生（內嵌 FY MVM 工作表備份）。
- GitHub Pages：Settings → Pages 設為 `main` 分支 `/docs` 資料夾；`docs/index.html` 由 build 腳本產生，只顯示內嵌備份資料，更新資料要重新 build 並 push。
- 也發佈在 Claude Artifact「藥局專用」。開啟時透過檢視者的 Google Sheets 連接器即時讀取試算表；無法連線時顯示內嵌備份。
- 介面：年度（FY）＋ 期間（整期 Px、Px W1W2、Px W3W4）下拉選單，與 ITEM / 品名搜尋框。Px Wx 以會計年度起始週一推算（FY26 起 2025-09-01，FY27 起 2026-08-31，每期 4 週）。

## 即時資料（GitHub Pages）

`apps-script/Code.gs` 是放在試算表裡的 Apps Script，部署成網頁應用程式後回傳各 FY MVM 分頁的內容與日期字色。
把部署網址（`https://script.google.com/macros/s/.../exec`）寫進 `web/live_url.txt` 後執行 `python3 scripts/build_data.py`，GitHub Pages 版就會每次開啟時即時讀試算表；讀不到時顯示內嵌備份。

## 網頁新增特價（輸入欄）

GitHub Pages 版在即時資料連上後，頁首下方會出現輸入欄：起日、迄日（年 月 日）、item、MVM（藍）/ IRC（紫）、折扣（前綴 -）、原價、限購數量，按「新增」。

- 品名由系統依該 item 最近一筆自動帶入，品名不會打錯；折扣、原價、限購留空時沿用最近一筆（專案價則沿用專案價）。
- 日期或 item 空白、錯誤時跳出「請輸入日期 & item」；送出前跳出預覽與「請輸入密碼」，密碼由 Apps Script 檢查（程式裡只存 SHA-256）。新增後起迄日保留，方便連續新增。
- 寫入對應 FY 分頁的 Px 區段（B–G 欄，只插入該區塊的儲存格，不影響右側區塊），依「起日 → 迄日先結束 → MVM 在 IRC 前」插在對的位置；日期字色藍 / 紫，折扣紅字。網頁顯示也用同一規則排序。
- 需要部署含 `action=add` 的 `apps-script/Code.gs`（貼上後：部署 → 管理部署作業 → 編輯 → 新版本）。

- 手機版（寬 600px 以下）：表格字縮小、間距收窄；品名不換行，放不下的那格自動縮小字（最小 9px）。電腦版不變。
- 起迄年月日手輸數字（跟 item 一樣）：年可打兩位（26 = 2026），打滿自動跳下一格。

### 專案價、平日限定、首次特價、修改特價、刪除特價

- 「專案價」選單：選 ✔ 後「折扣」欄變成「特價」，品名寫成「品名 專案價」。「平日限定」選單：選 ✔ 後日期欄寫「平日限定」，只需選起日（決定放在哪一期），排在該期特價最後。兩個選單選回空白即取消。
- 同一 item 有不同品名時，以最近的那一筆（最新 FY、最後寫入的那列）為準（品名、限購、原價、折扣）。
- 首次特價：找不到 item 時跳出「找不到 item …，是首次特價嗎？」，輸入品名（中文限七個字內，英數字算半個）。首次特價必須填折扣及原價（專案價則填特價）。之後同一 item 就查得到。
- 雙擊（手機長按）品名：整筆特價帶進上方表單（多一列「品名」），按鈕變成「更改／取消」，日期、類型、item、品名、折扣/特價、原價、限購、專案價、平日限定都可改；原地更改，不換位置。日期不能換到另一個 FY（請刪除後重新新增）。雙擊（長按）ITEM：兩次確認後刪除該筆特價（只刪 B–H 那一區的格子）。試算表裡的重複副本一起改。

### 修改付費、備註（Fence / Roadshow / Quad）

- 點表格裡的「PxW1W2 付費 …」列：跳出對話方塊，顯示目前內容可直接修改，輸入密碼後**取代**原內容；清空 = 「付費 無」。試算表裡同一標題的每個副本都會一起更新；還沒有標題的期別會自動新增 PxW1W2 / PxW3W4。
- 點備註列：可修改日期（`12/21-1/3` 格式，可空白）、第一行、第二行，或刪除。一律寫成 Fence 式（日期在 B 欄、內容在 C 欄、第二行在下一列 C 欄），重複的副本一起改；試算表若已變動會擋下並提示重新整理。
- 新增備註：輸入欄的 MVM / IRC 選單選「備註」，填起迄日與第一行（第二行可空白），寫在該 Px 區段標題列之後、特價列之前，日期綠字。

**還原舊版**：加入輸入欄前的版本保留在 `/v1/`（`docs/v1/index.html`、`web/template.v1.html`）。要還原：`cp web/template.v1.html web/template.html && python3 scripts/build_data.py`，或 `git revert` 此次 commit。

## 藥局排面（index2）

GitHub Pages：`/index2.html`（`docs/index2.html`，由 `web/layout.html` + `data/raw/排面.json` 經 `scripts/build_data.py` 產生）。

- W5010 D93 藥局平面圖，貨架（藍色立柱、橘色橫樑）與端架；全畫面，右上角「全貌」回到全圖。
- 單指：拖曳移動畫面；點貨架放大該區；**雙擊格子**打開（Quad）看商品、「＋ 新增商品」/「×」移除；**長按格子**拿起來，拖到另一格放開＝兩格互換（空格＝移過去），拖到畫面邊緣會自動捲動。雙指縮放（電腦用滾輪）；點地板回到全圖。
- 速度：新增、移除、標示、移動都會**立刻**顯示在畫面上，背景再依序存回試算表（左下角顯示「儲存中…／已儲存」）；存檔失敗會跳出訊息並還原成試算表內容。MVM／付費／光學按鈕不再跳確認。
- 暫放區：Fence 右邊 Z1–Z8（2×4）、最右邊 Y1–Y12（對齊 G／H／I 各 4 格），規劃時暫放商品用，一樣會同步到 Layout 分頁。
- Fence（C）自由規劃：按右下「規劃 Fence」進入編輯，拖格子移動、拉右下角藍色三角調整大小、點空白格線新增一格，按「完成」結束。雙擊格子可改名稱、選「格子／文字標籤」（標籤只有文字、沒有框，例如 201、202）或刪除這格（格內商品一併刪除）。每格位置存在「排面」分頁 E 欄「範圍」（`x,y,寬,高`，以格線為單位）。
- 新增只要輸入 item：品名依 MVM 分頁該 item 最近一筆自動帶入（FY27 優先）；MVM 分頁找不到時才請輸入品名。排面不需要密碼（藥局專用的 MVM 密碼不變）。新增的商品出現在該格，並寫在「排面」分頁最下面一列。
- 格子底色：預設白底；Quad 標題旁的按鈕 MVM（黃底）、付費（橘底）、光學（斜紋，寫「光學」，不需貨號），一格一種，再按一次取消。
- 資料只存在試算表「排面」分頁：`位置 | item | 品名 | 標示 | 範圍`（底色是一列只有「標示」的資料；Fence 格子的位置是一列有「範圍」的資料，品名欄放格子名稱）。**不會改動 FY MVM 特價分頁**，那邊只讀品名。
- 位置代號：A 左上貨架、B 左排、C Fence（自由規劃）、D 中上貨架、E 中排一、F 中排二、G 右上、H 右中、I 右下，格子編號顯示在每格左上角。
- 試算表「Layout」分頁由 Apps Script 依「排面」自動畫出：沒有合併儲存格，每一格貨位是兩個儲存格——上面灰色小字是格子代號（A1、B3…），下面是內容（每行一個「item 品名」，MVM 黃／付費 橘／光學 灰），貨架照店內位置排（A／B／Fence＋Z 左，D／E／F 中，G／H／I 右，Y 最右）。可以直接在內容格打字或貼上（每行或用「/」分開一個「item 品名」，只打 item 會自動帶品名，打「光學」標成光學），會依位置寫回「排面」、網頁跟著變；貼到格子外或蓋到代號的內容會在重畫時清掉／補回。網頁改 Fence 格子時 Layout 會重排。試算表選單「排面 → 重畫 Layout」可手動整張重畫。貨架位置由 `scripts/layout_racks.js` 從網頁產生，貼在 Code.gs 的 `LAYOUT_RACKS`。
- 需要部署含 `action=layout`（含 `op=flag`）的 `apps-script/Code.gs`（部署 → 管理部署作業 → 編輯 → 新版本）。

## 用對話新增特價

在 Claude 對話中口述，例如「12/21 到 1/3 善存男性 減 310 限 2」，Claude 會：

1. 用 `data/items.json`（FY26 為主的品名對照）找出 ITEM 號與原本的品名寫法；**ITEM 與品名一律沿用試算表原文，不自行改寫**。找不到或有多個時先問。
2. 原價沿用最近一次的原價，特價 = 原價 − 折扣。
3. 寫進 Google 試算表對應 FY 分頁，格式同原本：`日期 | ITEM | 品名 -折扣 | 限N | 原價 | 特價`，放在所屬 Px 區段（沒有區段就新增 `PxW1W2` / `PxW3W4` 標題列）。
4. 網頁即時從試算表讀取，不需重新發佈；之後重新匯出 `data/raw` 並執行 `python3 scripts/build_data.py` 更新 repo 備份。

## 資料來源

Google 試算表「MVM&表單」(Drive ID `1M1adVJZExX8osVRezQl04FYbf-0BVYDcKqb20V9oseE`)。

| 路徑 | 內容 |
| --- | --- |
| `data/raw/*.json` | 每個工作表原始儲存格值（Sheets API `values.get` 匯出） |
| `data/csv/*.csv` | 同樣內容的 CSV，可用 Excel / Sheets 開 |
| `data/mvm.json` | FY26、FY27 MVM 檔期整理後的結構化資料（給 App 用） |
| `scripts/build_data.py` | 由 `data/raw` 產生 `data/csv` 與 `data/mvm.json` |

工作表：FY27 MVM、FY26 MVM、盤點（每小時排面巡查）、給稽核的MVM盤點、下貨單、Layout（由「排面」自動畫出）、業績(空白)、「業績(空白)」的副本。

### `data/mvm.json` 欄位

- `promotions[]`：`fiscal_year`、`period`（如 `P1W1W2`）、`date_text`、`start`/`end`（ISO 日期，平日限定等無法解析時為 `null`）、`item`、`name`、`label`（原始文字）、`discount`、`special_price`（專案價）、`limit`（限購）、`regular_price`、`sale_price`、`tags`、`row`（試算表列號）
- `periods_and_notes[]`：各期付費陳列 (`paid_placement`) 與 Fence / Roadshow / Focus Event 等備註 (`note`)

更新資料：重新匯出 `data/raw/*.json` 後執行 `python3 scripts/build_data.py`。
