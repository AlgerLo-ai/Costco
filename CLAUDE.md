# 給 Claude 的工作規則

這個檔案會在每次開工時自動讀取。功能和歷次決定寫在 claude.ai 專案「工作」的文件 `claude/costco-功能說明.md`（不公開，repo 裡不放 README），動手前先讀相關段落；段落互相衝突時，以日期較新的為準。讀不到那份文件就先告訴使用者。

**這個 repo 是公開的。** 排面、清單、貨架、還沒公開的特價、OTC 照片、密碼、邀請碼、個人資料，都不能寫進程式、`data/`、這個檔案、測試或 commit。測試只用假資料，而且不可寫入線上資料。

## 檔案

- `web/`：原始碼。`rack.html` 貨架（含 OTC、下貨單、尋找、速記）、`layout.html` 清單和排面（含匯出的 A4）、`template.html` MVM、`shell.html` 分頁外殼、`lock.js` 密碼鎖、`book.js` 和 `xlsx.js` Excel。
- `docs/`：由 `scripts/build_data.py` 產生並壓縮，不要直接改。
- `apps-script/Code.gs`：後端的副本。推上 GitHub 不會生效，要另外貼到 Apps Script 並部署新版本。改到它時，一定要告訴使用者。

## 流程

1. 從最新的 `origin/main` 開分支，改 `web/`。
2. `python3 scripts/build_data.py`，再跑 `npm ci && npm test`（網頁測試需要 Playwright；四份同時跑，約 5 分鐘。改到一半只跑相關的：`PHONE=iPhone node --test --test-name-pattern="…" tests/page.js`），並看模擬 iPhone 和 Android 的畫面。
3. `docs/mvm.html` 如果只有日期不同就還原，`docs/index.html` 裡 mvm 的版本碼也改回。
4. 功能有變，`claude/costco-功能說明.md` 對應的段落一起改。不要再把 README 加回 repo。
5. 測試通過就開 PR、squash merge 到 `main`，不用再問。
6. 上線後用簡短的繁體中文回報：改了什麼、要注意什麼、Apps Script 要不要更新、有沒有在真的手機上試過。

使用者附的截圖或錄影，先看完再改。外觀的問題先給圖看，再決定。

## 設計原則

- 直覺優先，像 iPhone 一樣不用教就會用；畫面上不放說明文字，詢問視窗要短。
- 只在手機上用，要防誤點；按鈕對齊，顏色種類少。
- 只改使用者提到的地方。
- 不推斷使用者沒點的東西，例如速記的 ✓ 和 ♾。
- 速記只給管理者，貨架和下貨單不用速記。
- 品名最多 6 個字；不同 item 可以同品名，一律用 item 辨認。

## 不能動

- 311、205、收發的現有資料。
- 試算表 item 分頁裡有填位置的列的順序，以及排面分頁的合併儲存格和樣式。
- 2026-12-25 重建歷史以前的 repo 複本，不可再推上來。
