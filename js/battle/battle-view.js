import { createBattle } from './battle.js';
import { CARDS, TYPES } from './cards.js';
import { profiles } from '../crew/crew-data.js';

const NAMES = { astel: 'アステル', outis: 'ウーティス' };
const ICONS = { astel: 'images/Astel_Icon_1.png', outis: 'images/Outis_Icon_1.png' };
const SHORT = { slash: '斬', pierce: '貫', blunt: '打', block: '防', evade: '避' };
const SVG_NS = 'http://www.w3.org/2000/svg';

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

// ===== 戦闘ページ（カード） =====
function renderPage(cardId, parent, { tag = 'button', owner } = {}) {
  const card = CARDS[cardId];
  const el = make(tag, `page page--${rank(card)}`, parent);
  if (tag === 'button') el.type = 'button';
  const diceText = card.dice.map((d) => `${TYPES[d.type].label}${d.min}から${d.max}`).join('、');
  el.setAttribute('aria-label', `${card.name}。コスト${card.cost}。${diceText}`);

  make('span', 'page-cost', el, String(card.cost));
  make('span', 'page-name', el, card.name);
  const art = make('span', 'page-art', el);
  if (owner) makeIcon(owner, art, 'page-art-icon');
  const list = make('ul', 'page-dice', el);
  card.dice.forEach((d) => {
    const li = make('li', `pdie pdie--${d.type}`, list);
    make('span', 'pdie-type', li, SHORT[d.type]);
    make('span', 'pdie-range', li, `${d.min}-${d.max}`);
  });
  return el;
}

// ===== 左上・右上のパネル（体力・混乱抵抗・光・感情レベル） =====
function createPanel(parent, fighter, side) {
  const box = make('section', `panel panel--${side}`, parent);
  box.style.setProperty('--accent', profiles[fighter.id].color);
  const portrait = make('div', 'panel-portrait', box);
  makeIcon(fighter.id, portrait, 'panel-icon');

  const body = make('div', 'panel-body', box);
  const head = make('div', 'panel-head', body);
  make('span', 'panel-name', head, NAMES[fighter.id]);
  const emotion = make('span', 'panel-emotion', head);

  const hpRow = make('div', 'gauge gauge--hp', body);
  const hpFill = make('div', 'gauge-fill', make('div', 'gauge-bar', hpRow));
  const hpNum = make('span', 'gauge-num', hpRow);
  const stRow = make('div', 'gauge gauge--stagger', body);
  const stFill = make('div', 'gauge-fill', make('div', 'gauge-bar', stRow));
  const stNum = make('span', 'gauge-num', stRow);
  const light = make('div', 'panel-light', body);

  function set({ hp, stagger, staggered }) {
    hpFill.style.width = `${(hp / fighter.maxHp) * 100}%`;
    hpNum.textContent = String(hp);
    stFill.style.width = `${(stagger / fighter.maxStagger) * 100}%`;
    stNum.textContent = staggered ? '混乱' : String(stagger);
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
export function startBattleView(root) {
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
    row.querySelector('button').focus({ preventScroll: true });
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
      </defs>`;
    stage.appendChild(arrows);
    const figures = {};
    for (const side of ['player', 'enemy']) {
      const f = side === 'player' ? player : enemy;
      const fig = make('div', `figure figure--${side}`, stage);
      fig.style.setProperty('--accent', profiles[f.id].color);
      const dice = make('div', 'figure-dice', fig);
      const body = make('div', 'figure-body', fig);
      makeIcon(f.id, body, 'figure-icon');
      make('span', 'figure-base', body);
      figures[side] = { fig, dice, body };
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
      renderDice();
      renderHand();
      renderPreview();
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

    // 矢印：ダイス → 狙っている相手のダイス（いなければ本人）
    function centerOf(el) {
      const s = stage.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2 - s.left, y: r.top + r.height / 2 - s.top };
    }
    function drawArrows() {
      const { width, height } = stage.getBoundingClientRect();
      arrows.setAttribute('viewBox', `0 0 ${width} ${height}`);
      arrows.querySelectorAll('path.arrow').forEach((p) => p.remove());
      for (const side of ['enemy', 'player']) {
        const other = side === 'player' ? 'enemy' : 'player';
        battle.plans[side].forEach((plan, i) => {
          if (!plan) return;
          const from = figures[side].dice.querySelector(`[data-index="${i}"]`);
          const to = plan.target !== null
            ? figures[other].dice.querySelector(`[data-index="${plan.target}"]`)
            : figures[other].body;
          if (!from || !to) return;
          const a = centerOf(from);
          const b = centerOf(to);
          const lift = Math.min(90, Math.abs(b.x - a.x) * 0.25) + (side === 'enemy' ? 20 : 0);
          const path = document.createElementNS(SVG_NS, 'path');
          path.setAttribute('class', `arrow arrow--${side}`);
          path.setAttribute('d', `M${a.x} ${a.y} Q${(a.x + b.x) / 2} ${Math.min(a.y, b.y) - lift} ${b.x} ${b.y}`);
          path.setAttribute('marker-end', `url(#head-${side})`);
          arrows.appendChild(path);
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

    const onResize = () => { layoutFan(hand); drawArrows(); };
    window.addEventListener('resize', onResize);
    cleanup = () => window.removeEventListener('resize', onResize);

    go.addEventListener('click', async () => {
      if (busy || battle.over) return;
      busy = true;
      render();
      const events = battle.resolve();
      await play(events);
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

    function lunge(side, power = 1) {
      const dir = side === 'player' ? 1 : -1;
      const reach = stage.clientWidth < 520 ? 0.5 : 1;
      return animate(figures[side].body, [
        { transform: 'translateX(0)' },
        { transform: `translateX(${dir * 70 * reach * power}px) scale(1.08)`, offset: 0.35 },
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

    function showPages(event) {
      pageSlots.player.replaceChildren();
      pageSlots.enemy.replaceChildren();
      const els = {};
      for (const key of ['a', 'b']) {
        const { side, cardId } = event[key];
        if (!cardId) continue;
        const f = side === 'player' ? player : enemy;
        els[key] = renderPage(cardId, pageSlots[side], { tag: 'div', owner: f.id });
        animate(els[key], [
          { opacity: 0, transform: `translateY(-30px) rotate(${side === 'player' ? -6 : 6}deg)` },
          { opacity: 1, transform: 'none' },
        ], { duration: 300 });
      }
      return els;
    }

    function markDie(pageEl, index, value, won) {
      if (!pageEl) return;
      pageEl.querySelectorAll('.pdie').forEach((li, k) => li.classList.toggle('is-active', k === index));
      const li = pageEl.querySelectorAll('.pdie')[index];
      if (!li) return;
      li.dataset.value = value;
      li.classList.toggle('is-won', !!won);
    }

    async function play(events) {
      for (const event of events) {
        if (event.kind === 'clash' || event.kind === 'onesided') {
          const els = showPages(event);
          // 舞台のダイスを光らせる
          stage.querySelectorAll('.sdie').forEach((d) => d.classList.remove('is-acting'));
          for (const key of ['a', 'b']) {
            const { side, die } = event[key];
            if (die !== undefined) figures[side].dice.querySelector(`[data-index="${die}"]`)?.classList.add('is-acting');
          }
          tip.textContent = event.kind === 'clash' ? 'マッチ！' : `${NAMES[(event.a.side === 'player' ? player : enemy).id]}の一方攻撃`;
          await wait(500);

          for (const step of event.steps) {
            if (step.a) {
              markDie(els.a, step.a.index, step.a.value, step.winner === 'a');
              floatText(event.a.side, String(step.a.value), `roll roll--${step.a.type}`);
            }
            if (step.b) {
              markDie(els.b, step.b.index, step.b.value, step.winner === 'b');
              floatText(event.b.side, String(step.b.value), `roll roll--${step.b.type}`);
            }
            await wait(450);

            // 動き：勝った方（または一方攻撃）が踏み込む
            const actor = step.winner === 'a' || (!step.b && step.a) ? event.a.side
              : step.winner === 'b' || (!step.a && step.b) ? event.b.side : null;
            if (actor) lunge(actor);
            else if (step.a && step.b) { lunge(event.a.side, 0.4); lunge(event.b.side, 0.4); }
            await wait(160);

            for (const hit of step.hits) {
              knock(hit.who);
              shake();
              if (hit.hp) floatText(hit.who, `-${hit.hp}`, 'dmg');
              if (hit.stagger) floatText(hit.who, `-${hit.stagger}`, 'dmg dmg--stagger');
            }
            if (step.recover) floatText(step.recover.who, `+${step.recover.value}`, 'dmg dmg--recover');
            panels.player.set(step.after.player);
            panels.enemy.set(step.after.enemy);
            if (step.broke) {
              floatText(step.broke, '混乱', 'broke');
              tip.textContent = `${NAMES[(step.broke === 'player' ? player : enemy).id]}が混乱した！`;
            }
            await wait(520);
          }
          await wait(250);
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