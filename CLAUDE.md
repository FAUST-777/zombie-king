# 殭屍之王 — 給 Claude 的工作規則

用戶會在不同電腦開發，每台都有自己的 Claude。以下規則每台都要照做。

## 同步
- **開工前**：`git fetch`，切到 `dev` 並拉到最新（`git checkout dev && git pull`）。
- **每次改完**：commit 後 push 到 `dev`。
- **不要直接 push `main`**：用戶說「上版／部署」才把 `dev` 合併進 `main` 並 push。

## 每輪改動
- 寫進 `DEVELOPMENT_LOG.md`「第 N 輪」：需求原文、做法、驗證。N 接在檔案裡最大的輪數後面。
- 數值集中在 `js/data.js`；平衡調整後用無頭瀏覽器跑純模擬（`Z.battle.start` + `Z.battle.step`）看勝率。
- three.js 用 `vendor/three.min.js`（r159 UMD，免 build、可直接開 `index.html`）；不要改成需要 build 的寫法，除非用戶同意。
- 不用外部圖片素材，模型用方塊拼、文字用 CanvasTexture。
- 用無頭瀏覽器（puppeteer，需 `--use-angle=swiftshader`）實際載入 `index.html` 驗證，沒有 page error 才算完成。
- **不用截圖驗證**（用戶 2026-12-01 指定）：更新或上版都不要截圖、不要看截圖比對畫面；驗證只用無頭瀏覽器檢查 page error／console error 與腳本斷言。本檔其他提到截圖、「要看」畫面或部署後像素驗證的步驟，以這條為準。

## 文字與音樂
- 畫面上的文字一律用 `Z.t('key')`，字串放 `lang/zh-TW.js`（主語言）和 `lang/en.js`；名稱／說明也從這裡讀（`data.js` 的 name/desc 只是備註）。
- 改完繁中跑 `tools/make-zh-cn.sh` 重新產生 `lang/zh-CN.js`（不要手改）；英文要自己補。
- 戰況日誌存 key＋參數，顯示時才翻譯。
- 背景音樂在 `js/bgm.js`，全部程式合成、不要放音檔。

## 關卡地圖
- 關卡在 `js/data.js` 的 `Z.LEVELS`，用文字 stamps 拼（字元說明在 `js/world.js` 開頭）；槍手直接寫數字（1~7＝槍種）。
- 改完地圖跑一次檢查：每列長度一致、`Z.buildWorld` 後的出生區（`w.spawn`）夠大、`Z.spawnPresets` 有合理的點。
- 平衡用「參考軍隊」模擬（開發紀錄第 4 輪有表），每關約 70~100% 勝率；`armor`／`fire` 是主要旋鈕。
- 距離場一定要用 Float64Array（Float32 會讓尋路漏格又超慢）。
