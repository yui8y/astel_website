import { createBattle, playable } from './battle.js';
import { CARDS } from './cards.js';
import { startBattleView } from './battle-view.js';

const battle = createBattle('astel');


startBattleView(document.getElementById('battle'));

// Console から遊べるようにする（テスト用）
/*window.battle = battle;
window.show = () => {
  const { player: p, enemy: e } = battle;
  console.log(`ターン${battle.turn}｜自分 HP${p.hp} 精神${p.sanity} 光${p.light}｜相手 HP${e.hp} 精神${e.sanity}`);
  console.log('出せるカード:', playable(p).map((id) => `${id}（${CARDS[id].name}）`));
};
show();*/