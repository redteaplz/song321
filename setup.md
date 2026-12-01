# 🚀 Song321 環境設定與部署指南（GitHub Pages + Firebase Spark 免費版）

本文件說明如何從零完成 **Firebase（免費 Spark 方案）** 與 **GitHub Pages** 的設定與上線流程。

---

## 1. 建立與設定 Firebase 專案（免綁卡）

1. 前往 [Firebase Console](https://console.firebase.google.com/)，點擊「新增專案」建立新專案（維持預設的 **Spark 免費方案** 即可）。
2. **新增 Web 應用程式**：
   - 在專案總覽點擊 `</>`（Web）圖示，輸入應用程式名稱（例如 `song321`）並註冊。
   - 記下畫面提供的 `firebaseConfig` 參數（`apiKey`、`authDomain`、`projectId`、`storageBucket`、`messagingSenderId`、`appId`），稍後會填入環境變數。
3. **開啟 Firestore Database**：
   - 左側選單 -> **Build -> Firestore Database** -> 點擊「建立資料庫」。
   - 選擇離台灣較近的區域（例如 `asia-east1 (Taiwan)`），以正式環境或測試模式建立皆可。
   - 切到 **規則（Rules）** 分頁，將專案根目錄的 `firestore.rules` 貼上，並把裡面的 `"you@example.com"` 改成你自己的管理員 Google Email，然後點擊 **發布（Publish）**。
4. **開啟 Authentication（Google 登入）**：
   - 左側選單 -> **Build -> Authentication** -> 點擊「開始使用」。
   - 在 **Sign-in method** 啟用 **Google** 登入提供者並儲存。
   - 切到 **Settings -> Authorized domains（已授權的網域）**，新增你的 GitHub Pages 網域（例如 `redteaplz.github.io`）。

---

## 2. 本地開發環境設定

1. 安裝相依套件：
   ```bash
   npm install
   ```
2. 複製 `.env.example` 為 `.env.local`：
   ```bash
   cp .env.example .env.local
   ```
3. 編輯 `.env.local`，填入步驟 1 取得的 Firebase 設定：
   ```env
   NEXT_PUBLIC_FIREBASE_API_KEY="your-api-key"
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="your-project.firebaseapp.com"
   NEXT_PUBLIC_FIREBASE_PROJECT_ID="your-project-id"
   NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="your-project.firebasestorage.app"
   NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="1234567890"
   NEXT_PUBLIC_FIREBASE_APP_ID="1:1234567890:web:abcdef"
   NEXT_PUBLIC_ADMIN_EMAILS="you@example.com"
   NEXT_PUBLIC_BASE_PATH=""
   ```
4. 啟動本地開發伺服器：
   ```bash
   npm run dev
   ```
   - 遊戲首頁：`http://localhost:3000/`
   - 題庫後台：`http://localhost:3000/admin`

---

## 3. 部署到 GitHub Pages（GitHub Actions 自動化）

本專案已內建 `.github/workflows/deploy.yml`，推送到 `main` 或 `master` 分支時會自動建置並發布。

1. **啟用 GitHub Pages**：
   - 進入 GitHub Repository -> **Settings -> Pages**。
   - 在 **Build and deployment -> Source** 選擇 **GitHub Actions**。
2. **設定 GitHub Actions Secrets**：
   - 進入 **Settings -> Secrets and variables -> Actions** -> 點擊 **New repository secret**，依序新增以下 7 個 Secrets：
     - `NEXT_PUBLIC_FIREBASE_API_KEY`
     - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
     - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
     - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
     - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
     - `NEXT_PUBLIC_FIREBASE_APP_ID`
     - `NEXT_PUBLIC_ADMIN_EMAILS`
   > `NEXT_PUBLIC_BASE_PATH` 會由 workflow 自動設為 `/<repository-name>`，無需手動設定。
3. **觸發部署**：
   - Push 程式碼到 `master` / `main`，或到 **Actions -> Deploy to GitHub Pages** 手動點擊 **Run workflow**。
   - 完成後即可透過 `https://<你的帳號>.github.io/<repository-name>/` 訪問。

---

## 4. 建立首批題庫與開始遊玩

1. 前往 `/admin` 頁面，點擊 **使用 Google 登入管理員**。
2. 輸入關鍵字搜尋 iTunes 歌曲，先試聽 30 秒片段，若出現黃色「精選輯／重製版警示」請手動校對原始發行年份。
3. 視需要填寫歌名／歌手別名（以逗號分隔），點擊 **入庫**。
4. 回到首頁 `/` 即可開始猜歌挑戰！
