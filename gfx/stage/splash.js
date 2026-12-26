// 主視覺：把一個人放進有戲的構圖裡——夜空、巨月、繞身的劍氣與飄帶、甩開的長髮。
// 標題畫面、首領登場與角色面板共用。
import { clamp, ease, lerp, mix, rgba, rng } from './util.js';
import { POSES } from './figures.js';
import { outfitOf } from './wardrobe.js';
import { sculpt, sculptReady } from './sculpt/figure.js';
import { rgb } from './sculpt/mesh.js';
import { coverRect, standRect } from './gallery.js';
import { armOf } from './moves.js';
import { star, THEMES } from './themes.js';

const TAU = Math.PI * 2, { sin, cos, PI } = Math;
// 色調：[夜空頂, 夜空底, 光, 亮光, 襯色]
export const MOODS = Object.freeze({
  azure: ['#050a1c', '#17386a', '#2f9fe0', '#c8f4ff', '#6a5fd0'], jade: ['#04121a', '#0f4a52', '#2fc4a8', '#d8fff0', '#d9b04a'], violet: ['#0a0618', '#33205e', '#9a6af0', '#efe0ff', '#4a7ae0'],
  crimson: ['#12050c', '#4a1420', '#f0503a', '#ffe0b8', '#8a2a5a'], gold: ['#0e0a12', '#4a3420', '#e8a83a', '#fff2cc', '#4a8aa8'],
  snow: ['#0c1424', '#4a6484', '#8fc0e6', '#f4fbff', '#b8a8e0'], venom: ['#0a0f12', '#263a22', '#7fd03c', '#f0ffc8', '#9a4ad0'], ink: ['#0b0c10', '#3a4048', '#9aa6b4', '#f2f4f6', '#5a7a94'],
});
// 色調、題材與姿勢：要角照名冊；其他人看身分、門派與衣色
export function moodOf(fit) {
  if (fit.mood) return fit.mood;
  if (fit.role === 'demon') return ['crimson', 'violet', 'crimson', 'venom'][(fit.h || 0) % 4];
  if (fit.role === 'monk') return 'gold';
  const n = parseInt(String(fit.silk || '#888888').slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo;
  if (fit.role === 'hero') return 'azure'; if (d < 26) return hi > 180 ? 'snow' : ['azure', 'ink', 'violet'][(fit.h || 0) % 3];
  const h = 60 * (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return h < 14 || h > 335 ? 'crimson' : h < 62 ? 'gold' : h < 175 ? 'jade' : h < 235 ? 'azure' : 'violet';
}
export function themeOf(fit, female) {
  if (fit.theme) return fit.theme;
  const h = (fit.h || 0) >>> 2, pick = (l) => l[h % l.length];
  if (fit.waist === 'snake') return 'venom'; if (fit.waist === 'coin' && fit.role === 'merchant') return 'coin'; if (fit.back === 'qin' || fit.waist === 'flute') return 'note';
  return pick({ demon: ['ember', 'void', 'venom'], monk: ['lotus', 'wheel', 'lotus'], daoist: ['talisman', 'taiji', 'sword'], elder: ['taiji', 'star', 'gale'], lord: ['dragon', 'star', 'gale'], guard: ['gale', 'dagger'], robber: ['ember', 'dagger', 'gale'], merchant: ['coin', 'willow'], clerk: ['willow', 'star'], boatman: ['willow'], smith: ['ember'], child: ['petal', 'willow'], corpse: ['void'] }[fit.role] || (female ? ['petal', 'butterfly', 'ice', 'petal'] : ['sword', 'gale', 'star', 'sword', 'feather']));
}
export function stanceOf(fit, a) {
  const arm = fit.arms || a.weapon || (a.arm ? armOf(a.arm) : null), blade = ['sword', 'blade', 'staff', 'spear', 'heavy'].includes(arm), h = (fit.h || 0) >>> 4;
  const want = fit.pose || (fit.role === 'monk' ? ['pray', 'hold', 'spread'][h % 3] : fit.role === 'demon' ? ['spread', 'brace', 'seal'][h % 3] : fit.hold ? 'hold' : a.female ? ['flow', 'seal', 'hold', 'flow'][h % 4] : ['guard', 'robber', 'lord'].includes(fit.role) ? ['brace', 'spread'][h % 2] : ['merchant', 'clerk', 'child', 'boatman'].includes(fit.role) ? 'hold' : ['seal', 'draw', 'spread', 'draw', 'brace'][h % 5]);
  if ((want === 'draw' || want === 'brace') && !blade) return { key: fit.hold ? 'hold' : want === 'draw' ? 'seal' : 'spread', weapon: null };
  return { key: want, weapon: fit.arms || a.weapon || (want === 'draw' || want === 'brace' ? arm : null) };
}

// 姿勢：手腳相對肩與地面的位置；第二個參數是身體本身（前傾、兵器角度）
const R = (o, body = {}) => ({ ...POSES.idle, ...body, rig: { wind: 0.95, ...o } });
export const STANCES = Object.freeze({
  // 劍指立於胸前
  seal: R({ face: 1.16, yaw: -0.02, roll: 0.13, sway: 0.9, shoulder: -0.16, twist: 0.5, H1: [13, -4, 5], P1: [-0.1, -1, 0.5], H0: [4, -25, -9], P0: [-0.7, -0.3, -0.8], F1: [9, 3.6, 10], F0: [-9, 3.6, -8], gesture: [0.1, 1, -0.12] }),
  // 側身挽劍，劍尖斜指
  draw: R({ face: 0.92, yaw: 0.34, roll: -0.12, sway: -0.9, shoulder: 0.22, twist: -0.7, H1: [21, -7, 9], P1: [-0.3, -0.8, 0.6], H0: [-11, -12, -17], P0: [-0.5, -0.5, -0.9], F1: [17, 3.6, 8], F0: [-14, 3.6, -9] }, { aim: 0.42, lean: 0.12 }),
  // 兵器立在身前，雄立
  brace: R({ face: 1.28, yaw: -0.08, roll: 0.05, sway: 0.4, shoulder: 0.06, twist: 0.1, H1: [16, -17, 7], P1: [-0.5, -0.6, 0.9], H0: [4, -23, -12], P0: [-0.6, -0.4, -1], F1: [8, 3.6, 13], F0: [-6, 3.6, -13] }, { aim: -1.12 }),
  // 雙臂張開，真氣外放
  spread: R({ face: 1.3, yaw: -0.06, roll: 0.06, sway: 0.5, shoulder: -0.1, twist: 0, wind: 1.05, H1: [13, -5, 20], P1: [-0.6, -0.8, 0.2], H0: [12, -9, -21], P0: [-0.6, -0.8, -0.2], F1: [9, 3.6, 13], F0: [-7, 3.6, -12] }, { lean: 0.06 }),
  // 合十
  pray: R({ face: 1.34, yaw: -0.1, roll: 0.04, sway: 0.25, shoulder: 0, wind: 0.75, H1: [14.5, -9, -8], P1: [-0.2, -0.9, 1], H0: [14.5, -9, 8], P0: [-0.2, -0.9, -1], F1: [3, 3.6, 6], F0: [-3, 3.6, -6] }),
  // 手上拿著東西：持物在腰側，不擋臉
  hold: R({ wind: 0.8, face: 1.14, yaw: 0, roll: 0.1, sway: 0.7, shoulder: -0.08, twist: 0.3, H1: [17, -17, 10], P1: [-0.4, -0.9, 0.5], H0: [2, -25, -8], P0: [-0.7, -0.3, -0.8], F1: [7, 3.6, 8], F0: [-8, 3.6, -7] }),
  // 凌空掠過：身體前傾，兩臂如翼
  flow: R({ face: 1.02, yaw: 0.2, roll: 0.2, sway: 1.15, shoulder: -0.3, twist: 0.5, wind: 1.1, H1: [22, 3, 9], P1: [-0.2, -1, 0.5], H0: [-13, 6, -19], P0: [-0.4, -0.8, -0.6], F1: [10, 6, 6], F0: [-18, 9, -5], gesture: [0.8, 0.7, 0.1] }, { lean: 0.2 }),
});

const bez = (p, t) => { const n = p.length - 1, m = t * n, k = Math.min(n - 1, m | 0), f = m - k, a = p[Math.max(0, k - 1)], b = p[k], c = p[k + 1], d = p[Math.min(n, k + 2)]; return [0, 1].map((i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * f + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * f * f + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * f * f * f)); };

// 光綢：許多細光絲沿同一條曲線走，中段寬、兩頭收，像筆刷掃過
function flow(ctx, pts, wide, col, hot, a, R0, n = 46) {
  n = Math.max(12, Math.round(n * Math.min(1, wide / 34))); // 畫得小的時候少幾絲，才不會糊成一條白帶
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const o = (i / (n - 1)) * 2 - 1, edge = 1 - Math.abs(o) ** 1.6, s0 = R0() * 0.22, s1 = 1 - R0() * 0.2, w = (0.5 + R0() * 1.8) * Math.min(1.2, 0.35 + wide / 50), ph = R0() * 6;
    ctx.strokeStyle = rgba(R0() < 0.14 ? hot : col, a * (0.12 + 0.42 * edge * R0())); ctx.lineWidth = w; ctx.beginPath();
    for (let k = 0; k <= 34; k++) { const t = lerp(s0, s1, k / 34), [x, y] = bez(pts, t), [x2, y2] = bez(pts, Math.min(1, t + 0.01)), dx = x2 - x, dy = y2 - y, L = Math.hypot(dx, dy) || 1, d = o * wide * sin(PI * Math.min(1, 0.08 + t * 0.92)) * (0.75 + 0.35 * sin(t * 7 + ph * 0.3)); const px = x - (dy / L) * d, py = y + (dx / L) * d; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.stroke();
  }
  ctx.restore();
}
// 背景只畫一次
const skies = new Map();
const SCENE = { lotus: 'halo', wheel: 'halo', taiji: 'peaks', dragon: 'storm', void: 'storm', ember: 'storm', gale: 'storm', coin: 'palace', petal: 'palace', note: 'peaks', star: 'palace', ice: 'peaks', willow: 'peaks', leaf: 'peaks', thread: 'palace' };
function night(w, h, mood, cx, seed, kind = 'moon') {
  const key = `${w}|${h}|${mood}|${Math.round(cx)}|${seed}|${kind}`; let cv = skies.get(key); if (cv) return cv;
  cv = document.createElement('canvas'); cv.width = w; cv.height = h; if (skies.size > 5) skies.clear(); skies.set(key, cv);
  const c = cv.getContext('2d'), [top, low, glowC, hot, acc] = MOODS[mood], q = rng(seed), mr = h * (kind === 'moon' ? 0.27 + (seed % 5) * 0.02 : 0.2), mx = cx + h * [0.16, -0.2, 0.24, 0.02][seed % 4], my = h * (0.28 + (seed % 3) * 0.05);
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, top); g.addColorStop(0.75, low); g.addColorStop(1, mix(low, '#05070f', 0.6)); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) { const x = q() * w, y = q() * h * 0.9, r = h * (0.14 + q() * 0.34), n = c.createRadialGradient(x, y, 0, x, y, r); const col = i % 3 ? glowC : acc; n.addColorStop(0, rgba(col, 0.07)); n.addColorStop(1, rgba(col, 0)); c.fillStyle = n; c.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < 150; i++) star(c, q() * w, q() * h * 0.8, h * (0.002 + q() ** 5 * 0.013), hot, 0.25 + q() * 0.6);
  // 星宿連線
  for (let k = 0; k < 3; k++) { const x0 = w * (0.12 + k * 0.34), y0 = h * (0.12 + q() * 0.16); let p = [x0, y0]; c.strokeStyle = rgba(hot, 0.2); c.lineWidth = 1; c.beginPath(); c.moveTo(...p); const pts = [p]; for (let i = 0; i < 5; i++) { p = [p[0] + h * (0.05 + q() * 0.09), p[1] + (q() - 0.5) * h * 0.17]; c.lineTo(...p); pts.push(p); } c.stroke(); for (const s of pts) star(c, s[0], s[1], h * 0.014, hot, 0.85); }
  if (kind === 'halo') { // 佛光：一圈圈光環與放射的光
    const x = cx, y = h * 0.34; c.save(); c.translate(x, y);
    for (let i = 0; i < 48; i++) { c.save(); c.rotate(i * TAU / 48); const L = h * (0.7 + (i % 3) * 0.16), n = c.createLinearGradient(0, 0, 0, -L); n.addColorStop(0, rgba(glowC, 0.3)); n.addColorStop(1, rgba(glowC, 0)); c.fillStyle = n; c.beginPath(); c.moveTo(-h * 0.004, 0); c.lineTo(-h * 0.022, -L); c.lineTo(h * 0.022, -L); c.lineTo(h * 0.004, 0); c.fill(); c.restore(); }
    const n = c.createRadialGradient(0, 0, 0, 0, 0, h * 0.5); n.addColorStop(0, rgba(hot, 0.75)); n.addColorStop(0.5, rgba(glowC, 0.32)); n.addColorStop(1, rgba(glowC, 0)); c.fillStyle = n; c.fillRect(-h, -h, h * 2, h * 2);
    for (const [q, lw] of [[0.3, 0.012], [0.325, 0.004], [0.4, 0.006], [0.44, 0.003]]) { c.strokeStyle = rgba(hot, 0.75); c.lineWidth = h * lw; c.beginPath(); c.arc(0, 0, h * q, 0, TAU); c.stroke(); } for (let i = 0; i < 24; i++) { c.save(); c.rotate(i * TAU / 24); c.fillStyle = rgba(hot, 0.7); c.beginPath(); c.moveTo(0, -h * 0.335); c.quadraticCurveTo(h * 0.022, -h * 0.365, 0, -h * 0.395); c.quadraticCurveTo(-h * 0.022, -h * 0.365, 0, -h * 0.335); c.fill(); c.restore(); } c.restore();
  } else if (kind === 'storm') { // 風雲：漩渦雲與電光
    for (let i = 0; i < 110; i++) { const an = q() * TAU, rr = h * (0.16 + q() * 0.85), x = cx + cos(an) * rr * 1.5, y = h * 0.34 + sin(an) * rr * 0.62, L = h * (0.1 + q() * 0.3); c.save(); c.translate(x, y); c.rotate(an + PI / 2); c.scale(L, L * (0.12 + q() * 0.16)); const n = c.createRadialGradient(0, 0, 0, 0, 0, 1); n.addColorStop(0, rgba(i % 4 ? mix(glowC, low, 0.45) : hot, 0.22)); n.addColorStop(1, rgba(glowC, 0)); c.fillStyle = n; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); c.restore(); }
    const n = c.createRadialGradient(cx, h * 0.34, 0, cx, h * 0.34, h * 0.5); n.addColorStop(0, rgba(hot, 0.7)); n.addColorStop(0.35, rgba(glowC, 0.45)); n.addColorStop(1, rgba(glowC, 0)); c.fillStyle = n; c.fillRect(0, 0, w, h);
    for (let k = 0; k < 4; k++) { let x = w * (0.08 + q() * 0.84), y = 0; c.strokeStyle = rgba(hot, 0.75); c.lineWidth = h * 0.005; c.beginPath(); c.moveTo(x, y); while (y < h * 0.6) { x += (q() - 0.5) * h * 0.12; y += h * (0.03 + q() * 0.07); c.lineTo(x, y); } c.stroke(); c.strokeStyle = rgba(glowC, 0.25); c.lineWidth = h * 0.024; c.stroke(); }
  } else {
  // 巨月
  let m = c.createRadialGradient(mx, my, mr * 0.7, mx, my, mr * 2.3); m.addColorStop(0, rgba(glowC, 0.42)); m.addColorStop(1, rgba(glowC, 0)); c.fillStyle = m; c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'source-over'; m = c.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr); m.addColorStop(0, mix(hot, '#e9eef2', 0.7)); m.addColorStop(0.7, mix(mix(hot, '#c8d4e0', 0.6), glowC, 0.2)); m.addColorStop(1, mix(hot, glowC, 0.62)); c.fillStyle = m; c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fill();
  c.save(); c.clip(); for (let i = 0; i < 24; i++) { const x = mx + (q() - 0.5) * mr * 2, y = my + (q() - 0.5) * mr * 2, r = mr * (0.08 + q() * 0.26), n = c.createRadialGradient(x, y, 0, x, y, r); n.addColorStop(0, rgba(glowC, 0.16)); n.addColorStop(1, rgba(glowC, 0)); c.fillStyle = n; c.fillRect(x - r, y - r, r * 2, r * 2); } c.restore();
  }
  c.globalCompositeOperation = 'source-over';
  // 雲層與遠山
  for (let k = 0; k < 3; k++) { const y0 = h * (0.72 + k * 0.1), col = mix(low, top, 0.35 + k * 0.28); c.fillStyle = rgba(col, 0.86); c.beginPath(); c.moveTo(0, h); let x = 0, y = y0; c.lineTo(0, y0); while (x < w) { const dx = h * (0.03 + q() * 0.09); x += dx; y = y0 - Math.abs(sin(x / h * (1.7 + k) + k * 2)) * h * (0.24 - k * 0.06) - q() * h * 0.035; c.lineTo(x, y); } c.lineTo(w, h); c.fill(); }
  c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 34; i++) { const x = q() * w, y = h * (0.7 + q() * 0.3), rx = h * (0.12 + q() * 0.32), n = c.createRadialGradient(0, 0, 0, 0, 0, 1); n.addColorStop(0, rgba(mix(glowC, low, 0.4), 0.13)); n.addColorStop(1, rgba(glowC, 0)); c.save(); c.translate(x, y); c.scale(rx, rx * 0.2); c.fillStyle = n; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); c.restore(); }
  c.globalCompositeOperation = 'source-over';
  if (kind === 'peaks') for (const [u, v, z] of [[0.1, 0.44, 1], [0.32, 0.3, 0.55], [0.93, 0.36, 0.9], [0.8, 0.2, 0.42]]) { // 浮空山
    const x = w * u, y = h * v, s0 = h * 0.17 * z, col = mix(low, top, 0.5 - z * 0.2); c.fillStyle = col; c.beginPath(); c.moveTo(x - s0, y); for (let i = 1; i < 9; i++) c.lineTo(x - s0 + (i / 9) * s0 * 2, y - s0 * (0.35 + 1.05 * Math.abs(sin(i * 1.9 + seed + u * 9))) * sin(i / 9 * PI)); c.lineTo(x + s0, y); c.quadraticCurveTo(x + s0 * 0.4, y + s0 * 0.7, x + s0 * 0.05, y + s0 * 1.5); c.quadraticCurveTo(x - s0 * 0.5, y + s0 * 0.6, x - s0, y); c.fill();
    const n = c.createLinearGradient(0, y, 0, y + s0 * 2.4); n.addColorStop(0, rgba(hot, 0.7)); n.addColorStop(1, rgba(hot, 0)); c.fillStyle = n; c.fillRect(x + s0 * 0.3, y, s0 * 0.07, s0 * 2.4);
  }
  if (kind === 'palace') for (const [u, z] of [[0.08, 1], [0.27, 0.7], [0.9, 0.95], [0.74, 0.55]]) { // 天宮
    const x = w * u, base = h * 0.8, W0 = h * 0.3 * z, col = mix(low, top, 0.62); let y = base, W1 = W0; for (let t = 0; t < 3; t++) { const hh = W1 * 0.3; c.fillStyle = col; c.fillRect(x - W1 * 0.36, y - hh, W1 * 0.72, hh); c.fillStyle = rgba('#ffd890', 0.75); for (let i = 0; i < 5; i++) c.fillRect(x - W1 * 0.3 + i * W1 * 0.13, y - hh * 0.72, W1 * 0.07, hh * 0.5); c.fillStyle = mix(col, '#04060e', 0.4); c.beginPath(); c.moveTo(x - W1 * 0.6, y - hh - W1 * 0.05); c.quadraticCurveTo(x - W1 * 0.36, y - hh, x - W1 * 0.2, y - hh - W1 * 0.2); c.lineTo(x + W1 * 0.2, y - hh - W1 * 0.2); c.quadraticCurveTo(x + W1 * 0.36, y - hh, x + W1 * 0.6, y - hh - W1 * 0.05); c.quadraticCurveTo(x, y - hh + W1 * 0.04, x - W1 * 0.6, y - hh - W1 * 0.05); c.fill(); c.strokeStyle = rgba(hot, 0.4); c.lineWidth = 1; c.stroke(); y -= hh + W1 * 0.17; W1 *= 0.72; }
  }
  return cv;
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
  const st = stance ? { key: stance, weapon: a.weapon || null } : stanceOf(fit, a), pose = STANCES[st.key], theme = THEMES[themeOf(fit, a.female)] || THEMES.sword, kind = SCENE[themeOf(fit, a.female)] || 'moon', v = (fit.h || 7) % 3;
  if (back) ctx.drawImage(night(Math.round(w * px), Math.round(h * px), M, cx * px, (fit.h || 7) % 97 + 3, kind), 0, 0, w, h);
  const X = (u) => cx + u * k, Y = (v) => foot - v * k, P = (l) => l.map(([u, v], i) => [X(u) + sin(T * 0.0006 + i) * k * 1.2, Y(v) + cos(T * 0.0007 + i * 1.7) * k * 1.4]);
  // 身後的光綢與題材；走勢有三種
  const env = { ctx, X, Y, P, k, T, col, hot, acc, q }, BACKS = [[[-110, 52], [-66, 76], [-30, 34], [18, 26], [58, 58], [100, 96]], [[-108, 100], [-70, 60], [-20, 48], [24, 70], [62, 44], [104, 62]], [[-104, 24], [-60, 44], [-40, 96], [10, 118], [58, 88], [102, 108]]], FRONTS = [[[-100, 24], [-50, 40], [-14, 22], [26, 34], [62, 20], [104, 44]], [[-104, 50], [-60, 22], [-10, 30], [40, 16], [100, 30]], [[-106, 16], [-60, 34], [-6, 18], [46, 40], [104, 22]]];
  flow(ctx, P(BACKS[v]), k * (5.4 + v), col, hot, 0.8, q, 54);
  flow(ctx, P([[-104, 104], [-60, 92 + v * 8], [-26, 112], [22, 124], [60, 104 - v * 7], [96, 116]]), k * 4.4, acc, hot, 0.5, q, 36);
  theme.back(env);
  if (art) {
    const q = standRect(art, w, h, { tx, ty, big });
    ctx.save(); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(art.img, q.x, q.y + (still ? 0 : sin(T * 0.0009) * k * 0.4), q.w, q.h); ctx.restore();
  } else {
    // 人物：月光在背、劍氣在側
    const B = [-104, 10, 78, 142], scale = Math.min(2040 / (B[2] - B[0]), k * px), v3 = (c, s) => rgb(c).map((z) => z * s);
    const light = { dir: [-0.55, 0.5, 0.72], key: v3(mix(hot, '#fff0dc', 0.72), 0.86), amb: v3(mix(low, '#9fb0d4', 0.55), 0.62), rim: v3(mix(hot, col, 0.3), 1.7), ink: v3('#070a14', 1), flash: 0 };
    const r = sculpt({ ...a, weapon: st.weapon }, { ...fit, hold: ['hold', 'spread'].includes(st.key) || !fit.hold ? fit.hold : null, gesture: pose.rig.gesture || null }, { pose, dir: 1, scale, t: T, env: { stage: light }, box: B });
    const iw = (B[2] - B[0]) * scale, ih = (B[3] - B[1]) * scale;
    layer ||= document.createElement('canvas'); layer.width = Math.ceil(iw); layer.height = Math.ceil(ih); const L = layer.getContext('2d'); L.drawImage(r.canvas, 0, 0, iw, ih, 0, 0, iw, ih);
    // 筆觸：冷暖罩色與下方沉入夜色
    L.globalCompositeOperation = 'source-atop'; let g = L.createLinearGradient(0, ih * 0.5, 0, ih); g.addColorStop(0, rgba(low, 0)); g.addColorStop(1, rgba(mix(low, '#04060e', 0.3), 0.78)); L.fillStyle = g; L.fillRect(0, 0, iw, ih);
    g = L.createLinearGradient(iw, 0, iw * 0.35, 0); g.addColorStop(0, rgba(col, 0.26)); g.addColorStop(1, rgba(col, 0)); L.globalCompositeOperation = 'source-atop'; L.fillStyle = g; L.fillRect(0, 0, iw, ih); L.globalCompositeOperation = 'source-over';
    ctx.drawImage(layer, X(B[0]), Y(B[3]), (B[2] - B[0]) * k, (B[3] - B[1]) * k);
  }
  // 身前
  flow(ctx, P(FRONTS[v]), k * 4.2, col, hot, 0.7, q, 38);
  theme.front(env);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 70; i++) { const u = (q() * 230 - 120 + T * 0.004 * (0.4 + q())) % 230, v = q() * 130 + sin(T * 0.0009 + i) * 3; star(ctx, X(u > 110 ? u - 230 : u), Y(v), k * (0.3 + q() ** 3 * 2), i % 5 ? hot : acc, 0.3 + q() * 0.6); } ctx.restore();
  // 少許花瓣
  ctx.save(); for (let i = 0; i < 7; i++) { const u = ((q() * 220 - T * 0.006 * (0.6 + q())) % 220 + 220) % 220 - 110, v = (q() * 130 + T * 0.002) % 130, s = k * (0.8 + q() * 1.5); ctx.save(); ctx.translate(X(u), Y(v)); ctx.rotate(q() * 6 + T * 0.0008); ctx.scale(1, 0.45 + 0.3 * sin(T * 0.002 + i)); ctx.fillStyle = rgba(i % 2 ? '#f6d9e4' : hot, 0.75); ctx.beginPath(); ctx.moveTo(-s, 0); ctx.quadraticCurveTo(0, -s, s, 0); ctx.quadraticCurveTo(0, s * 0.8, -s, 0); ctx.fill(); ctx.restore(); } ctx.restore();
  // 柔光：縮小再放大，只留亮部
  const bw = Math.max(8, Math.round(w / 7)), bh = Math.max(8, Math.round(h / 7)); soft ||= document.createElement('canvas'); soft.width = bw; soft.height = bh; const s = soft.getContext('2d'); s.imageSmoothingQuality = 'high'; const m = ctx.getTransform(); s.drawImage(ctx.canvas, m.e, m.f, w * m.a, h * m.d, 0, 0, bw, bh); s.globalCompositeOperation = 'multiply'; s.drawImage(soft, 0, 0); s.drawImage(soft, 0, 0);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.34; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(soft, 0, 0, w, h); ctx.restore();
  const g = ctx.createRadialGradient(cx, h * 0.42, h * 0.4, cx, h * 0.5, Math.max(w, h) * 0.85); g.addColorStop(0, 'rgba(2,4,12,0)'); g.addColorStop(1, 'rgba(2,4,12,.72)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  return true;
}
