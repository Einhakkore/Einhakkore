import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { initializeAppCheck, ReCaptchaV3Provider }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app-check.js";
import { collection, doc, getDoc, getDocs, getFirestore }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { catalogDefinitions, splitCatalogChoices } from "./catalog-schema.js";

// 卡片上直接顯示的欄位數；超過的欄位收進「展開更多」的 pop up
const VISIBLE_FIELD_COUNT = 5;
// 有 chip 篩選的 tab 與其篩選欄位
const FILTER_FIELDS = { resources: "type" };
// 後台欄位順序存放的集合（每個集合的 columnOrder 文件）
const FIELD_ORDER_COLLECTIONS = { resources: "resourceFields", housing: "housingFields" };

const tabs = [...document.querySelectorAll("[data-catalog-tab]")];
const panels = new Map(
  [...document.querySelectorAll("[data-catalog-panel]")].map(panel => [panel.dataset.catalogPanel, panel])
);
if (!tabs.length || tabs.some(tab => !catalogDefinitions[tab.dataset.catalogTab] || !panels.has(tab.dataset.catalogTab))) {
  throw new Error("公開資料頁面設定不完整。");
}

const app = initializeApp(firebaseConfig);
initializeAppCheck(app, {
  provider: new ReCaptchaV3Provider("6LcXU18tAAAAAG50yNTaHpCQlwnF8hZXJl1VydWr"),
  isTokenAutoRefreshEnabled: true,
});
const db = getFirestore(app);
const loaded = new Set();

// 各 tab 第一次被打開時才讀取資料
async function loadCatalog(key) {
  if (loaded.has(key)) return;
  loaded.add(key);
  const definition = catalogDefinitions[key];
  const panel = panels.get(key);
  const status = panel.querySelector(".public-catalog__status");
  const listings = panel.querySelector(".public-catalog__grid");
  try {
    const [snapshot, fields] = await Promise.all([
      getDocs(collection(db, definition.publicCollection)),
      loadFieldOrder(key, definition),
    ]);
    if (snapshot.empty) {
      status.textContent = "目前沒有公開資料。";
      return;
    }
    const cards = snapshot.docs.map(snap => {
      const record = snap.data();
      const card = renderListing(definition, fields, record);
      listings.append(card);
      return { card, record };
    });
    status.hidden = true;
    if (FILTER_FIELDS[key]) renderFilterChips(panel, cards, FILTER_FIELDS[key]);
  } catch (error) {
    loaded.delete(key);
    console.error(`讀取 ${definition.publicCollection} 失敗`, error);
    status.textContent = "目前無法載入資料，請稍後再試。";
  }
}

// 依後台「欄位管理」的排序排列欄位；讀不到排序時沿用預設順序
async function loadFieldOrder(key, definition) {
  const fields = definition.fields.filter(field => field.key !== definition.titleField);
  try {
    const snap = await getDoc(doc(db, FIELD_ORDER_COLLECTIONS[key], "columnOrder"));
    const order = snap.exists() ? snap.data().order ?? [] : [];
    const positions = new Map(order.map((fieldKey, index) => [fieldKey, index]));
    return [...fields].sort((a, b) =>
      (positions.get(a.key) ?? order.length) - (positions.get(b.key) ?? order.length));
  } catch (error) {
    console.warn("讀取欄位順序失敗，使用預設順序", error);
    return fields;
  }
}

function renderFilterChips(panel, cards, fieldKey) {
  const counts = new Map();
  cards.forEach(({ record }) => {
    const value = typeof record[fieldKey] === "string" ? record[fieldKey] : "";
    splitCatalogChoices(value).forEach(option => counts.set(option, (counts.get(option) ?? 0) + 1));
  });
  if (!counts.size) return;

  const group = document.createElement("div");
  group.className = "catalog-filter";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "依類型篩選");
  const options = [["", "全部", cards.length], ...[...counts].map(([option, count]) => [option, option, count])];
  options.forEach(([value, label, count]) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "catalog-chip";
    chip.dataset.filterValue = value;
    chip.setAttribute("aria-pressed", String(value === ""));
    chip.textContent = `${label} (${count})`;
    group.append(chip);
  });
  group.addEventListener("click", event => {
    const chip = event.target.closest(".catalog-chip");
    if (!chip) return;
    const selected = chip.dataset.filterValue;
    group.querySelectorAll(".catalog-chip").forEach(item =>
      item.setAttribute("aria-pressed", String(item === chip)));
    cards.forEach(({ card, record }) => {
      const value = typeof record[fieldKey] === "string" ? record[fieldKey] : "";
      card.hidden = Boolean(selected) && !splitCatalogChoices(value).includes(selected);
    });
  });
  panel.querySelector(".public-catalog__status").before(group);
}

function selectTab(key, { focus = false, updateUrl = true } = {}) {
  tabs.forEach(tab => {
    const active = tab.dataset.catalogTab === key;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    tab.classList.toggle("is-active", active);
    panels.get(tab.dataset.catalogTab).hidden = !active;
    if (active && focus) tab.focus();
  });
  if (updateUrl) {
    const url = new URL(window.location.href);
    url.hash = key === tabs[0].dataset.catalogTab ? "" : key;
    history.replaceState(null, "", url);
  }
  loadCatalog(key);
}

tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectTab(tab.dataset.catalogTab));
  tab.addEventListener("keydown", event => {
    let next = null;
    if (event.key === "ArrowRight") next = tabs[(index + 1) % tabs.length];
    else if (event.key === "ArrowLeft") next = tabs[(index - 1 + tabs.length) % tabs.length];
    else if (event.key === "Home") next = tabs[0];
    else if (event.key === "End") next = tabs[tabs.length - 1];
    if (!next) return;
    event.preventDefault();
    selectTab(next.dataset.catalogTab, { focus: true });
  });
});

// 支援 resources.html#housing 直接開啟住宿 tab
function tabFromHash() {
  const key = window.location.hash.slice(1);
  return panels.has(key) ? key : tabs[0].dataset.catalogTab;
}
selectTab(tabFromHash(), { updateUrl: false });
window.addEventListener("hashchange", () => selectTab(tabFromHash(), { updateUrl: false }));

function renderListing(definition, fields, record) {
  const title = record[definition.titleField] || definition.publicTitle;
  // 卡片固定顯示後台順序的前五個欄位，空白顯示「—」佔位；
  // 第六個以後只有填值的欄位才收進 pop up
  const hasValue = field => typeof record[field.key] === "string" && record[field.key].trim();
  const visible = fields.slice(0, VISIBLE_FIELD_COUNT);
  const extra = fields.slice(VISIBLE_FIELD_COUNT).filter(hasValue);
  const entries = [...visible, ...extra];
  const hasMore = extra.length > 0;

  const card = document.createElement("article");
  card.className = "public-listing";
  const heading = document.createElement("h2");
  heading.textContent = title;
  card.append(heading, renderDetails(visible, record));

  if (hasMore) {
    const more = document.createElement("button");
    more.type = "button";
    more.className = "public-listing__more";
    more.textContent = "展開更多";
    more.addEventListener("click", () => openDetail(title, entries, record, more));
    card.append(more);
  }
  return card;
}

function renderDetails(entries, record) {
  const details = document.createElement("dl");
  entries.forEach(field => {
    const raw = record[field.key];
    const value = typeof raw === "string" ? raw.trim() : "";
    const label = document.createElement("dt");
    label.textContent = field.label;
    const description = document.createElement("dd");
    const link = value ? createLink(field.link, value) : null;
    if (!value) {
      description.textContent = "—";
      description.classList.add("is-empty");
    } else if (link) {
      link.textContent = value;
      description.append(link);
    } else {
      description.textContent = value;
    }
    details.append(label, description);
  });
  return details;
}

// 「展開更多」pop up：顯示該筆資料的全部欄位
const detailDialog = document.getElementById("catalogDetail");
detailDialog?.addEventListener("click", event => {
  if (event.target === detailDialog || event.target.closest("[data-dialog-close]")) detailDialog.close();
});

function openDetail(title, entries, record, trigger) {
  if (!detailDialog) return;
  detailDialog.querySelector(".catalog-detail__title").textContent = title;
  detailDialog.querySelector(".catalog-detail__body").replaceChildren(renderDetails(entries, record));
  detailDialog.addEventListener("close", () => trigger.focus(), { once: true });
  detailDialog.showModal();
}

function createLink(type, value) {
  let href = "";
  if (type === "website") {
    try {
      const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
      if (url.protocol === "http:" || url.protocol === "https:") href = url.href;
    } catch {
      return null;
    }
  } else if (type === "email" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    href = `mailto:${value}`;
  } else if (type === "phone") {
    const number = value.replace(/[^\d+*#;,]/g, "");
    if (number) href = `tel:${number}`;
  }
  if (!href) return null;

  const link = document.createElement("a");
  link.href = href;
  if (type === "website") {
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  return link;
}
