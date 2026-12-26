// 江湖的屋內場景與兩個戶外地標（垂柳、麥田）。凡人版沒有屋內，這裡依房間的擺設代號畫：
// 店（藥櫃貨架）、酒（酒罈方桌）、武（兵器架木樁）、書（書架）、廟（香案）、牢（木柵）、其他（屏風）。
import { mix, rgba } from './util.js';
import { ELEMENTS as E, GOLD } from './palette.js';
import { emboss } from './sculpt/figure.js';
import { box, fade, grass, halo, mist, oval, pale, pen, quad, ridge, ridgeLine, seg, shape } from './ink.js';
import { BIOMES, FAR, FEATURES, FLOOR, FRONT } from './biomes.js';

const WOOD = '#4a2d1d';
const LACQUER = '#7a2416';
const PAPER = '#e8d9b0';

// 木色隨時辰：夜裡偏深、白天偏暖
const wood = (P, k = 0) => mix(mix(WOOD, P.ink, P.night ? 0.42 : 0.18), PAPER, k);

function lantern(ctx, x, y, s, P) {
  pen(ctx, rgba(P.ink, 0.9), 1);
  seg(ctx, x, 0, x, y - s * 1.2);
  halo(ctx, x, y, s * 7, mix(E.fire, GOLD, 0.6), P.night ? 0.42 : 0.18);
  ctx.fillStyle = mix(E.fire, LACQUER, 0.4);
  oval(ctx, x, y, s * 0.9, s);
  ctx.fillStyle = rgba('#ffd9a0', P.night ? 0.85 : 0.55);
  oval(ctx, x, y, s * 0.42, s * 0.66);
  box(ctx, P.ink, x - s * 0.5, y - s * 1.22, s, s * 0.3);
  ctx.fillRect(x - s * 0.5, y + s * 0.92, s, s * 0.3);
  pen(ctx, mix(GOLD, E.fire, 0.3), 1);
  seg(ctx, x, y + s * 1.2, x, y + s * 2.1);
}

// 花格窗：窗裡看得到天色與遠山
function window_(ctx, x, y, ww, wh, P, R, noise, moon) {
  box(ctx, fade(ctx, y, y + wh, P.top, P.low), x, y, ww, wh);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, ww, wh); ctx.clip();
  if (moon) {
    ctx.fillStyle = P.night ? '#e9ecf6' : '#fff0c4';
    oval(ctx, x + ww * 0.72, y + wh * 0.26, wh * 0.09);
  }
  const line = ridgeLine(x + ww, y + wh * 0.92, wh * 0.5, R, noise, { peaks: 4 });
  ctx.beginPath(); ctx.moveTo(x, y + wh);
  for (let i = x; i <= x + ww; i += 3) ctx.lineTo(i, line(i));
  ctx.lineTo(x + ww, y + wh); ctx.closePath();
  ctx.fillStyle = rgba(P.depth(0.5), 0.9); ctx.fill();
  ctx.restore();
  pen(ctx, wood(P), Math.max(1.4, wh * 0.035));
  ctx.strokeRect(x, y, ww, wh);
  const n = Math.max(3, Math.round(ww / (wh * 0.34)));
  for (let i = 1; i < n; i++) seg(ctx, x + (ww * i) / n, y, x + (ww * i) / n, y + wh);
  pen(ctx, wood(P), Math.max(1, wh * 0.022));
  for (const k of [0.3, 0.72]) seg(ctx, x, y + wh * k, x + ww, y + wh * k);
}

function plaque(ctx, x, y, h, text, P) {
  const fs = h * 0.66, ww = fs * text.length * 1.18 + fs * 0.7;
  box(ctx, mix(LACQUER, P.ink, P.night ? 0.35 : 0.1), x - ww / 2, y, ww, h);
  pen(ctx, rgba(GOLD, 0.75), 1.2);
  ctx.strokeRect(x - ww / 2 + 2, y + 2, ww - 4, h - 4);
  ctx.fillStyle = mix('#f0d9a0', P.ink, P.night ? 0.18 : 0);
  ctx.font = `700 ${Math.round(fs)}px "Luopan Kai","LXGW WenKai TC","BiauKai","KaiTi","Noto Serif TC",serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText([...text].join(' '), x, y + h / 2 + 1);
  ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
}

const jar = (ctx, x, base, s, color, label, P) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.5, base);
  ctx.bezierCurveTo(x - s * 1.05, base - s * 0.5, x - s * 0.8, base - s * 1.45, x - s * 0.28, base - s * 1.5);
  ctx.lineTo(x + s * 0.28, base - s * 1.5);
  ctx.bezierCurveTo(x + s * 0.8, base - s * 1.45, x + s * 1.05, base - s * 0.5, x + s * 0.5, base);
  ctx.closePath(); ctx.fill();
  box(ctx, mix(LACQUER, P.ink, 0.2), x - s * 0.34, base - s * 1.68, s * 0.68, s * 0.2);
  if (label) { ctx.save(); ctx.translate(x, base - s * 0.75); ctx.rotate(Math.PI / 4); box(ctx, mix('#c0452e', P.ink, P.night ? 0.3 : 0), -s * 0.3, -s * 0.3, s * 0.6, s * 0.6); ctx.restore(); }
};

function table(ctx, x, base, ww, hh, P) {
  box(ctx, wood(P, 0.12), x - ww / 2, base - hh, ww, hh * 0.16);
  for (const k of [-0.42, 0.42]) box(ctx, wood(P), x + k * ww - hh * 0.05, base - hh * 0.86, hh * 0.1, hh * 0.86);
  box(ctx, wood(P), x - ww * 0.42, base - hh * 0.45, ww * 0.84, hh * 0.06);
}

const PROPS = {
  // 藥舖、雜貨：一整面抽屜櫃與貨架
  店(ctx, w, h, { P, R, gy }, x0, x1) {
    const top = h * 0.3, bot = gy - h * 0.06;
    box(ctx, wood(P), x0, top, x1 - x0, bot - top);
    const cols = Math.max(3, Math.round((x1 - x0) / (h * 0.13))), rows = 4;
    const cw = (x1 - x0) / cols, ch = (bot - top) / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      box(ctx, wood(P, R.range(0.04, 0.14)), x0 + i * cw + 1.5, top + j * ch + 1.5, cw - 3, ch - 3);
      ctx.fillStyle = rgba(GOLD, 0.55); oval(ctx, x0 + (i + 0.5) * cw, top + (j + 0.62) * ch, 1.5);
      box(ctx, rgba(PAPER, P.night ? 0.38 : 0.62), x0 + i * cw + cw * 0.32, top + j * ch + ch * 0.18, cw * 0.36, ch * 0.2);
    }
  },
  酒(ctx, w, h, { P, R, gy }, x0, x1) {
    const base = gy - h * 0.03, s = h * 0.085;
    for (let i = 0; i < 4; i++) jar(ctx, x0 + s + i * s * 1.7, base, s * R.range(0.85, 1.05), mix('#6a4a30', P.ink, P.night ? 0.35 : 0.1), true, P);
    for (let i = 0; i < 3; i++) jar(ctx, x0 + s * 1.85 + i * s * 1.7, base - s * 1.62, s * 0.8, mix('#7a5636', P.ink, P.night ? 0.35 : 0.1), false, P);
    // 酒旗
    const bx = x1 - h * 0.1;
    box(ctx, wood(P), bx - 1.5, h * 0.2, 3, h * 0.42);
    shape(ctx, [[bx + 2, h * 0.24], [bx + h * 0.14, h * 0.25], [bx + h * 0.13, h * 0.54], [bx + h * 0.07, h * 0.49], [bx + 2, h * 0.54]], mix(PAPER, P.ink, P.night ? 0.42 : 0.12));
    ctx.fillStyle = mix(LACQUER, P.ink, 0.1); ctx.font = `700 ${Math.round(h * 0.085)}px "Luopan Kai","KaiTi",serif`; ctx.textAlign = 'center';
    ctx.fillText('酒', bx + h * 0.072, h * 0.41); ctx.textAlign = 'start';
    table(ctx, (x0 + x1) / 2 + h * 0.2, base, h * 0.42, h * 0.16, P);
  },
  武(ctx, w, h, { P, R, gy }, x0, x1) {
    const base = gy - h * 0.03, rx = x0 + h * 0.06, rw = Math.min(h * 0.75, (x1 - x0) * 0.55);
    for (const k of [0.12, 0.42]) box(ctx, wood(P), rx, base - h * k, rw, h * 0.025);
    for (const k of [0, 1]) box(ctx, wood(P), rx + k * (rw - h * 0.025), base - h * 0.46, h * 0.025, h * 0.46);
    for (let i = 0; i < 6; i++) {
      const x = rx + h * 0.07 + (i * (rw - h * 0.14)) / 5, spear = i % 2 === 0;
      pen(ctx, wood(P, 0.2), Math.max(1.4, h * 0.012));
      seg(ctx, x, base - h * 0.02, x, base - h * (spear ? 0.56 : 0.5));
      const steel = mix('#c5d6ea', P.ink, P.night ? 0.35 : 0.1);
      if (spear) { shape(ctx, [[x - h * 0.014, base - h * 0.56], [x, base - h * 0.63], [x + h * 0.014, base - h * 0.56]], steel); box(ctx, mix(E.fire, P.ink, 0.2), x - h * 0.016, base - h * 0.555, h * 0.032, h * 0.03); }
      else { shape(ctx, [[x - h * 0.01, base - h * 0.5], [x, base - h * 0.58], [x + h * 0.01, base - h * 0.5]], steel); box(ctx, mix(GOLD, P.ink, 0.3), x - h * 0.025, base - h * 0.5, h * 0.05, h * 0.012); }
    }
    for (let i = 0; i < 3; i++) { const x = x1 - h * 0.08 - i * h * 0.15, s = R.range(0.85, 1); box(ctx, wood(P, 0.08), x - h * 0.022, base - h * 0.3 * s, h * 0.044, h * 0.3 * s); for (const k of [0.12, 0.17, 0.22]) box(ctx, mix(PAPER, P.ink, 0.45), x - h * 0.026, base - h * k * s, h * 0.052, h * 0.018); }
  },
  書(ctx, w, h, { P, R, gy }, x0, x1) {
    const top = h * 0.28, bot = gy - h * 0.05;
    const n = Math.max(2, Math.floor((x1 - x0) / (h * 0.34))), bw = (x1 - x0) / n;
    for (let b = 0; b < n; b++) {
      const x = x0 + b * bw + bw * 0.06, ww = bw * 0.88;
      box(ctx, wood(P), x, top, ww, bot - top);
      for (let j = 0; j < 4; j++) {
        const y = top + ((bot - top) * (j + 1)) / 4 - 3;
        box(ctx, wood(P, 0.2), x, y, ww, 2);
        for (let cx = x + 3; cx < x + ww - 6;) {
          const t = R.range(3, 8), tall = (bot - top) * R.range(0.12, 0.2);
          box(ctx, mix(R.pick(['#3f5f6f', '#6f3b2e', '#5b6b47', '#8a7a52', PAPER]), P.ink, P.night ? 0.42 : 0.15), cx, y - tall, t, tall);
          cx += t + R.range(0.5, 2.5);
        }
      }
    }
  },
  廟(ctx, w, h, { P, gy }, x0, x1) {
    const cx = (x0 + x1) / 2, base = gy - h * 0.03;
    halo(ctx, cx, h * 0.42, h * 0.42, GOLD, P.night ? 0.3 : 0.18);
    ctx.fillStyle = mix(mix(GOLD, WOOD, 0.45), P.ink, P.night ? 0.35 : 0.1);
    oval(ctx, cx, h * 0.34, h * 0.055);
    ctx.beginPath(); ctx.moveTo(cx - h * 0.16, h * 0.56); ctx.quadraticCurveTo(cx - h * 0.1, h * 0.38, cx, h * 0.385); ctx.quadraticCurveTo(cx + h * 0.1, h * 0.38, cx + h * 0.16, h * 0.56); ctx.closePath(); ctx.fill();
    oval(ctx, cx, h * 0.57, h * 0.2, h * 0.028);
    table(ctx, cx, base, h * 0.72, h * 0.2, P);
    box(ctx, mix('#8a6a32', P.ink, P.night ? 0.3 : 0), cx - h * 0.06, base - h * 0.25, h * 0.12, h * 0.05);
    for (const k of [-1, 0, 1]) {
      pen(ctx, mix('#b58a4a', P.ink, 0.2), 1); seg(ctx, cx + k * h * 0.025, base - h * 0.25, cx + k * h * 0.028, base - h * 0.34);
      halo(ctx, cx + k * h * 0.028, base - h * 0.342, h * 0.022, E.fire, 0.9);
    }
    for (const k of [-1, 1]) {
      const x = cx + k * h * 0.27;
      box(ctx, mix(LACQUER, P.ink, 0.2), x - h * 0.012, base - h * 0.29, h * 0.024, h * 0.09);
      halo(ctx, x, base - h * 0.31, h * 0.12, mix(E.fire, GOLD, 0.6), 0.55);
    }
  },
  牢(ctx, w, h, { P, gy }, x0, x1) {
    box(ctx, rgba(P.ink, 0.55), x0, h * 0.26, x1 - x0, gy - h * 0.29);
    const n = Math.round((x1 - x0) / (h * 0.075));
    for (let i = 0; i <= n; i++) box(ctx, wood(P, 0.06), x0 + (i * (x1 - x0)) / n - h * 0.012, h * 0.24, h * 0.024, gy - h * 0.27);
    for (const k of [0.36, 0.62]) box(ctx, wood(P, 0.1), x0 - 4, h * k, x1 - x0 + 8, h * 0.035);
  },
  // 山寨聚義廳：虎皮交椅、火盆、寨旗
  寨(ctx, w, h, { P, gy }, x0, x1) {
    const cx = (x0 + x1) / 2, base = gy - h * 0.03, dim = P.night ? 0.3 : 0.08;
    for (const k of [-1, 1]) {
      const x = cx + k * h * 0.4;
      box(ctx, wood(P), x - 1.5, h * 0.2, 3, base - h * 0.2);
      shape(ctx, [[x, h * 0.21], [x + k * h * 0.17, h * 0.23], [x + k * h * 0.15, h * 0.4], [x + k * h * 0.1, h * 0.37], [x, h * 0.43]], mix(LACQUER, P.ink, dim));
      ctx.fillStyle = mix(PAPER, P.ink, dim); ctx.font = `700 ${Math.round(h * 0.09)}px "Luopan Kai","KaiTi",serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(k < 0 ? '黑' : '風', x + k * h * 0.08, h * 0.31); ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
      // 火盆
      const fx = cx + k * h * 0.6, fy = base - h * 0.2;
      halo(ctx, fx, fy - h * 0.05, h * 0.34, mix(E.fire, GOLD, 0.45), 0.6);
      pen(ctx, mix('#4a4640', P.ink, 0.3), Math.max(2, h * 0.014)); for (const d of [-1, 0, 1]) seg(ctx, fx, fy, fx + d * h * 0.07, base);
      shape(ctx, [[fx - h * 0.09, fy - h * 0.02], [fx + h * 0.09, fy - h * 0.02], [fx + h * 0.05, fy + h * 0.05], [fx - h * 0.05, fy + h * 0.05]], mix('#5a5248', P.ink, 0.25));
      for (const [d, t, c] of [[-0.045, 0.1, '#c8402a'], [0.04, 0.12, '#d8562e'], [0, 0.17, '#f0a03c'], [0, 0.09, '#ffe09a']]) shape(ctx, [[fx + d * h - h * 0.032, fy - h * 0.015], [fx + d * h, fy - h * t], [fx + d * h + h * 0.032, fy - h * 0.015]], c);
    }
    // 台階與交椅
    box(ctx, mix('#5a5048', P.ink, dim + 0.1), cx - h * 0.32, base - h * 0.05, h * 0.64, h * 0.05);
    box(ctx, mix('#6b6056', P.ink, dim), cx - h * 0.25, base - h * 0.1, h * 0.5, h * 0.05);
    const s = base - h * 0.1;
    shape(ctx, [[cx - h * 0.14, s - h * 0.17], [cx - h * 0.17, s - h * 0.42], [cx - h * 0.1, s - h * 0.38], [cx, s - h * 0.45], [cx + h * 0.1, s - h * 0.38], [cx + h * 0.17, s - h * 0.42], [cx + h * 0.14, s - h * 0.17]], wood(P, 0.06));
    // 虎皮：從椅背披下來，虎頭垂在座前，兩側是前爪
    const hide = mix('#8a5a2a', P.ink, dim + 0.12), pale_ = mix('#a8875a', P.ink, dim + 0.12), stripe = mix('#1d120c', P.ink, 0.15);
    shape(ctx, [[cx - h * 0.09, s - h * 0.35], [cx - h * 0.03, s - h * 0.385], [cx + h * 0.04, s - h * 0.38], [cx + h * 0.095, s - h * 0.34], [cx + h * 0.105, s - h * 0.2], [cx + h * 0.15, s - h * 0.11], [cx + h * 0.185, s + h * 0.03], [cx + h * 0.145, s + h * 0.045], [cx + h * 0.105, s - h * 0.03], [cx + h * 0.06, s + h * 0.01], [cx - h * 0.06, s + h * 0.01], [cx - h * 0.105, s - h * 0.03], [cx - h * 0.145, s + h * 0.045], [cx - h * 0.185, s + h * 0.03], [cx - h * 0.15, s - h * 0.11], [cx - h * 0.105, s - h * 0.2]], hide);
    for (let i = 0; i < 6; i++) for (const k of [-1, 1]) { const y = s - h * (0.33 - i * 0.052), x0 = cx + k * h * (i > 3 ? 0.13 : 0.1); shape(ctx, [[x0, y - h * 0.011], [cx + k * h * 0.055, y + h * 0.008], [cx + k * h * (0.018 + (i % 2) * 0.014), y + h * 0.026], [cx + k * h * 0.06, y + h * 0.02], [x0, y + h * 0.012]], stripe); }
    const ty = s + h * 0.035;
    // 頭顱低垂，只看得到額頂與吻部
    shape(ctx, [[cx - h * 0.062, ty - h * 0.055], [cx - h * 0.044, ty - h * 0.04], [cx + h * 0.044, ty - h * 0.04], [cx + h * 0.062, ty - h * 0.055], [cx + h * 0.056, ty - h * 0.004], [cx + h * 0.03, ty + h * 0.03], [cx + h * 0.02, ty + h * 0.05], [cx - h * 0.02, ty + h * 0.05], [cx - h * 0.03, ty + h * 0.03], [cx - h * 0.056, ty - h * 0.004]], hide);
    shape(ctx, [[cx - h * 0.02, ty + h * 0.022], [cx + h * 0.02, ty + h * 0.022], [cx + h * 0.016, ty + h * 0.05], [cx - h * 0.016, ty + h * 0.05]], pale_);
    for (const [y, w] of [[-0.03, 0.02], [-0.016, 0.028], [-0.002, 0.02]]) shape(ctx, [[cx - h * w, ty + h * y], [cx, ty + h * (y + 0.007)], [cx + h * w, ty + h * y], [cx, ty + h * (y - 0.003)]], stripe);
    for (const k of [-1, 1]) { box(ctx, wood(P, 0.14), cx + k * h * 0.17 - h * 0.018, s - h * 0.22, h * 0.036, h * 0.22); box(ctx, wood(P, 0.2), cx + k * h * 0.17 - h * 0.03, s - h * 0.24, h * 0.06, h * 0.028); }
  },
  // 大殿：高台寶座、盤柱與長明燈
  殿(ctx, w, h, { P, R, gy }, x0, x1) {
    const cx = (x0 + x1) / 2, base = gy - h * 0.03, dim = P.night ? 0.32 : 0.1;
    const robe = R.pick(['#2f5f7f', '#7a2f2a', '#4a3a6a', '#2f6a5a', '#6a5230']), gold = mix(GOLD, P.ink, dim);
    // 帷幕
    for (const k of [-1, 1]) for (let i = 0; i < 3; i++) shape(ctx, [[cx + k * h * (0.3 + i * 0.1), h * 0.1], [cx + k * h * (0.42 + i * 0.1), h * 0.1], [cx + k * h * (0.46 + i * 0.09), h * 0.5], [cx + k * h * (0.52 + i * 0.07), base], [cx + k * h * (0.44 + i * 0.07), base], [cx + k * h * (0.38 + i * 0.09), h * 0.48]], mix(robe, P.ink, dim + i * 0.12));
    for (let i = 0; i < 3; i++) box(ctx, mix('#7a6e60', P.ink, dim + 0.16 - i * 0.05), cx - h * (0.42 - i * 0.08), base - h * 0.045 * (i + 1), h * (0.84 - i * 0.16), h * 0.045);
    const s = base - h * 0.135;
    halo(ctx, cx, s - h * 0.25, h * 0.4, GOLD, P.night ? 0.26 : 0.16);
    shape(ctx, [[cx - h * 0.15, s], [cx - h * 0.17, s - h * 0.3], [cx - h * 0.08, s - h * 0.34], [cx, s - h * 0.42], [cx + h * 0.08, s - h * 0.34], [cx + h * 0.17, s - h * 0.3], [cx + h * 0.15, s]], gold);
    shape(ctx, [[cx - h * 0.11, s - h * 0.03], [cx - h * 0.12, s - h * 0.27], [cx, s - h * 0.33], [cx + h * 0.12, s - h * 0.27], [cx + h * 0.11, s - h * 0.03]], mix(robe, P.ink, dim));
    box(ctx, mix(gold, WOOD, 0.3), cx - h * 0.18, s - h * 0.13, h * 0.36, h * 0.035);
    for (const k of [-1, 1]) {
      const x = cx + k * h * 0.31;
      pen(ctx, mix(gold, WOOD, 0.4), Math.max(1.6, h * 0.014)); seg(ctx, x, base - h * 0.05, x, base - h * 0.36);
      box(ctx, gold, x - h * 0.035, base - h * 0.38, h * 0.07, h * 0.02);
      halo(ctx, x, base - h * 0.41, h * 0.13, mix(E.fire, GOLD, 0.6), 0.6);
      ctx.fillStyle = '#ffe0a0'; oval(ctx, x, base - h * 0.41, h * 0.011, h * 0.024);
    }
  },
  // 預設：三折屏風與瓷瓶
  ''(ctx, w, h, { P, R, noise, gy }, x0, x1) {
    const top = h * 0.3, bot = gy - h * 0.06, n = 3, fw = Math.min(h * 0.3, (x1 - x0) / 3.4), sx = (x0 + x1) / 2 - (fw * n) / 2;
    for (let i = 0; i < n; i++) {
      const x = sx + i * fw, dy = i === 1 ? 0 : h * 0.02;
      box(ctx, wood(P), x, top + dy, fw - 2, bot - top - dy);
      box(ctx, mix(PAPER, P.ink, P.night ? 0.5 : 0.22), x + 4, top + dy + 4, fw - 10, bot - top - dy - 12);
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(sx + 4, top + 6, fw * n - 10, bot - top - 16); ctx.clip();
    ctx.globalAlpha = 0.45; // ridge 只吃不透明的顏色
    ridge(ctx, sx + fw * n, bot - 8, ridgeLine(sx + fw * n, bot - h * 0.06, (bot - top) * 0.55, R, noise, { peaks: 7 }), P.ink, { fade: 0.9 });
    ctx.restore();
    jar(ctx, x0 + h * 0.08, gy - h * 0.03, h * 0.07, mix('#4a7a86', P.ink, P.night ? 0.3 : 0.05), false, P);
  },
};

function room(ctx, w, h, kit) {
  const { P, R, noise, gy } = kit;
  const wall = mix(mix('#6a4a34', P.ink, P.night ? 0.56 : 0.3), P.low, 0.08);
  box(ctx, fade(ctx, 0, gy, mix(wall, P.ink, 0.45), wall), 0, 0, w, gy + 1);
  // 磚牆裙
  box(ctx, rgba(P.ink, 0.26), 0, gy - h * 0.16, w, h * 0.16);
  pen(ctx, rgba(PAPER, 0.07), 1);
  for (let j = 0; j < 3; j++) { const y = gy - h * 0.16 + j * h * 0.053; seg(ctx, 0, y, w, y); for (let x = (j % 2) * h * 0.08; x < w; x += h * 0.16) seg(ctx, x, y, x, y + h * 0.053); }
  // 兩扇窗
  const ww = Math.min(w * 0.19, h * 0.72), wh = h * 0.34;
  window_(ctx, w * 0.1, h * 0.19, ww, wh, P, R, noise, false);
  window_(ctx, w * 0.9 - ww, h * 0.19, ww, wh, P, R, noise, true);
  // 中間的擺設（讓出兩扇窗）
  const x0 = w * 0.1 + ww + w * 0.03, x1 = w * 0.9 - ww - w * 0.03;
  emboss(ctx, w, h, (c) => (PROPS[kit.prop] || PROPS[''])(c, w, h, kit, x0, x1), { rad: h * 0.022, deep: 0.8, env: P, side: -0.5 });
  // 梁與柱
  box(ctx, wood(P), 0, 0, w, h * 0.075);
  box(ctx, rgba(GOLD, 0.28), 0, h * 0.075, w, 1.2);
  for (let x = h * 0.12; x < w; x += h * 0.24) box(ctx, mix(wood(P), P.ink, 0.3), x, h * 0.075, h * 0.05, h * 0.028);
  for (const x of [w * 0.045, w * 0.955]) {
    box(ctx, mix(LACQUER, P.ink, P.night ? 0.45 : 0.22), x - h * 0.04, h * 0.075, h * 0.08, gy - h * 0.075);
    box(ctx, rgba('#ffffff', 0.08), x - h * 0.028, h * 0.075, h * 0.014, gy - h * 0.075);
    box(ctx, mix('#6b6258', P.ink, P.night ? 0.45 : 0.2), x - h * 0.06, gy - h * 0.045, h * 0.12, h * 0.045);
  }
  if (kit.plaque) plaque(ctx, (x0 + x1) / 2, h * 0.11, h * 0.13, kit.plaque, P);
  lantern(ctx, w * 0.1 + ww + w * 0.012, h * 0.24, h * 0.042, P);
  lantern(ctx, w * 0.9 - ww - w * 0.012, h * 0.24, h * 0.042, P);
}

function planks(ctx, w, h, { P, R, gy }) {
  const c = mix('#4a3222', P.ink, P.night ? 0.5 : 0.24);
  box(ctx, fade(ctx, gy, h, mix(c, PAPER, 0.1), mix(c, P.ink, 0.55)), 0, gy, w, h - gy);
  pen(ctx, rgba(P.ink, 0.6), 1);
  const vx = w / 2, vy = gy - (h - gy) * 1.6;
  for (let i = -9; i <= 9; i++) {
    const bx = vx + (i * w) / 12;
    const k = (gy - vy) / (h - vy);
    seg(ctx, vx + (bx - vx) * k, gy, bx, h);
  }
  for (const t of [0.25, 0.6]) seg(ctx, 0, gy + (h - gy) * t, w, gy + (h - gy) * t);
  box(ctx, rgba(PAPER, 0.16), 0, gy, w, 1);
  mist(ctx, w, gy + h * 0.02, h * 0.05, P.low, 0.06, R, 4);
}

function corners(ctx, w, h) {
  for (const [x0, x1] of [[0, w * 0.16], [w, w * 0.84]]) {
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, 'rgba(6,6,8,.72)'); g.addColorStop(1, 'rgba(6,6,8,0)');
    ctx.fillStyle = g; ctx.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), h);
  }
}

// 垂柳：柳溪鎮口那株老柳。枝幹細而彎，柳絲從枝上垂下
function willow(ctx, w, h, { P, R, gy }, x) {
  const cx = x * w, base = gy + h * 0.06, d = x < 0.5 ? 1 : -1;
  const trunk = P.depth(0.1), leaf = mix(P.depth(0.16), '#7fae5a', P.night ? 0.22 : 0.56);
  ctx.strokeStyle = trunk; ctx.lineCap = 'round';
  ctx.lineWidth = h * 0.05; quad(ctx, cx, base, cx - d * h * 0.05, base - h * 0.28, cx + d * h * 0.02, base - h * 0.44);
  ctx.lineWidth = h * 0.028; quad(ctx, cx + d * h * 0.02, base - h * 0.43, cx + d * h * 0.01, base - h * 0.56, cx - d * h * 0.04, base - h * 0.62);
  const limbs = [[-0.24, -0.6, -0.3, -0.44], [0.12, -0.72, 0.3, -0.56], [0.06, -0.62, 0.36, -0.4], [-0.1, -0.7, -0.14, -0.62]];
  for (const [mx, my, ex, ey] of limbs) {
    ctx.strokeStyle = trunk; ctx.lineWidth = h * 0.013;
    const x0 = cx + d * h * 0.01, y0 = base - h * 0.5, x1 = cx + d * h * mx, y1 = base + h * my, x2 = cx + d * h * ex, y2 = base + h * ey;
    quad(ctx, x0, y0, x1, y1, x2, y2);
    for (let i = 0; i < 34; i++) {
      const k = R.range(0.2, 1), u = 1 - k;
      const sx = u * u * x0 + 2 * u * k * x1 + k * k * x2, sy = u * u * y0 + 2 * u * k * y1 + k * k * y2;
      const len = h * R.range(0.08, 0.28), drift = d * h * R.range(-0.02, 0.05);
      ctx.strokeStyle = rgba(R() < 0.22 ? pale(leaf, 0.2) : leaf, R.range(0.35, 0.85));
      ctx.lineWidth = R.range(0.7, 1.6);
      quad(ctx, sx, sy, sx + drift, sy + len * 0.3, sx + drift * 0.6, sy + len);
    }
  }
}

// 麥田：一壟壟的穗子與稻草人
function wheat(ctx, w, h, { P, R, gy }) {
  const gold = mix(mix('#d8b450', P.ink, P.night ? 0.56 : 0.2), P.low, 0.12);
  for (let row = 0; row < 3; row++) {
    const y = gy - h * (0.08 - row * 0.045), n = Math.round(w / (6 + row * 3));
    for (let i = 0; i < n; i++) grass(ctx, (i + R()) * (w / n), y + h * 0.02, h * (0.06 + row * 0.018), mix(gold, P.ink, 0.3 - row * 0.14), R, 4);
  }
  const sx = w * (R() < 0.5 ? 0.14 : 0.86), sy = gy - h * 0.05;
  pen(ctx, wood(P), Math.max(2, h * 0.014));
  seg(ctx, sx, sy, sx, sy - h * 0.26); seg(ctx, sx - h * 0.09, sy - h * 0.18, sx + h * 0.09, sy - h * 0.18);
  shape(ctx, [[sx - h * 0.04, sy - h * 0.19], [sx + h * 0.04, sy - h * 0.19], [sx + h * 0.05, sy - h * 0.08], [sx - h * 0.05, sy - h * 0.08]], mix('#5a6a72', P.ink, 0.25));
  shape(ctx, [[sx - h * 0.07, sy - h * 0.25], [sx, sy - h * 0.31], [sx + h * 0.07, sy - h * 0.25]], mix(gold, P.ink, 0.15));
}

// 屋內的擺設與匾額由 stage 傳進 scene，landscape.js 只認 biome 名稱，所以這裡用一個可換的插槽
let current = { prop: '', plaque: '' };
export const setInterior = (scene) => { current = { prop: scene?.prop || '', plaque: scene?.plaque || '' }; };

BIOMES.indoor = (ctx, w, h, kit) => room(ctx, w, h, { ...kit, ...current });
FAR.indoor = () => {};
FLOOR.indoor = planks;
FRONT.indoor = corners;
Object.assign(FEATURES, { willow, wheat });
