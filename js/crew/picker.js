import * as THREE from 'three';

const TOUCH_RADIUS = 18;   // 指で触ったとき、この半径（px）以内なら「当たり」にする
const DRAG_LIMIT = 10;     // これ以上指が動いたら、「なぞった」とみなして開かない
const TAP_DELAY = 150;     // 指のとき、光ってから開くまでの時間（ms）

// 指で触った点のまわり、8方向も調べる（中心＋円周）
const OFFSETS = [[0, 0]];
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2;
  OFFSETS.push([Math.cos(a), Math.sin(a)]);
}

// マウス・指で3Dの物を選ぶ
export function createPicker(camera, targets, { element = window, onHover, onPick }) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let hovered = null;
  let downAt = null;   // 押した場所（なぞったか判定する用）
  let lastType = 'mouse';   // 最後に押したのが、マウスか指か

  // 画面の1点から光線を飛ばして、当たった物を返す
  function castAt(x, y) {
    pointer.x = (x / window.innerWidth) * 2 - 1;
    pointer.y = -(y / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(targets, false)[0];
    return hit ? hit.object : null;
  }

  // マウスなら1点だけ、指なら周りも調べる
  function check(event, isTouch) {
    const r = isTouch ? TOUCH_RADIUS : 0;
    for (const [dx, dy] of OFFSETS) {
      const found = castAt(event.clientX + dx * r, event.clientY + dy * r);
      if (found) return found;
      if (r === 0) break;   // マウスは中心だけで十分
    }
    return null;
  }

  function setHovered(next) {
    if (next === hovered) return;
    hovered = next;
    document.body.style.cursor = hovered ? 'pointer' : '';
    onHover(hovered);
  }

  // ホバーはマウスのときだけ
  element.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') setHovered(check(event, false));
  });

  element.addEventListener('pointerdown', (event) => {
    downAt = { x: event.clientX, y: event.clientY };
    lastType = event.pointerType;   // ← 押した瞬間に覚えておく
  });

   element.addEventListener('click', (event) => {
    if (downAt && Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > DRAG_LIMIT) return;
    
    // click が教えてくれなければ、押したときに覚えた種類を使う
    const type = event.pointerType || lastType;
    const isTouch = type === 'touch' || type === 'pen';
    const target = check(event, isTouch);

    if (!target) return;

    if (isTouch) {
      setHovered(target);                          // まず白く光らせて「触ったよ」を伝える
      setTimeout(() => {
        setHovered(null);
        onPick(target);
      }, TAP_DELAY);
    } else {
      onPick(target);
    }
  });
}