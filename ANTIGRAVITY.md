# Starlight Wall (星語留言牆) 工作流規範

## 開工流程
1. 讀取 `ANTIGRAVITY.md` 規則與專案結構。
2. 檢查 `git status` 狀態，確認工作區乾淨。

## 收工流程
1. 檢查並排除程式碼中的敏感資料（如 API key、`.dev.vars`、管理密碼、憑證）。
2. 使用 `git status` 與 `git diff` 盤點所有變更。
3. 精確 commit 相關變更，並依使用者需求 push 至 GitHub。

## 專案資訊
- **定位**: 通用星空互動文字動畫留言牆（無特定節慶字樣）
- **架構**: Cloudflare Workers + Workers Static Assets + Cloudflare D1
- **主要頁面**:
  - `/`：大螢幕播放舞台（6 種文字動畫特效、隨機輪播、新留言插播、掃碼 QR）
  - `/submit`：手機友善留言表單（即時預覽、顏色與造型選擇）
  - `/admin`：密碼保護後台（統計、搜尋篩選、插播、單刪、重置、示範留言、下載 QR）
- **常用指令**:
  - `npm run dev`：本機啟動 Wrangler 開發伺服器
  - `npm run types`：產生 `worker-configuration.d.ts`
  - `npm run typecheck`：TypeScript 型別檢查
  - `npm run db:migrate:local` / `npm run db:migrate:remote`：套用 D1 資料庫遷移
  - `npm run deploy`：部署至 Cloudflare Workers
