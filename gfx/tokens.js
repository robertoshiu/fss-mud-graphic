// 棋子（token）：把人物、怪物、物品變成圖示。分類是純函式，drawToken 需要 2D context。
// 人物畫成象棋棋子般的「印章」，上面是名字的第一個字；野獸、機械、妖物用 emoji 圖示。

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

const ROLE_FILL = {
  self: ['#5a4316', '#2a1e08'], player: ['#1c4a66', '#0d2433'], fatima: ['#6a2d5f', '#341631'],
  merchant: ['#5b4a1c', '#2c230b'], master: ['#3f2a66', '#1e1433'], guard: ['#1f3a66', '#0f1d33'],
  sim: ['#1f4a3a', '#0d241a'],
  vip: ['#4a5060', '#22252d'], npc: ['#3a3f4c', '#1a1d24'],
};
const KIND_FILL = { beast: ['#4a3a24', '#211a10'], machine: ['#24384a', '#101a22'], spirit: ['#34204a', '#170e22'] };

// 在 (x, y) 畫一顆半徑 r 的棋子
export function drawToken(ctx, info, x, y, r, opts = {}) {
  const [c1, c2] = KIND_FILL[info.kind] || ROLE_FILL[info.role] || ROLE_FILL.npc;
  ctx.save();
  // 影子
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.85, r * 0.9, r * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  if (info.boss || opts.glow) {
    ctx.shadowColor = info.boss ? '#ff4a4a' : opts.glow;
    ctx.shadowBlur = r * 0.9;
  }
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = Math.max(1.5, r * 0.14);
  ctx.strokeStyle = info.ring;
  ctx.stroke();
  // 內圈（棋子的刻線）
  ctx.lineWidth = Math.max(0.8, r * 0.04);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (info.emoji) {
    ctx.font = `${Math.round(r * 1.05)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    ctx.fillText(info.emoji, x, y + r * 0.06);
  } else {
    ctx.font = `700 ${Math.round(r * 1.0)}px "Noto Serif TC","Noto Serif CJK TC","Songti TC","PMingLiU","MingLiU",serif`;
    ctx.fillStyle = info.role === 'self' ? '#ffe7a8' : '#f2f4f8';
    ctx.fillText(info.glyph, x, y + r * 0.04);
    if (info.kind === 'fatima') {
      ctx.font = `${Math.round(r * 0.5)}px sans-serif`;
      ctx.fillText('💠', x + r * 0.72, y - r * 0.72);
    }
  }
  if (info.boss || info.elite) {
    ctx.font = `${Math.round(r * 0.62)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    ctx.fillText(info.boss ? '👑' : '⭐', x, y - r * 1.05);
  }
  if (opts.hp !== undefined) {
    const w = r * 1.8;
    const h = Math.max(3, r * 0.18);
    const bx = x - w / 2;
    const by = y + r * 1.12;
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(bx - 1, by - 1, w + 2, h + 2);
    ctx.fillStyle = opts.hp > 0.5 ? '#4cd964' : opts.hp > 0.25 ? '#ffcc00' : '#ff3b30';
    ctx.fillRect(bx, by, w * Math.max(0, Math.min(1, opts.hp)), h);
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
