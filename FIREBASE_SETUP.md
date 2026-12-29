# Firebase 部署與設定指南

本文件說明網站目前使用的 Firebase 專案、Firestore 資料存取方式，以及上線前
需要確認的 **Firestore 規則**、**Google 登入**與 **App Check** 設定。

> 所有步驟以「Firebase Console」（<https://console.firebase.google.com/>）操作為主。
> 需要一個 Firebase 專案；若尚未建立，先在 Console 點「新增專案」。

---

## 0. 確認專案設定

程式目前已在 `assets/js/firebase-config.js` 設定 Firebase Web App，
專案 ID 為 `einhakkore-3efe2`。請到 Firebase Console 確認該專案仍存在，
並確認 Firestore Database、Authentication 與 Web App 設定已啟用。
若改用其他專案，才需要以新專案的 `firebaseConfig` 更新該檔。

> ⚠️ `firebase-config.js` 的內容會公開於前端，這是正常設計。
> `apiKey` 只是專案識別碼，不是需要保密的私鑰；真正的安全防線是下方的
> Firestore 規則與 App Check，**切勿在此檔存放任何真正的密鑰**。

---

## 1. 部署 Firestore 安全規則

規則檔為專案根目錄的 `firestore.rules`。它規範：

- `donations` 集合：任何人皆可 **create**（並驗證欄位型別與長度上限），
  但 **read** 僅限管理者白名單，**update / delete** 一律禁止。
- 管理者白名單寫在 `isAdmin()` 函式的 email 陣列中。
  **日後新增管理者，只需在該陣列加入 email 並重新部署規則即可。**

### 方法 A — 直接貼到 Console（最簡單）

1. Firebase Console → 左側「Firestore Database」→ 上方分頁「規則」。
2. 把 `firestore.rules` 的**全部內容**複製、覆蓋貼上編輯器。
3. 按「發布」。

### 方法 B — 使用 Firebase CLI

```bash
npm install -g firebase-tools
firebase login
firebase deploy --only firestore:rules
```

> 每次修改 `firestore.rules`（例如新增管理者 email）後，都要重新執行發布，規則才會生效。

---

## 2. 啟用 Google 登入（後台身分驗證）

`admin.html` 以 Google 登入確認身分，登入後由 Firestore 規則判斷該 email
是否在白名單內。後台先向 Firestore 讀取目前頁面的資料以確認權限。
若讀取遭拒，畫面會顯示已登入的 email，並提供切換 Google 帳號、重新檢查與登出。

1. Firebase Console → 左側「Authentication」→ 若第一次使用先按「開始使用」。
2. 上方分頁「Sign-in method」→ 供應商清單中點「Google」。
3. 開啟「啟用」開關，選擇專案對外顯示名稱與支援用 email，按「儲存」。
4. 上方分頁「Settings」→「Authorized domains（授權網域）」，
   確認正式網域與測試用網域已列入；
   本機測試時 `localhost` 預設已允許。

> 白名單的 email 必須與 `firestore.rules` 的 `isAdmin()` 陣列一致。

---

## 3. 確認 App Check（防機器人／垃圾請求）

App Check 會為每個請求簽發 token。`admin.html`、`serve.html` 與公開目錄
頁面已初始化 reCAPTCHA v3；部署前請確認該 site key 已在 Firebase Console
的 App Check 註冊，並且正式網域也已登記在 reCAPTCHA。不要在 Firebase Console
啟用 Firestore 強制驗證，直到確認正式網域可以正常取得 token。

### 3-1. 取得 reCAPTCHA v3 site key

1. 前往 reCAPTCHA 管理台：<https://www.google.com/recaptcha/admin/create>
2. 標籤自訂；類型選 **reCAPTCHA v3**。
3. 「網域」填入你的正式網域；本機測試可加 `localhost`。
4. 建立後會得到兩把金鑰：
   - **網站金鑰（site key）** → 前端 App Check 使用。
   - **密鑰（secret key）** → 交給 Firebase Console 註冊，**不要放進前端**。

### 3-2. 在 Firebase Console 註冊 App Check

1. Firebase Console → 左側「App Check」→ 選擇你的網頁應用程式。
2. 供應商選「reCAPTCHA v3」，貼上上一步的 **secret key**，儲存。
3. 待前端啟用並驗證無誤後，於「App Check」把 Firestore 設為
   **Enforce（強制）**，未帶合法 token 的請求就會被拒收。

### 3-3. 前端初始化

目前初始化程式位於 `admin.html`、`serve.html` 及 `assets/js/catalog.js`。
若 Firebase App Check 的 site key 有變更，需同步更新這幾處。

```js
import { initializeAppCheck, ReCaptchaV3Provider }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app-check.js";
initializeAppCheck(app, {
  provider: new ReCaptchaV3Provider("你的 site key"),
  isTokenAutoRefreshEnabled: true
});
```

---

## 4. 資源與房源目錄（Firestore）

後台 `admin.html` 的「資源管理」與「房源管理」使用以下集合：

- `resources`、`housing`：完整資料，只允許管理者讀寫。
- `catalogOptions/{resources 或 housing}/fields/{欄位}`：欄位的輸入方式與下拉選項，只允許管理者讀寫。
- `publicResources`、`publicHousing`：已發布資料的公開欄位投影，訪客唯讀。

管理者在後台逐欄勾選公開欄位並發布時，後台會以同一個 Firestore batch
同步完整資料和公開投影。取消發布或刪除時，公開投影也會同步移除。
完整資料與公開投影分開存放，避免訪客讀取公開集合時取得未勾選的聯絡資訊或備註。

### 下拉選項管理

從側邊選單進入「資源下拉選項」或「房源下拉選項」，即可管理各欄位的輸入方式和選項。房型固定使用複選。移除選項後，已有該值的資料可保留原值。部署新版網站前，請先發布新版 Firestore 規則，讓後台能讀取選項設定。

### CSV 匯入與匯出

在後台切換到「資源管理」或「房源管理」後，使用「匯入 CSV」或「匯出 CSV」。
「資源管理」可直接匯入 UMOT 資源名單，「房源管理」可直接匯入 MissionBnB 房源清單。空白資料列與整欄空白的欄位會略過，房型可用逗號或頓號分隔多個選項。原始工作表沒有發布欄位，匯入後會保留為未發布資料。請將原始 CSV 留在本機並從網站部署內容排除。
匯出的檔案包含中文欄位標題，以及 `__id`、`__published`、`__publicFields`
三個管理欄位，可直接修改後再匯入。空白 `__id` 會新增資料；有 ID 則更新該筆
資料。匯入前會檢查欄位、ID、發布選項與目前設定的下拉選項。已移除的選項可在同一筆既有資料中保留原值。大量匯入分批處理，若中途失敗
會顯示已完成筆數。

若要建立空白範本，選擇尚無資料的資源／房源集合後按「匯出 CSV」即可下載只含標題列的檔案。
請以 UTF-8 CSV 儲存；匯入需保留匯出檔的標題列及全部資料欄位。
`__publicFields` 使用 JSON 陣列格式，例如 `["name","location"]`；`__published`
使用 `true` 或 `false`。已發布資料需將名稱欄位列入公開欄位。

### 上線與日常更新

1. 在 Firebase Console → Firestore Database → 規則，發布專案根目錄
   `firestore.rules` 的最新內容。
2. 將網站程式（包含 `resources.html`）部署一次。
3. 以白名單管理者登入 `admin.html`，新增資料，勾選前台可見欄位，再選取
   「發布到前台」並儲存。
4. 確認 `resources.html` 的「專業資源」或「住宿」tab 顯示所選欄位；取消發布後確認前台資料消失。

部署程式碼與發布 Firestore 規則是首次上線必要步驟；之後新增、修改或發布資料
都直接更新 Firestore，**不需要再次部署網站**。

## 4-1. 首頁事工報告與代禱事項（只用 Firestore）

這兩個功能**不使用 Firebase Storage**（Storage 需要付費的 Blaze 方案），
檔案全部轉成壓縮圖片存在 Firestore，免費方案即可使用。
第一次使用前，只需要**重新發布 `firestore.rules`**（見第 1 節）。

### 事工報告（index.html #slides）

- 後台「事工報告」（`admin.html#slides`）選 PDF 後，瀏覽器會用 PDF.js 把每一頁
  轉成圖片（長邊 1600 px、壓縮到每頁 1 MB 以內），一頁一筆存進 `reportPages`。
- `siteContent/homeSlides` 記錄目前的版本、名稱、頁數與頁面比例；
  上傳新報告後，舊版本的頁面會自動刪除。
- 「移除報告」會刪除 `siteContent/homeSlides` 與該版本的所有頁面，首頁改顯示「報告即將上線」。
- 首頁只讀圖片，看到哪頁才讀哪頁；前台沒有 PDF 檔，也不提供下載。
- 上限 60 頁。免費方案每天 5 萬次讀取，每位訪客約用掉「翻閱頁數 + 1」次。

### 代禱事項（serve.html #watch）

- 後台「代禱事項」（`admin.html#prayers`）的文章存在 `prayerArticles`。
- 照片上傳時縮到長邊 900 px 並壓縮，直接存在文章的 `imageUrl` 欄位。
- 也可以選預設圖片，`imageUrl` 會存成檔案路徑。圖檔放在 `assets/img/`，建議直式 4:5（800 × 1000 px）：
  `prayer-default-single.webp`（單身）、`prayer-default-couple.webp`（夫妻）、
  `prayer-default-family.webp`（家庭）。檔案還沒放上去時，服事頁會先不顯示圖片。
- 訪客只讀得到 `published == true` 的文章；沒有任何已發布文章時，
  服事頁顯示 HTML 裡寫死的預設內容。

---

## 5. 上線前檢查清單

- [ ] Firebase Console 專案與 `assets/js/firebase-config.js` 中的專案 ID 相符。
- [ ] 最新 `firestore.rules` 已發布，且 `isAdmin()` 白名單為正確的管理者 email。
- [ ] Authentication 已啟用 Google 登入，授權網域含正式網域。
- [ ] 以**白名單帳號**登入 `admin.html` 能看到奉獻紀錄並管理資源／房源；
      以**非白名單帳號**登入會看到「此帳號沒有檢視權限」訊息。
- [ ] App Check 已註冊且正式網域能取得 token，再視需求於 Console 切換為 Enforce。
- [ ] 測試送出一筆奉獻，確認資料進到 Firestore 的 `donations` 集合。
- [ ] 測試發布及取消發布一筆目錄資料，確認只公開勾選欄位。
