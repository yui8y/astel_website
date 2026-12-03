import * as THREE from 'three';
import { paperTexture } from './paper.js';

// 記録書（HTMLのカード）と同じ 480 × 640 の座標で、canvas に描き直す
const W = 480;
const H = 640;
const SCALE = 0.5;

const INK = '#2b2620';
const RED = '#8b1e1e';
const BLACK = '#141210';
const MINCHO = "'Zen Old Mincho', serif";
const DOT = "'DotGothic16', monospace";

// ===== 画像を読み込む（読み終わったら resolve。失敗しても止まらない） =====
function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// ===== 文章をに分ける：{{ }} → 黒塗り、<< >> → 赤字 =====
function toPieces(text, red = false, out = []) {
  if (text === null) {
    out.push({ redact: 6 });
    return out;
  }
  String(text)
    .split(/(\{\{[\s\S]+?\}\}|<<[\s\S]+?>>)/)
    .forEach((part) => {
      if (part.startsWith('{{') && part.endsWith('}}')) {
        out.push({ redact: Array.from(part.slice(2, -2)).length });
      } else if (part.startsWith('<<') && part.endsWith('>>')) {
        toPieces(part.slice(2, -2), true, out);   // 赤字の中の黒塗りも拾う
      } else if (part) {
        out.push({ text: part, red });
      }
    });
  return out;
}

// ===== 折り返しを計算して、行のリストにする =====
// 日本語は単語の区切りが無いので、1文字ずつ詰めていく
function layout(ctx, pieces, maxWidth, size) {
  const lines = [[]];
  let x = 0;
  const newLine = () => { lines.push([]); x = 0; };
  const put = (item, w) => {
    if (x + w > maxWidth && x > 0) newLine();
    lines[lines.length - 1].push({ ...item, x });
    x += w;
  };

  for (const piece of pieces) {
    if (piece.redact) {
      put({ redact: true, w: piece.redact * size }, piece.redact * size);
      continue;
    }
    for (const ch of piece.text) {
      if (ch === '\n') { newLine(); continue; }
      if (ch === ' ' && x === 0) continue;   // 行頭のスペースは消す（CSS の pre-line と同じ）
      const w = ctx.measureText(ch).width;
      put({ ch, red: piece.red }, w);
    }
  }
  return lines;
}

// ===== 行のリストを描く =====
function drawLines(ctx, lines, left, top, size, lineHeight, font) {
  lines.forEach((line, i) => {
    const y = top + i * lineHeight;
    for (const item of line) {
      if (item.redact) {
        ctx.fillStyle = BLACK;
        ctx.fillRect(left + item.x, y - size * 0.95, item.w, size * 1.2);
      } else {
        ctx.font = `${item.red ? 700 : 400} ${size}px ${font}`;
        ctx.fillStyle = item.red ? RED : INK;
        ctx.fillText(item.ch, left + item.x, y);
      }
    }
  });
  return top + lines.length * lineHeight;   // 次に書き始める高さ
}

// 文章を折り返して描く（描き終わった高さを返す）
function drawText(ctx, text, { left, top, width, size, lineHeight, font = MINCHO }) {
  ctx.font = `${size}px ${font}`;
  const lines = layout(ctx, toPieces(text), width, size);
  return drawLines(ctx, lines, left, top, size, lineHeight, font);
}

// 画像を枠の中にまるごと収める（CSS の object-fit: contain と同じ）
function drawContain(ctx, img, x, y, w, h) {
  const s = Math.min(w / img.width, h / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

// ===== 記録書を1枚描く =====
function drawRecord(ctx, profile, { paper, portrait, emblem }) {
  // 紙
  ctx.fillStyle = '#c8bb9c';
  ctx.fillRect(0, 0, W, H);
  if (paper) ctx.drawImage(paper, 0, 0, W, H);

  // 透かし
  if (emblem) {
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.filter = 'grayscale(1)';
    const ew = W * 0.7;
    const eh = emblem.height * (ew / emblem.width);
    ctx.drawImage(emblem, (W - ew) / 2, H * 0.58 - eh / 2, ew, eh);
    ctx.restore();
  }

  // 上の帯
  ctx.fillStyle = profile.color;
  ctx.fillRect(0, 0, W, 44);
  ctx.fillStyle = '#e9e2cf';
  ctx.font = `16px ${DOT}`;
  ctx.fillText('LIMBUS COMPANY', 24, 28);
  ctx.globalAlpha = 0.7;
  ctx.fillText(profile.number ?? '', 24 + ctx.measureText('LIMBUS COMPANY').width + 24, 28);
  ctx.globalAlpha = 1;

  // 写真（左）
  const px = 24, py = 72, pw = 150, ph = 200;
  if (portrait) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 2;
    drawContain(ctx, portrait, px, py, pw, ph);
    ctx.restore();
  } else {
    ctx.fillStyle = '#2a251e';
    ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = 'rgba(107, 98, 82, 0.7)';           // シルエット
    ctx.beginPath();
    ctx.arc(px + pw / 2, py + ph * 0.35, pw * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(px + pw / 2, py + ph * 0.95, pw * 0.38, ph * 0.3, 0, 0, Math.PI * 2);
    ctx.save();
    ctx.clip(new Path2D(`M${px} ${py}h${pw}v${ph}h${-pw}z`));
    ctx.fill();
    ctx.restore();
  }

  // テープ（中央一点止め）
  ctx.save();
  ctx.translate(px + pw / 2, py);
  ctx.rotate(-3 * Math.PI / 180);
  ctx.fillStyle = 'rgba(235, 225, 195, 0.65)';
  ctx.fillRect(-30, -9, 60, 18);
  ctx.restore();

  // 項目（右）
  const fx = px + pw + 24;
  const rows = [['氏名', profile.name], ['生年月日', profile.reading], ...profile.facts];
  ctx.font = `16px ${MINCHO}`;
  const labelW = Math.max(...rows.map(([label]) => ctx.measureText(`${label}：`).width));
  let fy = py + 18;
  for (const [label, value] of rows) {
    ctx.font = `16px ${MINCHO}`;
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = INK;
    ctx.fillText(`${label}：`, fx, fy);
    ctx.globalAlpha = 1;
    fy = drawText(ctx, value, {
      left: fx + labelW + 10, top: fy, width: W - 24 - (fx + labelW + 10), size: 16, lineHeight: 26,
    }) + 10;
  }

  // 記録欄
  const notes = profile.notes ?? [];
  let y = py + ph + 20 + 12;
  for (const note of notes.filter((n) => !n.by)) {
    if (note.title) {
      y = drawText(ctx, note.title, { left: 24, top: y + 4, width: W - 48, size: 13, lineHeight: 22 });
    }
    y = drawText(ctx, note.text, { left: 24, top: y + 10, width: W - 48, size: 12, lineHeight: 21.6 });
  }

  // 名言（一番下）
  const sayings = notes.filter((n) => n.by);
  let bottom = H - 28;
  for (const note of sayings.reverse()) {
    ctx.font = `13px ${MINCHO}`;
    const lines = layout(ctx, toPieces(`「${note.text}」`), W - 56, 13);
    const textH = lines.length * 24.7;
    const top = bottom - 18 - textH;
    drawLines(ctx, lines, 28, top + 13, 13, 24.7, MINCHO);

    ctx.font = `12px ${MINCHO}`;
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = INK;
    const by = `――${note.by}`;
    ctx.fillText(by, W - 28 - ctx.measureText(by).width, bottom);
    ctx.globalAlpha = 1;
    bottom = top - 14;
  }
}

// ===== 外から使うのはこれだけ =====
// まず紙の色だけのテクスチャを返し、画像とフォントが届いたら描き直す
export function recordTexture(profile) {
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d');
  ctx.scale(SCALE, SCALE);           // ここから先は 480 × 640 のつもりで描ける
  ctx.textBaseline = 'alphabetic';

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;            // 斜めから見ても、にじみにくく

  drawRecord(ctx, profile, {});      // 仮の1枚

  texture.userData.ready = Promise.all([
    loadImage(paperTexture()),
    loadImage(profile.portrait),
    loadImage(profile.emblem),
    document.fonts.load(`16px ${MINCHO}`),
    document.fonts.load(`700 16px ${MINCHO}`),
    document.fonts.load(`16px ${DOT}`),
  ]).then(([paper, portrait, emblem]) => {
    drawRecord(ctx, profile, { paper, portrait, emblem });
    texture.needsUpdate = true;
  });

  return texture;
}
