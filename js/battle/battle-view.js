import { createBattle } from './battle.js';
import { CARDS, TYPES } from './cards.js';
import { profiles } from '../crew/crew-data.js';

const NAMES = { astel: 'アステル', outis: 'ウーティス' };
const ICONS = { astel: 'images/Astel_Icon_1.png', outis: 'images/Outis_Icon_1.png' };
const SVG_NS = 'http://www.w3.org/2000/svg';

// 戦うときの絵（無いキャラはエンブレムのまま）。faces：絵が向いている方向
const OUTIS = 'images/Outis_battle/LCB_Sinner_Outis';
const SPRITES = {
  outis: {
    faces: 'right',
    idle:   `${OUTIS}_Idle_Animation.gif`,   // ふだん
    move:   `${OUTIS}_Moving_Sprite.png`,    // 近づく
    attack: `${OUTIS}_Moving_Sprite.png`,    // 攻撃（攻撃の絵が届いたら差し替え）
    guard:  `${OUTIS}_Guard_Sprite.png`,     // 防御
    evade:  `${OUTIS}_Evade_Sprite.png`,     // 回避
    hurt:   `${OUTIS}_Hurt_Sprite.png`,      // 被弾
    // 攻撃のモーション（1枚の絵に、コマが横に並んでいる）
    // 攻撃ダイスを振るたびに、上から順に次のモーションへ（同じ動きが続かないように）
    motions: [
      { sheet: `${OUTIS}_Slash_Sheet.webp`,  frames: 9, w: 854,  h: 379, ms: 720 },   // 振りかぶって横に斬る
      { sheet: `${OUTIS}_Pierce_Sheet.webp`, frames: 5, w: 1018, h: 379, ms: 400 },   // 突き
      { sheet: `${OUTIS}_Swing_Sheet.webp`,  frames: 6, w: 660,  h: 379, ms: 480 },   // 振り抜き
    ],
  },
};

// 絵を先に読み込んでおく（切り替えた瞬間に、一瞬消えないように）
for (const sprite of Object.values(SPRITES)) {
  for (const [key, src] of Object.entries(sprite)) {
    if (typeof src === 'string' && key !== 'faces') new Image().src = src;
  }
  for (const motion of sprite.motions ?? []) new Image().src = motion.sheet;
}

// 勝負のあとのひとこと
const ENDINGS = {
  astel: {
    win:  [['outis', '……ふん。今回は、私の負けを認めよう。'], ['astel', 'やったぁ。ウー、もう一回する？']],
    lose: [['outis', '詰めが甘い。次は、もっと考えて動け。'], ['astel', 'ん……星の機嫌がわるかっただけだもん']],
  },
  outis: {
    win:  [['outis', '当然の結果だ。'], ['astel', 'ウーは、こういうときだけ、すごく楽しそう。']],
    lose: [['astel', 'ふふ。わたしの勝ち。'], ['outis', '……次は負けん。もう一回だ']],
  },
};

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, reduceMotion ? 0 : ms));

function animate(el, keyframes, options) {
  if (reduceMotion || !el) return Promise.resolve();
  return el.animate(keyframes, { easing: 'ease-out', ...options }).finished;
}

// 決まったクラスの要素を作って、親に入れる（文字は textContent で安全に）
function make(tag, className, parent, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  if (parent) parent.appendChild(el);
  return el;
}

function makeIcon(id, parent, className) {
  const img = make('img', className, parent);
  img.src = ICONS[id];
  img.alt = '';
  return img;
}

function rank(card) {
  if (card.cost >= 3) return 'limited';
  if (card.cost === 2) return 'hardcover';
  return 'paperback';
}

// ===== ダイスの種類のアイコン（SVG） =====
const ICON_PATHS = {
  slash:  'M4 19C11 17 17 11 19 4C21 12 14 19 4 19Z',                                   // 三日月の斬撃
  pierce: 'M2 11h9V8l11 4-11 4v-3H2z',                                                  // 突きの矢じり
  blunt:  'M12 2l2 6 6-2-3 6 5 3-6 1 1 6-5-4-5 4 1-6-6-1 5-3-3-6 6 2z',                 // 打撃の衝撃
  block:  'M12 2l8 3v7c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V5z',                           // 盾
  evade:  'M3 17c4-7 10-9 16-8l-1-4 5 6-6 5 1-4c-5-1-10 1-15 5z',                        // 身をかわす
};

function typeIcon(type, parent, className) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add(className);
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', ICON_PATHS[type]);
  svg.appendChild(path);
  parent.appendChild(svg);
  return svg;
}

// ===== 戦闘ページ（トランプ風のカード） =====
function renderPage(cardId, parent, { tag = 'button', owner } = {}) {
  const card = CARDS[cardId];
  const el = make(tag, `page page--${rank(card)}`, parent);
  if (tag === 'button') el.type = 'button';
  const diceText = card.dice.map((d) => `${TYPES[d.type].label}${d.min}から${d.max}`).join('、');
  el.setAttribute('aria-label', `${card.name}。コスト${card.cost}。${diceText}`);

  // 左上の角：コスト（トランプの数字）と、ダイスの種類（トランプのマーク）
  const corner = make('span', 'page-corner', el);
  make('span', 'page-cost', corner, String(card.cost));
  const list = make('ul', 'page-dice', corner);
  card.dice.forEach((d) => {
    const li = make('li', `pdie pdie--${d.type}`, list);
    typeIcon(d.type, li, 'pdie-icon');
    make('span', 'pdie-range', li, `${d.min}-${d.max}`);
  });

  // 右下の角：トランプみたいに、さかさまの飾り（数字と1つ目のマークだけ）
  const mirror = make('span', 'page-corner page-corner--mirror', el);
  mirror.setAttribute('aria-hidden', 'true');
  make('span', 'page-cost', mirror, String(card.cost));
  typeIcon(card.dice[0].type, make('span', `mirror-suit pdie--${card.dice[0].type}`, mirror), 'pdie-icon');

  // 真ん中の絵：cards.js に art があればそれ、無ければ持ち主のエンブレム
  const art = make('span', 'page-art', el);
  const img = make('img', card.art ? 'page-art-img' : 'page-art-img is-emblem', art);
  img.src = card.art || ICONS[owner];
  img.alt = '';

  // 下の技名
  make('span', 'page-name', el, card.name);
  return el;
}

// ===== 左上・右上のパネル（肖像・名前・感情レベル・光） =====
function createPanel(parent, fighter, side) {
  const box = make('section', `panel panel--${side}`, parent);
  box.style.setProperty('--accent', profiles[fighter.id].color);
  const portrait = make('div', 'panel-portrait', box);
  makeIcon(fighter.id, portrait, 'panel-icon');

  const body = make('div', 'panel-body', box);
  const head = make('div', 'panel-head', body);
  make('span', 'panel-name', head, NAMES[fighter.id]);
  const emotion = make('span', 'panel-emotion', head);

  const light = make('div', 'panel-light', body);

  function set({ staggered }) {
    box.classList.toggle('is-staggered', staggered);
  }

  function update(lightValue = fighter.light) {
    set(fighter);
    emotion.textContent = `感情レベル ${fighter.emotion}`;
    light.replaceChildren();
    light.setAttribute('aria-label', `光 ${lightValue} / ${fighter.maxLight}`);
    for (let i = 0; i < fighter.maxLight; i++) make('span', i < lightValue ? 'light is-on' : 'light', light);
  }

  return { box, set, update };
}

// ===== 足もとの輪：体力（赤・左）と混乱抵抗（黄・右） =====
function createFootGauge(parent, fighter) {
  const W = 160;
  const H = 46;
  const cx = W / 2;
  const cy = H / 2;
  const rx = W / 2 - 6;
  const ry = H / 2 - 6;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'foot');
  svg.setAttribute('aria-hidden', 'true');

  const arc = (className, d) => {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('class', className);
    path.setAttribute('d', d);
    path.setAttribute('pathLength', '100');   // 長さを 100 として扱う（％で伸び縮みさせやすい）
    svg.appendChild(path);
    return path;
  };
  // 輪全体（うっすら）、内側の小さな輪
  arc('foot-ring', `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}`);
  arc('foot-core', `M${cx - 18} ${cy}A18 6 0 1 0 ${cx + 18} ${cy}A18 6 0 1 0 ${cx - 18} ${cy}`);
  // 手前の半分：左端 → 真下 が体力、右端 → 真下 が混乱抵抗
  const hpBack = arc('foot-back', `M${cx - rx} ${cy}A${rx} ${ry} 0 0 0 ${cx} ${cy + ry}`);
  const stBack = arc('foot-back', `M${cx + rx} ${cy}A${rx} ${ry} 0 0 1 ${cx} ${cy + ry}`);
  const hpArc = arc('foot-hp', hpBack.getAttribute('d'));
  const stArc = arc('foot-stagger', stBack.getAttribute('d'));
  parent.appendChild(svg);

  const hpNum = make('span', 'foot-num foot-num--hp', parent);
  const stNum = make('span', 'foot-num foot-num--stagger', parent);

  function set({ hp, stagger, staggered }) {
    hpArc.style.strokeDasharray = `${(hp / fighter.maxHp) * 100} 100`;
    stArc.style.strokeDasharray = `${(stagger / fighter.maxStagger) * 100} 100`;
    hpNum.textContent = String(hp);
    stNum.textContent = staggered ? '混乱' : String(stagger);
    parent.classList.toggle('is-staggered', staggered);
  }
  return { set };
}

// ===== マッチ中のページ表示（キャラの横に出る） =====
function createClashCard(parent, cardId, side, owner) {
  const card = CARDS[cardId];
  const box = make('div', `clash-card clash-card--${side} page--${rank(card)}`, parent);

  // 左上：いま振っているダイスの範囲と、出た目
  const roll = make('div', 'cc-roll', box);
  const range = make('span', 'cc-range', roll);
  const hex = make('span', 'cc-hex', roll);
  const value = make('span', 'cc-value', hex);

  // 名前とダイスの並び、その下に絵
  const main = make('div', 'cc-main', box);
  const banner = make('div', 'cc-banner', main);
  make('span', 'cc-name', banner, card.name);
  const list = make('ul', 'cc-dice', banner);
  const items = card.dice.map((d) => {
    const li = make('li', `cc-die pdie--${d.type}`, list);
    typeIcon(d.type, li, 'cc-die-icon');
    return li;
  });
  const art = make('div', 'cc-art', main);
  const img = make('img', card.art ? 'cc-art-img' : 'cc-art-img is-emblem', art);
  img.src = card.art || ICONS[owner];
  img.alt = '';

  animate(box, [
    { opacity: 0, transform: `translateX(${side === 'player' ? -30 : 30}px)` },
    { opacity: 1, transform: 'none' },
  ], { duration: 260 });

  // 振る：数字をパラパラ回してから、出た目で止める
  async function show(index, result, won) {
    const die = card.dice[index];
    items.forEach((li, k) => {
      li.classList.toggle('is-active', k === index);
      li.classList.toggle('is-used', k < index);
    });
    hex.className = `cc-hex pdie--${die.type}`;
    range.textContent = `${die.min}~${die.max}`;
    box.classList.remove('is-won', 'is-lost');
    if (!reduceMotion) {
      for (let i = 0; i < 6; i++) {
        value.textContent = String(die.min + Math.floor(Math.random() * (die.max - die.min + 1)));
        await wait(45);
      }
    }
    value.textContent = String(result);
    animate(hex, [{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 220 });
    if (won === true) box.classList.add('is-won');
    if (won === false) box.classList.add('is-lost');
  }

  function remove() {
    animate(box, [{ opacity: 1 }, { opacity: 0 }], { duration: 200 }).then(() => box.remove());
    if (reduceMotion) box.remove();
  }
  return { show, remove };
}

// ===== 手札：扇形 =====
function layoutFan(hand) {
  const cards = [...hand.children];
  const n = cards.length;
  if (n === 0) return;
  const cardW = cards[0].offsetWidth;
  const step = Math.min(cardW * 0.78, (hand.clientWidth - cardW) / Math.max(1, n - 1));
  cards.forEach((card, i) => {
    const t = i - (n - 1) / 2;
    card.style.setProperty('--x', `${t * step}px`);
    card.style.setProperty('--y', `${t * t * 5}px`);
    card.style.setProperty('--r', `${t * 6}deg`);
    card.style.setProperty('--i', i);
  });
}

// ===== 画面全体 =====
// spots：3Dの舞台で、二人が立つ場所（画面の座標）を教えてくれる関数
export function startBattleView(root, { spots } = {}) {
  let cleanup = () => {};
  showSelect();

  // ---- 相手を選ぶ ----
  function showSelect() {
    cleanup();
    root.replaceChildren();
    root.classList.remove('is-playing');
    const box = make('section', 'battle-select', root);
    make('h1', 'battle-title', box, '誰と戦いますか');
    const row = make('div', 'rival-row', box);
    for (const enemyId of ['astel', 'outis']) {
      const playerId = enemyId === 'astel' ? 'outis' : 'astel';
      const button = make('button', 'rival', row);
      button.type = 'button';
      button.setAttribute('aria-label', `${NAMES[enemyId]}と戦う`);
      button.style.setProperty('--accent', profiles[enemyId].color);
      makeIcon(enemyId, button, 'rival-icon');
      make('span', 'rival-name', button, NAMES[enemyId]);
      make('span', 'rival-sub', button, `${NAMES[playerId]}として挑む`);
      button.addEventListener('click', () => startGame(playerId));
    }
  }

  // ---- 勝負 ----
  function startGame(playerId) {
    const battle = createBattle(playerId);
    const { player, enemy } = battle;
    root.replaceChildren();
    root.classList.add('is-playing');

    // 上：パネルと、ぶつかり合うページ
    const top = make('section', 'bt-top', root);
    const playerPanel = createPanel(top, player, 'player');
    const pages = make('div', 'bt-pages', top);
    const pageSlots = { player: make('div', 'page-slot page-slot--player', pages), enemy: make('div', 'page-slot page-slot--enemy', pages) };
    const enemyPanel = createPanel(top, enemy, 'enemy');
    const panels = { player: playerPanel, enemy: enemyPanel };

    // 真ん中：舞台（二人・速度ダイス・矢印）
    const stage = make('section', 'bt-stage', root);
    const tip = make('p', 'bt-tip', stage);
    tip.setAttribute('role', 'status');
    const arrows = document.createElementNS(SVG_NS, 'svg');
    arrows.classList.add('bt-arrows');
    arrows.setAttribute('aria-hidden', 'true');
    arrows.innerHTML = `
      <defs>
        <marker id="head-player" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#6ec3ff"/></marker>
        <marker id="head-enemy" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#ff4a4a"/></marker>
        <marker id="head-clash" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#ff9a2e"/></marker>
      </defs>`;
    stage.appendChild(arrows);
    const figures = {};
    for (const side of ['player', 'enemy']) {
      const f = side === 'player' ? player : enemy;
      const fig = make('div', `figure figure--${side}`, stage);
      fig.style.setProperty('--accent', profiles[f.id].color);
      const dice = make('div', 'figure-dice', fig);
      const body = make('div', 'figure-body', fig);
      const sprite = SPRITES[f.id];
      const img = makeIcon(f.id, body, sprite ? 'figure-sprite' : 'figure-icon');
      if (sprite) {
        img.src = sprite.idle;
        // 絵の向きと、立つ側が逆なら反転（左向きの絵を、左側に立たせるとき）
        const facesAway = (side === 'player') === (sprite.faces === 'left');
        img.classList.toggle('is-flipped', facesAway);
      }
      // 攻撃モーション用の板（ふだんは隠しておく）
      const motion = make('div', 'figure-motion', body);
      motion.hidden = true;
      motion.classList.toggle('is-flipped', img.classList.contains('is-flipped'));
      const foot = createFootGauge(fig, f);
      figures[side] = { fig, dice, body, foot, img, motion, sprite, dx: 0, nextMotion: 0 };
    }

    // 下：手札と、幕を進めるボタン
    const bottom = make('section', 'bt-bottom', root);
    const hand = make('div', 'bt-hand', bottom);
    const go = make('button', 'bt-go', bottom, '戦闘開始');
    go.type = 'button';

    let selected = 0;       // 選んでいる自分のダイス
    let busy = false;

    // ---------- 描画 ----------
    function render() {
      playerPanel.update(battle.lightLeft('player'));
      enemyPanel.update(enemy.light);
      figures.player.foot.set(player);
      figures.enemy.foot.set(enemy);
      renderDice();
      renderHand();
      renderPreview();
      placeFigures();
      drawArrows();
      go.disabled = busy || !!battle.over;
      if (player.staggered) tip.textContent = '混乱している……この幕は動けない';
      else if (player.dice[selected] && !battle.plans.player[selected]) tip.textContent = '手札からページを選んで、ダイスに置こう';
      else if (battle.plans.player[selected]) tip.textContent = '相手のダイスを選ぶと、狙いを変えられるよ';
      else tip.textContent = '準備ができたら、戦闘開始';
    }

    function renderDice() {
      for (const side of ['player', 'enemy']) {
        const f = side === 'player' ? player : enemy;
        const box = figures[side].dice;
        box.replaceChildren();
        f.dice.forEach((d, i) => {
          const plan = battle.plans[side][i];
          const wrap = make('div', 'sdie-wrap', box);
          const die = make('button', `sdie sdie--${side}`, wrap, String(d.speed));
          die.type = 'button';
          die.dataset.side = side;
          die.dataset.index = i;
          if (plan) die.classList.add('is-set');
          if (side === 'player' && i === selected && !busy) die.classList.add('is-selected');
          die.setAttribute('aria-label',
            `${side === 'player' ? '自分' : '相手'}の速度ダイス ${d.speed}${plan ? `、${CARDS[plan.cardId].name}` : '、ページなし'}`);
          make('span', 'sdie-page', wrap, plan ? CARDS[plan.cardId].name : '');
          die.disabled = busy;
          die.addEventListener('click', () => onDie(side, i));
          die.addEventListener('mouseenter', () => renderPreview(side, i));
          die.addEventListener('mouseleave', () => renderPreview());
        });
      }
    }

    function renderHand() {
      hand.replaceChildren();
      const free = battle.freeHand('player');
      const light = battle.lightLeft('player');
      free.forEach((id) => {
        const el = renderPage(id, hand, { owner: player.id });
        el.disabled = busy || !player.dice.length || CARDS[id].cost > light;
        el.addEventListener('click', () => onCard(id));
      });
      layoutFan(hand);
    }

    // 上の真ん中：選んでいるダイスのページと、それが狙う／狙われるページ
    function renderPreview(side = 'player', index = selected) {
      if (busy) return;
      pageSlots.player.replaceChildren();
      pageSlots.enemy.replaceChildren();
      const plan = battle.plans[side][index];
      if (!plan) return;
      renderPage(plan.cardId, pageSlots[side], { tag: 'div', owner: (side === 'player' ? player : enemy).id });
      const other = side === 'player' ? 'enemy' : 'player';
      const target = battle.plans[other][plan.target];
      if (target) renderPage(target.cardId, pageSlots[other], { tag: 'div', owner: (other === 'player' ? player : enemy).id });
    }

    // 二人を、3Dの舞台の立ち位置に合わせて置く（足もとが、その点に来る）
    function placeFigures() {
      if (!spots) return;
      const s = stage.getBoundingClientRect();
      const points = spots();
      for (const side of ['player', 'enemy']) {
        const x = Math.min(Math.max(points[side].x - s.left, 60), s.width - 60);
        const y = Math.min(Math.max(points[side].y - s.top, 120), s.height);
        figures[side].fig.style.left = `${x}px`;
        figures[side].fig.style.top = `${y}px`;
      }
    }

    // 矢印：ダイス → 狙っている相手のダイス（いなければ本人）
    function centerOf(el) {
      const s = stage.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2 - s.left, y: r.top + r.height / 2 - s.top };
    }
    // マッチになる組み合わせを探す（ルールと同じ考え方：速い順に見て、
    // 相手もこちらを狙っている か こちらの方が速い ならマッチ）
    function findClashes() {
      const list = [];
      for (const side of ['player', 'enemy']) {
        const f = side === 'player' ? player : enemy;
        battle.plans[side].forEach((plan, die) => {
          if (plan) list.push({ side, die, target: plan.target, speed: f.dice[die].speed });
        });
      }
      list.sort((x, y) => y.speed - x.speed);
      const done = new Set();
      const pairs = [];
      for (const A of list) {
        if (done.has(A)) continue;
        done.add(A);
        const B = list.find((x) => x.side !== A.side && x.die === A.target && !done.has(x));
        if (B && (B.target === A.die || A.speed > B.speed)) {
          done.add(B);
          pairs.push(A.side === 'player' ? { player: A.die, enemy: B.die } : { player: B.die, enemy: A.die });
        }
      }
      return pairs;
    }

    // 2点を、上にふくらむ曲線でつなぐ
    function curve(a, b, extraLift = 0) {
      const lift = Math.min(90, Math.abs(b.x - a.x) * 0.25) + extraLift;
      return `M${a.x} ${a.y} Q${(a.x + b.x) / 2} ${Math.min(a.y, b.y) - lift} ${b.x} ${b.y}`;
    }

    function addArrow(className, d, start, end) {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('class', `arrow ${className}`);
      path.setAttribute('d', d);
      if (start) path.setAttribute('marker-start', `url(#${start})`);
      path.setAttribute('marker-end', `url(#${end})`);
      arrows.appendChild(path);
    }

    function drawArrows() {
      const { width, height } = stage.getBoundingClientRect();
      arrows.setAttribute('viewBox', `0 0 ${width} ${height}`);
      arrows.querySelectorAll('path.arrow').forEach((p) => p.remove());
      const dieEl = (side, i) => figures[side].dice.querySelector(`[data-index="${i}"]`);

      // ① マッチになる組み合わせ：オレンジの ←→ 1本にまとめる
      const pairs = findClashes();
      const inClash = { player: new Set(pairs.map((p) => p.player)), enemy: new Set(pairs.map((p) => p.enemy)) };
      for (const pair of pairs) {
        const a = dieEl('player', pair.player);
        const b = dieEl('enemy', pair.enemy);
        if (a && b) addArrow('arrow--clash', curve(centerOf(a), centerOf(b)), 'head-clash', 'head-clash');
      }

      // ② それ以外（一方攻撃）：今まで通り、青（自分）と赤（相手）の片方向の矢印
      for (const side of ['enemy', 'player']) {
        const other = side === 'player' ? 'enemy' : 'player';
        battle.plans[side].forEach((plan, i) => {
          if (!plan || inClash[side].has(i)) return;
          const from = dieEl(side, i);
          const to = plan.target !== null ? dieEl(other, plan.target) : figures[other].body;
          if (!from || !to) return;
          addArrow(`arrow--${side}`, curve(centerOf(from), centerOf(to), side === 'enemy' ? 20 : 0), null, `head-${side}`);
        });
      }
    }

    // ---------- 操作 ----------
    function onDie(side, i) {
      if (busy) return;
      if (side === 'player') {
        if (i === selected && battle.plans.player[i]) battle.unassign(i);   // もう一度押すと外す
        selected = i;
      } else if (battle.plans.player[selected]) {
        battle.setTarget(selected, i);                                         // 相手のダイスを狙う
      }
      render();
    }

    function onCard(id) {
      if (busy) return;
      if (!battle.assign(selected, id)) return;
      // 次の、まだページの無いダイスへ
      const next = battle.plans.player.findIndex((p) => !p);
      if (next >= 0) selected = next;
      render();
    }

    // 3Dのカメラが合わせ終わってから測りたいので、1フレーム待つ
    const onResize = () => requestAnimationFrame(() => { layoutFan(hand); placeFigures(); drawArrows(); });
    window.addEventListener('resize', onResize);
    cleanup = () => window.removeEventListener('resize', onResize);

    go.addEventListener('click', async () => {
      if (busy || battle.over) return;
      busy = true;
      render();
      const events = battle.resolve();
      stage.classList.add('is-resolving');
      await play(events);
      stage.classList.remove('is-resolving');
      if (battle.over) {
        showEnd(playerId, battle.over === 'player');
        return;
      }
      battle.startScene();
      selected = Math.max(0, battle.plans.player.findIndex((p) => !p));
      busy = false;
      render();
      await dealDice();
    });

    // ---------- 演出 ----------
    async function dealDice() {
      const dice = stage.querySelectorAll('.sdie');
      dice.forEach((d, i) => animate(d, [
        { transform: 'rotate(-180deg) scale(0.2)', opacity: 0 },
        { transform: 'rotate(0) scale(1)', opacity: 1 },
      ], { duration: 420, delay: i * 70, fill: 'backwards' }));
    }

    function floatText(side, text, className) {
      const pop = make('span', `float ${className}`, figures[side].fig, text);
      animate(pop, [
        { opacity: 0, transform: 'translate(-50%, 10px) scale(0.6)' },
        { opacity: 1, transform: 'translate(-50%, -14px) scale(1.3)', offset: 0.25 },
        { opacity: 0, transform: 'translate(-50%, -50px) scale(1)' },
      ], { duration: 1100 }).then(() => pop.remove());
      if (reduceMotion) setTimeout(() => pop.remove(), 900);
    }

    // 絵を切り替える（絵が無いキャラは何もしない）
    function pose(side, name) {
      const { img, motion, sprite } = figures[side];
      motion.hidden = true;                 // モーション中なら止めて、ふつうの絵に戻す
      img.hidden = false;
      if (sprite?.[name]) img.src = sprite[name];
    }

    // 次の攻撃モーションを、最初のコマから再生する（無ければ false）
    function playMotion(side) {
      const f = figures[side];
      const { img, motion, sprite } = f;
      const list = sprite?.motions;
      if (!list?.length) return false;
      const m = list[f.nextMotion % list.length];
      f.nextMotion++;                                   // 次に振るときは、次のモーション
      motion.style.backgroundImage = `url(${m.sheet})`;
      motion.style.setProperty('--frames', m.frames);
      motion.style.aspectRatio = `${m.w} / ${m.h}`;
      img.hidden = true;
      motion.hidden = false;
      motion.getAnimations().forEach((a) => a.cancel());
      if (reduceMotion) {
        motion.style.backgroundPosition = '100% 0';     // 動きを減らす設定：最後のコマだけ
      } else {
        // 背景の位置を 0% → 100% へ、コマの数だけカクカク動かす（パラパラ漫画）
        motion.animate(
          [{ backgroundPosition: '0% 0' }, { backgroundPosition: '100% 0' }],
          { duration: m.ms, easing: `steps(${m.frames}, jump-none)`, fill: 'forwards' },
        );
      }
      return true;
    }
    const poseFor = (type) => (type === 'block' ? 'guard' : type === 'evade' ? 'evade' : 'attack');

    // 立ち位置から、横にどれだけ動くか（輪やダイスも一緒に動く）
    function moveTo(side, dx) {
      figures[side].dx = dx;
      figures[side].fig.style.setProperty('--dx', `${dx}px`);
    }
    const dirOf = (side) => (side === 'player' ? 1 : -1);   // 相手のいる方向

    // 立ち位置（動く前）と、いまの位置（px）
    const originX = (side) => figures[side].fig.offsetLeft;
    const posX = (side) => originX(side) + figures[side].dx;

    // 二人が向き合うときの間合い：絵の幅に合わせて、重なりすぎないように
    function spacing() {
      // 絵の幅は、モーションによって大きく変わるので、高さを目安にする
      const h = figures.player.body.offsetHeight + figures.enemy.body.offsetHeight;
      return Math.max(70, h * 0.4);
    }

    // マッチ：二人の立ち位置のちょうど真ん中で、間合いを空けて向き合う
    function meetInMiddle() {
      const mid = (originX('player') + originX('enemy')) / 2;
      const half = spacing() / 2;
      moveTo('player', Math.max(0, mid - half - originX('player')));   // 自分の立ち位置より後ろには下がらない
      moveTo('enemy', Math.min(0, mid + half - originX('enemy')));
    }

    // 一方攻撃：攻める側だけが、相手の「いまの位置」の手前まで（相手を通り越さない）
    function approach(side) {
      const other = side === 'player' ? 'enemy' : 'player';
      const want = posX(other) - dirOf(side) * spacing();
      const dx = want - originX(side);
      moveTo(side, dirOf(side) > 0 ? Math.max(0, dx) : Math.min(0, dx));
    }

    function lunge(side, power = 1) {
      const dir = side === 'player' ? 1 : -1;
      const reach = Math.min(70, spacing() * 0.3);         // 踏み込みも、間合いの3割まで（相手を突き抜けない）
      return animate(figures[side].body, [
        { transform: 'translateX(0)' },
        { transform: `translateX(${dir * reach * power}px) scale(1.08)`, offset: 0.35 },
        { transform: 'translateX(0)' },
      ], { duration: 420 });
    }

    function knock(side) {
      const dir = side === 'player' ? -1 : 1;
      animate(figures[side].body, [
        { transform: 'translateX(0) rotate(0)', filter: 'brightness(1)' },
        { transform: `translateX(${dir * 24}px) rotate(${dir * 8}deg)`, filter: 'brightness(2.2)', offset: 0.2 },
        { transform: 'translateX(0) rotate(0)', filter: 'brightness(1)' },
      ], { duration: 380 });
    }

    function shake() {
      animate(stage, [
        { transform: 'translate(0,0)' }, { transform: 'translate(-5px,3px)' },
        { transform: 'translate(4px,-3px)' }, { transform: 'translate(0,0)' },
      ], { duration: 240 });
    }

    // マッチ中：舞台の左右の端に、それぞれのページを出す（上の真ん中は空ける）
    function showClashCards(event) {
      pageSlots.player.replaceChildren();
      pageSlots.enemy.replaceChildren();
      const cards = {};
      for (const key of ['a', 'b']) {
        const { side, cardId } = event[key];
        if (!cardId) continue;
        const f = side === 'player' ? player : enemy;
        cards[key] = createClashCard(stage, cardId, side, f.id);   // 舞台の左右の端に出す
      }
      return cards;
    }

    async function play(events) {
      for (const event of events) {
        if (event.kind === 'clash' || event.kind === 'onesided') {
          const cards = showClashCards(event);
          const sideA = event.a.side;
          const sideB = event.b.side;
          const gap = figures.enemy.fig.offsetLeft - figures.player.fig.offsetLeft;   // 二人の間の距離
          const back = Math.min(40, gap * 0.08);                                      // 負けたときに下がる距離
          // 舞台のダイスを光らせる
          stage.querySelectorAll('.sdie').forEach((d) => d.classList.remove('is-acting'));
          for (const key of ['a', 'b']) {
            const { side, die } = event[key];
            if (die !== undefined) figures[side].dice.querySelector(`[data-index="${die}"]`)?.classList.add('is-acting');
          }
          tip.textContent = event.kind === 'clash' ? 'マッチ！' : `${NAMES[(event.a.side === 'player' ? player : enemy).id]}の一方攻撃`;
          await wait(500);

          for (const step of event.steps) {
            // ① ダイスごとに、お互い中央へ寄る（一方攻撃は、攻める側だけが相手の前まで）
            if (step.a && step.b) {
              pose(sideA, 'move');
              pose(sideB, 'move');
              meetInMiddle();
            } else {
              const actor = step.a ? sideA : sideB;
              pose(actor, 'move');
              approach(actor);
            }
            await wait(320);

            const result = (key) => (step.winner ? step.winner === key : null);
            await Promise.all([
              step.a && cards.a?.show(step.a.index, step.a.value, result('a')),
              step.b && cards.b?.show(step.b.index, step.b.value, result('b')),
            ]);
            await wait(380);

            // ② ダイスの種類に合わせたポーズ（攻撃・防御・回避）
            for (const [key, side] of [['a', sideA], ['b', sideB]]) {
              const die = step[key];
              if (!die) continue;
              // 攻撃ならモーションを再生、無ければ（防御・回避も）ポーズの絵
              if (!(TYPES[die.type].attack && playMotion(side))) pose(side, poseFor(die.type));
            }

            // 動き：勝った方（または一方攻撃）が踏み込む
            const actor = step.winner === 'a' || (!step.b && step.a) ? event.a.side
              : step.winner === 'b' || (!step.a && step.b) ? event.b.side : null;
            if (actor) lunge(actor);
            else if (step.a && step.b) { lunge(event.a.side, 0.4); lunge(event.b.side, 0.4); }
            await wait(160);

            for (const hit of step.hits) {
              pose(hit.who, 'hurt');
              knock(hit.who);
              shake();
              if (hit.hp) floatText(hit.who, `-${hit.hp}`, 'dmg');
              if (hit.stagger) floatText(hit.who, `-${hit.stagger}`, 'dmg dmg--stagger');
            }
            if (step.recover) floatText(step.recover.who, `+${step.recover.value}`, 'dmg dmg--recover');
            for (const side of ['player', 'enemy']) {
              figures[side].foot.set(step.after[side]);
              panels[side].set(step.after[side]);
            }
            if (step.broke) {
              floatText(step.broke, '混乱', 'broke');
              tip.textContent = `${NAMES[(step.broke === 'player' ? player : enemy).id]}が混乱した！`;
            }
            // ③ マッチに負けた方は、少し後ずさる
            if (step.winner && step.a && step.b) {
              const loser = step.winner === 'a' ? sideB : sideA;
              moveTo(loser, figures[loser].dx - dirOf(loser) * back);
            }
            await wait(520);
          }
          await wait(250);
          cards.a?.remove();
          cards.b?.remove();
          // 立ち位置に戻って、ふだんの姿に
          for (const side of ['player', 'enemy']) {
            moveTo(side, 0);
            pose(side, 'idle');
          }
          await wait(320);
        } else if (event.kind === 'recover') {
          tip.textContent = `${NAMES[(event.side === 'player' ? player : enemy).id]}が混乱から立ち直った`;
          await wait(900);
        } else if (event.kind === 'emotion') {
          floatText(event.side, `感情レベル ${event.level}`, 'emotion');
          tip.textContent = `${NAMES[(event.side === 'player' ? player : enemy).id]}の感情レベルが ${event.level} に上がった`;
          panels[event.side].update();
          await wait(1100);
        }
      }
      stage.querySelectorAll('.sdie').forEach((d) => d.classList.remove('is-acting'));
    }

    render();
    dealDice();
  }

  // ---- 結果 ----
  function showEnd(playerId, won) {
    cleanup();
    const overlay = make('section', 'battle-end', root);
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', '勝負の結果');
    make('p', 'end-result', overlay, won ? '勝利' : '敗北');
    for (const [who, line] of ENDINGS[playerId][won ? 'win' : 'lose']) {
      const p = make('p', 'end-line', overlay);
      make('span', 'end-speaker', p, NAMES[who]);
      p.append(`「${line}」`);
    }
    const again = make('button', 'again-button', overlay, 'もう一度');
    again.type = 'button';
    again.addEventListener('click', showSelect);
    again.focus({ preventScroll: true });
  }
}