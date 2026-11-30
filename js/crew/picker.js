import * as THREE from 'three';

// マウスで3Dの物を選ぶ
export function createPicker(camera, targets, { onHover, onPick }) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let hovered = null;

  // 画面の位置を -1〜1 に直して、光線を飛ばす
  function check(event) {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(event.clientY / window.innerHeight) * 2 + 1; // 画面は下がプラス、3Dは上がプラス
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(targets, false)[0];
    return hit ? hit.object : null;
  }

  window.addEventListener('pointermove', (event) => {
    const next = check(event);
    if (next !== hovered) {
      hovered = next;
      document.body.style.cursor = hovered ? 'pointer' : '';
      onHover(hovered);
    }
  });

  window.addEventListener('click', (event) => {
    const target = check(event);
    if (target) onPick(target);
  });
}