import * as THREE from 'three';
import { woodTexture, wallpaperTexture } from './textures.js';
import { createLantern } from './lantern.js';
import { createBookshelf } from '../bookshelf.js';
import { bookStack, inkwell, teacup, ticketPunch, starFrame } from './props.js'; // 小物
import { createWindow } from './background.js';
import { profiles } from '../crew-data.js';
import { recordTexture } from '../record-texture.js';

// ローポリの材質を作る道具
const mat = (color) => new THREE.MeshStandardMaterial({ color, flatShading: true });

// 箱を作って置く道具
function box(w, h, d, color, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  mesh.position.set(x, y, z);
  return mesh;
}

// 並べ方 [左右, 前後, 回転, 高さ]（高さは省略できる）
const LAYOUTS = {
  wide: {
    lantern:     [-1.3, -0.55, 0],
    astel:       [-0.15, 0.25, 0.12],
    outis:       [0.85, 0.1, -0.08, 0.015],
    ticketPunch: [-0.65, -0.6, 0.8],
  },
  tall: {
    lantern:     [-0.9, -0.95, 0],
    astel:       [-0.3, 0.05, 0.08],
    outis:       [0.3, 0.75, -0.1, 0.045],
    ticketPunch: [0.4, -0.85, 0.6],
  },
};

export function createDesk() {
  const group = new THREE.Group();
  const DESK_W = 6.0;
  const DESK_D = 2.6;

  // ===== 部屋（暗がり） =====
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), mat(0x1c1622));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.25;
  group.add(floor);

  // ===== 本棚（左右） =====
  const shelfLeft = createBookshelf({ width: 2.8, seed: 12 });
  shelfLeft.position.set(-2.4, -1.25, -2.25);
  group.add(shelfLeft);

  const shelfRight = createBookshelf({ width: 2.8, seed: 34 });
  shelfRight.position.set(2.4, -1.25, -2.25);
  group.add(shelfRight);

  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 10),
    new THREE.MeshStandardMaterial({ map: wallpaperTexture(), flatShading: true })
  );
  wall.position.set(0, 3, -2.5);
  group.add(wall);

  // ===== 窓（本棚のあいだ） =====
  const win = createWindow({ width: 1.2, height: 1.5 });
  win.position.set(0, 1.0, -2.47);
  group.add(win);

  // ===== 机（木目） =====
  const deskWood = new THREE.MeshStandardMaterial({ map: woodTexture({ repeatX: 3, repeatY: 1 }), flatShading: true });
  const top = new THREE.Mesh(new THREE.BoxGeometry(DESK_W, 0.15, DESK_D), deskWood);
  top.position.y = -0.075;
  group.add(top);
  const lx = DESK_W / 2 - 0.15;
  const lz = DESK_D / 2 - 0.15;
  for (const [x, z] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.1, 0.15), deskWood);
    leg.position.set(x, -0.7, z);
    group.add(leg);
  }

  // ===== 机の上の小物 =====
  const place = (object, x, z, ry = 0) => {
    object.position.set(x, 0, z);
    object.rotation.y = ry;
    group.add(object);
  };
  place(bookStack(), -1.55, 0.6, 0.3);
  place(inkwell(), 0.3, -0.75);
  place(teacup(), 1.6, 0.65, 0.5);

  const punch = ticketPunch();  // 位置は setLayout が決める
  group.add(punch);

  // ===== 壁の星図 =====
  const frame = starFrame();
  frame.position.set(0.8, 2.3, -2.46);
  group.add(frame);

  // ===== ランタン =====
  const lantern = createLantern();
  lantern.object.scale.setScalar(1.6);
  group.add(lantern.object);

  // ===== 二人のファイル =====
  const astelFile = box(0.9, 0.03, 1.2, profiles.astel.color, 0, 0.015, 0);
  const outisFile = box(0.9, 0.03, 1.2, profiles.outis.color, 0, 0.015, 0);
  astelFile.userData.id = 'astel';  // どっちのファイルか分かる名札
  outisFile.userData.id = 'outis';
  group.add(astelFile, outisFile);

  // ファイルのふちの線（マウスが乗ったら光る）
  function addOutline(file) {
    const outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(file.geometry),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 })
    );
    outline.scale.set(1.02, 1.5, 1.02); // 箱の面と重ならないように、ほんの少し大きく
    file.add(outline);
    file.userData.outline = outline;
  }
  addOutline(astelFile);
  addOutline(outisFile);

  // ファイルの上に、記録書を乗せる
  function addRecord(file, profile) {
    const texture = recordTexture(profile);
    const paper = new THREE.Mesh(
      new THREE.PlaneGeometry(0.81, 1.08),
      new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.95,                         // 紙なので、テカらせない
        polygonOffset: true,                     // ファイルの天面とチカチカしないように
        polygonOffsetFactor: -1,
      })
    );
    paper.rotation.x = -Math.PI / 2;   // 寝かせる（記録書の上側が奥になる）
    paper.position.y = 0.016;          // ファイルの天面（0.015）のほんの少し上
    paper.receiveShadow = true;
    file.add(paper);                   // ファイルの子にする → 一緒に動く・回る
    return texture.userData.ready;
  }
  const recordsReady = Promise.all([
    addRecord(astelFile, profiles.astel),
    addRecord(outisFile, profiles.outis),
  ]);

  // ===== 星図（アステルの持ち物） =====
  const chart = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.7), mat(0x2c3a5c));
  chart.rotation.x = -Math.PI / 2;
  chart.rotation.z = 0.3;
  chart.position.set(1.25, 0.002, -0.65);
  group.add(chart);

  // ===== 影を受ける・落とす（全部作った後に） =====
  floor.receiveShadow = true;
  wall.receiveShadow = true;
  top.receiveShadow = true;
  astelFile.castShadow = astelFile.receiveShadow = true;
  outisFile.castShadow = outisFile.receiveShadow = true;

  // ===== マウスが乗っているファイル =====
  let hovered = null;
  function setHovered(file) {
    hovered = file;
  }
  
  // ===== 最初の案内で、ファイルを一瞬光らせる =====
  let flashTime = 0;                        // 光る残り時間（秒）
  function flash(duration = 1.6) {
    flashTime = duration;
  }

  // ===== 毎フレーム =====
  const damp = THREE.MathUtils.damp;
  let t = 0;
  function update(delta) {
    t += delta;
    lantern.update(delta);

    flashTime = Math.max(0, flashTime - delta);
    const flashGlow = flashTime > 0 ? (0.5 + Math.sin(t * 8) * 0.5) * Math.min(1, flashTime) : 0;
    for (const file of [astelFile, outisFile]) {
      const hoverGlow = file === hovered ? 0.85 + Math.sin(t * 4) * 0.15 : 0; // 乗っていたら、ゆっくり明滅
      const glow = Math.max(hoverGlow, flashGlow);                              // 案内の光と、強い方を使う
      const m = file.userData.outline.material;
      m.opacity = damp(m.opacity, glow, 12, delta);                            // ふわっと光る・消える
    }
  }

  // ===== 並べ方を切り替える =====
  function setLayout(name) {
    const L = LAYOUTS[name];
    const put = (obj, [x, z, ry, y]) => {
      obj.position.x = x;
      obj.position.z = z;
      obj.rotation.y = ry;
      if (y !== undefined) obj.position.y = y;
    };
    put(lantern.object, L.lantern);
    put(astelFile, L.astel);
    put(outisFile, L.outis);
    put(punch, L.ticketPunch);
  }

  return { object: group, files: { astel: astelFile, outis: outisFile }, update, setLayout, setHovered, flash, ready: recordsReady };
}