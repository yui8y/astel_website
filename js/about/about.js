import { characters, relation } from './about-data.js';

// 決まったクラスの要素を作って、親に入れる（文字は textContent で安全に）
function make(tag, className, parent, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  if (parent) parent.appendChild(el);
  return el;
}

function image(src, alt, className, parent) {
  const img = make('img', className, parent);
  img.src = src;
  img.alt = alt;
  img.decoding = 'async';
  return img;
}

// 改行（\n）ごとに段落を分ける。split の段落は、あとで「1行ずつ出す」
function paragraphs(text, parent) {
  text.split('\n').filter(Boolean).forEach((line) => make('p', 'text split', parent, line));
}

// =====================================================================
// 1行ずつ出す
//   .split  … 段落を、画面で見たときの1行ごとに <span class="line"> に分ける
//   .reveal … プロフィールの1行など、ひとかたまりで出すもの
// =====================================================================
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const lineObserver = ('IntersectionObserver' in window && !reduceMotion)
  ? new IntersectionObserver((entries) => {
    // 同時に画面に入った行は、上から少しずつ遅らせて出す
    entries.filter((e) => e.isIntersecting).forEach((e, i) => {
      e.target.style.transitionDelay = `${i * 90}ms`;
      e.target.classList.add('is-shown');
      lineObserver.unobserve(e.target);
    });
  }, { threshold: 0.2, rootMargin: '0px 0px -8% 0px' })
  : null;

function watch(line) {
  if (lineObserver) lineObserver.observe(line);
  else line.classList.add('is-shown');
}

// 1文字ずつ並べて、高さ（offsetTop）が変わったところを改行とみなす
function splitLines(p) {
  const text = p.dataset.text ?? p.textContent;
  p.dataset.text = text;
  const shownBefore = p.querySelector('.line.is-shown') !== null;   // 組み直す前に出ていたか
  const chars = Array.from(text).map((ch) => {
    const s = document.createElement('span');
    s.textContent = ch;
    return s;
  });
  p.replaceChildren(...chars);

  const lines = [];
  let top = null;
  for (const s of chars) {
    if (s.offsetTop !== top) { lines.push(''); top = s.offsetTop; }
    lines[lines.length - 1] += s.textContent;
  }
  p.replaceChildren(...lines.map((t) => {
    const line = make('span', 'line', null, t);
    if (shownBefore) line.classList.add('is-shown');
    else watch(line);
    return line;
  }));
  p.dataset.width = String(p.clientWidth);
}

// 見えている場所だけ準備する（隠れている所は大きさが分からないので、開いたときに）
function prepareReveal(root) {
  root.querySelectorAll('.split').forEach((p) => {
    if (p.offsetParent !== null && p.dataset.width !== String(p.clientWidth)) splitLines(p);
  });
  root.querySelectorAll('.reveal:not(.line)').forEach((el) => {
    if (el.offsetParent === null) return;
    el.classList.add('line');
    watch(el);
  });
}

// 画面の幅が変わったら、行を組み直す
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => prepareReveal(document), 200);
});

// =====================================================================
// ① キャラクター：二人の絵
//   押した場所に「どちらの絵の色があるか」を調べて、その子の詳細を開く。
// =====================================================================
const MASK_SCALE = 1 / 8;          // 当たり判定用に、小さく縮めた透明度の地図を作る（軽くするため）
const masks = new Map();           // id → { w, h, alpha, box, ratio }

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// 絵の「色がある所」の地図と、描いてある範囲（box：もとの絵に対する 0〜1 の割合）
function makeMask(img) {
  const w = Math.max(1, Math.round(img.naturalWidth * MASK_SCALE));
  const h = Math.max(1, Math.round(img.naturalHeight * MASK_SCALE));
  const ctx = Object.assign(document.createElement('canvas'), { width: w, height: h })
    .getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Uint8Array(w * h);
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let i = 0; i < w * h; i++) {
    alpha[i] = data[i * 4 + 3];
    if (alpha[i] > 24) {
      const x = i % w, y = (i / w) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  const box = { x: x0 / w, y: y0 / h, w: (x1 - x0 + 1) / w, h: (y1 - y0 + 1) / h };
  return { w, h, alpha, box, ratio: img.naturalWidth / img.naturalHeight };
}

// 絵の box の範囲だけを見せる枠（絵のファイルはそのまま、はみ出しを隠すだけ）
function cropFrame(className, parent, box, ratio) {
  const frame = make('div', className, parent);
  frame.style.aspectRatio = `${box.w * ratio} / ${box.h}`;
  frame.style.setProperty('--r', String(box.w * ratio / box.h));
  return frame;
}
function placeIn(img, box) {
  img.style.width = `${100 / box.w}%`;
  img.style.left = `${-box.x / box.w * 100}%`;
  img.style.top = `${-box.y / box.h * 100}%`;
}

async function renderDuo() {
  const holder = document.getElementById('duo-box');
  const imgs = await Promise.all(characters.map((c) => loadImage(c.visual)));
  imgs.forEach((img, i) => masks.set(characters[i].id, makeMask(img)));

  const boxes = characters.map((c) => masks.get(c.id).box);
  const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
  const all = {
    x, y,
    w: Math.max(...boxes.map((b) => b.x + b.w)) - x,
    h: Math.max(...boxes.map((b) => b.y + b.h)) - y,
  };
  const duo = cropFrame('duo', holder, all, masks.get(characters[0].id).ratio);

  const layers = new Map();
  [...characters].reverse().forEach((c) => {     // 配列の先頭の子をいちばん手前に（アステルが手前）
    const img = image(c.visual, '', 'crop-img', duo);
    placeIn(img, all);
    layers.set(c.id, img);
  });

  // 見えないボタン：キーボード（Tab キー）や読み上げでも、詳細を開けるように
  for (const c of characters) {
    const b = make('button', 'sr-only', holder, `${c.name}の詳細を見る`);
    b.type = 'button';
    b.addEventListener('click', () => openDetail(c.id));
    b.addEventListener('focus', () => highlight(c.id));
    b.addEventListener('blur', () => highlight(null));
  }

  // 押した場所に、どの子が描かれているか（手前の子から順に調べる）
  const whoIsAt = (event) => {
    const r = duo.getBoundingClientRect();
    const fx = all.x + (event.clientX - r.left) / r.width * all.w;
    const fy = all.y + (event.clientY - r.top) / r.height * all.h;
    for (const c of characters) {
      const m = masks.get(c.id);
      const mx = Math.floor(fx * m.w), my = Math.floor(fy * m.h);
      if (mx >= 0 && my >= 0 && mx < m.w && my < m.h && m.alpha[my * m.w + mx] > 24) return c.id;
    }
    return null;
  };

  function highlight(id) {
    duo.classList.toggle('is-picking', id !== null);
    for (const [cid, img] of layers) img.classList.toggle('is-hover', cid === id);
  }

  duo.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;     // スマホは、なぞっても反応させない
    const id = whoIsAt(event);
    duo.style.cursor = id ? 'pointer' : '';
    highlight(id);
  });
  duo.addEventListener('pointerleave', () => highlight(null));
  duo.addEventListener('click', (event) => {
    const id = whoIsAt(event);
    if (id) openDetail(id);
  });

  holder.classList.add('is-ready');                // 絵がそろってから、ふわっと出す
}

// ===== キャラクターの詳細 =====
const duoBox = document.getElementById('duo-box');
const detail = document.getElementById('detail');

function openDetail(id) {
  const c = characters.find((x) => x.id === id);
  if (!c) return;
  detail.replaceChildren();
  detail.style.setProperty('--accent', c.color);

  const back = make('button', 'detail-back', detail, '← 二人に戻る');
  back.type = 'button';
  back.addEventListener('click', closeDetail);

  const layout = make('div', 'detail-layout', detail);
  const m = masks.get(c.id);
  if (m) placeIn(image(c.visual, c.name, 'crop-img', cropFrame('detail-visual', layout, m.box, m.ratio)), m.box);

  const body = make('div', 'detail-body', layout);
  const name = make('h2', 'chara-name', body, c.name);
  make('span', 'chara-en', name, c.en);
  if (c.catchphrase) make('p', 'chara-catch split', body, c.catchphrase);

  const facts = make('dl', 'chara-facts', body);
  for (const [label, value] of c.facts) {
    const row = make('div', 'fact reveal', facts);
    make('dt', '', row, label);
    make('dd', '', row, value);
  }
  paragraphs(c.text, body);

  duoBox.hidden = true;
  detail.hidden = false;
  window.scrollTo(0, 0);
  history.replaceState(null, '', `#${c.id}`);      // #astel などで、この子の詳細を直接開ける
  document.fonts.ready.then(() => prepareReveal(detail));
}

function closeDetail() {
  detail.hidden = true;
  duoBox.hidden = false;
  window.scrollTo(0, 0);
  history.replaceState(null, '', '#characters');
}

// =====================================================================
// ② 関係性
// =====================================================================
function renderRelation() {
  const box = document.getElementById('relation-body');
  const [astel, outis] = characters;

  // 図：アステル ⇄ ウーティス（矢印の上に、呼び方）
  const chart = make('div', 'rel-chart', box);
  const person = (c) => {
    const p = make('div', 'rel-person', chart);
    image(c.image, '', 'rel-icon', p);
    make('span', 'rel-name', p, c.name);
  };
  person(astel);
  const arrows = make('div', 'rel-arrows', chart);
  make('span', 'rel-arrow rel-arrow--right', arrows, `「${relation.call.astelToOutis}」`);
  make('span', 'rel-arrow rel-arrow--left', arrows, `「${relation.call.outisToAstel}」`);
  person(outis);
  if (relation.status) make('p', 'rel-status reveal', box, relation.status);

  // それぞれから見た相手
  const views = make('div', 'rel-views', box);
  const view = (title, text) => {
    const col = make('div', 'rel-view', views);
    make('h3', 'rel-view-title', col, title);
    paragraphs(text, col);
  };
  view(`${astel.name} → ${outis.name}`, relation.astelToOutis);
  view(`${outis.name} → ${astel.name}`, relation.outisToAstel);

  // はじまりのことば
  if (relation.first?.length) {
    const first = make('figure', 'rel-first', box);
    make('figcaption', 'rel-first-title', first, 'はじまりのことば');
    for (const [who, line] of relation.first) {
      const q = make('blockquote', 'rel-line reveal', first, `「${line}」`);
      make('cite', 'rel-who', q, who);
    }
  }
}

// =====================================================================
// タブ：押したパネルだけを見せる
// =====================================================================
function setupTabs() {
  const tabs = [...document.querySelectorAll('.tab')];
  const select = (tab, { focus = false, hash = true } = {}) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;                      // キーボードは選ばれているタブにだけ止まる
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    }
    const panelId = tab.getAttribute('aria-controls');
    if (focus) tab.focus();
    if (hash) {
      if (panelId === 'characters' && !detail.hidden) closeDetail();   // Characters を押したら二人の絵に戻る
      window.scrollTo(0, 0);
      history.replaceState(null, '', `#${panelId}`);
    }
    document.fonts.ready.then(() => prepareReveal(document.getElementById(panelId)));
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (event) => {     // ← → キーで隣のタブへ
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (step) select(tabs[(i + step + tabs.length) % tabs.length], { focus: true });
    });
  });

  // URL の #relation や #astel から、最初に開く場所を決める
  const wanted = location.hash.slice(1);
  const isCharacter = characters.some((c) => c.id === wanted);
  const first = tabs.find((t) => t.getAttribute('aria-controls') === wanted) ?? tabs[0];
  select(first, { hash: false });
  return isCharacter ? wanted : null;
}

renderRelation();
const startCharacter = setupTabs();
renderDuo()
  .then(() => { if (startCharacter) openDetail(startCharacter); })
  .catch(() => duoBox.classList.add('is-ready'));