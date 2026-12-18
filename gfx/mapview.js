// 區域地圖：用 canvas 畫出目前區域的地塊、道路、人物棋子與任務指標。可拖曳、縮放，點格子就走過去。

import { layoutZone, VEC } from './layout.js';
import { terrainOf, roomIcon, paintTile, PALETTE, roundRect } from './terrain.js';
import { classifyLiving, drawToken } from './tokens.js';
import { Living, Item } from '../core/entity.js';
import { nationColor } from './nations.js';
import { iconDataUri, itemIconName, labelParts } from './icons.js';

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
    this.zoom = window.innerWidth < 760 ? 0.9 : 1.1;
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
    const nz = Math.max(0.4, Math.min(2.2, z));
    if (nz === this.zoom) return;
    const before = this.toWorld(sx, sy);
    this.zoom = nz;
    this.cam.x = before.x - (sx - this.W / 2) / nz;
    this.cam.y = before.y - (sy - this.H / 2) / nz;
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
      this.roomId = null;
      this.hoverPath = null;
    }
    if (room.id !== this.roomId) {
      const to = roomCenter(this.lay.pos.get(room.id) || { x: 0, y: 0 });
      if (this.roomId && this.pos) this.anim = { from: { ...this.pos }, to, t0: now, dur: 260 };
      else {
        this.pos = { ...to };
        this.cam = { ...to };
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
    if (this.follow && !this.drag) {
      const k = Math.min(1, dt * 7);
      this.cam.x += (this.pos.x - this.cam.x) * k;
      this.cam.y += (this.pos.y - this.cam.y) * k;
    }
    const { visited, near } = this.known();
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
    this.drawEdges(ctx, visited);
    this.drawOuts(ctx, visited, quest, now);
    this.drawPath(ctx, now);
    for (const id of near) if (inView(id)) this.drawFog(ctx, id);
    for (const id of visited) if (id === room.id || inView(id)) this.drawRoom(ctx, this.world.room(id), snap.get(id), id === room.id && !this.anim);
    this.drawQuest(ctx, quest, now);
    this.drawHere(ctx, room, snap.get(room.id), now);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawWeather(ctx, room, dt, now);
  }

  drawSky(ctx, now) {
    const pal = this.zoneId ? PALETTE[terrainOf(this.world.room(this.roomId) || {})] : null;
    const g = ctx.createRadialGradient(this.W * 0.5, this.H * 0.4, 10, this.W * 0.5, this.H * 0.5, Math.max(this.W, this.H) * 0.8);
    g.addColorStop(0, pal ? shade(pal.dark, -0.55) : '#0b1020');
    g.addColorStop(1, '#04060c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.W, this.H);
    const ox = -this.cam.x * 0.06;
    const oy = -this.cam.y * 0.06;
    for (const s of this.stars) {
      const x = (((s.x + ox) % this.W) + this.W) % this.W;
      const y = (((s.y + oy) % this.H) + this.H) % this.H;
      ctx.globalAlpha = s.a * (0.6 + 0.4 * Math.sin(now / 900 + s.tw));
      ctx.fillStyle = '#cfe3ff';
      ctx.fillRect(x, y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }

  center(id) {
    return roomCenter(this.lay.pos.get(id));
  }

  drawEdges(ctx, visited) {
    for (const e of this.lay.edges) {
      if (!visited.has(e.from) && !visited.has(e.to)) continue;
      const a = this.center(e.from);
      const b = this.center(e.to);
      const road = PALETTE[terrainOf(this.world.room(visited.has(e.from) ? e.from : e.to))].road;
      ctx.lineCap = 'round';
      if (e.kind === 'vertical') {
        ctx.setLineDash([6, 7]);
        ctx.strokeStyle = 'rgba(230,195,106,0.65)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.setLineDash([]);
        // 上下相疊的房間：標記放在名稱標籤下方的空隙，免得蓋住字
        const stacked = Math.abs(b.y - a.y) > Math.abs(b.x - a.x);
        const mx = (a.x + b.x) / 2;
        const my = stacked ? Math.min(a.y, b.y) + TILE / 2 + 32 : (a.y + b.y) / 2;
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
      const v = VEC[o.dir] || (o.dir === 'up' || o.dir === 'enter' ? [0.7, -0.7] : [-0.7, 0.7]);
      const len = Math.hypot(v[0], v[1]);
      const ux = v[0] / len;
      const uy = v[1] / len;
      const sx = c.x + ux * TILE * 0.5;
      const sy = c.y + uy * TILE * 0.5;
      const ex = c.x + ux * (TILE * 0.5 + 34);
      const ey = c.y + uy * (TILE * 0.5 + 34);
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
      const label = (this.world.room(o.to)?.name || zname).slice(0, 8);
      ctx.font = `11px ${SANS}`;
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
    roundRect(ctx, c.x - TILE / 2 - 4, c.y - TILE / 2 - 4, TILE + 8, TILE + 8, TILE * 0.16);
    ctx.stroke();
  }

  // 萬王之王的據點：格子外框染上國家顏色，左上角插一面旗（自己國家的旗上有金星，無主是灰旗）
  drawTerritory(ctx, room, x, y) {
    const w = this.world;
    const nid = w.state.claims?.[room.id];
    const n = nid ? w.state.nations[nid] : null;
    const color = n ? nationColor(w, nid) : '#8a93a6';
    const mine = n && nid === this.game.player?.nation;
    if (n) {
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
    // 房間名稱
    if (this.zoom >= 0.72 || here) {
      const short = room.name.includes('・') && room.name.length > 8 ? room.name.split('・').pop() : room.name;
      const name = short.length > 9 ? short.slice(0, 8) + '…' : short;
      ctx.font = `${here ? 'bold ' : ''}12px ${SANS}`;
      const tw = ctx.measureText(name).width;
      ctx.fillStyle = here ? 'rgba(60,44,10,0.92)' : 'rgba(8,10,18,0.78)';
      roundRect(ctx, c.x - tw / 2 - 6, y + TILE + 3, tw + 12, 18, 9);
      ctx.fill();
      ctx.fillStyle = here ? '#ffd36a' : '#d2d9e6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, c.x, y + TILE + 12.5);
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
      shown.forEach(({ l, info }, i) => {
        const a = -Math.PI / 2 - Math.PI / 4 + (i / Math.max(shown.length, 6)) * Math.PI * 2;
        const x = c.x + Math.cos(a) * R;
        const y = c.y + Math.sin(a) * R;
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
        const x = c.x - TILE * 0.36 + i * 17;
        const y = c.y + TILE * 0.36;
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
    const y = c.y - TILE / 2 - 12 - bounce;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y - TILE / 2 + 4, 10 - bounce / 3, 3, 0, 0, Math.PI * 2);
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
    if (night) {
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
      if (this.pinch && this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        this.setZoom(this.pinch.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, this.pinch.d)), mid.x, mid.y);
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
      this.follow = false;
      this.setZoom(this.zoom * Math.exp(-e.deltaY * 0.0015), pt.x, pt.y);
    }, { passive: false });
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
    if (h.kind === 'room') {
      const here = p.room();
      if (h.data === here.id) return this.hooks.onRoom?.(here, e.clientX, e.clientY);
      const dir = Object.keys(here.exits).find((d) => here.exits[d] === h.data);
      if (dir) return game.send(dir, { echo: false });
      return game.walkTo(h.data);
    }
  }

  recenter() {
    this.follow = true;
  }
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
