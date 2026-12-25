import { hero, gallery, characters, relation, songs } from './about-data.js';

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
  img.loading = 'lazy';                // 画面に近づいてから読み込む（ページが軽くなる）
  img.decoding = 'async';
  return img;
}

// 改行（\n）ごとに段落を分ける
function paragraphs(text, parent, className = 'text') {
  text.split('\n').filter(Boolean).forEach((line) => make('p', className, parent, line));
}

// ===== ① キャラクターイメージ =====
function renderHero() {
  const box = document.getElementById('hero');
  const visual = make('div', 'hero-visual', box);
  if (hero.image) {
    const img = image(hero.image, `${hero.title}のイメージ`, 'hero-image', visual);
    img.loading = 'eager';             // 最初に見える絵なので、すぐ読み込む
  } else {
    // 絵が届くまでは、二人のエンブレムを並べる
    for (const c of characters) image(c.image, c.name, 'hero-emblem', visual);
  }
  make('h1', 'hero-title', box, hero.title);
  make('p', 'hero-sub', box, hero.sub);
}

// ===== ② ギャラリー（インスタ投稿風） =====
const LIKE_KEY = 'about-likes';
function loadLikes() {
  try { return new Set(JSON.parse(localStorage.getItem(LIKE_KEY)) ?? []); } catch { return new Set(); }
}
function saveLikes(likes) {
  try { localStorage.setItem(LIKE_KEY, JSON.stringify([...likes])); } catch { /* 保存できなくても動く */ }
}

function renderGallery() {
  const grid = document.getElementById('gallery-grid');
  gallery.forEach((post, i) => {
    const button = make('button', 'post', grid);
    button.type = 'button';
    button.setAttribute('aria-label', `${post.caption}（${post.date}）を開く`);
    image(post.src, '', 'post-image', button);
    make('span', 'post-caption', button, post.caption);   // ホバーで出るひとこと
    button.addEventListener('click', () => openViewer(i));
  });
}

// 大きく見る画面
const viewer = document.getElementById('viewer');
const likes = loadLikes();
let current = 0;

function openViewer(index) {
  current = (index + gallery.length) % gallery.length;
  const post = gallery[current];
  viewer.replaceChildren();

  const figure = make('figure', 'viewer-figure', viewer);
  image(post.src, post.caption, 'viewer-image', figure).loading = 'eager';

  const side = make('div', 'viewer-side', viewer);
  make('p', 'viewer-caption', side, post.caption);
  if (post.tags?.length) make('p', 'viewer-tags', side, post.tags.map((t) => `#${t}`).join('  '));
  make('p', 'viewer-date', side, post.date);

  // いいね（その人のブラウザにだけ保存）
  const like = make('button', 'viewer-like', side);
  like.type = 'button';
  const key = post.src;
  const setLike = () => {
    const on = likes.has(key);
    like.textContent = on ? '♥ いいね済み' : '♡ いいね';
    like.setAttribute('aria-pressed', String(on));
  };
  like.addEventListener('click', () => {
    if (likes.has(key)) likes.delete(key); else likes.add(key);
    saveLikes(likes);
    setLike();
  });
  setLike();

  // 前へ・次へ・閉じる
  const controls = make('div', 'viewer-controls', side);
  const prev = make('button', 'viewer-button', controls, '← 前へ');
  const next = make('button', 'viewer-button', controls, '次へ →');
  const close = make('button', 'viewer-button', controls, '閉じる');
  for (const b of [prev, next, close]) b.type = 'button';
  prev.addEventListener('click', () => openViewer(current - 1));
  next.addEventListener('click', () => openViewer(current + 1));
  close.addEventListener('click', () => viewer.close());

  if (!viewer.open) viewer.showModal();     // Esc キーで閉じる・後ろを触れなくする、はブラウザがやってくれる
  close.focus();
}

viewer.addEventListener('click', (event) => {
  if (event.target === viewer) viewer.close();   // 外側（暗いところ）を押したら閉じる
});
viewer.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft') openViewer(current - 1);
  if (event.key === 'ArrowRight') openViewer(current + 1);
});

// ===== ③ キャラクター紹介 =====
function renderCharacters() {
  const list = document.getElementById('character-list');
  for (const c of characters) {
    const article = make('article', 'chara', list);
    article.style.setProperty('--accent', c.color);
    image(c.image, c.name, 'chara-image', article);

    const body = make('div', 'chara-body', article);
    const name = make('h3', 'chara-name', body, c.name);
    make('span', 'chara-en', name, c.en);
    if (c.catchphrase) make('p', 'chara-catch', body, c.catchphrase);

    const facts = make('dl', 'chara-facts', body);
    for (const [label, value] of c.facts) {
      const row = make('div', 'fact', facts);
      make('dt', '', row, label);
      make('dd', '', row, value);
    }
    paragraphs(c.text, body);
  }
}

// ===== ④ 関係性 =====
function renderRelation() {
  const box = document.getElementById('relation-body');

  // 図：アステル ⇄ ウーティス（矢印の上下に、呼び方）
  const chart = make('div', 'rel-chart', box);
  const [astel, outis] = characters;
  const person = (c) => {
    const p = make('div', 'rel-person', chart);
    p.style.setProperty('--accent', c.color);
    image(c.image, '', 'rel-icon', p);
    make('span', 'rel-name', p, c.name);
  };
  person(astel);
  const arrows = make('div', 'rel-arrows', chart);
  make('span', 'rel-arrow rel-arrow--right', arrows, `「${relation.call.astelToOutis}」`);
  make('span', 'rel-arrow rel-arrow--left', arrows, `「${relation.call.outisToAstel}」`);
  person(outis);
  if (relation.status) make('p', 'rel-status', box, relation.status);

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
      const q = make('blockquote', 'rel-line', first, `「${line}」`);
      make('cite', 'rel-who', q, who);
    }
  }
}

// ===== ⑤ イメソン =====
function renderSongs() {
  const list = document.getElementById('song-list');
  for (const song of songs) {
    const li = make('li', 'song', list);
    const head = make('div', 'song-head', li);
    make('span', 'song-title', head, song.title);
    make('span', 'song-artist', head, song.artist);
    if (song.who) make('span', 'song-who', head, song.who);
    if (song.comment) make('p', 'song-comment', li, song.comment);
    if (song.url) {
      const link = make('a', 'song-link', li, '聴く ↗');
      link.href = song.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';  // 開いた先のページから、このページを操作させない
    }
  }
}

// ===== タブ：押したパネルだけを見せる =====
function setupTabs() {
  const tabs = [...document.querySelectorAll('.tab')];
  const select = (tab, focus = false) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;                       // キーボードは選ばれているタブにだけ止まる
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    }
    if (focus) tab.focus();
    window.scrollTo(0, 0);                            // 切り替えたら、いつも一番上から
    history.replaceState(null, '', `#${tab.getAttribute('aria-controls')}`);   // リロードしても同じタブ（ジャンプはしない）
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (event) => {      // ← → キーで隣のタブへ
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (step) select(tabs[(i + step + tabs.length) % tabs.length], true);
    });
  });
  // URLの #gallery などから、最初に開くタブを決める
  const first = tabs.find((t) => `#${t.getAttribute('aria-controls')}` === location.hash) ?? tabs[0];
  select(first);
}

renderHero();
renderGallery();
renderCharacters();
renderRelation();
renderSongs();
setupTabs();