// 江湖資料轉接：把文字版核心的房間、人物、天象與出招，整理成舞台看得懂的資料。
// 只讀狀態、不改規則、不使用 world.rng（擲骰子只能由核心做），因此和文字版的結果完全一樣。

import { sceneOf } from '../../core/content/terrain.js';
import { CAST, sectOf, traitsOf } from './cast.js';

export const VERSION = 1;
const OUTDOOR_LAND = new Set(['城街', '原野', '水畔', '山嶺', '竹林', '雪原']);
const MAX_FOES = 5;
const MAX_EVENTS = 24;
const WEATHER = ['clear', 'clouds', 'breeze', 'rain', 'thunder', 'mist']; // 依 core/daemons/nature.js 的順序

const plain = (s) => String(s ?? '').replace(/\{[A-Z]{3}\}/g, '');
const hashOf = (s) => [...String(s)].reduce((h, ch) => (h * 31 + ch.codePointAt(0)) % 100003, 7);
const pct = (hp, max) => Math.max(0, Math.min(100, Math.round((hp / Math.max(1, max)) * 100)));

// ---------- 場景 ----------
// 地貌與擺設（core/content/terrain.js）→ 舞台的地貌與地標
const OUTDOOR = {
  城街: { biome: 'town', by: { 門: 'gate', 市: 'market', 寨: 'tent', 驛: 'gate', 殿: 'hall', 柳: 'willow' } },
  原野: { biome: 'steppe', by: { 田: 'wheat' } },
  水畔: { biome: 'water', by: { 橋: 'bridge', 港: 'boat', 瀑: 'peak' } },
  山嶺: { biome: 'mountain', by: { 亭: 'hall', 崖: 'peak' } },
  竹林: { biome: 'grove', by: { 竹: 'tree' } },
  洞窟: { biome: 'cave', by: {} },
  雪原: { biome: 'ice', by: {} },
  異域: { biome: 'void', by: { 天: 'gate' } },
  屋內: { biome: 'town', by: {} },
};
// 屋內匾額：武館與書房有通用的字；其餘掛自己的名字，名字太籠統（大殿、祭壇）就掛這座建築的名字
const PLAQUE = { 武: '尚武', 書: '藏經' };
const VAGUE = /^(?:大殿|正殿|前殿|後殿|偏殿|內殿|主殿|大廳|正廳|內堂|正堂|廳堂|祭壇|內室|密室|二樓|後院|大堂)$/;
const SHRINE = /土地|城隍|財神|山神|龍王|月老|關帝|媽祖|藥王/;
const HAN = (s) => s.replace(/[^\p{Script=Han}]/gu, '');
export function plaqueOf(name, prop) {
  const parts = plain(name).split(/[・·]/).map(HAN).filter(Boolean);
  if (prop === '廟' && SHRINE.test(name)) return '有求必應';
  if (PLAQUE[prop]) return PLAQUE[prop];
  const own = parts.at(-1) || '';
  const text = VAGUE.test(own) && parts.length > 1 ? parts.at(-2) : own;
  return text.length <= 4 ? text : '';
}
// 大殿、總壇與聚義廳是議事的地方，擺的是座椅與旗幟；供神佛的才擺香案
const SEAT = /殿|廳|總壇|宮|王座|議事/;
const HOLY = /佛|寺|祠|庵|觀|廟|禪|經|菩薩|羅漢|靈堂|教堂|祭壇|道觀/;
// 資料與描述對不上的房間：寨子的大廳在戶外旗標下，畫面仍要畫成廳
const INDOOR_ANYWAY = /聚義廳/;
// 反過來，標成室內、描述卻在露天的：渡口、風亭、街市、殿前廣場
const OPEN_AIR = {
  'w-pili/entry': ['steppe', 'hall'], 'w-xiuzhen/penglai-market': ['town', 'market'], 'w-xiake/chongyang-palace': ['mountain', 'hall'],
  'w-xiake/moscow-palace': ['ice', null], 'ghost/gate': ['void', null],
};

export function sceneData(room, zone) {
  const s = sceneOf(room, zone);
  const seed = hashOf(room.id);
  const base = { v: VERSION, seed, terrain: s.terrain, prop: s.prop, qi: zone?.world && /xiuzhen/.test(room.zone) ? 'rich' : 'thin' };
  const name = plain(room.name);
  if (OPEN_AIR[room.id]) return { ...base, biome: OPEN_AIR[room.id][0], feature: OPEN_AIR[room.id][1], indoor: false };
  // 地貌已經指定是街道或水邊的（各地的渡口與驛亭），就照地貌畫
  const indoor = (!room.outdoor && !OUTDOOR_LAND.has(s.terrain)) || INDOOR_ANYWAY.test(name);
  // 名字是洞，畫面就是洞；雪地裡的洞帶一層冰色
  if (s.terrain === '雪原' && /洞|窟/.test(name.split(/[・·]/).pop())) return { ...base, biome: 'cave', feature: null, indoor: true, tone: 'ice', pool: /潭|泉|池/.test(name) };
  if (s.terrain === '洞窟') return { ...base, biome: 'cave', feature: null, indoor };
  if (s.terrain === '異域' && s.prop !== '天') return { ...base, biome: 'void', feature: null, indoor: false };
  if (indoor) {
    const lair = /寨|聚義/.test(name);
    const prop = lair ? '寨' : s.prop === '機' ? '' : s.prop === '廟' && SEAT.test(name) && !HOLY.test(name) ? '殿' : s.prop;
    return { ...base, biome: 'indoor', feature: null, indoor: true, prop, plaque: lair ? '聚義' : plaqueOf(name, prop) };
  }
  if (s.terrain === '異域' && s.prop === '天') return { ...base, biome: 'sect', feature: null, indoor: false, qi: 'xian' };
  const t = OUTDOOR[s.terrain] || OUTDOOR.原野;
  return { ...base, biome: t.biome, feature: t.by[s.prop] || null, indoor: false, tone: s.terrain === '原野' && s.prop === '漠' ? 'fire' : null };
}

export function skyData(world) {
  const n = world.d.nature;
  return { v: VERSION, shichen: n.now().shichen, night: n.isNight(), weather: WEATHER[n.weather] || 'clear' };
}

// ---------- 人物 ----------
const SHAPE = [
  ['golem', /傀|石衛|鐵衛|石像|木人|銅人|器靈/],
  ['serpent', /蛇|蟒|蛟|龍|蜈蚣|青竹絲|鰻/],
  ['bird', /雞|鴨|鵝|雀|鷹|鵬|鳥|雕|鵰|禽|鳳|蝠|鶴|梟/],
  ['insect', /蜂|蟲|蛛|蠍|蟻|蝶|蟹/],
];
export function shapeOf(l) {
  const animal = l.has?.('animal') || l.has?.('machine') || l.gender === 'none';
  const name = plain(l.name);
  if (!animal) return 'human';
  const hit = SHAPE.find(([, re]) => re.test(name))?.[0];
  if (hit) return hit;
  if (l.has?.('animal')) return 'beast';
  return /靈|魂|影|煞|鬼|怨|魅|魔|妖/.test(name) ? 'spirit' : 'golem';
}

// 身分決定服裝：頭銜比名字準（「大夫」「掌櫃」常寫在頭銜裡）
const ROLE = [
  ['child', /童|小孩|小石頭/], ['monk', /僧|和尚|方丈|大師|喇嘛|沙彌|師太|尼姑/], ['robber', /匪|賊|嘍囉|打手|刺客|殺手|寨主|寨眾/],
  ['guard', /衛|兵(?!器)|卒|將軍|捕快|捕頭|鏢頭|鏢師|教頭|護院/], ['merchant', /掌櫃|老闆|商|販|掌事/], ['clerk', /大夫|郎中|里正|書生|先生|廟祝|師爺/],
  ['boatman', /車夫|老農|農夫|漁|船夫|樵/], ['smith', /鐵匠|匠/], ['demon', /魔|鬼|邪|血|毒/],
];
// 一方之主：只看頭銜
const LORD = /皇帝|天子|國主|大汗|王爺|親王|教主|盟主|莊主|城主|宮主|閣主|島主|谷主/;
export const roleOf = (l) => ROLE.find(([, re]) => re.test(`${plain(l.title)}${plain(l.name)}`))?.[0] || (LORD.test(plain(l.title)) ? 'lord' : null);

// 描述、門派與要角名冊：畫面照著文字畫
const seen = new Map();
const traitsFor = (l) => {
  const text = typeof l.desc === 'string' ? l.desc : '';
  let t = seen.get(text);
  if (!t) { const got = traitsOf(plain(text)); t = { ...got, id: JSON.stringify(got) }; if (seen.size > 1500) seen.clear(); seen.set(text, t); }
  return t;
};
const familyOf = (l) => (typeof l.family === 'string' ? l.family : l.family?.id || null);

const armCat = (world, l) => world.d.skills.attackCat(l);

export function actorData(world, p, l, marks = {}) {
  const shape = shapeOf(l);
  const combat = world.d.combat;
  const fightable = !l.isPlayer && !l.isFatima && !combat.isProtected(l);
  const rank = l.rank === 'boss' || l.rank === 'elite' ? l.rank : null;
  const human = shape === 'human';
  return {
    ref: `@${l.uid}`, uid: l.uid, name: plain(l.name).replace(/\([^)]*\)$/, ''), shape, female: l.gender === 'female' || /師太|尼姑|比丘尼/.test(plain(l.name)),
    ...(human ? { arm: armCat(world, l), role: roleOf(l), ...(CAST[l.protoId] ? { cast: l.protoId } : { sect: sectOf(familyOf(l), plain(l.title)), traits: l.isPlayer ? null : traitsFor(l) }) } : {}),
    ...((rank || (human && LORD.test(plain(l.title)))) && l.title ? { title: plain(l.title).slice(0, 24) } : {}),
    rank, level: fightable && l.level ? l.level : null,
    kind: l.isPlayer ? 'player' : l.sim ? 'sim' : 'npc',
    mark: l.protoId ? marks[l.protoId]?.mark || '' : '',
    hostile: !!(l.targets?.includes(p) || l.has?.('aggressive')),
  };
}

// 房間裡除了自己以外的人：任務相關的排前面，其次是能打交道的。正在幫自己打的標成同伴
export function actorsData(world, p, room) {
  const marks = world.d.ui.npcMarks?.(p, room) || {};
  const foes = new Set(p.targets);
  const list = room.livings().filter((l) => l !== p && !l.dead).slice(0, 24).map((l) => {
    const a = actorData(world, p, l, marks);
    if (!foes.has(l) && l.targets?.some((t) => foes.has(t))) a.kind = 'partner';
    return a;
  });
  return list.sort((a, b) => (b.mark ? 1 : 0) - (a.mark ? 1 : 0));
}

export const actorsSignature = (list) => list.map((a) => `${a.uid}${a.kind[0]}${a.mark}${a.hostile ? '!' : ''}${a.level || ''}`).join();

export function exitsData(world, p, room) {
  const S = world.d.service;
  const danger = S?.exitDangers(p, room) || {};
  return Object.entries(room.exits).map(([dir, to]) => ({ dir, to, name: plain(world.room(to)?.name || ''), danger: danger[dir] || null }));
}

export const playerData = (world, p) => ({
  name: plain(p.name), female: p.gender === 'female', weapon: armCat(world, p),
  tier: Math.min(4, p.realm || 0), realm: p.realm || 0, hp: Math.max(0, p.hp), maxHp: p.maxHp,
});

// ---------- 出招 ----------
// 包一層核心的方法收集事件；呼叫原方法時參數與回傳值都不動。
export class FightFeed {
  constructor(world, player) {
    this.world = world;
    this.player = player; // () => 目前的玩家
    this.queue = [];
    this.seen = new Set();
    this.fight = null;
    this.count = 0;
    this.ctx = null;
    this.hook();
  }

  // 和玩家有關的一方：本人、他的對手、幫他打的人
  concerns(p, l) {
    return l === p || p.targets.includes(l) || !!l?.targets?.includes(p) || l?.ally?.leader === p || !!l?.targets?.some((t) => p.targets.includes(t));
  }

  hook() {
    const w = this.world;
    const feed = this;
    const combat = w.d.combat;
    const attack = combat.attack;
    combat.attack = function (a, t, opts = {}) {
      const before = feed.ctx;
      // 這一擊用哪一類兵器：指定類別 > 輪到的那隻手 > 慣用類別
      const hands = a.weapons?.() || [];
      const hand = !opts.bare && hands.length > 1 ? hands[a.nextOffhand ? 1 : 0] : a.weapon?.();
      const cat = opts.cat || (!opts.bare && hand?.weapon ? hand.weapon.skill : w.d.skills.attackCat(a));
      feed.ctx = { a, t, cat, skill: typeof opts.special === 'string' ? opts.special : null, special: !!opts.special, sp: opts.skill ?? null };
      try {
        return attack.call(this, a, t, opts);
      } finally {
        feed.ctx = before;
      }
    };
    // 出招的武功名：記下核心自己挑中的那一門，不另外擲骰
    const skills = w.d.skills;
    const pick = skills.pick;
    skills.pick = function (l, cat) {
      const sp = pick.call(this, l, cat);
      if (feed.ctx && feed.ctx.a === l && feed.ctx.cat === cat && !feed.ctx.sp) feed.ctx.sp = sp;
      return sp;
    };
    const duel = w.d.duel;
    const note = duel.note;
    duel.note = function (kind, a, t, more = {}) {
      feed.record(kind, a, t, more);
      return note.call(this, kind, a, t, more);
    };
    const knockOut = combat.knockOut;
    combat.knockOut = function (t, a) {
      feed.record('faint', a, t);
      return knockOut.call(this, t, a);
    };
  }

  ref(l, p) {
    return l === p ? 'me' : `@${l.uid}`;
  }

  record(kind, a, t, more = {}) {
    const p = this.player();
    if (!p || !t || t.room?.() !== p.room?.() || !this.concerns(p, t) || (a && !this.concerns(p, a))) return;
    for (const l of [a, t]) if (l && l !== p) this.seen.add(l);
    if (kind === 'down' || kind === 'faint') {
      this.queue.push({ t: 'down', to: this.ref(t, p), dead: kind === 'down' });
      return;
    }
    if (kind !== 'hit' && kind !== 'dodge' && kind !== 'parry') return;
    if (!a) return;
    const c = this.ctx && this.ctx.a === a ? this.ctx : null;
    const special = !!(more.special || c?.special);
    const name = c?.skill || (c?.sp ? this.world.d.skills.def(c.sp)?.name : null) || null;
    const dmg = kind === 'hit' ? Math.round(more.dmg || 0) : 0;
    this.queue.push({
      t: 'attack', from: this.ref(a, p), to: this.ref(t, p), cat: c?.cat || this.world.d.skills.attackCat(a), el: null,
      skill: name, result: kind, dmg, big: special, crit: !!more.crit, left: pct(t.hp - dmg, t.maxHp),
      ...(a !== p && p.targets.includes(t) ? { ally: true } : {}),
    });
  }

  // 超過上限時合併普通攻擊；絕招、暴擊、擊倒、自己受創不合併
  compact(events) {
    if (events.length <= MAX_EVENTS) return events;
    const out = [];
    const merged = new Map();
    for (const e of events) {
      if (e.t !== 'attack' || e.big || e.crit || e.to === 'me') { out.push(e); continue; }
      const k = `${e.from}|${e.to}|${e.result}`;
      const m = merged.get(k);
      if (!m) { const c = { ...e, n: 1 }; merged.set(k, c); out.push(c); } else { m.dmg += e.dmg; m.left = e.left; m.n++; }
    }
    return out.slice(-MAX_EVENTS);
  }

  foes(p) {
    const room = p.room();
    const list = [...new Set([...p.targets, ...this.seen])].filter((l) => l !== p && !l.isPlayer && !l.isFatima && !l.targets?.some((t) => p.targets.includes(t)));
    return list.slice(0, MAX_FOES).map((l) => ({
      ...actorData(this.world, p, l), hostile: true, hp: pct(l.dead ? 0 : Math.max(0, l.hp), l.maxHp),
      gone: l.dead || l.room?.() !== room, down: l.unconscious > 0, charging: l.charging?.name || null,
    }));
  }

  // 有事發生或開打／收手時回傳一包 combat，否則 null
  flush() {
    const p = this.player();
    if (!p || !p.room?.()) return this.reset();
    const fighting = p.isFighting() && p.targets.some((t) => t.env && t.room() === p.room());
    const events = this.queue;
    const charging = fighting ? p.targets.map((t) => t.charging?.name || '').join() : '';
    if (!events.length && fighting === !!this.fight && charging === (this.fight?.charging ?? '')) return null;
    if (!this.fight && !fighting && !events.length) return null;
    if (!this.fight) this.fight = { id: `f-${++this.count}`, seq: 0, fresh: true, charging: '' };
    const f = this.fight;
    f.charging = charging;
    const out = this.compact(events);
    this.queue = [];
    if (f.fresh) out.unshift({ t: 'start' });
    if (!fighting) out.push({ t: 'end' });
    const packet = { v: VERSION, fightId: f.id, seq: f.seq++, foes: this.foes(p), events: out };
    f.fresh = false;
    if (!fighting) {
      this.fight = null;
      this.seen.clear();
    }
    return packet;
  }

  reset() {
    this.queue = [];
    this.seen.clear();
    this.fight = null;
    return null;
  }
}
