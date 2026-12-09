import { createBattle, playable, MAX_LIGHT } from './battle.js';
import { CARDS, TYPES } from './cards.js';
import { profiles } from '../crew/crew-data.js';

const NAMES = { astel: 'アステル', outis: 'ウーティス' };

// 勝負のひとこと（[話す人, セリフ]）。ここを書き換えると、会話が変わる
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

// 決まったクラスの要素を作って、親に入れる（文字は textContent で安全に）
function make(tag, className, parent, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  if (parent) parent.appendChild(el);
  return el;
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
  make('span', 'status-name', box, NAMES[fighter.id]);

  const bar = make('div', 'status-bar', box);
  const fill = make('div', 'status-fill', bar);
  const hp = make('span', 'status-hp', box);
  const sanity = make('span', 'status-sanity', box);
  const light = side === 'player' ? make('span', 'status-light', box) : null;

  function update() {
    fill.style.width = `${(fighter.hp / fighter.maxHp) * 100}%`;
    hp.textContent = `体力 ${fighter.hp} / ${fighter.maxHp}`;
    sanity.textContent = `精神力 ${fighter.sanity > 0 ? '+' : ''}${fighter.sanity}`;
    if (light) light.textContent = `光 ${'●'.repeat(fighter.light)}${'○'.repeat(MAX_LIGHT - fighter.light)}`;
  }
  return { update };
}

// コインを1枚ずつ弾く
async function revealCoins(cardEl, coins) {
  const els = cardEl.querySelectorAll('.coin');
  for (let i = 0; i < coins.length; i++) {
    await wait(260);
    els[i].classList.add(coins[i] ? 'is-heads' : 'is-tails');
  }
}

function clashText({ clash }, playerId, enemyId) {
  if (!clash.winner) return '互角……！';
  const winner = NAMES[clash.winner === 'a' ? playerId : enemyId];
  const damage = clash.damageToA || clash.damageToB;
  return damage ? `${winner}の勝ち！ ${damage} ダメージ` : `${winner}が受け流した`;
}

// ===== 画面全体 =====
export function startBattleView(root) {
  showSelect();

  // ---- キャラクター選び ----
  function showSelect() {
    root.replaceChildren();
    const box = make('section', 'battle-select', root);
    make('h1', 'battle-title', box, '手合わせ');
    make('p', 'battle-lead', box, 'どちらで挑む？');
    const row = make('div', 'select-row', box);
    for (const id of ['astel', 'outis']) {
      const button = make('button', 'select-button', row, NAMES[id]);
      button.type = 'button';
      button.style.setProperty('--accent', profiles[id].color);
      button.addEventListener('click', () => startGame(id));
    }
    row.querySelector('button').focus();
  }

  // ---- 勝負 ----
  function startGame(playerId) {
    const enemyId = playerId === 'astel' ? 'outis' : 'astel';
    const battle = createBattle(playerId);
    root.replaceChildren();

    const enemyStatus = createStatus(root, battle.enemy, 'enemy');
    const field = make('section', 'battle-field', root);
    const enemySlot = make('div', 'slot slot--enemy', field);
    const message = make('p', 'battle-message', field, 'カードを選んでください');
    message.setAttribute('role', 'status');
    const playerSlot = make('div', 'slot slot--player', field);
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
    }

    function refresh() {
      enemyStatus.update();
      playerStatus.update();
      renderHand();
    }

    async function onPlay(id) {
      if (busy) return;
      busy = true;
      renderHand();                         // 演出中は、手札を押せなくする

      const result = battle.play(id);
      if (!result) { busy = false; renderHand(); return; }

      // 出したカードを、場に並べる
      playerSlot.replaceChildren();
      enemySlot.replaceChildren();
      const playerCard = renderCard(id, playerSlot);
      const enemyCard = renderCard(result.enemyCardId, enemySlot);
      playerCard.tabIndex = enemyCard.tabIndex = -1;
      playerCard.classList.add('is-played');
      enemyCard.classList.add('is-played');

      message.textContent = 'マッチ！';
      await revealCoins(playerCard, result.player.coins);
      await revealCoins(enemyCard, result.enemy.coins);
      message.textContent = `${result.player.power}　対　${result.enemy.power}`;
      await wait(700);

      message.textContent = clashText(result, playerId, enemyId);
      if (result.clash.winner === 'a') playerCard.classList.add('is-winner');
      if (result.clash.winner === 'b') enemyCard.classList.add('is-winner');
      busy = !!result.over;
      refresh();

      if (result.over) {
        await wait(900);
        showEnd(playerId, result.over === 'player');
      }
    }

    refresh();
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
    const again = make('button', 'select-button', overlay, 'もう一度');
    again.type = 'button';
    again.addEventListener('click', showSelect);
    again.focus();
  }
}
