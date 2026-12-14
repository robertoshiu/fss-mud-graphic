// 萬王之王（單機版）：電腦國家、國戰事件、領地稅收與守衛增援。
// 多人版的國家要靠其他玩家互相爭奪據點；單機版只有自己一個人，所以由電腦扮演三個對手國家。
// 只使用核心既有的資料（world.state.nations／claims）與函式（spawnGuard、guardIn、claimText），不修改核心。

import { Npc } from '../core/entity.js';

// 電腦國家：名字與君主都是原創
export const AI_NATIONS = [
  { name: '赤焰王國', king: '赤焰女王', color: '#e0564f', treasury: 12000, claims: 2, desc: '以火焰紋章為旗的騎士王國，擅長正面衝鋒。' },
  { name: '蒼穹聯邦', king: '蒼穹執政官', color: '#4fa3e0', treasury: 20000, claims: 1, desc: '商人與工匠組成的聯邦，國庫最充實，守衛也最強。' },
  { name: '霜狼部族', king: '霜狼大汗', color: '#9fd8e8', treasury: 8000, claims: 1, desc: '從北方冰原南下的遊牧部族，喜歡趁虛而入。' },
];

const PALETTE = ['#f2c14e', '#7bd389', '#c38cff', '#ff9f68', '#5ad1c8', '#ff7aa2'];

export const TAX_PER_CLAIM = 30; // 每個據點每分鐘為國庫帶來的稅收
const WAR_EVERY = 6; // 平均幾分鐘發生一次國戰事件
const RESPAWN_MIN = 4; // 守衛被打倒後幾分鐘補上
const LOG_MAX = 30;
export const PROTECT_MIN = 20; // 玩家剛占領的據點有幾分鐘不會被攻打

export function nationColor(world, id) {
  const n = world.state.nations[id];
  if (n?.color) return n.color;
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

// 和核心 spawnGuard 的公式一致：國庫越多，守衛越強
export function guardLevel(n) {
  return Math.min(80, 25 + Math.floor((n?.treasury || 0) / 2000));
}

export function claimRooms(world) {
  return [...world.rooms.values()].filter((r) => r.has('claimable'));
}

export function claimsOf(world, nid) {
  return Object.entries(world.state.claims || {}).filter(([, c]) => c === nid).map(([r]) => r);
}

export class Rivals {
  constructor(game) {
    this.game = game;
    this.enabled = true;
  }

  get w() {
    return this.game.world;
  }

  get state() {
    const s = this.w.state;
    s.gfxRivals ||= { log: [], minute: 0, down: {}, protect: {}, owned: {} };
    s.gfxRivals.protect ||= {};
    s.gfxRivals.owned ||= {};
    s.gfxRivals.log ||= [];
    s.gfxRivals.down ||= {};
    return s.gfxRivals;
  }

  aiNations() {
    return Object.values(this.w.state.nations).filter((n) => n.ai);
  }

  // 第一次載入時建立電腦國家，把一部分無主據點分給它們
  seed() {
    const w = this.w;
    if (this.state.seeded) return false;
    w.state.claims ||= {};
    const free = claimRooms(w).filter((r) => !w.state.claims[r.id]);
    for (const def of AI_NATIONS) {
      const id = `n${w.state.nextNation++}`;
      w.state.nations[id] = { id, name: def.name, king: def.king, members: {}, treasury: def.treasury, created: Date.now(), ai: true, color: def.color, desc: def.desc };
      for (let i = 0; i < def.claims && free.length; i++) {
        const room = free.splice(w.rng.range(0, free.length - 1), 1)[0];
        w.state.claims[room.id] = id;
      }
    }
    this.state.seeded = Date.now();
    w.d.nation.restoreGuards();
    return true;
  }

  record(text, mine) {
    const log = this.state.log;
    log.unshift({ t: Date.now(), text, mine: !!mine });
    log.length = Math.min(log.length, LOG_MAX);
  }

  // 對玩家說一句國戰訊息（會出現在訊息區，也會跳出提示）
  tell(text) {
    this.game.player?.tell(`{HIY}【國戰】${text}{NOR}\n`);
  }

  // 每分鐘呼叫一次：收稅、補守衛、偶爾發生國戰
  tick() {
    const w = this.w;
    const p = this.game.player;
    if (!p || !this.enabled) return;
    const st = this.state;
    st.minute = (st.minute || 0) + 1;
    // 玩家新占領的據點：給一段保護期
    const owned = {};
    for (const [roomId, nid] of Object.entries(w.state.claims || {})) {
      if (nid !== p.nation) continue;
      owned[roomId] = 1;
      if (!st.owned[roomId]) st.protect[roomId] = st.minute + PROTECT_MIN;
    }
    st.owned = owned;
    // 稅收
    for (const n of Object.values(w.state.nations)) {
      const count = claimsOf(w, n.id).length;
      n.treasury = (n.treasury || 0) + count * TAX_PER_CLAIM + (n.ai ? 15 : 0);
    }
    // 守衛增援
    for (const [roomId, nid] of Object.entries(w.state.claims || {})) {
      const room = w.room(roomId);
      if (!room || !w.state.nations[nid]) continue;
      if (w.d.nation.guardIn(room)) {
        delete st.down[roomId];
        continue;
      }
      st.down[roomId] ||= st.minute;
      if (st.minute - st.down[roomId] >= RESPAWN_MIN && p.room() !== room) {
        w.d.nation.spawnGuard(room, nid);
        delete st.down[roomId];
        if (nid === p.nation) this.tell(`${w.state.nations[nid].name}派出新的守衛進駐${room.name}。`);
      }
    }
    if (this.resolveRaid()) return;
    if (!st.raid && w.rng.chance(1 / WAR_EVERY)) this.war();
  }

  // 親自守城的結果：先鋒被打倒就守住；玩家離開或倒下時先鋒還在，據點就失守
  resolveRaid() {
    const w = this.w;
    const p = this.game.player;
    const raid = this.state.raid;
    if (!raid) return false;
    const room = w.room(raid.room);
    const attacker = w.state.nations[raid.nation];
    const g = room?.livings().find((l) => l.raider === raid.nation);
    const alive = g && g.hp > 0 && g.unconscious <= 0;
    if (!room || !attacker || w.state.claims[raid.room] !== p.nation) {
      if (g) w.removeLiving(g);
      delete this.state.raid;
      return true;
    }
    if (!alive) {
      if (g) w.removeLiving(g);
      delete this.state.raid;
      const n = w.state.nations[p.nation];
      if (n) n.treasury += 500;
      const text = `你在${room.name}擊退了「${attacker.name}」的先鋒，守住了據點！國庫獲得戰利品 500 星團幣。`;
      this.record(text, true);
      this.tell(text);
      return true;
    }
    if (p.room() !== room || p.ghost) {
      w.removeLiving(g);
      delete this.state.raid;
      this.flip(room, attacker.id);
      const text = `你沒能守住${room.name}，「${attacker.name}」插上了他們的旗幟。`;
      this.record(text, true);
      this.tell(text);
      return true;
    }
    return false;
  }

  // 國戰事件：電腦國家擴張、攻打玩家或彼此攻打
  war() {
    const w = this.w;
    const p = this.game.player;
    const ais = this.aiNations();
    if (!ais.length) return null;
    const attacker = w.rng.pick(ais);
    const rooms = claimRooms(w);
    const free = rooms.filter((r) => !w.state.claims[r.id]);
    const st = this.state;
    const mine = p.nation ? rooms.filter((r) => w.state.claims[r.id] === p.nation && (st.protect[r.id] || 0) <= st.minute) : [];
    const others = rooms.filter((r) => w.state.claims[r.id] && w.state.claims[r.id] !== attacker.id && w.state.claims[r.id] !== p.nation);
    // 受保護的玩家據點不會被選為目標（free／others 本來就不含玩家據點）
    let target = null;
    if (mine.length && w.rng.chance(0.55)) target = w.rng.pick(mine);
    else if (free.length && w.rng.chance(0.6)) target = w.rng.pick(free);
    else if (others.length) target = w.rng.pick(others);
    else if (free.length) target = w.rng.pick(free);
    if (!target) return null;
    return this.attack(attacker, target);
  }

  attack(attacker, room) {
    const w = this.w;
    const p = this.game.player;
    const N = w.d.nation;
    const ownerId = w.state.claims[room.id];
    const owner = ownerId ? w.state.nations[ownerId] : null;
    const isMine = !!owner && ownerId === p.nation;
    // 無主據點：直接插旗
    if (!owner) {
      this.flip(room, attacker.id);
      const text = `「${attacker.name}」占領了無主的據點${room.name}。`;
      this.record(text, false);
      if (p.nation) this.tell(text);
      return { kind: 'expand', room: room.id, nation: attacker.id };
    }
    // 玩家剛好在被攻打的據點：敵軍先鋒直接殺到眼前，由玩家親自迎戰
    if (isMine && p.room() === room) {
      const g = this.spawnRaider(room, attacker);
      this.tell(`「${attacker.name}」的先鋒殺進了${room.name}！擊退${g.name}就能守住據點。`);
      this.record(`「${attacker.name}」的先鋒突襲${room.name}。`, true);
      return { kind: 'raid', room: room.id, nation: attacker.id };
    }
    const guard = N.guardIn(room);
    const att = guardLevel(attacker) + w.rng.range(0, 18);
    const def = (guard ? guard.level : 0) + (guard ? 8 : 0);
    if (att > def) {
      this.flip(room, attacker.id);
      const text = `「${attacker.name}」攻陷了「${owner.name}」的據點${room.name}。`;
      this.record(text, isMine);
      if (isMine) this.tell(`${text}國庫越充實，守衛就越強；也可以親自去把它奪回來。`);
      else if (p.nation) this.tell(text);
      return { kind: 'won', room: room.id, nation: attacker.id, from: ownerId };
    }
    const text = `「${owner.name}」在${room.name}擊退了「${attacker.name}」的進攻。`;
    this.record(text, isMine);
    if (isMine) this.tell(text);
    return { kind: 'held', room: room.id, nation: attacker.id, from: ownerId };
  }

  flip(room, nid) {
    const w = this.w;
    const N = w.d.nation;
    const g = N.guardIn(room);
    if (g) w.removeLiving(g);
    w.state.claims[room.id] = nid;
    delete this.state.down[room.id];
    N.spawnGuard(room, nid);
  }

  spawnRaider(room, attacker) {
    const w = this.w;
    const level = Math.max(20, guardLevel(attacker) - 4);
    const g = new Npc(w, {
      name: `${attacker.name}先鋒`, ids: ['raider', 'vanguard', '先鋒', '敵軍先鋒'], gender: 'male', level,
      desc: `一名舉著${attacker.name}旗幟的先鋒，正要拔掉這裡的旗子。`,
      flags: ['aggressive'],
    });
    g.raider = attacker.id;
    w.livings.add(g);
    g.moveTo(room);
    this.state.raid = { room: room.id, nation: attacker.id };
    room.broadcast(`{HIR}${g.name}舉著${attacker.name}的旗幟衝了進來，直撲據點的旗桿！{NOR}\n`);
    // 主動怪的反應交給核心：下一個脈動就會撲向玩家
    const p = this.game.player;
    if (p?.room() === room) w.d.life.checkAggro(room, p);
    return g;
  }
}
