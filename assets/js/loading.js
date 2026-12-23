/* 全站載入畫面。放在 <body> 的第一行、不要加 defer / async，
   才會在內容出現之前就蓋上去；由 JS 插入，沒有 JS 時就不會卡住整頁。
   樣式在 assets/css/water-figure.css。 */
(function () {
  const MIN = 3000;    // 至少顯示（毫秒）
  const MAX = 10000;   // 最多顯示，避免某個資源卡住時一直停在這裡
  const FADE = 600;    // 與 CSS 的淡出時間一致

  // 只在「進站」或重新整理時顯示；站內換頁、上一頁不顯示，
  // 否則每點一個連結都要等 3 秒。想每頁都顯示就把這段拿掉。
  const nav = performance.getEntriesByType("navigation")[0];
  const type = nav ? nav.type : "navigate";
  const internal = document.referrer.startsWith(location.origin + "/");
  if (type === "back_forward" || (type !== "reload" && internal)) return;

  const FIGURE = "M13 84C27 68 45 46 45 26C45 17 40 12 33 12C26 12 21 17 21 26C21 40 33 46 43 56C51 64 53 74 62 74C71 74 72 60 83 60";
  const root = document.documentElement;
  const box = document.createElement("div");
  box.className = "site-loading";
  box.setAttribute("role", "status");
  box.innerHTML = `
    <svg viewBox="0 0 96 96" aria-hidden="true">
      <path class="site-loading__track" d="${FIGURE}"/>
      <path class="site-loading__flow" pathLength="100" d="${FIGURE}"/>
      <path class="site-loading__drop" d="M83 60C82 62.6 79.6 64.6 79.6 67.2A3.4 3.4 0 0 0 86.4 67.2C86.4 64.6 84 62.6 83 60Z"/>
      <ellipse class="site-loading__ring" cx="83" cy="91" rx="10" ry="3"/>
    </svg>
    <p>載入中</p>`;
  document.body.prepend(box);
  root.classList.add("is-site-loading");

  const start = performance.now();
  let done = false;

  function hide() {
    if (done) return;
    done = true;
    box.classList.add("is-done");
    setTimeout(() => {
      box.remove();
      const width = root.clientWidth;
      root.classList.remove("is-site-loading");
      // 捲軸回來會讓版面變窄，通知 ScrollTrigger 等重新量測
      if (root.clientWidth !== width) window.dispatchEvent(new Event("resize"));
    }, FADE);
  }
  function whenLoaded() {
    setTimeout(hide, Math.max(0, MIN - (performance.now() - start)));
  }

  if (document.readyState === "complete") whenLoaded();
  else window.addEventListener("load", whenLoaded, { once: true });
  setTimeout(hide, MAX);
})();
