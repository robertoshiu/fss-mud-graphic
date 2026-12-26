// 骨架與衣袍：由姿態參數解出關節，再把布、甲、頭臉一層層捏上去。
import { add, cross, curve as curveOf, dirOf, dot, frame, MAT, mixv, norm, PAT, rgb, smooth, spot, sub, turn } from './mesh.js';
import { mix } from '../util.js';

const { sin, cos, PI, max, min, abs, hypot } = Math;
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = PI * 2;

// 體型：肩 s、腰 b、下襬 h、四肢粗細 m、頭 k、駝背 hunch
export const BODY = Object.freeze({
  '': { s: 1, b: 1, h: 1, m: 1, k: 1, hunch: 0 }, big: { s: 1.3, b: 1.18, h: 1.1, m: 1.28, k: 1.02, hunch: 0 }, thin: { s: 0.93, b: 0.86, h: 0.86, m: 0.88, k: 0.97, hunch: 0 },
  round: { s: 1.12, b: 1.55, h: 1.24, m: 1.16, k: 1.06, hunch: 0 }, bent: { s: 0.98, b: 1.04, h: 0.96, m: 0.94, k: 1.03, hunch: 1 }, small: { s: 0.95, b: 0.95, h: 0.95, m: 0.95, k: 1.1, hunch: 0 },
  girl: { s: 0.8, b: 0.88, h: 0.95, m: 0.85, k: 1.24, hunch: 0 }, child: { s: 0.82, b: 0.95, h: 0.9, m: 0.88, k: 1.34, hunch: 0 },
});

// 兩節肢體：肩、手與肘的方向
function joint(S, T, a, b, pole) {
  const d = sub(T, S); let L = hypot(...d); const m = (a + b) * 0.985;
  const t = norm(d); if (L > m) { T = add(S, t, m); L = m; }
  const c = (a * a + L * L - b * b) / (2 * L), h = Math.sqrt(max(0, a * a - c * c)), p = norm(sub(pole, [t[0] * dot(pole, t), t[1] * dot(pole, t), t[2] * dot(pole, t)]));
  return [add(add(S, t, c), p, h), T];
}

export function pose3(p, fit, o) {
  const B = BODY[fit.role === 'child' ? 'child' : fit.build] || BODY[''], fem = o.female;
  const g = p.rig || null, wind = g?.wind ?? 0.22, sway = g?.sway || 0; // rig：主視覺用的指定姿勢；wind：風勢
  const step = max(0, p.step), lean = p.lean, lift = p.crouch * 11 + step * 2.4;
  const hip = [lean * 7 - p.crouch * 1.5, 51 - lift, 0];
  const tilt = lean * 0.92 + p.crouch * 0.1;
  const spineAt = (s) => { // s：髖以上的高度
    const a = tilt + (B.hunch ? smooth(14, 36, s) * 0.62 : 0) - (B.hunch ? 0 : 0.03 * sin(s * 0.1));
    return [hip[0] + sin(tilt) * min(s, 16) + (s > 16 ? sin((tilt + a) / 2) * (s - 16) : 0), hip[1] + cos(tilt) * min(s, 16) + (s > 16 ? cos((tilt + a) / 2) * (s - 16) : 0), 0, a];
  };
  // 側向的 S 形：髖往一邊、胸往另一邊
  const lat = (s) => sway * (3.4 * cos(max(0, min(1.25, s / 30)) * PI * 0.9));
  const chest = spineAt(30.5), neck = spineAt(36.5), sw = (fem ? 7.5 : 9) * B.s;
  const tiltS = (g?.shoulder || 0) * sw, S1 = [chest[0] + (g?.twist || 0) * 4, chest[1] - tiltS, sw + lat(30)], S0 = [chest[0] - (g?.twist || 0) * 4, chest[1] + tiltS, -sw + lat(30)];
  // 平時單手在身前；holding 時前臂抬起
  const a = lerp(1.32, -0.06, p.arm), rest = 1 - smooth(0.1, 0.45, p.step + abs(p.arm - 0.12));
  let H1 = [S1[0] + cos(a) * 28, S1[1] - sin(a) * 28, sw + 1.5 - 5 * smooth(0.5, 1, p.arm)];
  const tall = ['pole', 'greenstaff', 'snakestaff', 'cane', 'broom', 'erhu', 'yoke'].includes(o.hold); // 長物往前伸，才不會擋住臉
  if (o.hold) H1 = mixv(H1, tall ? [chest[0] + 23, chest[1] - 14, 1] : [chest[0] + 15.5, chest[1] - 17, sw + 2], rest);
  else H1 = mixv(H1, [[chest[0] + 7.5, chest[1] - 24.5, sw + 2.4], [chest[0] + 12.5, chest[1] - 18.5, 2.6], [chest[0] - 8.5, chest[1] - 23, 4], [chest[0] + 4, chest[1] - 27, sw + 3.6]][o.stand], rest * 0.92);
  const b = lerp(1.9, -0.06, p.off);
  let H0 = [S0[0] + cos(b) * 27, S0[1] - sin(b) * 27, -sw - 1.5 + 6 * smooth(0.5, 1, p.off)];
  H0 = mixv(H0, o.weapon || o.hold ? [chest[0] + 1, chest[1] - 26.5, -sw - 2.6] : [[chest[0] + 11, chest[1] - 19, -sw * 0.35], [chest[0] + 12.5, chest[1] - 19.5, -1.4], [chest[0] - 9, chest[1] - 24, -2.6], [chest[0] + 1, chest[1] - 27, -sw - 3]][o.stand], rest * (p.off < 0.2 ? 0.94 : 0.4));
  if (g?.H1) H1 = add(S1, g.H1); if (g?.H0) H0 = add(S0, g.H0);
  const aim = [cos(p.aim), -sin(p.aim), 0.06];
  if (o.weapon === 'staff' || o.weapon === 'spear') H0 = add(H1, aim, -17);
  const la = 15.5, lb = 14.5;
  const [E1, W1] = joint(S1, H1, la, lb, g?.P1 || [-0.75, -0.75, 0.55]), [E0, W0] = joint(S0, H0, la, lb, g?.P0 || [-0.75, -0.75, -0.55]);
  // 腿
  const K1h = [hip[0] - 0.5, hip[1] - 1, 4.4 * B.b + lat(0)], K0h = [hip[0] - 0.5, hip[1] - 1, -4.4 * B.b + lat(0)];
  let F1 = [3.4 + step * 15, 3.6, 5.2 + step], F0 = [-3.4 - step * 13.5, 3.6, -5 - step];
  if (p.kick > 0.02) { const k = lerp(1.35, -0.22, p.kick); F1 = mixv(F1, [hip[0] + cos(k) * 45, hip[1] - sin(k) * 45, 3], p.kick); }
  if (g?.F1) F1 = g.F1; if (g?.F0) F0 = g.F0;
  const [N1, A1] = joint(K1h, F1, 24.5, 24, [1, 0.1, 0.12]), [N0, A0] = joint(K0h, F0, 24.5, 24, [1, 0.1, -0.12]);
  const na = neck[3] * 0.55 + p.head * 0.35 - (B.hunch ? 0.2 : 0), nd = [sin(neck[3] * 0.8 + 0.12), cos(neck[3] * 0.8 + 0.12), 0];
  const head = add([neck[0], neck[1], lat(36)], nd, 8.4 * B.k + 1.2), hy = g?.yaw ?? 0.1 + 0.42 * rest, hr = g?.roll || 0;
  const HF = frame(head, [cos(na), -sin(na), hy], [sin(na), cos(na), hr]);
  return { B, fem, hip, tilt, spineAt, neck, chest, sw, S1, S0, E1, E0, W1, W0, aim, K1h, K0h, N1, N0, A1, A0, HF, step, rest, lift, lat, wind };
}

// 身軀表面：s 為髖以上高度（36.5 到 0），th 為環繞角（0 正前、π/2 近側）
function trunk(J, fit) {
  const { B, fem } = J, bu = fem ? 1.1 : 0, W = [[38, 3.3, 3.5], [36.2, 4.4, 4.4], [34.4, 7 * B.s, 5.2], [32, 9.2 * B.s, 6], [28, 10.2 * B.s, 7.6 + bu * 0.6], [22, (fem ? 9.6 : 10.8) * B.s, 7.6 * lerp(1, B.b, 0.5) + bu], [14, (fem ? 6.3 : 7.7) * lerp(B.b, 1, 0.1), (fem ? 5.4 : 6.4) * B.b], [9, (fem ? 5.9 : 7.3) * B.b, (fem ? 5.2 : 6.1) * B.b], [3, (fem ? 8.4 : 8.6) * B.b, 7.2 * B.b], [0, 10 * B.b, 8 * B.b]];
  const size = (s) => { let i = 0; while (i < W.length - 2 && s < W[i + 1][0]) i++; const [a, w0, d0] = W[i], [b, w1, d1] = W[i + 1], t = smooth(0, 1, (a - s) / (a - b)); return [lerp(w0, w1, t), lerp(d0, d1, t)]; };
  // 同一高度的截面會被問很多次，算過就記住
  const memo = new Map();
  const slice = (s) => { const k = Math.round(s * 16); let q = memo.get(k); if (!q) { const [w, d] = size(s), [cx, cy, , a] = J.spineAt(s); memo.set(k, (q = [w, d, cx, cy, cos(a), sin(a) * 0.9, (B.b - 1) * 7 * smooth(24, 12, s) * smooth(-6, 4, s), B.hunch ? 4 * smooth(16, 30, s) * smooth(38, 33, s) : 0, J.lat(s)])); } return q; };
  return (s, th, off, out) => {
    const q = slice(s), c = cos(th), f = c * (q[1] + off) + (c > 0 ? c * q[6] : c * q[7]);
    out[0] = q[2] + f * q[4]; out[1] = q[3] - f * q[5]; out[2] = sin(th) * (q[0] + off) + q[8];
    return out;
  };
}

export function wear(clay, J, fit, C, o) {
  const { B, fem } = J, t = o.t || 0, seed = (fit.h || 7) % 97, short = fit.short, on = trunk(J, fit);
  const coat = !!fit.coat, silk = C.silk, trim = C.trim, deep = mix(silk, '#0a0c12', 0.42), under = C.under, inner = C.inner;
  const cloth = { mat: MAT.cloth }, trimD = mix(trim, silk, 0.22);
  const hemY = short ? 27 - J.lift * 0.35 : 5.6, mid = [(J.A1[0] + J.A0[0]) / 2, 0, 0], reach = max(0, (J.A1[0] - J.A0[0]) / 2 - 3.4) * (short ? 0.42 : 1);
  const folds = (th, v, amp) => { const a = th * 4.5 + seed + sin(v * 2.6 + th * 2 + seed) * 0.8, b = th * 9.5 + seed * 2.3 - v * 1.9; return amp * (0.72 * (1 - 2 * Math.sqrt(abs(sin(a)))) + 0.42 * (1 - 2 * Math.sqrt(abs(sin(b))))); };
  const W = J.wind, wind = (th, v) => (sin(t * 0.0019 + th * 2 + seed + v * 2 * W) * 1.1 + sin(t * 0.0031 + th * 3) * 0.5) * v * v * (1 + W * 2.4);
  const blow = (v, k = 1) => W * v ** 1.6 * 26 * k; // 往後吹開的距離
  // 下裳：從腰到衣襬。隨步幅前後撐開、膝頭頂出布面
  // gap：前襟開口的寬度（隨高度加大）；train：後襬拖尾
  const skirt = (bot, w1, d1, off, amp, slit, gap = 0, train = 0) => (u, v, p) => {
    const g0 = gap * (0.1 + 0.9 * v), th = gap ? g0 + u * (TAU - g0 * 2) : slit + u * TAU, y0 = J.hip[1] + 8, y = lerp(y0, bot, v), e = short ? v ** 0.8 : 0.45 * v ** 0.75 + 0.55 * v ** 1.9, c = cos(th), n = sin(th), fo = folds(th, v, amp * smooth(0.04, 0.8, v));
    const w = lerp((fem ? 6 : 7.3) * B.b, w1 * B.h, e) * (1 + fo) + off, d = lerp((fem ? 5.3 : 6.2) * B.b, d1 * B.h + reach * (c > 0 ? 1 : 1.1), e) * (1 + fo) + off + (1 - v) * (B.b - 1) * 8 * max(0, c);
    const cx = lerp(J.hip[0] + sin(J.tilt) * 8, mid[0], v ** 0.9) - v * v * (short ? 0 : 1.6), knee = short ? 0 : 3.2 * smooth(0.25, 0.5, v) * smooth(0.85, 0.55, v) * max(0, cos(th - 0.5)) * (0.4 + J.step);
    p[0] = cx + c * (d + knee) + wind(th, v) - train * v ** 3 * max(0, -c) - blow(v, off < 0 ? 0.25 : 0.7) * (0.55 - 0.45 * c); p[1] = max(short ? -9 : 0.5, y - (short ? 0 : v * v * (c < 0 ? 1.2 + train * 0.34 * -c : -0.3)) + fo * 5 * v + blow(v, off < 0 ? 0.05 : 0.42) * (0.5 - 0.5 * c)); p[2] = n * w + wind(th + 1, v) * 0.6 + J.lat(0) * (1 - v);
  };
  const skAO = (amp) => (u, v) => { const th = u * TAU; return min(1, 1 - 0.46 * smooth(0.25 * amp, -0.9 * amp, folds(th, v, amp)) * smooth(0, 0.3, v) - 0.3 * smooth(0.14, 0, v)); };
  // 褲與靴
  const legs = (vis) => {
    for (const [K, N, A, z] of [[J.K1h, J.N1, J.A1, 1], [J.K0h, J.N0, J.A0, -1]]) {
      const m = B.m, kick = z > 0 && o.kick > 0.3;
      if (vis || kick) clay.tube([K, mixv(K, N, 0.5), N, mixv(N, A, 0.55), add(A, [0, 5, 0])], (v) => (v < 0.5 ? lerp(6.4, 5.2, v * 2) : lerp(5.2, 4.6, (v - 0.5) * 2)) * m * (1 + 0.05 * sin(v * 34)), { color: under, mat: MAT.cloth, seg: 12, rows: 18, ao: (u, v) => 0.7 + 0.3 * smooth(0, 0.5, v) });
      const toe = kick ? norm([cos(-0.9), 1, 0]) : [1, 0, 0], sole = kick ? add(A, [1.5, 1, 0]) : [A[0], 0, A[2]];
      if (vis || kick) clay.tube([mixv(N, A, vis ? 0.42 : 0.6), mixv(N, A, 0.8), add(A, [0, -0.6, 0])], (v) => lerp(4.2, 2.9, v) * m, { color: '#1a1b22', mat: MAT.wood, seg: 10, rows: 8 });
      const FF = frame(kick ? sole : [A[0], 1.6, A[2]], toe, [0, 1, 0]);
      clay.ball(FF, [3.4, 0, 0], [6.2, 2, 2.6 * m], { color: '#16171d', mat: MAT.wood, seg: 12 }); clay.ball(FF, [7.6, 0.6, 0], [2.2, 1.4, 1.8], { color: '#16171d', mat: MAT.wood, seg: 8 });
    }
  };
  legs(short);
  if (coat) { // 內層短襦與蔽膝
    clay.sheet(96, 18, (u, v, p) => { skirt(7, 16.6, 15.4, -0.6, 0.09, 0.9)(u, v, p); const q = abs(sin(u * PI * 34)) * 1.2 * v, a = 0.9 + u * TAU; p[0] += cos(a) * q; p[2] += sin(a) * q; }, { ...cloth, color: inner, wrap: true, ao: (u, v) => 0.5 + 0.5 * abs(sin(u * PI * 34)) ** 0.7, tint: (u, v) => (v > 0.9 && v < 0.94 ? rgb(trim) : C.dyeIn && v > 0.45 ? mixv(rgb(inner), rgb(C.dyeIn), smooth(0.45, 1, v)) : null) });
    clay.sheet(9, 18, (u, v, p) => { const top = on(6, (u - 0.5) * 1.0, 1.7, p), x0 = top[0], y0 = top[1], z0 = top[2], k = u - 0.5; p[0] = x0 + 9.5 * v ** 0.6 + reach * 0.7 * v + sin(t * 0.0018 + v * 3) * v * 1.3 - blow(v, 0.35); p[1] = y0 - v * 39 + blow(v, 0.14); p[2] = z0 * (1 + v * 0.5) + abs(k) * -0.4 + sin(v * 5 + t * 0.002) * v; }, { ...cloth, color: mix(silk, '#0b0d14', 0.15), ao: (u, v) => 0.8 + 0.2 * v, tint: (u, v) => (u < 0.12 || u > 0.88 || v > 0.94 || abs(v - 0.8) < 0.02 ? rgb(trim) : null) });
  } else if (!short) clay.sheet(64, 14, (u, v, p) => { skirt(1, 16.4, 15.2, -0.9, 0.05, 0.9)(u, v, p); const q = abs(sin(u * PI * 26)) * 0.9 * v; p[0] += cos(0.9 + u * TAU) * q; p[2] += sin(0.9 + u * TAU) * q; }, { ...cloth, color: inner, wrap: true, ao: (u, v) => 0.62 + 0.38 * abs(sin(u * PI * 26)), tint: (u, v) => (v > 0.9 && v < 0.95 ? rgb(trimD) : null) });
  const slit = o.flip ? -0.62 : 0.62;
  clay.sheet(84, 20, skirt(hemY, short ? 13.4 : 19.6, short ? 11.6 : 17.4, 0, short ? 0.15 : 0.17, slit, short || fit.apron ? 0 : coat ? 1.15 : 0.62, short ? 0 : fit.role === 'child' ? 0 : 7), { ...cloth, color: silk, pat: fit.patch || fit.torn ? PAT.linen : C.rich ? PAT.brocade : 0, uv: (u, v, q) => { q[0] = u * 2; q[1] = v * 1.4; }, ao: skAO(0.17), tint: (u, v) => (v > 0.95 || (!short && !fit.apron && (u < 0.02 || u > 0.98)) ? rgb(trimD) : C.dye && v > 0.3 ? mixv(rgb(silk), rgb(C.dye), smooth(0.3, 0.95, v)) : null) });
  // 上身
  clay.sheet(48, 30, (u, v, p) => { const s = lerp(36.6, 6, v), th = u * TAU, wr = sin(s * 0.9 + th * 3 + seed) * 0.22 * smooth(30, 14, s) + abs(sin(th * 2.5 + s * 0.16)) * 0.3; on(s, th, wr, p); }, { ...cloth, color: silk, wrap: true, pat: C.rich ? PAT.brocade : fit.patch ? PAT.linen : 0, uv: (u, v, q) => { q[0] = u * 1.5; q[1] = v * 1.2; }, ao: (u, v) => 0.72 + 0.28 * smooth(0, 0.12, v) - 0.22 * smooth(0.78, 1, v) });
  // 交領：先左後右，裡面露出中衣
  const lapel = (sg, off, w, color, lift, pat = 0) => {
    const at = (v, k, out) => { const s = lerp(37.6 + lift, 11.5, v) + k * w * 0.42, th = sg * lerp(1.02, -0.5, v ** 0.58) * (1 - 0.1 * k * sg) + k * w * 0.055 * sg; return on(min(38, s), th, off + (v < 0.12 ? 0.5 : 0), out); };
    clay.sheet(3, 16, (u, v, p) => at(v, u * 2 - 1, p), { ...cloth, color, pat, ao: (u) => (abs(u - 0.5) > 0.4 ? 0.72 : 1) });
  };
  const near = o.flip ? -1 : 1;
  const ahead = [cos(J.tilt), 0.18 - sin(J.tilt), 0], vee = (v0, v1, off, w, color, mat, tip = 0) => clay.sheet(10, 14, (u, v, p) => { const q = lerp(v0, v1, v), s = lerp(37.8, 11.5, q); on(s, (u * 2 - 1) * max(0, lerp(1.02, -0.5, q ** 0.58)) * w * (1 - tip * v), off, p); }, { mat, color, soft: () => [ahead[0], ahead[1], ahead[2], 0.7], ao: (u, v) => 1 - 0.28 * abs(u * 2 - 1) ** 4 - (tip ? 0.45 * (1 - v) ** 2 : 0) });
  if (!fit.open) { vee(0, 0.72, 0.42, 1, C.shirt, MAT.cloth); vee(0, 0.24, 0.6, 0.78, C.skin, MAT.skin, 1); }
  if (fit.open) clay.sheet(8, 10, (u, v, p) => on(lerp(37, 17, v), lerp(-0.75, 0.75, u) * (1 - v * 0.8), 0.35, p), { mat: MAT.skin, color: C.skin, ao: (u, v) => 0.8 + 0.2 * sin(u * PI) });
  else for (const s of [-near, near]) lapel(s, 0.75, 1.5, '#f4efe4', 1.3);
  lapel(-near, 0.95, 2.3, trim, 0, PAT.border); lapel(near, 1.25, 2.3, trim, 0, PAT.border);
  // 腰封與垂帶
  const belt = (s0, s1, off, color, mat = MAT.cloth, pat = 0) => clay.sheet(36, 4, (u, v, p) => on(lerp(s0, s1, v), u * TAU, off + sin(v * PI) * 0.45, p), { mat, color, wrap: true, pat, ao: (u, v) => 0.8 + 0.2 * sin(v * PI) });
  belt(12.8, 6.6, 0.9, deep, MAT.cloth, PAT.border); belt(10.8, 8.4, 1.5, C.belt, MAT.wood);
  const q = [0, 0, 0], bf = on(9.6, 0.12, 2.1, q).slice(), BF = frame(bf, [0, 0, 1], [0, 1, 0]);
  clay.ball(turn(frame(bf), [0.2, 0, 0]), [0, 0, 0], [0.9, 1.9, 1.7], { color: C.jade || '#c9a24a', mat: MAT.metal, seg: 12 });
  if (fit.disc && !coat) { // 小一號的腰盤
    const D = { o: add(bf, [0.4, 0, 0]), x: [0, 0, 1], y: [0, 1, 0], z: [1, 0, 0] }, disc = (R, z, col, n = 18) => clay.slab(D, Array.from({ length: n }, (_, i) => [cos(i / n * TAU) * R, sin(i / n * TAU) * R]), 0.5 + z, { color: col, mat: MAT.metal, dome: 0.35 });
    disc(3.1, 0, C.gold); disc(2.2, 0.6, mix(silk, '#10131a', 0.6)); disc(1.2, 1.2, C.jade, 12);
    for (const z of [4.6, -4.6]) clay.tube([on(9.4, 0.25 * Math.sign(z), 1.8, q).slice(), on(6.2, 0.7 * Math.sign(z), 2.4, q).slice(), on(8.8, 1.25 * Math.sign(z), 1.8, q).slice()], () => 0.24, { color: C.gold, mat: MAT.metal, rows: 10, seg: 6 });
  }
  if (coat) { // 圓盤腰飾：羅盤
    const D = { o: add(bf, [0.6, 0, 0]), x: [0, 0, 1], y: [0, 1, 0], z: [1, 0, 0] }, disc = (R, z, col, n = 20) => clay.slab(D, Array.from({ length: n }, (_, i) => [cos(i / n * TAU) * R, sin(i / n * TAU) * R]), 0.5 + z, { color: col, mat: MAT.metal, dome: 0.35 });
    disc(4.3, 0, C.gold); disc(3.3, 0.7, '#20262f'); disc(2.2, 1.3, C.gold); disc(1.3, 2, C.jade || '#6fb59a', 14);
    for (let i = 0; i < 8; i++) { const a = i * PI / 4; clay.ball(D, [cos(a) * 2.8, sin(a) * 2.8, 0.75], [0.34, 0.34, 0.3], { color: C.gold, mat: MAT.metal, seg: 6 }); }
    for (const z of [6.4, -6.4]) clay.tube([on(9.4, 0.3 * Math.sign(z), 2, q).slice(), on(5.4, 0.8 * Math.sign(z), 2.6, q).slice(), on(8.8, 1.5 * Math.sign(z), 2, q).slice()], () => 0.28, { color: C.gold, mat: MAT.metal, rows: 12, seg: 6 });
  }
  if (!short) for (const [z, L, w] of coat ? [[4.4, 34, 1.5], [-4.6, 30, 1.3]] : [[1.4, 27, 1.5], [-2.2, 22, 1.2]]) {
    const top = on(8, z * 0.12, 1.6, q).slice(), sway = sin(t * 0.0021 + z) * 1.6, out = 5 + reach * 0.75;
    clay.strip([top, add(top, [2.4 + out * 0.3, -L * 0.35, z * 0.4]), add(top, [4 + out * 0.6 + sway * 0.4 - W * 5, -L * 0.68 + W * 2, z * 0.7]), add(top, [5 + out * 0.8 + sway - W * 14, -L + W * 6, z])], (v) => w * (0.8 + 0.5 * v), [0.25, 0, 1], { ...cloth, color: trim, pat: PAT.border, rows: 12 });
  }
  if (fit.armor) armor(clay, J, on, C, B);
  if (fit.mantle && !fit.armor) cloud(clay, on, C, silk, trim, seed);
  if (fit.kasaya) kasaya(clay, on, C, near, trim, seed);
  if (fit.guard && !fit.armor) guards(clay, J, C, B, fit.guard);
  if (fit.apron) clay.sheet(10, 10, (u, v, p) => { skirt(hemY + 6, 16, 14.4, 0.9, 0.08, 0)((((u - 0.5) * 0.36) + 1) % 1, v * 0.9, p); }, { ...cloth, color: fit.apron, pat: PAT.linen });
  // 披風：自兩肩垂到腳踝，隨步幅後揚
  if (fit.cape || o.hero > 0) {
    const cc = fit.capeColor || (C.pale ? mix(silk, '#8ea6bf', 0.24) : mix(deep, trim, 0.1)), fly = J.step * 16 + abs(J.tilt) * 10;
    const cape = (off) => (u, v, p) => { const th = lerp(PI * 0.5, PI * 1.5, u), e = v ** 0.85, top = on(33, th, 1.6, [0, 0, 0]), back = 9 + fly * v, y = lerp(top[1], short ? 20 : 6.5, v), f = folds(th * 1.4, v, 1.9 * e); p[0] = lerp(top[0], J.hip[0] - back * 0.9 + cos(th) * 8, e) + cos(th) * f + off + sin(t * 0.0017 + v * 3 + u * 2) * v * 1.7; p[1] = y + fly * v * v * 0.25 + blow(v, 1.3) * (0.6 + 0.4 * sin(u * 5 + v * 3 + t * 0.002)); p[0] -= blow(v, 1.7); p[2] = lerp(top[2], sin(th) * (14.5 * B.s + v * 3.4), e ** 0.6) + sin(th) * f; };
    clay.sheet(26, 16, cape(0), { ...cloth, color: cc, pat: C.rich ? PAT.brocade : 0, uv: (u, v, a) => { a[0] = u * 1.6; a[1] = v * 2; }, ao: (u, v) => 0.62 + 0.3 * v, tint: (u, v) => (v > 0.95 || u < 0.04 || u > 0.96 ? rgb(trim) : null) });
  }
  o.gauze = C.gauze ? () => clay.sheet(40, 20, (u, v, p) => {
    const th = lerp(0.72, TAU - 0.72, u), e = v ** 0.8, top = on(34.2 - 1.4 * abs(cos(th)), th, 1.3, [0, 0, 0]), c = cos(th), n = sin(th), f = folds(th * 1.2 + 1, v, 0.16 * e), back = c < 0 ? 1 : 0.4, fly = J.step * 14 * v * v, w = sin(t * 0.0016 + v * 3.4 + u * 5) * 1.6 * v;
    p[0] = lerp(top[0], J.hip[0] + c * (17 + 8 * v * back) * (1 + f) - fly - 2 * v, e) + w; p[1] = lerp(top[1], c < -0.2 ? 1.4 : 5, v) + fly * 0.14; p[2] = lerp(top[2], n * (17.5 * B.h) * (1 + f), e) + w * 0.6;
  }, { color: C.gauze, mat: MAT.sheer, ao: (u, v) => 0.75 + 0.25 * v, tint: (u, v) => (v > 0.96 ? rgb(mix(trim, '#ffffff', 0.3)) : null) }) : null;
  arm(clay, J.S0, J.E0, J.W0, fit, C, B, { t, far: true, seed });
  arm(clay, J.S1, J.E1, J.W1, fit, C, B, { t, seed });
  if (fit.fur) clay.sheet(40, 7, (u, v, p) => { const th = u * TAU, s = lerp(38.4, 29.4, v) + sin(th * 13 + seed) * 0.8 * v; on(min(38, s), th, 1.2 + sin(v * PI) * 2.6, p); if (s > 38) p[1] += s - 38; }, { mat: MAT.fur, color: fit.fur, wrap: true, uv: (u, v, a) => { a[0] = u; a[1] = v; } });
  if (fit.collar) for (const z of [1, -1]) clay.sheet(8, 6, (u, v, p) => { const th = z * lerp(0.7, 2.5, u); on(34, th, 1.4, p); p[1] += v * (9 - 5 * abs(u - 0.6)); p[2] += z * v * 2.6; p[0] -= v * 1.4; }, { ...cloth, color: deep, tint: (u, v) => (v > 0.82 ? rgb(trim) : null) });
  if (fit.sash || (fit.role === 'monk' && !fit.kasaya)) { clay.sheet(5, 20, (u, v, p) => { const s = lerp(35.4, 8, v), th = near * lerp(1.7, -1.5, v); on(min(38, s + (u - 0.5) * 7), th + (u - 0.5) * 0.5, 1.5, p); }, { ...cloth, color: fit.sash ? trim : mix(trim, silk, 0.25), pat: PAT.brocade }); }
  if (fit.role === 'monk') for (let i = 0; i < 17; i++) { const th = lerp(-1.25, 1.25, i / 16), s = 35 - 14 * cos(th * 1.24) ** 1.1; clay.ball(frame(on(s, th * 0.9, 2, q).slice()), [0, 0, 0], [1.05, 1.05, 1.05], { color: '#5a3018', mat: MAT.wood, seg: 7 }); }
  return on;
}

// 護肩：同一套甲片，依式樣改變大小、翹起與尖角。wing 上揚／fang 尖牙／leaf 貼肩／feather 羽片／beast 獸首
const GUARD = { wing: [6.6, 5.4, 3.4, 2, 0], fang: [6.4, 9.6, 5.2, 3, 0], leaf: [5.2, 1.4, 1.2, 2, 0], feather: [6, 3.2, 3.6, 4, 1], beast: [7.2, 2, 1.8, 1, 0] };
function guards(clay, J, C, B, kind) {
  const [R0, tipUp, tipOut, layers, plume] = GUARD[kind] || GUARD.wing;
  for (const [S, E, z] of [[J.S1, J.E1, 1], [J.S0, J.E0, -1]]) {
    const d = norm(sub(E, S)), F = frame(add(S, [0, 1.6, z * 0.6]), [1, 0, 0], norm([-d[0] * 0.5, 1, -d[2] * 0.6]));
    for (let k = 0; k < layers; k++) clay.sheet(14, 8, (u, v, p) => {
      const a = lerp(-0.35, PI + 0.35, u), R = (R0 - k * 0.55) * B.m, tip = plume ? abs(sin(u * PI * 5)) * 0.7 + 0.3 : sin(u * PI) ** (kind === 'fang' ? 2.4 : 1), lift = tip * v * v * tipUp * (1 - k * 0.34);
      p[0] = cos(a) * R * (0.5 + 0.55 * v); p[1] = 3.6 - k * 2.3 - v * v * (6.4 + k * 0.6) + lift - (plume ? tip * v * v * 3.4 : 0); p[2] = z * (sin(a) * R * (0.35 + 0.85 * v) + tip * v * tipOut * (1 - k * 0.24));
    }, { F, color: k % 2 ? mix(C.guard, C.trim, 0.3) : C.guard, mat: MAT.metal, tint: (u, v) => (v > 0.86 || u < 0.05 || u > 0.95 ? rgb(C.gold) : null) });
    if (kind === 'beast') { // 獸首：眉骨、鼻、獠牙
      const H = turn(F, [0.6, 1.4, z * 5.4 * B.m], 0, z > 0 ? -PI / 2 : PI / 2);
      clay.ball(H, [1.4, 0, 0], [2.8, 2.4, 2.8], { color: C.gold, mat: MAT.metal, seg: 14 }); clay.ball(H, [3.8, -0.9, 0], [1.7, 1.2, 1.5], { color: C.gold, mat: MAT.metal, seg: 10 });
      for (const y of [1, -1]) { clay.ball(H, [3, 1.1, y * 1.2], [0.6, 0.5, 0.7], { color: '#c83a1c', mat: MAT.glow, seg: 8 }); clay.tube([spot(H, 4, -1.6, y), spot(H, 4.8, -3, y * 1.1), spot(H, 4.4, -4.2, y)], (v) => 0.45 * (1 - v) + 0.05, { color: '#efe6d0', mat: MAT.metal, seg: 6 }); clay.tube([spot(H, 0.4, 2, y * 1.8), spot(H, -1, 4, y * 2.8), spot(H, -0.6, 6, y * 2.6)], (v) => 0.8 * (1 - v) + 0.05, { color: C.gold, mat: MAT.metal, seg: 7 }); }
    }
  }
}
// 雲肩：繞頸垂到肩下的花瓣形披領，金邊，兩層
function cloud(clay, on, C, silk, trim, seed) {
  for (const [k, col] of [[0, mix(silk, trim, 0.16)], [1, mix(trim, silk, 0.3)]]) clay.sheet(64, 9, (u, v, p) => {
    const g = 0.5, th = g + u * (TAU - g * 2), petal = abs(sin(th * 3.5 + 0.4)) ** 0.6, s = lerp(36.8, 26.5 + k * 3.6, v) - petal * v * v * 3.2 * (1 - k * 0.3), sd = sin(th) * sin(th);
    on(min(38, s), th, 1.3 + (1 - k) * -0.3 + k * 0.7 + v * (1 + 5.6 * sd * (1 - 0.3 * v)), p); p[1] += v * sd * 1.4;
  }, { color: col, mat: MAT.cloth, pat: k ? 0 : PAT.brocade, uv: (u, v, a) => { a[0] = u * 3; a[1] = 1.2 + v * 0.6; }, ao: (u, v) => 0.86 + 0.14 * v, tint: (u, v) => (v > 0.88 || u < 0.012 || u > 0.988 ? rgb(C.gold) : null) });
}
// 袈裟：斜披一幅，金線田格，肩上一枚環扣
function kasaya(clay, on, C, near, trim, seed) {
  const col = mix('#8f2a1c', trim, 0.25);
  clay.sheet(18, 34, (u, v, p) => { const s = lerp(37, -16, v), th = near * lerp(1.9, -1.35, v ** 0.9) + (u - 0.5) * lerp(0.9, 1.5, v), f = sin(u * 15 + seed) * 0.35 * v; if (s > 0) on(min(38, s + (u - 0.5) * 5), th, 1.8 + f, p); else { on(0, th, 1.9 - s * 0.2 + f, p); p[1] += s + (u - 0.5) * 3; } }, { color: col, mat: MAT.cloth, tint: (u, v) => (u < 0.06 || u > 0.94 || abs((v * 9) % 1 - 0.5) > 0.46 || abs((u * 3) % 1 - 0.5) > 0.46 ? rgb(C.gold) : null) });
  clay.ball(frame(on(31, near * 1.2, 2.6, [0, 0, 0]).slice()), [0, 0, 0], [0.9, 2.2, 2.2], { color: C.gold, mat: MAT.metal, seg: 14 });
}
function armor(clay, J, on, C, B) {
  const M = { color: C.plate, mat: MAT.metal };
  clay.sheet(36, 12, (u, v, p) => on(lerp(33, 12, v), u * TAU, 1.5 + 0.7 * sin(v * PI), p), { ...M, wrap: true, pat: PAT.scale, uv: (u, v, q) => { q[0] = u; q[1] = v; } });
  for (const z of [0.42, -0.42]) clay.ball(frame(on(27, z, 1.8, [0, 0, 0]).slice()), [0, 0, 0], [1.2, 3.8, 3.8], { color: C.gold, mat: MAT.metal, seg: 14 });
  for (const [S, E, z] of [[J.S1, J.E1, 1], [J.S0, J.E0, -1]]) for (let k = 0; k < 3; k++) { const c = mixv(S, E, k * 0.17), F = frame(add(c, [0, 1.6 - k, z * 1.6]), [1, 0, 0]); clay.sheet(12, 6, (u, v, p) => { const a = lerp(-0.2, PI + 0.2, u), b = v * PI * 0.55; p[0] = cos(a) * (6.2 - k * 0.4) * B.m * sin(b + 0.25); p[1] = cos(b) * 5 - k * 2.4; p[2] = z * sin(a) * (6.2 - k * 0.3) * B.m * sin(b + 0.25) + z; }, { ...M, F, tint: (u, v) => (v > 0.84 ? rgb(C.gold) : null) }); }
  for (const th of [0.1, 0.85, -0.7, 1.7, -1.6]) clay.sheet(5, 7, (u, v, p) => { const s = 7 - v * 22, a = th + (u - 0.5) * 0.62; if (s > 0) on(s, a, 1.7, p); else { on(0, a, 1.7 - s * 0.16, p); p[1] += s; } }, { ...M, pat: PAT.scale, uv: (u, v, q) => { q[0] = u * 0.24; q[1] = v * 0.8; } });
}

// 袖：肩、肘、腕一路捏下來；寬袖的布順著重力往下墜
function arm(clay, S, E, W, fit, C, B, { t, far, seed }) {
  const puff = !!fit.coat && !fit.armor, tight = fit.short || fit.armor || puff, m = B.m, empty = far && fit.onearm;
  const color = !far && fit.kirin ? '#b8321f' : C.silk, ao = far ? 0.72 : 1;
  if (empty) { const w = sin(t * 0.0024) * 3; E = add(S, [-5 + w * 0.4, -12, -2]); W = add(S, [-11 + w, -23, -1]); }
  const path = [add(S, [0, 2.4, S[2] > 0 ? -6 : 6]), add(S, [0, 0.4, S[2] > 0 ? -1.4 : 1.4]), mixv(S, E, 0.55), E, mixv(E, W, 0.6), W], n = 30;
  const wide = tight ? 0 : empty ? 0.35 : 1, down = [0, -1, 0];
  const rad = (v) => (tight ? lerp(3, puff ? 5 : 4.6, smooth(0.02, 0.25, v)) - (puff ? -1.3 * smooth(0.3, 0.56, v) + 3.9 * smooth(0.6, 0.72, v) : 1.7 * smooth(0.3, 0.92, v)) : lerp(2.6, 4.2, smooth(0.02, 0.32, v)) + smooth(0.52, 1, v) * 1.6) * m;
  const pts = path, cl = clay, F = [];
  { let side = [0, 0, 1]; const P = curveOf(pts, n); for (let i = 0; i <= n; i++) { const d = norm(sub(P[min(n, i + 1)], P[max(0, i - 1)])); side = norm(sub(side, [d[0] * dot(side, d), d[1] * dot(side, d), d[2] * dot(side, d)])); F.push([P[i], side, cross(d, side), d]); } }
  const ring = (u, v, p, shrink = 0, back = 0) => {
    const i = Math.round(v * n), [c, s, w, d] = F[i], a = u * TAU, crease = 0.11 * (1 - 2 * Math.sqrt(abs(sin(v * 17 + a + seed)))) * smooth(0.18, 0.4, v) * smooth(0.98, 0.6, v) + 0.07 * (1 - 2 * Math.sqrt(abs(sin(a * 2.5 + v * 5 + seed)))) * smooth(0.45, 0.8, v);
    const r = max(0.4, rad(v) * (1 + crease) - shrink), x = cos(a), y = sin(a), nx = s[0] * x + w[0] * y, ny = s[1] * x + w[1] * y, nz = s[2] * x + w[2] * y, g = max(0, -ny), sag = wide * smooth(0.42, 1, v) * (fit.role === 'child' ? 8 : 15) * g * (0.7 + 0.3 * g) * (1 + 0.08 * sin(t * 0.002 + v * 4));
    p[0] = c[0] + nx * r + down[0] * sag - d[0] * (back + sag * 0.22); p[1] = c[1] + ny * r - sag - d[1] * back; p[2] = c[2] + nz * r - d[2] * back;
  };
  cl.sheet(28, n, (u, v, p) => ring(u, v, p), { mat: !far && fit.kirin ? MAT.metal : MAT.cloth, pat: !far && fit.kirin ? PAT.scale : C.rich ? PAT.brocade : fit.patch ? PAT.linen : 0, color, wrap: true, uv: (u, v, q) => { q[0] = u; q[1] = v * 1.2; }, ao: (u, v) => ao * (0.68 + 0.32 * smooth(0, 0.3, v)), tint: tight ? null : (u, v) => (v > 0.95 ? rgb(C.trim) : C.dye && v > 0.55 ? mixv(rgb(color), rgb(C.dye), smooth(0.55, 0.95, v) * 0.85) : null) });
  if (!tight) { cl.sheet(20, 4, (u, v, p) => ring(u, 1, p, v * 3.4, v * 6), { mat: MAT.cloth, color: mix(C.shirt, '#1a1a20', 0.45), wrap: true, ao: (u, v) => 0.7 - v * 0.5 }); cl.tube([mixv(E, W, 0.72), W], () => 2.9 * m, { mat: MAT.cloth, color: C.shirt, seg: 10, rows: 4, ao: 0.75 }); }
  else cl.tube([mixv(E, W, 0.34), mixv(E, W, 0.96)], (v) => (4.1 - v * 0.9) * m, { mat: fit.armor ? MAT.metal : MAT.wood, color: fit.armor ? C.plate : puff ? '#15171e' : mix(C.belt, '#000000', 0.2), seg: 12, rows: 8, ao: (u, v) => 0.75 + 0.25 * abs(sin(v * 9)) });
  if (puff) for (const q of [0.4, 0.92]) cl.tube([mixv(E, W, q), mixv(E, W, q + 0.07)], () => (q < 0.5 ? 4.3 : 3.5) * m, { mat: MAT.metal, color: C.gold, seg: 12, rows: 3 });
  if (empty) return;
  if (!far && fit.gesture) { swordHand(cl, W, fit.gesture, C, m); return; }
  hand(cl, W, norm(sub(W, E)), C.skin, m * (fit.role === 'child' ? 0.9 : 1), far);
}

// 劍指：食中二指併攏豎起，其餘收攏
function swordHand(clay, W, up, C, m) {
  const F = frame(add(W, up, 1.6), up, [0.6, 0, 0.8]), S = { color: C.skin, mat: MAT.skin };
  S.ao = 0.86; clay.ball(F, [1.8, 0, 0], [3 * m, 2.2 * m, 1.6 * m], { ...S, seg: 12 }); clay.tube([spot(F, -1.6, 0, 0), spot(F, 1.6, 0, 0)], () => 2.3 * m, { color: '#15171e', mat: MAT.wood, seg: 12, rows: 3 });
  for (const y of [1.05, -0.05]) clay.tube([spot(F, 3.6, y, 0), spot(F, 6.6, y * 0.9, 0.1), spot(F, 9.6, y * 0.6, 0.2)], (v) => (0.74 - v * 0.2) * m, { ...S, seg: 8, rows: 8 });
  for (const y of [-1.1, -1.95]) clay.tube([spot(F, 3.4, y, 0.2), spot(F, 4.8, y, 1.5), spot(F, 3, y * 0.9, 2.5), spot(F, 1.8, y * 0.8, 2)], () => 0.66 * m, { ...S, seg: 7, rows: 8 });
  clay.tube([spot(F, 0.8, 1.6, 1.2), spot(F, 2.6, 0.8, 2.6), spot(F, 2.8, -0.9, 2.9)], () => 0.74 * m, { ...S, seg: 7, rows: 7 });
}
function hand(clay, W, d, skin, m, far) {
  const F = frame(add(W, d, 1.4), d, [0, 1, 0.2]), S = { color: skin, mat: MAT.skin, ao: far ? 0.8 : 1 };
  clay.ball(F, [1.4, 0, 0], [2.7 * m, 2.1 * m, 1.5 * m], { ...S, seg: 10 });
  for (let i = 0; i < 4; i++) clay.tube([spot(F, 3, 1.5 - i, 0.3), spot(F, 4.9, 1.3 - i * 0.95, 0.9), spot(F, 4.6, 1.1 - i * 0.9, 2.1)], () => 0.62 * m, { ...S, seg: 6, rows: 5 });
  clay.tube([spot(F, 0.8, 1.4, 1), spot(F, 2.4, 2.2, 1.9), spot(F, 4, 1.6, 2.2)], () => 0.72 * m, { ...S, seg: 6, rows: 5 });
}

// 頭：顱、眉骨、眼窩、鼻樑、顴骨、唇、下巴
const G = (x, w) => Math.exp(-(x * x) / (w * w));
const heads = new Map();
export function headShape(fem, k, old) {
  const key = `${fem ? 1 : 0}${k}${old ? 1 : 0}`;
  if (!heads.has(key)) heads.set(key, remember(carve(fem, k, old)));
  return heads.get(key);
}
// 頭是不動的，算過的點就記住
const remember = (fn) => { const m = new Map(); return (az, y, out) => { const q = Math.round((az + 8) * 2048) * 8192 + Math.round((y + 1) * 2048); let p = m.get(q); if (!p) { if (m.size > 9000) m.clear(); p = fn(az, y, [0, 0, 0]).slice(); m.set(q, p); } out[0] = p[0]; out[1] = p[1]; out[2] = p[2]; return out; }; };
function carve(fem, k, old) {
  // 孩童：頭圓、頰豐、下巴短
  const kid = k > 1.2, wd = (kid ? 4.75 : fem ? 4.2 : 4.5) * k, ht = (kid ? 5.7 : 6.45) * k, dp = 5.5 * k;
  return (az, y, out) => { // az：0 為正面；y：-1 下巴到 1 頭頂
    const r = Math.sqrt(max(0, 1 - y * y)) ** (y > 0 ? 0.88 : 0.74), ca = cos(az), sa = sin(az), front = max(0, ca), low = smooth(-0.02, -1, y), a = abs(az);
    let w = wd * (1 - low * (kid ? 0.24 : fem ? 0.5 : 0.42)), d = dp * (ca > 0 ? 1 - low * 0.06 : 1.02 + 0.1 * smooth(-0.3, 0.6, y) - low * 0.46), x = ca * d * r, z = sa * w * r;
    if (y < -0.4 && ca > 0) x += front * (fem ? 1.1 : 1.35) * k * smooth(-0.4, -0.95, y);
    x += k * front * (1.42 * G(az, 0.125) * smooth(0.24, -0.2, y) * smooth(-0.32, -0.23, y) + 0.4 * G(az, 0.12) * smooth(0.44, 0.1, y) * smooth(-0.1, 0.1, y) + (fem ? 0.12 : 0.26) * G(a - 0.38, 0.32) * G(y - 0.25, 0.12) - 0.36 * G(a - 0.42, 0.24) * G(y - 0.05, 0.12) + 0.22 * G(a - 0.72, 0.34) * G(y + 0.16, 0.2) + 0.32 * G(az, 0.22) * G(y + 0.47, 0.07) - 0.14 * G(az, 0.28) * G(y + 0.6, 0.06) + 0.26 * G(az, 0.2) * G(y + 0.82, 0.1) - (old ? 0.4 : 0) * G(a - 0.72, 0.24) * G(y + 0.42, 0.16));
    out[0] = x + 0.5 * k; out[1] = y * ht * (y < 0 ? 0.93 : 1); out[2] = z; return out;
  };
}
export function head(clay, J, fit, C, o) {
  const F = J.HF, k = J.B.k, fem = J.fem, H = headShape(fem, k, fit.white), nk = [J.neck[0] - 0.4, J.neck[1] - 3, 0];
  clay.tube([nk, mixv(nk, F.o, 0.5), add(F.o, [-0.6, -2.4 * k, 0])], (v) => lerp(3.2, fem ? 1.72 : 2.2, smooth(0, 0.5, v)) * J.B.m ** 0.5, { color: C.skin, mat: MAT.skin, seg: 12, rows: 6, ao: (u, v) => 0.86 - 0.72 * smooth(0.3, 0.72, v) });
  const E = (p) => { const d = sub(p, F.o), x = dot(d, F.x) - 0.4, y = dot(d, F.y), z = dot(d, F.z), n = norm(dirOf(F, x / 40 + 0.03, y / 56, z / 23)); return [n[0], n[1], n[2], 0.72]; };
  clay.sheet(44, 34, (u, v, p) => { const az = (u - 0.5) * TAU, e = az * (0.55 + 0.45 * abs(az) / PI); H(e, cos(v * PI), p); }, { F, wrap: true, color: C.skin, mat: MAT.face, soft: E, uv: (u, v, q) => { const az = (u - 0.5) * TAU, e = az * (0.55 + 0.45 * abs(az) / PI); q[0] = abs(e) < 1.5 ? sin(e) * 1.02 : 9; q[1] = cos(v * PI); }, ao: (u, v) => 1 - 0.3 * smooth(0.86, 1, v) });
  for (const z of [1, -1]) clay.ball(turn(F, [-0.4 * k, 0, z * (fem ? 4.05 : 4.35) * k], 0.2, z * 0.4), [0, 0, 0], [0.95 * k, 1.6 * k, 0.5 * k], { color: C.skin, mat: MAT.skin, seg: 8, ao: 0.85 });
  return H;
}
// 髮殼：依髮際線包住頭顱
export function scalp(clay, J, C, H, { line = 0.56, puff = 0.55, back = -0.62 } = {}) {
  const k = J.B.k;
  clay.sheet(36, 12, (u, v, p) => { const az = (u - 0.5) * TAU, a = abs(az), lim = a < 1.05 ? line - 0.1 * G(az, 0.16) : a < 1.5 ? lerp(line, -0.06, smooth(1.05, 1.45, a)) : lerp(-0.06, back, smooth(1.5, 2.1, a)), y = cos(v * Math.acos(lim)); H(az, y, p); const g = 1 + (puff * 0.13) * smooth(0, 0.25, 1 - v + 0.06); p[0] = p[0] * g - 0.1; p[1] = p[1] * (1 + puff * 0.07) + 0.15 * k; p[2] *= g; }, { F: J.HF, wrap: true, color: C.hair, mat: MAT.hair, uv: (u, v, q) => { q[0] = u * 1.6; q[1] = v; }, ao: (u, v) => 0.75 + 0.25 * (1 - v) });
}
