import * as THREE from 'three';
import { Timer } from 'three/addons/misc/Timer.js';
import { createRenderer, createCamera, handleResize } from '../renderer.js';

// ===== 手合わせの背景：星の海に浮かぶ、ローポリの舞台 =====

// 頂点を少しだけずらして、ゴツゴツした岩っぽくする
function roughen(geometry, amount, seed = 1) {
  const pos = geometry.attributes.position;
  let s = seed;
  const rand = () => {                           // 毎回同じ形になる乱数
    s = (s * 16807) % 2147483647;
    return s / 2147483647 - 0.5;
  };
  const seen = new Map();                        // 同じ場所の頂点は、同じだけずらす（すき間を作らない）
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    if (!seen.has(key)) seen.set(key, [rand() * amount, rand() * amount, rand() * amount]);
    const [dx, dy, dz] = seen.get(key);
    pos.setXYZ(i, pos.getX(i) + dx, pos.getY(i) + dy, pos.getZ(i) + dz);
  }
  geometry.computeVertexNormals();
  return geometry;
}

const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, ...extra });

const TOP = 0.4;                                  // 舞台の上面の高さ
const SPOTS = { player: new THREE.Vector3(-3.4, TOP, 0.9), enemy: new THREE.Vector3(3.4, TOP, 0.9) };

export function createBattleStage() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0e0b14);
  scene.fog = new THREE.Fog(0x0e0b14, 12, 30);

  const camera = createCamera();
  camera.fov = 40;
  const renderer = createRenderer();
  renderer.domElement.classList.add('battle-bg');
  handleResize(renderer, camera);

  // 光
  scene.add(new THREE.AmbientLight(0x4a4060, 0.9));
  scene.add(new THREE.HemisphereLight(0x9aa0d0, 0x1a1422, 0.6));
  const sun = new THREE.DirectionalLight(0xffe2b0, 1.4);
  sun.position.set(-4, 8, 5);
  scene.add(sun);

  // ---- 舞台（八角形の台＋金の縁＋下の岩） ----
  const stage = new THREE.Group();
  const top = new THREE.Mesh(roughen(new THREE.CylinderGeometry(5.6, 5.0, 0.8, 8, 1), 0.08, 3), flat(0x3b3548));
  top.rotation.y = Math.PI / 8;
  stage.add(top);

  const inlay = new THREE.Mesh(new THREE.CylinderGeometry(4.9, 4.9, 0.05, 8), flat(0x2a2535));
  inlay.position.y = TOP + 0.01;
  inlay.rotation.y = Math.PI / 8;
  stage.add(inlay);

  const rim = new THREE.Mesh(new THREE.RingGeometry(4.95, 5.1, 8), flat(0xc9a24a, { side: THREE.DoubleSide, roughness: 0.5, metalness: 0.4 }));
  rim.rotation.set(-Math.PI / 2, 0, Math.PI / 8);
  rim.position.y = TOP + 0.04;
  stage.add(rim);

  const rock = new THREE.Mesh(roughen(new THREE.ConeGeometry(5.0, 4.2, 8, 3), 0.45, 7), flat(0x2b2634));
  rock.rotation.set(Math.PI, Math.PI / 8, 0);
  rock.position.y = -2.5;
  stage.add(rock);

  // 立ち位置の、うっすらした円
  for (const spot of Object.values(SPOTS)) {
    const mark = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.8, 8), flat(0xc9a24a, { side: THREE.DoubleSide, transparent: true, opacity: 0.5 }));
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(spot.x, TOP + 0.05, spot.z);
    stage.add(mark);
  }
  scene.add(stage);

  // ---- 奥の結晶 ----
  const crystals = new THREE.Group();
  [[-6.5, 2.2, -5, 2.6], [-4, 1.4, -7, 1.8], [5.5, 2.6, -6, 3.0], [8, 1.2, -4, 1.6], [1.5, 1.8, -9, 2.2]].forEach(([x, y, z, h], i) => {
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), flat(i % 2 ? 0x56508a : 0x3f5b7a, { roughness: 0.4 }));
    c.scale.set(1, h, 1);
    c.position.set(x, y, z);
    c.rotation.y = i;
    crystals.add(c);
  });
  scene.add(crystals);

  // ---- 浮かぶ小岩（カメラの手前には来ないよう、舞台の奥側だけを回る） ----
  const backZ = (angle, radius) => -2 - Math.abs(Math.sin(angle)) * radius * 0.6;
  const pebbles = [];
  for (let i = 0; i < 10; i++) {
    const p = new THREE.Mesh(roughen(new THREE.DodecahedronGeometry(0.25 + (i % 3) * 0.12, 0), 0.08, i + 11), flat(0x342e40));
    const angle = (i / 10) * Math.PI * 2;
    const radius = 6.5 + (i % 4) * 0.8;
    p.userData = { angle, radius, height: -0.5 + (i % 5) * 0.7, speed: 0.04 + (i % 3) * 0.02 };
    p.position.set(Math.cos(angle) * radius, p.userData.height, backZ(angle, radius));
    scene.add(p);
    pebbles.push(p);
  }

  // ---- 星 ----
  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 500; i++) {
    const r = 40 + Math.random() * 20;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.6;
    starPos.push(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi) - 6, -Math.abs(r * Math.sin(phi) * Math.sin(theta)));
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xfffff0, size: 0.18, sizeAttenuation: true, fog: false })));

  // ---- カメラ：縦長の画面では、少し引く ----
  const look = new THREE.Vector3(0, 1.4, 0);
  function placeCamera() {
    const pull = camera.aspect < 1 ? 1 + (1 - camera.aspect) * 0.9 : 1;
    camera.position.set(0, 3.4 * pull, 11 * pull);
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

  // ---- 動き：ゆっくり揺れる ----
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const timer = new Timer();
  let t = 0;
  renderer.setAnimationLoop((timestamp) => {
    timer.update(timestamp);
    const delta = Math.min(timer.getDelta(), 1 / 30);
    if (!reduceMotion) {
      t += delta;
      crystals.children.forEach((c, i) => { c.rotation.y += delta * (0.2 + i * 0.05); });
      pebbles.forEach((p) => {
        const d = p.userData;
        d.angle += delta * d.speed;
        p.position.set(Math.cos(d.angle) * d.radius, d.height + Math.sin(t + d.angle * 3) * 0.15, backZ(d.angle, d.radius));
        p.rotation.x += delta * 0.3;
      });
      camera.position.x = Math.sin(t * 0.25) * 0.15;
      camera.lookAt(look);
    }
    renderer.render(scene, camera);
  });

  return { spots };
}