import { createBattle, playable, MAX_LIGHT } from './battle.js';
import { CARDS, TYPES } from './cards.js';
import { profiles } from '../crew/crew-data.js';

const NAMES = { astel: 'アステル', outis: 'ウーティス' };
const ICONS = { astel: 'images/Astel_Icon_1.png', outis: 'images/Outis_Icon_1.png' };

// 勝負のあとのひとこと（[話す人, セリフ]）。ここを書き換えると、会話が変わる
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

// Web Animations API：動かして、終わるまで待てる（動きを減らす設定なら、すぐ終わる）
function animate(el, keyframes, options) {
  if (reduceMotion) return Promise.resolve();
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

// コストで、カードの枠の色（ランク）を決める
function rank(card) {
  if (card.cost >= 3) return 'limited';
  if (card.cost === 2) return 'hardcover';
  return 'paperback';
}

// ===== カード1枚 =====
function renderCard(id, parent) {
  const card = CARDS[id];
  const type = TYPES[card.type];
  const el = make('button', `card card--${rank(card)} card--${card.type}`, parent);
  el.type = 'button';
  el.setAttribute('aria-label',
    `${card.name}。${type.label}、コスト${card.cost}、基礎${card.base}、コイン${card.coins}枚、表1枚につきプラス${card.coinPower}`);

  make('span', 'card-cost', el, String(card.cost));
  make('span', 'card-type', el, type.label);
  make('span', 'card-name', el, card.name);

  const power = make('span', 'card-power', el);
  make('span', 'card-base', power, String(card.base));
  const coins = make('span', 'card-coins', power);
  for (let i = 0; i < card.coins; i++) make('span', 'coin', coins);
  make('span', 'card-coin-power', power, `+${card.coinPower}`);
  return el;
}

// ===== 体力・精神力・光 =====
function createStatus(parent, fighter, side) {
  const box = make('section', `status status--${side}`, parent);
  box.style.setProperty('--accent', profiles[fighter.id].color);
  makeIcon(fighter.id, box, 'status-icon');
  make('span', 'status-name', box, NAMES[fighter.id]);

  const bar = make('div', 'status-bar', box);
  make('div', 'status-fill', bar);
  const fill = bar.firstChild;
  const hp = make('span', 'status-hp', box);
  const sanity = make('span', 'status-sanity', box);
  const light = side === 'player' ? make('span', 'status-light', box) : null;

  function update() {
    fill.style.width = `${(fighter.hp / fighter.maxHp) * 100}%`;
    hp.textContent = `体力 ${fighter.hp} / ${fighter.maxHp}`;
    sanity.textContent = `精神力 ${fighter.sanity > 0 ? '+' : ''}${fighter.sanity}`;
    if (light) light.textContent = `光 ${'●'.repeat(fighter.light)}${'○'.repeat(MAX_LIGHT - fighter.light)}`;
  }

  // ダメージの数字を浮かべて、体力バーを揺らす
  async function hit(damage) {
    const pop = make('span', 'damage-pop', box, `-${damage}`);
    animate(bar, [
      { transform: 'translateX(0)' }, { transform: 'translateX(-6px)' },
      { transform: 'translateX(5px)' }, { transform: 'translateX(0)' },
    ], { duration: 300 });
    await animate(pop, [
      { opacity: 0, transform: 'translateY(10px) scale(0.6)' },
      { opacity: 1, transform: 'translateY(-10px) scale(1.4)', offset: 0.25 },
      { opacity: 0, transform: 'translateY(-40px) scale(1)' },
    ], { duration: 1000 });
    pop.remove();
  }

  return { update, hit };
}

// ===== 手札：扇形に並べる =====
function layoutFan(hand) {
  const cards = [...hand.children];
  const n = cards.length;
  if (n === 0) return;
  const cardW = cards[0].offsetWidth;
  const step = Math.min(cardW * 0.75, (hand.clientWidth - cardW) / Math.max(1, n - 1));
  cards.forEach((card, i) => {
    const t = i - (n - 1) / 2;                       // 真ん中が 0、左がマイナス、右がプラス
    card.style.setProperty('--x', `${t * step}px`);
    card.style.setProperty('--y', `${t * t * 6}px`); // 端ほど下がって、半円っぽく
    card.style.setProperty('--r', `${t * 7}deg`);    // 端ほど傾く
    card.style.setProperty('--i', i);
  });
}

// コインを弾いて、威力の数字を数え上げる
async function flipCoins(cardEl, badge, card, coins) {
  let power = card.base;
  badge.textContent = String(power);
  const els = cardEl.querySelectorAll('.coin');
  for (let i = 0; i < coins.length; i++) {
    await wait(220);
    els[i].classList.add(coins[i] ? 'is-heads' : 'is-tails');
    animate(els[i], [{ transform: 'scale(2.2)' }, { transform: 'scale(1)' }], { duration: 300 });
    if (coins[i]) {
      power += card.coinPower;
      badge.textContent = String(power);
      animate(badge, [{ transform: 'scale(1.6)' }, { transform: 'scale(1)' }], { duration: 300 });
    }
  }
}

// ===== 画面全体 =====
export function startBattleView(root) {
  let onResize = null;
  showSelect();

  // ---- 相手を選ぶ ----
  function showSelect() {
    if (onResize) window.removeEventListener('resize', onResize);
    root.replaceChildren();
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
    const enemyId = playerId === 'astel' ? 'outis' : 'astel';
    const battle = createBattle(playerId);
    root.replaceChildren();

    const enemyStatus = createStatus(root, battle.enemy, 'enemy');
    const field = make('section', 'battle-field', root);
    const playerSlot = make('div', 'slot slot--player', field);
    const message = make('p', 'battle-message', field, 'カードを選んでください');
    message.setAttribute('role', 'status');
    const enemySlot = make('div', 'slot slot--enemy', field);
    const flash = make('div', 'clash-flash', field);
    const playerStatus = createStatus(root, battle.player, 'player');
    const hand = make('div', 'battle-hand', root);
    let busy = false;

    function renderHand() {
      hand.replaceChildren();
      const ok = playable(battle.player);
      for (const id of battle.player.hand) {
        const el = renderCard(id, hand);
        el.disabled = busy || !ok.includes(id);
        el.addEventListener('click', () => onPlay(id));
      }
      layoutFan(hand);
    }
    onResize = () => layoutFan(hand);
    window.addEventListener('resize', onResize);

    function refreshStatus() {
      enemyStatus.update();
      playerStatus.update();
    }

    // 場にカードを出す（自分は下から、相手は上から飛んでくる）
    function placeCard(slot, id, fromY) {
      slot.replaceChildren();
      const card = renderCard(id, slot);
      card.tabIndex = -1;
      card.classList.add('is-played');
      const badge = make('span', 'power-badge', slot);
      animate(card, [
        { opacity: 0, transform: `translateY(${fromY}px) scale(0.7) rotate(${fromY > 0 ? -12 : 12}deg)` },
        { opacity: 1, transform: 'translateY(0) scale(1) rotate(0)' },
      ], { duration: 380, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.2)' });
      return { card, badge };
    }

    async function onPlay(id) {
      if (busy) return;
      busy = true;
      renderHand();

      const result = battle.play(id);
      if (!result) { busy = false; renderHand(); return; }

      // ① カードが飛んでくる
      message.textContent = '';
      const p = placeCard(playerSlot, id, 260);
      const e = placeCard(enemySlot, result.enemyCardId, -260);
      await wait(420);

      // ② ぶつかる：左右から中央へ突っ込んで、閃光と揺れ
      message.textContent = 'MATCH';
      message.classList.add('is-match');
      await Promise.all([
        animate(p.card, [{ transform: 'translateX(0)' }, { transform: 'translateX(40px)' }, { transform: 'translateX(0)' }],
          { duration: 260, easing: 'ease-in-out' }),
        animate(e.card, [{ transform: 'translateX(0)' }, { transform: 'translateX(-40px)' }, { transform: 'translateX(0)' }],
          { duration: 260, easing: 'ease-in-out' }),
        wait(130).then(() => Promise.all([
          animate(flash, [{ opacity: 0.9, transform: 'scale(0.3)' }, { opacity: 0, transform: 'scale(1.6)' }], { duration: 420 }),
          animate(root, [
            { transform: 'translate(0, 0)' }, { transform: 'translate(-6px, 3px)' },
            { transform: 'translate(5px, -4px)' }, { transform: 'translate(-3px, 2px)' }, { transform: 'translate(0, 0)' },
          ], { duration: 260 }),
        ])),
      ]);
      message.classList.remove('is-match');
      message.textContent = '';

      // ③ コインを弾く（自分 → 相手）
      await flipCoins(p.card, p.badge, CARDS[id], result.player.coins);
      await flipCoins(e.card, e.badge, CARDS[result.enemyCardId], result.enemy.coins);
      message.textContent = `${result.player.power}　対　${result.enemy.power}`;
      await wait(450);

      // ④ 決着：勝った方が押し込み、負けた方が弾き飛ばされる
      const { winner, damageToA, damageToB } = result.clash;
      const reach = field.clientWidth < 500 ? 0.4 : 1;   // 狭い画面では、動く距離を短く
      if (winner) {
        const [win, lose, side] = winner === 'a' ? [p, e, 1] : [e, p, -1];
        const dir = side * reach;
        win.card.classList.add('is-winner');
        lose.card.classList.add('is-loser');
        animate(win.card, [
          { transform: 'translateX(0) scale(1)' },
          { transform: `translateX(${dir * 60}px) scale(1.12)`, offset: 0.4 },
          { transform: 'translateX(0) scale(1.05)' },
        ], { duration: 420, fill: 'forwards' });
        await wait(160);
        animate(lose.card, [
          { transform: 'translateX(0) rotate(0)' },
          { transform: `translateX(${dir * 50}px) rotate(${dir * 14}deg)`, offset: 0.35 },
          { transform: `translateX(${dir * 20}px) rotate(${dir * 6}deg)` },
        ], { duration: 520, fill: 'forwards' });
      } else {
        // 互角：お互いに弾かれる
        animate(p.card, [{ transform: 'translateX(0)' }, { transform: 'translateX(-30px)' }, { transform: 'translateX(0)' }], { duration: 400 });
        animate(e.card, [{ transform: 'translateX(0)' }, { transform: 'translateX(30px)' }, { transform: 'translateX(0)' }], { duration: 400 });
      }

      const damage = damageToA || damageToB;
      const winnerName = winner ? NAMES[winner === 'a' ? playerId : enemyId] : '';
      if (!winner) message.textContent = '互角……！';
      else message.textContent = damage ? `${winnerName}の勝ち！` : `${winnerName}が受け流した`;

      refreshStatus();
      if (damageToA) await playerStatus.hit(damageToA);
      if (damageToB) await enemyStatus.hit(damageToB);
      await wait(400);

      if (result.over) {
        await wait(500);
        showEnd(playerId, result.over === 'player');
        return;
      }
      busy = false;
      renderHand();
    }

    refreshStatus();
    renderHand();
  }

  // ---- 結果 ----
  function showEnd(playerId, won) {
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