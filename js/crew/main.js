import * as THREE from 'three';
import { Timer } from 'three/addons/misc/Timer.js';
import { createRenderer, createCamera, handleResize } from '../renderer.js';
import { createDesk } from './desk/desk.js';
import { createCameraIntro } from './camera-intro.js';
import { createViewFitter } from './view-fitter.js';
import { profiles } from './crew-data.js';
import { createPicker } from './picker.js';
import { showProfile } from './profile-card.js';
import { finishLoading } from '../load/loading.js';

// ===== 舞台・カメラ・ライト =====
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x15111c); // 夜の書斎

const camera = createCamera();
const renderer = createRenderer();
handleResize(renderer, camera);

scene.add(new THREE.AmbientLight(0x3a3048, 1.0));               // 部屋全体のうっすらした明るさ
scene.add(new THREE.HemisphereLight(0x8a6a4a, 0x1a1422, 0.5));  // 上は暖かく、下は暗い紫

// ===== 机 =====
const desk = createDesk();
scene.add(desk.object);

// ===== カメラの位置（画面の形ごと） =====
const bases = {
  wide: {                                          // パソコン：机に向かって座る
    from:     new THREE.Vector3(0, 2.3, 2.0),
    lookFrom: new THREE.Vector3(0, 0.5, -0.5),
    to:       new THREE.Vector3(0, 1.9, 2.0),
    lookTo:   new THREE.Vector3(0.3, 0.3, 0.1),
    width: 3.0,
    fogNear: 3.5, fogFar: 9,
  },
  tall: {                                          // スマホ：少し上から見下ろす
    from:     new THREE.Vector3(0, 3.0, 2.0),
    lookFrom: new THREE.Vector3(0, 0.3, -0.6),
    to:       new THREE.Vector3(0, 2.8, 1.3),
    lookTo:   new THREE.Vector3(0, 0, -0.05),
    width: 1.6,
    fogNear: 3.5, fogFar: 9,
  },
};
scene.fog = new THREE.Fog(0x15111c, bases.wide.fogNear, bases.wide.fogFar);

// ===== 画面の形に合わせる（机の並べ方も一緒に） =====
const view = createViewFitter(camera, scene, {
  bases,
  onLayout: (mode) => desk.setLayout(mode),
});

// ===== 机に向かうカメラ =====
const intro = createCameraIntro(camera, { ...view, duration: 2.8 });

// ===== ロード画面（記録書が描けるまで待つ） =====
let started = false;
finishLoading([desk.ready]).then(() => {
  started = true;
  setTimeout(showHint, 2800);
});

// ===== 最初だけの案内 =====
const HINT_KEY = 'crew-hint-seen';
const hint = document.getElementById('crew-hint');
const canHover = window.matchMedia('(hover: hover)').matches;   // マウスがある端末か
hint.textContent = canHover ? 'ファイルをクリックして、記録を開く' : 'ファイルをタップして、記録を開く';

let hintSeen = false;
try { hintSeen = localStorage.getItem(HINT_KEY) === '1'; } catch {}

function showHint() {
  if (hintSeen) return;
  hint.classList.add('is-shown');
  desk.flash();
}
function hideHint() {
  hint.classList.remove('is-shown');
  hintSeen = true;
  try { localStorage.setItem(HINT_KEY, '1'); } catch {}
}


// ===== ファイルを選んで、プロフィールを開く =====
let openCard = null;
createPicker(camera, [desk.files.astel, desk.files.outis], {
  element: renderer.domElement,
  onHover: (file) => desk.setHovered(file),
  onPick: (file) => {
    if (!started || openCard) return;   // ロード中は開かない
    hideHint();
    desk.setHovered(null);
    openCard = showProfile(profiles[file.userData.id], {
      onClose: () => { openCard = null; },
    });
  },
});

// ===== アニメーション（必ず最後） =====
const timer = new Timer();
function animate(timestamp) {
  timer.update(timestamp);
  const delta = Math.min(timer.getDelta(), 1 / 30);   // ← 長くても 1/30 秒分しか進めない
  
  if (started) intro.update(delta);   // ロード画面が消えてから、座る動きを始める
  desk.update(delta);
  renderer.render(scene, camera);
  //console.log(renderer.info.render.calls);   // 1フレームのドローコール数
}
renderer.setAnimationLoop(animate);