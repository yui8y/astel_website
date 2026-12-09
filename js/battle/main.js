import { startBattleView } from './battle-view.js';
import { createBattleStage } from './stage3d.js';

const backdrop = createBattleStage();

// ゲーム画面（二人は、3Dの舞台の立ち位置に置く）
startBattleView(document.getElementById('battle'), { spots: backdrop.spots });

// Console から遊べるようにする（テスト用）
/*window.battle = battle;
window.show = () => {
  const { player: p, enemy: e } = battle;
  console.log(`ターン${battle.turn}｜自分 HP${p.hp} 精神${p.sanity} 光${p.light}｜相手 HP${e.hp} 精神${e.sanity}`);
  console.log('出せるカード:', playable(p).map((id) => `${id}（${CARDS[id].name}）`));
};
show();*/