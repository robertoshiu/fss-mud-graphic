// 武俠版的畫面組裝：場景舞台＋訊息為主欄、地圖與房卡在側欄，戰鬥在舞台上演出、指令收在手邊。
// 版面與演出參考《凡人修仙傳》圖形版；資料只讀核心狀態，操作一律送出文字指令。

import { createSettings } from './stage/settings.js';
import { createSound } from './stage/sound.js';
import { createStage } from './stage/stage.js';
import { createFightLog } from './stage/fightlog.js';
import { splashCard } from './stage/splash.js';
import { artFor, initArt, onArt, slotKeys } from './stage/gallery.js';
import { ArtRoom } from './artroom.js';
import { armOf } from './stage/moves.js';
import { actorData, actorsData, actorsSignature, exitsData, FightFeed, playerData, sceneData, skyData } from './stage/data.js';
import { Battle } from './battle.js';
import { nextStep, suggestions } from './suggest.js';
import { $, esc, markup } from './dom.js';
import { iconSvg } from './icons.js';
import { T } from './edition.js';
import { DIR_NAMES, strip } from '../core/text.js';

const make = (tag, cls, html = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html) n.innerHTML = html;
  return n;
};

// 訊息區的出口連結換成中文方向
export const zhDirs = (text) => String(text).replace(/(\{LINK=([a-z]+)\|dir\})([a-z]+)(?=\{\/LINK\})/g, (m, head, cmd, label) => (DIR_NAMES[label] ? `${head}${DIR_NAMES[label]}` : m));

export class Jianghu {
  constructor({ game, ui, map }) {
    this.game = game;
    this.ui = ui;
    this.map = map;
    this.settings = createSettings();
    this.sound = createSound(this.settings);
    this.client = this.makeClient();
    this.stage = createStage({ client: this.client, settings: this.settings, sound: this.sound });
    this.log = createFightLog({ client: this.client, settings: this.settings });
    this.feed = new FightFeed(game.world, () => game.player);
    this.sig = {};
    this.lastSync = 0;
    this.minor = false;
    this.hookMessages();
    this.mount();
    ui.formatLog = (text, room) => this.formatLog(text, room);
    ui.stageSettings = (body) => this.settingsRows(body);
    ui.faceless = true;
    // 角色面板與查看人物：頂端掛一張立繪
    this.room = new ArtRoom(ui, game);
    ui.art = (body, l) => {
      const p = game.player, base = actorData(game.world, p, l), human = base.shape === 'human';
      const a = l === p ? { ...base, ...playerData(game.world, p), shape: 'human', kind: 'player', cast: undefined, sect: undefined } : base;
      const box = make('div', 'hero-art'), info = { title: strip(l.title || ''), desc: typeof l.desc === 'string' ? strip(l.desc) : '' }, kind = ui.modalKind;
      const paint = () => {
        const art = artFor(a), w = Math.min(760, body.clientWidth || 560), h = Math.round(Math.min(330, w * 0.52));
        const cv = human || art ? splashCard({ ...a, rank: null, weapon: l !== p && a.arm && a.arm !== 'unarmed' && a.hostile ? armOf(a.arm) : null }, w, h, { cx: w * 0.62, tall: h * 1.62, foot: h * 1.78, art }) : null;
        const b = make('button', 'art-change', art?.own ? '換插畫' : '放上插畫'); b.type = 'button';
        b.addEventListener('click', () => this.room.forActor(a, info, () => (l === p ? ui.open('character') : ui.openLook(l))));
        box.classList.toggle('bare', !cv);
        box.replaceChildren(...(cv ? [cv] : []), b);
        if (cv) { cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `${a.name}的立繪`); }
        if (art?.credit) box.append(make('small', 'art-credit', `插畫：${esc(art.credit)}`));
      };
      body.prepend(box);
      paint();
      const off = onArt((key) => { if (!box.isConnected || ui.modalKind !== kind) off(); else if (key === null || slotKeys(a).includes(key)) paint(); });
    };
    initArt();
    this.watchFrames();
  }

  // 舞台需要的介面
  makeClient() {
    const self = this;
    const el = () => self.ui.logEl;
    return {
      get face() { return $('#hud-token'); },
      send: (cmd) => self.game.send(cmd, { echo: false }),
      activate(a, e) {
        const l = self.game.player?.room()?.livings().find((x) => x.uid === a.uid);
        if (l) self.ui.openLivingMenu(l, e.clientX, e.clientY);
      },
      nearBottom: () => el().scrollHeight - el().scrollTop - el().clientHeight < 80,
      toBottom: () => { el().scrollTop = el().scrollHeight; },
      append(node) { el().appendChild(node); },
      print: (text) => self.ui.log(text),
      render: (line) => markup(zhDirs(line)),
    };
  }

  // 攻防訊息分成「可以收合」和「一定要看」兩種；不改核心，只在送出時記一下
  hookMessages() {
    const combat = this.game.world.d.combat;
    const msg = combat.msg;
    const self = this;
    combat.msg = function (room, tpl, a, t, v, opts = {}) {
      const before = self.minor;
      self.minor = !!(opts.minor || opts.dmg) && !self.feed.ctx?.special && !/暴擊|挪移|辟邪|斗轉/.test(tpl);
      try {
        return msg.call(this, room, tpl, a, t, v, opts);
      } finally {
        self.minor = before;
      }
    };
  }

  // ---------- 版面 ----------
  mount() {
    const main = $('#game main');
    const tabs = $('.tabs', main);
    const logbox = $('#logbox');
    const mapWrap = $('#map-wrap');
    const colMain = make('div', 'col-main');
    const colSide = make('div', 'col-side');
    const dock = make('div', 'dock');
    this.guideEl = make('div', 'guide');
    this.barEl = make('div', 'combat-bar', '<div class="cb-foes"></div><div class="bt-actions"></div>');
    this.barEl.hidden = true;
    this.chipsEl = make('div', 'ctx-chips');
    this.chipsEl.setAttribute('aria-label', '可以做的事');
    dock.append(this.guideEl, this.barEl, this.chipsEl, $('#cmdform'));
    colMain.append(this.stage.root, logbox, dock, $('#poem'));
    colSide.append(mapWrap, $('#side'));
    main.append(colMain, tabs, colSide);

    const mapTab = make('button', '', '地圖');
    mapTab.type = 'button';
    mapTab.dataset.tab = 'map';
    mapTab.setAttribute('role', 'tab');
    tabs.append($('[data-tab="logbox"]', tabs), mapTab, $('[data-tab="side"]', tabs));
    mapTab.addEventListener('click', () => {
      this.ui.setTab('map');
      this.map.resize();
    });
    this.ui.setTab('logbox');

    const big = make('button', '', '放大');
    big.type = 'button';
    big.id = 'btn-mapbig';
    big.title = '放大地圖';
    big.setAttribute('aria-pressed', 'false');
    big.addEventListener('click', () => {
      const on = $('#game').classList.toggle('map-big');
      big.textContent = on ? '還原' : '放大';
      big.setAttribute('aria-pressed', String(on));
      this.map.resize();
    });
    $('.map-tools').append(big);

    this.chipsEl.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-i]');
      if (b) this.run(this.chips[Number(b.dataset.i)], e);
    });
    this.guideEl.addEventListener('click', (e) => {
      if (e.target.closest('button[data-go]')) this.game.send('travel quest');
      else this.guideEl.classList.toggle('open');
    });

    // 戰鬥指令列沿用原本戰鬥畫面的按鈕邏輯
    this.bar = Object.assign(Object.create(Battle.prototype), { game: this.game, actEl: $('.bt-actions', this.barEl), actKey: '', perfCat: '' });
    this.bar.actEl.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-cmd],button[data-pcat]');
      if (!b) return;
      if (b.dataset.pcat) {
        this.bar.perfCat = b.dataset.pcat;
        this.lastSync = 0;
      } else this.game.send(b.dataset.cmd);
    });
  }

  run(item, e) {
    if (!item) return;
    if (item.cmd) return void this.game.send(item.cmd);
    const { kind, uid } = item.open;
    if (kind === 'atlas') return void this.ui.open('atlas');
    const l = this.game.player?.room()?.livings().find((x) => x.uid === uid);
    if (!l) return;
    if (kind === 'shop') this.ui.openShop(l);
    else this.ui.openDialog(l);
  }

  // ---------- 訊息 ----------
  // 房間文字：房名做成標題，其餘照核心原文，方向改中文
  formatLog(text, room) {
    const head = room && `{HIC}${room.name}{NOR} - \n`;
    if (head && text.startsWith(head)) return `<span class="room-title">${esc(room.name)}</span>\n${markup(zhDirs(text.slice(head.length)))}`;
    return markup(zhDirs(text));
  }

  // 回傳 true 表示這段文字已收進「交手」摺疊列
  takeText(text) {
    if (this.minor && this.game.player?.isFighting() && this.settings.get('merge') && this.settings.level !== 'text') {
      this.log.text({ text, level: 'minor' });
      return true;
    }
    this.log.flush();
    return false;
  }

  scene(room, zone) {
    const s = sceneData(room, zone);
    return s.plaque ? { ...s, plaque: T(s.plaque) } : s;
  }

  logVisible() {
    return !window.matchMedia('(max-width: 760px)').matches || $('#game main').dataset.tab === 'logbox';
  }

  // ---------- 同步 ----------
  changed(key, value) {
    if (this.sig[key] === value) return false;
    this.sig[key] = value;
    return true;
  }

  // 換角色或登出時歸零
  reset() {
    this.sig = {};
    this.feed.reset();
    this.log.flush();
    this.stage.battle.on = false;
    this.stage.battle.fightId = null;
    this.stage.root.classList.remove('fighting', 'tall', 'intro');
    this.chipsEl.innerHTML = '';
    this.guideEl.innerHTML = '';
    this.barEl.hidden = true;
    this.bar.actKey = '';
    $('#game').classList.remove('map-big');
  }

  update(now) {
    const p = this.game.player;
    const room = p?.room();
    if (!room) return;
    // 出招要即時送上舞台，其餘資料每 150 毫秒比對一次
    const packet = this.feed.flush();
    if (now - this.lastSync >= 150 || packet) {
      this.lastSync = now;
      this.sync(p, room);
    }
    if (packet && this.sig.room === room.id) {
      this.log.combat(packet);
      this.onStage(() => this.stage.combat(packet));
    }
  }

  // 舞台畫壞了就整個收掉：文字、按鈕與存檔都不受影響
  onStage(fn) {
    if (this.broken) return;
    try {
      fn();
    } catch (e) {
      this.broken = true;
      console.error('[舞台] 畫面發生錯誤，改用文字介面', e);
      this.stage.root.remove();
      this.ui.toast('場景畫面發生錯誤，已收起；遊戲與存檔不受影響。', 'warn', 7000);
    }
  }

  sync(p, room) {
    const w = this.game.world;
    const zone = w.zones.get(room.zone);
    const sky = skyData(w);
    if (this.changed('sky', `${sky.shichen}|${sky.night}|${sky.weather}`)) this.onStage(() => this.stage.setSky(sky));
    const actors = actorsData(w, p, room).map((a) => ({ ...a, name: T(a.name), ...(a.title ? { title: T(a.title) } : {}) }));
    const exits = exitsData(w, p, room).map((e) => ({ ...e, name: T(e.name) }));
    const asig = actorsSignature(actors);
    const esig = exits.map((e) => `${e.dir}${e.danger || ''}`).join();
    const moved = this.sig.room !== room.id;
    if (moved) {
      // 離開原地時，上一場的出招不帶過來
      if (this.sig.room) {
        this.feed.reset();
        this.log.flush();
      }
      this.sig.room = room.id;
    }
    if (moved || this.changed('exits', esig)) {
      this.sig.exits = esig;
      this.sig.actors = asig;
      this.onStage(() => this.stage.setRoom({ id: room.id, name: T(room.name), zone: T(zone?.name || ''), world: T(zone?.world?.name || ''), exits, actors, scene: this.scene(room, zone) }));
    } else if (this.changed('actors', asig)) this.onStage(() => this.stage.setActors(actors));
    const me = playerData(w, p);
    if (this.changed('me', JSON.stringify(me))) this.onStage(() => this.stage.setVitals({ ...me, name: T(me.name) }));
    this.syncBar(p);
    this.syncChips(p, room);
  }

  syncBar(p) {
    const { foes } = p.isFighting() ? this.bar.sides() : { foes: [] };
    const on = foes.length > 0;
    this.barEl.hidden = !on;
    this.chipsEl.hidden = on;
    this.guideEl.hidden = on;
    if (!on) {
      this.bar.actKey = '';
      return;
    }
    this.bar.actions(p);
    this.bar.actEl.querySelector('[data-cmd="defend"]')?.classList.toggle('urge', foes.some((x) => x.charging) && !(p.guard > 0));
    // 舞台收合或純文字時，這一列是看對手血量的地方
    const line = foes.map((l) => `<span class="cb-foe${l.charging ? ' charging' : ''}">${esc(l.name)} <b>${Math.max(0, Math.round((l.hp / Math.max(1, l.maxHp)) * 100))}%</b>${l.charging ? ` ⚠ 蓄力：${esc(l.charging.name)}` : ''}</span>`).join('');
    if (this.changed('foes', line)) $('.cb-foes', this.barEl).innerHTML = line;
  }

  syncChips(p, room) {
    if (p.isFighting()) return;
    const key = [room.id, p.hp < p.maxHp * 0.6, p.hp < p.maxHp, p.jing < p.maxJing, p.neili >= 20, p.food < p.maxFood * 0.3, p.water < p.maxWater * 0.3, p.ghost, p.quests.main.step, p.inv.length,
      this.sig.actors, ...room.inv.map((o) => o.uid)].join('|');
    if (!this.changed('chips', key)) return;
    this.chips = suggestions(this.game.world, p);
    this.chipsEl.innerHTML = this.chips.map((c, i) => `<button type="button" data-i="${i}" class="${c.tone || ''}">${iconSvg(c.icon)}<span>${esc(c.label)}</span></button>`).join('');
    const next = nextStep(this.game.world, p);
    this.guideEl.hidden = !next;
    if (next && this.changed('guide', `${next.title}|${next.desc}`)) {
      this.guideEl.classList.remove('open');
      this.guideEl.innerHTML = `<p><b>▶ ${esc(next.title)}</b>　${esc(strip(next.desc))}</p>${next.cmd ? '<button type="button" data-go>前往</button>' : ''}`;
    }
  }

  // 戰鬥中掉格就降到省電檔
  watchFrames() {
    let slow = 0;
    let span = 0;
    let drawn = 0;
    this.stage.view.onFrame = (dt, ms) => {
      const s = this.settings;
      if (s.level === 'standard' && !s.lite && this.stage.battle.on) {
        span += dt;
        drawn++;
        if (span >= 2000) {
          if (drawn / span < 0.04) {
            s.lite = true;
            this.stage.applyOpen();
          }
          span = drawn = 0;
        }
      } else span = drawn = 0;
      slow = ms > 33 ? slow + ms : Math.max(0, slow - dt);
      if (slow > 3000 && s.level === 'rich') {
        slow = 0;
        s.set('quality', 'standard');
        this.ui.toast('畫面效果較吃力，已改為「標準」畫質。', 'warn');
      }
    };
  }

  // ---------- 設定 ----------
  settingsRows(body) {
    const s = this.settings;
    const row = (label, help, control) => {
      const d = make('div', 'setting', `<div>${esc(label)}<small>${esc(help)}</small></div>`);
      d.append(control);
      body.append(d);
    };
    const choice = (label, help, key, opts) => {
      const box = make('div', 'btnrow');
      for (const [v, t] of opts) {
        const b = make('button', s.get(key) === v ? 'primary' : '', esc(t));
        b.type = 'button';
        b.setAttribute('aria-pressed', String(s.get(key) === v));
        b.addEventListener('click', () => {
          s.set(key, v);
          this.ui.openSettings();
        });
        box.append(b);
      }
      row(label, help, box);
    };
    const onOff = [[true, '開'], [false, '關']];
    body.insertAdjacentHTML('beforeend', '<h3 class="sec">畫面與聲音</h3>');
    choice('場景', '上方的場景與戰鬥舞台；也可以按場景右下角的按鈕收合', 'open', onOff);
    choice('畫質', '純文字會完全關閉場景；華麗多了視差與更多粒子', 'quality', [['auto', '自動'], ['text', '純文字'], ['standard', '標準'], ['rich', '華麗']]);
    const studio = make('button', '', '打開插畫室'); studio.type = 'button'; studio.addEventListener('click', () => this.room.open());
    row('插畫', '替標題、主角與人物換上自己的插畫', studio);
    choice('人物', '立體人物會依場景的燈光打光；自動＝裝置有顯示卡加速時使用', 'figure', [['auto', '自動'], ['solid', '立體'], ['flat', '平面剪影']]);
    choice('收合普通攻防文字', '每回合收成一行「交手」，可點開看細節', 'merge', onOff);
    choice('首領登場', '隨時可按任意鍵跳過', 'rite', [['auto', '播放'], ['off', '關閉']]);
    choice('震動', '絕招與重擊', 'shake', onOff);
    choice('閃光', '命中與雷光', 'flash', onOff);
    choice('聲音', '環境聲、琴聲與招式音效，全部現場合成；預設關閉', 'sound', onOff);
    const vol = make('input');
    Object.assign(vol, { type: 'range', min: '0.1', max: '1', step: '0.05', value: s.get('volume') });
    vol.setAttribute('aria-label', '音量');
    vol.addEventListener('input', () => s.set('volume', Number(vol.value)));
    row('音量', '', vol);
  }
}
