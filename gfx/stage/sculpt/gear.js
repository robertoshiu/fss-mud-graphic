// 立體的髮式、冠帽、鬍鬚，以及背上、腰間、手上的東西。名稱與 regalia.js（平面版）一一對應。
import { add, cross, dirOf, dot, frame, MAT, mixv, norm, PAT, rgb, smooth, spot, sub, turn } from './mesh.js';
import { mix } from '../util.js';

const { sin, cos, PI, max, min, abs } = Math, TAU = PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const WOOD = '#5c3d24', DARK = '#1c1a20', RED = '#a8301f', PAPER = '#e9dcbc', BAMBOO = '#7c9a52';
const C_GOLD = '#cf9f45';
const metal = (color) => ({ color, mat: MAT.metal }), wood = (color = WOOD) => ({ color, mat: MAT.wood }), cloth = (color, pat = 0) => ({ color, mat: MAT.cloth, pat }), glow = (color) => ({ color, mat: MAT.glow });

// ---------- 髮 ----------
// 一束髮：沿曲線往下收尖，截面扁
const lock = (clay, C, pts, w, d = w * 0.5, up = [0, 0, 1]) => clay.tube(pts, (v) => { const k = (0.1 + 0.9 * smooth(-0.02, 0.24, v)) * (1 - 0.86 * smooth(0.55, 1, v)); return [w * k + 0.1, d * k + 0.1]; }, { color: C.hair, mat: MAT.hair, seg: 10, rows: 16, up, uv: (u, v, q) => { q[0] = u; q[1] = v; } });
// 細絲：收尖得早，髮尾才會散
const wisp = (c, pts, rad, C) => c.tube(pts, rad, { color: C.hair, mat: MAT.hair, seg: 6, rows: 22, uv: (u, v, q) => { q[0] = u * 0.5; q[1] = v; } });
// 迎風長髮：九大股光滑的髮流（每股是一張捲起的薄片）沿同一條 S 形走，外圍散出細絲
function flowing(c, J, C, root, L, t, lift = 0) {
  const spine = [[0, 0], [-0.1, 0.07], [-0.26, 0.1], [-0.44, 0.02], [-0.62, -0.08], [-0.8, -0.08], [-0.98, 0.02], [-1.12, 0.14]];
  const path = (dy, dz, len, ph, spread, curl) => spine.map(([x, y], i) => { const v = i / 7, s = sin(v * 5 + ph + t * 0.0014) * 0.045 * v; return [root[0] + x * len, root[1] + (y + s + lift * v) * len + dy * (0.5 + v * spread) + curl * v * v * v * len, root[2] + dz * (0.6 + v * spread) + cos(v * 4 + ph) * 3 * v]; });
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7, dy = cos(a) * 1.7, dz = sin(a) * 1.9, len = L * (1.12 - (i % 4) * 0.15), pts = path(dy, dz, len, i * 0.35, 2.3 + (i % 3) * 0.7, ((i % 5) - 2) * 0.075), wide = 3.1 - (i % 3) * 0.5;
    c.tube(pts, (v) => { const w = wide * (0.3 + 0.7 * smooth(0, 0.16, v)) * (1 + 0.35 * sin(v * PI)) * (1 - smooth(0.3, 1, v) ** 1.25 * 0.985); return [w * 0.34 + 0.03, w + 0.03]; }, { color: C.hair, mat: MAT.hair, seg: 12, rows: 44, up: [0, 0.2, 1], uv: (u, v, q) => { q[0] = u * 1.1 + i * 0.3; q[1] = v; }, ao: (u, v) => 0.72 + 0.28 * sin(u * PI) });
  }
  for (let i = 0; i < 26; i++) { const f = (i * 0.618) % 1, a = i * 2.4, len = L * (0.55 + f * 0.72); wisp(c, path(cos(a) * 2.6, sin(a) * 2.4, len, i * 0.21, 3 + f * 3.4, (f - 0.5) * 0.42), (v) => 0.34 * (0.4 + 0.6 * smooth(0, 0.1, v)) * (1 - 0.9 * smooth(0.3, 1, v)) * 0.62 + 0.03, C); }
}
// 披在背後的長髮：一整片帶稜的髮幕
function mantle(clay, J, C, o, { len = 30, wide = 7.4, blow = 0, seed = 0 } = {}) {
  if (J.wind > 0.5) { flowing(clay, J, C, spot(J.HF, -4.4 * J.B.k, 1.5 * J.B.k, 0), 30 + len * 1.5, o.t, -0.12); return; }
  const F = J.HF, k = J.B.k, t = o.t, top = spot(F, -2.6 * k, 5.4 * k, 0), sway = sin(t * 0.0018 + seed) * 1.4 + J.step * 5;
  const y1 = top[1] - len, x1 = min(top[0] - 3, J.chest[0] - 9.5) - blow * 0.8 - sway;
  clay.sheet(28, 16, (u, v, p) => {
    const a = (u - 0.5) * PI * 1.1, w = (4.5 * k * smooth(-0.04, 0.16, v) + (wide - 4.4) * smooth(0, 0.5, v)) * (1 - 0.35 * smooth(0.7, 1, v)), rib = 0.5 * abs(sin(a * 6 + seed)) * smooth(0, 0.3, v), e = smooth(0, 0.55, v);
    p[0] = lerp(top[0], x1, e) - cos(a) * (3.4 * smooth(-0.02, 0.14, v) + rib) - blow * v * v * 8 - J.wind * v * v * 34 + sin(v * 5 + t * 0.0018) * J.wind * 5 * v; p[1] = lerp(top[1], y1 + blow * 5 + J.wind * 22, v) + sin(v * 6 + t * 0.002 + a) * J.wind * 4 * v + cos(a * 5 + seed) * 1.7 * smooth(0.8, 1, v); p[2] = sin(a) * w + sin(t * 0.0021 + v * 3) * v * 0.9;
  }, { color: C.hair, mat: MAT.hair, uv: (u, v, q) => { q[0] = u * 1.2; q[1] = v * 1.6; }, ao: (u, v) => 0.7 + 0.3 * sin(u * PI) });
}
// 鬢髮：自中分線往兩側掠過太陽穴，一股主髮帶幾縷細絲，垂到胸前
const sides = (clay, J, C, len = 13, o = {}) => {
  const k = J.B.k, t = o.t || 0;
  for (const z of [1, -1]) for (const [w, dx, dz, L, st] of [[0.62, 0, 0, 1, 0], [0.24, 0.7, 0.3, 0.74, 1.4], [0.2, -0.7, 0.5, 1.12, 2.6]]) {
    const s = sin(t * 0.0019 + z + st) * 0.7, tip = add(spot(J.HF, (2.2 + dx * 0.6) * k, -6.5 * k, z * (4.9 + dz) * k), [s - J.step * 3 - J.wind * 24 * L, -len * L * (1 - J.wind * 0.55), z * (0.6 + J.wind * 3)]);
    lock(clay, C, [spot(J.HF, (3.6 + dx * 0.3) * k, 5.4 * k, z * 0.9 * k), spot(J.HF, (4.5 + dx * 0.4) * k, 3.5 * k, z * (3.2 + dz * 0.4) * k), spot(J.HF, (3.5 + dx * 0.6) * k, -0.6 * k, z * (4.6 + dz) * k), spot(J.HF, (2.9 + dx) * k, -5 * k, z * (4.5 + dz) * k), mixv(spot(J.HF, 2.6 * k, -6 * k, z * 4.9 * k), tip, 0.5), tip], w, w * 0.5);
  }
};
const bun = (clay, J, C, x = -2.6, y = 7.8, s = 2.6, z = 0) => { const k = J.B.k; clay.ball(J.HF, [x * k, y * k, z * k], [s * k, s * 1.1 * k, s * k], { color: C.hair, mat: MAT.hair, seg: 14 }); };
const tie = (clay, J, color, x = -2.6, y = 5.9) => { const k = J.B.k; clay.lathe(turn(J.HF, [x * k, y * k, 0]), [[1.9, 0], [2.4, 0.3], [2.3, 1.3], [1.8, 1.6]].map(([a, b]) => [a * k, b * k]), metal(color)); };
const pin = (clay, J, color, y = 7.6, L = 5.4) => { const k = J.B.k; clay.tube([spot(J.HF, -2.6 * k, y * k, L * k), spot(J.HF, -2.6 * k, (y - 0.3) * k, -L * k)], () => 0.3, metal(color)); clay.ball(J.HF, [-2.6 * k, y * k, L * k], [0.8, 0.8, 0.8], { ...metal('#7fc4a8'), seg: 8 }); };
// 繞頭一圈的帶子（髮帶、冠沿）
const band = (clay, J, H, y0, y1, off, o) => clay.sheet(36, 3, (u, v, p) => { const az = (u - 0.5) * TAU; H(az, lerp(y0, y1, v) - 0.16 * smooth(1, 2.6, abs(az)), p); const g = 1 + off / 5; p[0] *= g; p[2] *= g; }, { F: J.HF, wrap: true, ...o });
// 冠片：平面圖形立在頭頂前方
const crest = (clay, J, pts, o, x = 3.2, pitch = -0.15, depth = 0.7) => { const k = J.B.k, F = turn(J.HF, [x * k, 0, 0], pitch); clay.slab({ o: F.o, x: F.z, y: F.y, z: F.x }, pts.map(([a, b]) => [a * k, b * k]), depth, { dome: 0.5, ...o }); };
const cap = (clay, J, H, y, off, o, prof) => clay.sheet(30, 8, (u, v, p) => { const az = (u - 0.5) * TAU, yy = cos(v * Math.acos(typeof y === 'function' ? y(az) : y)); H(az, yy, p); const g = 1 + off / 5; p[0] = p[0] * g; p[1] = p[1] * (1 + off / 9) + (prof ? prof(v, az) : 0); p[2] *= g; }, { F: J.HF, wrap: true, ...o });

const HAT = {
  none(c, J) { bun(c, J, arguments[2]); },
  knot(c, J, C, H, f, o) { bun(c, J, C); tie(c, J, C.gold); if (f.role === 'hero' || f.h % 3 === 0) mantle(c, J, C, o, { len: 19, wide: 6 }); sides(c, J, C, 9, o); },
  band(c, J, C, H, f, o) { bun(c, J, C); band(c, J, H, 0.6, 0.42, 0.75, cloth(f.trim, PAT.border)); for (const z of [0.6, -0.6]) c.strip([spot(J.HF, -5.6, 2.4, z), spot(J.HF, -9, -1, z * 2), add(spot(J.HF, -10, -9, z * 2), [sin(o.t * 0.002 + z) * 1.5, 0, 0])], 0.75, [0.2, 0, 1], cloth(f.trim)); mantle(c, J, C, o, { len: 15, wide: 6 }); },
  // 高馬尾：一大把髮束順著風勢甩成 S 形，髮尾散開
  tail(c, J, C, H, f, o) {
    const k = J.B.k, W = J.wind, t = o.t, root = spot(J.HF, -4.6 * k, 8.6 * k, 0), n = c.q < 0.75 ? 14 : c.q < 1 ? 30 : J.wind > 0.5 ? 78 : 40, L = (f.hairLong || 1) * (34 + W * 40);
    c.lathe(turn(J.HF, [-3.4 * k, 6 * k, 0], 0.7), [[1.9, 0], [2.4, 0.5], [2.1, 1.6], [2.5, 2.6], [1.7, 3.2]].map(([a, b]) => [a * k, b * k]), metal(C.gold));
    crest(c, J, [[-2.2, 7], [-3.4, 11], [-1.4, 9.4], [0, 14], [1.4, 9.4], [3.4, 11], [2.2, 7]], metal(C.gold), -1.4, 0.3);
    if (W > 0.5) { flowing(c, J, C, root, L, t); sides(c, J, C, 13, o); return; }
    for (let i = 0; i < n; i++) {
      const lk = i % 7, a = i * 2.4, r = Math.sqrt(i / n), y = cos(a) * r, z = sin(a) * r, far = (i * 0.618) % 1, len = L * (0.6 + far * 0.6), ph = t * 0.0015 + lk * 0.42, pts = [spot(J.HF, -3.6 * k, 7.6 * k + y * 1.2, z * 1.2)];
      for (let q = 1; q <= 6; q++) { const v = q / 6, fan = 1.6 + v * 1.8, drop = (1 - W * 0.74) * v * v * len * 0.95, back = v * len * (0.22 + W * 0.9) * (1 - 0.2 * v * (1 - W)); pts.push([root[0] - 2.4 - back + y * 0.3 * fan, root[1] + 3 * sin(Math.min(1, v * 3) * PI * 0.5) - drop + sin(v * 5.2 + ph - 0.5) * W * (2 + v * 8) + y * fan, root[2] + z * fan + sin(v * 3.4 + ph) * (1 + W * 5) * v]); }
      wisp(c, pts, (v) => { const w = (n > 20 ? 1.6 : 2.1) * (0.25 + 0.75 * smooth(0, 0.14, v)) * (1 - 0.94 * smooth(0.24, 1, v)) + 0.07; return [w, w * 0.6]; }, C);
    }
    sides(c, J, C, 13, o);
  },
  long(c, J, C, H, f, o) { band(c, J, H, 0.6, 0.5, 0.7, metal(C.gold)); mantle(c, J, C, o, { len: 38, wide: 8.4, blow: f.windhair ? 1.6 : 0 }); sides(c, J, C, 20, o); bun(c, J, C, -3, 6.6, 2); if (f.windhair) for (let i = 0; i < 5; i++) lock(c, C, [spot(J.HF, -3, 5 - i * 2, 2 - i), spot(J.HF, -11, 4 - i * 2.4, 3 - i * 1.4), add(spot(J.HF, -19 - i * 1.4, 5 - i * 3.6, 3 - i * 1.4), [0, sin(o.t * 0.004 + i) * 2, 0]), add(spot(J.HF, -27 - i * 1.6, 2 - i * 4.4, 2 - i), [0, sin(o.t * 0.004 + i) * 3.4, 0])], 1.9, 1.2); },
  loose(c, J, C, H, f, o) { mantle(c, J, C, o, { len: 26, wide: 8.8, seed: 2 }); for (const [x, y, z, L] of [[4.4, 4.6, 3.4, 15], [4.6, 4.6, -3.4, 14], [2, 4, 4.9, 19], [2, 4, -4.9, 18], [-0.6, 4, 5.4, 22], [-0.6, 4, -5.4, 22]]) lock(c, C, [spot(J.HF, x * 0.5, y + 1.6, z * 0.6), spot(J.HF, x + 0.6, y - 3, z * 1.12), spot(J.HF, x + 0.2, y - 9, z * 1.24), spot(J.HF, x - 0.6 + sin(z + L), y - L, z * 1.3)], 1.5, 0.9); },
  // 狂髮：一縷縷從額際往後翻，尾端垂落，不是硬刺
  mane(c, J, C, H, f, o) {
    const k = J.B.k;
    for (let i = 0; i < 40; i++) {
      const row = i % 3, s = i % 2 ? 1 : -1, a = s * (PI * 0.37 + ((i * 0.618) % 1) * PI * 0.6), e = [0.25, 0.7, 1.15][row], R = 4.5 * k, out = 1.22 + (i * 5 % 4) * 0.07, L = (9 + (i * 7 % 9)) * k, w = sin(o.t * 0.002 + i) * 0.6;
      const at = (r, y, lift) => spot(J.HF, cos(a) * r - 0.5, y, sin(a) * r * 0.98 + s * lift);
      lock(c, C, [spot(J.HF, cos(a) * cos(e) * R * 0.9, sin(e) * R * 1.3 + 0.8 * k, sin(a) * cos(e) * R * 0.9), at(R * out * 0.98, 2.6 * k + row * 0.7, 0), at(R * out * 1.08, -3 * k, 0.4), at(R * out * 1.16 + w * 0.4, -L * 0.75, 0.5), at(R * out * (1.26 + (i % 3) * 0.08) + w, -L * 1.05, 0.9)], 1.35, 0.8);
    }
    mantle(c, J, C, o, { len: 24, wide: 9.4, seed: 4 }); sides(c, J, C, 11, o);
  },
  futou(c, J, C, H, f, o) { const col = mix(f.silk, '#14151b', 0.74), F = turn(J.HF, [-0.8, 3.4, 0], 0.06); cap(c, J, H, 0.42, 0.95, cloth(col)); c.sheet(24, 8, (u, v, p) => { const a = u * TAU, sq = 1 / max(abs(cos(a)), abs(sin(a))) ** 0.55, r = lerp(4.7, 3.9, v) * (v > 0.96 ? 0.2 : 1) * sq * 0.92; p[0] = cos(a) * r; p[1] = v * 7.6 + (cos(a) < 0 ? v * 1.8 : 0); p[2] = sin(a) * r * 0.86; }, { F, wrap: true, ...cloth(col) }); band(c, J, H, 0.6, 0.42, 1.2, cloth(f.trim, PAT.border)); for (const z of [1.4, -1.4]) c.strip([spot(J.HF, -5, 4, z), spot(J.HF, -8.4, 0, z * 1.6), add(spot(J.HF, -9, -15, z * 1.6), [sin(o.t * 0.002 + z) * 1.4 - J.step * 5, 0, 0])], 1.1, [0.15, 0, 1], cloth(col)); c.ball(J.HF, [5.6, 4.6, 0], [0.6, 1, 1.1], metal('#7fc4a8')); },
  jade(c, J, C, H, f, o) { bun(c, J, C, -1.6, 8, 2.4); const k = J.B.k; crest(c, J, [[-3.4, 5.6], [-3.6, 8.6], [-2, 8], [-1.6, 11.4], [0, 9.4], [1.6, 11.4], [2, 8], [3.6, 8.6], [3.4, 5.6]], metal(C.gold), 0.6, 0.02); c.lathe(turn(J.HF, [-1.6 * k, 5.6 * k, 0]), [[2.9, 0], [3.2, 0.6], [3, 2], [2.7, 2.2]].map(([a, b]) => [a * k, b * k]), metal(C.gold)); c.ball(J.HF, [1.9 * k, 7.4 * k, 0], [0.7, 1.1, 0.8], metal('#6fb59a')); pin(c, J, C.gold, 7.6, 5.6); mantle(c, J, C, o, { len: 22, wide: 6.4 }); sides(c, J, C, 10, o); },
  dragon(c, J, C, H, f, o) { bun(c, J, C, -2, 8, 2.6); crest(c, J, [[-5.6, 4.4], [-6.6, 9], [-4.4, 8], [-4.2, 12.6], [-2, 10], [0, 16], [2, 10], [4.2, 12.6], [4.4, 8], [6.6, 9], [5.6, 4.4]], metal(C.gold), 3, 0.16); band(c, J, H, 0.72, 0.5, 1, metal(C.gold)); c.ball(J.HF, [5.9, 5.6, 0], [0.9, 1.4, 1.2], metal(RED)); for (const z of [1, -1]) lock(c, { hair: C.gold }, [spot(J.HF, 0, 6, z * 5), spot(J.HF, -1, 8.6, z * 8), spot(J.HF, -2, 14, z * 8.6)], 0.8, 0.8); mantle(c, J, C, o, { len: 20, wide: 6.6 }); },
  phoenix(c, J, C, H, f, o) { bun(c, J, C, -2.6, 8.4, 3.2); band(c, J, H, 0.7, 0.54, 0.95, metal(C.gold)); for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.42, q = (r) => spot(J.HF, -1.6 - r * 0.12, 6.4 + cos(a) * r, sin(a) * r); lock(c, { hair: C.gold }, [q(0), q(6), q(12 - abs(i - 3) * 1.2)], 0.9, 0.5); const e = q(12.4 - abs(i - 3) * 1.2); c.ball(frame(e), [0, 0, 0], [0.8, 0.8, 0.8], { ...metal(i % 2 ? RED : '#6fb5c4'), seg: 8 }); } for (const z of [1, -1]) for (let i = 0; i < 4; i++) c.ball(J.HF, [3.6, 2.6 - i * 1.7, z * 5.4], [0.42, 0.5, 0.42], { ...metal(C.gold), seg: 6 }); mantle(c, J, C, o, { len: 34, wide: 7.6 }); sides(c, J, C, 16, o); },
  lotus(c, J, C, H, f, o) { bun(c, J, C, -2.4, 7.6, 2.4); for (const [n, r, L, col] of [[8, 1.9, 5.4, '#e9b9c8'], [6, 1.1, 6.6, '#f6dde4']]) for (let i = 0; i < n; i++) { const a = (i / n) * TAU, B = turn(J.HF, [-2.4, 8.6, 0], 0, a), q = [spot(B, r * 0.3, 0, 0), spot(B, r + 1.5, L * 0.5, 0), spot(B, r + 0.5, L, 0)]; c.strip(q, (v) => 1.6 * sin(PI * min(1, 0.12 + v * 0.88)), B.z, { ...cloth(col), rows: 8 }); } mantle(c, J, C, o, { len: 30, wide: 7 }); sides(c, J, C, 15, o); },
  flower(c, J, C, H, f, o) { bun(c, J, C, -3, 8, 3); bun(c, J, C, -1, 10, 2); for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.4 + i * 0.22; c.ball(turn(J.HF, [0.6, 4.2, 3.7], 0, 0.5), [cos(a) * r, sin(a) * r, 0.9 - r * 0.2], [1.15, 1.15, 0.55], { ...cloth(i % 2 ? '#c8202c' : '#8f1420'), seg: 8 }); } c.ball(turn(J.HF, [0.6, 4.2, 3.7], 0, 0.5), [0, 0, 1.3], [0.5, 0.5, 0.4], metal(C.gold)); pin(c, J, C.gold, 8.6, 6); mantle(c, J, C, o, { len: 36, wide: 7.6 }); sides(c, J, C, 18, o); },
  pins(c, J, C, H, f, o) { bun(c, J, C, -2.4, 8.2, 3.2); bun(c, J, C, -4.6, 5, 2.6); for (const z of [2.6, -2.6]) bun(c, J, C, -1.6, 7, 2, z); pin(c, J, C.gold, 8.4, 6.2); for (const z of [1, -1]) for (let i = 0; i < 3; i++) c.ball(J.HF, [-1.4, 6.4 - i * 1.2, z * 5.9], [0.36, 0.5, 0.36], { ...metal(C.gold), seg: 6 }); c.ball(J.HF, [1, 6.6, 3.2], [1, 1, 0.8], { ...cloth('#d8889a'), seg: 8 }); mantle(c, J, C, o, { len: 27, wide: 6.6 }); sides(c, J, C, 13, o); },
  ringlet(c, J, C, H, f, o) { for (const z of [2.6, -2.6]) { bun(c, J, C, -1.4, 7.6, 2.6, z); lock(c, C, [spot(J.HF, -1, 7, z * 1.5), spot(J.HF, -3.4, 2, z * 2.3), add(spot(J.HF, -2.4, -14, z * 2.3), [sin(o.t * 0.002 + z), 0, 0])], 1.7, 1.4); } band(c, J, H, 0.7, 0.58, 0.9, metal(C.gold)); mantle(c, J, C, o, { len: 24, wide: 6.4 }); },
  buns(c, J, C) { for (const z of [3.6, -3.6]) { bun(c, J, C, -0.8, 6.2, 2.7, z); c.ball(J.HF, [-0.8 * J.B.k, 5 * J.B.k, z * 0.86 * J.B.k], [1.9, 0.7, 1.9], cloth(RED)); } },
  scarf(c, J, C, H, f, o) { cap(c, J, H, (az) => (abs(az) < 1.3 ? 0.42 : -0.1), 0.75, cloth(mix(f.trim, '#2a2420', 0.25))); for (const z of [0.8, -0.8]) c.strip([spot(J.HF, -5.6, 0, z), spot(J.HF, -9, -2, z * 2), add(spot(J.HF, -10, -10, z * 2.4), [sin(o.t * 0.002 + z), 0, 0])], 1.2, [0.2, 0.2, 1], cloth(mix(f.trim, '#2a2420', 0.25))); },
  turban(c, J, C, H, f) { const col = mix(f.trim, '#e9e2d0', 0.4); for (let i = 0; i < 4; i++) { const y = 3.2 + i * 1.5, r = [5.9, 6.3, 5.6, 3.9][i], F = turn(J.HF, [-0.4, y, 0], 0.16, 0, (i % 2 ? 1 : -1) * 0.12); c.sheet(28, 8, (u, v, p) => { const a = u * TAU, b = v * TAU, R = r - 0.8 + cos(b) * 1.5; p[0] = cos(a) * R; p[1] = sin(b) * 1.2; p[2] = sin(a) * R * 0.86; }, { F, wrap: true, ...cloth(i % 2 ? col : mix(col, '#000000', 0.1)) }); } cap(c, J, H, 0.6, 1, cloth(col)); c.ball(J.HF, [5.9, 5, 0], [0.7, 1.2, 1.1], metal(C.gold)); },
  hood(c, J, C, H, f) { const col = mix(f.silk, '#0c0e14', 0.42); c.sheet(28, 14, (u, v, p) => { const az = lerp(0.95, TAU - 0.95, u), y = lerp(1, -1.5, v); H(az, max(-0.75, min(0.999, y)), p); const g = 1.32 + 0.24 * v; p[0] = p[0] * g + (v < 0.4 ? 1.2 : 0); p[1] = (y < -0.75 ? -0.75 * 6.5 + (y + 0.75) * 8 : p[1] * 1.22); p[2] = p[2] * g; }, { F: J.HF, ...cloth(col), ao: (u, v) => 0.7 + 0.3 * sin(u * PI) }); },
  nun(c, J, C, H, f) { const col = mix(f.silk, '#24262c', 0.45); cap(c, J, H, (az) => (abs(az) < 1.15 ? 0.36 : -0.62), 0.8, cloth(col)); c.sheet(24, 8, (u, v, p) => { const a = lerp(1.2, TAU - 1.2, u); H(a, -0.35, p); p[0] = p[0] * (1.1 + v * 0.5); p[1] = -2 - v * 9; p[2] = p[2] * (1.12 + v * 0.75); }, { F: J.HF, ...cloth(col) }); },
  bald(c, J, C) { for (let i = 0; i < 6; i++) c.ball(J.HF, [2.6 - (i % 3) * 1.4, 6.2 - abs(1 - (i % 3)) * 0.1, i < 3 ? 0.9 : -0.9], [0.32, 0.2, 0.32], { color: '#7a4634', mat: MAT.skin, seg: 6 }); },
  buddha(c, J, C, H, f) { for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.5, B = turn(J.HF, [0, 4.6, 0], 0, a); c.slab({ o: spot(B, 5.4, 0, 0), x: B.z, y: norm(add(B.y, B.x, 0.22)), z: B.x }, [[-1.5, 0], [-1.7, 3.4], [0, 7 - abs(i - 3) * 0.4], [1.7, 3.4], [1.5, 0]], 0.4, { ...metal(i % 2 ? RED : C.gold), dome: 0.5 }); } band(c, J, H, 0.72, 0.52, 0.9, metal(C.gold)); },
  dish(c, J, C) { c.lathe(turn(J.HF, [-0.4, 5.2, 0]), [[4.4, -0.6], [4.6, 0.6], [4, 1.1], [2, 0.2], [0.1, 0]], { color: C.skin, mat: MAT.skin }); for (const z of [1, -1]) c.sheet(12, 6, (u, v, p) => { const a = u * TAU, b = v * TAU, R = 1.7 + cos(b) * 0.3; p[0] = cos(a) * R - 0.4; p[1] = sin(a) * R - 2.6; p[2] = z * 5 + sin(b) * 0.3; }, { F: J.HF, wrap: true, ...metal(C.gold) }); },
  silver(c, J, C, H, f, o) { bun(c, J, C, -2.4, 8, 3); band(c, J, H, 0.74, 0.44, 1, metal(C.steel)); crest(c, J, [[-6, 4], [-9.4, 13], [-4, 8.6], [-1.6, 13.6], [0, 10], [1.6, 13.6], [4, 8.6], [9.4, 13], [6, 4]], metal(C.steel), 2.4, 0.12); for (let i = -4; i <= 4; i++) { const B = turn(J.HF, [0, 2.2, 0], 0, i * 0.26); for (let j = 0; j < 2; j++) c.ball(B, [5.8, 0.6 - j * 1, 0], [0.32, 0.5, 0.32], { ...metal(C.steel), seg: 6 }); } mantle(c, J, C, o, { len: 24, wide: 6.6 }); },
  pearl(c, J, C, H, f, o) { cap(c, J, H, 0.3, 1.1, cloth(mix(f.trim, '#181a20', 0.35), PAT.brocade), (v) => (1 - v) * 1.4); band(c, J, H, 0.5, 0.26, 1.6, { color: '#5a4030', mat: MAT.fur }); c.ball(J.HF, [6.6, 3.4, 0], [1, 1.2, 1.2], metal('#f2f2ee')); c.ball(J.HF, [-0.4, 9.4, 0], [1, 1, 1], cloth(RED)); lock(c, C, [spot(J.HF, -4.6, 0, 0), spot(J.HF, -7, -8, 0), add(spot(J.HF, -7.4, -28, 0), [sin(o.t * 0.002) * 1.4, 0, 0])], 1.5, 1.5); },
  horned(c, J, C, H, f, o) { HAT.helmet(c, J, C, H, f, o); for (const z of [1, -1]) lock(c, { hair: C.gold }, [spot(J.HF, 0.6, 6, z * 4), spot(J.HF, 0.4, 8.6, z * 9.4), spot(J.HF, 0, 16.4, z * 10.4)], 1.7, 1.7); },
  helmet(c, J, C, H, f, o) { const M = metal(C.plate); cap(c, J, H, (az) => (abs(az) < 0.95 ? 0.42 : -0.3), 1.05, M, (v) => (1 - v) * 1.2); band(c, J, H, 0.56, 0.38, 1.5, metal(C.gold)); c.sheet(24, 7, (u, v, p) => { const a = lerp(1.1, TAU - 1.1, u); H(a, -0.12, p); p[0] = p[0] * (1.16 + v * 0.4); p[1] = -0.6 - v * 8; p[2] = p[2] * (1.18 + v * 0.42); }, { F: J.HF, ...M, pat: PAT.scale, uv: (u, v, q) => { q[0] = u; q[1] = v * 0.7; } }); c.lathe(turn(J.HF, [-0.4, 7.8, 0]), [[1.5, 0], [0.8, 0.9], [0.5, 3.2], [0.1, 3.4]], metal(C.gold)); if (f.hat !== 'horned') for (let i = 0; i < 4; i++) lock(c, { hair: RED }, [spot(J.HF, -0.4, 11, 0), spot(J.HF, -4, 14 - i * 0.4, (i - 1.5) * 0.8), add(spot(J.HF, -11, 9 - i, (i - 1.5) * 1.4), [sin(o.t * 0.002 + i), 0, 0]), add(spot(J.HF, -14, 1 - i, (i - 1.5) * 1.6), [sin(o.t * 0.002 + i) * 1.4 - J.step * 4, 0, 0])], 1.5, 1.2); },
  cap(c, J, C, H, f) { const col = mix(f.silk, '#16161c', 0.62); cap(c, J, H, 0.36, 0.95, cloth(col), (v) => (1 - v) * 1.8); band(c, J, H, 0.52, 0.32, 1.2, cloth(f.trim, PAT.border)); c.ball(J.HF, [-0.4, 9.6, 0], [0.9, 0.9, 0.9], metal(C.gold)); c.ball(J.HF, [6, 3.4, 0], [0.5, 0.9, 0.9], metal('#6fb59a')); },
  official(c, J, C, H, f, o) { const col = '#15161c'; cap(c, J, H, 0.4, 0.9, cloth(col)); c.sheet(20, 6, (u, v, p) => { const a = u * TAU; const r = lerp(4.6, 3.7, v) * (v > 0.95 ? 0.2 : 1); p[0] = cos(a) * r - 2; p[1] = 3.6 + v * 6.4; p[2] = sin(a) * r * 0.9; }, { F: J.HF, wrap: true, ...cloth(col) }); for (const z of [1, -1]) c.slab(turn(J.HF, [-3.4, 5, z * 4.4]), [[0, -1], [0, 1], [0.2, 1], [0.2, -1]], 0.2, cloth(col)), c.strip([spot(J.HF, -3.4, 5, z * 4), spot(J.HF, -3.6, 5.4, z * 11), spot(J.HF, -3.8, 5.2 + sin(o.t * 0.003) * 0.4, z * 15)], (v) => 0.8 + v * 0.6, J.HF.y, cloth(col)); },
  crown(c, J, C, H, f, o) { HAT.jade(c, J, C, H, f, o); },
  bamboo(c, J, C) { c.lathe(turn(J.HF, [-0.4, 3.4, 0], 0.08), [[15, -1.4], [15.2, -1], [10, 2.2], [5, 5.8], [1.2, 9.4], [0.1, 9.8]], { color: '#a8894a', mat: MAT.wood, seg: 28 }); c.lathe(turn(J.HF, [-0.4, 3.4, 0], 0.08), [[15, -1.5], [6, 1.2]], { color: '#4a3a1e', mat: MAT.wood, seg: 28, ao: 0.5 }); for (const z of [1, -1]) c.tube([spot(J.HF, 0, 3, z * 5), spot(J.HF, 1.6, -4, z * 4.2), spot(J.HF, 3, -7.6, 0)], () => 0.22, cloth(RED)); },
  veilhat(c, J, C, H, f, o) { mantle(c, J, C, o, { len: 26, wide: 6.4 }); c.lathe(turn(J.HF, [-0.4, 4, 0]), [[13.4, -1.2], [13.6, -0.8], [8, 1.8], [2.4, 5.4], [0.1, 6.2]], { color: '#c2a768', mat: MAT.wood, seg: 28 }); c.sheet(30, 8, (u, v, p) => { const a = lerp(0.42, TAU - 0.42, u), r = 12.8 + sin(a * 9) * 0.5 * v + v * 1.5; p[0] = cos(a) * r; p[1] = 3 - v * 21; p[2] = sin(a) * r + sin(o.t * 0.002 + a) * v; }, { F: J.HF, color: '#e6e2d6', mat: MAT.sheer }); },
};
const BARE = new Set(['bald', 'buddha', 'dish', 'nun']);

function beard(clay, J, fit, C) {
  const k = J.B.k, F = J.HF, col = { hair: fit.white ? '#dcdfe0' : fit.hair || C.hair }, z1 = (n, f) => { for (let i = 0; i < n; i++) f(n === 1 ? 0 : (i / (n - 1)) * 2 - 1, i); };
  const tache = (L) => { for (const s of [1, -1]) lock(clay, col, [spot(F, 6.7 * k, -2.55 * k, s * 0.35), spot(F, 6.3 * k, -2.95 * k, s * 1.6 * k), spot(F, 5.4 * k, (-3 - L) * k, s * 2.6 * k)], 0.52, 0.4); };
  if (fit.beard === 4) { tache(-0.6); return; }
  if (fit.beard === 3) { tache(3.4); lock(clay, col, [spot(F, 6 * k, -5.6 * k, 0), spot(F, 6.6 * k, -10 * k, 0), spot(F, 5.6 * k, -19 * k, 0)], 1.3, 0.9); for (const s of [1, -1]) lock(clay, col, [spot(F, 3.4 * k, -4.6 * k, s * 3.2 * k), spot(F, 4 * k, -9 * k, s * 3.2 * k), spot(F, 3.4 * k, -15 * k, s * 2.8 * k)], 0.9, 0.7); return; }
  const big = fit.beard === 5, L = fit.beard === 2 ? 21 : big ? 9 : 5.4;
  tache(big ? 1.6 : 0.8);
  z1(big ? 17 : 13, (s, i) => lock(clay, col, [spot(F, (4.9 - s * s * 3.2) * k, (-3.7 + s * s * (big ? 3.6 : 1.8)) * k, s * 3.5 * k), spot(F, (6.4 - s * s * 3.4) * k, (-6.4 - L * 0.3 + s * s * 2) * k, s * (big ? 4.8 : 3) * k), spot(F, (5.6 - s * s * 2.8) * k, (-5 - L * (1 - 0.4 * s * s) + sin(i * 5.1) * 1.1) * k, s * (big ? 5 : 1.6) * k)], big ? 1.35 : 1.05, 1));
}

export function hairAndHat(clay, J, fit, C, o, H, scalp) {
  const hat = fit.hat || 'knot';
  if (!BARE.has(hat)) scalp(clay, J, C, H, { puff: hat === 'loose' || hat === 'mane' ? 1.4 : 0.7, line: J.fem ? 0.58 : 0.55 });
  (HAT[hat] || HAT.knot)(clay, J, C, H, fit, o);
  if (fit.beard) beard(clay, J, fit, C);
  if (fit.horn) for (const z of [1, -1]) lock(clay, { hair: '#6b5a4c' }, [spot(J.HF, 2.4, 5, z * 3), spot(J.HF, 1.4, 9.6, z * 5.6), spot(J.HF, -3, 14.6, z * 6.4), spot(J.HF, -2.4, 18.6, z * 5)], 1.6, 1.6);
  const face = (y0, y1, a, off, m, dip = 0) => clay.sheet(18, 8, (u, v, p) => { const az = lerp(-a, a, u); H(az, lerp(y0, y1, v), p); const g = 1 + off / 5; p[0] *= g; p[2] *= g; p[1] -= v * dip; }, { F: J.HF, ...m });
  if (fit.mask === 'veil') face(-0.12, -0.8, 1.7, 0.7, { color: mix(fit.trim, '#ffffff', 0.5), mat: MAT.sheer }, 5);
  else if (fit.mask === 'ice') face(0.55, -0.35, 1.2, 0.6, metal('#bfe2f0'));
  else if (fit.mask === 'half') face(0.5, -0.16, 1.2, 0.6, metal('#a98a4a'));
  else if (fit.mask) face(-0.1, -0.95, 1.8, 0.6, cloth(mix(fit.trim, '#1a1014', 0.3)));
  if (fit.urna) clay.ball(J.HF, [5.5, 2.6, 0], [0.4, 0.55, 0.55], glow('#d83a26'));
  if (fit.scar) clay.tube([spot(J.HF, 4.8, 1.4, 3), spot(J.HF, 5, -1, 2.9), spot(J.HF, 4.8, -3.2, 2.2)], () => 0.22, { color: '#8a3a2c', mat: MAT.skin });
}

// ---------- 兵器 ----------
const swordOn = (clay, F, C, tassel, L = 62) => {
  clay.slab(F, [[5, -1.55], [L - 7, -1.2], [L, 0], [L - 7, 1.2], [5, 1.55]], 0.25, { ...metal(C.steel), dome: 0.55, ridge: (q) => [q[0], 0] });
  clay.tube([add(F.o, F.x, -8.5), add(F.o, F.x, 4)], (v) => 0.95 + 0.08 * sin(v * 40), wood('#2c1c16')); clay.slab(F, [[3, -4], [4, -4.6], [5.6, -2], [6.4, 0], [5.6, 2], [4, 4.6], [3, 4]], 1.5, { ...metal(C.gold), dome: 0.4 }); clay.ball(F, [-9.2, 0, 0], [1.2, 1.5, 1.2], { ...metal(C.gold), seg: 8 });
  if (tassel) { const e = add(F.o, F.x, -10); clay.tube([e, add(e, [-1, -5, 0.4]), add(e, [-1.4, -13, 0.6])], (v) => 0.3 + v * 0.9, cloth(tassel)); }
};
const bladeOn = (clay, F, C, tassel, k = 1) => {
  clay.slab(F, [[4, -2], [26, -2.6], [44, -4.4], [58, -9.4], [55, -1], [46, 4.6], [30, 5.2], [14, 4], [4, 2.6]].map(([a, b]) => [a, b * k]), 0.5, { ...metal(C.steel), dome: 0.5, ridge: (q) => [q[0] * 0.94 + 2, -1.6] });
  clay.tube([add(F.o, F.x, -11), add(F.o, F.x, 4)], () => 1.15, wood('#3a1c16')); clay.slab(F, [[3, -4], [4.6, -4.4], [4.6, 5.4], [3, 5]], 2, metal(C.gold));
  clay.sheet(14, 6, (u, v, p) => { const a = u * TAU, b = v * TAU, R = 2.4 + cos(b) * 0.55; p[0] = cos(a) * R - 13.4; p[1] = sin(a) * R; p[2] = sin(b) * 0.55; }, { F, wrap: true, ...metal(C.gold) });
  for (const x of [24, 33, 42]) clay.sheet(10, 5, (u, v, p) => { const a = u * TAU, b = v * TAU, R = 1.6 + cos(b) * 0.34; p[0] = x; p[1] = -5.4 + sin(a) * R; p[2] = cos(a) * R; p[0] += sin(b) * 0.34; }, { F, wrap: true, ...metal(C.gold) });
  const e = add(F.o, F.x, -15); clay.strip([e, add(e, [-3, -4, 0.6]), add(e, [-3, -13, 1])], (v) => 1.4 + v, [0.3, 0, 1], cloth(tassel || RED));
};
const poleOn = (clay, F, a, b, color, ends) => { clay.tube([add(F.o, F.x, a), add(F.o, F.x, b)], () => 1.15, { ...wood(color), rows: 6 }); if (ends) for (const [x, y] of [[a, a + 9], [b - 9, b]]) clay.tube([add(F.o, F.x, x), add(F.o, F.x, y)], () => 1.5, { ...metal(ends), rows: 4 }); };
const up = [0, 1, 0];
const gourd = (clay, F, s, color) => { clay.lathe(F, [[0.05, 0], [0.7, 0.08], [1, 0.55], [1, 0.95], [0.72, 1.45], [0.36, 1.7], [0.4, 1.8], [0.62, 2.1], [0.58, 2.5], [0.3, 2.85], [0.18, 3], [0.2, 3.3], [0.02, 3.32]].map(([r, y]) => [r * s, y * s]), { color, mat: MAT.metal, seg: 18 }); clay.lathe(turn(F, [0, 1.62 * s, 0]), [[0.42 * s, 0], [0.5 * s, 0.1 * s], [0.42 * s, 0.22 * s]], cloth(RED)); };

// ---------- 手持。F：手心，y 軸朝上、x 朝前 ----------
const HOLD = {
  jadeflute(c, F) { const P = turn(F, [3, 1, 0], 0.5); c.tube([spot(P, -14, 0, 0), spot(P, 22, 0, 0)], () => 1, { color: '#8fcfae', mat: MAT.metal, rows: 6 }); for (const x of [-12, 19]) c.tube([spot(P, x, 0, 0), spot(P, x + 2, 0, 0)], () => 1.25, metal(C_GOLD)); c.tube([spot(P, -13, -0.6, 0), spot(P, -15, -9, 0)], (v) => 0.3 + v * 0.8, cloth(RED)); },
  fan(c, F, C, f) { for (let i = 0; i < 11; i++) { const a = -1.05 + i * 0.21, d = (r, z = 0) => spot(F, 1 + sin(a) * r * 0.2 + z, 1 + cos(a) * r, -sin(a) * r * 0.98); c.slab({ o: d(0), x: norm(sub(d(5), d(0))), y: norm(cross(F.x, sub(d(5), d(0)))), z: F.x }, [[0, -0.35], [16, -1.9], [16, 1.9], [0, 0.35]], 0.12, { ...cloth(i % 2 ? '#efe6d0' : mix(f.trim, '#efe6d0', 0.35)), dome: 0.35 }); } c.tube([spot(F, 0.6, -2, 0), spot(F, 1, 3, 0)], () => 0.9, wood()); },
  featherfan(c, F) { for (let i = 0; i < 9; i++) { const a = -0.9 + i * 0.225, d = (r) => spot(F, 1 + (i % 2) * 0.3, 3 + cos(a) * r, sin(a) * r); c.strip([d(1), d(11), d(20 - abs(i - 4) * 0.8)], (v) => 2.6 * sin(PI * min(1, 0.1 + v * 0.86)), norm(cross(F.x, sub(d(5), d(0)))), { ...cloth(i % 2 ? '#f0f1ee' : '#c9cfcf'), rows: 10 }); } c.tube([spot(F, 0.6, -5, 0), spot(F, 1, 4, 0)], () => 0.8, wood()); },
  palmfan(c, F) { c.tube([spot(F, 0, -6, 0), spot(F, 1, 5, 0)], () => 0.7, wood('#8d6a42')); c.sheet(22, 6, (u, v, p) => { const a = u * TAU; p[0] = 1.2 + 0.5 * sin(a * 9) * v; p[1] = 14 - cos(a) * v * 11 * (1 + 0.08 * cos(a)); p[2] = sin(a) * v * 10.4; }, { F, wrap: true, color: '#b89a58', mat: MAT.wood }); },
  whisk(c, F, C, f, o) { const w = sin(o.t * 0.002) * 1.6; c.tube([spot(F, -2, -7, 0), spot(F, 4, 12, 0)], () => 0.75, wood()); c.ball(F, [4.3, 12.8, 0], [1.3, 1.3, 1.3], metal(C.gold)); for (let i = 0; i < 9; i++) { const z = (i - 4) * 0.5; c.tube([spot(F, 4.4, 13, z * 0.3), spot(F, 9 + (i % 3), 15 - (i % 2), z), spot(F, 13 + (i % 3) + w * 0.4, 4 - (i % 2) * 2, z * 1.6), spot(F, 12.4 + w, -11 - (i % 3) * 2, z * 1.8)], (v) => 0.75 * (1 - v * 0.6), { color: '#e8eaea', mat: MAT.hair, rows: 14, seg: 5 }); } },
  broom(c, F) { c.tube([spot(F, -1, 26, 0), spot(F, 3, -30, 0)], () => 0.95, wood(BAMBOO)); for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.6 + (i % 4) * 1.6; c.tube([spot(F, 2.7, -25, 0), spot(F, 3.6 + cos(a) * r * 0.6, -33, sin(a) * r * 0.7), spot(F, 5 + cos(a) * r * 1.5, -43, sin(a) * r * 1.6)], (v) => 0.45 - v * 0.2, wood('#8a6a3a')); } },
  cane(c, F) { c.tube([spot(F, 0.6, -43, 0), spot(F, 0.2, 0, 0), spot(F, 0, 9, 0), spot(F, 3, 14, 0), spot(F, 7, 11, 0)], (v) => 1.05 + 0.25 * sin(v * 23), wood('#5a3a22')); },
  pole(c, F, C) { poleOn(c, frame(F.o, [0.03, 1, 0], [1, 0, 0]), -44, 62, '#7a5a38', C.gold); },
  greenstaff(c, F) { const P = frame(F.o, [0.03, 1, 0], [1, 0, 0]); poleOn(c, P, -44, 42, '#5a8a44'); for (const y of [-34, -20, -6, 10, 24, 36]) c.ball(P, [y, 0, 0], [0.7, 1.5, 1.5], { ...wood('#3f6a34'), seg: 8 }); },
  snakestaff(c, F, C, f, o) { const P = frame(F.o, [0.03, 1, 0], [1, 0, 0]); poleOn(c, P, -44, 40, '#33363e'); for (const s of [0, PI]) { const pts = []; for (let i = 0; i <= 14; i++) { const v = i / 14, a = s + v * 10; pts.push(spot(P, -8 + v * 50, cos(a) * (1.9 + smooth(0.82, 1, v) * 4), sin(a) * (1.9 + smooth(0.82, 1, v) * 4))); } c.tube(pts, (v) => 1.15 * (0.3 + smooth(0, 0.2, v)) , { color: '#6f8f3c', mat: MAT.metal, rows: 56, seg: 7 }); c.ball(frame(pts[14]), [0.8, 0.6, 0], [2.2, 1.4, 1.6], { color: '#6f8f3c', mat: MAT.metal }); } },
  yoke(c, F, C, f, o) { const s = add(F.o, [-13, 19, 0]); const bar = [add(s, [-30, 1, -4]), add(s, [-2, 4.4, 0]), add(s, [30, 1, 4])]; c.tube(bar, () => 1.1, wood()); for (const e of [bar[0], bar[2]]) { const w = sin(o.t * 0.002) * 0.6, B = frame(add(e, [w, -31, 0])); for (const a of [0.4, 2.5, 4.6]) c.tube([e, spot(B, cos(a) * 7, 7, sin(a) * 7)], () => 0.22, wood('#c9b98a')); c.lathe(B, [[4.6, -3], [6, 0], [7.4, 6], [7.8, 7], [7, 6.6], [0.1, 5]], { color: '#8f7040', mat: MAT.wood, seg: 20 }); for (let i = 0; i < 9; i++) c.ball(B, [cos(i * 2.4) * (i % 3) * 2, 6.8, sin(i * 2.4) * (i % 3) * 2], [1.9, 1.9, 1.9], { ...metal([RED, '#c98a2c', '#6a8f44'][i % 3]), seg: 8, mat: MAT.skin }); } },
  branch(c, F) { c.tube([spot(F, -2, -4, 0), spot(F, 4, 12, 1), spot(F, 9, 27, 0)], (v) => 0.8 - v * 0.4, wood()); for (const [x, y, z] of [[7, 19, 2.4], [9.4, 27, 0], [4.4, 15, -2.6]]) c.ball(turn(F, [x, y, z], 0.6), [0, 0, 0], [2.2, 0.4, 1.2], cloth('#5f8a44')); },
  needle(c, F) { c.tube([spot(F, 2, 1, 0), spot(F, 13, 5, 0)], (v) => 0.3 - v * 0.2, metal('#eef4ff')); c.tube([spot(F, 2, 1, 0), spot(F, -4, -8, 5), spot(F, -14, -4, 9), spot(F, -24, -14, 6)], () => 0.2, glow('#c8202c')); },
  cup(c, F, C) { c.lathe(turn(F, [2.6, 0.6, 0]), [[1.4, 0], [1.7, 0.4], [2.9, 3], [3, 3.6], [2.6, 3.4], [0.1, 1.6]], { color: '#d9d2bc', mat: MAT.metal }); },
  drumstick(c, F) { c.tube([spot(F, 0, -1, 0), spot(F, 1.6, 5, 0)], () => 0.6, { color: PAPER, mat: MAT.skin }); c.ball(turn(F, [2.4, 8.4, 0], 0.2), [0, 0, 0], [3, 4.4, 2.8], { color: '#94501f', mat: MAT.metal }); },
  camellia(c, F) { c.tube([spot(F, 0, -4, 0), spot(F, 2, 6, 0)], () => 0.35, wood('#4f6f3a')); for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const a = i * 1.05 + r * 0.5; c.ball(turn(F, [2.6, 7.6 + r * 0.5, 0]), [cos(a) * (3 - r), r * 0.7, sin(a) * (3 - r)], [1.8, 0.8, 1.8], { ...cloth(r % 2 ? '#c84a60' : '#a83248'), seg: 7 }); } c.ball(F, [2.6, 9.6, 0], [0.8, 0.8, 0.8], metal('#d9a83c')); },
  flower(...a) { HOLD.camellia(...a); },
  flameblade(c, F, C, f, o) { const w = sin(o.t * 0.006) * 2; for (const [s, col, z] of [[1, '#c8401c', 0], [0.74, '#ec8a2c', 0.7], [0.46, '#ffdf92', 1.3]]) c.tube([spot(F, 2, 0, z), spot(F, 9, 6 * s, z), spot(F, 15 * s + 3, 15 * s + w, z), spot(F, 15 * s + 5, 27 * s + w, z)], (v) => [3.4 * s * sin(PI * min(1, 0.2 + v * 0.8)) + 0.1, 0.9 * s], { ...glow(col), rows: 14 }); },
  beads(c, F) { for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; c.ball(F, [1 + sin(a) * 2.2, -7 - cos(a) * 9.4, sin(a) * 4.6], [1.15, 1.15, 1.15], { ...wood('#54301c'), seg: 7 }); } c.tube([spot(F, 1, -16.6, 0), spot(F, 1, -23, 0)], (v) => 0.4 + v * 0.8, cloth(RED)); },
  carving(c, F) { c.lathe(turn(F, [1, -1, 0]), [[1.6, 0], [2, 1], [1.5, 6], [1, 8], [1.5, 9.4], [1.4, 11], [0.1, 12]], wood('#9a7044')); c.tube([spot(F, 4, 2, 0), spot(F, 13, 8, 0)], (v) => 0.7 - v * 0.5, metal('#dfe6ea')); },
  dice(c, F) { for (const [x, y, z] of [[2.6, 3, 1], [4.6, 5, -1]]) { c.box(turn(F, [x, y, z], 0.5, 0.6), [0, 0, 0], [1.4, 1.4, 1.4], { color: '#efe8d6', mat: MAT.skin }); } },
  brush(c, F) { c.tube([spot(F, -1, -5, 0), spot(F, 3, 9, 0)], () => 0.6, wood()); c.tube([spot(F, 3, 9, 0), spot(F, 4.6, 15, 0)], (v) => 1.1 * (1 - v) + 0.05, { color: '#121116', mat: MAT.hair }); },
  book(c, F, C, f) { const B = turn(F, [3, 5, 0], -0.4); c.box(B, [0, 0, 0], [1, 6, 4.2], cloth('#33526e')); c.box(B, [0.2, 0, 0.3], [0.8, 5.6, 4.2], { color: PAPER, mat: MAT.skin }); c.box(B, [1.05, 1, -1.8], [0.08, 3.4, 0.9], cloth(PAPER)); },
  abacus(c, F, C) { const B = turn(F, [3, 4, 0], -0.3); for (const y of [-4, 4]) c.box(B, [0, y, 0], [0.8, 0.6, 8], wood()); for (const z of [-8, 8]) c.box(B, [0, 0, z], [0.8, 4.4, 0.6], wood()); c.box(B, [0, 1.4, 0], [0.5, 0.35, 8], wood()); for (let i = 0; i < 7; i++) for (const y of [-2.6, -1, 2.6]) c.ball(B, [0, y + (i % 2) * 0.5, -6 + i * 2], [0.7, 0.55, 0.8], { ...wood('#7a3a20'), seg: 6 }); },
  lantern(c, F, C, f, o) { c.tube([spot(F, -2, -2, 0), spot(F, 13, 9, 0)], () => 0.6, wood()); const B = turn(F, [13 + sin(o.t * 0.002) * 0.7, -9, 0]); c.tube([spot(F, 13, 9, 0), spot(B, 0, 11, 0)], () => 0.15, wood()); c.lathe(B, [[1.6, 0], [4, 1.4], [5.2, 5], [4, 8.6], [1.6, 10]], { color: '#e8683a', mat: MAT.glow, seg: 16 }); for (const y of [-0.4, 9.8]) c.lathe(turn(B, [0, y, 0]), [[1.9, 0], [2, 0.8]], metal(C.gold)); },
  rod(c, F) { c.tube([spot(F, -6, -4, 0), spot(F, 16, 22, 0), spot(F, 40, 38, 0)], (v) => 0.8 - v * 0.6, wood(BAMBOO)); c.tube([spot(F, 40, 38, 0), spot(F, 41, -40, 0)], () => 0.08, { color: '#dfe2e0', mat: MAT.metal }); },
  erhu(c, F) { c.tube([spot(F, 2, -16, 0), spot(F, -2, 32, 0)], () => 0.9, wood('#4a2414')); c.lathe(turn(F, [2, -16, 0], PI / 2), [[2.8, -4], [3, 0], [2.8, 4], [0.1, 4]], wood('#6b3420')); for (const y of [24, 28]) c.tube([spot(F, -1.6, y, -3.4), spot(F, -1.6, y, 3)], () => 0.5, wood('#4a2414')); c.tube([spot(F, 5, -14, 0), spot(F, 0, 24, 0.8)], () => 0.12, { color: PAPER, mat: MAT.metal }); c.tube([spot(F, -8, -10, 4), spot(F, 18, -8, -2)], () => 0.3, wood('#8d6a42')); },
  hammer(c, F) { c.tube([spot(F, -2, -9, 0), spot(F, 4, 16, 0)], () => 1, wood()); c.box(turn(F, [4.6, 18, 0], 0.24), [0, 0, 0], [6, 3, 3], metal('#50555e')); },
  hoe(c, F) { c.tube([spot(F, 2, -42, 0), spot(F, -2, 40, 0)], () => 0.95, wood()); c.slab(turn(F, [-2, 39, 0], -0.7), [[0, -0.8], [13, -0.4], [13, 0.4], [0, 1]], 7, metal('#6f757f')); },
};
export function holdings(clay, J, fit, C, o) {
  if (o.weapon && o.weapon !== 'spells') {
    const F = frame(add(J.W1, J.aim, 1.5), J.aim, [0, 0.0001, 1]);
    // 刃口朝下：把刀身的 y 軸轉到揮擊平面
    const E = { o: F.o, x: F.x, y: norm(cross(F.x, [0, 0, 1])), z: [0, 0, 1] };
    if (o.weapon === 'sword') swordOn(clay, E, C, fit.trim);
    else if (o.weapon === 'blade') bladeOn(clay, E, C, fit.trim);
    else if (o.weapon === 'heavy') { clay.slab(E, [[6, -4.4], [84, -4.4], [88, 0], [84, 4.4], [6, 4.4]], 1.7, { ...metal('#3b4049'), dome: 0.9, ridge: (q) => [q[0], 0] }); clay.slab(E, [[3, -7.6], [6, -7.6], [6, 7.6], [3, 7.6]], 3, metal('#5b616c')); clay.tube([add(F.o, F.x, -12), add(F.o, F.x, 4)], () => 1.5, wood('#4a3626')); clay.ball(F, [-13, 0, 0], [2, 2, 2], metal('#5b616c')); }
    else if (o.weapon === 'staff') poleOn(clay, E, -36, 62, '#7a5a38', C.gold);
    else if (o.weapon === 'spear') { poleOn(clay, E, -40, 58, '#7a4a2c'); clay.slab(E, [[58, -1], [62, -3.4], [77, 0], [62, 3.4], [58, 1]], 0.4, { ...metal(C.steel), dome: 0.8, ridge: (q) => [q[0], 0] }); clay.tube([spot(E, 58, 0, 0), spot(E, 55, -5, 0), spot(E, 53, -9, 0)], (v) => 2.4 - v * 1.4, { color: RED, mat: MAT.hair }); } else if (o.weapon === 'whip') { clay.tube([add(F.o, F.x, -7), add(F.o, F.x, 9)], () => 1.2, wood('#3a1c16')); if (!o.out) { const w = sin(o.t * 0.003) * 2, s = spot(E, 9, 0, 0); clay.tube([s, add(s, [9, -10, 1]), add(s, [4 + w, -24, 2]), add(s, [15, -30, 3]), add(s, [22, -24, 1]), add(s, [30 + w, -34, 2])], (v) => 1.1 - v * 0.8, { color: '#5a3a28', mat: MAT.wood, rows: 30 }); } }
  } else if (o.weapon === 'spells') { const p = add(J.W1, [3, 12 + sin(o.t * 0.004) * 1.4, 0]); clay.ball(frame(p), [0, 0, 0], [3.4, 3.4, 3.4], glow(mix(fit.trim, '#ffffff', 0.35))); clay.sheet(20, 5, (u, v, q) => { const a = u * TAU, b = v * TAU, R = 7 + cos(b) * 0.4; q[0] = cos(a) * R; q[1] = sin(b) * 0.4 + sin(a) * 1.4; q[2] = sin(a) * R; }, { F: turn(frame(p), [0, 0, 0], 0, o.t * 0.001), wrap: true, ...metal(C.gold) }); } else if (o.hold && HOLD[o.hold]) HOLD[o.hold](clay, frame(add(J.W1, [2.4, 0.6, 0])), C, fit, o);
}

// ---------- 背上。F：x 朝後、y 沿背脊往上 ----------
const BACKS = {
  sword(c, F, C, f) { sheath(c, turn(F, [2.4, 4, 0], 0, 0, 0.42), C, f.trim, 1); },
  twin(c, F, C, f) { sheath(c, turn(F, [2.4, 4, 2], 0, 0, 0.5), C, RED, 1); sheath(c, turn(F, [4, 4, -2], 0, 0, -0.5), C, f.trim, 1.1); },
  heavy(c, F) { const B = turn(F, [3.4, 2, 0], 0, 0, 0.36), M = { ...metal('#383c44') }, S = { o: B.o, x: B.y, y: B.z, z: B.x }; c.slab(S, [[-58, -4.6], [22, -4.6], [22, 4.6], [-58, 4.6], [-61, 0]], 1.8, { ...M, dome: 0.9, ridge: (q) => [q[0], 0] }); c.slab(S, [[22, -8], [25, -8], [25, 8], [22, 8]], 3, metal('#565b65')); c.tube([spot(B, 0, 25, 0), spot(B, 0, 41, 0)], () => 1.6, wood('#4a3626')); c.ball(B, [0, 42.6, 0], [2.4, 2, 2.4], metal('#565b65')); },
  bow(c, F, C) { const B = turn(F, [4, -4, 0], 0, 0, 0.2); c.tube([spot(B, 0, 48, 0), spot(B, 5, 34, 0), spot(B, 9, 8, 0), spot(B, 9, -4, 0), spot(B, 5, -30, 0), spot(B, 0, -42, 0)], (v) => 0.8 + sin(v * PI) * 0.7, wood('#6b3f22')); c.tube([spot(B, 0, 48, 0), spot(B, 0, -42, 0)], () => 0.14, { color: PAPER, mat: MAT.metal }); const Q = turn(F, [4, -14, 6], 0, 0, -0.36); c.tube([spot(Q, 0, -10, 0), spot(Q, 0, 22, 0)], () => 3.4, { ...wood('#4a2c1c'), seg: 12 }); for (let i = 0; i < 5; i++) { const a = i * 1.3; c.tube([spot(Q, cos(a) * 1.8, 20, sin(a) * 1.8), spot(Q, cos(a) * 2.4, 31, sin(a) * 2.4)], () => 0.35, wood('#a08050')); c.box(Q, [cos(a) * 2.4, 32, sin(a) * 2.4], [0.9, 2.6, 0.2], cloth(i % 2 ? RED : PAPER)); } },
  biggourd(c, F, C) { gourd(c, turn(F, [9, -20, 1], 0, 0, 0.22), 8.6, '#96341e'); },
  chest(c, F, C) { const B = turn(F, [9, -4, 0]); c.box(B, [0, 0, 0], [5.6, 16, 9.6], wood('#6b4426')); for (let j = 0; j < 4; j++) for (const z of [1, -1]) { c.box(B, [0, 11 - j * 7.4, z * 9.7], [4.6, 3, 0.4], wood('#8a5f38')); c.ball(B, [0, 11 - j * 7.4, z * 10.4], [0.7, 0.7, 0.7], { ...metal(C.gold), seg: 7 }); c.box(B, [5.7, 11 - j * 7.4, z * 4.6], [0.4, 3, 4], wood('#8a5f38')); } c.box(B, [0, 16.6, 0], [6.4, 0.8, 10.4], wood('#4a2c18')); },
  books(c, F, C) { const B = turn(F, [8.6, -2, 0]); for (const [x, z] of [[4.6, 8], [4.6, -8], [-4.6, 8], [-4.6, -8]]) c.tube([spot(B, x, -20, z), spot(B, x, 22, z)], () => 0.8, wood(BAMBOO)); for (let j = 0; j < 4; j++) { const y = -18 + j * 11; c.box(B, [0, y, 0], [5.4, 0.5, 9], wood('#8a6a3e')); let z = -7; for (let i = 0; z < 6.6; i++) { const w = 1 + ((i * 7 + j * 3) % 4) * 0.4; c.box(B, [0, y + 4, z + w], [4.4, 3.4 + (i % 2) * 0.6, w], { color: [PAPER, '#33526e', '#7a3f2c', '#4f6b4a'][(i + j) % 4], mat: MAT.cloth }); z += w * 2 + 0.2; } } c.sheet(4, 6, (u, v, p) => { p[0] = lerp(6, -9, v); p[1] = 24 + sin(v * PI) * 4; p[2] = lerp(-10, 10, u); }, { F: B, ...cloth('#6f8a8a', PAT.linen) }); },
  qin(c, F, C) { const B = turn(F, [5, 6, 0], 0, 0, 0.3), S = { o: B.o, x: B.y, y: B.z, z: B.x }; c.slab(S, [[-46, -4], [-30, -4.6], [0, -5], [26, -6], [38, -5.4], [38, 5.4], [26, 6], [0, 5], [-30, 4.6], [-46, 4]], 2.2, { ...wood('#3a1f14'), dome: 0.8 }); for (let i = -3; i <= 3; i++) c.tube([spot(S, -44, i * 1, 2.1), spot(S, 35, i * 1.2, 2.1)], () => 0.12, { color: PAPER, mat: MAT.metal }); for (let j = 0; j < 9; j++) c.ball(S, [-34 + j * 7.4, 4.2, 1.6], [0.5, 0.5, 0.3], { ...metal(C.gold), seg: 6 }); },
  flag(c, F, C, f, o) { banner(c, F, C, f, o, 0.5); },
  banner(c, F, C, f, o) { banner(c, F, C, f, o, 1); },
  umbrella(c, F, C) { const B = turn(F, [4, 0, 0], 0, 0, 0.44); c.tube([spot(B, 0, -34, 0), spot(B, 0, 32, 0)], (v) => (v < 0.12 ? 0.8 : lerp(1.4, 3.2, smooth(0.12, 0.8, v)) * (1 - smooth(0.92, 1, v)) + 0.4), { ...cloth('#96301f'), seg: 14, rows: 22 }); c.ball(B, [0, 33, 0], [0.9, 1.4, 0.9], metal(C.gold)); },
  wheels(c, F, C) { ['#cf9f45', '#cfd8de', '#a86a3c', '#4f545e', '#7f8590'].forEach((col, i) => { const a = (i - 2) * 0.62, B = turn(F, [6, 14 + cos(a) * 20, sin(a) * 27]); c.sheet(28, 6, (u, v, p) => { const g = u * TAU, b = v * TAU, R = 8 + cos(b) * 1 + max(0, sin(g * 8)) * 1.6 * (cos(b) > 0 ? 1 : 0); p[1] = cos(g) * R; p[2] = sin(g) * R; p[0] = sin(b) * 0.9; }, { F: B, wrap: true, ...metal(col) }); }); },
};
function sheath(c, B, C, tassel, k) { c.tube([spot(B, 0, -46, 0), spot(B, 0, 16, 0)], () => [2.3 * k, 1.2 * k], { ...wood('#2a1a18'), up: B.z, seg: 10 }); for (const y of [-44, -16, 13]) c.tube([spot(B, 0, y, 0), spot(B, 0, y + 3, 0)], () => [2.7 * k, 1.6 * k], { ...metal(C.gold), up: B.z, rows: 3 }); c.slab({ o: spot(B, 0, 17.4, 0), x: B.y, y: B.z, z: B.x }, [[-1, -4.4], [1.2, -4.8], [1.8, 0], [1.2, 4.8], [-1, 4.4]], 1.8, { ...metal(C.gold), dome: 0.4 }); c.tube([spot(B, 0, 18, 0), spot(B, 0, 30, 0)], (v) => 1.05 + 0.1 * sin(v * 40), wood('#3a221a')); c.ball(B, [0, 31, 0], [1.4, 1.5, 1.6], { ...metal(C.gold), seg: 8 }); const e = spot(B, 0, 32, 0); c.tube([e, add(e, [-3, -3, 0]), add(e, [-4, -13, 0.6])], (v) => 0.3 + v, cloth(tassel)); }
function banner(c, F, C, f, o, k) { const B = turn(F, [5, 0, 0]); c.tube([spot(B, 0, -26, 0), spot(B, 1.4, 62, 0)], () => 0.85, wood()); c.ball(B, [1.4, 64, 0], [1.1, 2.6, 1.1], metal(C.gold)); const L = 26, H = k === 1 ? 34 : 19; c.sheet(16, 10, (u, v, p) => { const w = sin(o.t * 0.0036 + u * 5) * u * 3; p[0] = 1.4 + u * L; p[1] = 60 - v * H * (k === 1 ? 1 : 1 - u * 0.82) - (k === 1 ? 0 : u * H * 0.41) - u * u * 3; p[2] = w; }, { F: B, ...cloth(f.trim), tint: (u, v) => (v < 0.09 || v > 0.91 || u > 0.93 ? rgb(f.silk) : ((u - 0.45) ** 2 * 1.6 + (v - 0.5) ** 2 < 0.05 ? rgb(mix(f.silk, '#efe6d0', 0.3)) : null)) }); }

// ---------- 腰間 ----------
const WAIST = {
  keys(c, F, C) { for (let i = 0; i < 4; i++) c.tube([spot(F, 0, 0, i - 1.5), spot(F, 0.5, -7 - (i % 2), (i - 1.5) * 1.3)], () => 0.38, metal(C.gold)); },
  gourd(c, F) { gourd(c, turn(F, [2.4, -14, 0]), 3.7, '#96341e'); },
  flute(c, F) { c.tube([spot(F, -13, -9, 0), spot(F, 15, 10, 1)], () => 1.05, { color: '#8fbfa0', mat: MAT.metal, rows: 6 }); c.tube([spot(F, -12, -9, 0), spot(F, -13, -19, 0)], (v) => 0.3 + v * 0.7, cloth(RED)); },
  jade(c, F, C, f) { c.sheet(18, 6, (u, v, p) => { const a = u * TAU, b = v * TAU, R = 2.2 + cos(b) * 0.9; p[0] = 1.4 + sin(b) * 0.6; p[1] = -8 + cos(a) * R; p[2] = sin(a) * R; }, { F, wrap: true, color: '#7fc4a4', mat: MAT.metal }); c.tube([spot(F, 1, 0, 0), spot(F, 1.4, -5, 0)], () => 0.2, cloth(f.trim)); c.tube([spot(F, 1.4, -11, 0), spot(F, 1.6, -20, 0)], (v) => 0.3 + v, cloth(f.trim)); },
  tassel(c, F, C, f) { c.ball(F, [1.2, -3, 0], [1.2, 1.2, 1.2], metal(C.gold)); c.tube([spot(F, 1.2, -4, 0), spot(F, 1.6, -16, 0)], (v) => 0.5 + v * 1.1, cloth(f.trim)); },
  token(c, F, C, f) { c.slab({ o: spot(F, 1.6, -8, 0), x: F.z, y: F.y, z: F.x }, [[-2.8, -5], [2.8, -5], [3, 3], [0, 5.4], [-3, 3]], 0.8, { ...metal(C.gold), dome: 0.4 }); c.box(F, [2.3, -8.6, 0], [0.2, 2.6, 1.5], cloth(f.trim)); },
  beads(c, F) { for (let i = 0; i < 11; i++) { const a = PI * (i / 10); c.ball(F, [1.6, -sin(a) * 11, -cos(a) * 4.6], [1.05, 1.05, 1.05], { ...wood('#54301c'), seg: 7 }); } },
  bagua(c, F, C) { const B = { o: spot(F, 1.8, -7, 0), x: F.z, y: F.y, z: F.x }; c.slab(B, Array.from({ length: 8 }, (_, i) => [cos(i * PI / 4 + 0.39) * 4.8, sin(i * PI / 4 + 0.39) * 4.8]), 0.8, metal(C.gold)); for (const s of [1, -1]) c.sheet(10, 4, (u, v, p) => { const a = lerp(-PI / 2, PI / 2, u); p[0] = s * cos(a) * v * 3.3; p[1] = sin(a) * v * 3.3; p[2] = 0.7; }, { F: B, color: s > 0 ? '#ece6d6' : '#17161a', mat: MAT.metal }); },
  flame(c, F, C, f, o) { for (const [s, col] of [[1, '#c03a1c'], [0.6, '#f0b03c']]) c.tube([spot(F, 1.4 + (1 - s), -12, 0), spot(F, 1.8 + (1 - s), -7, s), spot(F, 1.6 + (1 - s), -11 + 12 * s, -s)], (v) => [3.4 * s * sin(PI * min(1, 0.24 + v * 0.76)) + 0.05, 0.6], { ...glow(col), rows: 12 }); },
  snake(c, F, C, f, o) { const pts = []; for (let i = 0; i < 9; i++) pts.push(spot(F, 1.6 + sin(i * 1.3) * 1.4, 1 - i * 2.4, cos(i * 1.3 + o.t * 0.002) * 2.4)); c.tube(pts, (v) => 1.2 * (1 - 0.5 * v), { color: '#6f8f3c', mat: MAT.metal, rows: 32 }); c.ball(frame(pts[8]), [1, 0, 0], [1.9, 1, 1.4], { color: '#6f8f3c', mat: MAT.metal }); },
  ring(c, F, C) { c.sheet(18, 6, (u, v, p) => { const a = u * TAU, b = v * TAU, R = 3.4 + cos(b) * 0.6; p[0] = 1.6 + sin(b) * 0.6; p[1] = -5 + cos(a) * R; p[2] = sin(a) * R; }, { F, wrap: true, ...metal(C.gold) }); },
  pouch(c, F, C, f) { c.lathe(turn(F, [2, -11, 0]), [[0.1, 0], [2.6, 0.6], [3.6, 3.4], [2.6, 7], [1, 8.4], [1.7, 9.8], [0.1, 9.4]], cloth(mix(f.trim, '#5a3a28', 0.4), PAT.brocade)); },
  coin(c, F, C) { for (let j = 0; j < 3; j++) c.slab({ o: spot(F, 1.6, -4 - j * 4.4, 0), x: F.z, y: F.y, z: F.x }, Array.from({ length: 12 }, (_, i) => [cos(i * PI / 6) * 2.3, sin(i * PI / 6) * 2.3]), 0.5, metal(C.gold)); },
  dagger(c, F, C) { c.tube([spot(F, 0, 4, 0), spot(F, 1, -13, 0.6)], (v) => 1.2 - v * 0.4, wood('#2a1a18')); c.tube([spot(F, -0.2, 5, 0), spot(F, -0.8, 11, -0.4)], () => 0.8, wood(RED)); c.ball(F, [0, 4.4, 0], [1.5, 0.6, 1.5], metal(C.gold)); },
  bell(c, F, C) { for (const z of [-1.8, 1.8]) c.lathe(turn(F, [1.8, -7, z]), [[1.9, 0], [1.6, 0.8], [1.2, 2.6], [0.4, 3.4], [0.1, 3.5]], metal(C.gold)); },
};
export function carryings(clay, J, fit, C, o, on) {
  const armed = o.weapon && ['sword', 'twin', 'heavy'].includes(fit.back) && o.weapon !== 'staff';
  if (fit.back && BACKS[fit.back] && !armed) { const [cx, cy, , a] = J.spineAt(24), B = { o: [cx - 7.4 * cos(a), cy + 7.4 * sin(a), 0], x: [-cos(a), sin(a), 0], y: [sin(a), cos(a), 0], z: [0, 0, -1] }; BACKS[fit.back](clay, B, C, fit, o); }
  if (fit.waist && WAIST[fit.waist]) { const p = on(8.6, o.flip ? -0.85 : 0.85, 2, [0, 0, 0]).slice(); WAIST[fit.waist](clay, frame(p), C, fit, o); }
  if (fit.ribbon || fit.streamer) for (let i = 0; i < (fit.streamer ? 4 : 2); i++) {
    const z = i % 2 ? 1 : -1, big = i > 1, s = on(big ? 31 : 28, z * 2.1, 1.4, [0, 0, 0]).slice(), w = (k) => sin(o.t * 0.0019 + k + i * 1.7) * 3, L = big ? 1.5 : 1;
    if (J.wind > 0.5) { // 主視覺：長飄帶在身周繞開
      const q = (x, y, d) => add(s, [x * L, y + w(x) * 1.6, d]);
      clay.strip(z > 0 ? [s, q(-16, 14, 12), q(-38, 4, 20), q(-56, 22, 10), q(-76, 10, 4), q(-98, 26, -4)] : [s, q(-8, -12, -10), q(-26, -26, -14), q(-50, -20, -4), q(-70, -38, 8), q(-94, -26, 12)], (v) => 2.6 * (0.5 + 0.9 * sin(v * PI * 0.9)), (v) => norm([0.2, 0.7 + 0.3 * sin(v * 7), 0.75 * cos(v * 6 + i)]), { color: big ? mix(fit.silk, '#ffffff', 0.4) : fit.trim, mat: MAT.cloth, rows: 44, cols: 4, tint: C.dye ? (u, v) => (u < 0.2 || u > 0.8 ? rgb(C.gold) : null) : null });
      continue;
    }
    clay.strip([s, add(s, [-10 * L, 6 + w(0), z * 7]), add(s, [-21 * L, -4 + w(1) + (big ? 14 : 0), z * 9]), add(s, [-31 * L - J.step * 6, -19 + w(2), z * 5]), add(s, [-43 * L - J.step * 10, -14 + w(3), z * 7])], (v) => 1.9 * (0.7 + 0.5 * v), (v) => norm([0.25, 0.75 + 0.25 * sin(v * 6), 0.6 * cos(v * 5)]), { color: big ? mix(fit.silk, '#ffffff', 0.4) : fit.trim, mat: MAT.cloth, rows: 26, ao: 0.95 });
  }
  if (fit.spikes) for (let i = 0; i < 18; i++) { const p = on(31 - (i % 6) * 3.4, PI * (0.65 + (i / 6 | 0) * 0.3), 1, [0, 0, 0]).slice(); clay.ball(frame(p), [0, 0, 0], [1, 1, 1], { ...metal(C.steel), seg: 6 }); }
  if (fit.chain) for (const W of [J.W1, J.W0]) for (let i = 0; i < 6; i++) clay.sheet(8, 5, (u, v, p) => { const a = u * TAU, b = v * TAU, R = 1.3 + cos(b) * 0.4; p[0] = i % 2 ? sin(b) * 0.4 : cos(a) * R; p[1] = -3 - i * 2.4 + sin(a) * R * 1.3; p[2] = i % 2 ? cos(a) * R : sin(b) * 0.4; }, { F: frame(W), wrap: true, ...metal('#7f858e') });
  if (fit.straw) clay.sheet(40, 10, (u, v, p) => { const th = lerp(PI * 0.4, PI * 1.6, u); on(33 - v * 26, th, 2 + v * 3.6 + abs(sin(u * 90)) * 0.9, p); }, { color: '#7a673c', mat: MAT.fur });
  if (fit.wolf) { const F = frame(on(27, 0, 0.6, [0, 0, 0]).slice()); clay.ball(F, [0, 0, 0], [0.4, 2, 2], { color: '#3f5f80', mat: MAT.skin }); }
}
