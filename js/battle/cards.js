// 攻撃の種類
export const TYPES = {
  slash:  { label: '斬撃', attack: true },
  pierce: { label: '貫通', attack: true },
  blunt:  { label: '打撃', attack: true },
  block:  { label: '防御', attack: false },
  evade:  { label: '回避', attack: false },
};

// カード（威力 ＝ base ＋ 表のコインの数 × coinPower）
export const CARDS = {
  // ----- アステル -----
  astel_flash:   { name: '一閃', cost: 1, type: 'slash',  base: 3, coins: 2, coinPower: 2 },
  astel_lantern: { name: '灯火', cost: 2, type: 'blunt',  base: 4, coins: 3, coinPower: 2 },
  astel_ticket:  { name: '切符', cost: 3, type: 'pierce', base: 5, coins: 3, coinPower: 3 },
  astel_step:    { name: '渡り', cost: 0, type: 'evade',  base: 2, coins: 2, coinPower: 2 },

  // ----- ウーティス -----
  outis_order:   { name: '抜剣', cost: 1, type: 'pierce', base: 3, coins: 2, coinPower: 2 },
  outis_guard:   { name: '回避', cost: 0, type: 'block',  base: 3, coins: 2, coinPower: 2 },
  outis_thrust:  { name: '突き抜く',  cost: 2, type: 'pierce', base: 4, coins: 3, coinPower: 2 },
  outis_tactic:  { name: '背後斬り', cost: 3, type: 'slash',  base: 6, coins: 2, coinPower: 3 },
};

// デッキ（同じカードを何枚入れるか）
export const DECKS = {
  astel: ['astel_flash', 'astel_flash', 'astel_flash', 'astel_lantern', 'astel_lantern',
          'astel_ticket', 'astel_step', 'astel_step', 'astel_step'],
  outis: ['outis_order', 'outis_order', 'outis_order', 'outis_thrust', 'outis_thrust',
          'outis_tactic', 'outis_guard', 'outis_guard', 'outis_guard'],
};