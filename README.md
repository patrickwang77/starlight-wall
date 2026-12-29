# 星語留言牆 · Starlight Wall

一套通用星空主題的互動文字動畫留言牆，適合各類聚會、發表會、展演與活動現場使用。觀眾掃描 QR Code 或開啟網址即可留下祝福文字、選擇色彩與動畫造型，大螢幕舞台會以 60fps 全螢幕星空動畫即時插播並隨機輪播，並附有受密碼保護的後台管理系統。

本專案部署於 **Cloudflare Workers + Workers Static Assets + Cloudflare D1**。

## 線上展示

- **大螢幕播放舞台**：<https://starlight-wall.ai-agent-quest.workers.dev/>
- **掃碼／網址留言頁**：<https://starlight-wall.ai-agent-quest.workers.dev/submit>
- **後台管理頁**：<https://starlight-wall.ai-agent-quest.workers.dev/admin>（需輸入管理密碼）

## 核心功能

### 1. 大螢幕播放舞台 (`/`)
- **6 種文字動畫造型**（支援「依留言造型」與「全部隨機造型」模式切換）：
  - **🎆 煙火綻放 (`firework`)**：火箭升空引爆與衝擊波後，火星凝聚成清晰文字
  - **✨ 星塵粒子 (`particle`)**：雙旋銀河星塵旋轉凝聚成發光文字，隨星風飄散
  - **🏮 祈福天燈 (`lantern`)**：多層景深天燈群搭配暖光主天燈緩升，呈現文字與署名
  - **🛸 無人機編隊 (`drone`)**：高密度光點矩陣整齊升空編隊與掃描變色；超過 9.5 個全形字時自動執行**兩幕空中變陣**（多餘無人機同步排成點陣外框），大幅提升繁體中文清晰度
  - **⚡ 霓虹雷射 (`neon`)**：角落雷射光束匯聚，電光閃爍點亮霓虹文字與外框
  - **🌠 流星許願 (`meteor`)**：彗星劃過天際尾跡映出祝福文字與星芒
- **繁體中文清晰度優化**：煙火、粒子、無人機採用中細字重（`500`）、逐字間距取樣（`drawTextWithTracking`）、高密度離屏光點貼圖（`DotSpriteCache`）、`source-over` 去過曝光暈與同座標微底光（`drawTextUnderlay`），讓高筆畫繁體字依然清晰可辨。
- **即時同步與插播**：每 3 秒自動輪詢最新留言，新留言與後台精選插播會優先登場。
- **自託管 QR Code**：無外部 CDN 依賴，右下角可顯示／隱藏並點擊放大顯示留言網址。
- **Web Audio 合成音效**：預設靜音，開啟後依造型播放柔和音效，無需額外音檔。
- **自動淡出控制列與鍵盤快捷鍵**：
  - `Space`：暫停／繼續播放
  - `→`：切換下一則留言
  - `F`：切換全螢幕
  - `Q`：顯示／隱藏角落 QR Code
  - `M`：開啟／靜音音效

### 2. 掃碼留言頁 (`/submit`)
- 手機直向優先設計，上方提供即時預覽區（文字、署名、顏色、造型徽章）。
- 留言文字 1–32 字（必填），署名 0–16 字（選填）。
- 支援 7 種夜空高對比預設色、幻彩漸層（`rainbow`）與自訂色彩選擇器。
- 可選擇「隨機造型」或指定任一種動畫造型。
- 採用 `:user-invalid` 互動後表單驗證與動態 `aria-describedby` 無障礙提示。

### 3. 後台管理頁 (`/admin`)
- 受 Cloudflare Worker Secret `ADMIN_PASSWORD` 保護，使用 Timing-safe 密碼驗證與 HMAC-SHA256 簽章的 `HttpOnly; Secure; SameSite=Strict` Session Cookie。
- **數據統計**：總留言數、今日新增（依 UTC+8 計算）、總播放次數、不重複署名、各動畫造型分布長條圖、熱門色彩分布。
- **留言管理**：關鍵字搜尋、造型篩選、排序（最新／最舊／播放最多）、**優先插播**、**單獨刪除**、**重置全部留言**（原生 `<dialog>` 雙重確認）、**補入示範留言**。
- **QR Code 工具**：一鍵複製 `/submit` 連結與下載高解析 PNG QR Code。

## 技術架構

- **後端與代管**：Cloudflare Workers (TypeScript)、Workers Static Assets
- **資料庫**：Cloudflare D1 (SQLite)
- **前端**：原生 HTML / CSS / ES Modules、HTML5 Canvas 60fps 動畫引擎、Web Audio API
- **QR Code**：自託管 `qrcode-generator`（無外部 CDN 依賴）
- **無障礙與現代網頁標準**：遵循 Modern Web Guidance，使用原生 `<dialog>`、容器查詢響應式表格（`@container`）、`:user-invalid` 表單驗證與 `popover="manual"` 通知

## 目錄結構

```text
.
├── migrations/
│   └── 0001_init.sql              # D1 資料庫結構（messages 表與索引）
├── public/
│   ├── index.html                 # 大螢幕播放舞台 (/)
│   ├── submit.html                # 掃碼留言頁 (/submit)
│   ├── admin.html                 # 後台管理頁 (/admin)
│   ├── css/                       # 共用與各頁樣式
│   └── js/
│       ├── effects.js             # 6 種 Canvas 文字動畫引擎與清晰度優化
│       ├── stage.js               # 舞台輪播、輪詢、插播佇列與 HUD 控制
│       ├── submit.js              # 留言表單與即時預覽邏輯
│       ├── admin.js               # 後台統計、篩選、插播與刪除重置
│       ├── qr.js                  # SVG / Canvas PNG QR Code 工具
│       ├── sound.js               # Web Audio 音效合成器
│       ├── ui.js                  # Dialog、Toast 與 ARIA 驗證輔助
│       ├── constants.js           # 造型與色彩設定常數
│       └── vendor/                # 自託管 qrcode-generator
├── src/
│   └── index.ts                   # Cloudflare Worker API 路由與驗證邏輯
├── wrangler.jsonc                 # Cloudflare Workers / D1 / Assets 設定
├── tsconfig.json
└── package.json
```

## 本機開發

### 1. 安裝依賴

```bash
npm install
```

### 2. 設定本機環境變數

在專案根目錄建立 `.dev.vars`（已列入 `.gitignore`，切勿提交至版本控制）：

```env
ADMIN_PASSWORD=your-local-admin-password
```

### 3. 初始化本機 D1 並啟動開發伺服器

```bash
npm run types
npm run db:migrate:local
npm run dev
```

啟動後可於本機瀏覽器開啟：
- 舞台：`http://127.0.0.1:8787/`
- 留言：`http://127.0.0.1:8787/submit`
- 後台：`http://127.0.0.1:8787/admin`

### 4. 型別檢查

```bash
npm run typecheck
```

## 部署至 Cloudflare Workers

1. **登入 Cloudflare**（若尚未登入）：
   ```bash
   npx wrangler login
   ```
2. **建立 D1 資料庫**（並將回傳的 `database_id` 填入 `wrangler.jsonc`）：
   ```bash
   npx wrangler d1 create starlight-wall-db
   ```
3. **套用遠端資料庫遷移**：
   ```bash
   npm run db:migrate:remote
   ```
4. **部署 Worker 與靜態資產**：
   ```bash
   npm run deploy
   ```
5. **設定後台管理密碼 Secret**（部署完成後立即生效）：
   ```bash
   npx wrangler secret put ADMIN_PASSWORD
   ```

> ⚠️ **安全提醒**：請勿將任何管理密碼、API Token 或 `.dev.vars` 提交到 Git 儲存庫。

## License

MIT
