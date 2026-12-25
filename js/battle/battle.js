import { CARDS, DECKS, TYPES } from './cards.js';

// ===== ルールの数値（ここを変えると遊び心地が変わる） =====
export const RULES = {
  maxHp: 60,
  maxStagger: 30,          // 混乱抵抗
  startLight: 3,
  handSize: 4,             // 最初の手札
  maxHand: 7,
  emotionSteps: [3, 7, 12],                    // 感情レベル 1・2・3 に必要な感情ポイント（合計）
  speed: { astel: [2, 6], outis: [1, 6] },     // 速度ダイスの範囲（アステルは少しだけ速い）
};

const roll = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 速度ダイスの数：感情レベル 0 → 1個、1〜2 → 2個、3 → 3個
export function diceCount(f) {
  if (f.emotion >= 3) return 3;
  if (f.emotion >= 1) return 2;
  return 1;
}

function createFighter(id) {
  const f = {
    id,
    hp: RULES.maxHp, maxHp: RULES.maxHp,
    stagger: RULES.maxStagger, maxStagger: RULES.maxStagger,
    staggered: false,           // 混乱中
    recoverAt: 0,               // この幕が終わったら混乱から立ち直る
    light: RULES.startLight, maxLight: RULES.startLight,
    emotion: 0, emotionPoints: 0,
    deck: shuffle(DECKS[id]), hand: [], used: [],
    dice: [],                   // この幕の速度ダイス [{ speed }]
  };
  for (let i = 0; i < RULES.handSize; i++) draw(f);
  return f;
}

function draw(f) {
  if (f.deck.length === 0) {
    f.deck = shuffle(f.used);
    f.used = [];
  }
  if (f.deck.length > 0 && f.hand.length < RULES.maxHand) f.hand.push(f.deck.pop());
}

// ===== 勝負そのもの =====
export function createBattle(playerId) {
  const enemyId = playerId === 'astel' ? 'outis' : 'astel';
  const player = createFighter(playerId);
  const enemy = createFighter(enemyId);
  const sides = { player, enemy };
  let scene = 0;
  let over = null;

  // それぞれのダイスの予定 [{ cardId, target }]（target は相手のダイス番号）
  let plans = { player: [], enemy: [] };

  const sideOf = (f) => (f === player ? 'player' : 'enemy');

  function lightLeft(side) {
    const spent = plans[side].reduce((sum, p) => sum + (p ? CARDS[p.cardId].cost : 0), 0);
    return sides[side].light - spent;
  }

  // 手札のうち、まだどのダイスにも置いていないページ（同じページが2枚あれば2回置ける）
  function freeHand(side) {
    const rest = [...sides[side].hand];
    for (const p of plans[side]) {
      if (p) rest.splice(rest.indexOf(p.cardId), 1);
    }
    return rest;
  }

  // ---- 幕の始まり：光と手札、速度ダイス、相手の作戦 ----
  function startScene() {
    scene++;
    for (const f of [player, enemy]) {
      if (scene > 1) {
        f.light = Math.min(f.maxLight, f.light + 1);
        draw(f);
      }
      f.dice = f.staggered ? [] : Array.from({ length: diceCount(f) }, () => ({ speed: roll(...RULES.speed[f.id]) }));
    }
    plans = { player: player.dice.map(() => null), enemy: enemy.dice.map(() => null) };
    planEnemy();
  }

  // 相手（コンピューター）：出せるページをダイスに置いて、こちらのダイスをランダムに狙う
  function planEnemy() {
    enemy.dice.forEach((_, i) => {
      const options = freeHand('enemy').filter((id) => CARDS[id].cost <= lightLeft('enemy'));
      if (options.length === 0) return;
      const cardId = options[Math.floor(Math.random() * options.length)];
      const target = player.dice.length ? Math.floor(Math.random() * player.dice.length) : null;
      plans.enemy[i] = { cardId, target };
    });
  }

  // ---- プレイヤーの操作（ルールに合わない操作は false を返して無視） ----
  function assign(die, cardId) {
    if (over || !player.dice[die]) return false;
    const old = plans.player[die];
    plans.player[die] = null;                                    // 置き直しなら、一度外して計算
    const ok = freeHand('player').includes(cardId) && CARDS[cardId].cost <= lightLeft('player');
    if (!ok) { plans.player[die] = old; return false; }
    // 狙い：自分を狙っている相手のダイスがあればそれ、無ければ 0 番
    const aimedAtMe = plans.enemy.findIndex((p) => p?.target === die);
    const target = old?.target ?? (aimedAtMe >= 0 ? aimedAtMe : (enemy.dice.length ? 0 : null));
    plans.player[die] = { cardId, target };
    return true;
  }

  function unassign(die) {
    plans.player[die] = null;
  }

  function setTarget(die, enemyDie) {
    const p = plans.player[die];
    if (!p || !enemy.dice[enemyDie]) return false;
    p.target = enemyDie;
    return true;
  }

  // ---- ダメージ ----
  const snapshot = () => ({
    player: { hp: player.hp, stagger: player.stagger, staggered: player.staggered },
    enemy: { hp: enemy.hp, stagger: enemy.stagger, staggered: enemy.staggered },
  });

  function checkBreak(f, step) {
    if (!f.staggered && f.stagger <= 0) {
      f.staggered = true;
      f.recoverAt = scene + 1;                                   // 次の幕は動けない
      step.broke = sideOf(f);
    }
    if (f.hp <= 0) over = f === enemy ? 'player' : 'enemy';
  }

  function damage(f, value, step) {
    if (value <= 0) return;
    const v = f.staggered ? value * 2 : value;                   // 混乱中は2倍
    f.hp = Math.max(0, f.hp - v);
    if (!f.staggered) f.stagger = Math.max(0, f.stagger - v);
    f.emotionPoints += 1;
    step.hits.push({ who: sideOf(f), hp: v, stagger: 0 });
    checkBreak(f, step);
  }

  function staggerDamage(f, value, step) {
    if (value <= 0 || f.staggered) return;
    f.stagger = Math.max(0, f.stagger - value);
    step.hits.push({ who: sideOf(f), hp: 0, stagger: value });
    checkBreak(f, step);
  }

  // ダイス同士のぶつかり合い（W：勝った方、L：負けた方）
  function clashDice(A, a, va, B, b, vb, step) {
    if (va === vb) return;                                       // 互角：何も起きない
    const [W, w, vw, L, l, vl] = va > vb ? [A, a, va, B, b, vb] : [B, b, vb, A, a, va];
    step.winner = W === A ? 'a' : 'b';
    W.emotionPoints += 1;
    if (TYPES[w.type].attack) {
      damage(L, l.type === 'block' ? vw - vl : vw, step);       // 防御に勝つと、差分だけ通る
    } else if (w.type === 'block') {
      staggerDamage(L, vw - vl, step);                           // 防御で勝つと、差分を混乱ダメージ
    } else {
      W.stagger = Math.min(W.maxStagger, W.stagger + vw);         // 回避で勝つと、混乱抵抗を回復
      step.recover = { who: sideOf(W), value: vw };
    }
  }

  // ページ対ページ（マッチ）／ページ対本人（一方攻撃）
  function runPair(A, B) {
    const bSide = A.side === 'player' ? 'enemy' : 'player';
    const event = {
      kind: B ? 'clash' : 'onesided',
      a: { side: A.side, die: A.die, cardId: A.cardId },
      b: B ? { side: B.side, die: B.die, cardId: B.cardId } : { side: bSide },
      steps: [],
    };
    const fa = sides[A.side];
    const fb = sides[bSide];
    const da = CARDS[A.cardId].dice;
    const db = B ? CARDS[B.cardId].dice : [];
    let i = 0;
    let j = 0;

    while ((i < da.length || j < db.length) && !over) {
      const a = da[i];
      const b = db[j];
      const step = { hits: [] };
      if (a && b) {
        const va = roll(a.min, a.max);
        const vb = roll(b.min, b.max);
        step.a = { index: i, type: a.type, value: va };
        step.b = { index: j, type: b.type, value: vb };
        clashDice(fa, a, va, fb, b, vb, step);
        // 回避で勝ったダイスは、もう一度使える（ルイナと同じ）
        if (!(a.type === 'evade' && va > vb)) i++;
        if (!(b.type === 'evade' && vb > va)) j++;
      } else if (a) {
        i++;
        if (!TYPES[a.type].attack) continue;                    // ぶつかる相手がいない防御・回避は、振らない
        const va = roll(a.min, a.max);
        step.a = { index: i - 1, type: a.type, value: va };
        damage(fb, va, step);                                   // ぶつかる相手がいない攻撃は、そのまま当たる
      } else {
        j++;
        if (!TYPES[b.type].attack) continue;
        const vb = roll(b.min, b.max);
        step.b = { index: j - 1, type: b.type, value: vb };
        damage(fa, vb, step);
      }
      step.after = snapshot();
      event.steps.push(step);
    }
    return event;
  }

  // ---- 幕を進める：速いダイスから順に、ぶつけ合う ----
  function resolve() {
    if (over) return null;
    const events = [];

    // 光を払って、ページを手札から使用済みへ
    for (const side of ['player', 'enemy']) {
      const f = sides[side];
      for (const p of plans[side]) {
        if (!p) continue;
        f.light -= CARDS[p.cardId].cost;
        f.hand.splice(f.hand.indexOf(p.cardId), 1);
        f.used.push(p.cardId);
      }
    }

    const actions = [];
    for (const side of ['player', 'enemy']) {
      plans[side].forEach((p, die) => {
        if (p) actions.push({ side, die, cardId: p.cardId, target: p.target, speed: sides[side].dice[die].speed });
      });
    }
    actions.sort((x, y) => y.speed - x.speed);

    const done = new Set();
    for (const A of actions) {
      if (done.has(A) || over) continue;
      done.add(A);
      if (sides[A.side].staggered) continue;                    // 途中で混乱したら、残りの行動は無し
      const B = actions.find((x) => x.side !== A.side && x.die === A.target && !done.has(x));
      // 相手もこちらを狙っている、または こちらの方が速い → マッチ（速い方が、相手の狙いを奪う）
      const clash = B && !sides[B.side].staggered && (B.target === A.die || A.speed > B.speed);
      if (clash) done.add(B);
      const event = runPair(A, clash ? B : null);
      if (event.steps.length) events.push(event);               // 何も振らなかったページ（一方防御など）は、演出しない
    }

    // 幕の終わり：混乱からの回復、感情レベル
    if (!over) {
      for (const f of [player, enemy]) {
        if (f.staggered && scene >= f.recoverAt) {
          f.staggered = false;
          f.stagger = f.maxStagger;
          events.push({ kind: 'recover', side: sideOf(f) });
        }
        while (f.emotion < RULES.emotionSteps.length && f.emotionPoints >= RULES.emotionSteps[f.emotion]) {
          f.emotion++;
          f.maxLight++;
          f.light = f.maxLight;                                 // 感情レベルが上がると、光が満タンに
          draw(f);
          events.push({ kind: 'emotion', side: sideOf(f), level: f.emotion });
        }
      }
    }
    if (over) events.push({ kind: 'over', winner: over });
    return events;
  }

  startScene();

  return {
    player, enemy,
    get plans() { return plans; },
    get scene() { return scene; },
    get over() { return over; },
    lightLeft, freeHand, assign, unassign, setTarget, resolve, startScene,
  };
}