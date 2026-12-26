// 道具：背上、腰間、手上的東西，以及各式頭飾。都用人形 100 單位座標，腳底為原點、面向右。
import { mix, rgba } from './util.js';
import { body } from './brush.js';

const TAU = Math.PI * 2;
const poly = (ctx, color, pts) => { ctx.fillStyle = color; ctx.beginPath(); pts.forEach((q, i) => (i ? (q.length === 4 ? ctx.quadraticCurveTo(...q) : ctx.lineTo(...q)) : ctx.moveTo(...q))); ctx.closePath(); ctx.fill(); };
const pen = (ctx, color, w, pts) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach((q, i) => (i ? (q.length === 4 ? ctx.quadraticCurveTo(...q) : ctx.lineTo(...q)) : ctx.moveTo(...q))); ctx.stroke(); };
const disc = (ctx, color, x, y, rx, ry = rx, rot = 0) => { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); ctx.fill(); };
const ring = (ctx, color, w, x, y, r) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); };
const WOOD = '#6b4a2c', BAMBOO = '#7fa05a', PAPER = '#efe5c8', RED = '#b8402c';
const at = (ctx, x, y, a, fn) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); fn(); ctx.restore(); };

const gourd = (ctx, C, x, y, s, color) => { disc(ctx, color, x, y, s, s); disc(ctx, color, x, y - s * 1.35, s * 0.66, s * 0.66); pen(ctx, C.gold, s * 0.2, [[x - s * 0.5, y - s * 0.82], [x + s * 0.5, y - s * 0.82]]); pen(ctx, WOOD, s * 0.3, [[x, y - s * 1.95], [x, y - s * 2.25]]); disc(ctx, 'rgba(255,255,255,.3)', x - s * 0.35, y - s * 0.2, s * 0.2, s * 0.4); };
const hilt = (ctx, C, x, y, a, tassel) => at(ctx, x, y, a, () => { pen(ctx, C.dark, 4.6, [[0, 0], [0, 64]]); pen(ctx, C.steel, 1, [[-1.2, 4], [-1.2, 60]]); poly(ctx, C.gold, [[-5, -1], [5, -1], [4, 2.4], [-4, 2.4]]); pen(ctx, C.dark, 3, [[0, -2], [0, -11]]); disc(ctx, C.gold, 0, -12.4, 2); if (tassel) pen(ctx, tassel, 1.6, [[0, -12], [-6, -10, -8, -1]]); });

// ---------- 背上 ----------
export const BACK = {
  sword(ctx, C, fit, cr) { hilt(ctx, C, -15, -84 + cr, -0.42, fit.trim); },
  twin(ctx, C, fit, cr) { hilt(ctx, C, -13, -88 + cr, -0.3, RED); hilt(ctx, C, -22, -76 + cr, -0.72, fit.trim); },
  // 玄鐵重劍：無鋒，像一塊門板
  heavy(ctx, C, fit, cr) { at(ctx, -14, -92 + cr, -0.36, () => { poly(ctx, '#2a2d34', [[-6, 0], [6, 0], [6.4, 84], [0, 90], [-6.4, 84]]); pen(ctx, '#6a707a', 1.2, [[-3, 4], [-3, 80]]); poly(ctx, '#474c55', [[-9, -3], [9, -3], [9, 2], [-9, 2]]); pen(ctx, '#5b4632', 4.4, [[0, -4], [0, -18]]); disc(ctx, '#474c55', 0, -20, 3); }); },
  bow(ctx, C, fit, cr) { pen(ctx, WOOD, 3.4, [[-8, -106 + cr], [-38, -92 + cr, -28, -62], [-24, -36, -6, -24]]); pen(ctx, '#e8dcc0', 0.8, [[-8, -106 + cr], [-6, -24]]); for (const i of [0, 1, 2]) { pen(ctx, '#8d6a42', 1.4, [[-13 - i * 3, -60], [-17 - i * 4, -92 + cr]]); poly(ctx, i % 2 ? RED : '#e8dcc0', [[-15.5 - i * 4, -92 + cr], [-19 - i * 4, -94 + cr], [-17 - i * 4, -84 + cr]]); } },
  biggourd(ctx, C, fit, cr) { gourd(ctx, C, -18, -56 + cr, 12, '#b0402a'); pen(ctx, WOOD, 1.6, [[-16, -70 + cr], [2, -72 + cr]]); },
  chest(ctx, C, fit, cr) { poly(ctx, WOOD, [[-32, -78 + cr], [-10, -80 + cr], [-10, -44], [-32, -42]]); for (let j = 0; j < 3; j++) { pen(ctx, '#a07a48', 1, [[-31, -68 + cr + j * 10], [-11, -69 + cr + j * 10]]); for (const x of [-26, -16]) disc(ctx, C.gold, x, -73 + cr + j * 10, 1.1); } pen(ctx, '#a07a48', 2, [[-21, -79 + cr], [-21, -43]]); },
  books(ctx, C, fit, cr) { poly(ctx, '#8a6a3e', [[-29, -86 + cr], [-9, -87 + cr], [-9, -46], [-29, -45]]); for (let j = 0; j < 4; j++) poly(ctx, [PAPER, '#4f7f8a', PAPER, '#a8573a'][j], [[-27, -83 + cr + j * 9], [-11, -84 + cr + j * 9], [-11, -78 + cr + j * 9], [-27, -77 + cr + j * 9]]); pen(ctx, WOOD, 1.6, [[-31, -90 + cr], [-19, -98 + cr], [-6, -90 + cr]]); },
  qin(ctx, C, fit, cr) { at(ctx, -20, -98 + cr, -0.34, () => { poly(ctx, '#3a2418', [[-5.5, 0], [5.5, 0], [6.5, 40, 4.5, 78], [-4.5, 78], [-6.5, 40, -5.5, 0]]); for (const x of [-2.6, 0, 2.6]) pen(ctx, '#d9c79a', 0.6, [[x, 4], [x, 74]]); for (let j = 0; j < 7; j++) disc(ctx, C.gold, 4.2, 12 + j * 8, 0.8); }); },
  // 鏢旗
  flag(ctx, C, fit, cr) { pen(ctx, WOOD, 2, [[-10, -44], [-17, -118 + cr]]); poly(ctx, fit.trim, [[-17, -117 + cr], [-34, -114 + cr, -48, -106 + cr], [-34, -101 + cr, -15, -96 + cr]]); pen(ctx, fit.silk, 1.4, [[-17, -114 + cr], [-32, -111 + cr, -43, -106 + cr]]); disc(ctx, C.gold, -17.2, -119 + cr, 2); },
  banner(ctx, C, fit, cr) { pen(ctx, WOOD, 2, [[-10, -40], [-15, -122 + cr]]); poly(ctx, fit.trim, [[-15, -121 + cr], [-34, -119 + cr], [-32, -78 + cr], [-24, -84 + cr], [-13, -80 + cr]]); ring(ctx, fit.silk, 1.6, -24, -104 + cr, 5); disc(ctx, fit.silk, -24, -104 + cr, 2); },
  umbrella(ctx, C, fit, cr) { at(ctx, -14, -96 + cr, -0.4, () => { poly(ctx, RED, [[0, -4], [5, 8], [3.6, 52], [-3.6, 52], [-5, 8]]); pen(ctx, WOOD, 2, [[0, 52], [0, 64]]); disc(ctx, C.gold, 0, -5, 1.8); }); },
  // 五輪：金銀銅鐵鉛
  wheels(ctx, C, fit, cr) { ['#e6b84f', '#d8dee2', '#b87a4a', '#5a5f68', '#8a8f9a'].forEach((c, i) => { const a = -2.7 + i * 0.52, x = -6 + Math.cos(a) * 34, y = -74 + cr + Math.sin(a) * 34; ring(ctx, c, 2.6, x, y, 8.4); for (let k = 0; k < 6; k++) { const b = (k / 6) * TAU; pen(ctx, c, 1.6, [[x + Math.cos(b) * 8.4, y + Math.sin(b) * 8.4], [x + Math.cos(b) * 11.4, y + Math.sin(b) * 11.4]]); } }); },
};

// ---------- 腰間（原點為腰帶前側） ----------
export const WAISTS = {
  keys(ctx, C) { ring(ctx, C.gold, 1.2, 0, 3, 3.2); for (const i of [-1, 0, 1]) { pen(ctx, C.gold, 1.5, [[i * 1.6, 6], [i * 3.4, 15]]); pen(ctx, C.gold, 1.2, [[i * 3.4, 14], [i * 3.4 + 2.4, 13.6]]); } },
  gourd(ctx, C) { gourd(ctx, C, 1, 12, 5.4, '#b0402a'); },
  flute(ctx, C) { pen(ctx, C.dark, 4, [[-9, 10], [20, -14]]); pen(ctx, '#a9d6b8', 2.8, [[-9, 10], [20, -14]]); pen(ctx, RED, 1.4, [[-7, 9], [-11, 14, -8, 22]]); },
  jade(ctx, C) { pen(ctx, C.gold, 1, [[0, 0], [0, 5]]); disc(ctx, '#9fe0c8', 0, 8.6, 3.6); disc(ctx, C.dark, 0, 8.6, 1.1); pen(ctx, C.gold, 1, [[0, 12], [0, 20]]); },
  tassel(ctx, C, fit) { disc(ctx, C.gold, 0, 3, 2); for (const i of [-1, 0, 1]) pen(ctx, fit.trim, 1.3, [[0, 4], [i * 2.4, 11, i * 2.8, 20]]); },
  token(ctx, C, fit) { poly(ctx, C.gold, [[-4.4, 2], [0, -0.6], [4.4, 2], [4, 15], [-4, 15]]); poly(ctx, fit.trim, [[-2.4, 5], [2.4, 5], [2.4, 12], [-2.4, 12]]); },
  beads(ctx, C) { for (let i = 0; i < 9; i++) { const a = Math.PI * (i / 8); disc(ctx, '#5a3420', -Math.cos(a) * 6, 2 + Math.sin(a) * 13, 1.7); } },
  bagua(ctx, C) { disc(ctx, '#f0ead8', 0, 7, 5.6); ctx.fillStyle = C.dark; ctx.beginPath(); ctx.arc(0, 7, 5.6, -Math.PI / 2, Math.PI / 2); ctx.arc(0, 9.8, 2.8, Math.PI / 2, -Math.PI / 2, true); ctx.arc(0, 4.2, 2.8, Math.PI / 2, -Math.PI / 2); ctx.fill(); ring(ctx, C.gold, 1, 0, 7, 5.8); },
  flame(ctx) { poly(ctx, '#d8401f', [[0, 17], [-7, 13, -5, 6], [-3, 9, -1, 8], [-4, 2, 1, -4], [1, 3, 5, 5], [8, 13, 0, 17]]); poly(ctx, '#f6c14a', [[0, 16], [-3, 12, 0, 8], [4, 12, 0, 16]]); },
  snake(ctx) { pen(ctx, '#2c4a22', 4, [[-6, 1], [6, 5, 1, 11], [-5, 16, 4, 21]]); pen(ctx, '#8fbf4a', 2.4, [[-6, 1], [6, 5, 1, 11], [-5, 16, 4, 21]]); disc(ctx, '#8fbf4a', 5, 21.6, 2.4, 1.8); },
  ring(ctx, C) { ring(ctx, C.gold, 1.8, 0, 7, 4.6); disc(ctx, '#7fc4e6', 0, 2.6, 1.8); },
  pouch(ctx, C, fit) { poly(ctx, fit.trim, [[-3, 3], [3, 3], [7, 10, 4, 15], [-4, 15], [-7, 10, -3, 3]]); pen(ctx, C.gold, 1.2, [[-3.4, 4], [3.4, 4]]); },
  coin(ctx, C) { for (const j of [0, 1, 2]) { disc(ctx, C.gold, 0, 4 + j * 6, 3.4); ctx.fillStyle = C.dark; ctx.fillRect(-1, 3 + j * 6, 2, 2); } },
  dagger(ctx, C) { at(ctx, 0, 0, -0.5, () => { pen(ctx, C.dark, 4, [[0, 2], [0, 17]]); pen(ctx, C.gold, 2.4, [[-3, 1.4], [3, 1.4]]); pen(ctx, RED, 2.4, [[0, 0], [0, -6]]); }); },
  bell(ctx, C) { for (const x of [-3, 3]) { disc(ctx, C.gold, x, 6 + Math.abs(x - 3) * 0.5, 2.6); disc(ctx, C.dark, x, 7.4 + Math.abs(x - 3) * 0.5, 0.8); } },
};

// ---------- 手持（原點為手心） ----------
export const HOLDS = {
  fan(ctx, C, fit) { at(ctx, 0, 0, 0.25, () => { for (let i = 0; i < 7; i++) at(ctx, 0, 0, -1.05 + i * 0.3, () => { poly(ctx, i % 2 ? '#f4ecd8' : fit.trim, [[-0.6, 0], [-3.4, -21], [3.4, -21], [0.6, 0]]); }); pen(ctx, WOOD, 1.2, [[0, 2], [-18, -11]]); }); },
  featherfan(ctx, C) { for (let i = 0; i < 7; i++) at(ctx, 1, 1, -0.75 + i * 0.25, () => { disc(ctx, i % 2 ? '#ffffff' : '#dfe3e2', 0, -17, 3.6, 13); pen(ctx, '#9aa0a0', 0.6, [[0, -6], [0, -28]]); }); pen(ctx, WOOD, 2.4, [[0, 6], [1, -4]]); },
  palmfan(ctx, C) { pen(ctx, '#8d6a42', 2, [[-1, 7], [3, -8]]); disc(ctx, '#c9ac6a', 7, -18, 12, 12.6, 0.2); for (const a of [-0.8, -0.4, 0, 0.4, 0.8]) pen(ctx, '#94783e', 0.8, [[4, -8], [7 + Math.sin(a) * 11, -18 - Math.cos(a) * 11]]); },
  whisk(ctx, C, fit, t) { const w = Math.sin(t * 0.002) * 2; pen(ctx, WOOD, 2.4, [[-3, 8], [7, -16]]); disc(ctx, C.gold, 7.4, -17, 2); for (let i = 0; i < 6; i++) pen(ctx, i % 2 ? '#ffffff' : '#d9dde0', 1.3, [[8, -18], [22 + i, -24 + i * 2, 19 + i * 1.4 + w, 6 + i * 1.6]]); },
  broom(ctx) { pen(ctx, BAMBOO, 2.6, [[-4, -40], [6, 34]]); for (let i = 0; i < 9; i++) pen(ctx, i % 2 ? '#8a6a3a' : '#a8854a', 1.6, [[6, 30], [2 + i * 1.6, 40, -4 + i * 3.6, 46]]); pen(ctx, RED, 2, [[3.6, 32], [9, 31]]); },
  cane(ctx) { pen(ctx, WOOD, 3, [[1, 45], [0, -8], [0, -17, 8, -15], [11, -13, 9, -8]]); },
  pole(ctx, C) { pen(ctx, C.dark, 5, [[2, 45], [0, -62]]); pen(ctx, '#8d6a42', 3.4, [[2, 45], [0, -62]]); for (const y of [-58, 40]) pen(ctx, C.gold, 4.6, [[y > 0 ? 1.8 : 0, y], [y > 0 ? 1.9 : 0, y + 4]]); },
  greenstaff(ctx) { pen(ctx, '#3f6f3a', 3.6, [[2, 45], [-1, -44]]); pen(ctx, '#8fc46a', 2, [[1.6, 45], [-1.4, -44]]); for (const y of [-28, -8, 12, 30]) pen(ctx, '#3f6f3a', 4, [[-1, y], [2, y]]); },
  // 蛇頭鐵杖：雙蛇盤纏
  snakestaff(ctx) { pen(ctx, '#3a3f48', 4, [[2, 45], [0, -44]]); for (const s of [-1, 1]) { pen(ctx, '#7fa04a', 2.8, [[0, 20], [s * 9, 10, 0, 0], [-s * 9, -10, 0, -22], [s * 10, -34, s * 9, -46]]); disc(ctx, '#7fa04a', s * 10, -49, 3.6, 2.6, s * 0.4); pen(ctx, RED, 1, [[s * 13, -49], [s * 18, -51]]); } },
  yoke(ctx, C) { pen(ctx, WOOD, 2.6, [[-52, -26], [-12, -34, 22, -26]]); for (const x of [-50, 20]) { pen(ctx, '#d9c79a', 0.8, [[x, -26], [x - 7, 6]]); pen(ctx, '#d9c79a', 0.8, [[x, -26], [x + 7, 6]]); poly(ctx, '#a8854a', [[x - 10, 6], [x + 10, 6], [x + 7, 20], [x - 7, 20]]); for (const [i, c] of [[-5, RED], [0, C.gold], [5, '#7fa05a']]) disc(ctx, c, x + i, 4.4, 3.4); } },
  branch(ctx) { pen(ctx, WOOD, 2, [[-3, 6], [10, -16, 17, -34]]); pen(ctx, WOOD, 1.2, [[10, -18], [18, -20]]); disc(ctx, '#7fa05a', 19, -21, 2.6, 1.6, 0.4); disc(ctx, '#7fa05a', 16, -36, 2.6, 1.6, 1.2); },
  needle(ctx) { pen(ctx, '#f4f8ff', 1.1, [[2, -2], [13, -9]]); pen(ctx, '#e0402f', 0.8, [[2, -2], [-10, 12, -22, 4], [-34, -4, -30, 16]]); },
  cup(ctx, C) { poly(ctx, PAPER, [[-1, -7], [8, -7], [7, 0, 3.5, 0], [0, 0, -1, -7]]); disc(ctx, '#a8432f', 3.5, -7, 4, 1.2); pen(ctx, C.gold, 0.8, [[-1, -7], [8, -7]]); },
  drumstick(ctx) { pen(ctx, PAPER, 2, [[0, 2], [5, -5]]); disc(ctx, '#a8602c', 9, -10, 6.4, 5, -0.8); disc(ctx, 'rgba(255,220,160,.5)', 7.6, -12, 2, 1.2, -0.8); },
  camellia(ctx) { pen(ctx, '#4f7f4a', 1.4, [[0, 4], [4, -8]]); for (let i = 0; i < 6; i++) disc(ctx, i % 2 ? '#e88a9a' : '#d8566a', 5 + Math.cos(i) * 3.6, -11 + Math.sin(i) * 3.6, 3.2); disc(ctx, '#f0c65a', 5, -11, 1.7); },
  flower(ctx, C, fit, t) { HOLDS.camellia(ctx, C, fit, t); },
  flameblade(ctx, C, fit, t) { const w = Math.sin(t * 0.006) * 2; poly(ctx, 'rgba(240,120,50,.85)', [[-2, 0], [12, -8, 24 + w, -26], [26, -10, 6, 4]]); poly(ctx, 'rgba(255,214,120,.9)', [[1, 0], [11, -6, 18 + w, -17], [18, -7, 6, 2]]); },
  beads(ctx) { for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; disc(ctx, '#5a3420', 1 + Math.sin(a) * 5.6, 11 - Math.cos(a) * 11, 1.7); } pen(ctx, RED, 1.4, [[1, 22], [1, 29]]); },
  carving(ctx) { poly(ctx, '#a8784a', [[-2, -1], [4, -1], [5, -12], [-3, -12]]); disc(ctx, '#a8784a', 1, -15, 3.2); pen(ctx, '#e8eef2', 1.8, [[5, -4], [15, -11]]); },
  dice(ctx) { for (const [x, y] of [[2, -8], [9, -12]]) { ctx.fillStyle = '#f6f0e0'; ctx.fillRect(x, y, 5.4, 5.4); disc(ctx, RED, x + 2.7, y + 2.7, 1.1); } },
  brush(ctx) { pen(ctx, WOOD, 2, [[-3, 7], [6, -14]]); poly(ctx, '#17141c', [[4.4, -13], [7.8, -15], [9.6, -23]]); },
  book(ctx) { poly(ctx, '#4f6f8a', [[-3, 2], [10, -3], [14, -17], [1, -13]]); poly(ctx, PAPER, [[0, -1], [10, -5], [13, -15], [3, -12]]); },
  abacus(ctx) { poly(ctx, WOOD, [[-4, -14], [15, -18], [17, -5], [-2, -1]]); for (let i = 0; i < 4; i++) { pen(ctx, PAPER, 0.7, [[0 + i * 4, -14 - i * 0.8], [1.6 + i * 4, -3 - i * 0.8]]); disc(ctx, '#d9a441', 0.7 + i * 4, -9 - i * 0.8 + (i % 2) * 2, 1.4); } },
  lantern(ctx, C, fit, t) { const g = ctx.createRadialGradient(13, 8, 1, 13, 8, 22); g.addColorStop(0, 'rgba(255,190,100,.55)'); g.addColorStop(1, 'rgba(255,190,100,0)'); ctx.fillStyle = g; ctx.fillRect(-9, -14, 44, 44); pen(ctx, WOOD, 1.8, [[-3, 4], [13, -8]]); pen(ctx, WOOD, 0.8, [[13, -8], [13, 1]]); disc(ctx, '#d8502c', 13, 8 + Math.sin(t * 0.002) * 0.5, 6, 7); disc(ctx, '#ffd9a0', 13, 8, 2.8, 4.4); },
  rod(ctx) { pen(ctx, BAMBOO, 2, [[-6, 10], [16, -30, 44, -46]]); pen(ctx, 'rgba(240,240,240,.6)', 0.7, [[44, -46], [46, 30]]); },
  erhu(ctx) { pen(ctx, '#4a2a1a', 2, [[2, 16], [-4, -38]]); poly(ctx, '#6b3a22', [[-2, 8], [8, 7], [9, 17], [-1, 18]]); pen(ctx, '#e8dcc0', 0.6, [[-3, -34], [4, 9]]); pen(ctx, '#8d6a42', 1.2, [[-12, 4], [16, 0]]); for (const y of [-34, -29]) pen(ctx, '#4a2a1a', 1.6, [[-4, y], [-10, y - 1]]); },
  jadeflute(ctx) { pen(ctx, '#6fae8c', 3, [[-12, 8], [18, -12]]); pen(ctx, RED, 1.4, [[-11, 8], [-14, 16]]); },
  hammer(ctx) { pen(ctx, WOOD, 3, [[-4, 10], [8, -18]]); poly(ctx, '#5a5f68', [[0, -24], [15, -17], [11, -9], [-4, -16]]); },
  hoe(ctx) { pen(ctx, WOOD, 2.8, [[4, 45], [-4, -46]]); poly(ctx, '#7a808a', [[-5, -46], [12, -42], [14, -34], [-3, -41]]); },
};

// ---------- 頭飾（原點在臉中心） ----------
const lock = (ctx, color, pts) => poly(ctx, color, pts);
export const HEADS = {
  // 披髮：亂髮垂到肩下
  loose(ctx, C, fit, sway, p) { lock(ctx, C.hair, [[6, -6], [4, -14, -4, -12.6], [-13, -10, -12, 4], [-17, 14, -13 - p.step * 4 + sway, 26], [-9, 20, -8, 24 + sway], [-6, 16, -4, 20], [-3, 6, -3.4, -2], [0, -6, 6, -6]]); pen(ctx, C.hair, 1.8, [[5, -8], [9, -2, 7.4, 6]]); },
  tail(ctx, C, fit, sway, p) { disc(ctx, C.hair, -4, -13, 3.6, 3.4); pen(ctx, fit.trim, 2.2, [[-6.6, -14.4], [-3, -10.8]]); lock(ctx, C.hair, [[-6, -15], [-20 - p.step * 5, -18 + sway, -22 - p.step * 7, 8 + sway], [-15 - p.step * 3, -2, -4, -11]]); },
  long(ctx, C, fit, sway, p) { const w = fit.windhair ? 16 : 0; lock(ctx, C.hair, [[5, -9], [0, -13, -5, -11], [-14, -6, -12 - w * 0.4, 12], [-18 - w, 26 - w * 0.5 + sway, -15 - w * 1.4 - p.step * 5, 44 - w * 0.9], [-7 - w * 0.6, 30, -3, 8], [-4, -4, 5, -9]]); if (w) for (const i of [0, 1, 2]) pen(ctx, C.hair, 2, [[-9, -4 + i * 6], [-24 - i * 3, -2 + i * 5 + sway, -36 - i * 2, -10 + i * 9 + sway]]); pen(ctx, C.gold, 1.2, [[-8, -7.4], [5.6, -8.6]]); },
  mane(ctx, C, fit, sway) { for (let i = 0; i < 11; i++) { const a = -0.5 - i * 0.36, r = 15 + (i % 2) * 5; poly(ctx, C.hair, [[Math.cos(a - 0.24) * 7, -2 + Math.sin(a - 0.24) * 7], [Math.cos(a) * r - 2, -2 + Math.sin(a) * r + sway * 0.4], [Math.cos(a + 0.24) * 7, -2 + Math.sin(a + 0.24) * 7]]); } disc(ctx, C.hair, -3, -6, 8, 7); ctx.fillStyle = C.skin; ctx.beginPath(); ctx.ellipse(2.4, -1, 5, 6, 0, 0, TAU); ctx.fill(); },
  futou(ctx, C, fit, sway) { poly(ctx, mix(fit.silk, '#101218', 0.6), [[-9, -4], [-10, -13], [-5, -14], [-6, -22], [3, -22], [4, -15], [7.6, -14], [7.4, -6]]); pen(ctx, fit.trim, 1.4, [[-9, -6.6], [7.4, -8]]); for (const s of [0, 1]) pen(ctx, mix(fit.silk, '#101218', 0.5), 2, [[-8, -8], [-15 - s * 2, -4 + s * 3, -16 - s * 3, 10 + s * 5 + sway]]); },
  jade(ctx, C, fit) { disc(ctx, C.hair, -2.6, -13, 4, 3.4); poly(ctx, C.gold, [[-8.4, -11], [-9, -20], [-5, -17], [-2.4, -24], [0.4, -17.6], [4.4, -20.6], [3.6, -11.6]]); poly(ctx, '#9fe0c8', [[-4.6, -12.4], [-2.4, -18.6], [-0.2, -12.6]]); pen(ctx, C.gold, 1.2, [[-13, -10.4], [7.4, -12.6]]); },
  dragon(ctx, C) { poly(ctx, C.gold, [[-9, -8], [-11, -20], [-6, -15], [-6, -27], [-1, -18], [2, -31], [4, -18], [9, -25], [8, -9]]); poly(ctx, '#c23a2e', [[-1, -11], [1.6, -16], [4, -11], [1.6, -8]]); pen(ctx, C.gold, 1.6, [[-10, -10], [-17, -13, -19, -22]]); pen(ctx, C.dark, 0.8, [[-9, -11], [8, -12]]); },
  phoenix(ctx, C, fit, sway) { disc(ctx, C.hair, -3, -13, 4.6, 4); for (let i = 0; i < 5; i++) { const a = -2.5 + i * 0.42; pen(ctx, C.gold, 1.8, [[-1, -13], [Math.cos(a) * 18 - 1, -13 + Math.sin(a) * 18]]); disc(ctx, i % 2 ? fit.trim : '#e0503f', Math.cos(a) * 19 - 1, -13 + Math.sin(a) * 19, 2); } pen(ctx, C.gold, 2, [[-9, -9], [7.4, -10.4]]); for (const i of [0, 1, 2]) disc(ctx, C.gold, 7.6, -7 + i * 3.2 + sway * 0.2, 1); },
  lotus(ctx, C) { disc(ctx, C.hair, -3, -12.6, 4, 3.4); for (const a of [-0.8, 0.8, -0.4, 0.4, 0]) at(ctx, -2.4, -14, a, () => { disc(ctx, a ? '#f3cdd8' : '#fff2f4', 0, -7, 2.8, 7); }); pen(ctx, C.gold, 1.4, [[-8, -13], [3, -14]]); },
  flower(ctx, C, fit, sway) { lock(ctx, C.hair, [[5.6, -6], [2, -15, -5, -13], [-13, -10, -10, 8], [-5, 4, -3.4, -4]]); disc(ctx, C.hair, -5, -15, 5, 4); for (let i = 0; i < 6; i++) disc(ctx, i % 2 ? '#e8394a' : '#b8202f', -8 + Math.cos(i * 1.05) * 3.6, -8 + Math.sin(i * 1.05) * 3.6, 3); disc(ctx, C.gold, -8, -8, 1.6); pen(ctx, C.gold, 1.2, [[-12, -18], [4, -17]]); for (const i of [0, 1]) disc(ctx, C.gold, -13, -14 + i * 4 + sway * 0.4, 1); },
  ringlet(ctx, C, fit, sway) { ctx.fillStyle = C.hair; disc(ctx, C.hair, -7, -13, 4.4, 4.8); disc(ctx, C.hair, 2, -14, 4, 4.4); ctx.strokeStyle = C.gold; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(-0.6, -8.4, 8, 2.6, -0.1, 0, TAU); ctx.stroke(); for (const s of [0, 1]) pen(ctx, C.hair, 2.6, [[-8, -4], [-15, 4 + s * 4, -11 - s * 4, 16 + s * 4 + sway]]); },
  turban(ctx, C, fit) { disc(ctx, mix(fit.trim, '#ffffff', 0.35), -1, -10, 10.6, 6.4, -0.12); disc(ctx, mix(fit.trim, '#ffffff', 0.2), -1, -14, 7.4, 5, -0.12); pen(ctx, rgba('#000000', 0.25), 1, [[-10, -8], [0, -15, 8.6, -12]]); disc(ctx, C.gold, 5.6, -11, 1.8); lock(ctx, mix(fit.trim, '#ffffff', 0.25), [[-9, -9], [-17, -2, -14, 12], [-9, 6, -6, -5]]); },
  hood(ctx, C, fit) { poly(ctx, mix(fit.silk, '#0c0e14', 0.35), [[7, -9], [3, -19, -6, -16], [-17, -12, -14, 10], [-6, 14, -2, 9], [-5, 0, 7, -9]]); },
  nun(ctx, C, fit) { poly(ctx, mix(fit.silk, '#22242a', 0.35), [[-10, 4], [-12, -14, 0, -15], [9, -14, 7.8, -6], [0, -8, -3, 0], [-4, 8, -10, 4]]); pen(ctx, mix(fit.silk, '#ffffff', 0.3), 1, [[-9, -5], [0, -11, 7.6, -7]]); },
  buddha(ctx, C) { disc(ctx, C.skin, 0, -5, 8, 8.4); for (let i = 0; i < 5; i++) { const x = -9 + i * 4.4; poly(ctx, i % 2 ? '#c23a2e' : C.gold, [[x, -8], [x - 1, -18, x + 2.2, -23], [x + 5.4, -18, x + 4.4, -8]]); disc(ctx, '#9fe0c8', x + 2.2, -14, 1); } pen(ctx, C.gold, 1.6, [[-9.6, -8], [9, -9]]); },
  // 腦門微陷，像一只碟子
  dish(ctx, C) { poly(ctx, C.skin, [[-8, -4], [-9.4, -14], [-4, -12, 0, -10.6], [4, -12, 8.6, -14.6], [7.4, -4]]); disc(ctx, '#8c4a36', 0, -12, 1); ring(ctx, C.gold, 1.4, -7.6, 3, 2.6); },
  silver(ctx, C, fit, sway) { disc(ctx, C.hair, -2.6, -12, 5, 4); poly(ctx, C.steel, [[-11, -8], [-9, -13], [8, -14], [9, -9]]); for (let i = 0; i < 5; i++) pen(ctx, C.steel, 1.4, [[-8 + i * 4, -13], [-12 + i * 6, -24 + Math.abs(i - 2) * 2]]); for (let i = 0; i < 6; i++) disc(ctx, C.steel, -9 + i * 3.4, -5.6 + sway * 0.2, 1.1); },
  pearl(ctx, C, fit) { poly(ctx, mix(fit.trim, '#101218', 0.25), [[-9, -5], [-9.6, -14], [-4, -17, 0, -17], [6, -17, 8, -7]]); pen(ctx, C.gold, 2.4, [[-9.4, -6.4], [8, -8]]); disc(ctx, '#ffffff', 4.6, -12, 2.6); disc(ctx, C.dark, 3.8, -12.8, 0.6); pen(ctx, C.hair, 2.6, [[-9, -2], [-14, 10, -11, 26]]); },
  horned(ctx, C) { poly(ctx, '#3a3530', [[-10, 5], [-11, -14, 0, -15], [9, -14, 8, -5], [-1, -5], [-3, 6]]); pen(ctx, C.gold, 2, [[-9, -7], [8, -8.4]]); for (const d of [-1, 1]) poly(ctx, C.gold, [[d * 5 - 2.6, -12], [d * 15, -15, d * 13, -29], [d * 9, -19, d * 5 + 2.6, -14]]); },
  // 帷帽：竹笠垂紗
  veilhat(ctx, C, fit, sway) { ctx.fillStyle = rgba('#f4f0e6', 0.42); ctx.beginPath(); ctx.moveTo(-17, -7); ctx.quadraticCurveTo(-18, 10, -15 + sway, 20); ctx.lineTo(14 + sway, 20); ctx.quadraticCurveTo(18, 8, 17, -7); ctx.fill(); body(ctx, { ...C, light: '#d9c48a', fill: '#a88a4a', dark: '#5a4822' }, (c) => { c.moveTo(-20, -6); c.quadraticCurveTo(-3, -13, 0, -21); c.quadraticCurveTo(4, -13, 21, -6); c.quadraticCurveTo(0, -2, -20, -6); c.closePath(); }, 30); },
};
// 頭飾頂端的高度（人形為 1），用來排名牌
export const HEAD_TOP = Object.freeze({ horned: 1.14, dragon: 1.16, phoenix: 1.16, jade: 1.09, buddha: 1.08, silver: 1.08, futou: 1.06, lotus: 1.06, veilhat: 1.05, crown: 1.1, bamboo: 1.1, helmet: 1.1, official: 1.1, pins: 1.1, mane: 1.05 });

// ---------- 主角的羅盤：每破一境多亮一圈 ----------
const RINGS = ['#e6c36a', '#7fc4d8', '#e6c36a', '#d8563a', '#e6c36a', '#7fc4a0', '#e6c36a', '#f4ecd0'];
export function drawCompass(ctx, realm, cr, t) {
  const n = Math.min(8, realm | 0);
  if (n < 1) return;
  const x = -3, y = -74 + cr, k = ctx.globalAlpha;
  ctx.save(); ctx.lineCap = 'butt';
  for (let i = 0; i < n; i++) {
    const r = 18 + i * 3.7, last = i === n - 1, tick = i % 2 === 1;
    ctx.globalAlpha = k * (last ? 0.95 : 0.5);
    ctx.strokeStyle = RINGS[i]; ctx.lineWidth = tick ? 2.4 : last ? 1.8 : 1.1;
    if (tick) { const step = (TAU * r) / 24; ctx.setLineDash([step * 0.34, step * 0.66]); ctx.lineDashOffset = t * 0.0016 * (i % 4 === 1 ? 1 : -1); } else ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  }
  // 最外圈的指針：緩緩擺向北方
  const r = 18 + (n - 1) * 3.7, a = -Math.PI / 2 + Math.sin(t * 0.0006) * 0.16;
  ctx.setLineDash([]); ctx.globalAlpha = k * 0.95;
  poly(ctx, '#d8402c', [[x + Math.cos(a) * (r + 5.5), y + Math.sin(a) * (r + 5.5)], [x + Math.cos(a - 0.09) * r, y + Math.sin(a - 0.09) * r], [x + Math.cos(a + 0.09) * r, y + Math.sin(a + 0.09) * r]]);
  ctx.restore();
}
