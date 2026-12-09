// ダイスの種類
export const TYPES = {
  slash:  { label: '斬撃', attack: true },
  pierce: { label: '貫通', attack: true },
  blunt:  { label: '打撃', attack: true },
  block:  { label: '防御', attack: false },
  evade:  { label: '回避', attack: false },
};

// 戦闘ページ（cost：光の消費、dice：上から順に振る）
export const CARDS = {
  // ----- アステル -----
  astel_flash:   { name: '一閃', cost: 0, dice: [{ type: 'slash', min: 2, max: 5 }] },
  astel_step:    { name: '渡り', cost: 1, dice: [{ type: 'evade', min: 2, max: 5 }, { type: 'slash', min: 2, max: 4 }] },
  astel_lantern: { name: '灯火', cost: 1, dice: [{ type: 'blunt', min: 3, max: 6 }, { type: 'block', min: 2, max: 5 }] },
  astel_ticket:  { name: '切符', cost: 2, dice: [{ type: 'pierce', min: 3, max: 6 }, { type: 'pierce', min: 2, max: 5 }] },
  astel_meguri:  { name: '蠍の火', cost: 3, dice: [{ type: 'slash', min: 4, max: 8 }, { type: 'blunt', min: 3, max: 7 }, { type: 'pierce', min: 3, max: 6 }] },

  // ----- ウーティス -----
  outis_order:   { name: '抜剣', cost: 0, dice: [{ type: 'pierce', min: 2, max: 5 }] },
  outis_guard:   { name: '回避', cost: 1, dice: [{ type: 'evade', min: 3, max: 6 }, { type: 'pierce', min: 2, max: 4 }] },
  outis_thrust:  { name: '突き抜く', cost: 1, dice: [{ type: 'pierce', min: 3, max: 6 }, { type: 'block', min: 2, max: 4 }] },
  outis_tactic:  { name: '背後斬り', cost: 2, dice: [{ type: 'slash', min: 3, max: 7 }, { type: 'slash', min: 2, max: 5 }] },
  outis_command: { name: 'ト・パソス・マソス', cost: 3, dice: [{ type: 'pierce', min: 4, max: 8 }, { type: 'pierce', min: 4, max: 7 }, { type: 'block', min: 3, max: 6 }] },
};

// デッキ（同じページを何枚入れるか）
export const DECKS = {
  astel: ['astel_flash', 'astel_flash', 'astel_flash', 'astel_step', 'astel_step',
          'astel_lantern', 'astel_lantern', 'astel_ticket', 'astel_ticket', 'astel_meguri'],
  outis: ['outis_order', 'outis_order', 'outis_order', 'outis_guard', 'outis_guard',
          'outis_thrust', 'outis_thrust', 'outis_tactic', 'outis_tactic', 'outis_command'],
};
