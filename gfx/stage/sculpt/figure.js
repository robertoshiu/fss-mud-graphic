// 立體人物：把選角資料（wardrobe.js 的 outfit）、姿態與光，變成一張打好光的圖。
import { Clay, rgb } from './mesh.js';
import { createKiln } from './render.js';
import { head, pose3, scalp, wear } from './body.js';
import { hairAndHat, holdings, carryings } from './gear.js';
import { paintFace, visage } from './faceart.js';
import { mix } from '../util.js';

// 使用方式：auto 有顯示卡加速才用，solid 一律用，flat 一律畫平面
let kiln, clay, mode = 'auto', slow = 0, fired = 0;
export function setSculpt(m) { if (m === mode) return; mode = m; kiln = undefined; slow = fired = 0; }
export const sculptMode = () => mode;
// 量每一張花多久（前幾張含編譯，不算）。先降精細度，仍然太慢才退回平面（只在 auto 時）
export function sculptCost(ms) { if (++fired < 8) return; slow = slow ? slow * 0.92 + ms * 0.08 : ms; if (mode === 'auto' && fired > 60 && slow > 20) kiln = null; }
// 站著不動的人多久更新一次：越慢的裝置間隔越長，六個人同時在場也只占用一小部分時間
export const idleGap = () => Math.max(130, Math.min(900, slow * 26));
const finesse = () => (slow > 9 ? 0.7 : 1);
export function sculptReady() {
  if (mode === 'flat' || typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (kiln === undefined) { try { kiln = createKiln(mode === 'auto'); clay ||= new Clay(); } catch (e) { console.warn('立體人物無法啟動，改用平面', e); kiln = null; } }
  return !!kiln && kiln.ready;
}

const RICH = new Set(['lord', 'elder', 'demon', 'fairy', 'hero']);
const pale = (c) => { const [r, g, b] = rgb(c); return r + g + b > 2.1; };
function paints(fit, o) {
  const silk = fit.silk, trim = fit.trim, old = fit.white;
  return {
    silk, trim, rich: !fit.short && !fit.patch && !fit.torn && (RICH.has(fit.role) ? fit.role !== 'hero' || fit.tier > 0 : !!fit.cast || fit.collar || fit.cape),
    pale: rgb(silk)[0] + rgb(silk)[1] + rgb(silk)[2] > 2.2,
    dye: !fit.short && !fit.patch && !fit.torn && !fit.armor && fit.role !== 'monk' ? dyeOf(silk, trim) : null,
    gauze: !fit.short && !fit.coat && !fit.armor && !fit.patch && !fit.torn && !fit.cape && fit.role !== 'monk' && (o.female || !!fit.cast || fit.ribbon || ['fairy', 'daoist', 'hero', 'lord'].includes(fit.role)) ? mix(mix(silk, trim, 0.3), '#ffffff', 0.45) : null,
    under: fit.coat ? mix(fit.underRobe || '#dfe2e6', silk, 0.25) : mix(silk, '#2a2622', 0.62), inner: fit.underRobe ? fit.underRobe : rgb(silk)[0] + rgb(silk)[1] + rgb(silk)[2] > 2.2 ? mix(trim, '#f4efe6', 0.55) : mix(mix(silk, trim, 0.3), '#f6f0e4', 0.68), shirt: fit.role === 'demon' ? '#2a2430' : '#ece6da', belt: mix(trim, '#3a2618', 0.62), jade: fit.role === 'hero' ? '#6fb59a' : '#c2963f',
    skin: fit.skin || (fit.role === 'corpse' ? '#8fa08e' : fit.pale ? '#fae6dc' : o.female ? '#fbe0cf' : old ? '#f0d3bd' : fit.build === 'big' ? '#e0b090' : fit.short ? '#efcbb0' : '#fbe4d6'),
    hair: fit.hair || (old ? '#d9dcdd' : '#16141a'), dyeIn: fit.coat ? mix(silk, trim, 0.35) : null, guard: pale(silk) ? mix(trim, '#dfe6ee', 0.45) : mix(silk, '#0d1018', 0.5), plate: mix('#8b949c', silk, 0.28), gold: '#cf9f45', steel: '#cfd8de',
  };
}
// 漸層染：深色往亮處暈、淺色往帶色處暈
function dyeOf(silk, trim) { const n = parseInt(silk.slice(1), 16), l = ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255; return l > 0.7 ? mix(silk, mix(trim, '#6f9ec4', 0.35), 0.5) : l < 0.24 ? mix(silk, trim, 0.4) : mix(silk, '#f2ede2', 0.55); }
const v3 = (c, k) => rgb(c).map((x) => x * k);
// env 由 figureColors 帶進來：天色與最近的燈
export function lightOf(env = {}, dir) {
  const night = !!env.night, lit = env.lit, side = env.side || (lit ? 0 : -0.5);
  const key = lit ? mix(night ? '#9fb4dc' : '#fff1d8', lit.color, Math.min(0.75, lit.k)) : night ? '#a9bce4' : '#fff0d4';
  return { dir: [Math.max(-0.9, Math.min(0.9, side)) || -0.45, 0.62, 0.62], key: v3(key, night ? 0.84 + (lit ? lit.k * 0.42 : 0) : 0.92), amb: v3(mix(env.mid || '#8fa2b4', night ? '#3a4a78' : '#c4cedb', 0.5), night ? 0.64 : 0.54), rim: v3(night ? '#9fc0ff' : env.low || '#ffe9c4', night ? 0.7 : 0.5), ink: v3('#0b0d14', 1), flash: (env.flash || 0) * 0.8 };
}

// 臉：同一個人只畫一次
let easel;
const COVERED = new Set(['bald', 'buddha', 'dish', 'nun', 'bamboo', 'helmet', 'hood', 'cap', 'official', 'futou', 'scarf', 'turban', 'pearl', 'horned']);
function faceOf(a, fit, C) {
  return { key: `${a.name}|${a.cast || ''}|${fit.role}|${fit.realm > 0 ? 1 : 0}|${C.skin}|${C.hair}`, paint: () => { easel ||= document.createElement('canvas'); paintFace(easel, visage(fit, a.female || !!fit.rouge), C.skin, COVERED.has(fit.hat) ? null : C.hair); return easel; } };
}

export const BOX = [-92, -12, 92, 138];
// 轉身角度：平時四分之三側面對著鏡頭，出手時轉正側面，招式才看得清楚
const yawOf = (p) => { const act = Math.min(1, Math.max(p.step - 0.1, Math.abs(p.arm - 0.12) * 0.9, Math.abs(p.lean) * 1.6)); return 0.98 - 0.5 * act; };

// 捏塑與打光分開：前半段不需要 WebGL，測試也用得到
const figureOf = (a, fit, pose, dir, t) => { const o = { female: a.female, weapon: a.weapon && a.weapon !== 'unarmed' ? a.weapon : null, out: a.out, t, kick: pose.kick, flip: dir < 0, hero: fit.role === 'hero' && fit.realm > 0 ? 1 : 0 }; o.hold = !o.weapon ? fit.hold || null : null; o.stand = fit.stand ?? (a.female ? (fit.h % 3 ? 1 : 3) : fit.role === 'robber' || fit.short ? [3, 0][fit.h % 2] : fit.role === 'lord' || fit.role === 'elder' ? [2, 0][fit.h % 2] : [0, 2, 3][fit.h % 3]); return o; };
const shapeUp = (o, a, fit, pose) => ({ C: paints(fit, o), J: pose3(pose, fit, o) });
function model(clay, o, fit, C, J) {
  const on = wear(clay, J, fit, C, o), H = head(clay, J, fit, C, o);
  hairAndHat(clay, J, fit, C, o, H, scalp);
  holdings(clay, J, fit, C, o); carryings(clay, J, fit, C, o, on);
  o.gauze?.();
}
export function mold(clay, a, fit, pose, { dir = 1, t = 0, q = 1 } = {}) { const o = figureOf(a, fit, pose, dir, t), { C, J } = shapeUp(o, a, fit, pose); clay.reset(q); model(clay, o, fit, C, J); return J; }

export function sculpt(a, fit, { pose, dir, scale, t = 0, env, box = BOX, still = false }) {
  const o = figureOf(a, fit, pose, dir, t), { C, J } = shapeUp(o, a, fit, pose);
  clay.reset((scale < 1.4 ? 0.46 : scale < 2.6 ? 0.6 : scale < 4.4 ? 0.8 : 1) * (scale < 4.4 ? finesse() : 1));
  model(clay, o, fit, C, J);
  const yaw = (pose.rig?.face ?? yawOf(pose)) + (pose.turn || 0) * Math.PI;
  kiln.fire(clay, { box, scale, yaw, dir, light: env?.stage || lightOf(env, dir), face: faceOf(a, fit, C) });
  // 揮擊殘影要的兩個點：踢腿看腳，兵器看刃的中段到尖端
  const L = { sword: 62, blade: 58, staff: 62, spear: 76 }[o.weapon] || 0, along = (k) => [J.W1[0] + J.aim[0] * k, J.W1[1] + J.aim[1] * k, J.W1[2] + J.aim[2] * k];
  const tip = pose.kick > 0.5 ? [[J.A1[0] * 0.6, J.A1[1], J.A1[2]], J.A1] : L ? [along(L * 0.35), along(L)] : null;
  return { canvas: kiln.canvas, J, yaw, tip, verts: clay.n };
}
// 人物座標 → 圖上的單位座標（x 往前、y 往上）
export function project([f, u, r], yaw, tilt = 0.13) { const x = f * Math.cos(yaw) - r * Math.sin(yaw), z = f * Math.sin(yaw) + r * Math.cos(yaw); return [x, u * Math.cos(tilt) - z * Math.sin(tilt)]; }

// 把一段平面的畫做成浮雕再貼回去。畫法 fn 照原本的座標畫；沒有立體能力時就直接畫
let pad;
export function emboss(ctx, w, h, fn, { rad, deep, env = {}, side } = {}) {
  if (!ctx.canvas || !sculptReady()) { fn(ctx); return; }
  const m = ctx.getTransform(), W = Math.min(4096, Math.ceil(w * m.a)), H = Math.min(4096, Math.ceil(h * m.d));
  pad ||= document.createElement('canvas');
  pad.width = W; pad.height = H;
  const g = pad.getContext('2d'); g.setTransform(m.a, 0, 0, m.d, 0, 0); fn(g);
  const L = lightOf({ ...env, side }, 1), out = kiln.relief(pad, W, H, { rad: rad * m.a, deep, light: L });
  if (out) ctx.drawImage(out, 0, 0, W, H, 0, 0, W / m.a, H / m.d); else fn(ctx);
}
