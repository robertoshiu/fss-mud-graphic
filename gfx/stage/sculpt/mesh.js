// 捏塑：即時產生曲面。每個零件都是一張 (u, v) 網格，座標為人物自己的軸：
//   f 往前、u 往上、r 往鏡頭這一側；一個人約 100 單位高。
export const MAT = Object.freeze({ cloth: 0, skin: 1, metal: 2, hair: 3, face: 4, fur: 5, glow: 6, wood: 7, sheer: 8 });
export const PAT = Object.freeze({ none: 0, brocade: 1, scale: 2, linen: 3, border: 4 });
const STRIDE = 14; // 位置 3、法線 3、顏色 3、uv 2、材質、遮蔽、紋樣
const MAX = 60000;

const rgbCache = new Map();
export function rgb(c) {
  let v = rgbCache.get(c);
  if (!v) {
    if (c[0] === '#') { const n = parseInt(c.slice(1), 16); v = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; } else { const m = c.match(/[\d.]+/g).map(Number); v = [m[0] / 255, m[1] / 255, m[2] / 255]; }
    if (rgbCache.size > 3000) rgbCache.clear();
    rgbCache.set(c, v);
  }
  return v;
}

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mixv = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 座標架：原點 o 與三軸 x（前）、y（上）、z（近側）
export const frame = (o = [0, 0, 0], x = [1, 0, 0], y = [0, 1, 0]) => { const X = norm(x), Z = norm(cross(X, y)), Y = cross(Z, X); return { o, x: X, y: Y, z: Z }; };
export const spot = (F, x, y, z) => [F.o[0] + F.x[0] * x + F.y[0] * y + F.z[0] * z, F.o[1] + F.x[1] * x + F.y[1] * y + F.z[1] * z, F.o[2] + F.x[2] * x + F.y[2] * y + F.z[2] * z];
export const dirOf = (F, x, y, z) => [F.x[0] * x + F.y[0] * y + F.z[0] * z, F.x[1] * x + F.y[1] * y + F.z[1] * z, F.x[2] * x + F.y[2] * y + F.z[2] * z];
// 在架子裡再轉一個架子：先平移，再依序繞 z（俯仰）、y（左右）、x（側傾）
export function turn(F, [x, y, z], pitch = 0, yaw = 0, roll = 0) {
  let X = F.x, Y = F.y, Z = F.z;
  const rot = (A, B, a) => { const c = Math.cos(a), s = Math.sin(a); return [[A[0] * c + B[0] * s, A[1] * c + B[1] * s, A[2] * c + B[2] * s], [B[0] * c - A[0] * s, B[1] * c - A[1] * s, B[2] * c - A[2] * s]]; };
  const o = spot(F, x, y, z);
  if (pitch) [X, Y] = rot(X, Y, pitch);
  if (yaw) [X, Z] = rot(X, Z, yaw);
  if (roll) [Y, Z] = rot(Y, Z, roll);
  return { o, x: X, y: Y, z: Z };
}

export class Clay {
  constructor() { this.v = new Float32Array(MAX * STRIDE); this.i = new Uint16Array(MAX * 6); this.reset(); }
  // q：精細度。遠看時大張的曲面少切幾格
  reset(q = 1) { this.q = q; this.n = 0; this.k = 0; this.F = frame(); this.p = [0, 0, 0]; }
  // 一張曲面。fn(u, v, out) 把位置寫進 out；wrap 表示 u 方向首尾相接
  sheet(nu, nv, fn, { color = '#888', mat = 0, wrap = false, F = null, ao = 1, pat = 0, uv = null, tint = null, soft = null } = {}) {
    if (this.q < 1) { if (nu >= 16) nu = Math.max(10, Math.round(nu * this.q)); if (nv >= 14) nv = Math.max(8, Math.round(nv * this.q)); }
    const V = this.v, base = this.n, cols = nu + 1, rows = nv + 1;
    if (base + cols * rows > MAX) return;
    const c0 = rgb(color), out = [0, 0, 0], uvo = [0, 0], mc = typeof mat === 'function', ma = typeof ao === 'function', q0 = F && [F.o[0], F.x[0], F.y[0], F.z[0], F.o[1], F.x[1], F.y[1], F.z[1], F.o[2], F.x[2], F.y[2], F.z[2]];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const u = i / nu, v = j / nv, q = (base + j * cols + i) * STRIDE;
      fn(u, v, out);
      if (q0) { const x = out[0], y = out[1], z = out[2]; V[q] = q0[0] + q0[1] * x + q0[2] * y + q0[3] * z; V[q + 1] = q0[4] + q0[5] * x + q0[6] * y + q0[7] * z; V[q + 2] = q0[8] + q0[9] * x + q0[10] * y + q0[11] * z; } else { V[q] = out[0]; V[q + 1] = out[1]; V[q + 2] = out[2]; }
      const c = tint ? tint(u, v) || c0 : c0;
      V[q + 6] = c[0]; V[q + 7] = c[1]; V[q + 8] = c[2];
      if (uv) { uv(u, v, uvo); V[q + 9] = uvo[0]; V[q + 10] = uvo[1]; } else { V[q + 9] = u; V[q + 10] = v; }
      V[q + 11] = mc ? mat(u, v) : mat; V[q + 12] = ma ? ao(u, v) : ao; V[q + 13] = pat;
    }
    // 法線：相鄰點差分
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const row = base + j * cols, q = (row + i) * STRIDE, l = (row + (i > 0 ? i - 1 : wrap ? nu - 1 : 0)) * STRIDE, r = (row + (i < nu ? i + 1 : wrap ? 1 : nu)) * STRIDE, t = j > 0 ? q - cols * STRIDE : q, b = j < nv ? q + cols * STRIDE : q;
      const ax = V[r] - V[l], ay = V[r + 1] - V[l + 1], az = V[r + 2] - V[l + 2], bx = V[b] - V[t], by = V[b + 1] - V[t + 1], bz = V[b + 2] - V[t + 2];
      let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
      const L = Math.sqrt(x * x + y * y + z * z);
      if (L > 1e-7) { x /= L; y /= L; z /= L; } else { x = 0; y = 1; z = 0; }
      V[q + 3] = x; V[q + 4] = y; V[q + 5] = z;
    }
    // soft：把法線往一個圓潤的形狀靠，臉上才不會有碎影
    if (soft) for (let q = base * STRIDE; q < (base + cols * rows) * STRIDE; q += STRIDE) {
      const s = soft([V[q], V[q + 1], V[q + 2]]), sg = V[q + 3] * s[0] + V[q + 4] * s[1] + V[q + 5] * s[2] < 0 ? -1 : 1, w = s[3], x = V[q + 3] * sg * (1 - w) + s[0] * w, y = V[q + 4] * sg * (1 - w) + s[1] * w, z = V[q + 5] * sg * (1 - w) + s[2] * w, L = Math.sqrt(x * x + y * y + z * z) || 1;
      V[q + 3] = x / L; V[q + 4] = y / L; V[q + 5] = z / L;
    }
    const I = this.i; let k = this.k;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * cols + i, b = a + 1, c = a + cols, d = c + 1; I[k++] = a; I[k++] = b; I[k++] = c; I[k++] = b; I[k++] = d; I[k++] = c; }
    this.n += cols * rows; this.k = k;
  }
  // 橢球
  ball(F, [x, y, z], [rx, ry, rz], o = {}) {
    const n = o.seg || 12;
    this.sheet(n, Math.max(6, n >> 1), (u, v, p) => { const a = u * Math.PI * 2, b = v * Math.PI, s = Math.sin(b); p[0] = x + Math.cos(a) * s * rx; p[1] = y + Math.cos(b) * ry; p[2] = z + Math.sin(a) * s * rz; }, { ...o, F, wrap: true });
  }
  // 車旋：輪廓 [[半徑, 高度], …]，繞 F 的 y 軸
  lathe(F, prof, o = {}) {
    const n = prof.length - 1, sq = o.flat || 1;
    this.sheet(o.seg || 16, n, (u, v, p) => { const q = prof[Math.round(v * n)], a = u * Math.PI * 2; p[0] = Math.cos(a) * q[0]; p[1] = q[1]; p[2] = Math.sin(a) * q[0] * sq; }, { ...o, F, wrap: true });
  }
  // 沿曲線的管：pts 為控制點，rad(v) 回傳半徑或 [兩軸半徑]
  tube(pts, rad, o = {}) {
    const n = o.rows || Math.max(6, pts.length * 4), seg = o.seg || 8, path = curve(pts, n), up0 = o.up || [0, 0, 1];
    let side = up0;
    const fr = path.map((c, i) => { const t = norm(sub(path[Math.min(n, i + 1)], path[Math.max(0, i - 1)])); let s = sub(side, [t[0] * dot(side, t), t[1] * dot(side, t), t[2] * dot(side, t)]); if (Math.hypot(...s) < 0.05) s = cross(t, [0.3, 1, 0.2]); s = norm(s); side = s; return [c, s, cross(t, s)]; });
    this.sheet(seg, n, (u, v, p) => { const [c, s, w] = fr[Math.round(v * n)], a = u * Math.PI * 2, q = rad(v, a), ra = Array.isArray(q) ? q[0] : q, rb = Array.isArray(q) ? q[1] : q, x = Math.cos(a) * ra, y = Math.sin(a) * rb; p[0] = c[0] + s[0] * x + w[0] * y; p[1] = c[1] + s[1] * x + w[1] * y; p[2] = c[2] + s[2] * x + w[2] * y; }, { ...o, F: null, wrap: true });
  }
  // 平面圖形推出厚度；中央鼓起 dome，刀劍就有劍脊
  slab(F, pts, depth, o = {}) {
    const n = pts.length, cx = pts.reduce((s, p) => s + p[0], 0) / n, cy = pts.reduce((s, p) => s + p[1], 0) / n, dome = o.dome || 0, [mx, my] = o.mid || [cx, cy];
    for (const s of [1, -1]) this.sheet(n, 1, (u, v, p) => { const q = pts[Math.round(u * n) % n]; p[0] = v ? q[0] : o.ridge ? o.ridge(q)[0] : mx; p[1] = v ? q[1] : o.ridge ? o.ridge(q)[1] : my; p[2] = s * (v ? depth / 2 : depth / 2 + dome); }, { ...o, F });
    this.sheet(n, 1, (u, v, p) => { const q = pts[Math.round(u * n) % n]; p[0] = q[0]; p[1] = q[1]; p[2] = (v - 0.5) * depth; }, { ...o, F });
  }
  box(F, [x, y, z], [a, b, c], o = {}) { this.slab(turn(F, [x, y, z]), [[-a, -b], [a, -b], [a, b], [-a, b]], c * 2, o); }
  // 布條：沿曲線的薄片，wide(v) 為半寬，axis 為展開方向
  strip(pts, wide, axis, o = {}) {
    const n = o.rows || pts.length * 4, path = curve(pts, n);
    this.sheet(o.cols || 2, n, (u, v, p) => { const c = path[Math.round(v * n)], w = (u - 0.5) * 2 * (typeof wide === 'function' ? wide(v) : wide), A = typeof axis === 'function' ? axis(v) : axis; p[0] = c[0] + A[0] * w; p[1] = c[1] + A[1] * w; p[2] = c[2] + A[2] * w; }, { ...o, F: null });
  }
}

// 通過所有控制點的平滑曲線
export function curve(pts, n) {
  const m = pts.length - 1, out = [];
  if (m === 1) { for (let i = 0; i <= n; i++) out.push(mixv(pts[0], pts[1], i / n)); return out; }
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * m, k = Math.min(m - 1, Math.floor(t)), f = t - k, a = pts[Math.max(0, k - 1)], b = pts[k], c = pts[k + 1], d = pts[Math.min(m, k + 2)], f2 = f * f, f3 = f2 * f;
    out.push([0, 1, 2].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f3)));
  }
  return out;
}
export { STRIDE };
