// 地形：依房間名稱、旗標、區域判斷地形，並在畫布上畫出地塊。分類是純函式（可測試），畫圖要 2D context。

// 依序比對房間名稱的關鍵字，先比對到的優先
const RULES = [
  ['void', /虛數|星門|裂隙|異度|夢魘|復生之門|棄天/],
  ['sky', /雲海|雲頂|浮島|雲梯|雲龍|琉璃台|天關之巔|仙境/],
  ['candy', /糖|搖籃曲/],
  ['water', /溪|湖|河|瀑|泉|澗|沼|堤|渡口|碼頭|水橋|冥河|雷池/],
  ['cave', /洞|窟|墓|地下|井|甬道|坑|深淵|石洞/],
  ['tech', /艙|機庫|反應爐|兵工廠|培育|資料庫|全像|閘門|升降|運輸|熔鑄|能源|星核|星紋|機關樓|甲板|星港|齒輪|發條/],
  ['temple', /殿|廟|寺|神社|祭壇|佛|禪|教堂|聖所|神殿|咒壇|方丈/],
  ['castle', /城堡|王宮|王座|城門|要塞|關$|焚天關|風雷關|哨塔|哨站|王府|外牆|鏢局|寨/],
  ['forest', /林|竹|松|蕨|藤|苔|森|篁|叢|蕈|古木/],
  ['mountain', /山|峰|崖|嶺|石階|棧道|天梯|稜線|高地|觀星台|殘星台|渡劫坪|練功坪|擂台|論武台|峽谷/],
  ['desert', /沙|漠|灘|鹽|焦土|玻璃化|灰燼|裂谷|戰壕|戰場|溝|荒原|戰坪|窪|焚毀/],
  ['farm', /麥|田|農/],
  ['plaza', /廣場|前庭|市集|鎮口|大街|古街|東關街|門$|門口|山門|谷口|石坪|大道|觀戰席/],
  ['road', /路|道|徑|巷|街|岔口/],
  ['interior', /店|鋪|舖|館|坊|屋|舍|樓|堂|廳|室|寢|客棧|酒|茶|工房|本部|公會|旅店|圖書|書廊|錢莊|當鋪|診所|鐘樓|閣|塔|亭|別院|蛇園|後院/],
];

const ZONE_DEFAULT = {
  village: 'farm', capital: 'plaza', mountains: 'mountain', wilds: 'desert', ruins: 'tech', abyss: 'tech',
  ghost: 'void', starport: 'tech', tower: 'tower', eastwood: 'forest', peak: 'mountain', hasuha: 'desert', gate: 'void',
};

export function terrainOf(room) {
  const name = String(room.name || '');
  if (room.zone === 'tower') return 'tower';
  if (room.zone === 'ghost' || room.zone === 'gate') return 'void';
  for (const [t, re] of RULES) if (re.test(name)) return t;
  const flags = room.flags instanceof Set ? room.flags : new Set(room.flags || []);
  if (!flags.has('outdoor')) return 'interior';
  return ZONE_DEFAULT[room.zone] || 'grass';
}

// 房間功能圖示：看房間旗標與會在這裡出生的 NPC
export function roomIcon(room, world) {
  const flags = room.flags instanceof Set ? room.flags : new Set(room.flags || []);
  if (flags.has('portal')) return '🌀';
  if (room.zone === 'gate') return '🌀';
  if (flags.has('spaceport')) return '🚀';
  if (flags.has('hangar')) return '🛠️';
  if (flags.has('recall')) return '⛩️';
  if (flags.has('bank')) return '🏦';
  for (const s of room.spawns || []) {
    if (s.kind !== 'npc') continue;
    const p = world?.protos.get(s.id);
    if (!p) continue;
    const f = new Set(p.flags || []);
    if (p.master) return '🥋';
    if (f.has('meister')) return '💠';
    if (f.has('mhdealer')) return '🤖';
    if (f.has('banker')) return '🏦';
    if (f.has('pawn')) return '⚖️';
    if (f.has('bounty')) return '📋';
    if (f.has('priest')) return '💒';
    if (p.shop) return '🛒';
  }
  if (flags.has('war')) return '⚔️';
  if (flags.has('claimable')) return '🚩';
  for (const s of room.spawns || []) {
    const p = s.kind === 'npc' ? world?.protos.get(s.id) : null;
    if (p && (p.flags || []).includes('boss')) return '☠️';
  }
  return '';
}

// 地形配色：底色、深色、點綴色、地圖上的道路色
export const PALETTE = {
  grass: { base: '#3f6b3a', dark: '#2c4f2a', accent: '#8fbf5a', road: '#a68a5b' },
  farm: { base: '#7a7a35', dark: '#5b5a26', accent: '#d8c25a', road: '#a68a5b' },
  forest: { base: '#24452c', dark: '#16301d', accent: '#4f8f4f', road: '#7d6a48' },
  mountain: { base: '#5b5f6b', dark: '#3c3f48', accent: '#c8ccd6', road: '#8d8676' },
  water: { base: '#24577a', dark: '#173d58', accent: '#7cc4e8', road: '#9a8e72' },
  desert: { base: '#9a7445', dark: '#74532e', accent: '#d6b27a', road: '#b89a6a' },
  road: { base: '#6b5d45', dark: '#4e4331', accent: '#a69272', road: '#b49d76' },
  plaza: { base: '#6e6a62', dark: '#4f4c46', accent: '#b8b0a0', road: '#bdb3a0' },
  interior: { base: '#6a4a33', dark: '#4b3322', accent: '#c49a6c', road: '#9c7b58' },
  temple: { base: '#7a2f2f', dark: '#552020', accent: '#e6c36a', road: '#b0905a' },
  castle: { base: '#575a63', dark: '#3b3d44', accent: '#9aa0ad', road: '#8f8a80' },
  cave: { base: '#33302f', dark: '#1f1d1c', accent: '#6d6560', road: '#5e554c' },
  tech: { base: '#26344a', dark: '#18222f', accent: '#5fd3ff', road: '#4b6a88' },
  void: { base: '#2c1f4a', dark: '#190f2f', accent: '#c59bff', road: '#7d63b8' },
  sky: { base: '#5d87b8', dark: '#3f6a9a', accent: '#f2f6ff', road: '#c9d8ee' },
  candy: { base: '#b9779e', dark: '#8f5578', accent: '#ffe0f0', road: '#f0c0d8' },
  tower: { base: '#4a4560', dark: '#322e44', accent: '#d8c27a', road: '#8c84a8' },
};

export const TERRAIN_NAMES = {
  grass: '草地', farm: '田野', forest: '森林', mountain: '山地', water: '水域', desert: '荒地', road: '道路', plaza: '廣場',
  interior: '室內', temple: '殿堂', castle: '城寨', cave: '洞穴', tech: '遺跡科技', void: '虛空', sky: '雲端', candy: '夢境', tower: '試煉塔',
};

// 由字串產生可重現的亂數（同一個房間每次畫出來都一樣）
export function seeded(str) {
  let h = 2166136261;
  for (const ch of String(str)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const DECOR = {
  grass(ctx, s, R, pal) {
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = s * 0.012;
    for (let i = 0; i < 26; i++) {
      const x = R() * s;
      const y = R() * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - s * 0.015, y - s * 0.04);
      ctx.moveTo(x, y);
      ctx.lineTo(x + s * 0.015, y - s * 0.045);
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = ['#f3e39a', '#f6b3c8', '#ffffff'][i % 3];
      ctx.beginPath();
      ctx.arc(R() * s, R() * s, s * 0.012, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  farm(ctx, s, R, pal) {
    ctx.strokeStyle = pal.accent;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = s * 0.02;
    const tilt = (R() - 0.5) * 0.4;
    for (let i = 1; i < 9; i++) {
      ctx.beginPath();
      ctx.moveTo(0, (i / 9) * s - tilt * s);
      ctx.lineTo(s, (i / 9) * s + tilt * s);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  },
  forest(ctx, s, R, pal) {
    const trees = [];
    for (let i = 0; i < 11; i++) trees.push([R() * s, R() * s, s * (0.07 + R() * 0.06)]);
    trees.sort((a, b) => a[1] - b[1]);
    for (const [x, y, r] of trees) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(x + r * 0.2, y + r * 0.5, r, r * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  mountain(ctx, s, R, pal) {
    const n = 2 + Math.floor(R() * 2);
    for (let i = 0; i < n; i++) {
      const cx = s * (0.2 + R() * 0.6);
      const base = s * (0.65 + R() * 0.25);
      const h = s * (0.35 + R() * 0.25);
      const w = h * (0.8 + R() * 0.4);
      ctx.fillStyle = pal.dark;
      ctx.beginPath();
      ctx.moveTo(cx - w / 2, base);
      ctx.lineTo(cx, base - h);
      ctx.lineTo(cx + w / 2, base);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.moveTo(cx, base - h);
      ctx.lineTo(cx + w / 2, base);
      ctx.lineTo(cx + w * 0.1, base);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.14, base - h * 0.72);
      ctx.lineTo(cx, base - h);
      ctx.lineTo(cx + w * 0.14, base - h * 0.72);
      ctx.lineTo(cx + w * 0.05, base - h * 0.78);
      ctx.lineTo(cx - w * 0.04, base - h * 0.7);
      ctx.closePath();
      ctx.fill();
    }
  },
  water(ctx, s, R, pal) {
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = s * 0.014;
    ctx.globalAlpha = 0.7;
    for (let i = 0; i < 9; i++) {
      const x = R() * s * 0.8;
      const y = R() * s;
      const w = s * (0.1 + R() * 0.12);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + w / 4, y - s * 0.025, x + w / 2, y);
      ctx.quadraticCurveTo(x + (w * 3) / 4, y + s * 0.025, x + w, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  },
  desert(ctx, s, R, pal) {
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = s * 0.018;
    ctx.globalAlpha = 0.6;
    for (let i = 0; i < 5; i++) {
      const y = R() * s;
      ctx.beginPath();
      ctx.moveTo(-s * 0.1, y);
      ctx.bezierCurveTo(s * 0.3, y - s * 0.12, s * 0.6, y + s * 0.1, s * 1.1, y - s * 0.04);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.dark;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.ellipse(R() * s, R() * s, s * (0.015 + R() * 0.03), s * 0.015, R() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  road(ctx, s, R, pal) {
    ctx.fillStyle = pal.accent;
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 22; i++) {
      ctx.beginPath();
      ctx.ellipse(R() * s, R() * s, s * 0.018, s * 0.012, R() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  },
  plaza(ctx, s, R, pal) {
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = s * 0.01;
    const n = 6;
    for (let i = 1; i < n; i++) {
      ctx.beginPath();
      ctx.moveTo((i / n) * s, 0);
      ctx.lineTo((i / n) * s, s);
      ctx.moveTo(0, (i / n) * s);
      ctx.lineTo(s, (i / n) * s);
      ctx.stroke();
    }
    ctx.strokeStyle = pal.accent;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = s * 0.02;
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  },
  interior(ctx, s, R, pal) {
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = s * 0.012;
    for (let i = 1; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(0, (i / 8) * s);
      ctx.lineTo(s, (i / 8) * s);
      ctx.stroke();
      const off = R() * s;
      ctx.beginPath();
      ctx.moveTo(off, ((i - 1) / 8) * s);
      ctx.lineTo(off, (i / 8) * s);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(150,40,40,0.55)';
    roundRect(ctx, s * 0.28, s * 0.3, s * 0.44, s * 0.4, s * 0.04);
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.globalAlpha = 0.6;
    ctx.stroke();
    ctx.globalAlpha = 1;
  },
  temple(ctx, s, R, pal) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    roundRect(ctx, s * 0.2, s * 0.18, s * 0.6, s * 0.64, s * 0.05);
    ctx.fill();
    ctx.fillStyle = pal.accent;
    for (const x of [0.28, 0.72]) for (const y of [0.3, 0.5, 0.7]) {
      ctx.beginPath();
      ctx.arc(s * x, s * y, s * 0.035, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = s * 0.015;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.2);
    ctx.lineTo(s * 0.5, s * 0.8);
    ctx.stroke();
  },
  castle(ctx, s, R, pal) {
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = s * 0.012;
    for (let r = 0; r < 7; r++) {
      const y = (r / 7) * s;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(s, y);
      ctx.stroke();
      for (let c = 0; c < 5; c++) {
        const x = ((c + (r % 2) * 0.5) / 5) * s;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + s / 7);
        ctx.stroke();
      }
    }
    ctx.fillStyle = pal.accent;
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 5; i++) ctx.fillRect(s * (0.1 + i * 0.18), 0, s * 0.1, s * 0.08);
    ctx.globalAlpha = 1;
  },
  cave(ctx, s, R, pal) {
    const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.1, s / 2, s / 2, s * 0.6);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = pal.accent;
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 8; i++) {
      const x = R() * s;
      const y = R() * s;
      const r = s * (0.02 + R() * 0.04);
      ctx.beginPath();
      ctx.moveTo(x - r, y + r);
      ctx.lineTo(x, y - r * 1.5);
      ctx.lineTo(x + r, y + r);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  },
  tech(ctx, s, R, pal) {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = s * 0.012;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo((i / 4) * s, 0);
      ctx.lineTo((i / 4) * s, s);
      ctx.moveTo(0, (i / 4) * s);
      ctx.lineTo(s, (i / 4) * s);
      ctx.stroke();
    }
    ctx.strokeStyle = pal.accent;
    ctx.shadowColor = pal.accent;
    ctx.shadowBlur = s * 0.05;
    ctx.lineWidth = s * 0.014;
    ctx.globalAlpha = 0.75;
    for (let i = 0; i < 3; i++) {
      let x = R() * s;
      let y = R() * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 3; k++) {
        if (R() < 0.5) x = Math.max(0, Math.min(s, x + (R() - 0.5) * s * 0.6));
        else y = Math.max(0, Math.min(s, y + (R() - 0.5) * s * 0.6));
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, s * 0.02, 0, Math.PI * 2);
      ctx.fillStyle = pal.accent;
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  },
  void(ctx, s, R, pal) {
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = R() < 0.3 ? pal.accent : '#ffffff';
      ctx.globalAlpha = 0.3 + R() * 0.7;
      ctx.beginPath();
      ctx.arc(R() * s, R() * s, s * (0.004 + R() * 0.012), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = s * 0.012;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 4; a += 0.2) {
      const r = s * 0.02 + a * s * 0.025;
      const x = s / 2 + Math.cos(a) * r;
      const y = s / 2 + Math.sin(a) * r;
      if (a === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  },
  sky(ctx, s, R, pal) {
    for (let i = 0; i < 4; i++) {
      const x = R() * s;
      const y = R() * s;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.arc(x + k * s * 0.05, y + (k % 2) * s * 0.02, s * (0.04 + R() * 0.03), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },
  candy(ctx, s, R) {
    const cols = ['#fff3a8', '#a8e6ff', '#ffffff', '#c6ffb0', '#ff9ccf'];
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = cols[i % cols.length];
      ctx.save();
      ctx.translate(R() * s, R() * s);
      ctx.rotate(R() * Math.PI);
      ctx.fillRect(-s * 0.02, -s * 0.006, s * 0.04, s * 0.012);
      ctx.restore();
    }
  },
  tower(ctx, s, R, pal) {
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = s * 0.012;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo((i / 5) * s, 0);
      ctx.lineTo((i / 5) * s, s);
      ctx.moveTo(0, (i / 5) * s);
      ctx.lineTo(s, (i / 5) * s);
      ctx.stroke();
    }
    ctx.strokeStyle = pal.accent;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = s * 0.02;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 - Math.PI / 2;
      const x = s / 2 + Math.cos(a) * s * 0.28;
      const y = s / 2 + Math.sin(a) * s * 0.28;
      if (!k) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 1;
  },
};

// 畫一個地塊到 ctx（座標 0..size）。opts.dark：黑暗房間
export function paintTile(ctx, terrain, seedStr, size, opts = {}) {
  const pal = PALETTE[terrain] || PALETTE.grass;
  const R = seeded(seedStr);
  const s = size;
  const r = s * 0.12;
  ctx.save();
  roundRect(ctx, 0, 0, s, s, r);
  ctx.clip();
  const g = ctx.createLinearGradient(0, 0, s, s);
  g.addColorStop(0, pal.base);
  g.addColorStop(1, pal.dark);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  // 底紋雜點
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 40; i++) ctx.fillRect(R() * s, R() * s, s * 0.02, s * 0.02);
  (DECOR[terrain] || DECOR.grass)(ctx, s, R, pal);
  if (opts.dark) {
    ctx.fillStyle = 'rgba(5,5,12,0.45)';
    ctx.fillRect(0, 0, s, s);
  }
  // 內陰影
  const v = ctx.createRadialGradient(s / 2, s / 2, s * 0.35, s / 2, s / 2, s * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, s, s);
  ctx.restore();
  ctx.save();
  roundRect(ctx, s * 0.01, s * 0.01, s * 0.98, s * 0.98, r);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = s * 0.015;
  ctx.stroke();
  ctx.restore();
}

export { roundRect };
