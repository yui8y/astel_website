// ===== 古い紙のテクスチャ（しみ・ざらつき・折り目） =====
let cached = null;

export function paperTexture() {
  if (cached) return cached; // 一度作ったら使い回す

  const S = 384;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');

  // 紙の色
  ctx.fillStyle = '#c8bb9c';
  ctx.fillRect(0, 0, S, S);

  // ざらつき：1ドットずつ、明るさを少しずつばらつかせる
  const img = ctx.getImageData(0, 0, S, S);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 26;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);

  // しみ：薄い茶色のぼんやりした丸
  for (let k = 0; k < 7; k++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const r = 20 + Math.random() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(110, 80, 40, 0.18)');
    g.addColorStop(1, 'rgba(110, 80, 40, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  }

  // 折り目：明るい線と暗い線を並べると、へこんだ折り目に見える
  const fold = S * 0.46;
  ctx.fillStyle = 'rgba(255, 252, 235, 0.3)';
  ctx.fillRect(0, fold, S, 1);
  ctx.fillStyle = 'rgba(60, 40, 20, 0.18)';
  ctx.fillRect(0, fold + 1, S, 1);

  // ふちを暗く（日焼け・汚れ）
  const edge = ctx.createRadialGradient(S / 2, S / 2, S * 0.35, S / 2, S / 2, S * 0.75);
  edge.addColorStop(0, 'rgba(70, 50, 30, 0)');
  edge.addColorStop(1, 'rgba(70, 50, 30, 0.35)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, S, S);

  cached = canvas.toDataURL();
  return cached;
}