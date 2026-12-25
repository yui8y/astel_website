import * as THREE from 'three';
import { Timer } from 'three/addons/misc/Timer.js';
import { createRenderer, createCamera, handleResize } from '../renderer.js';

// ===== 手合わせの背景：バスの車内（ローポリ） =====
// 横から見た車内。奥の壁に窓と座席、天井につり革。二人は手前の床に立つ。

const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, ...extra });

const WALL_Z = -2.6;          // 奥の壁の位置
const LEN = 22;               // 車内の長さ（左右）
const HEIGHT = 4.2;           // 天井の高さ
const SPOTS = { player: new THREE.Vector3(-3.4, 0, 1.4), enemy: new THREE.Vector3(3.4, 0, 1.4) };

function box(w, h, d, material, x, y, z, parent) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

export function createBattleStage() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07060a);
  scene.fog = new THREE.Fog(0x07060a, 11, 24);

  const camera = createCamera();
  camera.fov = 40;
  const renderer = createRenderer();
  renderer.domElement.classList.add('battle-bg');
  handleResize(renderer, camera);

  // ---- 色 ----
  const wood = flat(0x3a2b2c);          // 壁の板
  const woodDark = flat(0x241a1c);      // 柱・縁
  const floorMat = flat(0x2b2420);
  const metal = flat(0x1b2226, { roughness: 0.5, metalness: 0.5 });
  const seatMat = flat(0x2c2e33);
  const glass = new THREE.MeshBasicMaterial({ color: 0x7a8f9e, fog: true });   // 外の光（自分で光る）
  const glow = new THREE.MeshBasicMaterial({ color: 0xcfe6ee });                // ドアの光る線

  const bus = new THREE.Group();
  scene.add(bus);

  // ---- 床（板を少しずつ色違いで並べる） ----
  for (let i = 0; i < 14; i++) {
    const shade = i % 2 ? 0x342820 : 0x2e231c;          // 木の床（1枚おきに少し明るく）
    box(LEN, 0.1, 0.5, flat(shade), 0, -0.05, WALL_Z + 0.25 + i * 0.5, bus);
  }

  // ---- 奥の壁 ----
  box(LEN, HEIGHT, 0.2, wood, 0, HEIGHT / 2, WALL_Z - 0.1, bus);
  // 縦の板の継ぎ目
  for (let x = -LEN / 2; x <= LEN / 2; x += 0.9) box(0.05, HEIGHT, 0.06, woodDark, x, HEIGHT / 2, WALL_Z + 0.02, bus);
  // 腰の高さの横木
  box(LEN, 0.12, 0.25, woodDark, 0, 1.25, WALL_Z + 0.1, bus);
  box(LEN, 0.1, 0.2, woodDark, 0, 3.05, WALL_Z + 0.08, bus);

  // ---- 窓（縦長のガラスを3枚ずつ） ----
  const windowXs = [-6.6, -2.2, 2.2, 6.6];
  for (const wx of windowXs) {
    box(2.6, 1.75, 0.1, woodDark, wx, 2.15, WALL_Z + 0.04, bus);                // 窓枠
    for (const dx of [-0.8, 0, 0.8]) {
      box(0.62, 1.55, 0.05, glass, wx + dx, 2.15, WALL_Z + 0.1, bus);           // ガラス
    }
    box(2.7, 0.1, 0.3, woodDark, wx, 1.3, WALL_Z + 0.18, bus);                  // 窓の下の台
  }

  // ---- 窓から差し込む光：床に落ちる窓の形の明かりと、うっすらした光の筋 ----
  // 窓の桟（ガラスとガラスのすき間）の部分は光が当たらないので、そのまま影の線になる
  const SHIFT = 0.45;                  // 手前に来るほど右へずれる（光が斜めに差し込む）
  const REACH = 3.4;                   // 床の明かりが、壁からどこまで伸びるか
  const lightMat = new THREE.MeshBasicMaterial({
    color: 0xb8d0e0, transparent: true, opacity: 0.18,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const shaftMat = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const shear = new THREE.Matrix4().makeShear(0, SHIFT, 0, 0, 0, 0);   // x を z に合わせてずらす
  for (const wx of windowXs) {
    for (const dx of [-0.8, 0, 0.8]) {
      const patch = new THREE.PlaneGeometry(0.55, REACH);
      patch.rotateX(-Math.PI / 2);                 // 床に寝かせる
      patch.applyMatrix4(shear);                   // 平行四辺形にする
      const mesh = new THREE.Mesh(patch, lightMat);
      mesh.position.set(wx + dx + SHIFT * (REACH / 2), 0.015, WALL_Z + 0.4 + REACH / 2);
      bus.add(mesh);
    }
    // 光の筋：窓から床の明かりまで、上ほど濃く・下ほど薄く
    const top = 2.9;
    const nearZ = WALL_Z + 0.15;
    const farZ = WALL_Z + 0.4 + REACH;
    const shaft = new THREE.BufferGeometry();
    shaft.setAttribute('position', new THREE.Float32BufferAttribute([
      wx - 1.15, top, nearZ,   wx + 1.15, top, nearZ,
      wx + 1.15 + SHIFT * REACH, 0.02, farZ,   wx - 1.15 + SHIFT * REACH, 0.02, farZ,
    ], 3));
    shaft.setAttribute('color', new THREE.Float32BufferAttribute([
      0.72, 0.82, 0.88, 0.09,   0.72, 0.82, 0.88, 0.09,
      0.72, 0.82, 0.88, 0.0,    0.72, 0.82, 0.88, 0.0,
    ], 4));
    shaft.setIndex([0, 2, 1, 0, 3, 2]);
    bus.add(new THREE.Mesh(shaft, shaftMat));
  }

  // ---- 座席（窓の下に、背もたれ付きの席） ----
  for (const sx of [-4.4, 0, 4.4, 8.6, -8.6]) {
    const seat = new THREE.Group();
    box(1.3, 0.14, 0.95, seatMat, 0, 0.62, 0, seat);                             // 座面
    box(0.16, 1.2, 0.95, seatMat, 0.62, 1.2, 0, seat);                           // 背もたれ
    box(0.06, 0.6, 0.06, metal, -0.55, 0.3, 0.4, seat);                          // 脚
    box(0.06, 0.6, 0.06, metal, -0.55, 0.3, -0.4, seat);
    box(1.3, 0.5, 0.9, woodDark, 0, 0.27, -0.02, seat);                          // 下の箱
    seat.position.set(sx, 0, WALL_Z + 0.65);
    bus.add(seat);
  }

  // ---- 左のドア（光る線が2本） ----
  const doorX = -10.3;
  box(1.8, 3.0, 0.12, woodDark, doorX, 1.5, WALL_Z + 0.06, bus);
  for (const dx of [-0.35, 0.35]) box(0.07, 2.3, 0.05, glow, doorX + dx, 1.5, WALL_Z + 0.14, bus);

  // ---- 天井と梁 ----
  box(LEN, 0.15, 4, woodDark, 0, HEIGHT, WALL_Z + 2, bus);
  for (let x = -LEN / 2; x <= LEN / 2; x += 3.2) box(0.2, 0.25, 4, flat(0x1a1315), x, HEIGHT - 0.15, WALL_Z + 2, bus);

  // ---- つり革（三角の輪が、手すりからぶら下がる） ----
  const railZ = WALL_Z + 0.9;
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, LEN, 6), metal);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(0, 3.55, railZ);
  bus.add(rail);
  const straps = [];
  for (let x = -9; x <= 9; x += 1.5) {
    const strap = new THREE.Group();
    box(0.04, 0.5, 0.03, metal, 0, -0.25, 0, strap);                               // ベルト
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 4, 3), metal);  // 3角形の輪
    ring.position.y = -0.62;
    ring.rotation.z = Math.PI / 2;
    strap.add(ring);
    strap.position.set(x, 3.55, railZ);
    strap.userData.phase = x;
    bus.add(strap);
    straps.push(strap);
  }

  // ---- 手すりの柱 ----
  for (const px of [6.6, -6.6]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, HEIGHT, 6), metal);
    pole.position.set(px, HEIGHT / 2, WALL_Z + 1.7);
    bus.add(pole);
  }

  // ---- 立ち位置の、うっすらした輪 ----
  for (const spot of Object.values(SPOTS)) {
    const mark = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.82, 8), flat(0xc9a24a, { side: THREE.DoubleSide, transparent: true, opacity: 0.35 }));
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(spot.x, 0.02, spot.z);
    bus.add(mark);
  }

  // ---- 光：暗い車内に、窓から青白い光 ----
  scene.add(new THREE.AmbientLight(0x3a3040, 0.8));   // 少し暗めにして、窓の光を目立たせる
  scene.add(new THREE.HemisphereLight(0x8090a8, 0x140e10, 0.5));
  const windowLight = new THREE.DirectionalLight(0xb8d0e0, 1.1);
  windowLight.position.set(1, 4, -6);           // 窓の外（奥）から差し込む
  scene.add(windowLight);
  const front = new THREE.DirectionalLight(0xffe0c0, 0.5);
  front.position.set(-3, 5, 8);
  scene.add(front);

  // ---- カメラ：横から車内を見る。縦長の画面では少し引く ----
  const look = new THREE.Vector3(0, 1.5, 0);
  function placeCamera() {
    const pull = camera.aspect < 1 ? 1 + (1 - camera.aspect) * 0.9 : 1;
    camera.position.set(0, 2.2 * pull, 10.5 * pull);
    camera.lookAt(look);
    camera.updateProjectionMatrix();
  }
  placeCamera();
  window.addEventListener('resize', placeCamera);

  // 立ち位置が、画面のどこに映っているか（px）
  function spots() {
    const result = {};
    for (const [side, point] of Object.entries(SPOTS)) {
      const v = point.clone().project(camera);
      result[side] = {
        x: (v.x + 1) / 2 * window.innerWidth,
        y: (1 - v.y) / 2 * window.innerHeight,
      };
    }
    return result;
  }

  // ---- 動き：走るバスみたいに、つり革と車体がわずかに揺れる ----
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const timer = new Timer();
  let t = 0;
  renderer.setAnimationLoop((timestamp) => {
    timer.update(timestamp);
    const delta = Math.min(timer.getDelta(), 1 / 30);
    if (!reduceMotion) {
      t += delta;
      straps.forEach((s) => { s.rotation.x = Math.sin(t * 1.6 + s.userData.phase * 0.3) * 0.08; });
      bus.position.y = Math.sin(t * 7) * 0.008;                 // ガタンゴトン
      const flicker = Math.sin(t * 0.8);
      glass.color.setHSL(0.56, 0.18, 0.52 + flicker * 0.04);   // 外の光が、ゆっくり明暗
      lightMat.opacity = 0.18 + flicker * 0.03;               // 床の明かりも、一緒に
    }
    renderer.render(scene, camera);
  });

  return { spots };
}