# Costco

Costco 藥局 MVM 檔期與表單資料，之後會做成網頁 App。

## 資料來源

Google 試算表「MVM&表單」(Drive ID `1M1adVJZExX8osVRezQl04FYbf-0BVYDcKqb20V9oseE`)。

| 路徑 | 內容 |
| --- | --- |
| `data/raw/*.json` | 每個工作表原始儲存格值（Sheets API `values.get` 匯出） |
| `data/csv/*.csv` | 同樣內容的 CSV，可用 Excel / Sheets 開 |
| `data/mvm.json` | FY26、FY27 MVM 檔期整理後的結構化資料（給 App 用） |
| `scripts/build_data.py` | 由 `data/raw` 產生 `data/csv` 與 `data/mvm.json` |

工作表：FY27 MVM、FY26 MVM、盤點（每小時排面巡查）、給稽核的MVM盤點、下貨單、Layout(空白)、業績(空白)、「業績(空白)」的副本。

### `data/mvm.json` 欄位

- `promotions[]`：`fiscal_year`、`period`（如 `P1W1W2`）、`date_text`、`start`/`end`（ISO 日期，平日限定等無法解析時為 `null`）、`item`、`name`、`label`（原始文字）、`discount`、`special_price`（專案價）、`limit`（限購）、`regular_price`、`sale_price`、`tags`、`row`（試算表列號）
- `periods_and_notes[]`：各期付費陳列 (`paid_placement`) 與 Fence / Roadshow / Focus Event 等備註 (`note`)

更新資料：重新匯出 `data/raw/*.json` 後執行 `python3 scripts/build_data.py`。
