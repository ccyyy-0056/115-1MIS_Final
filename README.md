# CampusBuy · V0.2

CampusBuy 是國立政治大學的校園午餐代買平台（MIS 期末專案）。同一個帳號可切換兩種身分：

- **Helper（代買者）**：選一家政大周邊店家發起代買團，設定收單截止、取餐地點與接單上限，再替大家購餐。
- **Buyer（購餐者）**：瀏覽開放中的代買團，加入並填寫餐點，到約定地點取餐。

平台不處理金流，以「愛心」維持交易信用：Buyer 加入代買團時預扣愛心，完成取餐驗證後扣除，取消則退回；Helper 累計完成代買訂單可獲得愛心報酬。交易出問題時可回報異常，由管理者結案。

## 快速看 Demo（不需要 Supabase）

Google OAuth 設定期間，組員可以用本機 Demo 繼續開發 Buyer、Helper 和管理功能。啟動 Demo 無須建立 `.env.local`。

```sh
npm install
npm run demo
```

也可以在專案根目錄直接雙擊啟動器，兩者都會進入**本機 Demo 模式**：

- Windows：`start-campusbuy.cmd`（執行 `npm install` 後啟動 Demo）
- macOS：`start-campusbuy.command`（執行 `npm ci` 後啟動 Demo）

Windows PowerShell 若無法執行 `npm`，可改用 `npm.cmd run demo`。啟動指令使用 Node.js 直接載入 Vite 設定，快取存於目前使用者的系統暫存目錄，避免共用專案目錄的 `.vite-temp`／`.vite` 寫入權限問題。更新啟動設定後，請先在舊終端機按 Ctrl+C，再重新執行指令。

Demo 模式的資料存在瀏覽器 localStorage。登入頁可一鍵選擇示範帳號，密碼皆為 `demo1234`：

| 帳號 | 身分 |
|---|---|
| 王小明 `helper@demo.tw` | 示範 Helper |
| 林小華 `buyer@demo.tw`、陳小美 `buyer2@demo.tw` | 示範 Buyer |
| 系統管理者 `admin@demo.tw` | 處理異常訂單、管理店家 |
| 首次登入的同學 `new@demo.tw` | 展示首次登入的「完成個人資料」頁（重設 Demo 資料後可再次展示） |

開**兩個瀏覽器視窗**分別登入 Helper 與 Buyer，就能模擬兩台手機的完整流程。Helper 管理頁的「Demo：模擬時間經過」可快轉到收單截止或取餐逾時。帳號頁最下方可「重置 Demo 資料」。

## 目前功能

| 模組 | 功能 | 主要檔案 |
|---|---|---|
| 登入與帳號 | 政大 Google OAuth、後端學生功能存取限制、Session 恢復、登出、首次登入填寫個人資料、個人資料讀寫、Buyer／Helper 角色選擇。Demo 模式提供示範帳號。 | `src/features/auth/`、`src/features/account/` |
| Helper | 發起代買團、我的代買團、代買團管理（停止接單、開始購餐、餐點備妥、取消）、輸入取餐驗證碼 | `src/features/helper/` |
| Buyer | 瀏覽與加入代買團、填寫餐點、截止前修改或取消、我的訂單 | `src/features/buyer/` |
| 聊天室 | 每個代買團一個聊天室，狀態變更會發系統訊息 | `src/features/chat/ChatPage.jsx` |
| 愛心／驗證／異常 | 愛心紀錄、取餐驗證碼、回報交易問題、管理者處理異常訂單 | `src/features/points/` |
| 地圖與店家 | Leaflet 店家地圖、管理者新增／編輯／停用店家、Helper 開團選店 | `src/features/map/` |
| 通知設定 | 依帳號保存訂單、聊天室、愛心等通知偏好（存在瀏覽器，尚未串接推播） | `src/features/account/NotificationSettingsPage.jsx` |
| 多語系 | 繁體中文、English、한국어、日本語 | `src/lib/i18n.js` |

### 狀態流程

- 代買團：開放接單 → 停止接單 → 購餐中 → 待取餐 → 已結束（途中可取消）
- 訂單：已加入 → 購餐中 → 待取餐 → 已完成；回報問題後為「異常待處理」，由管理者結案

### 愛心規則

預設值存在 `public.system_settings`，管理者可調整。

| 規則 | 預設 |
|---|---|
| 新帳號初始愛心 | 5 |
| Buyer 每筆訂單預扣 | 1（取消或代買團取消時退回，取餐驗證成功後扣除） |
| Helper 報酬 | 每累計完成 3 筆代買訂單獲得 1 顆 |
| 每團接單上限的最大值 | 5 筆 |
| 每筆訂單餐點總份數上限 | 2 份 |
| 取餐逾時 | 超過約定取餐時間 60 分鐘進入異常 |
| 驗證碼 | 連續錯誤 5 次鎖定 10 分鐘 |

回報交易問題後，該筆訂單的愛心暫時凍結，等待管理者決定退回或扣除。

## 架構

React 19 和 Vite 8 負責前端，React Router 負責頁面切換。後端使用 Supabase：PostgreSQL 的 RLS 與欄位權限負責安全限制，交易動作集中在 RPC，聊天室與店家名單透過 Realtime 更新，截止與逾時由 pg_cron 自動處理。

前端只透過 `src/services/api/` 存取資料。`supabaseBackend.js` 是正式後端，`demoBackend.js` 是瀏覽器內的 Demo 後端，兩者介面相同；`npm run demo` 使用 Demo，`npm run dev` 使用 Supabase。

| 目錄 | 用途 |
|---|---|
| `public/` | 本機靜態素材，例如午餐主視覺 |
| `src/components/`、`src/layouts/` | 品牌、共用介面、表單提示、頁面版型及底部導覽 |
| `src/routes/` | 訪客與受保護路由 |
| `src/features/` | 各功能模組（見上方「目前功能」） |
| `src/lib/` | 格式化、狀態標籤、多語系 |
| `src/services/api/` | 資料存取入口、Supabase／Demo 兩套後端、示範資料 |
| `src/services/supabase/` | 讀取環境變數並建立 Supabase Client |
| `src/styles/` | 品牌色、字體、圓角及響應式版型 |
| `supabase/migrations/` | 資料表、RLS、RPC 與排程 SQL |

## 使用 Supabase（正式模式）

### 1. 組員本機設定

1. 安裝 Git 與 Node.js 22.12 以上（建議 22 或 24 LTS，含 npm），再 clone 團隊 Repository。
2. 複製專案根目錄的 `.env.example`，命名為 `.env.local`，填入管理者提供的 Project URL 和 Publishable Key（以 `sb_publishable_` 開頭）：

   ```dotenv
   VITE_SUPABASE_URL=https://你的專案識別碼.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=你的PublishableKey
   ```

   Git 會忽略 `.env.local`。前端只使用 Publishable Key；Secret Key、Service Role Key、資料庫密碼及測試帳號密碼都不要放進專案。
3. 執行 `npm start`（等同 `npm install` 後 `npm run dev -- --open`），或分開執行 `npm ci` 和 `npm run dev`。預設網址為 [http://localhost:5173](http://localhost:5173)，停止時在終端機按 Ctrl+C。注意：雙擊啟動器進入的是 Demo 模式，不會連到 Supabase。
4. 完成下方 Google OAuth 設定，再用政大 Google Workspace 帳號登入。

正式建置及本機預覽：

```sh
npm run build
npm run preview
```

輸出位於 `dist/`。`npm run build:demo` 可建置 Demo 版本。

### 2. 管理者套用 migration

在 Supabase **SQL Editor** 依序執行，每份只執行一次：

| 順序 | 檔案 | 內容 |
|---|---|---|
| 1 | `20261209000100_create_profiles.sql` | 個人資料表、RLS、新增使用者 trigger（V0.1） |
| 2 | `20261210000100_campusbuy_v02_schema.sql` | 代買團、訂單、愛心、聊天室等資料表，RLS、系統設定、示範餐廳與取餐地點、Realtime |
| 3 | `20261210000200_campusbuy_v02_functions.sql` | 交易 RPC（開團、加入、取消、驗證、異常結案…）與排程 |
| 4 | `20261210000300_replace_restaurants.sql` | 以 6 家政大周邊真實店家取代示範店家 |
| 5 | `20261210000400_admin_restaurants.sql` | 管理者新增／編輯／啟停用店家的 RPC、權限及 Realtime |
| 6 | `20261213000100_add_helper_heart_rewards.sql` | Helper 愛心報酬（每完成 3 筆獲得 1 顆），更新結算與驗證 RPC |
| 7 | `20261213000200_remove_helper_buyer_cooldown.sql` | 移除早期版本留下的同一 Helper／Buyer 報酬冷卻限制，並重建報酬 RPC；全新專案照樣執行即可 |
| 8 | `20261215000100_restaurant_names_single_session.sql` | 店家多語名稱與單一裝置登入登記 |
| 9 | `20261215000200_require_nccu_signup_email.sql` | 限制新註冊帳號使用 `@g.nccu.edu.tw` 的 Auth Hook |
| 10 | `20261215000300_require_nccu_google_oauth.sql` | Google ID Token 資格驗證、個人資料建立限制、RLS 與 RPC 存取限制 |
| 11 | `20261216000100_add_run_menus.sql` | Helper 開團菜單（餐點與價格）、Buyer 從菜單下單、沿用歷史餐點。請先套用，再部署對應的前端 |

已套用過前面幾份的專案，只要從尚未執行的那份接著跑。已套用的 migration 保留作為版本紀錄，不要修改；結構變更請新增時間戳 migration。

第一次執行第 1 份前，先在 **Database → Table Editor** 確認 `public` schema 還沒有 `profiles`，遇到同名表會中止交易。套用第 10 份後，新使用者完成 Google OAuth 並登記工作階段時，才會建立個人資料和初始化愛心。

### 3. 排程與管理者

截止與逾時的自動處理需要 pg_cron：先在 Dashboard → Integrations 啟用 **Cron (pg_cron)**，再執行第 3 份 migration。若已執行過，可補跑：

```sql
select cron.schedule('campusbuy-expire-runs', '* * * * *', 'select public.expire_runs()');
```

指定管理者：

```sql
insert into public.app_admins (user_id) values ('<管理者的 auth user id>');
```

### 4. 啟用政大 Google OAuth

1. 在 **SQL Editor** 套用第 10 份 [Google OAuth migration](supabase/migrations/20261215000300_require_nccu_google_oauth.sql)。已套用第 9 份的專案從這裡開始。在 **Authentication → Hooks** 確認 **Before User Created** 已啟用，類型為 **Postgres Function**，指向 `public.campusbuy_require_nccu_signup_email`。第 10 份會更新這個既有函式。 [Supabase Auth Hook 文件](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook)
2. 在 **Google Auth Platform → Audience** 設定測試對象。如果使用 **External / Testing**，將要登入的政大信箱加入 **Test users**。在 **Data Access** 使用 `openid`、`email` 和 `profile` 的基本登入權限。 [Google Auth Platform](https://console.cloud.google.com/auth/overview) · [Supabase Google 登入文件](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
3. 在 **Google Auth Platform → Clients** 建立 **Web application**。將本機網站來源 `http://localhost:5173` 加到 **Authorized JavaScript origins**。在 **Authorized redirect URIs** 加入 Supabase **Google provider** 頁面顯示的 Callback URL，格式為 `https://<project-ref>.supabase.co/auth/v1/callback`。
4. 在 Supabase **Authentication → Sign In / Providers → Google** 啟用 Google，將 Google OAuth 的 **Client ID** 和 **Client Secret** 貼到 Dashboard。Google 是唯一啟用的登入 provider，請關閉 **Email**、**Phone** 和其他社群登入。也請關閉匿名登入與手動帳號連結，並開啟 **Allow new users to sign up** 讓合格帳號首次登入時能建立帳號。 [Supabase Auth 設定](https://supabase.com/docs/guides/auth/general-configuration)
5. 在 Supabase **Authentication → URL Configuration** 將 `http://localhost:5173/auth/callback` 加入 **Redirect URLs**。如果 Vite 使用不同連接埠，兩邊的本機設定要一起更新。日後部署到 GitHub Pages 時，把 `https://<帳號>.github.io/<repo 名稱>/auth/callback` 也加入 Supabase 的 Redirect URLs，並在 Google 的 Authorized JavaScript origins 加上 `https://<帳號>.github.io`。 [Supabase Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)

第 10 份 migration 套用後，連到該 Supabase 專案的舊版密碼登入工作階段會失去學生功能存取權。若 GitHub Pages 仍在跑舊版，請用目前的本機版本測試 Google 登入。

Google OAuth 由 Supabase 驗證 Google ID Token。資料庫從 Auth 維護的 `auth.identities.identity_data` 檢查 `email_verified` 為布林值 `true`、信箱網域完整符合 `g.nccu.edu.tw`，以及從 Google ID Token 保存到 `custom_claims.hd` 的值恰為 `g.nccu.edu.tw`。登入提示中的 `hd` 只用來協助選擇帳號。個人資料和初始愛心由通過驗證的 Google 工作階段建立。RLS 保護資料表與 Realtime 讀取，交易 RPC 也會驗證工作階段。 [Google ID Token 驗證](https://developers.google.com/identity/openid-connect/openid-connect#validatinganidtoken)

既有資料會保留。舊測試帳號必須以同一個合格政大信箱的 Google 帳號登入，才能繼續使用原有資料。原管理者若使用其他網域，請依第 3 節為合格政大帳號的 Auth user ID 設定管理者權限。

### 5. 驗證連線

1. 開啟登入頁，確認沒有 `.env.local` 設定提示。
2. 用政大 Google Workspace 帳號登入，確認進入角色選擇，且首次登入後有個人資料與初始愛心。用一般 Gmail 再試一次，確認登入遭拒且沒有建立個人資料。Google 測試模式下，兩個測試信箱都應先加入 Test users。
3. 在帳號頁編輯並儲存姓名、系所、年級，重新整理後確認資料保留。
4. 用兩個瀏覽器分別登入兩個帳號，一個開團、一個加入，確認聊天室、訂單狀態與愛心紀錄同步更新。

## 部署到 GitHub Pages（Supabase 模式）

推送到 `main` 後，`.github/workflows/deploy.yml` 會自動建置並發布到 `https://<帳號>.github.io/<repo 名稱>/`。第一次需要 repo 管理者設定：

1. repo 設為 **Public**（免費方案的 Pages 需要公開 repo）。
2. **Settings → Pages → Build and deployment → Source** 選 **GitHub Actions**。
3. **Settings → Secrets and variables → Actions → Variables** 新增 `VITE_SUPABASE_URL` 與 `VITE_SUPABASE_PUBLISHABLE_KEY`（與 `.env.local` 相同；只放 Publishable Key，不要放 Secret Key）。
4. 到 **Actions** 分頁確認「Deploy to GitHub Pages」成功；之後也可在該頁按 **Run workflow** 手動重新部署。

網站位於子路徑，`vite.config.js` 以部署流程提供的 `BASE_PATH` 設定 `base`，路由使用相同的 `basename`；流程另外複製 `404.html`，讓 `/buyer` 等頁面重新整理時仍能開啟。本機開發不受影響。

## 店家管理

店家日常維護直接透過地圖與表單完成，不需要匯入 Excel。

1. 使用管理者帳號登入，在「帳號」進入「店家管理（管理者）」，網址為 `/account/restaurants`。
2. 按「新增店家」，在 Leaflet 地圖點選店家位置，或輸入已確認的經緯度。底圖標示不是可直接匯入的店家資料，請核對店名與完整地址。
3. 按「儲存店家」。Helper 在「發起代買團」即可選取已啟用的店家，並帶入店名與地址。
4. 點橘點或名單的「編輯／定位」可修改店家。停用的店家不再提供開團，既有訂單資料仍保留，可隨時重新啟用。

Demo 的店家變更存在瀏覽器 localStorage，重置 Demo 會恢復初始名單。Supabase 的變更存在 `public.restaurants`，需要第 5 份 migration，且帳號已列入 `public.app_admins`。

### 初始店家（政大周邊）

店名與完整地址依 `CampusBuy restaurant list.xlsx` 的「工作表1」A2:C7；經緯度取自同檔 B2:B7 的 Google Maps 店家定位（`!3d`／`!4d`，非地圖視窗中心）。分類僅供搜尋，不代表完整菜單。

| 店家 | 地圖連結 |
|---|---|
| 雞肉本家 | [Google Maps](https://maps.app.goo.gl/jbA1totHp3QeRK1u5) |
| 滇味廚房 | [Google Maps](https://maps.app.goo.gl/FvkB7GuR8x1wvaSM9) |
| 喜記港式燒臘 | [Google Maps](https://maps.app.goo.gl/Pty4CUuouVtWgQWH6) |
| 樂坡BonBox | [Google Maps](https://maps.app.goo.gl/BEsxECfLrhLLjZU67) |
| 珍妹麵店 | [Google Maps](https://maps.app.goo.gl/dsVtYzt3TEt2gQtv8) |
| 食鼎鵝肉 | [Google Maps](https://maps.app.goo.gl/HDsVaS31ryFXKKCTA) |

第 4 份 migration 只停用原始示範店，不刪除舊訂單，也不修改自行新增的店家。完成初始匯入後請用「店家管理」維護，不要重跑第 4 份，以免覆蓋後續修改。舊 Demo 儲存資料會自動補上這 6 家店，不必重置。

## 尚未完成

- 通知設定只保存偏好，尚未串接推播服務。
- 不處理真實金流，交易信用只以愛心表示。

## 團隊協作

1. 從最新的 `main` 建立開發分支，例如 `git switch -c feature/buyer-orders`。
2. 修改對應模組後執行 `npm run build`，並用 Demo 與測試帳號確認受影響的流程。
3. 將原始碼及 `package-lock.json` 一起 commit，開 Pull Request 請組員審查。
4. 資料庫結構變更使用新的時間戳 migration，先在測試專案驗證，再由管理者依順序套用，並更新上方的 migration 表格。

### macOS 啟動器的執行權限

新增或替換 `start-campusbuy.command` 時，先執行下方指令讓 Git 記錄可執行權限，輸出開頭應為 `100755`：

```sh
git add --chmod=+x -- start-campusbuy.command
git ls-files --stage -- start-campusbuy.command
```

已 clone 舊版本的組員可在專案根目錄執行 `chmod +x start-campusbuy.command`。
