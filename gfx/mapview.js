// 區域地圖：用 canvas 畫出目前區域的地塊、道路、人物棋子與任務指標，點格子就走過去。
// 兩種畫法共用同一套資料與操作：flat（平面方格）、iso（等角地塊，gfx/art/isomap.js）。第三種「沙盤」在 solid.js。
// 觸控板：兩指滑動移動、捏合縮放；滑鼠：拖曳移動、滾輪縮放；右下角的小地圖可以直接點。

import { layoutZone, VEC } from './layout.js';
import { terrainOf, roomIcon, paintTile, PALETTE, roundRect } from './terrain.js';
import { classifyLiving, drawToken } from './tokens.js';
import { Living, Item } from '../core/entity.js';
import { nationColor } from './nations.js';
import { iconDataUri, itemIconName, labelParts } from './icons.js';
import { WheelSense } from './wheel.js';
import { T, WUXIA } from './edition.js';
import { altitudes } from '../core/content/terrain.js';
import './art/isomap.js';

const ISO = globalThis.FSS_ISO;
export const IK = 1.9; // 等角地塊的放大倍率（isomap 的單位 → 地圖單位）
const ISO_W = ISO.A * IK; // 相鄰兩間房的水平距離；房名的寬度以它為上限，預設大小就不會互相蓋住
const HALF_W = 2 * ISO.T * ISO.A * IK;
const HALF_H = 2 * ISO.T * ISO.B * IK;
const ALT = 0.55; // 高度打折：山路仍看得出高低，但房名不會被擠在一起
export const DEFAULT_ZOOM = { flat: 1.1, iso: 1.05 };
const ZOOM = [0.35, 2.6];

export const TILE = 96;
const GAP = 42;
const STEP = TILE + GAP;
const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const SANS = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
const ease = (t) => 1 - (1 - t) ** 3;

export function roomCenter(p) {
  return { x: p.x * STEP + TILE / 2, y: p.y * STEP + TILE / 2 };
}

export class MapView {
  constructor(canvas, game, hooks = {}) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.game = game;
    this.hooks = hooks;
    this.mode = hooks.mode || 'iso';
    this.zoom = this.startZoom();
    this.wheel = new WheelSense(hooks.wheelPref);
    this.showMini = hooks.mini !== false;
    this.centers = new Map();
    this.mini = null;
    this.cam = { x: 0, y: 0 };
    this.follow = true;
    this.zoneId = null;
    this.lay = null;
    this.tiles = new Map();
    this.iconCache = new Map();
    // 預載地圖常用線條圖示，避免第一次畫到設施／狀態時出現短暫空白。
    for (const [name, color] of [
      ['alert', '#ffffff'], ['bed', '#ffffff'], ['briefcase', '#ffffff'], ['spark', '#ffffff'],
      ['shield', '#ffffff'], ['heart', '#ffffff'], ['pill', '#ffffff'], ['door', '#ffffff'],
      ['pin', '#ffd36a'], ['ghost', '#d9e6ff'], ['mech', '#b8cbe9'], ['swords', '#ff7a7a'],
      ['hourglass', '#ffd36a'], ['hammer', '#ffffff'], ['sect', '#ffffff'], ['bank', '#ffffff'],
      ['scale', '#ffffff'], ['clipboard', '#ffffff'], ['portal', '#ffffff'], ['rocket', '#ffffff'],
      ['flag', '#ffffff'], ['skull', '#ffffff'], ['box', '#ffffff'],
    ]) {
      const img = new Image();
      img.src = iconDataUri(name, color);
      this.iconCache.set(`${name}|${color}`, img);
    }
    this.pos = null;
    this.anim = null;
    this.roomId = null;
    this.hits = [];
    this.hover = null;
    this.hoverPath = null;
    this.pointers = new Map();
    this.drag = null;
    this.snap = { at: 0, rooms: new Map() };
    this.quest = { at: 0, room: null, exit: null };
    this.particles = [];
    this.flash = 0;
    this.reveal = false;
    this.last = performance.now();
    this.dpr = 1;
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.bindInput();
  }

  resize() {
    const r = this.cv.parentElement.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = Math.max(1, r.width);
    this.H = Math.max(1, r.height);
    this.cv.width = Math.round(this.W * this.dpr);
    this.cv.height = Math.round(this.H * this.dpr);
    this.stars = Array.from({ length: Math.round((this.W * this.H) / 2600) }, () => ({
      x: Math.random() * this.W, y: Math.random() * this.H, r: Math.random() * 1.3 + 0.2, a: Math.random() * 0.7 + 0.2, tw: Math.random() * 6,
    }));
  }

  // 以螢幕座標 (sx, sy) 為中心縮放：該點底下的世界座標保持不動
  setZoom(z, sx = this.W / 2, sy = this.H / 2) {
    const nz = Math.max(ZOOM[0], Math.min(ZOOM[1], z));
    if (nz === this.zoom) return;
    const before = this.toWorld(sx, sy);
    this.zoom = nz;
    this.cam.x = before.x - (sx - this.W / 2) / nz;
    this.cam.y = before.y - (sy - this.H / 2) / nz;
  }

  // 一開始的大小：每一格的房名都放得下、讀得到
  startZoom() {
    const z = DEFAULT_ZOOM[this.mode] || 1;
    return window.innerWidth < 760 ? z * 0.9 : z;
  }

  get iso() {
    return this.mode === 'iso';
  }

  // 換畫法：位置重算，鏡頭回到自己身上
  setMode(m) {
    if (m === this.mode) return;
    this.mode = m;
    this.zoom = this.startZoom();
    this.place();
    this.anim = null;
    this.hoverPath = null;
    this.hover = null;
    const at = this.roomId && this.center(this.roomId);
    if (at) {
      this.pos = { ...at };
      this.cam = { ...at };
    }
    this.follow = true;
  }

  // 每間房在地圖上的中心點，以及等角用的地貌與高度
  place() {
    this.centers = new Map();
    this.sceneKey = '';
    this.boundsKey = '';
    this.fresh = true;
    if (!this.lay) return;
    const w = this.world;
    const rooms = [...this.lay.pos.keys()].map((id) => w.room(id));
    this.looks = new Map(rooms.map((r) => [r.id, w.d.here.scene(r)]));
    const alt = altitudes(rooms, this.looks);
    this.alt = new Map([...alt].map(([id, a]) => [id, a * ALT]));
    for (const [id, q] of this.lay.pos) {
      let c;
      if (this.mode === 'flat') c = roomCenter(q);
      else {
        const [x, y] = ISO.project(q.x, q.y, this.alt.get(id));
        c = { x: x * IK, y: y * IK };
      }
      this.centers.set(id, c);
    }
  }

  // 等角的地塊清單（走過的＋鄰近還沒去的）；走過的地方變多時才重算
  scene(visited, near) {
    const key = `${visited.size}|${near.size}|${this.roomId}|${this.anim ? 1 : 0}`;
    if (key === this.sceneKey) return this.tilesIso;
    this.sceneKey = key;
    const known = (id) => visited.has(id) || near.has(id);
    const rooms = [...visited, ...near].map((id) => {
      const q = this.lay.pos.get(id);
      return { id, gx: q.x, gy: q.y, alt: this.alt.get(id), k: 1, ...this.looks.get(id), fog: visited.has(id) ? '' : '#3a4452', stage: id === this.roomId };
    });
    const links = this.lay.edges.filter((e) => known(e.from) && known(e.to) && (visited.has(e.from) || visited.has(e.to))).map((e) => ({ a: e.from, b: e.to, dash: e.kind === 'vertical' }));
    this.tilesIso = ISO.prepare(rooms, links);
    return this.tilesIso;
  }

  // 認得的房間（走過的＋鄰近的）占多大；鏡頭與小地圖都以它為準
  measure(visited, near) {
    const key = `${this.zoneId}|${this.mode}|${visited.size}|${near.size}`;
    if (key === this.boundsKey) return;
    this.boundsKey = key;
    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const ids of [visited, near]) {
      for (const id of ids) {
        const c = this.center(id);
        b.x0 = Math.min(b.x0, c.x); b.x1 = Math.max(b.x1, c.x);
        b.y0 = Math.min(b.y0, c.y); b.y1 = Math.max(b.y1, c.y);
      }
    }
    if (b.x1 >= b.x0) this.bounds = b;
  }

  // 鏡頭該看哪裡：整張放得下就置中；放不下就跟著目標，但不滑到地圖外面
  aim(x, y) {
    const b = this.bounds;
    if (!b) return { x, y };
    const [px, top, bot] = this.iso ? [HALF_W + 16, 78, HALF_H + 44] : [TILE / 2 + 14, TILE / 2 + 16, TILE / 2 + 30];
    const axis = (v, lo, hi, size) => (hi - lo <= size ? (lo + hi) / 2 : Math.max(lo + size / 2, Math.min(hi - size / 2, v)));
    const head = 56 / this.zoom; // 上方工具列蓋住的高度
    return { x: axis(x, b.x0 - px, b.x1 + px, this.W / this.zoom), y: axis(y, b.y0 - top - head, b.y1 + bot + 26 / this.zoom, this.H / this.zoom) };
  }

  // 自己移動地圖時可以多滑出去半個畫面，邊緣的房間也能拉到中間看
  clampCam() {
    const b = this.bounds;
    if (!b) return;
    this.cam.x = Math.max(b.x0, Math.min(b.x1, this.cam.x));
    this.cam.y = Math.max(b.y0, Math.min(b.y1, this.cam.y));
  }

  panBy(dx, dy) {
    this.follow = false;
    this.cam.x += dx / this.zoom;
    this.cam.y += dy / this.zoom;
    this.clampCam();
  }

  // 世界座標 ↔ 螢幕座標
  toWorld(sx, sy) {
    return { x: (sx - this.W / 2) / this.zoom + this.cam.x, y: (sy - this.H / 2) / this.zoom + this.cam.y };
  }

  toScreen(wx, wy) {
    return { x: (wx - this.cam.x) * this.zoom + this.W / 2, y: (wy - this.cam.y) * this.zoom + this.H / 2 };
  }

  get world() {
    return this.game.world;
  }

  // ---------- 狀態 ----------
  syncPlayer(now) {
    const p = this.game.player;
    const room = p?.room();
    if (!room) return null;
    if (room.zone !== this.zoneId) {
      this.zoneId = room.zone;
      this.lay = layoutZone(this.world, room.zone);
      this.tiles.clear();
      this.place();
      this.roomId = null;
      this.hoverPath = null;
    }
    if (room.id !== this.roomId) {
      const to = this.center(room.id) || { x: 0, y: 0 };
      if (this.roomId && this.pos) this.anim = { from: { ...this.pos }, to, t0: now, dur: 260 };
      else {
        this.pos = { ...to };
        this.cam = { ...to };
      }
      // 看別的地方時不搶鏡頭；自己走到畫面邊緣才跟上
      if (!this.follow) {
        const s = this.toScreen(to.x, to.y);
        if (s.x < this.W * 0.12 || s.x > this.W * 0.88 || s.y < this.H * 0.15 || s.y > this.H * 0.85) this.follow = true;
      }
      this.roomId = room.id;
      this.snap.at = 0;
      this.quest.at = 0;
      this.hoverPath = null;
    }
    if (this.anim) {
      const t = Math.min(1, (now - this.anim.t0) / this.anim.dur);
      const k = ease(t);
      this.pos = { x: this.anim.from.x + (this.anim.to.x - this.anim.from.x) * k, y: this.anim.from.y + (this.anim.to.y - this.anim.from.y) * k };
      if (t >= 1) this.anim = null;
    }
    return room;
  }

  known() {
    const vis = this.game.visited;
    const zone = this.world.zones.get(this.zoneId);
    const visited = new Set();
    const near = new Set();
    for (const r of zone?.rooms || []) {
      if (this.reveal || vis.has(r.id)) visited.add(r.id);
    }
    for (const id of visited) {
      for (const to of Object.values(this.world.room(id).exits)) if (this.lay.pos.has(to) && !visited.has(to)) near.add(to);
    }
    return { visited, near };
  }

  // 每 300 毫秒更新一次各房間的人物快照（地圖上的小點）
  snapshot(now, visited) {
    if (now - this.snap.at < 300) return this.snap.rooms;
    this.snap.at = now;
    const p = this.game.player;
    const rooms = new Map();
    for (const id of visited) {
      const room = this.world.room(id);
      const list = [];
      for (const o of room.inv) if (o instanceof Living && o !== p) list.push({ l: o, info: classifyLiving(o, p, this.world) });
      const marks = this.world.d.ui?.npcMarks?.(p, room) || {};
      let mark = '';
      for (const m of Object.values(marks)) {
        if (m?.accept) { mark = '!'; break; }
        if (m?.ask) mark = '?';
      }
      rooms.set(id, { livings: list, items: room.inv.filter((o) => o instanceof Item), mark });
    }
    this.snap.rooms = rooms;
    return rooms;
  }

  questTarget(now) {
    if (now - this.quest.at < 1000) return this.quest;
    this.quest.at = now;
    this.quest.room = null;
    this.quest.exit = null;
    const p = this.game.player;
    try {
      const id = this.world.d.nav.questRoom(p);
      if (!id || !this.world.room(id)) return this.quest;
      if (this.lay.pos.has(id)) this.quest.room = id;
      else {
        // 不在這個區域：找出往那裡走的路上，離開本區的那個出口
        const here = p.room().id;
        const path = this.world.d.nav.findPath(p, here, id);
        let cur = here;
        for (const dir of path || []) {
          const next = this.world.room(cur).exits[dir];
          if (!this.lay.pos.has(next)) {
            this.quest.exit = { from: cur, dir };
            break;
          }
          cur = next;
        }
      }
    } catch {}
    return this.quest;
  }

  tileFor(room) {
    let c = this.tiles.get(room.id);
    if (c) return c;
    const scale = this.dpr * 1.4;
    c = document.createElement('canvas');
    c.width = c.height = Math.round(TILE * scale);
    const ctx = c.getContext('2d');
    ctx.scale(scale, scale);
    paintTile(ctx, terrainOf(room), room.id, TILE, { dark: room.has('dark') });
    this.tiles.set(room.id, c);
    return c;
  }

  // ---------- 畫圖 ----------
  frame(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const room = this.syncPlayer(now);
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawSky(ctx, now);
    if (!room || !this.lay) return;
    const { visited, near } = this.known();
    this.measure(visited, near);
    if (this.follow && !this.drag) {
      const k = this.fresh ? 1 : Math.min(1, dt * 7);
      const to = this.aim(this.pos.x, this.pos.y);
      this.cam.x += (to.x - this.cam.x) * k;
      this.cam.y += (to.y - this.cam.y) * k;
      this.fresh = false;
    }
    const snap = this.snapshot(now, visited);
    const quest = this.questTarget(now);
    this.hits = [];
    ctx.setTransform(this.dpr * this.zoom, 0, 0, this.dpr * this.zoom, this.dpr * (this.W / 2 - this.cam.x * this.zoom), this.dpr * (this.H / 2 - this.cam.y * this.zoom));
    // 視口裁切：只畫目前畫面看得到的房間（大地區與高 DPR 行動裝置可省下大量繪圖）。
    const viewA = this.toWorld(-TILE, -TILE);
    const viewB = this.toWorld(this.W + TILE, this.H + TILE);
    const inView = (id) => {
      const c = this.center(id);
      return c.x + TILE / 2 >= viewA.x && c.x - TILE / 2 <= viewB.x && c.y + TILE / 2 >= viewA.y && c.y - TILE / 2 <= viewB.y;
    };
    const night = room.outdoor && this.world.d.nature.isNight();
    if (this.iso) {
      const s = this.dpr * this.zoom * IK;
      ctx.save();
      ctx.scale(IK, IK);
      ISO.paint(ctx, this.scene(visited, near), { night, s, box: [viewA.x / IK - 20, viewA.y / IK - 30, viewB.x / IK + 20, viewB.y / IK + 40] });
      ctx.restore();
    }
    this.drawEdges(ctx, visited);
    this.drawOuts(ctx, visited, quest, now);
    this.drawPath(ctx, now);
    for (const id of near) if (inView(id)) this.drawFog(ctx, id);
    for (const id of visited) if (id === room.id || inView(id)) this.drawRoom(ctx, this.world.room(id), snap.get(id), id === room.id && !this.anim);
    this.drawQuest(ctx, quest, now);
    this.drawHere(ctx, room, snap.get(room.id), now);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawWeather(ctx, room, dt, now);
    this.drawNames(ctx, [...visited].filter((id) => id === room.id || inView(id)), [...near].filter(inView), room.id, quest.room);
    this.drawMini(ctx, visited, near, room.id, quest.room);
  }

  // 沙盤模式：這裡只更新資料，畫面交給 solid.js
  solidFrame(now, solid) {
    this.last = now;
    const room = this.syncPlayer(now);
    if (!room || !this.lay) return;
    const { visited, near } = this.known();
    solid.frame(room, visited, near, this.questTarget(now));
  }

  drawSky(ctx, now) {
    const pal = this.zoneId ? PALETTE[terrainOf(this.world.room(this.roomId) || {})] : null;
    const g = ctx.createRadialGradient(this.W * 0.5, this.H * 0.4, 10, this.W * 0.5, this.H * 0.5, Math.max(this.W, this.H) * 0.8);
    g.addColorStop(0, WUXIA ? '#17393d' : pal ? shade(pal.dark, -0.55) : '#0b1020');
    g.addColorStop(1, WUXIA ? '#081618' : '#04060c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.W, this.H);
    if (WUXIA) this.drawHills(ctx);
    const ox = -this.cam.x * 0.06;
    const oy = -this.cam.y * 0.06;
    for (const s of this.stars) {
      const x = (((s.x + ox) % this.W) + this.W) % this.W;
      const y = (((s.y + oy) % this.H) + this.H) % this.H;
      ctx.globalAlpha = s.a * (0.6 + 0.4 * Math.sin(now / 900 + s.tw)) * (WUXIA ? 0.3 : 1);
      ctx.fillStyle = WUXIA ? '#e9dcb8' : '#cfe3ff';
      ctx.fillRect(x, y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }

  // 武俠版的底：兩層遠山，跟著鏡頭慢慢移
  drawHills(ctx) {
    for (const [k, h, col] of [[0.05, 0.42, 'rgba(38,78,80,0.28)'], [0.1, 0.27, 'rgba(24,54,57,0.42)']]) {
      const off = this.cam.x * k * this.zoom;
      const base = this.H;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, base);
      for (let x = 0; x <= this.W + 24; x += 24) {
        const t = (x + off) / 150 + k * 90;
        ctx.lineTo(x, base - this.H * h * (0.55 + 0.25 * Math.sin(t) + 0.14 * Math.sin(t * 2.3 + 1) + 0.06 * Math.sin(t * 5.1)));
      }
      ctx.lineTo(this.W + 24, base);
      ctx.fill();
    }
  }

  center(id) {
    return this.centers.get(id);
  }

  // 等角的菱形外框；front＝只畫靠前的兩邊（不會切過房子）
  diamond(ctx, c, k = 1, front = false) {
    ctx.beginPath();
    if (front) {
      ctx.moveTo(c.x - HALF_W * k, c.y);
      ctx.lineTo(c.x, c.y + HALF_H * k);
      ctx.lineTo(c.x + HALF_W * k, c.y);
      return;
    }
    ISO.diamond(c.x / IK, c.y / IK, k).forEach(([x, y], i) => (i ? ctx.lineTo(x * IK, y * IK) : ctx.moveTo(x * IK, y * IK)));
    ctx.closePath();
  }

  badge(ctx, x, y, r, fill, stroke, icon, color, text) {
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (icon) return this.drawIcon(ctx, icon, x, y, r * 1.25, color);
    ctx.fillStyle = color;
    ctx.font = `bold ${Math.round(r * 1.3)}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    return ctx.fillText(text, x, y + 0.5);
  }

  // 等角房間上的標記：地塊由 ISO.paint 先畫好，這裡畫外框、圓牌與人物小點
  drawRoomIso(ctx, room, snap, here) {
    const c = this.center(room.id);
    const S = this.world.d.service;
    const danger = S ? S.dangerFor(this.game.player, room.id) : null;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (danger) {
      ctx.strokeStyle = danger === 'deadly' ? '#ff5a4a' : '#ffb03a';
      ctx.lineWidth = danger === 'deadly' ? 4.5 : 3.5;
      this.diamond(ctx, { x: c.x, y: c.y + 1 }, 1.03, true);
      ctx.stroke();
    }
    if (here) {
      ctx.strokeStyle = `rgba(255,218,130,${0.65 + 0.35 * Math.sin(performance.now() / 330)})`;
      ctx.lineWidth = 4;
      this.diamond(ctx, c, 1.08);
      ctx.stroke();
    } else if (this.hover?.kind === 'room' && this.hover.data === room.id) this.drawHoverRing(ctx, c);
    if (room.has('claimable')) this.drawTerritory(ctx, room, c.x - TILE / 2 - 6, c.y - TILE / 2 - 14, true);
    if (!here && snap?.livings.length) {
      const list = snap.livings.slice(0, 6);
      list.forEach(({ l, info }, i) => {
        const t = (i + 1) / (list.length + 1);
        ctx.fillStyle = l.isPlayer ? '#7fd1ff' : info.ring;
        ctx.strokeStyle = 'rgba(0,0,0,0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(c.x - HALF_W * 0.62 + HALF_W * 1.24 * t, c.y + HALF_H * (0.72 - Math.abs(t - 0.5) * 0.75), info.boss ? 5.5 : 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fill();
      });
    }
    this.hits.push({ kind: 'room', iso: true, x: c.x, y: c.y, data: room.id });
  }

  // 房名前面的小圖示：任務、設施、可以休息或打工（最多三個）
  signs(room) {
    const S = this.world.d.service;
    const mark = this.snap.rooms.get(room.id)?.mark;
    const icon = room.has('claimable') ? null : roomIcon(room, this.world);
    const out = [];
    if (mark) out.push([null, mark]);
    if (icon) out.push([labelParts(icon).icon || 'box', '#ffd98a']);
    if (S?.canRestHere(room)) out.push(['bed', '#a8f0bd']);
    else if (S?.jobAt(room)) out.push(['briefcase', '#a6dcf2']);
    return out.slice(0, 3);
  }

  // 房名：每一格都寫，字的大小固定在看得清楚的範圍，不隨縮小變小；太長就分兩行
  drawNames(ctx, ids, fogs, hereId, questId) {
    const base = this.startZoom();
    const f = Math.max(12.5, Math.min(18, 13.5 * Math.sqrt(this.zoom / base)));
    const col = (this.iso ? ISO_W : STEP) * this.zoom;
    const per = Math.max(2, Math.floor((col - 8) / f));
    const taken = [];
    const rank = (id) => (id === hereId ? 0 : id === questId ? 1 : 2);
    const order = [...ids.map((id) => [id, rank(id), false]), ...fogs.map((id) => [id, 3, true])].sort((a, b) => a[1] - b[1]);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    this.named = 0;
    for (const [id, r, fog] of order) {
      const c = this.center(id);
      const at = this.toScreen(c.x, c.y + (this.iso ? HALF_H + 4 : TILE / 2 + 3));
      const room = this.world.room(id);
      const signs = fog || !this.iso ? [] : this.signs(room);
      const sw = signs.length * (f + 3);
      const lines = splitName(T(room.name), Math.max(2, Math.min(per, Math.floor((col * 1.12 - 10 - sw) / f))));
      ctx.font = `${r === 0 ? 'bold ' : ''}${f}px ${SANS}`;
      const w = Math.max(...lines.map((s) => ctx.measureText(s).width)) + 10 + sw;
      const h = lines.length * f * 1.22 + 4;
      const clash = (y) => taken.some((b) => at.x - w / 2 < b[2] && at.x + w / 2 > b[0] && y < b[3] && y + h > b[1]);
      let y = at.y;
      if (clash(y)) {
        const alt = [10, -12, 18, -20].map((d) => at.y + d).find((q) => !clash(q));
        if (alt !== undefined) y = alt;
        else if (this.zoom < base * 0.8 && r > 1) continue; // 刻意縮小看全圖時才略過
      }
      taken.push([at.x - w / 2, y, at.x + w / 2, y + h]);
      this.named++;
      ctx.fillStyle = r === 0 ? 'rgba(224,184,110,0.96)' : fog ? 'rgba(8,12,16,0.55)' : 'rgba(7,14,16,0.82)';
      roundRect(ctx, at.x - w / 2, y, w, h, 6);
      ctx.fill();
      ctx.fillStyle = r === 0 ? '#1d1408' : fog ? 'rgba(200,212,214,0.75)' : r === 1 ? '#ffd98a' : '#eef4f0';
      lines.forEach((s, i) => ctx.fillText(s, at.x + sw / 2, y + 2 + f * 1.22 * (i + 0.5)));
      signs.forEach(([icon, color], i) => {
        const x = at.x - w / 2 + 4 + (f + 3) * (i + 0.5);
        if (icon) return this.drawIcon(ctx, icon, x, y + h / 2, f + 1, r === 0 ? '#1d1408' : color);
        ctx.fillStyle = '#d8432b';
        ctx.beginPath();
        ctx.arc(x, y + h / 2, f * 0.58, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${f * 0.92}px ${SANS}`;
        return ctx.fillText(color, x, y + h / 2 + 0.5);
      });
    }
  }

  // 小地圖：整區放不下時出現在左下角，點或拖就把鏡頭移過去
  drawMini(ctx, visited, near, hereId, questId) {
    this.mini = null;
    const b = this.bounds;
    if (!this.showMini || !b || visited.size + near.size < 9) return;
    const pad = this.iso ? 90 : 80;
    const bw = b.x1 - b.x0 + pad * 2;
    const bh = b.y1 - b.y0 + pad * 2;
    if (bw * this.zoom <= this.W && bh * this.zoom <= this.H) return;
    const small = this.W < 560;
    const k = Math.min((small ? 104 : 176) / bw, (small ? 74 : 124) / bh);
    const w = bw * k;
    const h = bh * k;
    const x = 10;
    const y = this.H - h - 10;
    const at = (c) => [x + (c.x - b.x0 + pad) * k, y + (c.y - b.y0 + pad) * k];
    this.mini = { x, y, w, h, k, pad };
    ctx.fillStyle = 'rgba(6,14,16,0.82)';
    ctx.strokeStyle = 'rgba(176,138,72,0.85)';
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.clip();
    const d = Math.max(2.4, Math.min(6, (this.iso ? HALF_W : TILE / 2) * k));
    for (const [ids, a] of [[near, 0.35], [visited, 1]]) {
      ctx.globalAlpha = a;
      for (const id of ids) {
        const [px, py] = at(this.center(id));
        const L = this.looks.get(id);
        ctx.fillStyle = a < 1 ? '#7f8b98' : ISO.topOf(L.terrain, L.prop);
        ctx.fillRect(px - d / 2, py - d / 2, d, d);
      }
    }
    ctx.globalAlpha = 1;
    const v0 = at(this.toWorld(0, 0));
    const v1 = at(this.toWorld(this.W, this.H));
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(v0[0], v0[1], v1[0] - v0[0], v1[1] - v0[1]);
    for (const [id, col] of [[questId, '#ff7452'], [hereId, '#ffd36a']]) {
      if (!id || !this.centers.has(id)) continue;
      const [px, py] = at(this.center(id));
      ctx.fillStyle = col;
      ctx.strokeStyle = '#1a0f04';
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  miniAt(pt) {
    const m = this.mini;
    return !!m && pt.x >= m.x && pt.x <= m.x + m.w && pt.y >= m.y && pt.y <= m.y + m.h;
  }

  miniGo(pt) {
    const m = this.mini;
    if (!m) return;
    this.follow = false;
    this.cam = { x: (pt.x - m.x) / m.k + this.bounds.x0 - m.pad, y: (pt.y - m.y) / m.k + this.bounds.y0 - m.pad };
    this.clampCam();
  }

  drawEdges(ctx, visited) {
    for (const e of this.lay.edges) {
      if (!visited.has(e.from) && !visited.has(e.to)) continue;
      const a = this.center(e.from);
      const b = this.center(e.to);
      const road = PALETTE[terrainOf(this.world.room(visited.has(e.from) ? e.from : e.to))].road;
      ctx.lineCap = 'round';
      if (this.iso && e.kind !== 'vertical') continue;
      if (e.kind === 'vertical') {
        ctx.setLineDash([6, 7]);
        ctx.strokeStyle = 'rgba(230,195,106,0.65)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        if (!this.iso) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        // 上下相疊的房間：標記放在名稱標籤下方的空隙，免得蓋住字
        const stacked = Math.abs(b.y - a.y) > Math.abs(b.x - a.x);
        const mx = (a.x + b.x) / 2;
        const my = stacked && !this.iso ? Math.min(a.y, b.y) + TILE / 2 + 32 : (a.y + b.y) / 2;
        ctx.fillStyle = '#141c30';
        ctx.beginPath();
        ctx.arc(mx, my, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#a8873a';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#e6c36a';
        ctx.font = `bold 12px ${SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(e.dir === 'up' || e.dir === 'down' ? '⇅' : '⇄', mx, my + 1);
        continue;
      }
      const path = () => {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        if (e.kind === 'bend') {
          const mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.18;
          const my = (a.y + b.y) / 2 - (b.x - a.x) * 0.18;
          ctx.quadraticCurveTo(mx, my, b.x, b.y);
        } else ctx.lineTo(b.x, b.y);
      };
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 22;
      path();
      ctx.stroke();
      ctx.strokeStyle = road;
      ctx.lineWidth = 15;
      path();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 9]);
      path();
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // 通往別區的出口：從格子邊緣伸出去的箭頭
  drawOuts(ctx, visited, quest, now) {
    for (const o of this.lay.outs) {
      if (!visited.has(o.from)) continue;
      const c = this.center(o.from);
      const v0 = VEC[o.dir] || (o.dir === 'up' || o.dir === 'enter' ? [0.7, -0.7] : [-0.7, 0.7]);
      const v = this.iso ? ISO.project(v0[0], v0[1]) : v0;
      const reach = this.iso ? HALF_W * 0.62 + 6 : TILE * 0.5;
      const len = Math.hypot(v[0], v[1]);
      const ux = v[0] / len;
      const uy = v[1] / len;
      const sx = c.x + ux * reach;
      const sy = c.y + uy * reach;
      const ex = c.x + ux * (reach + 34);
      const ey = c.y + uy * (reach + 34);
      const isQuest = quest.exit && quest.exit.from === o.from && quest.exit.dir === o.dir;
      ctx.strokeStyle = isQuest ? '#ffd36a' : 'rgba(127,209,255,0.8)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.setLineDash([2, 7]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = isQuest ? '#ffd36a' : '#7fd1ff';
      ctx.beginPath();
      ctx.moveTo(ex + ux * 10, ey + uy * 10);
      ctx.lineTo(ex - uy * 8, ey + ux * 8);
      ctx.lineTo(ex + uy * 8, ey - ux * 8);
      ctx.closePath();
      ctx.fill();
      const zname = this.world.zones.get(o.zone)?.name || o.zone;
      const label = `往 ${T(this.world.room(o.to)?.name || zname).split('・').pop().slice(0, 8)}`;
      ctx.font = `12.5px ${SANS}`;
      const tw = ctx.measureText(label).width;
      const lx = ex + ux * 22;
      const ly = ey + uy * 22;
      ctx.fillStyle = 'rgba(10,14,24,0.85)';
      roundRect(ctx, lx - tw / 2 - 5, ly - 9, tw + 10, 18, 9);
      ctx.fill();
      ctx.strokeStyle = isQuest ? '#ffd36a' : 'rgba(127,209,255,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = isQuest ? '#ffd36a' : '#bfe8ff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, lx, ly + 0.5);
      if (isQuest) {
        const pulse = (now / 600) % 1;
        ctx.strokeStyle = `rgba(255,211,106,${1 - pulse})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ex, ey, 10 + pulse * 18, 0, Math.PI * 2);
        ctx.stroke();
      }
      this.hits.push({ kind: 'out', x: ex, y: ey, r: 24, data: o });
      this.hits.push({ kind: 'out', x: lx, y: ly, r: Math.max(16, tw / 2), data: o });
    }
  }

  drawFog(ctx, id) {
    const c = this.center(id);
    if (this.iso) {
      this.badge(ctx, c.x, c.y, 13, 'rgba(12,20,26,0.75)', 'rgba(200,212,220,0.45)', null, 'rgba(225,233,238,0.85)', '？');
      if (this.hover?.kind === 'room' && this.hover.data === id) this.drawHoverRing(ctx, c);
      this.hits.push({ kind: 'room', iso: true, x: c.x, y: c.y, data: id });
      return;
    }
    ctx.save();
    roundRect(ctx, c.x - TILE / 2, c.y - TILE / 2, TILE, TILE, TILE * 0.12);
    ctx.fillStyle = '#141a2b';
    ctx.fill();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(133,144,171,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(200,210,230,0.55)';
    ctx.font = `bold 30px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('？', c.x, c.y);
    ctx.restore();
    this.hits.push({ kind: 'room', x: c.x - TILE / 2, y: c.y - TILE / 2, w: TILE, h: TILE, data: id });
    if (this.hover?.kind === 'room' && this.hover.data === id) this.drawHoverRing(ctx, c);
  }

  drawHoverRing(ctx, c) {
    ctx.strokeStyle = 'rgba(127,209,255,0.9)';
    ctx.lineWidth = 2.5;
    if (this.iso) {
      this.diamond(ctx, c, 1.1);
      return ctx.stroke();
    }
    roundRect(ctx, c.x - TILE / 2 - 4, c.y - TILE / 2 - 4, TILE + 8, TILE + 8, TILE * 0.16);
    ctx.stroke();
  }

  // 萬王之王的據點：格子外框染上國家顏色，左上角插一面旗（自己國家的旗上有金星，無主是灰旗）
  drawTerritory(ctx, room, x, y, bare = false) {
    const w = this.world;
    const nid = w.state.claims?.[room.id];
    const n = nid ? w.state.nations[nid] : null;
    const color = n ? nationColor(w, nid) : '#8a93a6';
    const mine = n && nid === this.game.player?.nation;
    if (n && !bare) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 3;
      ctx.setLineDash(mine ? [] : [8, 5]);
      roundRect(ctx, x + 2, y + 2, TILE - 4, TILE - 4, TILE * 0.13);
      ctx.stroke();
      ctx.restore();
    }
    // 旗子插在格子右上角、一半露出格子外，才不會被人物棋子蓋住
    const px = x + TILE - 26;
    const py = y - 12;
    const wave = Math.sin(performance.now() / 300 + x) * 1.5;
    ctx.save();
    ctx.strokeStyle = '#e8e2d0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, py + 30);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + 1, py + 1);
    ctx.quadraticCurveTo(px + 11, py - 2 + wave, px + 22, py + 2);
    ctx.lineTo(px + 22, py + 15);
    ctx.quadraticCurveTo(px + 11, py + 12 + wave, px + 1, py + 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (mine) {
      ctx.fillStyle = '#ffd36a';
      ctx.font = `bold 10px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', px + 11.5, py + 8.5);
    } else if (!n) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.font = `bold 9px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', px + 11.5, py + 8.5);
    }
    ctx.restore();
  }

  drawIcon(ctx, name, x, y, size, color = '#ffffff') {
    const key = `${name}|${color}`;
    let img = this.iconCache.get(key);
    if (!img) {
      img = new Image();
      img.src = iconDataUri(name, color);
      this.iconCache.set(key, img);
    }
    if (img.complete && img.naturalWidth) ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
  }

  drawRoom(ctx, room, snap, here) {
    if (this.iso) return this.drawRoomIso(ctx, room, snap, here);
    const c = this.center(room.id);
    const x = c.x - TILE / 2;
    const y = c.y - TILE / 2;
    // 用便宜的偏移底影取代每幀 shadowBlur（大幅降低行動裝置 GPU 開銷）
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    roundRect(ctx, x + 3, y + 5, TILE, TILE, TILE * 0.12);
    ctx.fill();
    ctx.drawImage(this.tileFor(room), x, y, TILE, TILE);
    if (here) {
      const t = performance.now() / 1000;
      ctx.strokeStyle = `rgba(255,211,106,${0.65 + 0.35 * Math.sin(t * 3)})`;
      ctx.lineWidth = 3;
      roundRect(ctx, x - 3, y - 3, TILE + 6, TILE + 6, TILE * 0.15);
      ctx.stroke();
    }
    // 危險區域：會主動攻擊的敵人比你強 15 級以上紅框、5 級以上橘色虛線框
    const S = this.world.d.service;
    const danger = S ? S.dangerFor(this.game.player, room.id) : null;
    if (danger) {
      ctx.save();
      ctx.strokeStyle = danger === 'deadly' ? '#ff3b30' : '#ff9f1a';
      ctx.lineWidth = danger === 'deadly' ? 3.5 : 2.5;
      if (danger === 'risky') ctx.setLineDash([7, 5]);
      roundRect(ctx, x + 2.5, y + 2.5, TILE - 5, TILE - 5, TILE * 0.12);
      ctx.stroke();
      ctx.restore();
    }
    if (this.hover?.kind === 'room' && this.hover.data === room.id && !here) this.drawHoverRing(ctx, c);
    if (room.has('claimable')) this.drawTerritory(ctx, room, x, y);
    // 左上角：危險警示，或可以休息、打工的地方
    const corner = danger ? 'alert' : S?.canRestHere(room) ? 'bed' : S?.jobAt(room) ? 'briefcase' : '';
    if (corner) {
      ctx.fillStyle = danger === 'deadly' ? 'rgba(120,16,12,0.9)' : danger ? 'rgba(110,60,0,0.9)' : 'rgba(10,40,22,0.85)';
      ctx.strokeStyle = danger === 'deadly' ? 'rgba(255,120,110,0.8)' : danger ? 'rgba(255,185,90,0.75)' : 'rgba(150,240,175,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x + 13, y + 13, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      this.drawIcon(ctx, corner, x + 13, y + 13, 13, '#ffffff');
    }
    const icon = room.has('claimable') ? null : roomIcon(room, this.world);
    if (icon) {
      ctx.fillStyle = 'rgba(8,10,18,0.75)';
      ctx.strokeStyle = 'rgba(210,217,230,0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x + TILE - 13, y + 13, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      this.drawIcon(ctx, labelParts(icon).icon || 'box', x + TILE - 13, y + 13, 15, '#f2e7c8');
    }
    // 左下角：房間裡有可接（!）或可覆命（?）任務的 NPC
    if (snap?.mark) {
      ctx.fillStyle = 'rgba(30,22,6,0.9)';
      ctx.strokeStyle = 'rgba(255,211,106,0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x + 13, y + TILE - 13, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd36a';
      ctx.font = `bold 13px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(snap.mark, x + 13, y + TILE - 12);
    }
    // 其他房間裡的人物：小點
    if (!here && snap?.livings.length) {
      const list = snap.livings.slice(0, 7);
      const w = list.length * 11;
      list.forEach(({ l, info }, i) => {
        const dx = c.x - w / 2 + 5.5 + i * 11;
        const dy = y + TILE - 12;
        ctx.fillStyle = l.isPlayer ? '#7fd1ff' : info.ring;
        ctx.strokeStyle = 'rgba(0,0,0,0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(dx, dy, info.boss ? 5.5 : 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fill();
      });
    }
    this.hits.push({ kind: 'room', x, y, w: TILE, h: TILE, data: room.id });
  }

  // 目前所在的房間：畫玩家棋子與周圍的人物、物品
  drawHere(ctx, room, snap, now) {
    const p = this.game.player;
    const settled = !this.anim;
    if (settled && snap) {
      const c = this.center(room.id);
      const list = snap.livings;
      const shown = list.slice(0, 10);
      const r = shown.length <= 5 ? 13 : shown.length <= 8 ? 11 : 9.5;
      const R = TILE * 0.29;
      const [rx, ry] = this.iso ? [HALF_W * 0.62, HALF_H * 0.62] : [R, R];
      shown.forEach(({ l, info }, i) => {
        const a = -Math.PI / 2 - Math.PI / 4 + (i / Math.max(shown.length, 6)) * Math.PI * 2;
        const x = c.x + Math.cos(a) * rx;
        const y = c.y + Math.sin(a) * ry - (this.iso ? 5 : 0);
        const max = l.mech ? l.mech.maxHp : l.maxHp;
        const hp = l.mech ? l.mech.hp : l.hp;
        const hurt = hp < max;
        const hov = this.hover?.kind === 'living' && this.hover.data === l;
        drawToken(ctx, info, x, y, hov ? r * 1.15 : r, { hp: hurt ? hp / max : undefined, glow: l.isFighting() ? '#ff3b30' : null });
        if (l.isFighting()) {
          this.drawIcon(ctx, 'swords', x + r * 0.85, y + r * 0.7, r * 1.05, '#ff8a8a');
        }
        if (l.unconscious > 0) {
          this.drawIcon(ctx, 'hourglass', x, y - r, r * 1.05, '#ffd36a');
        }
        this.hits.push({ kind: 'living', x, y, r: r + 3, data: l });
      });
      if (list.length > shown.length) {
        ctx.fillStyle = '#fff';
        ctx.font = `bold 11px ${SANS}`;
        ctx.fillText(`+${list.length - shown.length}`, c.x + TILE * 0.38, c.y - TILE * 0.38);
      }
      // 地上的物品：圓形徽章＋依品質著色的線條圖示
      const items = groupItems(snap.items).slice(0, 4);
      items.forEach((g, i) => {
        const x = this.iso ? c.x - 26 + i * 19 : c.x - TILE * 0.36 + i * 17;
        const y = c.y + (this.iso ? HALF_H * 0.86 : TILE * 0.36);
        const q = g[0].quality || 'common';
        const color = q === 'legend' ? '#ffd166' : q === 'rare' ? '#9cc2ff' : q === 'fine' ? '#8fe8a4' : '#e2e8f2';
        ctx.fillStyle = 'rgba(8,10,18,0.7)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        this.drawIcon(ctx, itemIconName(g[0]), x, y, 12, color);
        this.hits.push({ kind: 'item', x, y, r: 10, data: g[0] });
      });
    }
    if (p && this.pos) {
      const info = classifyLiving(p, p, this.world);
      const bob = this.anim ? Math.sin(now / 50) * 2 : 0;
      const pr = 17;
      if (p.mech) {
        this.drawIcon(ctx, 'mech', this.pos.x + pr, this.pos.y - pr * 0.6, pr * 1.1, '#b8cbe9');
      }
      drawToken(ctx, info, this.pos.x, this.pos.y + bob, pr, { glow: p.isFighting() ? '#ff3b30' : '#ffd36a' });
      if (p.ghost) {
        this.drawIcon(ctx, 'ghost', this.pos.x + pr, this.pos.y - pr, pr, '#d9e6ff');
      }
      this.hits.push({ kind: 'self', x: this.pos.x, y: this.pos.y, r: pr + 3, data: p });
    }
  }

  drawQuest(ctx, quest, now) {
    if (!quest.room) return;
    const c = this.center(quest.room);
    const bounce = Math.abs(Math.sin(now / 300)) * 8;
    const top = this.iso ? 82 : TILE / 2;
    const y = c.y - top - 12 - bounce;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y - top + 4, 10 - bounce / 3, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.shadowColor = 'rgba(255,211,106,0.85)';
    ctx.shadowBlur = 10;
    this.drawIcon(ctx, 'pin', c.x, y, 28, '#ffd36a');
    ctx.restore();
  }

  drawPath(ctx, now) {
    const walk = this.game.walking?.target;
    const target = walk || (this.hover?.kind === 'room' ? this.hover.data : null);
    if (!target || target === this.roomId) return;
    if (!this.hoverPath || this.hoverPath.target !== target || this.hoverPath.from !== this.roomId) {
      const p = this.game.player;
      const dirs = this.world.d.nav.findPath(p, this.roomId, target);
      const pts = [];
      let cur = this.roomId;
      for (const d of dirs || []) {
        if (!this.lay.pos.has(cur)) break;
        pts.push(this.center(cur));
        cur = this.world.room(cur).exits[d];
      }
      if (this.lay.pos.has(cur)) pts.push(this.center(cur));
      this.hoverPath = { target, from: this.roomId, pts };
    }
    const pts = this.hoverPath.pts;
    if (pts.length < 2) return;
    ctx.strokeStyle = walk ? 'rgba(255,211,106,0.9)' : 'rgba(127,209,255,0.75)';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 8]);
    ctx.lineDashOffset = -now / 40;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
  }

  // 夜晚、雨、霧、彗星（只在戶外）
  drawWeather(ctx, room, dt, now) {
    const nature = this.world.d.nature;
    if (!room.outdoor) {
      this.particles.length = 0;
      return;
    }
    const night = nature.isNight();
    if (night && !this.iso) {
      ctx.fillStyle = 'rgba(6,10,40,0.38)';
      ctx.fillRect(0, 0, this.W, this.H);
    }
    const wth = nature.weather;
    const rain = wth === 3 ? 1 : wth === 4 ? 3 : 0;
    if (rain) {
      const want = Math.round((this.W * this.H) / 9000) * rain;
      while (this.particles.length < want) this.particles.push({ x: Math.random() * this.W, y: Math.random() * this.H, v: 500 + Math.random() * 400 });
      this.particles.length = Math.min(this.particles.length, want);
      ctx.strokeStyle = 'rgba(170,200,255,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const pt of this.particles) {
        pt.y += pt.v * dt;
        pt.x -= pt.v * 0.18 * dt;
        if (pt.y > this.H) {
          pt.y = -10;
          pt.x = Math.random() * (this.W + 100);
        }
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x + 3, pt.y - 13);
      }
      ctx.stroke();
      if (wth === 4) {
        if (Math.random() < dt * 0.25) this.flash = 1;
        if (this.flash > 0) {
          ctx.fillStyle = `rgba(220,230,255,${this.flash * 0.45})`;
          ctx.fillRect(0, 0, this.W, this.H);
          this.flash -= dt * 3;
        }
      }
    } else this.particles.length = 0;
    if (wth === 5) {
      const g = ctx.createRadialGradient(this.W / 2, this.H / 2, Math.min(this.W, this.H) * 0.15, this.W / 2, this.H / 2, Math.max(this.W, this.H) * 0.7);
      g.addColorStop(0, 'rgba(200,210,225,0.05)');
      g.addColorStop(1, 'rgba(200,210,225,0.42)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.W, this.H);
    }
    if (this.world.state.comet?.active) {
      const t = (now / 9000) % 1;
      const x = this.W * (1.1 - t * 1.3);
      const y = this.H * (0.05 + t * 0.35);
      const g = ctx.createLinearGradient(x, y, x + 160, y - 50);
      g.addColorStop(0, 'rgba(255,240,200,0.95)');
      g.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 160, y - 50);
      ctx.stroke();
      ctx.fillStyle = '#fff6dc';
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---------- 操作 ----------
  hitAt(sx, sy) {
    const { x, y } = this.toWorld(sx, sy);
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i];
      if (h.iso) {
        // 菱形地面，加上屋頂那一塊
        const dx = Math.abs(x - h.x);
        const dy = y - h.y;
        if (dx / HALF_W + Math.abs(dy) / HALF_H <= 1 || (dx < HALF_W * 0.5 && dy < 0 && dy > -46)) return h;
        continue;
      }
      if (h.r !== undefined ? Math.hypot(x - h.x, y - h.y) <= h.r : x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
    }
    return null;
  }

  bindInput() {
    const cv = this.cv;
    const local = (e) => {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture?.(e.pointerId);
      this.pointers.set(e.pointerId, local(e));
      if (this.pointers.size === 1 && this.miniAt(local(e))) {
        this.miniDrag = true;
        return this.miniGo(local(e));
      }
      if (this.pointers.size === 1) this.drag = { start: local(e), cam: { ...this.cam }, moved: false };
      else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.zoom };
        this.follow = false;
        if (this.drag) this.drag.moved = true;
      }
    });
    cv.addEventListener('pointermove', (e) => {
      const pt = local(e);
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, pt);
      if (this.miniDrag) return this.miniGo(pt);
      if (this.pinch && this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        this.setZoom(this.pinch.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, this.pinch.d)), mid.x, mid.y);
        if (this.pinch.mid) this.panBy(this.pinch.mid.x - mid.x, this.pinch.mid.y - mid.y); // 兩指一起移動
        this.pinch.mid = mid;
        return;
      }
      if (this.drag) {
        const dx = pt.x - this.drag.start.x;
        const dy = pt.y - this.drag.start.y;
        if (!this.drag.moved && Math.hypot(dx, dy) > 7) {
          this.drag.moved = true;
          this.follow = false;
          cv.classList.add('dragging');
        }
        if (this.drag.moved) {
          this.cam.x = this.drag.cam.x - dx / this.zoom;
          this.cam.y = this.drag.cam.y - dy / this.zoom;
          this.clampCam();
        }
        return;
      }
      if (e.pointerType === 'mouse') {
        const h = this.hitAt(pt.x, pt.y);
        this.hover = h && (h.kind === 'room' || h.kind === 'living' || h.kind === 'out' || h.kind === 'item' || h.kind === 'self') ? h : null;
        cv.style.cursor = this.hover ? 'pointer' : '';
        this.hooks.onHover?.(this.hover, e.clientX, e.clientY);
      }
    });
    const end = (e) => {
      const pt = local(e);
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      if (this.miniDrag) {
        this.miniDrag = false;
        return;
      }
      const d = this.drag;
      if (this.pointers.size === 0) {
        this.drag = null;
        cv.classList.remove('dragging');
      }
      if (e.type === 'pointerup' && d && !d.moved && this.pointers.size === 0) this.click(pt, e);
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('pointerleave', () => {
      this.hover = null;
      this.hooks.onHover?.(null);
    });
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      const pt = local(e);
      const w = this.wheel.read(e);
      if (w.kind === 'pan') return this.panBy(w.dx, w.dy);
      this.follow = false;
      return this.setZoom(this.zoom * w.factor, pt.x, pt.y);
    }, { passive: false });
    // Safari 的觸控板捏合不走 wheel，另外有手勢事件
    let g0 = 1;
    cv.addEventListener('gesturestart', (e) => {
      e.preventDefault();
      g0 = this.zoom;
    });
    cv.addEventListener('gesturechange', (e) => {
      e.preventDefault();
      const pt = local(e);
      this.follow = false;
      this.setZoom(g0 * e.scale, pt.x, pt.y);
    });
    cv.addEventListener('gestureend', (e) => e.preventDefault());
  }

  click(pt, e) {
    const h = this.hitAt(pt.x, pt.y);
    if (!h) return;
    const game = this.game;
    const p = game.player;
    if (!p) return;
    if (h.kind === 'living') return this.hooks.onLiving?.(h.data, e.clientX, e.clientY);
    if (h.kind === 'self') return this.hooks.onSelf?.(e.clientX, e.clientY);
    if (h.kind === 'item') return this.hooks.onItem?.(h.data, e.clientX, e.clientY);
    if (h.kind === 'out') {
      const o = h.data;
      if (p.room().id === o.from) return game.send(o.dir, { echo: false });
      return game.walkTo(o.from).then((ok) => ok && game.send(o.dir, { echo: false }));
    }
    if (h.kind === 'room') this.goRoom(h.data, e);
  }

  // 點房間：腳下的看一看，隔壁的走過去，遠的自動尋路
  goRoom(id, e) {
    const game = this.game;
    const here = game.player.room();
    if (id === here.id) return this.hooks.onRoom?.(here, e.clientX, e.clientY);
    const dir = Object.keys(here.exits).find((d) => here.exits[d] === id);
    if (dir) return game.send(dir, { echo: false });
    return game.walkTo(id);
  }

  recenter() {
    this.follow = true;
    this.zoom = this.startZoom();
  }
}

// 房名分行：同一區的「揚州・古渡口」只寫後半；一行 per 個字，最多兩行
export function splitName(name, per) {
  const a = [...String(name || '').split('・').pop()];
  if (a.length <= per) return [a.join('')];
  if (a.length <= per * 2) {
    const n = Math.ceil(a.length / 2);
    return [a.slice(0, n).join(''), a.slice(n).join('')];
  }
  return [a.slice(0, per).join(''), `${a.slice(per, per * 2 - 1).join('')}…`];
}

function groupItems(list) {
  const m = new Map();
  for (const it of list) {
    const k = it.protoId || it.uid;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(it);
  }
  return [...m.values()];
}

// 把 #rrggbb 調亮（amt > 0）或調暗（amt < 0）
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
