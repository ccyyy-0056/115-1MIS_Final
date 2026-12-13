# CampusBuy · V0.2 Demo

## 快速看 Demo（不需要 Supabase）

```sh
npm install
npm run demo
```

在專案根目錄直接執行啟動器也會進入本機 Demo 模式：

- Windows：雙擊 `start-campusbuy.cmd`
- macOS：雙擊 `start-campusbuy.command`

Windows PowerShell 若無法執行 `npm`，可改用 `npm.cmd run demo`。啟動指令使用 Node.js 直接載入 Vite 設定，快取存於目前使用者的系統暫存目錄，避免共用專案目錄的 `.vite-temp`／`.vite` 寫入權限問題。更新啟動設定後，請先在舊終端機按 Ctrl+C，再重新執行指令。

會開啟瀏覽器並進入**本機 Demo 模式**：資料存在瀏覽器 localStorage，登入頁可一鍵選擇示範帳號（密碼皆為 `demo1234`）。
開**兩個瀏覽器視窗**分別登入「王小明（Helper）」和「林小華（Buyer）」，就能模擬兩台手機的完整流程；「系統管理者」帳號可處理異常訂單。
Helper 管理頁的「Demo：模擬時間經過」可快轉到收單截止或取餐逾時。帳號頁最下方可「重置 Demo 資料」。

## V0.2 套用到 Supabase（管理者）

依序在 SQL Editor 執行（各執行一次）：

1. `supabase/migrations/20261210000100_campusbuy_v02_schema.sql`：資料表、RLS、初始 5 點、示範餐廳與取餐地點、Realtime。
2. `supabase/migrations/20261210000200_campusbuy_v02_functions.sql`：所有交易 RPC（開團、加入、取消、驗證、異常結案…）。
3. `supabase/migrations/20261210000300_replace_restaurants.sql`：以 Excel 的 6 家真實店家取代地圖上的示範店家；已初始化的專案只需補跑這份，不必重跑舊 migration。
4. `supabase/migrations/20261210000400_admin_restaurants.sql`：管理者新增／編輯／啟停用店家的 RPC、權限及 Realtime。

全新專案須先執行 V0.1 的 `supabase/migrations/20261209000100_create_profiles.sql`，再依序執行上述四份。

### 在 Leaflet 地圖管理可選店家

店家日常維護直接透過地圖與表單完成，不需要讀取或匯入 Excel。下方 6 家店僅為初始名單。

1. 使用系統管理者帳號登入，在「帳號」進入「店家管理（管理者）」；網址為 `/account/restaurants`。Demo 可直接選用「系統管理者」示範帳號。
2. 按「新增店家」，縮放／拖曳 Leaflet 地圖並點選店家所在位置。綠點及經緯度欄位會顯示選定位置；也可輸入已確認的經緯度。底圖標示不是可直接匯入的店家資料，請核對店名與完整地址後填寫。
3. 按「儲存店家」。Helper 在「發起代買團」即可選取已啟用的店家，並帶入店名與地址。切回頁面或重新整理可更新名單。
4. 點橘點或名單的「編輯／定位」可修改店家。編輯時點選地圖會調整該店位置；要新增另一家，請先按「新增店家」。停用的店家不再提供新開團選擇，既有訂單資料仍保留，可隨時重新啟用。

Demo 的變更儲存在同一瀏覽器、同一網址的 localStorage，重新整理後保留；重置 Demo 會恢復初始名單。Supabase 的變更儲存在 `public.restaurants`，需先套用第 4 份 migration，且登入帳號已列入 `public.app_admins`。一般帳號無法透過店家管理 RPC 寫入。店家新增／編輯可由 Realtime 更新名單；停用後若未即時消失，重新整理即可，後端仍會阻擋選用停用店家開團。

### 政大周邊真實店家

店名與完整地址依 `CampusBuy restaurant list.xlsx` 的「工作表1」A2:C7；經緯度取自同檔 B2:B7 的 Google Maps 店家定位（`!3d`／`!4d`，非地圖視窗中心）。分類僅供搜尋，不代表完整菜單。

| 店家 | Excel 提供的地圖連結 |
|---|---|
| 雞肉本家 | [Google Maps](https://maps.app.goo.gl/jbA1totHp3QeRK1u5) |
| 滇味廚房 | [Google Maps](https://maps.app.goo.gl/FvkB7GuR8x1wvaSM9) |
| 喜記港式燒臘 | [Google Maps](https://maps.app.goo.gl/Pty4CUuouVtWgQWH6) |
| 樂坡BonBox | [Google Maps](https://maps.app.goo.gl/BEsxECfLrhLLjZU67) |
| 珍妹麵店 | [Google Maps](https://maps.app.goo.gl/dsVtYzt3TEt2gQtv8) |
| 食鼎鵝肉 | [Google Maps](https://maps.app.goo.gl/HDsVaS31ryFXKKCTA) |

舊 Demo 儲存資料會自動補上這 6 家初始店家，不必重置帳號、點數或訂單；後續以管理者儲存的名單為準，舊 Demo 店家只保留供歷史訂單顯示。Supabase 模式由管理者在 SQL Editor 套用第 3 份 migration 後重新整理。這份 migration 只停用原始 8 家示範店，不刪除舊訂單，也不修改其他自行新增的店家；完成初始匯入後，日常維護請使用「店家管理」，避免重跑第 3 份覆蓋初始店家的後續修改。

### 排程與權限

截止與逾時的自動處理：先在 Dashboard → Integrations 啟用 **Cron (pg_cron)** 再執行第 2 份；若已執行過，可補跑
`select cron.schedule('campusbuy-expire-runs', '* * * * *', 'select public.expire_runs()');`。
指定管理者：`insert into public.app_admins (user_id) values ('<管理者的 auth user id>');`

| 模組 | 主要檔案 |
|---|---|
| A 架構／資料庫 | `supabase/migrations/2026121000*`、`src/services/api/`（`supabaseBackend.js`＝正式、`demoBackend.js`＝本機 Demo，兩者介面相同） |
| B 地圖 | `src/features/map/RestaurantMap.jsx`、`src/services/api/seedData.js` |
| C Helper | `src/features/helper/` |
| D Buyer | `src/features/buyer/` |
| E 聊天室 | `src/features/chat/ChatPage.jsx` |
| F 點數／驗證／異常 | `src/features/points/`、SQL 中的 `verify_pickup`、`campusbuy_settle_order`、`resolve_dispute` |

---

# （V0.1 說明）CampusBuy · Functional Prototype V0.1

CampusBuy 是國立政治大學的校園午餐代買原型。Buyer（購餐者）可以從加入代買團與訂單入口開始操作。Helper（代買者）可以從發起代買團與代買團管理入口開始操作。兩者是同一個帳號可切換的操作模式。

## 組員交接

1. 安裝 Git 與 Node.js 22.12 以上（建議使用 22 或 24 LTS，含 npm），再 clone 團隊 Repository。
2. 向管理者拿共用的 Project URL 和 Publishable Key，依下節從 `.env.example` 建立自己的 `.env.local`。一般組員使用團隊的 Supabase 專案，不必開 Supabase Dashboard 帳號或建立新專案。
3. Windows 在檔案總管雙擊 `start-campusbuy.cmd`。macOS 在 Finder 雙擊 `start-campusbuy.command`。啟動器會切到專案目錄、安裝依賴，再啟動 Vite 並開啟瀏覽器。Windows 使用 `npm install`，避免每次啟動都清除 `node_modules`；macOS 使用 `npm ci`。若瀏覽器未開啟，點終端機印出的 Local URL（預設 [http://localhost:5173](http://localhost:5173)）。停止時在終端機按 Ctrl+C。
4. 用管理者預先建立的 **CampusBuy 測試 Email 和密碼**登入。模擬註冊只供展示。管理者需先在共用 Supabase 專案執行一次 migration、關閉公開註冊，並為每位組員建立已確認的測試帳號。

Windows 與 macOS 都可在 VS Code 的專案根目錄執行 `npm start`，效果與雙擊啟動器相同。也可以分開執行 `npm ci` 和 `npm run dev`。

### 第一次提交 macOS 啟動器

提交人先執行下方指令，使 Git 記錄檔案可執行，之後再和其他專案檔一起 commit。驗證指令的輸出開頭應為 `100755`，組員 clone 後即可直接雙擊。

```sh
git add --chmod=+x -- start-campusbuy.command
git ls-files --stage -- start-campusbuy.command
```

若組員已 clone 舊版本，macOS 可在專案根目錄執行 `chmod +x start-campusbuy.command`，再雙擊啟動器。

正式建置及本機預覽指令如下。建置輸出位於 `dist/`。

```sh
npm run build
npm run preview
```

## Supabase 設定

### 1. 本機設定

在 VS Code 複製專案根目錄的 `.env.example`，命名為 `.env.local`。從 Supabase Dashboard 頂端的 **Connect** 取得 Project URL，並從 **Project Settings → API Keys** 取得 **Publishable key**（以 `sb_publishable_` 開頭）。

```dotenv
VITE_SUPABASE_URL=https://你的專案識別碼.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=你的PublishableKey
```

儲存後重新啟動 Vite。Git 會忽略 `.env.local`，團隊共用空白的 `.env.example`。前端使用 Publishable Key。將 Secret Key、Service Role Key、資料庫密碼及測試帳號密碼留在前端專案之外。

### 2. 由管理者初始化個人資料

1. 開啟 Supabase 專案的 **Database → Table Editor**，查看 `public` schema 是否已有 `profiles`。若已有，請先核對欄位與已執行的 migration。這份初始 SQL 預期該表尚未建立，遇到同名表會中止交易。
2. 在 **SQL Editor → New query** 貼上 [完整 migration](supabase/migrations/20261209000100_create_profiles.sql)，按 **Run**。每個 Supabase 專案只執行一次這份初始 migration。
3. 回到 **Database → Table Editor** 開啟 `public.profiles`，確認已啟用 RLS。在 **Authentication → Policies** 的 `public.profiles`（或由表的 RLS 政策按鈕進入）確認 `profiles_select_own` 與 `profiles_update_own`。
4. 登入後若看不到資料，在 SQL Editor 檢查下列查詢。初始化會替既有 Auth 帳號補齊資料列，往後由 Auth 的新增使用者 trigger 建立資料列。查詢預期回傳 `0`。

```sql
select count(*) as users_missing_profiles
from auth.users as u
left join public.profiles as p on p.id = u.id
where p.id is null;
```

資料表以 `auth.users.id` 作為主鍵及外鍵，Email 由 Auth 提供。資料庫只授權登入者讀取自己的資料列，以及修改該列的姓名、系所、年級。更新 trigger 維護 `updated_at`。刪除 Auth 使用者時，外鍵會一併刪除該帳號的個人資料。

### 3. 限制註冊及建立六位組員帳號

1. 在 **Authentication → Sign In / Providers** 關閉 **Allow new users to sign up**，按 **Save changes**。讓 **Email** provider 維持啟用。
2. 前往 **Authentication → Users → Add user → Create new user**。輸入一位組員的 Email 和測試密碼，勾選 **Auto Confirm User**，再按 **Create user**。在使用者詳細資料確認 Email 已驗證，使組員可直接登入。
3. 為六位組員分別建立帳號，透過團隊的私密管道交付各自的密碼。

[Supabase Auth 設定說明](https://supabase.com/docs/guides/auth/general-configuration)

### 4. 驗證連線、登入和資料

1. **Client 初始化**。開啟登入頁，確認沒有 `.env.local` 設定提示。此步驟檢查客戶端設定格式。
2. **Auth 後端連線**。使用管理者建立的帳號登入，確認進入角色選擇；以同一 Email 和錯誤密碼再測一次，確認收到錯誤提示。瀏覽器開發者工具的 Network 可查看 Auth 請求狀態。
3. **資料庫讀寫**。在帳號頁編輯並儲存姓名、系所、年級。進入 Buyer、Helper 查看姓名，再重新整理帳號頁確認資料持久化及 Email 唯讀。管理者可在 Table Editor 核對資料與 `updated_at`。
4. **帳號隔離**。在兩個獨立瀏覽器工作階段分別登入兩個組員帳號，儲存不同姓名，再逐一重新整理。確認兩個帳號都讀到各自的資料，由管理者核對對應的使用者 ID、資料列與 RLS 政策。登出後重開 `/account` 應回到登入頁。

## 技術架構及目錄

React 和 Vite 負責前端，React Router 負責頁面切換及重整恢復。Supabase JavaScript SDK 集中管理 Session、自動更新和登出。安全限制由 Supabase PostgreSQL 的 RLS 及欄位權限執行。

| 目錄 | 用途 |
|---|---|
| `public/` | 本機靜態素材，例如午餐主視覺 |
| `src/components/`、`src/layouts/` | 品牌、共用介面、表單提示、頁面版型及底部導覽 |
| `src/routes/` | 訪客與受保護路由，以及開發中頁面 |
| `src/features/auth/` | 登入、模擬註冊、Session 與角色選擇 |
| `src/features/account/` | 個人資料讀寫、跨頁資料同步、編輯及登出 |
| `src/features/buyer/`、`src/features/helper/` | 購餐者、代買者的首頁與功能入口 |
| `src/services/supabase/` | 讀取環境變數並集中建立 SDK Client |
| `src/styles/` | 品牌色、字體、圓角及響應式版型 |
| `supabase/migrations/` | 個人資料的結構、補建、trigger 和 RLS SQL |

## 目前功能

| 狀態 | 功能 |
|---|---|
| 已串接真實服務 | Email／密碼登入、Session 恢復與更新、登出、個人資料的讀寫與跨頁同步。登入和資料讀寫需先完成上方 Supabase 設定。 |
| 介面可操作 | Buyer／Helper 角色選擇、共用底部導覽、受保護的頁面及刷新後保留路徑。 |
| 展示用 | 獨立模擬註冊頁，驗證欄位後清空表單並顯示完成提示。流程在瀏覽器內完成。 |
| 開發中 | 加入／發起代買團、我的訂單、我的代買團、錢包、通知設定。 |
| 待管理者設定 | 執行資料庫 migration、停用公開註冊並手動建立已確認的測試帳號。 |

## 後續擴充

- 將餐廳地圖及餐廳、菜單資料加入各自的功能模組，供 Helper 開團及 Buyer 選餐。
- 在 Helper 的開團入口建立代買團流程，在 Buyer 的加入入口接上瀏覽與下單。待交易規則確認後，再新增團與訂單的資料表、狀態轉換及 RLS。
- 待取餐及交易驗證規則確認後，再設計驗證流程。模擬金流可於團隊定義付款與退款規則後獨立加入。

## 團隊協作

1. Clone 團隊 Repository，切到專案根目錄，建立開發分支，例如 `git switch -c feature/buyer-orders`。
2. 在對應模組修改程式，執行 `npm ci`、`npm run build`，用測試帳號確認受影響的流程。
3. 將必要的原始碼及 `package-lock.json` 納入 commit，再開 Pull Request 請組員審查。合併前重測登入、個人資料及本次改動的路由。
4. 資料庫結構變更使用新的時間戳 migration。先在測試專案驗證，再由管理者依版本順序套用。已套用的 migration 保留作為版本紀錄。
