import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { initializeAppCheck, ReCaptchaV3Provider }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app-check.js";
import { collection, getDocs, getFirestore }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { catalogDefinitions } from "./catalog-schema.js";

const catalogKey = document.body.dataset.catalog;
const definition = catalogDefinitions[catalogKey];
const status = document.getElementById("catalogStatus");
const listings = document.getElementById("catalogListings");

if (!definition || !status || !listings) {
  throw new Error("公開資料頁面設定不完整。");
}

const app = initializeApp(firebaseConfig);
initializeAppCheck(app, {
  provider: new ReCaptchaV3Provider("6LcXU18tAAAAAG50yNTaHpCQlwnF8hZXJl1VydWr"),
  isTokenAutoRefreshEnabled: true,
});
const db = getFirestore(app);

try {
  const snapshot = await getDocs(collection(db, definition.publicCollection));
  if (snapshot.empty) {
    status.textContent = "目前沒有公開資料。";
  } else {
    snapshot.docs.forEach(document => renderListing(document.data()));
    status.hidden = true;
  }
} catch (error) {
  console.error(`讀取 ${definition.publicCollection} 失敗`, error);
  status.textContent = "目前無法載入資料，請稍後再試。";
}

function renderListing(record) {
  const card = document.createElement("article");
  card.className = "public-listing";
  const heading = document.createElement("h2");
  heading.textContent = record[definition.titleField] || definition.publicTitle;
  card.append(heading);

  const details = document.createElement("dl");
  definition.fields.forEach(field => {
    const value = record[field.key];
    if (typeof value !== "string" || !value.trim()) return;

    const label = document.createElement("dt");
    label.textContent = field.label;
    const description = document.createElement("dd");
    const link = createLink(field.link, value);
    if (link) {
      link.textContent = value;
      description.append(link);
    } else {
      description.textContent = value;
    }
    details.append(label, description);
  });
  card.append(details);
  listings.append(card);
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
