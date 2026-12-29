/* ============================================================
   後台：代禱事項（admin.html#prayers）
   Firestore prayerArticles → 前台 serve.html #watch
   照片不放 Storage（免費方案無法啟用），縮小壓縮後以 data URL 直接存在文章的 imageUrl 欄位。
   由 admin.html 的 loadData() 呼叫 load()；權限錯誤直接往外丟，讓外層顯示訊息。
   ============================================================ */
import {
  collection, doc, getDocsFromServer, setDoc, updateDoc, deleteDoc, serverTimestamp, writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const COLLECTION = "prayerArticles";
const IMAGE_MAX_EDGE = 900;        // 前台卡片用不到更大
const IMAGE_MAX_CHARS = 350000;    // data URL 長度上限；文章整筆要留在 Firestore 1 MiB 內

// 預設圖片：文章的 imageUrl 直接存這個路徑，之後換圖只要覆蓋同名檔案
const PRESET_IMAGES = [
  { label: "單身", url: "assets/img/prayer-default-single.webp" },
  { label: "夫妻", url: "assets/img/prayer-default-couple.webp" },
  { label: "家庭", url: "assets/img/prayer-default-family.webp" },
];

// 服事頁目前寫死的內容；「以目前頁面內容建立」時帶入，省得重新打字
const SEED = {
  region: "位在肯亞的宣教士夫妻",
  name: "兆逸與嘉敏",
  intro: "2026 年 8 月抵達肯亞，展開第一個任期宣教。",
  imageUrl: "https://images.unsplash.com/photo-1728042107033-76b13feac547?w=480&q=80&auto=format&fit=crop",
  details: [
    "兆逸與嘉敏2023年共同前往 Radius Asia 宣教訓練中心受裝備，並在2024年畢業後加入舊鞋救命 Move 差會，領受異象：本地教會差派宣教、進入未得之民群體並以建立當地獨立成熟教會為最終目標。",
    "盼望持續實踐異象：精熟當地語言、傳遞完整福音、門訓信徒、建立當地長老直到當地教會扎根福音，獨立成熟牧養與傳承福音使命。",
  ].join("\n"),
  prayers: [
    { title: "團隊建造", body: "感謝神使我們與隊友的關係有美好的開始，我們將在接下來的時間裡分別時間進行團隊建造，為的是更多地彼此認識，願神持續帶領團隊在基督裡有安全感與信任感的彼此分享，為將來團隊更緊密的同工奠定美好的基礎。" },
    { title: "精熟當地語言", body: "感謝神使現階段語言學習的時間漸漸穩定，而相對不穩定的便是參與社區了，求主加添機會、智慧與忠心，盼望融入社區能一步步從參與進入委身，同時擴展我們認識當地文化的眼光與心志。" },
    { title: "委身當地教會", body: "感謝神帶領我們決定委身一間當地教會，在與牧者的對話以及講台的信息中我們聽見福音與門訓的堅持，願神持續帶領我們與教會建立關係，投入服事以及更多地認識當地教會的世界觀。" },
    { title: "夫妻同心同行", body: "感謝神兆逸嘉敏已經不止一次感受到夫妻在工場時的張力，夫妻身兼隊友的關係使我們相較以往有許多溝通，求主帶領我們的關係在福音的根基上彼此認罪、悔改與相愛。" },
  ],
  published: true,
};

export function createPrayerAdmin({ db }) {
  const $ = id => document.getElementById(id);
  const $root = $("prayersAdmin");
  const $listView = $("prayersListView");
  const $list = $("prayersList");
  const $empty = $("prayersEmpty");
  const $new = $("btnNewPrayer");
  const $seed = $("btnPrayerSeed");
  const $listStatus = $("prayersListStatus");
  const $form = $("prayerForm");
  const $formTitle = $("prayerFormTitle");
  const $region = $("prayerRegion");
  const $name = $("prayerName");
  const $intro = $("prayerIntro");
  const $details = $("prayerDetails");
  const $published = $("prayerPublished");
  const $imagePreview = $("prayerImagePreview");
  const $imageEmpty = $("prayerImageEmpty");
  const $imageFile = $("prayerImageFile");
  const $imageRemove = $("btnPrayerImageRemove");
  const $imagePresets = $("prayerImagePresets");
  const $items = $("prayerItems");
  const $addItem = $("btnAddPrayerItem");
  const $save = $("btnPrayerSave");
  const $cancel = $("btnPrayerCancel");
  const $delete = $("btnPrayerDelete");
  const $status = $("prayerStatus");

  let articles = [];      // [{ id, ...data }]
  let editing = null;     // 正在編輯的文章（新增時為 { id: 新 id }）
  let imageState = null;  // { url, file?, previewUrl? }
  let busy = false;

  // ---------- 列表 ----------
  async function load() {
    closeForm();
    const snap = await getDocsFromServer(collection(db, COLLECTION));
    articles = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort(byOrder);
    renderList();
  }

  function byOrder(a, b) {
    return (a.order ?? 0) - (b.order ?? 0) ||
      (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
  }

  function renderList() {
    $listStatus.textContent = "";
    $empty.hidden = articles.length > 0;
    $list.replaceChildren(...articles.map((article, i) => {
      const li = document.createElement("li");
      li.className = "admin-prayer-row";

      const thumb = document.createElement("div");
      thumb.className = "admin-prayer-thumb";
      if (article.imageUrl) {
        const img = document.createElement("img");
        img.src = article.imageUrl;
        img.alt = "";
        img.addEventListener("error", () => img.remove());
        thumb.append(img);
      }

      const text = document.createElement("div");
      text.className = "admin-prayer-text";
      const name = document.createElement("strong");
      name.textContent = article.name || "（未命名）";
      const meta = document.createElement("span");
      const count = Array.isArray(article.prayers) ? article.prayers.length : 0;
      meta.textContent = [article.region, `${count} 則禱告項目`].filter(Boolean).join("．");
      const badge = document.createElement("span");
      badge.className = "admin-prayer-badge" + (article.published ? " is-published" : "");
      badge.textContent = article.published ? "已發布" : "草稿";
      text.append(name, meta, badge);

      const actions = document.createElement("div");
      actions.className = "admin-prayer-actions";
      actions.append(
        button("上移", () => move(i, -1), { disabled: i === 0, label: `把「${article.name}」往上移` }),
        button("下移", () => move(i, 1), { disabled: i === articles.length - 1, label: `把「${article.name}」往下移` }),
        button("編輯", () => openForm(article), { primary: true }),
      );

      li.append(thumb, text, actions);
      return li;
    }));
  }

  function button(text, onClick, { disabled = false, primary = false, label } = {}) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn" + (primary ? " btn-primary" : "");
    b.textContent = text;
    b.disabled = disabled;
    if (label) b.setAttribute("aria-label", label);
    b.addEventListener("click", onClick);
    return b;
  }

  async function move(index, delta) {
    if (busy) return;
    const target = index + delta;
    if (target < 0 || target >= articles.length) return;
    const next = [...articles];
    [next[index], next[target]] = [next[target], next[index]];
    busy = true;
    $listStatus.textContent = "正在更新排序…";
    try {
      // 整批重編 order，避免舊資料 order 相同時排序不動
      const batch = writeBatch(db);
      next.forEach((article, order) => {
        if (article.order !== order) {
          batch.update(doc(db, COLLECTION, article.id), { order, updatedAt: serverTimestamp() });
        }
      });
      await batch.commit();
      next.forEach((article, order) => { article.order = order; });
      articles = next;
      renderList();
      $listStatus.textContent = "排序已更新。";
    } catch (err) {
      console.warn("更新代禱文章排序失敗", err);
      $listStatus.textContent = "排序更新失敗，請再試一次。";
    } finally {
      busy = false;
    }
  }

  // ---------- 編輯表單 ----------
  function openForm(article, preset) {
    const data = article ?? preset ?? {};
    editing = article ? { ...article } : { id: doc(collection(db, COLLECTION)).id, isNew: true };
    $formTitle.textContent = article ? `編輯：${article.name || "代禱文章"}` : "新增代禱文章";
    $region.value = data.region ?? "";
    $name.value = data.name ?? "";
    $intro.value = data.intro ?? "";
    $details.value = data.details ?? "";
    $published.checked = data.published ?? true;
    setImage(data.imageUrl ? { url: data.imageUrl } : null);
    $imageFile.value = "";
    $items.replaceChildren();
    const prayers = Array.isArray(data.prayers) && data.prayers.length ? data.prayers : [{ title: "", body: "" }];
    prayers.forEach(p => addItem(p));
    $delete.hidden = !article;
    $status.textContent = "";
    $listView.hidden = true;
    $form.hidden = false;
    $name.focus();
  }

  function closeForm() {
    if (imageState?.previewUrl) URL.revokeObjectURL(imageState.previewUrl);
    editing = null;
    imageState = null;
    $form.hidden = true;
    $listView.hidden = false;
  }

  function setImage(state) {
    if (imageState?.previewUrl && imageState.previewUrl !== state?.previewUrl) URL.revokeObjectURL(imageState.previewUrl);
    imageState = state;
    const src = state?.previewUrl || state?.url;
    $imagePreview.hidden = !src;
    $imageEmpty.hidden = Boolean(src);
    $imageEmpty.textContent = "尚未設定圖片";
    $imageRemove.hidden = !src;
    for (const b of $imagePresets.children) b.setAttribute("aria-pressed", String(b.dataset.url === state?.url));
    if (src) $imagePreview.src = src;
    else $imagePreview.removeAttribute("src");
  }

  function addItem({ title = "", body = "" } = {}) {
    const n = $items.children.length + 1;
    const li = document.createElement("li");
    li.className = "admin-prayer-item";
    li.innerHTML = `
      <div class="admin-prayer-item__head">
        <span class="admin-prayer-item__num"></span>
        <div class="admin-prayer-item__tools">
          <button class="btn" type="button" data-act="up">上移</button>
          <button class="btn" type="button" data-act="down">下移</button>
          <button class="btn" type="button" data-act="remove">刪除</button>
        </div>
      </div>
      <label class="admin-listing-field">標題
        <input data-field="title" maxlength="40" required>
      </label>
      <label class="admin-listing-field">內文
        <textarea data-field="body" rows="4" maxlength="1000" required></textarea>
      </label>`;
    li.querySelector('[data-field="title"]').value = title;
    li.querySelector('[data-field="body"]').value = body;
    $items.append(li);
    renumber();
    if (n > 1 && !title) li.querySelector('[data-field="title"]').focus();
  }

  function renumber() {
    const rows = [...$items.children];
    rows.forEach((li, i) => {
      li.querySelector(".admin-prayer-item__num").textContent = `禱告項目 ${String(i + 1).padStart(2, "0")}`;
      li.querySelector('[data-act="up"]').disabled = i === 0;
      li.querySelector('[data-act="down"]').disabled = i === rows.length - 1;
      li.querySelector('[data-act="remove"]').disabled = rows.length === 1;
    });
  }

  $items.addEventListener("click", event => {
    const b = event.target.closest("button[data-act]");
    if (!b) return;
    const li = b.closest("li");
    if (b.dataset.act === "remove") li.remove();
    if (b.dataset.act === "up" && li.previousElementSibling) li.previousElementSibling.before(li);
    if (b.dataset.act === "down" && li.nextElementSibling) li.nextElementSibling.after(li);
    renumber();
  });
  $addItem.addEventListener("click", () => addItem());

  $imagePresets.replaceChildren(...PRESET_IMAGES.map(({ label, url }) => {
    const b = button(label, () => {
      setImage({ url });
      $imageFile.value = "";
      $status.textContent = "";
    }, { label: `使用預設圖片：${label}` });
    b.dataset.url = url;
    b.setAttribute("aria-pressed", "false");
    return b;
  }));
  // 圖檔讀不到（例如預設圖還沒放進 assets/img）時，用文字說明取代破圖
  $imagePreview.addEventListener("error", () => {
    if (!imageState) return;
    $imagePreview.hidden = true;
    $imageEmpty.hidden = false;
    $imageEmpty.textContent = "找不到圖檔";
  });

  $imageFile.addEventListener("change", () => {
    const file = $imageFile.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      $status.textContent = "請選擇圖片檔。";
      $imageFile.value = "";
      return;
    }
    setImage({ url: "", file, previewUrl: URL.createObjectURL(file) });
    $status.textContent = "";
  });
  $imageRemove.addEventListener("click", () => {
    setImage(null);
    $imageFile.value = "";
  });

  $new.addEventListener("click", () => openForm(null));
  $seed.addEventListener("click", () => openForm(null, SEED));
  $cancel.addEventListener("click", () => {
    closeForm();
    renderList();
  });

  $form.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy || !editing) return;
    const prayers = [...$items.children].map(li => ({
      title: li.querySelector('[data-field="title"]').value.trim(),
      body: li.querySelector('[data-field="body"]').value.trim(),
    })).filter(p => p.title || p.body);

    busy = true;
    setFormDisabled(true);
    const current = editing;
    try {
      let imageUrl = imageState?.url ?? "";
      if (imageState?.file) {
        $status.textContent = "正在處理圖片…";
        imageUrl = await imageToDataUrl(imageState.file);
      }

      $status.textContent = "正在儲存…";
      const data = {
        region: $region.value.trim(),
        name: $name.value.trim(),
        intro: $intro.value.trim(),
        details: $details.value.trim(),
        imageUrl,
        prayers,
        published: $published.checked,
        updatedAt: serverTimestamp(),
      };
      const ref = doc(db, COLLECTION, current.id);
      if (current.isNew) {
        // 新文章排在最前面
        const minOrder = articles.reduce((m, a) => Math.min(m, a.order ?? 0), 0);
        await setDoc(ref, { ...data, order: articles.length ? minOrder - 1 : 0, createdAt: serverTimestamp() });
      } else {
        await updateDoc(ref, data);
      }

      await load();
      $listStatus.textContent = data.published ? "已儲存並發布到服事頁。" : "已儲存為草稿（不會顯示在服事頁）。";
    } catch (err) {
      console.warn("儲存代禱文章失敗", err);
      $status.textContent = err.code === "image-unreadable" ? "無法讀取這張圖片，請換成 JPG 或 PNG 再試一次。"
        : err.code === "permission-denied" ? "沒有儲存權限，請確認 Firestore 規則已重新發布。"
        : "儲存失敗，請再試一次。";
    } finally {
      busy = false;
      setFormDisabled(false);
    }
  });

  $delete.addEventListener("click", async () => {
    if (busy || !editing || editing.isNew) return;
    if (!confirm(`確定要刪除「${editing.name || "這篇代禱文章"}」嗎？刪除後無法復原。`)) return;
    busy = true;
    setFormDisabled(true);
    try {
      await deleteDoc(doc(db, COLLECTION, editing.id));
      await load();
      $listStatus.textContent = "已刪除。";
    } catch (err) {
      console.warn("刪除代禱文章失敗", err);
      $status.textContent = "刪除失敗，請再試一次。";
    } finally {
      busy = false;
      setFormDisabled(false);
    }
  });

  function setFormDisabled(disabled) {
    for (const el of $form.elements) el.disabled = disabled;
    if (!disabled) renumber();
  }

  return {
    load,
    show() { $root.hidden = false; },
    hide() { $root.hidden = true; closeForm(); },
  };
}

// 長邊縮到 IMAGE_MAX_EDGE，轉成 data URL；太大就降畫質、再不行就再縮小。
// 先試 webp，Safari 不會編 webp（會回傳 png）就改用 jpeg。
async function imageToDataUrl(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw Object.assign(new Error("image unreadable"), { code: "image-unreadable" });
  }
  let edge = IMAGE_MAX_EDGE;
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.82, 0.7, 0.58]) {
        let url = canvas.toDataURL("image/webp", quality);
        if (!url.startsWith("data:image/webp")) url = canvas.toDataURL("image/jpeg", quality);
        if (url.length < IMAGE_MAX_CHARS) return url;
      }
      edge = Math.round(edge * 0.75);
    }
  } finally {
    bitmap.close?.();
  }
  throw Object.assign(new Error("image unreadable"), { code: "image-unreadable" });
}
