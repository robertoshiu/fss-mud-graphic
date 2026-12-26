// 人物服裝：決定衣色、冠帽、鬍鬚、甲冑、體型與配件；同一個人永遠同一身。
// 要角照 cast.js 的設計；其他人依「自己的描述 > 門派 > 身分 > 名字雜湊」一層層疊上去。
import { mix, rgba } from './util.js';
import { body, rim } from './brush.js';
import { BUILD, CAST, SECT, STYLE } from './cast.js';
import { BACK, drawCompass, HEADS, HEAD_TOP, WAISTS } from './regalia.js';

const TAU = Math.PI * 2;
const { sin } = Math;
// 傳統色：衣料主色與相稱的腰帶、襟色
const SILK = [['#3f6f8f', '#d8c48a'], ['#5a7d5c', '#e2d7b0'], ['#7a5b86', '#d9c7e6'], ['#8c5a48', '#ecd2a6'], ['#4c5f7c', '#c9d6e6'], ['#9a7a3e', '#f0e2b8'], ['#547f7f', '#e8dcc0'], ['#6d4f63', '#e3b9b0'], ['#7f8a8f', '#5f86a8'], ['#a56f55', '#f3e0c4']];
const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

// 身分判斷：第一個命中為準
const ROLES = [
  ['corpse', /屍|僵/], ['child', /童|小兒|幼/], ['monk', /僧|佛|禪|羅漢|和尚|方丈|梵/], ['boatman', /船夫|艄公|渡者|漁|擺渡|老農|農夫|車夫|樵/], ['robber', /匪|劫修|盜|截胡|私販|刺客|殺手|死士|暗/],
  ['guard', /衛|將|卒|兵(?!器)|騎|甲士|統領|武師|驛|巡|守將|元帥/], ['smith', /匠|爐|鑄|煉器/], ['merchant', /掌櫃|商|販|店|拍賣|行商|管事|老闆|大娘|錢莊|當鋪/], ['demon', /魔|煞|鬼|妖|冥|幽|修羅|陰|血|羅剎|夜叉|邪/],
  ['elder', /老|祖|翁|叟|婆|尊者|道祖|太上|真君|天君/], ['clerk', /執事|判官|說書|教習|教頭|先生|書生|塾|大夫|郎中|師爺|廟祝/], ['fairy', /仙子|仙姑|聖女|宮主|娘|夫人/], ['daoist', /道人|道長|道士|真人|上人|散人|(?<![孩女漢夥弟公娘妹])子$/],
];
const cache = new Map();
// 仙俠行頭：把「式樣」展開成要穿戴的東西
function finery(o) {
  const cut = o.cut;
  if (cut === 'coat') { o.coat = true; o.cape = o.cape && !o.guard ? o.cape : false; o.disc = true; o.guard ??= 'wing'; if (o.short) o.short = false; } else if (cut === 'robe') { o.mantle = true; o.disc = true; } else if (cut === 'kasaya') { o.role = 'monk'; o.kasaya = !o.humble; o.disc = !o.humble; } else if (cut === 'short') { o.short = true; o.disc = true; }
  if (o.coat && !o.underRobe) { const n = parseInt(o.silk.slice(1), 16), l = ((n >> 16) + ((n >> 8) & 255) + (n & 255)) / 765; o.underRobe = l > 0.62 ? mix(o.trim, '#2a3040', 0.35) : mix(o.trim, '#f2efe8', 0.72); }
}
const COMMON = new Set(['merchant', 'boatman', 'clerk', 'child', 'smith', 'corpse']);
// 沒有名冊的人：依身分、門派與名字雜湊決定式樣
function dressUp(o, a) {
  const h = o.h >>> 3, role = o.role;
  if (o.patch || o.torn || COMMON.has(role)) { o.cut = 'plain'; return; }
  if (role === 'monk') { o.cut = 'kasaya'; o.humble = h % 3 === 0 && !a.rank; } else if (o.armor) { o.cut = 'armor'; o.disc = true; } else if (role === 'robber') { o.cut = 'short'; o.guard = h % 2 ? 'leaf' : 'beast'; } else if (role === 'demon') { o.cut = h % 4 ? 'coat' : 'robe'; o.guard = 'fang'; } else if (o.short) { o.cut = 'short'; o.guard = h % 3 ? 'leaf' : null; } else if (a.female) { o.cut = h % 4 === 0 ? 'coat' : 'robe'; o.guard = h % 4 === 0 ? 'leaf' : h % 3 === 0 ? 'leaf' : null; } else if (role === 'elder' || role === 'daoist') { o.cut = 'robe'; o.guard = role === 'elder' && h % 2 ? 'leaf' : null; } else if (role === 'lord' || role === 'guard') { o.cut = 'coat'; o.guard = 'wing'; } else { o.cut = h % 5 < 3 ? 'coat' : 'robe'; o.guard = ['wing', 'leaf', 'feather', 'leaf'][h % 4]; }
  if (o.cut === 'coat' && !a.female) { if (o.hat === 'knot' || o.hat === 'band') o.hat = h % 2 ? 'tail' : 'jade'; o.hairLong = 0.8 + (h % 5) * 0.09; }
  if (o.cut === 'robe' && o.hat === 'knot') o.hat = h % 2 ? 'long' : 'jade';
  finery(o);
}
export const buildOf = (fit) => BUILD[fit?.build] || BUILD[''];
// 沒有寫明長相的人：用名字雜湊給一點變化，免得滿街同一個人
const HAIR_M = ['knot', 'band', 'tail', 'futou', 'scarf', 'knot', 'long', 'loose'];
const HAIR_F = ['pins', 'ringlet', 'tail', 'long', 'pins', 'lotus'];
const BUILDS = ['', 'thin', '', 'big', '', '', 'round', '', 'thin', '', 'big', ''];
const PACKS = ['', '', 'sword', '', 'chest', '', '', 'umbrella', '', 'books', '', '', 'bow', ''];
const TRIFLES = ['', 'jade', 'pouch', '', 'tassel', 'gourd', '', 'token', 'dagger', 'coin'];
const MALE_HAT = ['cap', 'knot', 'band', 'futou', 'turban', 'jade', 'scarf', 'official', 'none', 'bald'];

const role0 = (a) => (a.role === 'lord' ? a.title || '' : '');
export function outfitOf(a) {
  const star = CAST[a.cast];
  const key = `${a.name}|${a.female ? 1 : 0}|${a.tier ?? ''}|${a.realm ?? ''}|${a.role || ''}|${a.cast || ''}|${a.sect || ''}|${a.traits?.id || ''}|${role0(a)}`;
  let o = cache.get(key);
  if (o) return o;
  const h = hash(a.name);
  if (star) {
    o = { h, tier: 0, white: false, beard: 0, hat: 'knot', armor: false, cape: false, build: '', ...star, ...STYLE[a.cast], cast: a.cast };
    finery(o);
    cache.set(key, o);
    return o;
  }
  const sect = a.kind === 'player' ? null : SECT[a.sect];
  const role = a.kind === 'player' ? 'hero' : a.role || ROLES.find(([, re]) => re.test(a.name || ''))?.[0] || sect?.role || 'youth';
  const [silk, trim] = SILK[h % SILK.length];
  o = { role, h, silk, trim, tier: a.tier || 0, white: false, beard: 0, hat: null, armor: false, cape: false, build: '', realm: a.realm || 0 };
  const set = { corpse: { silk: '#3c4a4a', trim: '#8c7a4a', hat: 'official' }, child: { hat: 'buns' }, monk: { silk: '#b8742c', trim: '#7d2f22', hat: 'bald', beard: h % 3 === 0 ? 2 : 0, white: h % 3 === 0 }, boatman: { silk: '#6d6248', hat: 'bamboo', straw: true },
    robber: { silk: '#38353c', trim: '#8f2f2a', hat: h % 2 ? 'bamboo' : 'scarf', mask: true }, guard: { silk: mix(silk, '#38414a', 0.45), armor: true, hat: 'helmet', cape: h % 2 === 0 }, smith: { silk: '#6b4a35', trim: '#c99a5a', hat: 'scarf', beard: h % 2 }, merchant: { hat: 'cap', beard: 1, silk: mix(silk, '#a8743c', 0.35), wide: true },
    demon: { silk: ['#4a2238', '#3a2a4e', '#5c1f26', '#2e3a3c'][h % 4], trim: '#c9584a', horn: h % 3 !== 0, collar: true, cape: true, hat: 'none' }, elder: { white: true, beard: a.female ? 0 : 2, hat: 'crown', silk: mix(silk, '#8a8f94', 0.25) }, clerk: { hat: 'official', beard: h % 2 }, fairy: { silk: mix(silk, '#e8dcec', 0.45), ribbon: true, hat: 'pins' }, daoist: { hat: 'crown', beard: h % 2, silk: mix(silk, '#d9dcd6', 0.25) },
    lord: { hat: /皇|帝|天子|國主|大汗/.test(a.title || '') ? 'dragon' : 'jade', cape: true, beard: h % 3 ? 1 : 3, collar: h % 2 === 0 },
    youth: { hat: a.female ? HAIR_F[h % HAIR_F.length] : HAIR_M[h % HAIR_M.length], longHair: h % HAIR_M.length === 6 }, hero: { silk: ['#3f6d92', '#35699a', '#2f6fa3', '#5a63a8', '#efe6d2'][Math.min(4, a.tier || 0)], trim: ['#cfe0ec', '#dbe8f0', '#e6c36a', '#f0dca0', '#fff4d0'][Math.min(4, a.tier || 0)], hat: (a.tier || 0) >= 2 ? 'crown' : 'knot', cape: (a.tier || 0) >= 1 } }[role];
  Object.assign(o, set);
  if (['robber', 'boatman', 'smith'].includes(role)) o.short = true;
  if (role !== 'hero' && role !== 'child' && role !== 'corpse') {
    const k = h >>> 5;
    o.build = role === 'merchant' ? ['round', '', 'round'][k % 3] : role === 'elder' ? ['bent', '', 'thin'][k % 3] : ['guard', 'smith', 'robber'].includes(role) ? ['big', '', 'big', 'thin'][k % 4] : a.female ? ['', 'thin', ''][k % 3] : BUILDS[k % BUILDS.length];
    if (role === 'youth') { o.back = PACKS[(h >>> 9) % PACKS.length]; o.waist = TRIFLES[(h >>> 13) % TRIFLES.length]; if (!a.female) { o.beard = [0, 0, 1, 0, 4, 0, 0, 3][(h >>> 7) % 8]; o.short = (h >>> 11) % 4 === 0; } }
  }
  if (sect) {
    const own = { ...sect };
    // 身分明確的人（守衛、掌櫃、盜匪）保留自己的冠帽，只換上門派的衣色與信物
    if (!['youth', 'daoist', 'monk', 'demon'].includes(role)) for (const k of ['hat', 'role', 'horn']) delete own[k];
    else if (sect.role) o.role = sect.role;
    if (sect.hat === 'bald' || sect.hat === 'nun' || sect.hat === 'buddha') o.longHair = false;
    Object.assign(o, own);
  }
  const { id, ...seen } = a.traits || {};
  if (role !== 'hero' && role !== 'child') {
    Object.assign(o, seen);
    if (seen.white && !a.female && !o.beard && h % 2) o.beard = 2;
    if (seen.young) { o.white = false; o.beard = seen.beard || 0; if (o.build === 'bent') o.build = ''; }
  } else if (role === 'child' && seen.silk) o.silk = seen.silk;
  if (o.hat === 'nun') o.beard = 0;
  if (role === 'hero') Object.assign(o, { coat: true, hat: 'tail', hairLong: 1.15, silk: ['#2c3a48', '#22384c', '#1c2a44', '#262244', '#191c26', '#161b2a', '#1e1a30', '#15181f', '#12141c'][Math.min(8, o.realm)], underRobe: '#e9ecef', hair: o.realm >= 4 ? '#b7bdd2' : null, trim: ['#b9c4cc', '#7fb6d8', '#d9b45a', '#e6c36a', '#d9b45a', '#d9b45a', '#e6c36a', '#e6c36a', '#f0d48a'][Math.min(8, o.realm)], cape: false, ribbon: true });
  if (a.female) {
    o.beard = 0;
    if (!['corpse', 'guard', 'robber', 'child'].includes(role) && MALE_HAT.includes(o.hat) && !(seen.hat === 'bald' || seen.hat === 'scarf')) o.hat = o.role === 'monk' ? 'nun' : HAIR_F[h % HAIR_F.length];
    if (!['monk', 'corpse', 'guard', 'robber'].includes(o.role)) o.ribbon = true;
  }
  if (seen.silk || sect) { /* 描述或門派已定衣色 */ } else if (/冰|雪|寒|霜/.test(a.name)) o.silk = mix(o.silk, '#a9cfe6', 0.5); else if (/火|炎|焰|赤|朱/.test(a.name)) o.silk = mix(o.silk, '#b8452e', 0.5); else if (/金/.test(a.name)) o.silk = mix(o.silk, '#c9a04a', 0.35); else if (/白/.test(a.name)) o.silk = mix(o.silk, '#e6e6e2', 0.55); else if (/黑|墨|玄/.test(a.name)) o.silk = mix(o.silk, '#22242e', 0.55); else if (/青|碧/.test(a.name)) o.silk = mix(o.silk, '#3f8f78', 0.4);
  if (role !== 'hero') dressUp(o, a); else { o.disc = true; o.guard = 'wing'; }
  cache.set(key, o);
  return o;
}
// 主角的境界層次：0 練氣、1 築基、2 元嬰、3 化神飛昇、4 真仙
export const tierOf = (level) => (level >= 2027 ? 4 : level >= 987 ? 3 : level >= 666 ? 2 : level >= 230 ? 1 : 0);

// 衣料色套進人物配色；受擊閃白時一併變亮
export function dress(C, fit) {
  // 淺色衣料要亮得起來，白衣才是白的
  const c = fit.silk, n = parseInt(c.slice(1), 16), w = Math.max(0, Math.min(1, (((n >> 16) + ((n >> 8) & 255) + (n & 255)) / 765 - 0.7) / 0.18));
  const lit = (v, k) => (C.lit ? mix(v, C.lit.color, C.lit.k * k) : v);
  return { ...C, light: lit(mix(C.light, mix(c, '#ffffff', 0.16), 0.78 + w * 0.18), 0.58), fill: lit(mix(C.fill, c, 0.6 + w * 0.3), 0.24), dark: mix(C.dark, c, 0.26 + w * 0.4), wash: mix(C.wash, fit.trim, 0.55), washHex: mix(C.washHex, fit.trim, 0.45), hair: fit.hair ? lit(fit.hair, 0.4) : fit.white ? mix(C.steel, '#ffffff', 0.25) : C.hair, skin: fit.pale ? mix(C.skin, '#f6f4f2', 0.55) : fit.role === 'corpse' ? '#9db09a' : fit.role === 'demon' && fit.h % 2 ? mix(C.skin, '#8a9ab0', 0.4) : C.skin };
}
const poly = (ctx, color, pts) => { ctx.fillStyle = color; ctx.beginPath(); pts.forEach((q, i) => (i ? (q.length === 4 ? ctx.quadraticCurveTo(...q) : ctx.lineTo(...q)) : ctx.moveTo(...q))); ctx.closePath(); ctx.fill(); };
const pen = (ctx, color, w, pts) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach((q, i) => (i ? (q.length === 4 ? ctx.quadraticCurveTo(...q) : ctx.lineTo(...q)) : ctx.moveTo(...q))); ctx.stroke(); };

// 身後：披風、光輪、飄帶、蓑衣
export function drawBack(ctx, C, p, fit, cr, t, o = {}) {
  const sway = (k, a = 3) => sin(t * 0.0022 + k) * a;
  if (fit.role === 'hero') drawCompass(ctx, fit.realm, cr, t);
  if (fit.streamer) for (const s of [0, 1]) pen(ctx, rgba(mix(fit.silk, '#ffffff', 0.4), 0.8), 3.4 - s, [[-4, -70 + cr], [-40, -96 + s * 20 + sway(s, 4), -62, -58 + s * 12], [-78, -30 + s * 6, -88 - p.step * 8, -52 + s * 14 + sway(s + 1, 6)]]);
  if (fit.cape) {
    const K = { ...C, light: mix(C.fill, fit.trim, fit.role === 'hero' ? 0.25 : 0.12), fill: C.dark, dark: C.dark };
    body(ctx, K, (c) => { c.moveTo(-6, -75 + cr); c.bezierCurveTo(-20 - p.step * 5, -62, -20 - p.step * 12, -30, -31 - p.step * 17 + sway(0), -9 + sway(1, 2)); c.quadraticCurveTo(-18 - p.step * 7, -5 + sway(2, 2), -6, -8); c.lineTo(5, -72 + cr); c.closePath(); });
    rim(ctx, C, (c) => { c.moveTo(-6, -75 + cr); c.bezierCurveTo(-20 - p.step * 5, -62, -20 - p.step * 12, -30, -31 - p.step * 17 + sway(0), -9 + sway(1, 2)); }, 1);
  }
  if (fit.ribbon) for (const s of [0, 1]) pen(ctx, rgba(fit.trim, 0.85), 2.4 - s * 0.6, [[-6, -64 + cr + s * 4], [-28 - p.step * 6, -72 + s * 16 + sway(s), -34 - p.step * 10, -48 + s * 10], [-46 - p.step * 14, -34 + s * 13 + sway(s + 2), -58 - p.step * 12, -46 + s * 18 + sway(s + 1, 5)]]);
  if (fit.straw) for (let i = 0; i < 7; i++) pen(ctx, i % 2 ? '#8a7648' : '#6d5c38', 3, [[-9 + i * 1.4, -73 + cr], [-19 + i * 2.6, -52], [-23 + i * 4.4, -40 + sway(i, 1)]]);
  // 劍已出鞘時，背上就不再畫一把
  if (fit.back && !(o.weapon && o.weapon !== 'unarmed' && ['sword', 'twin', 'heavy'].includes(fit.back))) BACK[fit.back]?.(ctx, C, fit, cr);
}
// 身前：甲冑、領口、下襬繡邊、圍裙
export function drawFront(ctx, C, p, fit, cr) {
  const st = p.step * 15;
  if (fit.armor) {
    const S = { ...C, light: mix(C.steel, fit.silk, 0.25), fill: mix(C.steel, C.fill, 0.55), dark: C.dark };
    body(ctx, S, (c) => { c.moveTo(-9, -73 + cr); c.lineTo(9, -73 + cr); c.lineTo(9.5, -50); c.quadraticCurveTo(0, -45, -10.5, -50); c.closePath(); });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) { ctx.strokeStyle = rgba('#0a0e14', 0.5); ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(-6 + i * 4.4 + (r % 2) * 2, -66 + cr + r * 6, 2.6, 0.2, Math.PI - 0.2); ctx.stroke(); }
    for (const [x0, x1] of [[-11, -1], [1, 11]]) body(ctx, S, (c) => { c.moveTo(x0 + 1, -44); c.lineTo(x1, -44); c.lineTo(x1 + (x0 > 0 ? 2 + st * 0.3 : 0), -25); c.lineTo(x0 - (x0 < 0 ? 2 + st * 0.3 : 0), -25); c.closePath(); });
    ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(0, -58 + cr, 2.6, 0, TAU); ctx.fill();
  } else {
    // 下襬繡邊與衣褶
    const w = buildOf(fit).h;
    if (fit.short) pen(ctx, rgba(fit.trim, 0.65), 1.5, [[-15.4 * w - st * 0.35, -25.6], [-2, -21.8, 12.4 * w + st * 0.35, -25.6]]);
    else {
      pen(ctx, rgba(fit.trim, 0.65), 1.7, [[-22 - st, -5], [-8, 0, 0, -2], [9, 0, 15 + st, -3]]);
      ctx.globalAlpha *= 0.4; for (const x of [-7, 0, 6]) pen(ctx, C.dark, 1.2, [[x * 0.6, -40], [x * 1.1 - st * 0.2, -22, x * 1.6 + (x > 0 ? st * 0.5 : -st * 0.6), -7]]); ctx.globalAlpha /= 0.4;
    }
  }
  if (fit.open) { poly(ctx, C.skin, [[-3, -75 + cr], [6.5, -75 + cr], [2, -52]]); if (fit.wolf) { pen(ctx, '#3a5a80', 1.4, [[-0.6, -69 + cr], [1.6, -65 + cr], [4.4, -69 + cr]]); pen(ctx, '#3a5a80', 1.2, [[1.6, -65 + cr], [1.8, -60 + cr]]); } }
  if (fit.apron) poly(ctx, fit.apron, [[-11, -44], [15, -44], [19, -12], [-13, -11]]);
  if (fit.sash) { pen(ctx, fit.trim, 6.5, [[10, -74 + cr], [1, -60, -12, -45]]); pen(ctx, C.gold, 1, [[12, -72 + cr], [3, -57, -10, -42]]); }
  if (fit.patch) for (const [x, y, c] of [[-9, -32, '#a08a5a'], [3, -58, '#5f7a7a'], [6, -26, '#8f5a3a']]) { ctx.fillStyle = c; ctx.fillRect(x, y, 6, 6.4); pen(ctx, C.dark, 0.6, [[x + 1, y + 1], [x + 1, y + 5]]); }
  if (fit.torn) for (let i = 0; i < 6; i++) poly(ctx, C.dark, [[-18 + i * 6, fit.short ? -22 : 1], [-15 + i * 6, fit.short ? -31 : -9 - (i % 2) * 4], [-13 + i * 6, fit.short ? -22 : 1]]);
  if (fit.role === 'smith') poly(ctx, '#8d6a42', [[-7, -60 + cr], [7, -60 + cr], [10, -24], [-8, -24]]);
  if (fit.role === 'monk') { pen(ctx, mix(fit.trim, '#ffffff', 0.12), 6, [[8, -73 + cr], [0, -60, -10, -45]]); for (let i = 0; i < 8; i++) { ctx.fillStyle = '#5a3420'; ctx.beginPath(); ctx.arc(-5 + i * 1.6, -68 + cr + sin((i / 7) * Math.PI) * 13, 1.5, 0, TAU); ctx.fill(); } }
  if (fit.role === 'merchant') { poly(ctx, C.gold, [[7, -44], [13, -42], [12, -33], [6, -34]]); pen(ctx, C.dark, 0.8, [[7, -40], [12, -39]]); }
  if (fit.role === 'hero' && fit.tier >= 2) { ctx.fillStyle = '#9fe0c8'; ctx.beginPath(); ctx.ellipse(5, -37, 2.4, 3.2, 0, 0, TAU); ctx.fill(); pen(ctx, C.gold, 1, [[5, -34], [5, -26]]); }
  if (fit.waist) { ctx.save(); ctx.translate(6.5, -42); WAISTS[fit.waist]?.(ctx, C, fit); ctx.restore(); }
}
// 領口與肩（蓋在前袖之後）
export function drawCollar(ctx, C, p, fit, cr) {
  if (fit.fur) { // 皮草：一整片披肩，下緣是一撮撮的毛
    const y = -74 + cr;
    for (const [k, c] of [[0, mix(fit.fur, C.dark, 0.34)], [1, fit.fur]]) { const pts = [[-9, y + 1], [0, y - 3, 9, y + 1], [14, y + 7 - k * 2]]; for (let i = 0; i <= 12; i++) pts.push([13.4 - i * 2.25, y + (i % 2 ? 11 : 17) - k * 4.4 - Math.abs(i - 6) * 0.7]); pts.push([-14, y + 7 - k * 2]); poly(ctx, c, pts); }
  }
  if (fit.spikes) for (let i = 0; i < 6; i++) poly(ctx, '#cfd8dc', [[-9.4, -72 + cr + i * 5], [-14.6, -70.6 + cr + i * 5], [-9.6, -68.6 + cr + i * 5]]);
  if (fit.collar) for (const [x, a] of [[-9, -1], [8, 1]]) poly(ctx, C.dark, [[x - 4, -70 + cr], [x + a * 5, -88 + cr], [x + 5, -70 + cr]]);
  if (fit.armor) { body(ctx, { ...C, light: C.steel, fill: mix(C.steel, C.fill, 0.5), dark: C.dark }, (c) => c.ellipse(4, -71 + cr, 8.5, 5.6, 0.25, 0, TAU)); ctx.strokeStyle = C.gold; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(4, -71 + cr, 8.5, 5.6, 0.25, 0.2, 2.9); ctx.stroke(); }
}
// 頭部：原點在臉中心，與 human() 的頭部座標相同
export function drawHead(ctx, C, p, fit, t, female) {
  const sway = sin(t * 0.0022) * 1.5;
  if (fit.beard === 3) for (const [x, k] of [[2, 0], [5.4, 2], [8, 0]]) pen(ctx, fit.white ? mix(C.steel, '#ffffff', 0.3) : fit.hair || C.hair, 1.8, [[x, 3], [x + 1 + sway * 0.3, 12, x - 0.6 + sway * 0.7, 20 + k]]);
  else if (fit.beard === 4) for (const d of [-1, 1]) pen(ctx, C.hair, 1.5, [[5 + d * 0.6, 1.6], [5 + d * 3.6, 0.4, 5 + d * 4.6, 2]]);
  else if (fit.beard === 5) poly(ctx, fit.white ? mix(C.steel, '#ffffff', 0.3) : fit.hair || C.hair, [[-3, 0], [1, 2.4], [8, 1.4], [10.4, 7], [7, 9], [7.6, 14], [3.6, 11], [1.4, 15], [-0.6, 9], [-4, 9]]);
  else if (fit.beard) { const w = fit.beard === 2; poly(ctx, w ? mix(C.steel, '#ffffff', 0.3) : C.hair, w ? [[2, 3], [8, 2.4], [10 + sway * 0.5, 12, 5 + sway, 24], [2, 14, -1, 5]] : [[2.6, 3.6], [7.4, 3], [7.4, 8, 4.4, 11], [2.4, 8, 1.4, 4.4]]); }
  // 五官：眉、眼、（女）唇
  pen(ctx, fit.white ? '#cfd6dc' : '#1c1820', 1, [[2.4, -5], [6.6, -5.2]]); ctx.fillStyle = fit.glare ? '#ffd76a' : fit.role === 'demon' ? '#ff7a5c' : '#17141c'; ctx.beginPath(); ctx.ellipse(4.8, -2.7, 1.1, fit.blind ? 0.25 : 0.8, 0, 0, TAU); ctx.fill();
  if (fit.frown) pen(ctx, '#2a2024', 1.2, [[2, -5.6], [7, -3.8]]);
  if (fit.scar) pen(ctx, '#9a4a3c', 0.8, [[0.4, -1.8], [2.6, 1.8]]);
  if (fit.urna) { ctx.fillStyle = '#e0402f'; ctx.beginPath(); ctx.arc(4.6, -7.4, 1.1, 0, TAU); ctx.fill(); }
  if (female) { ctx.fillStyle = '#c2504a'; ctx.fillRect(4.6, 2, 2, 1); }
  if (fit.mask === 'veil') { ctx.fillStyle = rgba(mix(fit.trim, '#ffffff', 0.45), 0.9); ctx.beginPath(); ctx.moveTo(-6.4, -2.4); ctx.lineTo(7.4, -0.8); ctx.quadraticCurveTo(8.6, 5, 5 + sway * 0.3, 9.4); ctx.quadraticCurveTo(-1, 9, -6.4, 3); ctx.closePath(); ctx.fill(); pen(ctx, C.gold, 0.8, [[-6.4, -2.4], [7.4, -0.8]]); } else if (fit.mask === 'half' || fit.mask === 'ice') { poly(ctx, fit.mask === 'ice' ? '#d9f0fa' : '#b9a06a', [[-3, -8], [7.6, -8], [8, -1], [4, fit.mask === 'ice' ? 6 : 0.6], [-3, -0.6]]); ctx.fillStyle = '#17141c'; ctx.beginPath(); ctx.ellipse(4.8, -3.6, 1.5, 0.8, -0.2, 0, TAU); ctx.fill(); } else if (fit.mask) poly(ctx, fit.trim, [[-5, -0.6], [7.8, -0.6], [7, 6], [0, 7.6], [-5, 5]]);
  const h = fit.hat;
  if (fit.ears) { ctx.fillStyle = C.skin; ctx.beginPath(); ctx.ellipse(-6, -1, 3, 4.4, -0.4, 0, TAU); ctx.fill(); }
  if (HEADS[h]) HEADS[h](ctx, C, fit, sway, p);
  else if (h === 'bald') { ctx.fillStyle = C.skin; ctx.beginPath(); ctx.ellipse(0, -5, 8, 8.4, 0, 0, TAU); ctx.fill(); for (const x of [0, 3.4]) { ctx.fillStyle = '#8c4a36'; ctx.beginPath(); ctx.arc(x, -11, 0.8, 0, TAU); ctx.fill(); } pen(ctx, '#2a2024', 1, [[2.4, -5], [6.6, -5.2]]); ctx.fillStyle = '#17141c'; ctx.beginPath(); ctx.ellipse(4.8, -2.7, 1.1, 0.8, 0, 0, TAU); ctx.fill(); }
  else if (h === 'bamboo') { body(ctx, { ...C, light: '#c9ac6a', fill: '#94783e', dark: '#4c3c1e' }, (c) => { c.moveTo(-19, -4); c.quadraticCurveTo(-3, -11, 0, -22); c.quadraticCurveTo(4, -11, 21, -4); c.quadraticCurveTo(0, 0, -19, -4); c.closePath(); }, 30); for (const x of [-9, 0, 9]) pen(ctx, rgba('#3a2c14', 0.6), 0.8, [[0.4, -20], [x, -4]]); }
  else if (h === 'helmet') { const S = { ...C, light: C.steel, fill: mix(C.steel, C.fill, 0.5), dark: C.dark }; body(ctx, S, (c) => { c.moveTo(-9, 4); c.bezierCurveTo(-12, -14, 8, -18, 8, -5); c.lineTo(-1, -4.6); c.lineTo(-2, 6); c.closePath(); }, 24); ctx.fillStyle = C.gold; ctx.fillRect(-7, -6.6, 15, 1.8); pen(ctx, C.gold, 1.6, [[-1, -14], [-1, -20]]); poly(ctx, '#c23f32', [[-1, -19], [-8, -25, -17 - p.step * 4, -15 + sway], [-9, -18, -1, -16]]); }
  else if (h === 'cap') { body(ctx, { ...C, light: mix(fit.silk, '#000000', 0.2), fill: mix(fit.silk, '#000000', 0.45), dark: C.dark }, (c) => { c.moveTo(-9, -6); c.quadraticCurveTo(-8, -17, 0, -17); c.quadraticCurveTo(8, -16, 7.4, -6.4); c.closePath(); }, 24); ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(0, -17.4, 2, 0, TAU); ctx.fill(); ctx.fillStyle = '#7fd1ae'; ctx.beginPath(); ctx.arc(5.6, -8.6, 1.5, 0, TAU); ctx.fill(); }
  else if (h === 'official') { ctx.fillStyle = '#15161d'; ctx.beginPath(); ctx.moveTo(-9, -5.4); ctx.lineTo(-8.4, -13); ctx.lineTo(-3, -13); ctx.lineTo(-4, -20); ctx.lineTo(4, -20); ctx.lineTo(7.4, -6.4); ctx.closePath(); ctx.fill(); pen(ctx, '#15161d', 2.4, [[-8, -10], [-20, -9 + sway * 0.6]]); ctx.fillStyle = C.gold; ctx.fillRect(-8.6, -7.6, 16, 1.4); if (fit.role === 'corpse') { ctx.fillStyle = '#eed88e'; ctx.fillRect(3, -8, 4.6, 14); pen(ctx, '#b8392c', 1, [[5.3, -6], [5.3, 4]]); } }
  else if (h === 'crown') { pen(ctx, C.gold, 1.3, [[-9.5, -14], [5, -15.4]]); poly(ctx, C.gold, [[-6.6, -12], [-7, -18.6], [-3.6, -15.6], [-2, -21], [0, -15.8], [2.4, -18.8], [1.4, -12.4]]); ctx.fillStyle = '#7fd1ae'; ctx.beginPath(); ctx.arc(-2.4, -14.6, 1.4, 0, TAU); ctx.fill(); }
  else if (h === 'pins') { ctx.fillStyle = C.hair; for (const x of [-7, 1]) { ctx.beginPath(); ctx.ellipse(x, -14.4, 3.7, 4.6, x * 0.06, 0, TAU); ctx.fill(); } pen(ctx, C.gold, 1.2, [[-10, -16], [5, -17]]); for (const i of [0, 1, 2]) { ctx.fillStyle = i ? C.gold : '#f2a3b5'; ctx.beginPath(); ctx.arc(5.4 + (i ? 1 : 0), -16 + i * 3.4 + (i ? sway * 0.3 : 0), i ? 0.9 : 2.2, 0, TAU); ctx.fill(); } }
  else if (h === 'buns') { ctx.fillStyle = C.hair; for (const x of [-7.4, 3]) { ctx.beginPath(); ctx.arc(x, -12, 4, 0, TAU); ctx.fill(); } pen(ctx, '#d0584e', 1.4, [[-9.6, -9], [-5, -9]]); pen(ctx, '#d0584e', 1.4, [[1, -9.4], [5, -9.6]]); }
  else if (h === 'scarf') { poly(ctx, mix(fit.trim, '#000000', 0.15), [[-9, -4], [-9, -12, 0, -13], [7.6, -11, 7.4, -6]]); poly(ctx, fit.trim, [[-8.4, -7], [-15 - p.step * 3, -8 + sway], [-13, -2 + sway], [-8, -4]]); }
  else if (h === 'band') { pen(ctx, fit.trim, 2.2, [[-7.6, -6.6], [6, -8]]); pen(ctx, fit.trim, 1.6, [[-7.6, -6.4], [-16 - p.step * 5, -3 + sway * 1.4]]); }
  if (fit.horn) for (const [x, d] of [[-5, -1], [4, 1]]) pen(ctx, '#d8c7a6', 2.6, [[x, -11], [x + d * 1.6, -19, x + d * 6 + (d > 0 ? 1 : -2), -23]]);
}
// 頭頂到腳底的高度（人形為 1）：冠帽、旗幟與羅盤都算進去，名牌才不會壓在上面
export function topOfOutfit(f) {
  const base = f.role === 'child' ? 0.82 : f.horn ? 1.1 : HEAD_TOP[f.hat] || 1.02;
  const pack = f.back === 'flag' || f.back === 'banner' ? 1.22 : f.back === 'wheels' ? 1.2 : 0;
  const halo = f.role === 'hero' && f.realm ? 0.94 + f.realm * 0.037 + 0.04 : 0;
  return Math.max(base, pack, halo) * (f.role === 'child' ? 1 : buildOf(f).ky);
}
