// 戰鬥畫面：蓋在地圖上，左邊是自己（和同伴），右邊是敵人。血量變化跳出傷害數字，首領蓄力時亮紅燈。

import { classifyLiving, drawToken } from './tokens.js';
import { strip } from '../core/text.js';
import { iconSvg } from './icons.js';
import { T } from './edition.js';
import { prefs } from './dom.js';
import { perfCatLabel, perfCatOf, perfCategories } from './performs.js';

const esc = (s) => String(T(s)).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const SZ = 128; // 棋子的畫布大小

export class Battle {
  constructor(root, game, ui) {
    this.root = root;
    this.game = game;
    this.ui = ui;
    this.fighters = new Map();
    this.lines = [];
    this.active = false;
    this.endAt = 0;
    this.lastDom = 0;
    this.actKey = '';
    this.perfCat = '';
    root.innerHTML = `
      <div class="bt-scene" aria-hidden="true"></div><div class="bt-title">— 交 鋒 —</div>
      <div class="bt-stage"><div class="bt-side" data-side="ally"></div><div class="bt-vs">VS</div><div class="bt-side" data-side="foe"></div></div>
      <div class="bt-log"></div>
      <div class="bt-actions"></div>`;
    this.allyEl = root.querySelector('[data-side="ally"]');
    this.foeEl = root.querySelector('[data-side="foe"]');
    this.logEl = root.querySelector('.bt-log');
    this.actEl = root.querySelector('.bt-actions');
    this.actEl.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-cmd],button[data-pcat]');
      if (!b) return;
      if (b.dataset.pcat) {
        this.perfCat = b.dataset.pcat;
        return;
      }
      this.game.send(b.dataset.cmd);
    });
    this.foeEl.addEventListener('click', (e) => {
      const f = e.target.closest('.fighter');
      const l = f && this.fighters.get(Number(f.dataset.uid))?.l;
      if (l) this.ui.openLivingMenu(l, e.clientX, e.clientY);
    });
    game.on('miss', ({ a, t, result }) => {
      if (!this.active) return;
      const f = this.fighters.get(t.uid);
      if (f) this.float(f, result === 'dodge' ? '閃避' : '招架', 'miss');
    });
    // 每一擊：出手的人往前衝一下，暴擊的數字放大（事件來自核心的 duel，見 game.js）
    game.on('strike', ({ kind, a, t, crit }) => {
      if (!this.active) return;
      const from = a && this.fighters.get(a.uid);
      const to = t && this.fighters.get(t.uid);
      if (from && from !== to && kind !== 'down') this.lunge(from);
      if (to && crit) to.crit = true;
    });
  }

  lunge(f) {
    if (!f.el.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const d = f.el.parentElement === this.allyEl ? 1 : -1;
    f.el.querySelector('canvas').animate([{ transform: 'none' }, { transform: `translate(${d * 30}px,-10px) rotate(${d * 8}deg)`, offset: 0.4 }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
  }

  // 蓄力環：走完就是出手。伺服器心跳的時間由核心算好
  ring(f, l) {
    const D = this.game.world.d.duel;
    const at = l.charging && D ? D.strikeAt(l) : undefined;
    const key = at === undefined ? '' : `${l.chargedAt}:${at}`;
    if (key === f.ringKey) return;
    f.ringKey = key;
    f.el.querySelector('.fring')?.remove();
    if (!key) return;
    const now = this.game.world.pulses;
    const total = at === null ? 2000 : (at - (l.chargedAt ?? now)) * 250;
    const left = at === null ? 1000 : (at - now) * 250;
    f.el.insertAdjacentHTML('beforeend', `<svg class="fring${at === null ? ' held' : ''}" viewBox="0 0 120 120" style="--ring:${total}ms;--ring-skip:${left - total}ms"><circle class="b" cx="60" cy="60" r="54" pathLength="100"/><circle class="f" cx="60" cy="60" r="54" pathLength="100"/></svg>`);
  }

  // 戰鬥中的文字（最後幾行）
  pushText(text) {
    if (!this.active) return;
    for (const line of strip(text).split('\n')) {
      const s = line.trim();
      if (s) this.lines.push(s);
    }
    this.lines = this.lines.slice(-4);
    this.logEl.innerHTML = this.lines.map((s) => `<div>${esc(s)}</div>`).join('');
  }

  sides() {
    const p = this.game.player;
    const room = p.room();
    const foes = new Set();
    for (const t of p.targets) if (t.env && t.room() === room) foes.add(t);
    for (const l of room.livings()) if (l !== p && l.targets.includes(p)) foes.add(l);
    const allies = [p];
    for (const l of room.livings()) {
      if (l === p || foes.has(l)) continue;
      if (l.targets.some((t) => foes.has(t))) allies.push(l);
    }
    return { allies, foes: [...foes] };
  }

  update(now) {
    const p = this.game.player;
    if (!p || !p.room()) return this.hide();
    const fighting = p.isFighting() && this.sides().foes.length > 0;
    if (fighting) this.endAt = 0;
    if (!fighting && this.active) {
      if (!this.endAt) this.endAt = now + 1200;
      if (now > this.endAt) return this.hide();
    }
    if (!fighting && !this.active) return;
    if (!this.active) this.show();
    if (now - this.lastDom < 90) return;
    this.lastDom = now;
    const { allies, foes } = fighting ? this.sides() : { allies: [p], foes: [] };
    const alive = new Set([...allies, ...foes].map((l) => l.uid));
    allies.forEach((l) => this.sync(l, this.allyEl, p));
    foes.forEach((l) => this.sync(l, this.foeEl, p));
    for (const [uid, f] of this.fighters) {
      if (alive.has(uid) || f.dying) continue;
      f.dying = true;
      f.el.classList.add('dead');
      if (!f.l.env || f.l.hp <= 0) this.float(f, '擊倒！', 'big');
      setTimeout(() => {
        f.el.remove();
        this.fighters.delete(uid);
      }, 700);
    }
    const target = p.targets.find((x) => x.env && x.unconscious <= 0) || p.targets[0];
    for (const f of this.fighters.values()) f.el.classList.toggle('target', f.l === target);
    this.actions(p);
    // 對方在蓄力而你還沒架起防禦：把「防禦」點亮
    this.actEl.querySelector('[data-cmd="defend"]')?.classList.toggle('urge', foes.some((x) => x.charging) && !(p.guard > 0));
  }

  sync(l, parent, viewer) {
    let f = this.fighters.get(l.uid);
    if (!f) {
      const el = document.createElement('div');
      el.className = 'fighter';
      el.dataset.uid = l.uid;
      el.innerHTML = `<canvas></canvas><div class="fnm"></div><div class="fbar"><i></i></div><div class="fbar n"><i></i></div><div class="fnum"></div>`;
      parent.appendChild(el);
      const cv = el.querySelector('canvas');
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = cv.height = Math.round(SZ * dpr);
      const ctx = cv.getContext('2d');
      ctx.scale(dpr, dpr);
      f = { l, el, ctx, hp: null, key: '' };
      this.fighters.set(l.uid, f);
    }
    if (f.dying) return;
    const info = classifyLiving(l, viewer, this.game.world);
    const charging = l.charging?.name || null;
    const key = `${info.ring}|${info.boss}|${charging}|${l.unconscious > 0}|${l.level}|${!!l.spar}`;
    if (key !== f.key) {
      f.key = key;
      f.ctx.clearRect(0, 0, SZ, SZ);
      drawToken(f.ctx, info, SZ / 2, SZ * 0.47, SZ * 0.36, { glow: charging ? '#ff3b30' : null });
      const tag = l.rank === 'boss' ? '《首領》' : l.rank === 'elite' ? '《菁英》' : '';
      // NPC 標出等級；切磋中的高人會收斂到和你相當的等級
      const lv = !l.isPlayer && !l.isFatima && l.level ? ` <small class="lv">Lv${l.level}</small>` : '';
      const spar = `${l.spar ? ' <small class="c-HIG">切磋</small>' : ''}${l.unconscious > 0 ? ' <small class="c-HIR">昏迷</small>' : ''}`;
      f.el.querySelector('.fnm').innerHTML = `${esc(tag)}${esc(l.name)}${lv}${spar}`;
      f.el.querySelector('.fnm').style.color = l === viewer ? '#ffd36a' : info.diff ? info.ring : '';
      f.el.classList.toggle('charging', !!charging);
      f.el.querySelector('.charge')?.remove();
      if (charging) f.el.insertAdjacentHTML('afterbegin', `<div class="charge">⚠ 蓄力：${esc(charging)}</div>`);
    }
    this.ring(f, l);
    const m = l.mech;
    const hp = m ? m.hp : l.hp;
    const max = m ? m.maxHp : l.maxHp;
    const bars = f.el.querySelectorAll('.fbar');
    bars[0].classList.toggle('m', !!m);
    bars[0].firstChild.style.width = `${Math.max(0, Math.min(100, (hp / Math.max(1, max)) * 100))}%`;
    const showN = l.isPlayer && l.maxNeili > 0;
    bars[1].hidden = !showN;
    if (showN) bars[1].firstChild.style.width = `${Math.max(0, Math.min(100, (l.neili / l.maxNeili) * 100))}%`;
    f.el.querySelector('.fnum').textContent = l.isPlayer ? `${Math.max(0, hp)}/${max}` : `${Math.max(0, Math.round((hp / Math.max(1, max)) * 100))}%`;
    if (f.hp !== null && hp !== f.hp) {
      const d = hp - f.hp;
      if (d < 0) {
        this.float(f, `${d}`, f.crit ? 'crit' : -d >= max * 0.15 ? 'big' : 'dmg');
        f.crit = false;
        f.el.classList.remove('hit');
        void f.el.offsetWidth;
        f.el.classList.add('hit');
      } else if (d >= max * 0.03) this.float(f, `+${d}`, 'heal');
    }
    f.hp = hp;
  }

  float(f, text, cls) {
    const s = document.createElement('div');
    s.className = `float ${cls}`;
    s.textContent = text;
    s.style.marginLeft = `${(Math.random() - 0.5) * 30}px`;
    f.el.appendChild(s);
    setTimeout(() => s.remove(), 1150);
  }

  actions(p) {
    const w = this.game.world;
    const pfs = w.d.skills.performStatus(p);
    const pill = p.inv.find((o) => o.pill?.effect === 'hp');
    const neiliPill = p.inv.find((o) => o.pill?.effect === 'neili');
    const cats = perfCategories(pfs);
    if (!cats.includes(this.perfCat)) this.perfCat = cats[0] || '';
    const shown = pfs.filter((pf) => perfCatOf(pf) === this.perfCat);
    const key = JSON.stringify([pfs, pill?.protoId || null, neiliPill?.protoId || null, p.neili >= 20, this.perfCat]);
    if (key === this.actKey) return;
    this.actKey = key;
    const kw = pill ? pill.protoId.split('/')[1] : '';
    const nkw = neiliPill ? neiliPill.protoId.split('/')[1] : '';
    const tabs = cats.length > 1
      ? `<span class="bt-tabs" role="tablist" aria-label="絕招類別">${cats.map((c) => `<button type="button" role="tab" aria-selected="${c === this.perfCat}" data-pcat="${esc(c)}" class="pftab${c === this.perfCat ? ' on' : ''}">${esc(perfCatLabel(c))}<small>${pfs.filter((pf) => perfCatOf(pf) === c).length}</small></button>`).join('')}</span>`
      : '';
    this.actEl.innerHTML = [
      tabs,
      ...shown.map((pf) => `<button type="button" class="pf${pf.wait ? ' cd' : ''}${!pf.ok ? ' low' : ''}" data-cmd="perform ${esc(pf.key)}" title="內力 ${pf.cost}">${iconSvg('spark')}<span>${esc(pf.name)}${pf.wait ? ` 冷卻 ${pf.wait}s` : ''}</span><small class="cost">${pf.cost}</small></button>`),
      `<button type="button" data-cmd="defend">${iconSvg('shield')}<span>防禦</span></button>`,
      `<button type="button" data-cmd="exert recover">${iconSvg('heart')}<span>運功療傷</span></button>`,
      pill ? `<button type="button" data-cmd="eat ${esc(kw)}">${iconSvg('pill')}<span>${esc(pill.name)}</span></button>` : '',
      neiliPill ? `<button type="button" data-cmd="eat ${esc(nkw)}">${iconSvg('pill')}<span>${esc(neiliPill.name)}</span></button>` : '',
      `<button type="button" class="flee" data-cmd="flee">${iconSvg('door')}<span>逃跑</span></button>`,
    ].join('');
  }

  show() {
    this.active = true;
    this.lines = [];
    this.logEl.innerHTML = '';
    this.actKey = '';
    this.root.hidden = false;
    const room = this.game.player?.room();
    const box = this.root.querySelector('.bt-scene');
    box.innerHTML = room && prefs.get('scene', 'auto') !== 'off' ? `<div class="sc">${this.ui.sceneHtml(room, { wide: box.clientWidth > box.clientHeight * 2.7, lite: true })}</div>` : '';
  }

  hide() {
    if (!this.active) return;
    this.active = false;
    this.root.hidden = true;
    for (const f of this.fighters.values()) f.el.remove();
    this.fighters.clear();
  }
}
