# 🎵 猜歌遊戲 Web App — 系統架構設計文檔 (v1.0)

## 1. 系統總覽與核心架構

系統明確拆分為兩條獨立的資料流，以避免觸發 iTunes API 的頻率限制（Rate Limit）與 CORS 問題：

1. **後台題庫建置流（Admin Pipeline）**：管理員透過後端代理查詢 iTunes API，試聽並**人工校對正確年份**後存入自有資料庫。
2. **玩家遊戲對戰流（Gameplay Flow）**：玩家全程僅與自有後端互動，音檔由前端原生 `<audio>` 直接串流 Apple CDN，並由後端統一驗證與計分。

```mermaid
graph TD
    subgraph AdminFlow["後台題庫建置流 (Admin)"]
        A[管理員後台 UI] -->|1. 搜尋關鍵字| B[後端 Admin API]
        B -->|2. Server-side Fetch country=TW| C[(iTunes Search API)]
        C -->|3. 回傳 Metadata & 30s 試聽| B
        B -->|4. 過濾精選輯標記| A
        A -->|5. 試聽/校對年份/填別名並入庫| B
        B -->|6. 寫入題庫| DB[(PostgreSQL 資料庫)]
    end

    subgraph GameFlow["玩家遊戲流 (Gameplay)"]
        P[玩家前端 Web App] -->|1. 開局 / 請求題目| API[後端 Game API]
        API -->|2. 隨機抽題並建立 Session| DB
        API -->|3. 僅回傳 roundId & previewUrl| P
        P -->|4. 原生 Audio 串流播放 & 覆寫 MediaSession| CDN[Apple 音檔 CDN .m4a]
        P -->|5. 送出 歌名/歌手/年份| API
        API -->|6. 模糊比對 & 計算得分| DB
        API -->|7. 回傳得分、正解、封面與 Apple Music 連結| P
    end
```

---

## 2. 推薦技術棧 (Recommended Tech Stack)

以「開發效率最高、部署最簡便、未來易於擴充」為目標：

| 層級 | 推薦技術 | 選用理由 |
| :--- | :--- | :--- |
| **前端框架** | **Next.js (App Router) + TypeScript** | 支援全端開發、內建 API Routes、型別安全 |
| **樣式與 UI** | **Tailwind CSS + shadcn/ui** | 快速打造搜尋自動補全（Combobox）、滑桿（Slider）與響應式介面 |
| **前端狀態管理** | **Zustand** | 輕量管理遊戲狀態機、音訊播放狀態與計時器 |
| **後端與 ORM** | **Next.js Route Handlers + Prisma ORM** | 前後端共用 TypeScript 型別定義，大幅降低串接錯誤 |
| **資料庫** | **PostgreSQL (Supabase 或 Neon)** | 支援關聯查詢、陣列型別 (`TEXT[]`) 與全文檢索 |
| **中文處理** | **opencc-js** | 處理作答時的繁體／簡體中文自動轉換 |

---

## 3. 資料庫設計 (Database Schema)

設計三大核心資料表，確保題庫可維護、遊戲過程防作弊且有完整紀錄：

### 3.1 `songs`（歌曲題庫表）

| 欄位名稱 | 型別 | 說明 |
| :--- | :--- | :--- |
| `id` | `UUID` (PK) | 系統內部歌曲 ID |
| `itunes_track_id` | `BIGINT` (Unique) | iTunes 原始歌曲 ID（防重複入庫、供未來排程刷新連結用） |
| `title` | `VARCHAR` | 標準歌曲名稱（例如：`七里香`） |
| `title_aliases` | `TEXT[]` | 歌名別名陣列（例如：`["Common Jasmine Orange"]`） |
| `artist_name` | `VARCHAR` | 標準歌手名稱（例如：`周杰倫`） |
| `artist_aliases` | `TEXT[]` | 歌手別名陣列（例如：`["Jay Chou", "杰倫"]`） |
| `release_year` | `INT` | **【已校對】歌曲實際發行年份**（判分依據） |
| `album_name` | `VARCHAR` | 專輯名稱（供揭曉畫面顯示） |
| `preview_url` | `TEXT` | iTunes 30 秒 `.m4a` 音檔網址 |
| `artwork_url` | `TEXT` | 專輯封面圖網址（**僅在揭曉答案後回傳前端**） |
| `track_view_url` | `TEXT` | Apple Music 官方頁面網址（供揭曉頁導流與合規使用） |
| `genre` | `VARCHAR` | 曲風分類（例如：`華語流行`、`K-POP`、`西洋`、`日語`） |
| `difficulty` | `INT` | 難度分級 (`1`: 簡單, `2`: 中等, `3`: 困難) |
| `is_active` | `BOOLEAN` | 是否啟用出題（連結失效或下架時設為 `false`） |
| `created_at` | `TIMESTAMP` | 建立時間 |

### 3.2 `game_sessions`（遊戲場次表）

| 欄位名稱 | 型別 | 說明 |
| :--- | :--- | :--- |
| `id` | `UUID` (PK) | 遊戲場次 ID |
| `player_name` | `VARCHAR` | 玩家暱稱（匿名遊玩或登入會員皆可） |
| `config` | `JSONB` | 本局設定（如：`{ "totalRounds": 10, "genre": "華語流行" }`） |
| `current_round` | `INT` | 目前進行到第幾題（從 1 開始） |
| `total_score` | `INT` | 目前累計總分 |
| `status` | `ENUM` | `IN_PROGRESS` \| `COMPLETED` |
| `created_at` | `TIMESTAMP` | 開局時間 |

### 3.3 `game_rounds`（單題作答紀錄表）

| 欄位名稱 | 型別 | 說明 |
| :--- | :--- | :--- |
| `id` | `UUID` (PK) | 單題回合 ID |
| `session_id` | `UUID` (FK) | 關聯 `game_sessions.id` |
| `song_id` | `UUID` (FK) | 關聯 `songs.id` |
| `round_number` | `INT` | 題號 (`1` ~ `N`) |
| `guess_title` | `VARCHAR` | 玩家猜的歌名 |
| `guess_artist` | `VARCHAR` | 玩家猜的歌手 |
| `guess_year` | `INT` | 玩家猜的年份 |
| `score_breakdown` | `JSONB` | 各項得分明細 `{ "title": 100, "artist": 100, "year": 70 }` |
| `answered_at` | `TIMESTAMP` | 作答時間（`NULL` 代表尚未作答，防重複送出刷分） |

---

## 4. 核心模組設計

### 4.1 模組一：後台題庫建置系統（整合 iTunes Search API）

為解決 iTunes API 的 **Rate Limit (20 req/min)**、**CORS** 與 **精選輯年份錯誤**三大痛點，建庫流程設計如下：

1. **後端代理搜尋**：
   - 後台輸入關鍵字（如「周杰倫 稻香」），呼叫自有後端 `GET /api/admin/itunes/search?term=...`。
   - 後端請求：`https://itunes.apple.com/search?term={term}&country=TW&media=music&entity=song&limit=20`。
   - 後端在回傳給後台介面之前，自動執行**「精選輯警示標記」**：若 `collectionName`（專輯名）包含 `精選`、`Greatest Hits`、`Best`、`Live`、`Remastered`、`合輯`，加上 `isCompilationWarning: true` 標籤提醒管理員注意年份。
2. **人工審核與入庫介面（Admin UI）**：
   - 列表直接內嵌試聽按鈕，讓管理員先聽 30 秒片段，**淘汰純間奏或音質不佳的曲目**。
   - 顯示「iTunes 原始年份」與可編輯的「正確發行年份」欄位（若觸發警示則以黃框高亮提示修正）。
   - 提供「歌名別名」與「歌手別名」標籤輸入框，確認無誤後一鍵存入 `songs` 表。
3. **排程健康檢查（Cron Job）**：
   - 每週執行一次背景腳本，從資料庫取出 `itunes_track_id`，批次呼叫 `https://itunes.apple.com/lookup?id=id1,id2,...&country=TW`（單次最多可帶多個 ID，極省配額），自動更新失效的 `preview_url`。

---

### 4.2 模組二：後端 RESTful API 規格設計

#### A. 後台管理 API（需加上 Admin 權限驗證）
- `GET /api/admin/itunes/search?term={keyword}`：代理搜尋 iTunes API 並附加精選輯警示。
- `POST /api/admin/songs`：新增校對後的歌曲至題庫。
- `GET /api/admin/songs` / `PATCH /api/admin/songs/:id` / `DELETE /api/admin/songs/:id`：題庫清單管理與修改。

#### B. 遊戲核心 API

**1. 取得自動補全字典（供前端輸入框使用）**
- **Endpoint**: `GET /api/game/options`
- **說明**：回傳所有啟用歌曲的「去重歌名清單」與「去重歌手清單」（可搭配 HTTP `Cache-Control` 快取）。只給清單不給關聯，確保不洩漏答案。

```json
{
  "titles": ["七里香", "稻香", "晴天", "倔強"],
  "artists": ["周杰倫", "五月天", "蔡依林"]
}
```

**2. 建立新遊戲場次**
- **Endpoint**: `POST /api/game/sessions`
- **Request**：

```json
{
  "playerName": "音樂達人",
  "totalRounds": 10,
  "genre": "ALL"
}
```

- **後端邏輯**：從 `songs` 隨機抽出 10 首不重複歌曲 -> 寫入 `game_sessions` 與 10 筆 `game_rounds` -> 回傳 `sessionId` 與第 1 題的「去敏感化」題目資料。
- **Response**（⚠️ 嚴禁包含歌名、歌手、年份、封面圖）：

```json
{
  "sessionId": "sess_8f9a2b",
  "totalRounds": 10,
  "currentRound": {
    "roundId": "rnd_101",
    "roundNumber": 1,
    "previewUrl": "https://audio-ssl.itunes.apple.com/itunes-assets/.../mzaf_xxxx.m4a"
  }
}
```

**3. 提交單題答案與計分**
- **Endpoint**: `POST /api/game/sessions/:sessionId/guess`
- **Request**：

```json
{
  "roundId": "rnd_101",
  "guessTitle": "七里香",
  "guessArtist": "Jay Chou",
  "guessYear": 2005
}
```

- **後端邏輯**：檢查 `answered_at` 必須為 `NULL` -> 執行比對與計分 -> 更新 `game_rounds` 與 `game_sessions.total_score` -> 回傳解答與下一題資訊。
- **Response**：

```json
{
  "result": {
    "titleCorrect": true,
    "artistCorrect": true,
    "yearDiff": 1,
    "scores": {
      "title": 100,
      "artist": 100,
      "year": 70,
      "roundTotal": 270
    }
  },
  "answer": {
    "title": "七里香",
    "artistName": "周杰倫",
    "releaseYear": 2004,
    "albumName": "七里香",
    "artworkUrl": "https://is1-ssl.mzstatic.com/.../600x600bb.jpg",
    "trackViewUrl": "https://music.apple.com/tw/album/..."
  },
  "totalScore": 270,
  "isGameFinished": false,
  "nextRound": {
    "roundId": "rnd_102",
    "roundNumber": 2,
    "previewUrl": "https://audio-ssl.itunes.apple.com/..."
  }
}
```

---

### 4.3 模組三：計分與答案比對演算法

為提升遊玩爽感並降低誤判挫折，後端實作三維度計分邏輯：

1. **文字正規化管線（Normalization Pipeline）**：
   - 玩家輸入與資料庫答案（含別名）皆先經過：`繁簡統一 (opencc-js)` -> `轉小寫` -> `移除空白與全半形標點符號`（如去除括號內的 `(feat. xxx)`）。
2. **歌名判定（滿分 100 分）**：
   - 正規化後與 `title` 或任一 `title_aliases` 完全符合 -> **100 分**。
   - 若字數 >= 4 且編輯距離（Levenshtein Distance）<= 1（容許打錯一個字） -> **100 分**（或標記為容錯答對）。
3. **歌手判定（滿分 100 分）**：
   - 正規化後與 `artist_name` 或任一 `artist_aliases` 符合 -> **100 分**。
4. **年份距離計分（滿分 100 分）**：
   - 誤差 `0 年`（完全命中）：**100 分**
   - 誤差 `±1 年`：**70 分**
   - 誤差 `±2 ~ 3 年`：**40 分**
   - 誤差 `±4 ~ 5 年`：**20 分**
   - 誤差 `> 5 年`：**0 分**

---

### 4.4 模組四：前端架構與音訊控制設計

#### 1. 遊戲狀態機（Game State Machine）

使用 Zustand 嚴格管理畫面轉換，避免音檔與倒數計時不同步：

```text
[IDLE 待機大廳]
    │ (點擊「開始遊戲」-> 順便解鎖瀏覽器 Audio 自動播放權限)
    ▼
[LOADING_AUDIO 載入音檔]
    │ (<audio> 觸發 canplaythrough 事件)
    ▼
[PLAYING 播放與作答中] ◄── 支援 30 秒循環播放 / 進度條 / 網頁內建音量條
    │ (按下「送出答案」或時間到自動送出)
    ▼
[REVEAL 揭曉解答] ◄── 顯示封面、得分動畫、Apple Music 完整版連結（同時背景預載下一題音檔）
    │ (點擊「下一題」)
    ├── (還有下一題) ──► 回到 [PLAYING]
    └── (最後一題)   ──► [SUMMARY 總結算排行榜]
```

#### 2. 系統媒體列「零劇透」防線（Media Session 覆寫）

每當新一題的 `<audio>` 開始播放時，前端強制覆寫 `navigator.mediaSession.metadata`，徹底封鎖手機鎖定畫面與電腦音量視窗洩漏資訊的風險：

```typescript
function lockMediaSession(roundNumber: number, totalRounds: number) {
  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: `第 ${roundNumber} / ${totalRounds} 題 - 猜歌進行中...`,
      artist: '???',
      album: '音樂猜歌挑戰',
      artwork: [
        { src: '/assets/mystery-vinyl.png', sizes: '512x512', type: 'image/png' }
      ],
    });
  }
}
```

#### 3. 友善作答 UI 元件設計

- **歌名 & 歌手欄位**：實作 **Combobox（可自由輸入 + 自動補全下拉選單）**。玩家打「周」就會浮出「周杰倫」供點選，同時仍允許玩家不選下拉直接送出文字（交由後端模糊比對）。
- **年份欄位**：採用 **「年代快選按鈕（90s / 00s / 10s / 20s）+ 滑桿（Slider）+ 數字微調輸入」** 組合，讓手機與電腦操作都非常順手。
- **揭曉頁合規與體驗優化**：答題後展示高解析度專輯封面（將 iTunes 預設的 `100x100bb.jpg` 替換為 `600x600bb.jpg`），並於下方提供「🎧 在 Apple Music 收聽完整版」按鈕連回 `trackViewUrl`。

---

## 5. 安全性與防作弊檢核清單 (Security Checklist)

- [x] **答案不落地前端**：開局與出題 API 絕不回傳 `title`、`artist`、`year`、`artworkUrl` 或 `itunes_track_id`。
- [x] **防重送刷分**：`POST /guess` 必須在資料庫 Transaction 內檢查 `answered_at IS NULL` 才允許寫入分數。
- [x] **音檔網址無劇透**：Apple CDN 的 `previewUrl` 檔名為雜湊亂碼（如 `mzaf_123456.m4a`），不含歌名與歌手。
- [x] **OS 媒體控制列封鎖**：全程透過 `MediaSession API` 覆寫標題與封面。
- [x] **後台路由保護**：`/api/admin/*` 強制驗證管理員 Session / Secret Token，防止外部惡意灌水或耗盡 iTunes Rate Limit。

---

## 6. 分階段開發路線圖 (MVP Roadmap)

- **Phase 1：資料庫與題庫後台（建置 30～50 首種子題庫）**
  - 初始化 Next.js + Prisma + PostgreSQL。
  - 完成 `/api/admin/itunes/search` 與簡易後台管理頁面，實際搜尋並人工校對 30 首經典歌入庫。
- **Phase 2：核心遊戲迴圈（MVP 可玩版）**
  - 完成 `POST /sessions`、`POST /guess` 與計分邏輯。
  - 完成前端播放器、基礎輸入表單、揭曉頁與結算頁。
- **Phase 3：體驗打磨與進階功能**
  - 加入 Combobox 自動補全、年份滑桿、`opencc-js` 繁簡容錯。
  - 加上 `MediaSession` 覆寫、音訊預載（Preloading）、排行榜與不同曲風／年代模式選擇。
