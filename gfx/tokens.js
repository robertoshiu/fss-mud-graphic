// 棋子（token）：把人物、怪物、物品變成圖示。分類是純函式，drawToken 需要 2D context。
// 人物畫成象棋棋子般的「印章」，上面是名字的第一個字；野獸是八角形，機械、妖物換棋色。

import { ART } from './edition.js';

const SERIF = '"Luopan Kai","LXGW WenKai TC","BiauKai","DFKai-SB","KaiTi","Noto Serif TC","Noto Serif CJK TC","Songti TC",serif';

const BEASTS = [
  [/狼/, '🐺'], [/野豬|豬/, '🐗'], [/熊/, '🐻'], [/虎/, '🐯'], [/豹/, '🐆'], [/獅/, '🦁'], [/蛟|龍/, '🐉'],
  [/蛇|蟒/, '🐍'], [/蝙蝠/, '🦇'], [/鷹|鵰|雕|隼|禽|鴉|鳥/, '🦅'], [/鶴/, '🕊️'], [/蜘蛛|蛛/, '🕷️'], [/蠍/, '🦂'],
  [/鼠/, '🐀'], [/兔/, '🐇'], [/鹿/, '🦌'], [/狐/, '🦊'], [/猴|猿/, '🐒'], [/牛/, '🐂'], [/馬/, '🐎'], [/羊/, '🐐'],
  [/犬|狗|獒/, '🐕'], [/貓/, '🐈'], [/蜂|蟲|蟻|蛾|蝶/, '🐝'], [/蟹/, '🦀'], [/魚|鯊/, '🐟'], [/蛙|蟾/, '🐸'],
  [/龜/, '🐢'], [/菇|蕈/, '🍄'], [/樹|藤|木精|木靈|花妖/, '🌳'], [/石像|岩|魔像|傀儡|石人/, '🗿'],
  [/凝膠|史萊姆|黏液/, '🫧'], [/骷髏|骨/, '💀'], [/鬼|魂|靈|魘|幽|影/, '👻'], [/火/, '🔥'], [/雷/, '⚡'], [/冰|霜/, '❄️'],
  [/星|彗/, '✨'], [/心魔|魔/, '😈'], [/妖/, '👹'],
];
const MACHINES = [[/砲|炮/, '💥'], [/蛛/, '🕷️'], [/犬|狼/, '🐺'], [/鳥|鷹/, '🦅'], [/.*/, '🤖']];

// 名字裡挑一個代表字：去掉常見的頭銜前綴
const PREFIXES = /^(王都|村中|老|小|大|年輕的|神秘的|蒙面|受傷的)/;

export function sealChar(name) {
  const n = String(name || '？').replace(PREFIXES, '') || String(name || '？');
  return [...n][0] || '？';
}

// 依難度色碼換成實際顏色
export const DIFF_COLORS = {
  '{HIG}': '#6dff7a', '{GRN}': '#3fbf4f', '{HIY}': '#ffe45c', '{YEL}': '#e0a030', '{HIR}': '#ff5a5a', '{MAG}': '#d070ff',
};

export const DIFF_NAMES = {
  '{HIG}': '輕而易舉', '{GRN}': '游刃有餘', '{HIY}': '旗鼓相當', '{YEL}': '略佔下風', '{HIR}': '凶險萬分', '{MAG}': '以卵擊石',
};

// 人物分類：kind = player | fatima | human | beast | machine | spirit；role 影響底色
export function classifyLiving(l, viewer, world) {
  const flags = l.flags || new Set();
  const has = (f) => flags.has?.(f);
  const name = String(l.name || '');
  const info = {
    kind: 'human', glyph: sealChar(name), emoji: null, role: 'npc', ring: '#9aa6c0', boss: l.rank === 'boss', elite: l.rank === 'elite',
    hostile: false, diff: null,
  };
  if (l.isPlayer) {
    info.kind = 'player';
    info.role = l === viewer ? 'self' : 'player';
    info.ring = l === viewer ? '#ffd36a' : '#7fd1ff';
    return info;
  }
  if (l.isFatima) {
    info.kind = 'fatima';
    info.role = 'fatima';
    info.ring = '#ff9ee8';
    return info;
  }
  if (l.mech || has('machine')) {
    info.kind = 'machine';
    info.emoji = (MACHINES.find(([re]) => re.test(name)) || MACHINES[MACHINES.length - 1])[1];
    if (l.mech) info.emoji = '🦾';
  } else if (has('animal') || l.gender === 'none') {
    const m = BEASTS.find(([re]) => re.test(name));
    info.kind = m && /👻|💀|😈|👹/.test(m[1]) ? 'spirit' : 'beast';
    info.emoji = m ? m[1] : l.gender === 'none' ? '👾' : '🐾';
  } else {
    const m = BEASTS.find(([re]) => re.test(name));
    if (m && /👻|💀|🗿|🫧|🔥|⚡|❄️/.test(m[1])) {
      info.kind = 'spirit';
      info.emoji = m[1];
    }
  }
  if (has('shopkeeper') || l.shop || has('banker') || has('pawn') || has('mhdealer')) info.role = 'merchant';
  else if (l.master || has('meister') || has('priest')) info.role = 'master';
  else if (has('guard')) info.role = 'guard';
  else if (l.sim) info.role = 'sim';
  else if (has('nokill')) info.role = 'vip';
  // 野獸取名字最後一字（灰狼→狼），一眼看得出是什麼
  if (info.kind === 'beast') info.glyph = [...name.replace(/[^\p{Script=Han}]/gu, '')].pop() || info.glyph;
  if (l.sim) info.sim = true;
  info.hostile = has('aggressive');
  const attackable = !has('nokill') && viewer && world?.d?.combat;
  if (attackable) {
    info.diff = world.d.combat.diffColor(viewer, l);
    info.ring = DIFF_COLORS[info.diff] || info.ring;
  } else if (info.role === 'merchant') info.ring = '#e6c36a';
  else if (info.role === 'master') info.ring = '#c59bff';
  else if (info.role === 'vip') info.ring = '#e8edf7';
  return info;
}

// 棋面、側邊、字的顏色。羅盤版是木與漆，星盤版是金屬；外圈一律是難度或身分的顏色
const SKIN = {
  luopan: {
    self: ['#2c7a73', '#123f3d', '#f1faf4'], player: ['#dcebe2', '#6f9488', '#143a34'], fatima: ['#f3d6e6', '#a5678a', '#401a30'],
    merchant: ['#f3e2b4', '#b98f4f', '#2a2013'], master: ['#efe3f7', '#8a6bab', '#2b1840'], guard: ['#cfdde6', '#5f7b8c', '#14242e'],
    sim: ['#c9e3d2', '#5b8a70', '#12301f'], vip: ['#f7f0df', '#a89a78', '#2a2013'], npc: ['#f1e2bd', '#b98f4f', '#2a2013'],
    foe: ['#c8321d', '#6f170b', '#fff1d8'], beast: ['#b3946a', '#5d4727', '#1d140a'], machine: ['#a9b7ca', '#4c5a70', '#101a2a'], spirit: ['#5a4a7a', '#271c3d', '#efe6ff'],
    boss: ['#3a120b', '#160503', '#f0cf84'],
  },
  star: {
    self: ['#1f5f96', '#0c2947', '#eaf6ff'], player: ['#dde7f2', '#73869f', '#152641'], fatima: ['#e9bfe0', '#8a4f80', '#35122f'],
    merchant: ['#ecdfb4', '#93794a', '#2b2410'], master: ['#d9cdf0', '#6f5a9a', '#1f1338'], guard: ['#b9cce0', '#4f6a88', '#0f1f33'],
    sim: ['#b5dcc4', '#4b7a60', '#0f2a1b'], vip: ['#e8edf5', '#8490a4', '#1a2230'], npc: ['#ccd5e2', '#66758d', '#141f30'],
    foe: ['#ab2f4b', '#54101f', '#ffe9ee'], beast: ['#5d9187', '#254a43', '#071a16'], machine: ['#9fb0c6', '#43536b', '#0c1626'], spirit: ['#4f4380', '#1f173d', '#ece6ff'],
    boss: ['#1b1136', '#070413', '#f0d58c'],
  },
};
const skinOf = (info) => (info.boss ? 'boss' : ['beast', 'machine', 'spirit'].includes(info.kind) ? info.kind : info.role === 'npc' && info.hostile ? 'foe' : info.role);

// 在 (x, y) 畫一顆半徑 r 的棋子：有厚度的棋身，一個字代表一個人；野獸是八角形
export function drawToken(ctx, info, x, y, r, opts = {}) {
  const set = SKIN[ART] || SKIN.luopan;
  const [top, side, ink] = set[skinOf(info)] || set.npc;
  const beast = info.kind === 'beast';
  const h = r * 0.3; // 厚度
  const shape = (cy, k) => {
    ctx.beginPath();
    if (!beast) return ctx.arc(x, cy, k, 0, Math.PI * 2);
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * Math.PI / 4;
      ctx[i ? 'lineTo' : 'moveTo'](x + k * 1.05 * Math.cos(a), cy + k * 1.05 * Math.sin(a));
    }
    return ctx.closePath();
  };
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.08, y + r * 0.98 + h * 0.6, r * 1.02, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  // 側邊
  ctx.fillStyle = side;
  for (const k of [1, 0.5]) {
    shape(y + h * k, r);
    ctx.fill();
  }
  if (opts.glow) {
    ctx.shadowColor = opts.glow;
    ctx.shadowBlur = r * 0.8;
  }
  ctx.fillStyle = top;
  shape(y, r);
  ctx.fill();
  ctx.shadowBlur = 0;
  // 外圈：難度或身分
  ctx.lineWidth = Math.max(1.6, r * 0.13);
  ctx.strokeStyle = info.ring;
  shape(y, r - ctx.lineWidth * 0.35);
  ctx.stroke();
  // 刻線與高光
  ctx.lineWidth = Math.max(0.8, r * 0.05);
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.55;
  shape(y, r * 0.78);
  ctx.stroke();
  if (info.boss) {
    shape(y, r * 0.68);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1, r * 0.07);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.88, Math.PI * 1.08, Math.PI * 1.5);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(r * (info.boss ? 0.92 : 1.02))}px ${SERIF}`;
  ctx.fillStyle = ink;
  ctx.fillText(info.glyph, x, y + r * 0.05);
  // 首領朱頂、菁英金頂
  if (info.boss || info.elite) {
    ctx.fillStyle = info.boss ? '#ff7452' : '#f0cf84';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1;
    const k = r * 0.24;
    ctx.beginPath();
    ctx.moveTo(x, y - r - k * 1.5);
    ctx.lineTo(x + k, y - r - k * 0.3);
    ctx.lineTo(x, y - r + k * 0.9);
    ctx.lineTo(x - k, y - r - k * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  if (opts.hp !== undefined) {
    const w = r * 1.8;
    const bh = Math.max(3, r * 0.18);
    const bx = x - w / 2;
    const by = y + r * 1.18 + h;
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(bx - 1, by - 1, w + 2, bh + 2);
    ctx.fillStyle = opts.hp > 0.5 ? '#4cd964' : opts.hp > 0.25 ? '#ffcc00' : '#ff3b30';
    ctx.fillRect(bx, by, w * Math.max(0, Math.min(1, opts.hp)), bh);
  }
  ctx.restore();
}

// 物品圖示
const ITEM_WORDS = [
  [/晶|核|鑽|寶石|玉/, '💎'], [/鑰匙|鑰/, '🗝️'], [/信|函|令|帖|符|籤/, '✉️'], [/花|蓮/, '🌸'], [/草|藥草|靈芝|參/, '🌿'],
  [/皮|毛/, '🧶'], [/骨/, '🦴'], [/牙|角|爪/, '🦷'], [/羽/, '🪶'], [/零件|齒輪|機/, '⚙️'], [/礦|鐵|石/, '🪨'],
  [/鈴/, '🔔'], [/鏡/, '🪞'], [/燈/, '🏮'], [/酒/, '🍶'], [/茶/, '🍵'], [/肉/, '🍖'], [/包子|饅頭/, '🥟'], [/麵包|餅/, '🍞'],
  [/果|桃/, '🍑'], [/布告|告示|榜|碑/, '🪧'], [/箱|匣|盒/, '📦'], [/圖|卷|譜|書|冊|經/, '📜'], [/旗/, '🚩'], [/環|戒|鐲/, '💍'],
  [/項鍊|墜|珠/, '📿'],
];

export function itemIcon(it) {
  const name = String(it.name || '');
  if (it.type === 'corpse') return '⚰️';
  if (it.type === 'weapon' || it.weapon) {
    const sk = it.weapon?.skill;
    if (sk === 'spells' || /魔導|法杖/.test(name)) return '🪄';
    if (sk === 'unarmed' || /指虎|拳套|爪/.test(name)) return '🥊';
    if (sk === 'whip' || /鞭|索/.test(name)) return '🪢';
    if (/光劍/.test(name)) return '⚔️';
    if (sk === 'blade' || /刀/.test(name)) return '🔪';
    if (/弓/.test(name)) return '🏹';
    if (/槍|矛|戟/.test(name)) return '🔱';
    if (sk === 'staff' || /杖|棍|棒/.test(name)) return '🦯';
    return '🗡️';
  }
  if (it.type === 'armor' || it.armor) {
    const slot = it.armor?.slot;
    if (slot === 'head') return '⛑️';
    if (slot === 'hands') return '🧤';
    if (slot === 'feet') return '👢';
    if (slot === 'accessory') return /戒|環/.test(name) ? '💍' : '📿';
    if (/袍|衣|裳/.test(name)) return '🥋';
    return '🛡️';
  }
  if (it.type === 'pill' || it.pill) {
    if (it.pill?.effect === 'realm') return '🔮';
    if (it.pill?.effect === 'neili') return '🔵';
    if (it.pill?.effect === 'jing') return '🟣';
    return /藥|膏/.test(name) ? '🩹' : '💊';
  }
  if (it.type === 'drink' || it.drink) return /酒/.test(name) ? '🍶' : '💧';
  if (it.type === 'book' || it.book) return '📘';
  if (it.type === 'food' || it.food) {
    const m = ITEM_WORDS.find(([re, e]) => re.test(name) && '🍖🥟🍞🍑🍶🍵'.includes(e));
    return m ? m[1] : '🍙';
  }
  const m = ITEM_WORDS.find(([re]) => re.test(name));
  return m ? m[1] : '📦';
}
