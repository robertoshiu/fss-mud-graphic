// 值得停一下的時刻：開場、突破、令牌合一。最多 1.6 秒，點一下或按任何鍵就跳過。
// 圖在 gfx/art/compass.js；文字訊息照常出現，這只是配圖。

import { ART, T } from './edition.js';
import './art/compass.js';
import './art/piece.js';

export const COMPASS = globalThis.FSS_COMPASS;
export const PIECE = globalThis.FSS_PIECE;
// 羅盤的配色取自版面色票
const MAP = { act: 'gold', gold: 'gold', rite: 'lacquer', panel: 'panel', ink: 'ink', sink: 'sink', bad: 'red' };
export const cssVar = (k) => getComputedStyle(document.documentElement).getPropertyValue(`--${ART === 'star' && k === 'act' ? 'accent' : MAP[k] || k}`).trim();
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Moments {
  constructor(el) {
    this.el = el;
    this.queue = [];
    this.on = false;
    this.timer = 0;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.next();
    });
    window.addEventListener('keydown', () => this.on && this.next(), true); // 不攔按鍵
  }

  play(m) {
    if (document.hidden) return;
    this.queue.push(m);
    if (!this.on) this.next();
  }

  next() {
    clearTimeout(this.timer);
    const m = this.queue.shift();
    const { el } = this;
    this.on = !!m;
    el.hidden = !m;
    el.replaceChildren();
    if (!m) return;
    const ms = m.ms || 1600;
    el.className = `moment ${m.kind}`;
    el.style.setProperty('--mo', `${ms}ms`);
    const art = document.createElement('div');
    art.className = 'mo-art';
    el.append(art);
    for (const [cls, text] of [['mo-t', m.title], ['mo-s', m.sub]]) {
      if (!text) continue;
      const p = document.createElement('p');
      p.className = cls;
      p.textContent = T(text);
      el.append(p);
    }
    if (m.kind === 'login') {
      const c = COMPASS.build(art, { art: ART, get: cssVar });
      c.needle(-140);
      const up = () => {
        c.tilt(54, -26);
        c.needle(0);
      };
      if (calm()) up();
      else requestAnimationFrame(() => requestAnimationFrame(up));
    } else if (m.kind === 'realm') art.innerHTML = COMPASS.realm(PIECE.draw(m.glyph, 'me', ART).replace(/<\/?svg[^>]*>/g, ''), m.tier, cssVar, ART);
    else art.innerHTML = COMPASS.token(cssVar, ART);
    this.timer = setTimeout(() => this.next(), ms);
  }

  // 核心送來的事件
  from(d) {
    if (d.kind === 'realm') this.play({ kind: 'realm', title: d.name, sub: '突破境界', tier: d.tier, glyph: d.glyph });
    else if (d.kind === 'token') this.play({ kind: 'token', title: d.name, sub: '兩半合一' });
  }
}
