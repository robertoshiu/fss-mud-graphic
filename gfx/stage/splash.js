// 主視覺：把一個人放進有戲的構圖裡——夜空、巨月、繞身的劍氣與飄帶、甩開的長髮。
// 標題畫面、首領登場與角色面板共用。
import { clamp, ease, lerp, mix, rgba, rng } from './util.js';
import { POSES } from './figures.js';
import { outfitOf } from './wardrobe.js';
import { sculpt, sculptReady } from './sculpt/figure.js';
import { rgb } from './sculpt/mesh.js';
import { coverRect, standRect } from './gallery.js';

const TAU = Math.PI * 2, { sin, cos, PI } = Math;
// 色調：[夜空頂, 夜空底, 光, 亮光, 襯色]
export const MOODS = Object.freeze({
  azure: ['#050a1c', '#17386a', '#2f9fe0', '#c8f4ff', '#6a5fd0'], jade: ['#04121a', '#0f4a52', '#2fc4a8', '#d8fff0', '#d9b04a'], violet: ['#0a0618', '#33205e', '#9a6af0', '#efe0ff', '#4a7ae0'],
  crimson: ['#12050c', '#4a1420', '#f0503a', '#ffe0b8', '#8a2a5a'], gold: ['#0e0a12', '#4a3420', '#e8a83a', '#fff2cc', '#4a8aa8'],
});
export const moodOf = (fit) => (fit.role === 'demon' ? 'crimson' : fit.role === 'monk' ? 'gold' : fit.kirin ? 'crimson' : fit.role === 'robber' ? 'violet' : ['azure', 'jade', 'violet', 'azure'][(fit.h || 0) % 4]);

// 姿勢：手腳相對肩與地面的位置
const R = (o) => ({ ...POSES.idle, rig: { wind: 0.95, ...o } });
export const STANCES = Object.freeze({
  seal: R({ face: 1.16, yaw: -0.02, roll: 0.13, sway: 0.9, shoulder: -0.16, twist: 0.5, H1: [13, -4, 5], P1: [-0.1, -1, 0.5], H0: [4, -25, -9], P0: [-0.7, -0.3, -0.8], F1: [9, 3.6, 10], F0: [-9, 3.6, -8], gesture: [0.1, 1, -0.12] }),
  draw: R({ face: 1.02, yaw: 0.12, roll: -0.1, sway: -0.8, shoulder: 0.2, twist: -0.6, H1: [16, -10, 14], P1: [-0.3, -0.8, 0.6], H0: [-10, -18, -14], P0: [-0.5, -0.4, -0.9], F1: [16, 3.6, 8], F0: [-13, 3.6, -9] }),
  // 手上拿著東西：持物在腰側，不擋臉
  hold: R({ wind: 0.8, face: 1.14, yaw: 0, roll: 0.1, sway: 0.7, shoulder: -0.08, twist: 0.3, H1: [17, -17, 10], P1: [-0.4, -0.9, 0.5], H0: [2, -25, -8], P0: [-0.7, -0.3, -0.8], F1: [7, 3.6, 8], F0: [-8, 3.6, -7] }),
  grace: R({ face: 1.12, yaw: -0.04, roll: 0.18, sway: 1, shoulder: -0.22, twist: 0.4, H1: [15, 4, 12], P1: [0, -1, 0.7], H0: [2, -9, -25], P0: [-0.3, -0.9, -0.3], F1: [6, 3.6, 7], F0: [-8, 5, -5], gesture: [0.35, 1, 0.1] }),
});

function star(ctx, x, y, r, c, a) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba('#ffffff', a)); g.addColorStop(0.25, rgba(c, a * 0.7)); g.addColorStop(1, rgba(c, 0)); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
const bez = (p, t) => { const n = p.length - 1, m = t * n, k = Math.min(n - 1, m | 0), f = m - k, a = p[Math.max(0, k - 1)], b = p[k], c = p[k + 1], d = p[Math.min(n, k + 2)]; return [0, 1].map((i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * f + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * f * f + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * f * f * f)); };

// 光綢：許多細光絲沿同一條曲線走，中段寬、兩頭收，像筆刷掃過
function flow(ctx, pts, wide, col, hot, a, R0, n = 46) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const o = (i / (n - 1)) * 2 - 1, edge = 1 - Math.abs(o) ** 1.6, s0 = R0() * 0.22, s1 = 1 - R0() * 0.2, w = 0.5 + R0() * 1.8, ph = R0() * 6;
    ctx.strokeStyle = rgba(R0() < 0.2 ? hot : col, a * (0.16 + 0.5 * edge * R0())); ctx.lineWidth = w; ctx.beginPath();
    for (let k = 0; k <= 34; k++) { const t = lerp(s0, s1, k / 34), [x, y] = bez(pts, t), [x2, y2] = bez(pts, Math.min(1, t + 0.01)), dx = x2 - x, dy = y2 - y, L = Math.hypot(dx, dy) || 1, d = o * wide * sin(PI * Math.min(1, 0.08 + t * 0.92)) * (0.75 + 0.35 * sin(t * 7 + ph * 0.3)); const px = x - (dy / L) * d, py = y + (dx / L) * d; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.stroke();
  }
  ctx.restore();
}
// 羽劍：光凝成的劍，劍脊亮白，兩側是羽毛般的刃
function plume(ctx, x, y, ang, L, col, hot, a) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a;
  const g = ctx.createLinearGradient(-L * 0.6, 0, L * 0.6, 0); g.addColorStop(0, rgba(col, 0)); g.addColorStop(0.3, rgba(col, 0.55)); g.addColorStop(0.85, rgba(hot, 0.95)); g.addColorStop(1, rgba('#ffffff', 1));
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(L * 0.6, 0); ctx.quadraticCurveTo(L * 0.1, -L * 0.085, -L * 0.42, -L * 0.03); ctx.lineTo(-L * 0.3, 0); ctx.lineTo(-L * 0.42, L * 0.03); ctx.quadraticCurveTo(L * 0.1, L * 0.085, L * 0.6, 0); ctx.fill();
  // 羽枝：順著劍身往後斜，越靠近尾端越長
  ctx.lineWidth = Math.max(0.6, L * 0.0045); for (let i = 0; i < 34; i++) for (const sd of [1, -1]) { const u = i / 33, bx = lerp(-L * 0.38, L * 0.46, u), b = L * (0.105 - 0.06 * u) * (0.8 + 0.2 * sin(i * 2.3)); ctx.strokeStyle = rgba(i % 4 ? hot : '#ffffff', 0.2 + 0.32 * (1 - u)); ctx.beginPath(); ctx.moveTo(bx, 0); ctx.bezierCurveTo(bx - L * 0.02, sd * b * 0.5, bx - L * 0.07, sd * b * 0.85, bx - L * 0.17, sd * b); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = Math.max(1, L * 0.012); ctx.beginPath(); ctx.moveTo(-L * 0.34, 0); ctx.lineTo(L * 0.58, 0); ctx.stroke();
  ctx.fillStyle = rgba(hot, 0.9); ctx.beginPath(); ctx.moveTo(-L * 0.36, -L * 0.075); ctx.lineTo(-L * 0.31, 0); ctx.lineTo(-L * 0.36, L * 0.075); ctx.lineTo(-L * 0.4, 0); ctx.fill();
  ctx.restore(); ctx.save(); ctx.globalCompositeOperation = 'lighter'; star(ctx, x + cos(ang) * L * 0.3, y + sin(ang) * L * 0.3, L * 0.5, col, 0.3 * a); ctx.restore();
}

// 背景只畫一次
const skies = new Map();
function night(w, h, mood, cx, seed) {
  const key = `${w}|${h}|${mood}|${Math.round(cx)}`; let cv = skies.get(key); if (cv) return cv;
  cv = document.createElement('canvas'); cv.width = w; cv.height = h; if (skies.size > 3) skies.clear(); skies.set(key, cv);
  const c = cv.getContext('2d'), [top, low, glowC, hot, acc] = MOODS[mood], q = rng(seed), mr = h * 0.31, mx = cx + h * 0.16, my = h * 0.33;
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, top); g.addColorStop(0.75, low); g.addColorStop(1, mix(low, '#05070f', 0.6)); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) { const x = q() * w, y = q() * h * 0.9, r = h * (0.14 + q() * 0.34), n = c.createRadialGradient(x, y, 0, x, y, r); const col = i % 3 ? glowC : acc; n.addColorStop(0, rgba(col, 0.07)); n.addColorStop(1, rgba(col, 0)); c.fillStyle = n; c.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < 150; i++) star(c, q() * w, q() * h * 0.8, h * (0.002 + q() ** 5 * 0.013), hot, 0.25 + q() * 0.6);
  // 星宿連線
  for (let k = 0; k < 3; k++) { const x0 = w * (0.12 + k * 0.34), y0 = h * (0.12 + q() * 0.16); let p = [x0, y0]; c.strokeStyle = rgba(hot, 0.2); c.lineWidth = 1; c.beginPath(); c.moveTo(...p); const pts = [p]; for (let i = 0; i < 5; i++) { p = [p[0] + h * (0.05 + q() * 0.09), p[1] + (q() - 0.5) * h * 0.17]; c.lineTo(...p); pts.push(p); } c.stroke(); for (const s of pts) star(c, s[0], s[1], h * 0.014, hot, 0.85); }
  // 巨月
  let m = c.createRadialGradient(mx, my, mr * 0.7, mx, my, mr * 2.3); m.addColorStop(0, rgba(glowC, 0.42)); m.addColorStop(1, rgba(glowC, 0)); c.fillStyle = m; c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'source-over'; m = c.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr); m.addColorStop(0, mix(hot, '#e9eef2', 0.7)); m.addColorStop(0.7, mix(mix(hot, '#c8d4e0', 0.6), glowC, 0.2)); m.addColorStop(1, mix(hot, glowC, 0.62)); c.fillStyle = m; c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fill();
  c.save(); c.clip(); for (let i = 0; i < 24; i++) { const x = mx + (q() - 0.5) * mr * 2, y = my + (q() - 0.5) * mr * 2, r = mr * (0.08 + q() * 0.26), n = c.createRadialGradient(x, y, 0, x, y, r); n.addColorStop(0, rgba(glowC, 0.16)); n.addColorStop(1, rgba(glowC, 0)); c.fillStyle = n; c.fillRect(x - r, y - r, r * 2, r * 2); } c.restore();
  // 雲層與遠山
  for (let k = 0; k < 3; k++) { const y0 = h * (0.72 + k * 0.1), col = mix(low, top, 0.35 + k * 0.28); c.fillStyle = rgba(col, 0.86); c.beginPath(); c.moveTo(0, h); let x = 0, y = y0; c.lineTo(0, y0); while (x < w) { const dx = h * (0.03 + q() * 0.09); x += dx; y = y0 - Math.abs(sin(x / h * (1.7 + k) + k * 2)) * h * (0.24 - k * 0.06) - q() * h * 0.035; c.lineTo(x, y); } c.lineTo(w, h); c.fill(); }
  c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 34; i++) { const x = q() * w, y = h * (0.7 + q() * 0.3), rx = h * (0.12 + q() * 0.32), n = c.createRadialGradient(0, 0, 0, 0, 0, 1); n.addColorStop(0, rgba(mix(glowC, low, 0.4), 0.13)); n.addColorStop(1, rgba(glowC, 0)); c.save(); c.translate(x, y); c.scale(rx, rx * 0.2); c.fillStyle = n; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); c.restore(); }
  c.globalCompositeOperation = 'source-over'; return cv;
}

// 靜態立繪：角色面板、查看人物用。畫不出來（沒有立體能力）時回傳 null，由呼叫端維持原樣
export function splashCard(a, w, h, o = {}) {
  if (typeof document === 'undefined' || (!o.art && !sculptReady())) return null;
  const cv = document.createElement('canvas'), dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
  return drawSplash(x, w, h, a, { still: true, px: dpr, ...o }) ? cv : null;
}

let layer, soft;
// 在 w×h 的畫面上畫主視覺；cx 為人物中心、tall 為人物全身高（可大於 h，取大半身）
export function drawSplash(ctx, w, h, a, { t = 0, cx = w * 0.6, tall = h * 1.32, foot = h * 1.2, mood, stance, px = 1, still = false, back = true, art = null, tx = 0.62, ty = 0.36, big = 0.26 } = {}) {
  if (!art && !sculptReady()) return false;
  // 有插畫：滿版圖直接鋪；去背圖取代人物，放進同一個夜空構圖
  if (art && !art.cutout) {
    const z = still ? 1 : 1.02 + 0.02 * sin(t * 0.00022), q = coverRect(art, w, h, { tx, ty, big: big * 0.8 });
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip(); ctx.translate(w * tx, h * ty); ctx.scale(z, z); ctx.translate(-w * tx, -h * ty); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(art.img, q.x, q.y, q.w, q.h); ctx.restore();
    return true;
  }
  const fit = outfitOf(a), M = mood || moodOf(fit), [, low, col, hot, acc] = MOODS[M], q = rng((fit.h || 7) + 11), k = tall / 100, T = still ? 900 : t;
  const pose = STANCES[stance || (a.weapon ? 'draw' : fit.hold ? 'hold' : a.female ? 'grace' : 'seal')];
  if (back) ctx.drawImage(night(Math.round(w * px), Math.round(h * px), M, cx * px, (fit.h || 7) + 3), 0, 0, w, h);
  const X = (u) => cx + u * k, Y = (v) => foot - v * k, P = (l) => l.map(([u, v], i) => [X(u) + sin(T * 0.0006 + i) * k * 1.2, Y(v) + cos(T * 0.0007 + i * 1.7) * k * 1.4]);
  // 身後的光綢與羽劍
  flow(ctx, P([[-110, 52], [-66, 76], [-30, 34], [18, 26], [58, 58], [100, 96]]), k * 6.5, col, hot, 0.9, q, 60);
  flow(ctx, P([[-104, 104], [-60, 92], [-26, 112], [22, 124], [60, 104], [96, 116]]), k * 4.4, acc, hot, 0.6, q, 40);
  const bob = (i) => sin(T * 0.0012 + i * 1.9) * k * 1.6;
  plume(ctx, X(-58), Y(64) + bob(0), 0.36, k * 38, col, hot, 0.95); plume(ctx, X(46), Y(104) + bob(1), -0.5, k * 27, col, hot, 0.8); plume(ctx, X(-40), Y(112) + bob(2), 0.16, k * 22, col, hot, 0.65);
  if (art) {
    const q = standRect(art, w, h, { tx, ty, big });
    ctx.save(); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(art.img, q.x, q.y + (still ? 0 : sin(T * 0.0009) * k * 0.4), q.w, q.h); ctx.restore();
  } else {
    // 人物：月光在背、劍氣在側
    const B = [-104, 10, 78, 142], scale = Math.min(2040 / (B[2] - B[0]), k * px), v3 = (c, s) => rgb(c).map((z) => z * s);
    const light = { dir: [-0.55, 0.5, 0.72], key: v3(mix(hot, '#fff0dc', 0.72), 0.86), amb: v3(mix(low, '#9fb0d4', 0.55), 0.62), rim: v3(mix(hot, col, 0.3), 1.7), ink: v3('#070a14', 1), flash: 0 };
    const r = sculpt({ ...a, weapon: a.weapon || null }, { ...fit, gesture: pose.rig.gesture || null }, { pose, dir: 1, scale, t: T, env: { stage: light }, box: B });
    const iw = (B[2] - B[0]) * scale, ih = (B[3] - B[1]) * scale;
    layer ||= document.createElement('canvas'); layer.width = Math.ceil(iw); layer.height = Math.ceil(ih); const L = layer.getContext('2d'); L.drawImage(r.canvas, 0, 0, iw, ih, 0, 0, iw, ih);
    // 筆觸：冷暖罩色與下方沉入夜色
    L.globalCompositeOperation = 'source-atop'; let g = L.createLinearGradient(0, ih * 0.5, 0, ih); g.addColorStop(0, rgba(low, 0)); g.addColorStop(1, rgba(mix(low, '#04060e', 0.3), 0.78)); L.fillStyle = g; L.fillRect(0, 0, iw, ih);
    g = L.createLinearGradient(iw, 0, iw * 0.35, 0); g.addColorStop(0, rgba(col, 0.26)); g.addColorStop(1, rgba(col, 0)); L.globalCompositeOperation = 'source-atop'; L.fillStyle = g; L.fillRect(0, 0, iw, ih); L.globalCompositeOperation = 'source-over';
    ctx.drawImage(layer, X(B[0]), Y(B[3]), (B[2] - B[0]) * k, (B[3] - B[1]) * k);
  }
  // 身前
  flow(ctx, P([[-100, 24], [-50, 40], [-14, 22], [26, 34], [62, 20], [104, 44]]), k * 4.6, col, hot, 0.8, q, 44);
  plume(ctx, X(54), Y(50) + bob(3), 2.86, k * 32, col, hot, 1); plume(ctx, X(-74), Y(34) + bob(4), -0.3, k * 26, col, hot, 0.85);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 70; i++) { const u = (q() * 230 - 120 + T * 0.004 * (0.4 + q())) % 230, v = q() * 130 + sin(T * 0.0009 + i) * 3; star(ctx, X(u > 110 ? u - 230 : u), Y(v), k * (0.3 + q() ** 3 * 2), i % 5 ? hot : acc, 0.3 + q() * 0.6); } ctx.restore();
  // 花瓣
  ctx.save(); for (let i = 0; i < 16; i++) { const u = ((q() * 220 - T * 0.006 * (0.6 + q())) % 220 + 220) % 220 - 110, v = (q() * 130 + T * 0.002) % 130, s = k * (0.8 + q() * 1.5); ctx.save(); ctx.translate(X(u), Y(v)); ctx.rotate(q() * 6 + T * 0.0008); ctx.scale(1, 0.45 + 0.3 * sin(T * 0.002 + i)); ctx.fillStyle = rgba(i % 2 ? '#f6d9e4' : hot, 0.75); ctx.beginPath(); ctx.moveTo(-s, 0); ctx.quadraticCurveTo(0, -s, s, 0); ctx.quadraticCurveTo(0, s * 0.8, -s, 0); ctx.fill(); ctx.restore(); } ctx.restore();
  // 柔光：縮小再放大，只留亮部
  const bw = Math.max(8, Math.round(w / 7)), bh = Math.max(8, Math.round(h / 7)); soft ||= document.createElement('canvas'); soft.width = bw; soft.height = bh; const s = soft.getContext('2d'); s.imageSmoothingQuality = 'high'; const m = ctx.getTransform(); s.drawImage(ctx.canvas, m.e, m.f, w * m.a, h * m.d, 0, 0, bw, bh); s.globalCompositeOperation = 'multiply'; s.drawImage(soft, 0, 0); s.drawImage(soft, 0, 0);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.34; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(soft, 0, 0, w, h); ctx.restore();
  const g = ctx.createRadialGradient(cx, h * 0.42, h * 0.4, cx, h * 0.5, Math.max(w, h) * 0.85); g.addColorStop(0, 'rgba(2,4,12,0)'); g.addColorStop(1, 'rgba(2,4,12,.72)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  return true;
}
