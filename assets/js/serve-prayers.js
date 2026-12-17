/* ============================================================
   服事頁 #watch：把後台（admin.html#prayers）發布的代禱文章
   套進現有的 .watch-card 版型。
   沒有已發布文章、或讀取失敗時，保留 HTML 裡寫死的預設內容。
   ============================================================ */
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { initializeAppCheck, ReCaptchaV3Provider }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app-check.js";
import { collection, getDocs, getFirestore, query, where }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const template = document.querySelector("#watch .watch-card");
if (template) load(template);

async function load(template) {
  let articles;
  try {
    const app = getApps()[0] ?? initializeApp(firebaseConfig);
    try {
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider("6LcXU18tAAAAAG50yNTaHpCQlwnF8hZXJl1VydWr"),
        isTokenAutoRefreshEnabled: true,
      });
    } catch { /* 同頁已初始化過 App Check */ }
    // 規則只允許訪客讀 published == true，查詢一定要帶這個條件
    const snap = await getDocs(query(collection(getFirestore(app), "prayerArticles"), where("published", "==", true)));
    articles = snap.docs.map(d => d.data()).sort((a, b) =>
      (a.order ?? 0) - (b.order ?? 0) ||
      (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (err) {
    console.warn("[prayers] 讀取代禱文章失敗，保留預設內容", err);
    return;
  }
  if (!articles.length) return;

  // 先留一份乾淨的版型，再把第一篇填進原本的卡片（保留 flow.js 綁好的視差）
  const blank = template.cloneNode(true);
  let last = template;
  articles.forEach((article, i) => {
    const card = i === 0 ? template : blank.cloneNode(true);
    if (i > 0) {
      card.classList.remove("reveal", "in");
      suffixIds(card, `-${i + 1}`);
      last.after(card);
    }
    fill(card, article);
    last = card;
  });
}

function fill(card, a) {
  const region = card.querySelector(".watch-card__region");
  const name = card.querySelector(".watch-card__name");
  const intro = card.querySelector(".watch-card__profile .watch-card__intro");
  setText(region, a.region);
  setText(name, a.name);
  setText(intro, a.intro);

  const figure = card.querySelector(".watch-card__figure");
  const img = figure?.querySelector("img");
  if (img) {
    if (a.imageUrl) {
      img.src = a.imageUrl;
      img.alt = [a.region, a.name].filter(Boolean).join("．");
      hide(figure, false);
    } else {
      hide(figure, true);
    }
  }

  // 詳細說明：每一行一段
  const journey = card.querySelector(".watch-card__details > section:first-child");
  if (journey) {
    journey.querySelectorAll(".watch-card__intro").forEach(p => p.remove());
    const paragraphs = String(a.details ?? "").split(/\n+/).map(t => t.trim()).filter(Boolean);
    paragraphs.forEach(text => {
      const p = document.createElement("p");
      p.className = "watch-card__intro";
      p.textContent = text;
      journey.append(p);
    });
    hide(journey, paragraphs.length === 0);
  }

  // 禱告項目
  const pray = card.querySelector(".watch-card__pray");
  const list = pray?.querySelector("ul");
  if (pray && list) {
    const prayers = (Array.isArray(a.prayers) ? a.prayers : []).filter(p => p && (p.title || p.body));
    list.replaceChildren(...prayers.map(p => {
      const li = document.createElement("li");
      li.dataset.topic = p.title ?? "";
      li.textContent = p.body ?? "";
      return li;
    }));
    hide(pray, prayers.length === 0);
    if (prayers.length) window.initPrayerPanel?.(pray);
  }
}

function setText(el, value) {
  if (!el) return;
  el.textContent = value ?? "";
  hide(el, !value);
}

// 有些元素 CSS 設了 display，hidden 屬性蓋不過，一併寫 inline style
function hide(el, hidden) {
  el.hidden = hidden;
  el.style.display = hidden ? "none" : "";
}

// 複製出來的卡片要換掉 id，aria-labelledby 才不會指到第一張
function suffixIds(card, suffix) {
  card.querySelectorAll("[id]").forEach(el => { el.id += suffix; });
  [card, ...card.querySelectorAll("[aria-labelledby]")].forEach(el => {
    const ids = el.getAttribute("aria-labelledby");
    if (ids) el.setAttribute("aria-labelledby", ids.split(/\s+/).map(id => id + suffix).join(" "));
  });
}
