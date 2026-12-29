/* ============================================================
   關於我們｜「原因 → 透過 → 實踐」捲動段落
   ------------------------------------------------------------
   文案全部來自 about-story-content.js（window.ABOUT_STORY），這裡不寫文案。
   電腦版與手機版共用同一份 DOM 與同一張 SVG，排列差異都在 about-story.css。

   圖的狀態寫在 svg[data-s="1"–"7"]：
     1–3 原因、4 透過、5–7 實踐（5 以後另外加 .do）
   ============================================================ */
(function () {
  const section = document.querySelector('.about-story');
  const root = section && section.querySelector('[data-about-story]');
  if (!root) return;

  const T = window.ABOUT_STORY;
  if (!T) {
    console.error('[about-story] 讀不到文案。請檢查 about-story-content.js 是否存在，以及引號、逗號、括號是否完整。');
    section.hidden = true;
    return;
  }

  /* ---------- 檢查數量 ----------
     數量不符時在 console 說明，畫面仍盡量顯示：多的不畫，少的留空。 */
  function fixed(list, count, name) {
    if (list.length !== count) {
      console.error(`[about-story] ${name} 必須是 ${count} 項，目前是 ${list.length} 項。請修改 about-story-content.js。`);
    }
    return list.slice(0, count);
  }
  const reasons = fixed(T.why.steps, 3, 'why.steps（原因）');
  const actions = fixed(T.how.items, 3, 'how.items（實踐）');
  const fields = fixed(T.fields, 8, 'fields（專業關顧扇形）');
  const resources = T.resources;
  if (resources.length < 4 || resources.length > 8) {
    console.error(`[about-story] resources（圓形資源）請放 4 到 8 項，目前是 ${resources.length} 項。請修改 about-story-content.js。`);
  }

  const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  /* ---------- 畫圖：600 × 600，圓心 (300, 300) ---------- */
  const C = 300;
  const ID = 'about-story-arc';
  const f1 = n => n.toFixed(1);
  const xy = (r, deg) => {
    const a = deg * Math.PI / 180;
    return [C + r * Math.cos(a), C + r * Math.sin(a)];
  };
  const pt = (r, deg) => xy(r, deg).map(f1).join(' ');
  const ring = (a, b, s, e) =>
    `M${pt(b, s)}A${b} ${b} 0 0 1 ${pt(b, e)}L${pt(a, e)}A${a} ${a} 0 0 0 ${pt(a, s)}Z`;
  const line = (r, q, deg, cls = '') => {
    const [a, b] = xy(r, deg), [c, d] = xy(q, deg);
    return `<line class="${cls}" x1="${f1(a)}" y1="${f1(b)}" x2="${f1(c)}" y2="${f1(d)}"/>`;
  };
  // .fu 是電腦版的兩行全名，.sh 是手機版簡稱，由 CSS 決定顯示哪一個
  const label = (p, x, y, size = 15, shortSize = 29) =>
    `<text class="fu" font-size="${size}" x="${f1(x)}" y="${f1(y - size * .27)}">${esc(p.lines[0])}</text>` +
    `<text class="fu" font-size="${size}" x="${f1(x)}" y="${f1(y + size * 1.07)}">${esc(p.lines[1] || '')}</text>` +
    `<text class="sh" font-size="${shortSize}" x="${f1(x)}" y="${f1(y + shortSize * .35)}">${esc(p.short)}</text>`;

  const angle = i => -90 + i * 360 / resources.length;
  // 步驟 1–3 的散落位置：在整齊的角度與半徑上各加一點固定偏移
  const loose = resources.map((_, i) => [
    angle(i) + [-7, 7, 2, -6, 6, 8, -4, -8][i % 8],
    [205, 236, 192, 238, 212, 238, 188, 236][i % 8],
  ]);

  function drawResource(p, i) {
    const [x, y] = xy(194, angle(i));
    const [lx, ly] = xy(loose[i][1], loose[i][0]);   // 散落
    const [ax, ay] = xy(236, angle(i));              // 接上平台
    return `<g class="res" style="--x:${f1(lx - x)}px;--y:${f1(ly - y)}px;--ax:${f1(ax - x)}px;--ay:${f1(ay - y)}px">` +
      `<circle cx="${f1(x)}" cy="${f1(y)}" r="47"/>${label(p, x, y)}</g>`;
  }
  function drawField(p, i) {
    const deg = -90 + i * 45;
    const [x, y] = xy(194, deg);
    return `<g class="sec"><path d="${ring(155, 233, deg - 22.5, deg + 22.5)}"/>${label(p, x, y, 17, 33)}</g>`;
  }
  function drawAction(w, i) {
    return `<g class="arc a${i}"><path d="${ring(235, 288, -150 + i * 120, -30 + i * 120)}"/>` +
      `<text font-size="23"><textPath href="#${ID}${i}" startOffset="50%">${esc(w.ring)}</textPath></text></g>`;
  }

  const N = T.inner;
  const figure = `<svg viewBox="0 0 600 600" data-s="1" role="img" aria-label="關顧同心圓，會隨捲動變化">
<defs>
<path id="${ID}0" d="M${pt(252, -170)}A252 252 0 0 1 ${pt(252, -10)}"/>
<path id="${ID}1" d="M${pt(269, 88)}A269 269 0 0 0 ${pt(269, -28)}"/>
<path id="${ID}2" d="M${pt(269, 208)}A269 269 0 0 0 ${pt(269, 92)}"/>
</defs>
<g class="rings">
<circle cx="300" cy="300" r="152"/><circle cx="300" cy="300" r="110"/><circle cx="300" cy="300" r="46"/>
<path d="M190 300H254M346 300H410"/>
<text class="big" font-size="21" x="300" y="177">${esc(N.sender)}</text>
<text class="big" font-size="20" x="300" y="231">${esc(N.self)}</text>
<text class="big" font-size="20" x="300" y="386">${esc(N.mutual)}</text>
<text font-size="22" x="300" y="296">${esc(N.center[0])}</text>
<text font-size="22" x="300" y="322">${esc(N.center[1])}</text>
</g>
<g class="ways">${loose.map(([deg, r]) => line(56, r - 54, deg)).join('')}</g>
<g class="link">${resources.map((_, i) => line(164, 190, angle(i))).join('')}${line(44, 134, 90, 'one')}</g>
<g class="plat">${actions.map(drawAction).join('')}
<text class="lab" font-size="37"><textPath href="#${ID}0" startOffset="50%">${esc(T.via.platformName)}</textPath></text></g>
${fields.map(drawField).join('')}
${resources.map(drawResource).join('')}
<g class="man"><circle cx="300" cy="276" r="17"/><path d="M268 336C268 288 332 288 332 336Z"/></g>
</svg>`;

  /* ---------- 文字：state 是該步驟對應的圖狀態 ---------- */
  const VIA = 4;
  const story = [
    ...reasons.map((s, i) => ({ state: 1 + i, kind: T.why.label, ...s })),
    { state: VIA, kind: T.via.label, title: T.via.title, text: T.via.text, note: T.via.mobileNote },
    ...actions.map((s, i) => ({ state: VIA + 1 + i, kind: `${T.how.label}：${T.via.label}${s.ring}`, ...s })),
  ];

  const stepHTML = s => `<article class="about-story__step" data-state="${s.state}">
<p class="about-story__kind">${esc(s.kind)}</p>
<h3>${esc(s.title)}</h3>
${s.reply ? `<p class="about-story__reply">回應「${esc(s.reply)}」</p>` : ''}
${s.text ? `<p>${esc(s.text)}</p>` : ''}
${s.note ? `<p class="about-story__note">${esc(s.note)}</p>` : ''}
${s.points && s.points.length ? `<ul>${s.points.map(p =>
    `<li><b>${esc(p.title)}</b><span>${esc(p.text)}</span></li>`).join('')}</ul>` : ''}
</article>`;

  const jumps = [[T.why.label, 1], [T.via.label, VIA], [T.how.label, VIA + 1]];

  root.innerHTML = `<header class="about-story__intro"><h2>${esc(T.title)}</h2></header>
<div class="about-story__body">
<div class="about-story__pin">
<div class="about-story__figure">${figure}</div>
<div class="about-story__nav" role="group" aria-label="跳到段落">${jumps.map(([text, state]) =>
    `<button type="button" data-go="${state}">${esc(text)}</button>`).join('')}</div>
</div>
<div class="about-story__steps">${story.map(stepHTML).join('')}</div>
</div>`;

  /* ---------- 捲動切換 ---------- */
  const body = root.querySelector('.about-story__body');
  const svg = root.querySelector('.about-story__figure svg');
  const steps = [...root.querySelectorAll('.about-story__step')];
  const buttons = [...root.querySelectorAll('.about-story__nav button')];
  const narrow = window.matchMedia('(max-width: 640px)');   // 與 about-story.css 同一個斷點
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  function show(state) {
    svg.dataset.s = state;
    svg.classList.toggle('do', state > VIA);
    steps.forEach(el => el.classList.toggle('is-on', +el.dataset.state === state));
    const part = state < VIA ? 0 : state === VIA ? 1 : 2;
    buttons.forEach((b, i) => b.setAttribute('aria-current', String(i === part)));
  }

  // 觸發線距離畫面頂端的百分比：手機版落在上半部的文字區，電腦版在中央
  const linePercent = () => (narrow.matches ? 30 : 49);

  // 目前步驟＝最後一個上緣已越過觸發線的步驟。直接看位置而不累計進出事件，
  // 所以往回捲、從其他段落跳進來、旋轉螢幕時都會得到正確的步驟。
  function sync() {
    const y = window.innerHeight * (linePercent() + .5) / 100;
    let hit = steps[0];
    for (const el of steps) {
      if (el.getBoundingClientRect().top > y) break;
      hit = el;
    }
    show(+hit.dataset.state);
  }

  let lineObserver;
  function watch() {
    if (lineObserver) lineObserver.disconnect();
    const p = linePercent();
    lineObserver = new IntersectionObserver(sync, { rootMargin: `-${p}% 0px -${99 - p}% 0px` });
    steps.forEach(el => lineObserver.observe(el));
    sync();
  }
  narrow.addEventListener('change', watch);
  watch();
  // 跳過整段（例如直接到頁尾）不會碰到觸發線，所以段落一進畫面就再對一次
  new IntersectionObserver(sync).observe(body);

  /* ---------- 跳轉按鈕 ---------- */
  function jumpTo(el) {
    const box = el.getBoundingClientRect();
    const offset = narrow.matches
      ? parseFloat(getComputedStyle(el).scrollMarginTop) || 0   // 停在頁首正下方
      : (window.innerHeight - box.height) / 2;                  // 停在畫面中央
    const top = Math.round(window.scrollY + box.top - offset);
    // 頁面有 Lenis 時交給它捲，否則原生捲動會跟它的補間互相拉扯
    if (window.__lenis) window.__lenis.scrollTo(top);
    else window.scrollTo({ top, behavior: calm.matches ? 'instant' : 'smooth' });
  }
  buttons.forEach(b => b.addEventListener('click', () => {
    const el = steps.find(s => s.dataset.state === b.dataset.go);
    if (el) jumpTo(el);
  }));
})();
