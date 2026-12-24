// 沙盤：把同一張區域地圖用 WebGL 畫成可以轉動的立體模型（gfx/art/diorama.js）。
// 只在有變化時才畫。位置、任務、自動走路都沿用 MapView；沒有 WebGL 就用不了，由呼叫端退回等角。

import { roomIcon } from './terrain.js';
import { labelParts, iconSvg } from './icons.js';
import { WheelSense } from './wheel.js';
import { T, ART } from './edition.js';
import './art/isomap.js';
import './art/diorama.js';

const ISO = globalThis.FSS_ISO;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const css = (k) => getComputedStyle(document.documentElement).getPropertyValue(`--${k}`).trim();
const esc = (s) => String(T(s) ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export class Solid {
  constructor(canvas, tagBox, map, hooks = {}) {
    this.cv = canvas;
    this.box = tagBox;
    this.map = map;
    this.hooks = hooks;
    this.d = new globalThis.FSS_DIORAMA.Diorama(canvas); // 開不起來會丟錯
    this.wheel = new WheelSense(hooks.wheelPref);
    this.tags = [];
    this.key = '';
    this.sig = '';
    this.dirty = true;
    this.goal = null;
    this.fingers = new Map();
    this.turn = null;
    this.slow = [];
    this.lastDrag = 0;
    new ResizeObserver(() => (this.dirty = true)).observe(canvas.parentElement);
    this.bind();
  }

  show(on) {
    this.cv.hidden = !on;
    this.box.hidden = !on;
    this.dirty = true;
    if (on) this.key = '';
  }

  at(id) {
    const q = this.map.lay.pos.get(id);
    return [q.x, q.y, this.d.height({ alt: this.map.alt.get(id) })];
  }

  // 走過的地方變多、換區、任務換地點時重建
  sync(room, visited, near, quest) {
    const S = this.map.world.d.service;
    const p = this.map.game.player;
    const ids = [...visited, ...near];
    const danger = (id) => (visited.has(id) ? S?.dangerFor(p, id) : null);
    const key = `${room.zone}|${ids.length}|${visited.size}|${quest.room || ''}|${ids.map((id) => (danger(id) || '-')[0]).join('')}`;
    if (key !== this.key) {
      const fresh = this.zone !== room.zone;
      this.key = key;
      this.zone = room.zone;
      const edge = { deadly: '#ff5a4a', risky: '#ffb03a' };
      const rooms = ids.map((id) => {
        const q = this.map.lay.pos.get(id);
        return { id, gx: q.x, gy: q.y, alt: this.map.alt.get(id), k: visited.has(id) ? 1 : 0.7, ...this.map.looks.get(id), fog: visited.has(id) ? '' : '#4a5663', edge: id === quest.room ? '#ffd36a' : edge[danger(id)] || '' };
      });
      const links = this.map.lay.edges.filter((e) => ids.includes(e.from) && ids.includes(e.to)).map((e) => ({ a: e.from, b: e.to, dash: e.kind === 'vertical' }));
      const board = ART === 'star' ? { rim: ISO.mix(css('panel'), css('accent'), 0.35), felt: ISO.mix(css('bg'), css('panel2'), 0.75), grid: ISO.mix(css('panel2'), css('accent'), 0.4) }
        : { rim: '#6d2114', felt: '#2c5349' };
      const list = ISO.prepare(rooms, links);
      this.d.load(list, board, key);
      const b = this.d.m.bounds;
      if (fresh) {
        this.d.dist = clamp(Math.hypot(b.x1 - b.x0, b.y1 - b.y0) * 1.1 + 2.6, 5.2, 9.5);
        this.d.at = this.at(room.id);
      }
      this.box.replaceChildren();
      this.tags = ids.map((id) => {
        const r = this.map.world.room(id);
        const el = document.createElement('span');
        el.className = `tag3${visited.has(id) ? '' : ' fog'}`;
        const icon = visited.has(id) && !r.has('claimable') ? roomIcon(r, this.map.world) : null;
        el.innerHTML = `${icon ? iconSvg(labelParts(icon).icon || 'box') : ''}${esc(String(T(r.name)).split('・').pop())}`;
        this.box.append(el);
        return { id, el, w: 0 };
      });
      for (const t of this.tags) t.w = t.el.offsetWidth || 60;
      this.dirty = true;
    }
    if (this.hereId !== room.id || fresh(this, key)) {
      this.hereId = room.id;
      for (const t of this.tags) t.el.classList.toggle('me', t.id === room.id);
      this.goal = this.at(room.id);
      this.dirty = true;
    }
  }

  frame(room, visited, near, quest) {
    this.sync(room, visited, near, quest);
    if (this.goal) {
      const e = this.goal.map((v, i) => v - this.d.at[i]);
      if (Math.hypot(...e) < 0.02) {
        this.d.at = this.goal;
        this.goal = null;
      } else this.d.at = this.d.at.map((v, i) => v + e[i] * 0.16);
      this.dirty = true;
    }
    const night = this.map.world.d.nature.isNight();
    if (night !== this.night) this.dirty = true;
    if (!this.dirty) return;
    this.dirty = false;
    this.night = night;
    this.d.draw(night);
    this.place(quest);
  }

  // 房名：近的、重要的先放；互相蓋住的先藏起來，轉近一點就出現
  place(quest) {
    const m = this.d.matrix();
    const W = this.cv.clientWidth;
    const H = this.cv.clientHeight;
    const taken = [];
    const rows = this.tags.map((t) => {
      const [x, y, z] = this.at(t.id);
      const p = this.d.project([x, y, z + 0.42], m);
      return { t, p, r: t.id === this.hereId ? -2 : t.id === quest.room ? -1 : p ? p[2] : 999 };
    }).sort((a, b) => a.r - b.r);
    for (const { t, p } of rows) {
      const box = p && [p[0] - t.w / 2, p[1] - 24, p[0] + t.w / 2, p[1]];
      const hide = !p || p[0] < 0 || p[0] > W || p[1] < 14 || p[1] > H || (t.id !== this.hereId && taken.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1]));
      t.el.hidden = hide;
      if (hide) continue;
      taken.push(box);
      t.el.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-100%)`;
    }
    const n = Math.atan2(-Math.sin(this.d.yaw), Math.cos(this.d.yaw) * Math.sin(this.d.pitch)) * 180 / Math.PI;
    this.hooks.onNorth?.(n);
  }

  zoom(f) {
    this.d.dist = clamp(this.d.dist / f, 3, 26);
    this.dirty = true;
  }

  recenter() {
    this.d.dist = clamp(this.d.dist, 5.2, 9.5);
    if (this.hereId) this.goal = this.at(this.hereId);
  }

  pan(dx, dy) {
    const d = this.d;
    const k = 2 * Math.tan(0.34) * (d.far || d.dist) / Math.max(1, this.cv.clientHeight);
    const c = Math.cos(d.yaw);
    const n = Math.sin(d.yaw);
    const u = dy * k / Math.sin(d.pitch);
    const b = d.m.bounds;
    this.goal = null;
    d.at = [clamp(d.at[0] - c * dx * k + n * u, b.x0 - 1, b.x1 + 1), clamp(d.at[1] - n * dx * k - c * u, b.y0 - 1, b.y1 + 1), d.at[2]];
    this.dirty = true;
  }

  mid() {
    const p = [...this.fingers.values()];
    return p.length < 2 ? [p[0][0], p[0][1], 0] : [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2, Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) || 1];
  }

  bind() {
    const cv = this.cv;
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointerdown', (e) => {
      this.fingers.set(e.pointerId, [e.clientX, e.clientY]);
      try {
        cv.setPointerCapture(e.pointerId);
      } catch {}
      this.turn = { moved: this.fingers.size > 1, pan: e.button === 2 || e.shiftKey, x: e.clientX, y: e.clientY, last: this.mid() };
    });
    cv.addEventListener('pointermove', (e) => {
      if (!this.fingers.has(e.pointerId) || !this.turn) return;
      this.fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (!this.turn.moved && Math.hypot(e.clientX - this.turn.x, e.clientY - this.turn.y) < 6) return;
      const [x, y, gap] = this.mid();
      const [px, py, pgap] = this.turn.last;
      this.turn.moved = true;
      this.turn.last = [x, y, gap];
      if (gap && pgap) this.zoom(gap / pgap);
      if (gap || this.turn.pan) this.pan(x - px, y - py);
      else {
        this.goal = null;
        this.d.yaw += (x - px) * 0.008;
        this.d.pitch = clamp(this.d.pitch + (y - py) * 0.006, 0.32, 1.4);
        this.dirty = true;
      }
      this.measure();
    });
    const up = (e) => {
      if (!this.fingers.delete(e.pointerId)) return;
      if (this.fingers.size) {
        this.turn.last = this.mid();
        return;
      }
      const t = this.turn;
      this.turn = null;
      if (t && !t.moved && e.type === 'pointerup' && e.button !== 2) this.pick(e);
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      const w = this.wheel.read(e);
      if (w.kind === 'pan') this.pan(-w.dx, -w.dy);
      else this.zoom(w.factor);
    }, { passive: false });
    let g0 = 1;
    cv.addEventListener('gesturestart', (e) => {
      e.preventDefault();
      g0 = this.d.dist;
    });
    cv.addEventListener('gesturechange', (e) => {
      e.preventDefault();
      this.d.dist = clamp(g0 / e.scale, 3, 26);
      this.dirty = true;
    });
    cv.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.hooks.onFail?.('顯示卡暫時無法使用，已改回 2.5D 地圖。');
    });
  }

  // 點到離指尖最近的房間
  pick(e) {
    const r = this.cv.getBoundingClientRect();
    const m = this.d.matrix();
    let best = null;
    for (const { id } of this.tags) {
      const [x, y, z] = this.at(id);
      const p = this.d.project([x, y, z + 0.12], m);
      if (!p) continue;
      const d = Math.hypot(p[0] - (e.clientX - r.left), p[1] - (e.clientY - r.top));
      const reach = clamp(0.5 * this.cv.clientHeight / (2 * Math.tan(0.34) * p[2]), 24, 60);
      if (d < reach && (!best || d < best.d)) best = { d, id };
    }
    if (best) this.map.goRoom(best.id, e);
  }

  // 拖曳時連續 60 格平均超過 33 毫秒：這台裝置太吃力，改回等角
  measure() {
    const t = performance.now();
    if (t - this.lastDrag < 250) this.slow.push(t - this.lastDrag);
    this.lastDrag = t;
    if (this.slow.length < 60) return;
    const avg = this.slow.reduce((a, b) => a + b, 0) / this.slow.length;
    this.slow = [];
    if (avg > 33.4) this.hooks.onFail?.('3D 地圖在這台裝置上比較吃力，已改回 2.5D。');
  }
}

// 剛重建過（標籤是新的）時也要重標自己的位置
function fresh(s, key) {
  if (s.sig === key) return false;
  s.sig = key;
  return true;
}
