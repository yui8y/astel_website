import { CARDS, DECKS, TYPES } from './cards.js';

const MAX_HP = 40;
const START_LIGHT = 3;
export const MAX_LIGHT = 4;
const HAND_SIZE = 4;
const SANITY_LIMIT = 45;   // 精神力は -45 〜 45

// 精神力が高いほど、表が出やすい（0 なら 50%、45 なら 95%）
export function headsChance(sanity) {
  return 0.5 + sanity / 100;
}

// コインを弾いて、威力を出す
export function flip(card, sanity, rng = Math.random) {
  const coins = [];
  let power = card.base;
  for (let i = 0; i < card.coins; i++) {
    const heads = rng() < headsChance(sanity);
    coins.push(heads);
    if (heads) power += card.coinPower;
  }
  return { coins, power };
}

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

// 戦う人を作る
function createFighter(id) {
  const f = { id, hp: MAX_HP, maxHp: MAX_HP, sanity: 0, light: START_LIGHT, deck: shuffle(DECKS[id]), hand: [], used: [] };
  for (let i = 0; i < HAND_SIZE; i++) draw(f);
  return f;
}

// 1枚引く（山札が無くなったら、使ったカードを混ぜ直す）
function draw(f) {
  if (f.deck.length === 0) {
    f.deck = shuffle(f.used);
    f.used = [];
  }
  if (f.deck.length > 0 && f.hand.length < HAND_SIZE + 2) f.hand.push(f.deck.pop());
}

// 出せるカード（光が足りるもの）
export function playable(f) {
  return f.hand.filter((id) => CARDS[id].cost <= f.light);
}

// 相手（コンピューター）の選び方：今はランダム
function chooseEnemyCard(f) {
  const list = playable(f);
  return list[Math.floor(Math.random() * list.length)];
}

// 2枚をぶつけて、それぞれが受けるダメージを決める
function resolveClash(a, b) {
  const ta = TYPES[a.card.type];
  const tb = TYPES[b.card.type];
  const result = { winner: null, damageToA: 0, damageToB: 0 };

  if (a.power === b.power) return result;            // 引き分け：何も起きない
  const [win, lose] = a.power > b.power ? [a, b] : [b, a];
  result.winner = win === a ? 'a' : 'b';
  const tw = TYPES[win.card.type];
  const tl = TYPES[lose.card.type];

  let damage = 0;
  if (tw.attack) {
    if (lose.card.type === 'block') damage = win.power - lose.power;   // 防御は差分だけ通す
    else damage = win.power;                                           // 攻撃同士・回避負けは全部通る
  }
  // 防御・回避が勝ったときはダメージ無し（受け流した）

  if (win === a) result.damageToB = damage;
  else result.damageToA = damage;
  return result;
}

// ===== 勝負そのもの =====
export function createBattle(playerId) {
  const enemyId = playerId === 'astel' ? 'outis' : 'astel';
  const player = createFighter(playerId);
  const enemy = createFighter(enemyId);
  let turn = 1;
  let over = null;   // 勝負がついたら 'player' か 'enemy'

  // プレイヤーがカードを出す → 1ターン分の結果を返す
  function play(cardId) {
    if (over) return null;
    if (!playable(player).includes(cardId)) return null;   // 出せないカードは無視（ズル防止）

    const enemyCardId = chooseEnemyCard(enemy);
    const p = { card: CARDS[cardId], ...flip(CARDS[cardId], player.sanity) };
    const e = { card: CARDS[enemyCardId], ...flip(CARDS[enemyCardId], enemy.sanity) };
    const clash = resolveClash(p, e);

    // 体力
    player.hp = Math.max(0, player.hp - clash.damageToA);
    enemy.hp = Math.max(0, enemy.hp - clash.damageToB);

    // 精神力：勝ったら +10、負けたら -5
    if (clash.winner === 'a') { player.sanity += 10; enemy.sanity -= 5; }
    if (clash.winner === 'b') { enemy.sanity += 10; player.sanity -= 5; }
    player.sanity = clamp(player.sanity, -SANITY_LIMIT, SANITY_LIMIT);
    enemy.sanity = clamp(enemy.sanity, -SANITY_LIMIT, SANITY_LIMIT);

    // カードを使う（手札 → 使用済み）、光を払う
    for (const [f, id] of [[player, cardId], [enemy, enemyCardId]]) {
      f.hand.splice(f.hand.indexOf(id), 1);
      f.used.push(id);
      f.light -= CARDS[id].cost;
    }

    // 勝敗
    if (enemy.hp <= 0) over = 'player';
    else if (player.hp <= 0) over = 'enemy';

    // 次のターンの準備：光 +1、1枚引く
    if (!over) {
      turn++;
      for (const f of [player, enemy]) {
        f.light = Math.min(MAX_LIGHT, f.light + 1);
        draw(f);
      }
    }

    return { turn, player: p, enemy: e, enemyCardId, clash, over };
  }

  return { player, enemy, play, get turn() { return turn; }, get over() { return over; } };
}