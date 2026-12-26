// 畫臉：五官用畫布細細畫成一張貼圖，再貼到頭上。
// 畫面座標 X 為 -1..1（臉寬）、Y 為 -1..1（下巴到頭頂），和頭部模型的 T 座標相同。
import { mix, rgba } from '../util.js';

const W = 512, H = 1024;
const TAU = Math.PI * 2;
const px = (x) => (x * 0.5 / 1.04 + 0.5) * W, py = (y) => (0.5 - y * 0.5 / 1.04) * H;
const KX = 0.5 / 1.04 * W, KY = 0.5 / 1.04 * H;

// 這張臉長什麼樣：身分決定大類，名字雜湊給細微差異，免得人人同一張臉
export function visage(fit, female) {
  const h = fit.h || 7, r = (n, a, b) => a + (((h >>> n) % 17) / 16) * (b - a), demon = fit.role === 'demon', old = !!fit.white && !fit.cast ? true : !!fit.white && (fit.beard > 0 || fit.role === 'elder' || fit.role === 'monk');
  const burly = fit.build === 'big' && !female, child = fit.role === 'child' || fit.build === 'girl';
  return {
    female, old, demon, burly, child, shut: !!fit.blind,
    open: (child ? 0.138 : female ? 0.092 : burly ? 0.068 : 0.074) * r(3, 0.92, 1.1), tilt: (female ? 0.044 : 0.04) * r(6, 0.6, 1.4) + (demon ? 0.02 : 0), wide: (child ? 0.262 : female ? 0.248 : 0.236) * r(9, 0.96, 1.04),
    iris: fit.glare ? '#c98a1e' : demon ? '#a8281c' : fit.eyes || ['#4a2f22', '#3a2a26', '#54382a', '#3d3a44', '#2f3f4e'][(h >>> 12) % 5],
    brow: fit.white ? '#b9b6b4' : fit.hair && !/^#[ef]/.test(fit.hair) ? mix(fit.hair, '#1a1418', 0.45) : '#241a1c', browT: (child ? 0.018 : female ? 0.02 : burly ? 0.046 : 0.036) * r(4, 0.9, 1.15), browUp: (child ? 0.024 : female ? 0.03 : 0.07) + (fit.frown || demon ? 0.05 : 0), frown: fit.frown || demon ? 0.045 : burly ? 0.02 : 0,
    lip: female ? (fit.pale ? '#c4606a' : '#c94f56') : demon ? '#8a3a40' : old ? '#b07a6c' : burly ? '#a86a58' : '#c27f76', smile: r(15, 0.004, 0.022) * (fit.frown || demon ? -0.4 : 1),
    mark: fit.mark || (fit.urna ? 'dot' : demon ? 'flame' : female && (fit.cast || h % 3 === 0) && !child ? ['petal', 'drop', 'flame'][h % 3] : fit.role === 'hero' && fit.realm > 0 ? 'drop' : null), markC: demon ? '#c4301e' : fit.role === 'hero' ? '#5fb0c8' : '#d0404a',
  };
}

export function paintFace(cv, V, skin, hair) {
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const warm = mix(skin, '#c4584a', 0.42), dusk = mix(skin, '#8a4a44', 0.55), lite = mix(skin, '#fff6ec', 0.6);
  g.fillStyle = skin; g.fillRect(0, 0, W, H);
  const blob = (x, y, rx, ry, c, a, rot = 0) => { g.save(); g.translate(px(x), py(y)); g.rotate(rot); g.scale(rx * KX, ry * KY); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, rgba(c, a)); q.addColorStop(0.5, rgba(c, a * 0.5)); q.addColorStop(1, rgba(c, 0)); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); };
  const path = (pts) => { g.beginPath(); pts.forEach((p, i) => (i === 0 ? g.moveTo(px(p[0]), py(p[1])) : p.length === 6 ? g.bezierCurveTo(px(p[0]), py(p[1]), px(p[2]), py(p[3]), px(p[4]), py(p[5])) : p.length === 4 ? g.quadraticCurveTo(px(p[0]), py(p[1]), px(p[2]), py(p[3])) : g.lineTo(px(p[0]), py(p[1])))); };
  const line = (pts, c, w, a = 1) => { path(pts); g.strokeStyle = rgba(c, a); g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(); };
  const f = V.female ? 1 : 0;
  // 膚色的冷暖起伏
  blob(0, 0.62, 0.7, 0.34, lite, 0.34); blob(0, 0.02, 0.1, 0.3, lite, 0.2); blob(0, -0.76, 0.24, 0.13, lite, 0.28);
  for (const s of [1, -1]) {
    blob(s * 0.98, 0.1, 0.34, 0.9, dusk, 0.36); blob(s * 0.86, -0.62, 0.42, 0.4, dusk, 0.28); // 側面與下頜收進去
    blob(s * 0.5, -0.2, 0.36, 0.17, V.female || V.child ? '#e2756c' : warm, V.child ? 0.46 : V.female ? 0.34 : 0.2, s * 0.3); blob(s * 0.55, -0.1, 0.22, 0.09, lite, 0.32, s * -0.3);
    blob(s * 0.17, 0.13, 0.12, 0.12, dusk, V.child ? 0.24 : 0.6); blob(s * 0.12, -0.05, 0.06, 0.24, dusk, V.child ? 0.1 : 0.34); // 眼窩內側與鼻側
    if (!V.child) { blob(s * 0.42, 0.125, 0.3, 0.05, dusk, f ? 0.3 : 0.5); blob(s * 0.62, -0.36, 0.16, 0.34, dusk, f ? 0.26 : 0.46, s * 0.42); blob(s * 0.6, -0.12, 0.2, 0.07, lite, 0.4, s * -0.35); blob(s * 0.36, -0.5, 0.12, 0.14, dusk, f ? 0.12 : 0.24); }
  }
  // 眼
  for (const s of [1, -1]) {
    const cx = 0.392, w = V.wide, o = V.open, t = V.tilt, X = (x) => s * (cx + x * w), Yb = 0.035;
    const inn = [X(-1), Yb - 0.026], out = [X(1), Yb + t], up = [X(-0.55), Yb + o * 1.12, X(0.42), Yb + o * 1.42 + t * 0.4], lo = [X(0.62), Yb - o * 0.62 + t * 0.3, X(-0.4), Yb - o * 0.78];
    // 眼影：眼尾最深
    blob(X(0.45), Yb + 0.055, 0.27, 0.11, V.female ? '#b4444a' : '#8a4a40', V.demon ? 0.62 : V.female ? 0.4 : 0.26, -s * 0.24); blob(X(1), Yb + t + 0.006, 0.13, 0.055, V.female ? '#b03a44' : '#7a4038', V.female ? 0.46 : 0.26, -s * 0.4); blob(X(0), Yb - 0.075, 0.2, 0.045, dusk, V.old ? 0.5 : 0.22);
    if (V.shut) { line([inn, [X(-0.3), Yb - o * 0.7, X(0.4), Yb - o * 0.5, ...out]], '#2a1a1c', 7); continue; }
    g.save(); path([inn, [...up, ...out], [...lo, ...inn]]); g.clip();
    const sc = g.createLinearGradient(0, py(Yb + o), 0, py(Yb - o * 0.7)); sc.addColorStop(0, '#b9a6a4'); sc.addColorStop(0.45, '#efe6e0'); sc.addColorStop(1, '#f6ece6'); g.fillStyle = sc; g.fillRect(0, 0, W, H);
    blob(X(-1), Yb - 0.02, 0.05, 0.03, '#d07a70', 0.7);
    // 虹膜：上深下亮，看向鏡頭這一側
    const ix = X(0.02) + 0.028, iy = Yb + o * 0.18, R = w * (V.child ? 0.54 : V.female ? 0.49 : 0.44) * KX, RY = R * 1.04, bx = px(ix), by = py(iy);
    g.save(); g.translate(bx, by); g.scale(1, RY / R);
    const ir = g.createLinearGradient(0, -R, 0, R); ir.addColorStop(0, mix(V.iris, '#08060a', 0.82)); ir.addColorStop(0.5, mix(V.iris, '#0c080a', 0.52)); ir.addColorStop(1, mix(V.iris, V.demon ? '#ffb05a' : '#d8a478', 0.4)); g.fillStyle = ir; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
    g.globalAlpha = 0.35; g.strokeStyle = mix(V.iris, '#ffe2b8', 0.55); g.lineWidth = 1; for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; g.beginPath(); g.moveTo(Math.cos(a) * R * 0.46, Math.sin(a) * R * 0.46); g.lineTo(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86); g.stroke(); } g.globalAlpha = 1;
    g.fillStyle = '#0a0608'; g.beginPath(); g.arc(0, -R * 0.04, R * 0.43, 0, TAU); g.fill(); g.strokeStyle = 'rgba(16,8,10,.85)'; g.lineWidth = R * 0.16; g.beginPath(); g.arc(0, 0, R * 0.95, 0, TAU); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.96)'; g.beginPath(); g.ellipse(-R * 0.34, -R * 0.36, R * 0.23, R * 0.28, 0.3, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,240,220,.6)'; g.beginPath(); g.arc(R * 0.36, R * 0.44, R * 0.14, 0, TAU); g.fill();
    g.restore();
    const sh = g.createLinearGradient(0, py(Yb + o * 1.15), 0, py(Yb + o * 0.3)); sh.addColorStop(0, 'rgba(36,18,22,.72)'); sh.addColorStop(1, 'rgba(36,18,22,0)'); g.fillStyle = sh; g.fillRect(0, 0, W, H); // 上瞼落在眼珠上的影
    g.restore();
    // 上睫：中段最厚，眼尾挑起
    const lash = V.old ? '#4a3a38' : '#1c1014', th = V.female ? 0.03 : 0.021, wing = V.female ? [X(1.26), Yb + t + 0.042] : [X(1.12), Yb + t + 0.016];
    path([[X(-1.02), Yb - 0.03], [X(-0.55), Yb + o * 1.12 + th * 0.5, X(0.42), Yb + o * 1.42 + t * 0.4 + th * 1.5, ...wing], [X(0.4), Yb + o * 1.36 + t * 0.4 - 0.004, X(-0.55), Yb + o * 1.04, X(-1.02), Yb - 0.03]]); g.fillStyle = lash; g.fill();
    // 雙眼皮、下睫與臥蠶
    if (!V.burly) line([[X(-0.72), Yb + o * 0.72 + 0.028], [X(-0.3), Yb + o * 1.3 + 0.04, X(0.5), Yb + o * 1.5 + t * 0.5 + 0.034, X(1.02), Yb + t + 0.05]], mix(dusk, '#5a2a28', 0.4), 2.6, V.old ? 0.75 : 0.55);
    line([[X(1), Yb + t], [X(0.62), Yb - o * 0.5 + t * 0.3, X(0.16), Yb - o * 0.55]], '#4a262a', 2.2, 0.62); line([[X(-0.6), Yb - o * 0.6 - 0.026], [X(0), Yb - o * 0.8 - 0.032, X(0.7), Yb - o * 0.4 - 0.016]], lite, 5, V.old ? 0.1 : 0.34);
    if (V.old) for (const [a, b] of [[0.03, 0.05], [0.0, 0.0], [-0.03, -0.045]]) line([[X(1.2), Yb + t + a], [X(1.5), Yb + t + b * 1.4, X(1.78), Yb + t + b * 2.6]], dusk, 2.4, 0.5);
    // 眉：一根根毛，眉頭淡、眉峰濃、眉尾收尖
    const bx0 = 0.15, bx1 = V.female ? 0.69 : 0.74, y0 = (V.child ? 0.24 : V.female ? 0.208 : 0.176) - V.frown + f * 0.008, pk = y0 + V.browUp + V.frown * 0.9, y1 = y0 + V.browUp * 0.62 + V.frown * 0.9, at = (q) => { const u = 1 - q; return [u * u * bx0 + 2 * u * q * (bx0 + (bx1 - bx0) * 0.6) + q * q * bx1, u * u * y0 + 2 * u * q * (pk + 0.022) + q * q * y1]; };
    const thick = (q) => V.browT * Math.min(1, 0.5 + q * 2) * (1 - Math.max(0, q - 0.5) / 0.5 * 0.94), top = [], bot = [];
    for (let i = 0; i <= 24; i++) { const q = i / 24, [x, y] = at(q), T = thick(q); top.push([s * x, y + T]); bot.unshift([s * x, y - T * 0.8]); }
    const bg = g.createLinearGradient(px(s * bx0), 0, px(s * bx1), 0); bg.addColorStop(0, rgba(V.brow, 0.12)); bg.addColorStop(0.22, rgba(V.brow, V.female ? 0.55 : 0.8)); bg.addColorStop(1, rgba(V.brow, V.female ? 0.75 : 0.95)); path([...top, ...bot]); g.fillStyle = bg; g.fill();
    for (let i = 0; i < 46; i++) { const q = i / 45, [x, y] = at(q), T = thick(q); line([[s * (x - 0.014), y - T * 0.6], [s * (x + 0.03), y + T * (0.9 + 0.25 * Math.sin(i * 9.7))]], V.brow, 1.5, 0.34 * Math.min(1, 0.3 + q * 2)); }
  }
  // 鼻：只用柔影交代，不畫線
  blob(0.09, 0, 0.08, 0.29, dusk, V.child ? 0.3 : 0.6); blob(-0.09, 0.05, 0.06, 0.2, dusk, 0.16); blob(-0.008, -0.17, 0.05, 0.045, '#fffaf2', 0.5); blob(0.004, 0.05, 0.034, 0.2, '#fffaf2', 0.2); blob(0, -0.265, 0.15, 0.04, dusk, 0.72);
  for (const s of [1, -1]) { blob(s * 0.062, -0.243, 0.034, 0.014, '#6a2c2a', 0.62, s * 0.4); blob(s * 0.125, -0.212, 0.026, 0.035, dusk, 0.32); }
  // 唇
  const ly = -0.47, lw = V.female ? 0.225 : V.burly ? 0.27 : 0.25, c = V.lip, sm = V.smile;
  blob(0, ly - 0.09, 0.16, 0.034, dusk, 0.62); blob(0, ly - 0.2, 0.2, 0.07, lite, 0.26); blob(0, ly + 0.075, 0.03, 0.05, warm, 0.24);
  const up = [[-lw, ly + sm], [-lw * 0.5, ly + 0.04, -0.034, ly + 0.062 - f * 0.004], [0, ly + 0.042], [0.034, ly + 0.062 - f * 0.004], [lw * 0.5, ly + 0.04, lw, ly + sm], [lw * 0.4, ly - 0.004, 0, ly - 0.002], [-lw * 0.4, ly - 0.004, -lw, ly + sm]];
  g.globalAlpha = V.female ? 0.92 : 0.62; path(up); g.fillStyle = mix(c, '#6a2028', 0.2); g.fill();
  path([[-lw * 0.94, ly + sm * 0.8], [-lw * 0.4, ly - 0.006, 0, ly - 0.004], [lw * 0.4, ly - 0.006, lw * 0.94, ly + sm * 0.8], [lw * 0.66, ly - 0.052 - f * 0.008, lw * 0.3, ly - 0.073 - f * 0.012, 0, ly - 0.073 - f * 0.012], [-lw * 0.3, ly - 0.073 - f * 0.012, -lw * 0.66, ly - 0.052 - f * 0.008, -lw * 0.94, ly + sm * 0.8]]); const lg = g.createLinearGradient(0, py(ly), 0, py(ly - 0.07)); lg.addColorStop(0, mix(c, '#6a2028', 0.12)); lg.addColorStop(0.6, mix(c, '#ffd2c8', 0.22)); lg.addColorStop(1, rgba(mix(c, skin, 0.4), 0.6)); g.fillStyle = lg; g.fill(); g.globalAlpha = 1;
  blob(-0.03, ly - 0.03, 0.06, 0.012, '#ffffff', V.female ? 0.55 : 0.2);
  line([[-lw, ly + sm], [-lw * 0.45, ly - 0.007, 0, ly + 0.002], [lw * 0.45, ly - 0.007, lw, ly + sm]], '#5a2226', 2.8, 0.72);
  // 年歲
  if (V.old) { for (const s of [1, -1]) { line([[s * 0.17, -0.2], [s * 0.26, -0.3, s * 0.265, -0.43]], dusk, 4, 0.5); line([[s * 0.1, 0.24], [s * 0.085, 0.3, s * 0.095, 0.34]], dusk, 3, 0.45); } for (const y of [0.43, 0.5, 0.57]) line([[-0.34, y], [0, y + 0.02, 0.34, y]], dusk, 3, 0.36); }
  if (V.burly && !V.old) { for (const s of [1, -1]) line([[s * 0.1, 0.2], [s * 0.085, 0.27, s * 0.1, 0.33]], dusk, 3.4, 0.5); blob(0, -0.72, 0.62, 0.34, '#4a3a3a', 0.2); }
  // 眉心印記
  if (V.mark) {
    const m = V.markC, y = 0.4; blob(0, y, 0.12, 0.08, m, 0.3);
    if (V.mark === 'dot') { g.fillStyle = m; g.beginPath(); g.ellipse(px(0), py(y - 0.02), 8, 10, 0, 0, TAU); g.fill(); } else {
      const leaf = (rot, L, w) => { g.save(); g.translate(px(0), py(y - 0.045)); g.rotate(rot); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(w, -L * 0.45, 0, -L); g.quadraticCurveTo(-w, -L * 0.45, 0, 0); g.fillStyle = m; g.fill(); g.restore(); };
      if (V.mark === 'petal') { leaf(0, 48, 13); leaf(0.75, 34, 11); leaf(-0.75, 34, 11); } else if (V.mark === 'drop') { leaf(0, 50, 12); g.fillStyle = m; g.beginPath(); g.arc(px(0), py(y - 0.075), 4, 0, TAU); g.fill(); } else { leaf(0, 60, 12); leaf(0.42, 40, 10); leaf(-0.42, 40, 10); }
    }
  }
  // 髮際：細細的絨髮往下淡出，不讓頭髮像剪紙貼上去
  if (hair) for (let i = 0; i < 150; i++) { const x = -0.98 + (i / 149) * 1.96, e = Math.abs(x), top = 0.74 - Math.max(0, e - 0.55) * 0.9, L = 0.08 + 0.07 * Math.abs(Math.sin(i * 7.3)) + Math.max(0, e - 0.7) * 0.4; line([[x * 0.97, top], [x * 0.985, top - L * 0.6, x * 1.01, top - L]], hair, 3.2, e > 0.7 ? 0.1 : 0.24); }
}

