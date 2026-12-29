/* ============================================================
   首頁事工報告：讀 Firestore siteContent/homeSlides 拿到版本、名稱與頁數，
   再逐頁讀 reportPages/{version}_{頁碼}（後台已把 PDF 每頁轉成圖片），
   做成可左右切換的 carousel。看到哪頁才讀哪頁（含前後一頁），省 Firestore 讀取次數。
   可切換全螢幕；全螢幕時顯示兩側箭頭與頁碼 dots。
   前台沒有 PDF 檔，也不提供下載。
   ============================================================ */
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { initializeAppCheck, ReCaptchaV3Provider }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app-check.js";
import { doc, getDoc, getFirestore }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const pageId = (version, index) => `${version}_${String(index).padStart(3, "0")}`;

const root = document.querySelector("[data-slides]");
if (root) init(root);

async function init(root) {
  const $stage = root.querySelector(".slides-stage");
  const $track = root.querySelector("[data-slides-track]");
  const $status = root.querySelector("[data-slides-status]");
  const $name = document.querySelector("[data-slides-name]"); // 區塊標題，在 viewer 外面
  const $controls = root.querySelector("[data-slides-controls]");
  const $prevs = root.querySelectorAll("[data-slides-prev]");
  const $nexts = root.querySelectorAll("[data-slides-next]");
  const $current = root.querySelector("[data-slides-current]");
  const $total = root.querySelector("[data-slides-total]");
  const $dots = root.querySelector("[data-slides-dots]");
  const $fs = root.querySelector("[data-slides-fullscreen]");

  const setStatus = text => { $status.textContent = text; $status.hidden = !text; };

  let slides;
  let db;
  try {
    const app = getApps()[0] ?? initializeApp(firebaseConfig);
    try {
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider("6LcXU18tAAAAAG50yNTaHpCQlwnF8hZXJl1VydWr"),
        isTokenAutoRefreshEnabled: true,
      });
    } catch { /* 同頁已初始化過 App Check */ }
    db = getFirestore(app);
    const snap = await getDoc(doc(db, "siteContent", "homeSlides"));
    slides = snap.exists() ? snap.data() : null;
  } catch (err) {
    console.warn("[slides] 讀取報告設定失敗", err);
    setStatus("目前無法載入報告，請稍後再試。");
    return;
  }

  if (!slides?.version || !(slides.pageCount > 0)) {
    setStatus("報告即將上線，敬請期待。");
    return;
  }

  if (slides.title) {
    $name.textContent = slides.title;
    $name.hidden = false;
  }

  const total = slides.pageCount;
  const ratio = typeof slides.ratio === "number" && slides.ratio > 0 ? slides.ratio : 16 / 9;
  $stage.style.setProperty("--slides-ratio", String(ratio));
  root.style.setProperty("--slides-ratio-num", String(ratio));

  const pageEls = Array.from({ length: total }, (_, i) => {
    const el = document.createElement("div");
    el.className = "slides-slide";
    el.setAttribute("role", "group");
    el.setAttribute("aria-roledescription", "slide");
    el.setAttribute("aria-label", `第 ${i + 1} 頁，共 ${total} 頁`);
    $track.append(el);
    return el;
  });
  const dotEls = Array.from({ length: total }, (_, i) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "slides-dot";
    dot.setAttribute("role", "tab");
    dot.setAttribute("aria-label", `第 ${i + 1} 頁`);
    dot.addEventListener("click", () => go(i));
    $dots.append(dot);
    return dot;
  });

  let index = 0;
  const requested = new Set();
  async function loadPage(i) {
    if (i < 0 || i >= total || requested.has(i)) return;
    requested.add(i);
    try {
      const snap = await getDoc(doc(db, "reportPages", pageId(slides.version, i)));
      const data = snap.exists() ? snap.data().data : "";
      if (typeof data !== "string" || !data.startsWith("data:image/")) throw new Error("missing page");
      const img = document.createElement("img");
      img.src = data;
      img.alt = `${slides.title || "事工報告"} 第 ${i + 1} 頁`;
      img.decoding = "async";
      img.draggable = false;
      pageEls[i].replaceChildren(img);
    } catch (err) {
      console.warn(`[slides] 第 ${i + 1} 頁載入失敗`, err);
      requested.delete(i); // 下次翻到再試
      if (i === index) setStatus("這一頁暫時無法載入，請稍後再試。");
    }
  }
  const loadNearby = () => [index, index + 1, index - 1].forEach(loadPage);

  // 第一頁出來之前先顯示「載入中」
  loadPage(0).then(() => { if (pageEls[0].firstChild) setStatus(""); });

  function go(to) {
    index = Math.max(0, Math.min(total - 1, to));
    $track.style.transform = `translateX(${-index * 100}%)`;
    $current.textContent = String(index + 1);
    $prevs.forEach(b => { b.disabled = index === 0; });
    $nexts.forEach(b => { b.disabled = index === total - 1; });
    pageEls.forEach((el, i) => el.setAttribute("aria-hidden", String(i !== index)));
    dotEls.forEach((dot, i) => {
      dot.classList.toggle("is-active", i === index);
      dot.setAttribute("aria-selected", String(i === index));
    });
    if (!$status.textContent.startsWith("報告載入中")) setStatus("");
    loadNearby();
  }

  $total.textContent = String(total);
  $controls.hidden = false;
  go(0);

  $prevs.forEach(b => b.addEventListener("click", () => go(index - 1)));
  $nexts.forEach(b => b.addEventListener("click", () => go(index + 1)));
  root.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft") { go(index - 1); event.preventDefault(); }
    if (event.key === "ArrowRight") { go(index + 1); event.preventDefault(); }
    if (event.key === "Escape" && isPseudoFullscreen) setFullscreen(false);
  });

  // 手機左右滑
  let startX = null;
  $stage.addEventListener("pointerdown", e => {
    if (e.target.closest("button")) return;
    startX = e.clientX;
  });
  $stage.addEventListener("pointerup", e => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
  });
  $stage.addEventListener("pointercancel", () => { startX = null; });

  // ---- 全螢幕 ----
  // 支援 Fullscreen API 就用原生全螢幕；iPhone Safari 不支援元素全螢幕，改用 CSS 鋪滿視窗。
  const canNativeFs = Boolean(root.requestFullscreen || root.webkitRequestFullscreen);
  let isPseudoFullscreen = false;

  function syncFullscreenUi(on) {
    root.classList.toggle("is-fullscreen", on);
    document.documentElement.classList.toggle("slides-fs-lock", on && isPseudoFullscreen);
    $fs.setAttribute("aria-pressed", String(on));
    $fs.setAttribute("aria-label", on ? "離開全螢幕" : "全螢幕檢視");
    if (on) root.focus({ preventScroll: true });
  }

  async function setFullscreen(on) {
    if (canNativeFs && !isPseudoFullscreen) {
      try {
        if (on) await (root.requestFullscreen?.() ?? root.webkitRequestFullscreen());
        else await (document.exitFullscreen?.() ?? document.webkitExitFullscreen());
        return;
      } catch (err) {
        console.warn("[slides] 原生全螢幕失敗，改用頁內全螢幕", err);
        if (!on) return;
      }
    }
    isPseudoFullscreen = on;
    syncFullscreenUi(on);
  }

  const fsElement = () => document.fullscreenElement ?? document.webkitFullscreenElement;
  const onFsChange = () => syncFullscreenUi(fsElement() === root);
  document.addEventListener("fullscreenchange", onFsChange);
  document.addEventListener("webkitfullscreenchange", onFsChange);

  $fs.addEventListener("click", () => {
    const on = root.classList.contains("is-fullscreen");
    setFullscreen(!on);
  });

}
