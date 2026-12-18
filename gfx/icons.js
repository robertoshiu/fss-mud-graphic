// 圖形版圖示：統一線條風格的 SVG 圖示（ UI 按鈕、背包物品、設施與分類都用同一套筆畫）。
// 只回傳 HTML 字串，不碰 DOM；顏色沿用 CSS 的 currentColor。

const P = {
  bag: '<path d="M6 8h12l1 12H5L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/><path d="M9 12h6"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5V5.5Z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/><path d="M8 7h7M8 11h5"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  scroll: '<path d="M6 4h12v16H6z"/><path d="M6 4a2 2 0 0 0-2 2v1h2M18 20a2 2 0 0 0 2-2v-1h-2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.8 8.2 13.4 13.4 8.2 15.8 10.6 10.6 15.8 8.2Z"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><path d="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3"/>',
  meditate: '<circle cx="12" cy="5.5" r="2.2"/><path d="M12 9c-3 0-4.2 2-4.2 4.4L4.5 16l2.6 1.2c1.5-1 3.4-1.7 4.9-1.7s3.4.7 4.9 1.7l2.6-1.2-3.3-2.6C16.2 11 15 9 12 9Z"/><path d="M7.5 18.5c1.4 1.3 2.9 2 4.5 2s3.1-.7 4.5-2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  castle: '<path d="M4 21V8h3V5h2v3h2V4h2v4h2V5h2v3h3v13H4Z"/><path d="M10 21v-5h4v5"/><path d="M2 21h20"/>',
  sect: '<path d="M12 3 4 8h16l-8-5Z"/><path d="M5 12h14l-2-4H7l-2 4Z"/><path d="M4 21h16M6 21v-5h12v5M10 16v-4h4v4"/>',
  home: '<path d="M3 11 12 3l9 8"/><path d="M5 10v11h14V10"/><path d="M10 21v-6h4v6"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/><circle cx="12" cy="12" r="7" stroke-dasharray="2.6 2.7"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9.2a2.7 2.7 0 1 1 4.5 1.8c-.9.7-1.9 1.3-1.9 2.9"/><circle cx="12" cy="17.8" r=".8" fill="currentColor" stroke="none"/>',
  eye: '<path d="M2 12s3.8-6.2 10-6.2S22 12 22 12s-3.8 6.2-10 6.2S2 12 2 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  chat: '<path d="M4 5h16v11H9l-5 4V5Z"/><path d="M8 9h8M8 12h5"/>',
  spar: '<path d="M4 4l4 11 2.5-2.5L5.5 3 4 4ZM20 4l-4 11-2.5-2.5L18.5 3 20 4Z"/><path d="M7 17l-4 4M17 17l4 4M8.5 15.5 6 18M15.5 15.5 18 18"/>',
  handshake: '<path d="M3 11l4-4 4 2 4-2 6 5-3 4-3-1-3 3-4-2-4 1-1-6Z"/><path d="M8 14l3 2M14 10l3 2"/>',
  shop: '<path d="M3 5h2l2 11h11l2-7H6"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
  grad: '<circle cx="9" cy="7" r="3"/><path d="M3 21a6 6 0 0 1 12 0"/><path d="M18 8v6M15 11h6"/>',
  bank: '<path d="M3 9 12 4l9 5"/><path d="M4 21h16M6 9v9M10 9v9M14 9v9M18 9v9"/>',
  scale: '<path d="M12 3v18M5 7h14"/><path d="M5 7 2 14h6L5 7ZM19 7l-3 7h6l-3-7Z"/><path d="M8 21h8"/>',
  gift: '<rect x="3" y="9" width="18" height="12" rx="1"/><path d="M3 13h18M12 9v12"/><path d="M12 9c-2-4-6-3-5 0M12 9c2-4 6-3 5 0"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  hourglass: '<path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/>',
  swords: '<path d="M4 4l4 12 2-2M20 4l-4 12-2-2M5 20l3-3M19 20l-3-3M6 16l-3 4M18 16l3 4"/>',
  heart: '<path d="M12 21s-8-4.7-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 6.3-8 11-8 11Z"/>',
  bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/>',
  clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 10h6M9 14h6M9 18h4"/>',
  trophy: '<path d="M7 4h10v6a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 15v5M8 21h8"/>',
  portal: '<path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 7a5 5 0 1 0 5 5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
  pin: '<path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z"/><circle cx="12" cy="9" r="2.5"/>',
  hammer: '<path d="M14 3l7 7-3 3-7-7 3-3Z"/><path d="M11 6 4 13l4 4 7-7"/><path d="M3 21l4-4"/>',
  box: '<path d="M3 8l9-5 9 5v8l-9 5-9-5V8Z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  shield: '<path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Z"/><path d="M9 12l2 2 4-4"/>',
  pill: '<rect x="2.5" y="9.5" width="19" height="5" rx="2.5" transform="rotate(-45 12 12)"/><path d="M8 8l8 8"/>',
  food: '<path d="M12 3 4 20h16L12 3Z"/><path d="M9 15h6"/><circle cx="12" cy="16" r="1.1" fill="currentColor" stroke="none"/>',
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z"/><path d="M9 14a3 3 0 0 0 3 3"/>',
  bread: '<path d="M4 11a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v6H4v-6Z"/><path d="M8 9v2M12 9v2M16 9v2"/>',
  bed: '<path d="M3 7v12M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6"/><circle cx="7" cy="11" r="1.5"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
  diamond: '<path d="M6 4h12l3 6-9 10L3 10l3-6Z"/><path d="M3 10h18M9 4l3 16 3-16"/>',
  mech: '<rect x="5" y="8" width="14" height="11" rx="2"/><path d="M12 8V4M9 4h6"/><circle cx="9" cy="13" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="13" r="1.2" fill="currentColor" stroke="none"/><path d="M9 17h6M2 12h3M19 12h3"/>',
  rocket: '<path d="M12 2c4 2 6 6 6 10l-3 3H9l-3-3c0-4 2-8 6-10Z"/><circle cx="12" cy="9" r="1.8"/><path d="M9 15l-2 5 4-2M15 15l2 5-4-2"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  coin: '<circle cx="12" cy="12" r="9"/><rect x="9.5" y="9.5" width="5" height="5" rx=".4"/>',
  star: '<path d="M12 3l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.5 6.3 20.5l1.1-6.3L2.8 9.7l6.4-.9L12 3Z"/>',
  spark: '<path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2Z"/>',
  sparkles: '<path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3ZM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15" r="1.2" fill="currentColor" stroke="none"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  bulb: '<path d="M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-.8.8-1 1.5-1 3H9c0-1.5-.2-2.2-1-3Z"/>',
  sword: '<path d="M20 4 9 15M14 4h6v6L9 21l-6-6L14 4Z"/><path d="M4 16l4 4M3 21l3-3M17 7l-2 2"/>',
  blade: '<path d="M4 20c3-9 8-14 16-16-2 8-7 13-16 16Z"/><path d="M7 17l-3 3"/>',
  whip: '<path d="M4 4c6 1 10 3 8 7s-6 4-4 8c1.5 2.5 6 2 8 0"/><path d="M4 4l3 2"/>',
  staff: '<path d="M5 20 18 5"/><path d="M16 3l5 5-3 1-3-3 1-3Z"/>',
  spear: '<path d="M4 20 19 5"/><path d="M15 4l5 5M5 19l-2 2"/>',
  wand: '<path d="M4 20 17 7"/><path d="M15 5l4 4"/><path d="M19 3l.6 1.4L21 5l-1.4.6L19 7l-.6-1.4L17 5l1.4-.6L19 3Z"/>',
  fist: '<rect x="5" y="9" width="14" height="11" rx="3"/><path d="M8 9V6a2 2 0 0 1 4 0v3M12 9V5a2 2 0 0 1 4 0v4M16 9V7a2 2 0 0 1 3 1.7V13"/>',
  robe: '<path d="M8 3h8l3 4-3 2 1 12H7l1-12-3-2 3-4Z"/><path d="M12 3v8M9 12h6"/>',
  helmet: '<path d="M4 13a8 8 0 0 1 16 0v5H4v-5Z"/><path d="M12 5v8M4 13h16"/><path d="M9 18v2M15 18v2"/>',
  gloves: '<path d="M7 21v-7L5 9a1.5 1.5 0 0 1 2.5-1.7L9 9V4a1.5 1.5 0 0 1 3 0v5-6a1.5 1.5 0 0 1 3 0v6-4a1.5 1.5 0 0 1 3 0v6l1 3v7H7Z"/>',
  boots: '<path d="M7 3h5v9l5 3a4 4 0 0 1 3 3v3H5v-6l2-3V3Z"/><path d="M5 18h15"/>',
  ring: '<circle cx="12" cy="15" r="5"/><path d="M8.5 10 10 5h4l1.5 5"/><path d="M10 5l2 2 2-2"/>',
  amulet: '<path d="M8 3h8l-2 5h-4L8 3Z"/><path d="M12 8l6 6-6 7-6-7 6-6Z"/><circle cx="12" cy="15" r="1.5"/>',
  coffin: '<path d="M7 3h10l2 6-7 12L5 9l2-6Z"/><path d="M12 7v7M9 11h6"/>',
  gem: '<path d="M12 2 4 9l8 13 8-13-8-7Z"/><path d="M4 9h16M12 2v20M8 9l4 13 4-13"/>',
  herb: '<path d="M12 21c0-8 4-13 9-15-1 7-4 12-9 15ZM12 21C12 13 8 8 3 6c1 7 4 12 9 15Z"/><path d="M12 21V9"/>',
  hide: '<path d="M5 4c3 2 11 2 14 0 0 4-2 6-2 10 0 3 2 5 2 6H5c0-1 2-3 2-6 0-4-2-6-2-10Z"/>',
  ore: '<path d="M12 3l8 5-2 10-6 3-6-3L4 8l8-5Z"/><path d="M8 9l4 2 4-3M12 11v7"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16.5 9"/>',
  arrowUp: '<path d="M4 17l6-6 4 4 6-8"/><path d="M15 7h5v5"/>',
  maid: '<path d="M7 21V9l5-6 5 6v12H7Z"/><path d="M9 21v-6h6v6M9 11h6"/>',
  bandage: '<rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-45 12 12)"/><path d="M9 9l6 6M12 7.5v2M15.5 12h2"/>',
  alert: '<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v5"/><circle cx="12" cy="17" r=".9" fill="currentColor" stroke="none"/>',
  save: '<path d="M4 3h13l3 3v15H4V3Z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
  door: '<path d="M5 21V4h10v17M3 21h18"/><path d="M12 12h.01"/><path d="M15 12h2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  skull: '<path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 4.6 3 5.6V20h10v-3.4c1.6-1 3-2.8 3-5.6a8 8 0 0 0-8-8Z"/><circle cx="9" cy="11" r="1.4" fill="currentColor" stroke="none"/><circle cx="15" cy="11" r="1.4" fill="currentColor" stroke="none"/><path d="M10 17v3M14 17v3"/>',
  ghost: '<path d="M5 21V10a7 7 0 0 1 14 0v11l-2-2-2 2-2-2-2 2-2-2-2 2-2-2-2 2Z"/><circle cx="9.5" cy="10.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="14.5" cy="10.5" r="1.2" fill="currentColor" stroke="none"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/>',
  moon: '<path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z"/>',
};

export function iconSvg(name, cls = '') {
  const body = P[name] || P.box;
  return `<svg class="ico${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
}

export function hasIcon(name) {
  return Object.prototype.hasOwnProperty.call(P, name);
}

// 給 canvas 用的 SVG data URI（地圖上的設施、物品、任務標記也用同一套線條圖示）
export function iconDataUri(name, color = '#ffffff') {
  const body = P[name] || P.box;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" color="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// 介面標籤開頭的 emoji → 同一套線條圖示
export const EMOJI_ICON = {
  '🎒': 'bag', '📖': 'book', '👤': 'user', '📜': 'scroll', '🧭': 'compass', '🎯': 'target', '🧘': 'meditate',
  '🌐': 'globe', '🏰': 'castle', '🏯': 'sect', '⚙️': 'settings', '⚙': 'settings', '❓': 'help', '👁': 'eye',
  '💬': 'chat', '🤺': 'spar', '🤝': 'handshake', '🛒': 'shop', '🙇': 'grad', '🏦': 'bank', '⚖️': 'scale',
  '⚖': 'scale', '🎁': 'gift', '🔍': 'search', '🔎': 'search', '🚫': 'ban', '⏳': 'hourglass', '⚔️': 'swords',
  '⚔': 'swords', '💗': 'heart', '⚡': 'bolt', '📋': 'clipboard', '🏆': 'trophy', '🌀': 'portal', '📍': 'pin',
  '🔨': 'hammer', '📦': 'box', '🛡': 'shield', '🛡️': 'shield', '💊': 'pill', '🍙': 'food', '💧': 'drop',
  '🍞': 'bread', '🛏': 'bed', '🛏️': 'bed', '💼': 'briefcase', '💠': 'diamond', '🦾': 'mech', '🚀': 'rocket',
  '🚩': 'flag', '💰': 'coin', '⭐': 'star', '✳️': 'spark', '✴️': 'spark', '🔒': 'lock', '📥': 'download',
  '📘': 'book', '📌': 'pin', '✅': 'check', '📈': 'arrowUp', '💡': 'bulb', '✨': 'sparkles', '🩹': 'bandage',
  '🍶': 'drop', '🪙': 'coin', '🔮': 'gem', '🌿': 'herb', '🧶': 'hide', '🪨': 'ore', '🏹': 'target',
  '🔱': 'spear', '🪄': 'wand', '🪢': 'whip', '🥊': 'fist', '🥋': 'robe', '⛑️': 'helmet', '🧤': 'gloves',
  '👢': 'boots', '💍': 'ring', '📿': 'amulet', '⚰️': 'coffin', '🗿': 'ore', '🤖': 'mech', '🏮': 'bulb',
  '💾': 'save', '🚪': 'door', '⬇': 'download', '📂': 'box',
  '✳': 'spark', '✴': 'spark', '⛑': 'helmet', '⚰': 'coffin',
  '🛠️': 'hammer', '🛠': 'hammer', '⛩️': 'sect', '⛩': 'sect', '☠️': 'skull', '☠': 'skull',
  '👻': 'ghost', '❗': 'alert', '☀️': 'sun', '☀': 'sun', '🌙': 'moon',
};

const EMOJI_SPLIT = /^(\S+)(?:\s+|$)([\s\S]*)$/;

// 把「🎯 練功」這種標籤轉成 SVG + 文字；不在對照表的 emoji 原樣保留。
export function labelParts(label) {
  const s = String(label ?? '');
  const m = s.match(EMOJI_SPLIT);
  if (!m) return { icon: '', text: s };
  const raw = m[1].replace(/\uFE0F/g, '');
  const name = EMOJI_ICON[raw] || EMOJI_ICON[m[1]];
  if (!name) return { icon: '', text: s };
  return { icon: name, text: m[2] };
}

// 背包、地上物品與商店的圖示：依類型、部位與名字挑一個線條圖示。
export function itemIconName(it) {
  const name = String(it?.name || '');
  if (it?.type === 'corpse') return 'coffin';
  if (it?.type === 'weapon' || it?.weapon) {
    const sk = it.weapon?.skill;
    if (sk === 'spells' || /魔導|法杖/.test(name)) return 'wand';
    if (sk === 'unarmed' || /指虎|拳套|爪/.test(name)) return 'fist';
    if (sk === 'whip' || /鞭|索/.test(name)) return 'whip';
    if (/光劍|劍/.test(name)) return 'sword';
    if (sk === 'blade' || /刀/.test(name)) return 'blade';
    if (/弓/.test(name)) return 'target';
    if (/槍|矛|戟/.test(name)) return 'spear';
    if (sk === 'staff' || /杖|棍|棒/.test(name)) return 'staff';
    return 'sword';
  }
  if (it?.type === 'armor' || it?.armor) {
    const slot = it.armor?.slot;
    if (slot === 'head') return 'helmet';
    if (slot === 'hands') return 'gloves';
    if (slot === 'feet') return 'boots';
    if (slot === 'accessory') return /戒|環/.test(name) ? 'ring' : 'amulet';
    if (/袍|衣|裳/.test(name)) return 'robe';
    return 'shield';
  }
  if (it?.type === 'pill' || it?.pill) return it.pill?.effect === 'realm' ? 'gem' : 'pill';
  if (it?.type === 'drink' || it?.drink) return /酒/.test(name) ? 'drop' : 'drop';
  if (it?.type === 'book' || it?.book) return 'book';
  if (it?.type === 'food' || it?.food) return /肉/.test(name) ? 'food' : 'bread';
  if (/晶|核|鑽|寶石|玉/.test(name)) return 'gem';
  if (/鑰匙|鑰/.test(name)) return 'lock';
  if (/信|函|令|帖|符|籤/.test(name)) return 'scroll';
  if (/花|蓮/.test(name)) return 'herb';
  if (/草|藥草|靈芝|參/.test(name)) return 'herb';
  if (/皮|毛/.test(name)) return 'hide';
  if (/骨|牙|角|爪/.test(name)) return 'ore';
  if (/零件|齒輪|機/.test(name)) return 'mech';
  if (/礦|鐵|石/.test(name)) return 'ore';
  if (/鈴/.test(name)) return 'bulb';
  if (/鏡/.test(name)) return 'diamond';
  if (/箱|匣|盒/.test(name)) return 'box';
  if (/圖|卷|譜|書|冊|經/.test(name)) return 'scroll';
  if (/旗/.test(name)) return 'flag';
  return 'box';
}

export function itemIconSvg(it, cls = '') {
  return iconSvg(itemIconName(it), `item-ico${cls ? ` ${cls}` : ''}`);
}
