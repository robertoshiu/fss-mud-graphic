// 頭像：把同一個人物的繪圖放大到胸像，圓框襯底。側欄與戰鬥血條共用，外觀永遠與場景一致。
import { drawFigure, figureColors, isSculpted, POSES } from './figures.js';
import { topOf } from './battle.js';
import { artFor } from './gallery.js';
import { skyPalette } from './palette.js';
import { mix, rgba } from './util.js';

const DAY = skyPalette({ shichen: 6, night: false, weather: 'clear' }, {});
const pose = { ...POSES.idle, arm: 0.05 };
export function paintPortrait(canvas, a, wash, px) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), n = Math.round(px * dpr);
  const key = JSON.stringify([a.name, a.shape, a.look, a.female, a.tier, a.realm, a.cast, a.sect, a.traits?.id, a.hostile, wash, n]);
  const solid = isSculpted(a), art = artFor(a), seal = `${key}${solid}${art ? `${art.v}|${art.fx}|${art.fy}|${art.face}` : ''}`;
  if (canvas.dataset.k === seal) return;
  canvas.dataset.k = seal; canvas.width = canvas.height = n; canvas.style.width = canvas.style.height = `${px}px`;
  const x = canvas.getContext('2d'), r = n / 2;
  x.beginPath(); x.arc(r, r, r - dpr, 0, Math.PI * 2); x.save(); x.clip();
  const g = x.createRadialGradient(r, r * 0.8, 0, r, r, r * 1.2); g.addColorStop(0, mix(wash, '#1a2a2a', 0.45)); g.addColorStop(1, '#0c1413'); x.fillStyle = g; x.fillRect(0, 0, n, n);
  if (art) { // 有插畫：裁臉
    const side = art.face * art.h * 1.75; x.imageSmoothingQuality = 'high';
    x.drawImage(art.img, art.fx * art.w - side / 2, art.fy * art.h - side * 0.48, side, side, 0, 0, n, n);
    x.restore(); ringOf(x, a, r, dpr); return;
  }
  const human = (a.shape || 'human') === 'human' || a.look, tall = topOf({ ...a, rank: null });
  // 人像取頭肩，妖獸取全身
  const size = human ? n * (a.look ? 2 : solid ? 3.7 : 2.7) : (n * 0.72) / Math.max(0.72, tall), y = human ? n * 0.55 + size * (solid ? 0.95 : 0.81) : r + (size * tall) / 2;
  drawFigure(x, { ...a, uid: `臉${a.uid ?? a.name}`, realm: 0, rank: null, weapon: null, arm: null }, { x: r - (human ? n * 0.02 : n * 0.06), y, size, pose, colors: figureColors(DAY, wash, { hostile: a.hostile }), t: 0, shadow: false });
  x.restore();
  ringOf(x, a, r, dpr);
}
function ringOf(x, a, r, dpr) {
  x.strokeStyle = a.hostile ? '#c26a52' : '#c9a75c'; x.lineWidth = 1.6 * dpr; x.stroke();
  x.beginPath(); x.arc(r, r, r - 3.4 * dpr, 0, Math.PI * 2); x.strokeStyle = rgba('#f4e3b4', 0.25); x.lineWidth = dpr * 0.8; x.stroke();
}
