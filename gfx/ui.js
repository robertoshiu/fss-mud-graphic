// 介面：狀態列、房間卡、訊息區、動作選單與各種視窗（背包、武功、角色、任務、修煉、世界、對話、商店、設定）。
// 畫面直接讀核心的物件狀態；要改變狀態一律送出遊戲指令，跟文字版玩家輸入的完全一樣。

import { Item, Living, Npc, Player } from '../core/entity.js';
import { REALMS } from '../core/realms.js';
import { ED, WUXIA, COIN, GATE, T } from './edition.js';
import { getRealmInfo } from '../core/daemons/leveling.js';
import { fanrenStageOf } from '../core/fanren-realms.js';
import { DIR_NAMES, strip } from '../core/text.js';
import { findIn } from '../core/parser.js';
import { ROUTES } from '../core/content/atlas.js';
import { classifyLiving, drawToken, itemIcon, DIFF_NAMES } from './tokens.js';
import { terrainOf, TERRAIN_NAMES } from './terrain.js';
import { nationColor, guardLevel, claimRooms, claimsOf, TAX_PER_CLAIM, PROTECT_MIN } from './nations.js';
import { iconSvg, labelParts, itemIconSvg } from './icons.js';
import { $, chip, esc, markup, pct, prefs, richLabel } from './dom.js';
import { openBag, openTrade } from './bagview.js';
import { perfCatLabel, perfCatOf, perfCategories } from './performs.js';
import { COMPASS, cssVar } from './moments.js';
import { ART } from './edition.js';
import './art/scene.js';

export { esc, markup, prefs, richLabel };

function tokenCanvas(info, size, r) {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = c.height = Math.round(size * dpr);
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  drawToken(ctx, info, size / 2, size / 2 - (info.boss || info.elite ? -2 : 1), r ?? size * 0.36);
  return c;
}

const firstSyn = (k) => String(k).split('|')[0];

export class UI {
  constructor(game) {
    this.game = game;
    this.logEl = $('#log');
    this.pop = $('#pop');
    this.modal = $('#modal');
    this.modalBody = $('#modal-body');
    this.modalKind = null;
    this.roomSig = '';
    this.hudSig = '';
    this.lastRoomCheck = 0;
    this.history = [];
    this.hIndex = 0;
    this.questTab = 'active';
    this.questHere = null;
    this.sectTab = null;
    this.sectHere = null;
    this.sectFilter = '';
    this.invTab = 'all';
    this.skillPerfCat = '';
    // 在 Claude 的 artifact 檢視器裡，下載檔案要透過平台的 downloads 能力；其他環境維持一般的下載連結。
    // undefined＝不在檢視器裡；null＝在檢視器裡但不能下載
    this.downloads = undefined;
    if (typeof window !== 'undefined' && typeof window.claude?.use === 'function') {
      this.downloads = null;
      window.claude.use('downloads').then((d) => (this.downloads = d), () => {});
    }
    this.bindStatic();
  }

  get w() {
    return this.game.world;
  }

  get p() {
    return this.game.player;
  }

  // ---------- 關鍵字：點選某個物件時，組出能精確指到它的指令參數（例如「salve 2」）----------
  kw(o) {
    return this.w.d.move.keyword(o);
  }

  ref(o, list) {
    const k = this.kw(o);
    let n = 0;
    for (const x of list) {
      if (x.match(k)) n++;
      if (x === o) break;
    }
    return n > 1 ? `${k} ${n}` : k;
  }

  livingRef(l) {
    return this.ref(l, this.p.room().inv.filter((o) => o instanceof Living));
  }

  // 多區域師門：角色可能同時屬於好幾個門派
  sectNames(p, sep = '、') {
    const list = p.sectList?.() || [];
    if (!list.length) return this.w.d.rank.familyName(p.family);
    return list.map((s) => this.w.d.rank.familyName(s.family)).join(sep);
  }

  // 單一等級（v100+）：玩家顯示用 leveling.levelOf，舊玩家仍相容 skills.power。
  levelOf(p = this.p) {
    return this.w.d.leveling?.levelOf?.(p) ?? this.w.d.skills.power(p);
  }

  // 狀態列上的稱呼：修仙版看等級，武俠版看境界
  stageOf(p = this.p) {
    return ED.cultivation ? fanrenStageOf(this.levelOf(p)) : ED.realmNames[p.realm || 0];
  }

  realmName(p = this.p) {
    return this.stageOf(p);
  }

  // 物品一律用 @uid 指向：同名但品質、強化不同的裝備才不會指錯
  invRef(it) {
    return `@${it.uid}`;
  }

  roomItemRef(it) {
    return `@${it.uid}`;
  }

  // 物品名稱依品質上色（普通、精良、稀有、傳說）
  qname(it) {
    const q = it.quality || 'common';
    return `<span class="q-${q}">${esc(it.name)}</span>`;
  }

  send(cmd, opts) {
    return this.game.send(cmd, opts);
  }

  // ---------- 靜態按鈕 ----------
  bindStatic() {
    $('#modal-x').addEventListener('click', () => this.closeModal());
    this.modal.addEventListener('pointerdown', (e) => {
      if (e.target === this.modal) this.closeModal();
    });
    document.addEventListener('pointerdown', (e) => {
      if (!this.pop.hidden && !this.pop.contains(e.target)) this.closePop();
    }, true);
    document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => this.open(b.dataset.open)));
    document.querySelectorAll('[data-run]').forEach((b) => b.addEventListener('click', () => this.send(b.dataset.run)));
    this.logEl.addEventListener('click', (e) => {
      const a = e.target.closest('a.cmd');
      if (!a) return;
      e.preventDefault();
      this.activateLink(a, e);
    });
    const input = $('#cmd');
    $('#cmdform').addEventListener('submit', (e) => {
      e.preventDefault();
      const t = input.value.trim();
      input.value = '';
      if (!t) return;
      if (this.history[this.history.length - 1] !== t) this.history.push(t);
      this.history = this.history.slice(-200);
      this.hIndex = this.history.length;
      this.send(t);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp') {
        if (this.hIndex > 0) input.value = this.history[--this.hIndex];
        e.preventDefault();
      } else if (e.key === 'ArrowDown') {
        this.hIndex = Math.min(this.history.length, this.hIndex + 1);
        input.value = this.history[this.hIndex] ?? '';
        e.preventDefault();
      } else if (e.key === 'Escape') input.blur();
    });
    // 手機分頁
    document.querySelectorAll('.tabs [data-tab]').forEach((b) => b.addEventListener('click', () => this.setTab(b.dataset.tab)));
    this.setTab('side');
  }

  setTab(tab) {
    $('.stage').dataset.tab = tab;
    document.querySelectorAll('.tabs [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    if (tab === 'logbox') {
      $('#log-dot').hidden = true;
      this.logEl.scrollTop = this.logEl.scrollHeight;
    }
  }

  activateLink(a, e) {
    const cmd = a.dataset.cmd;
    const kind = a.dataset.kind;
    if (kind === 'dir') return this.send(cmd);
    const word = cmd.replace(/^look\s+/, '');
    const room = this.p?.room();
    if (!room) return;
    const o = findIn(room.inv, word, (x) => x !== this.p) || findIn(this.p.inv, word);
    if (o instanceof Living) return this.openLivingMenu(o, e.clientX, e.clientY);
    if (o instanceof Item) return this.openItemMenu(o, e.clientX, e.clientY, o.env === this.p);
    this.send(cmd);
  }

  // ---------- 訊息區 ----------
  log(text, cls) {
    const room = this.p?.room();
    let html;
    // 有場景舞台時（武俠版）訊息區是閱讀主體，房間文字照原樣排版；
    // 否則房間描述已經畫在房間卡上，訊息區只留一行
    if (this.formatLog) html = this.formatLog(text, room);
    else if (room && text.startsWith(`{HIC}${room.name}{NOR}`) && text.includes(' - \n')) {
      html = `<span class="loc">📍 ${esc(room.name)}</span>\n`;
      cls = '';
    } else html = markup(text);
    const stick = this.logEl.scrollHeight - this.logEl.scrollTop - this.logEl.clientHeight < 60;
    const span = document.createElement('span');
    if (cls) span.className = cls;
    span.innerHTML = html;
    this.logEl.appendChild(span);
    while (this.logEl.childNodes.length > 600) this.logEl.removeChild(this.logEl.firstChild);
    if (stick) this.logEl.scrollTop = this.logEl.scrollHeight;
    if ($('.stage').dataset.tab !== 'logbox' && window.matchMedia('(max-width: 760px)').matches && cls !== 'echo') $('#log-dot').hidden = false;
  }

  clearLog() {
    this.logEl.innerHTML = '';
  }

  toast(text, kind = '', ms = 3600) {
    const box = $('#toasts');
    const t = document.createElement('div');
    t.className = `toast ${kind}`;
    t.innerHTML = markup(text, false);
    box.appendChild(t);
    while (box.children.length > 5) box.firstChild.remove();
    setTimeout(() => t.classList.add('out'), ms);
    setTimeout(() => t.remove(), ms + 500);
  }

  // 帶一顆按鈕的提示（例如丟棄之後的「撿回來」）
  toastAction(text, label, fn, ms = 9000) {
    this.toast(text, 'gold', ms);
    const t = $('#toasts').lastElementChild;
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', () => {
      t.remove();
      fn();
    });
    t.append(b);
  }

  // ---------- 房景 ----------
  // 一間房一幅景：由地貌、時辰、天氣算出來（gfx/art/scene.js）。deep＝分層，滑鼠移過有視差
  sceneHtml(room, { wide = false, deep = false, lite = false } = {}) {
    const n = this.w.d.nature;
    return globalThis.FSS_SCENE[deep ? 'deep' : 'flat']({ ...this.w.d.here.scene(room), hour: n.now().shichen, weather: n.weathers[n.weather]?.name || '', seed: room.id, lite }, wide);
  }

  renderScene(room) {
    const box = $('#room-scene');
    if (!box) return;
    const mode = prefs.get('scene', 'auto');
    box.hidden = mode === 'off';
    if (box.hidden) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const deep = mode !== 'lite' && !calm && window.matchMedia('(hover: hover)').matches;
    const n = this.w.d.nature;
    const key = [room.id, n.now().shichen, n.weather, deep, mode].join('|');
    if (key === this.sceneKey) return;
    this.sceneKey = key;
    const el = document.createElement('div');
    el.className = 'sc';
    el.innerHTML = this.sceneHtml(room, { deep, lite: mode === 'lite' });
    const old = [...box.children];
    box.append(el);
    if (old.length && !calm) {
      el.classList.add('in');
      setTimeout(() => old.forEach((x) => x.remove()), 260);
    } else old.forEach((x) => x.remove());
  }

  // ---------- 狀態列 ----------
  updateHud() {
    const p = this.p;
    if (!p) return;
    const w = this.w;
    const t = w.d.nature.now();
    const power = this.levelOf(p);
    const sig = [p.name, p.realm, p.family, this.sectNames(p), p.title, p.hp, p.maxHp, p.jing, p.maxJing, p.neili, p.maxNeili, p.food, p.water, p.exp, p.pot, p.gold,
      p.mech?.hp, t.shichen, w.d.nature.weather, p.ghost, power].join('|');
    if (sig === this.hudSig) return;
    this.hudSig = sig;
    $('#hud-name').textContent = p.name;
    $('#hud-sub').textContent = `${this.stageOf(p)}・${this.sectNames(p)}${w.d.rank.rankName(p)}${p.ghost ? '・魂魄' : ''}`;
    const set = (k, cur, max, label) => {
      const el = document.querySelector(`.bar[data-k="${k}"]`);
      el.querySelector('i').style.width = pct(cur, max);
      el.querySelector('span').textContent = `${label} ${Math.max(0, Math.floor(cur))}/${max}`;
      el.classList.toggle('low', (k === 'hp' || k === 'food' || k === 'water') && cur < max * 0.25);
    };
    set('hp', p.hp, p.maxHp, '氣血');
    set('jing', p.jing, p.maxJing, '精神');
    set('neili', p.neili, p.maxNeili, '內力');
    set('food', p.food, p.maxFood, '食物');
    set('water', p.water, p.maxWater, '飲水');
    const mech = document.querySelector('.bar[data-k="mech"]');
    mech.hidden = !p.mech;
    if (p.mech) set('mech', p.mech.hp, p.mech.maxHp, 'MH');
    $('#hud-lv').textContent = power;
    $('#hud-exp').textContent = p.exp.toLocaleString();
    $('#hud-pot').textContent = p.pot.toLocaleString();
    $('#hud-gold').textContent = p.gold.toLocaleString();
    const SH = '子丑寅卯辰巳午未申酉戌亥';
    const wname = w.d.nature.weathers[w.d.nature.weather]?.name || '';
    $('#hud-time').innerHTML = `${iconSvg(w.d.nature.isNight() ? 'moon' : 'sun')} ${SH[t.shichen]}時・${esc(wname)}`;
    if (this.faceless) return; // 頭像由場景舞台畫
    const hc = $('#hud-token');
    const ctx = hc.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (hc.width !== 44 * dpr) hc.width = hc.height = 44 * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 44, 44);
    drawToken(ctx, classifyLiving(p, p, w), 22, 21, 17);
  }

  // ---------- 房間卡 ----------
  updateRoom(now, force) {
    const p = this.p;
    const room = p?.room();
    if (!room) return;
    if (!force && now - this.lastRoomCheck < 250) return;
    this.lastRoomCheck = now;
    const C = this.w.d.combat;
    const blk = (o) => {
      const b = o instanceof Npc ? C.challengeBlock(p, o) : null;
      return b ? b.kind + (b.rounds || '') : '';
    };
    const sig = [room.id, p.mech ? 1 : 0, p.isFighting(), ...room.inv.map((o) => (o instanceof Living ? `${o.uid}:${o.isFighting()}:${o.unconscious > 0}:${o.hp > 0}:${blk(o)}` : o.uid)),
      p.inv.length, this.w.d.nature.weather, this.w.d.nature.isNight(), this.levelOf(p), p.gold].join('|');
    if (sig === this.roomSig && !force) return;
    this.roomSig = sig;
    const w = this.w;
    const zone = w.zones.get(room.zone);
    $('#room-zone').textContent = T(zone?.world ? (WUXIA ? zone.world.name : `異界・${zone.world.name}`) : zone?.name || '');
    $('#room-name').textContent = T(room.name);
    $('#zone-name').innerHTML = `${esc(zone?.name || '')}<small>${esc(room.name)}</small>`;
    const badges = [`<span class="badge">${esc(TERRAIN_NAMES[terrainOf(room)] || '')}</span>`];
    if (room.has('safe')) badges.push('<span class="badge ok">清靜之地</span>');
    if (room.has('city')) badges.push('<span class="badge">城內</span>');
    if (room.has('war')) badges.push('<span class="badge warn">戰區</span>');
    if (room.has('dark')) badges.push('<span class="badge">黑暗</span>');
    if (room.has('recall')) badges.push('<span class="badge ok">復活點</span>');
    const S = w.d.service;
    if (S?.canRestHere(room)) badges.push(`<span class="badge ok">${iconSvg('bed')} 可休息</span>`);
    if (S?.jobAt(room)) badges.push(`<span class="badge">${iconSvg('briefcase')} 可打工</span>`);
    const danger = S?.dangerFor(p, room.id);
    if (danger) badges.push(`<span class="badge ${danger === 'deadly' ? 'danger' : 'warn'}">${iconSvg('alert')} ${danger === 'deadly' ? '危險區域' : '小心'}・敵人約 ${S.dangerOf(room.id)} 級</span>`);
    if (room.outdoor) {
      const wname = w.d.nature.weathers[w.d.nature.weather]?.name;
      badges.push(`<span class="badge">${iconSvg(w.d.nature.isNight() ? 'moon' : 'sun')} ${w.d.nature.isNight() ? '夜' : '日'}・${esc(wname)}</span>`);
    }
    const claim = w.d.nation?.claimText(room);
    if (claim) {
      const nid = w.state.claims?.[room.id];
      badges.push(`<span class="badge">${this.flag(nid)}${markup(claim.trim(), false)}</span>`);
      if (nid && nid === this.p.nation) badges.push('<span class="badge c-HIG">本國領地・經驗 +10%</span>');
    }
    $('#room-badges').innerHTML = badges.join('');
    $('#room-desc').textContent = T(room.desc);
    this.renderScene(room);
    this.renderRoomActions(room);
    this.renderPeople(room);
    this.renderThings(room);
    this.renderCompass(room);
  }

  renderRoomActions(room) {
    const p = this.p;
    const w = this.w;
    const acts = [];
    const water = room.has('water') || room.detail('井') || room.detail('泉') || room.detail('水');
    if (water) acts.push(['💧 喝水', 'drink'], ['🫗 裝水', 'fill']);
    if (p.mech) acts.push(['🦾 下機', 'disembark']);
    else if (room.has('hangar') && p.mhOwned?.length) acts.push(['🦾 搭乘 MH', 'board']);
    for (const r of ROUTES[room.id] || []) acts.push([`🚀 搭船：${r.name}（${r.cost}）`, `fly ${r.key}`]);
    if (room.id === w.ed.gateRoom) acts.push([WUXIA ? '🌀 搭車選去處' : '🌀 選擇異界', () => this.openAtlas()]);
    else if (room.has('portal')) acts.push([WUXIA ? '🌀 搭車回柳溪' : '🌀 返回萬界星門', 'portal home']);
    if (room.has('claimable')) {
      const nid = w.state.claims?.[room.id];
      if (p.nation && nid !== p.nation) acts.push([w.d.nation.guardIn(room) && nid ? '🚩 占領據點（先擊敗守衛）' : '🚩 占領據點', 'claim']);
      acts.push(['🏰 國家', () => this.openNation()]);
    }
    const S = w.d.service;
    if (S?.canRestHere(room)) {
      const cost = S.restCost(p);
      acts.push([`🛏 休息（${cost ? `${cost} 幣` : '免費'}）`, 'rest']);
    }
    const job = S?.jobAt(room);
    if (job) acts.push([`💼 打工：${job.name}`, 'work']);
    if (w.d.items?.smithIn(room)) acts.push(['🔨 強化裝備', () => this.openInventory({ enhance: true })]);
    if (w.d.items?.atBank(p)) acts.push(['📦 錢莊倉庫', () => this.openBank()]);
    const items = room.inv.filter((o) => o instanceof Item && !o.has('noget'));
    if (items.some((o) => o.type === 'corpse' && o.inv.length + o.gold > 0)) acts.push(['💰 摸屍', 'loot']);
    if (items.some((o) => o.type !== 'corpse')) acts.push(['✋ 撿全部', 'get all']);
    const el = $('#room-actions');
    el.innerHTML = acts.map(([l], i) => `<button type="button" data-i="${i}">${richLabel(l)}</button>`).join('');
    el.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      const c = acts[b.dataset.i][1];
      if (typeof c === 'function') c();
      else this.send(c);
    }));
  }

  renderPeople(room) {
    const p = this.p;
    const ul = $('#room-people');
    ul.innerHTML = '';
    const list = room.livings().filter((l) => l !== p);
    const marks = this.w.d.ui.npcMarks?.(p, room) || {};
    if (!list.length) {
      ul.innerHTML = '<li class="empty" style="cursor:default">這裡沒有其他人。</li>';
      return;
    }
    for (const l of list) {
      const info = classifyLiving(l, p, this.w);
      const li = document.createElement('li');
      li.appendChild(tokenCanvas(info, 34, 12.5));
      const tags = [];
      const C = this.w.d.combat;
      const killable = l instanceof Npc && !l.has('nokill') && !l.isFatima;
      const block = killable ? C.challengeBlock(p, l) : null;
      if (killable && l.level) tags.push(`<span class="lv">Lv${l.level}</span>`);
      if (l.rank === 'boss') tags.push('<span class="c-HIR">首領</span>');
      else if (l.rank === 'elite') tags.push('<span class="c-HIY">菁英</span>');
      if (l.claimGuard || l.raider) tags.push(this.nationName(l.claimGuard || l.raider));
      if (l.raider) tags.push('<span class="c-HIR">敵軍先鋒</span>');
      if (l instanceof Player) tags.push('玩家');
      else if (l.isFatima) tags.push('<span class="c-HIM">法提瑪</span>');
      else if (l.sim) tags.push('<span class="c-HIG t-sim">模擬玩家</span>');
      else if (l.shop) tags.push('商人');
      else if (l.master) tags.push('師父');
      if (info.diff) tags.push(`<span style="color:${info.ring}">${DIFF_NAMES[info.diff]}</span>`);
      if (block?.kind === 'strong') tags.push('<span class="c-HIR">不可挑戰</span>');
      else if (block) tags.push(`<span class="c-HIY">${block.rounds} 回合後可再戰</span>`);
      else if (info.hostile) tags.push('<span class="c-HIR">主動攻擊</span>');
      const spar = l instanceof Npc && l.has('spar') && !l.isFighting() ? this.sparState(l) : null;
      if (spar) tags.push(spar.wait ? `<span class="muted">切磋 ${spar.wait} 分後</span>` : '<span class="c-HIG">可切磋請教</span>');
      if (l.unconscious > 0) tags.push('<span class="t-fight">昏迷</span>');
      else if (l.isFighting()) tags.push('<span class="t-fight">戰鬥中</span>');
      const title = l instanceof Player ? '' : l.title ? `${l.title} ` : '';
      const mark = marks[l.protoId]?.mark || '';
      const nm = document.createElement('div');
      nm.className = 'nm';
      nm.innerHTML = `<div>${mark ? `<span class="npc-mark" title="${mark.includes('!') ? '有可接的新任務' : ''}${mark.includes('!') && mark.includes('?') ? '／' : ''}${mark.includes('?') ? '可以回覆或推進任務' : ''}">${esc(mark)}</span>` : ''}${esc(title)}<span style="color:${info.diff ? info.ring : ''}">${esc(l.name)}</span></div><div class="tags">${tags.join('・')}</div>`;
      li.appendChild(nm);
      const q = document.createElement('div');
      q.className = 'q';
      const quick = [];
      if (l instanceof Npc && this.canTalk(l)) quick.push(['💬', '對話', () => this.openDialog(l)]);
      if (l.shop) quick.push(['🛒', '商店', () => this.openShop(l)]);
      if (l.sim) quick.push(['🔎', '完整狀態', () => this.runText(`${l.name}的狀態`, `inspect ${this.livingRef(l)}`)]);
      if (l.sim) quick.push(['🤝', '結盟', () => this.prefill(`ally ${this.livingRef(l)} `)]);
      if (spar && !spar.wait) quick.push(['🤺', '切磋請教', () => this.send(`fight ${this.livingRef(l)}`)]);
      if (killable && !block) quick.push(['⚔️', '攻擊', () => this.send(`kill ${this.livingRef(l)}`)]);
      for (const [ic, label, fn] of quick) {
        const b = document.createElement('button');
        b.type = 'button';
        b.title = label;
        b.setAttribute('aria-label', label);
        const iconName = labelParts(ic).icon || labelParts(label).icon || 'chat';
        b.innerHTML = iconSvg(iconName);
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          fn();
        });
        q.appendChild(b);
      }
      li.appendChild(q);
      li.addEventListener('click', (e) => this.openLivingMenu(l, e.clientX, e.clientY));
      ul.appendChild(li);
    }
  }

  renderThings(room) {
    const ul = $('#room-items');
    ul.innerHTML = '';
    const groups = new Map();
    for (const it of room.inv) {
      if (!(it instanceof Item)) continue;
      const special = (it.quality && it.quality !== 'common') || it.plus;
      const k = special ? `u${it.uid}` : it.protoId || `u${it.uid}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(it);
    }
    $('#items-title').hidden = !groups.size;
    for (const g of groups.values()) {
      const it = g[0];
      const li = document.createElement('li');
      li.innerHTML = `<div class="ic q-${it.quality || 'common'}">${itemIconSvg(it)}</div><div>${this.qname(it)}${g.length > 1 ? ` <span class="muted">×${g.length}</span>` : ''}</div><div></div>`;
      li.addEventListener('click', (e) => this.openItemMenu(it, e.clientX, e.clientY, false));
      ul.appendChild(li);
    }
  }

  renderCompass(room) {
    const el = $('#compass');
    const grid = ['northwest', 'north', 'northeast', 'west', null, 'east', 'southwest', 'south', 'southeast'];
    const name = (d) => this.w.room(room.exits[d])?.name || '';
    const S = this.w.d.service;
    const danger = S?.exitDangers?.(this.p, room) || {};
    const dirButton = (d, to) => {
      const dg = to ? danger[d] : null;
      const title = dg === 'deadly' ? ' title="危險：那裡的敵人遠比你強，會主動追殺"' : dg === 'risky' ? ' title="小心：那裡的敵人比你強一些"' : '';
      return `<button type="button" data-dir="${d}" class="${dg || ''}" ${to ? '' : 'disabled'}${title}>${DIR_NAMES[d]}${dg ? ` ${iconSvg('alert')}` : ''}<small>${esc(to ? name(d) : '')}</small></button>`;
    };
    let html = grid.map((d) => {
      if (!d) return '<button type="button" class="here" data-cmd="look">◎<small>四處看看</small></button>';
      return dirButton(d, room.exits[d]);
    }).join('');
    const extra = ['up', 'down', 'enter', 'out'].filter((d) => room.exits[d]);
    if (extra.length) html += `<div class="extra">${extra.map((d) => dirButton(d, room.exits[d])).join('')}</div>`;
    el.innerHTML = html;
    el.querySelectorAll('[data-dir]').forEach((b) => b.addEventListener('click', () => this.send(b.dataset.dir, { echo: false })));
    el.querySelector('[data-cmd]').addEventListener('click', () => this.lookRoom());
  }

  // 地圖滑鼠懸停提示：房名、步數、危險度、人物等級與難度
  mapHover(h, x, y) {
    let el = $('#map-hover');
    if (!el) {
      el = document.createElement('div');
      el.id = 'map-hover';
      el.className = 'map-hover';
      el.hidden = true;
      $('#map-wrap').appendChild(el);
    }
    if (!h || !this.p) {
      el.hidden = true;
      return;
    }
    const w = this.w;
    const p = this.p;
    let html = '';
    if (h.kind === 'room') {
      const r = w.room(h.data);
      if (!r) return;
      const steps = r.id === p.room().id ? 0 : w.d.nav.findPath(p, p.room().id, r.id)?.length;
      const danger = w.d.service?.dangerFor(p, r.id);
      const zone = w.zones.get(r.zone);
      html = `<b>${esc(r.name)}</b><small>${esc(zone?.world ? zone.world.name : zone?.name || '')}${steps != null ? `・${steps} 步` : ''}${danger ? `・${danger === 'deadly' ? '危險區域' : '小心'}` : ''}</small>`;
    } else if (h.kind === 'living') {
      const l = h.data;
      const info = classifyLiving(l, p, w);
      const tags = [];
      if (l.level) tags.push(`Lv${l.level}`);
      if (l.rank === 'boss') tags.push('首領');
      else if (l.rank === 'elite') tags.push('菁英');
      if (info.diff) tags.push(DIFF_NAMES[info.diff]);
      if (l.sim) tags.push('模擬玩家');
      else if (l.master) tags.push('師父');
      else if (l.shop) tags.push('商人');
      html = `<b>${esc(l.name)}</b><small>${esc(tags.join('・'))}</small>`;
    } else if (h.kind === 'item') {
      const it = h.data;
      html = `<b>${esc(it.name)}</b><small>${it.type === 'corpse' ? '屍體' : '物品'}${it.value ? `・價值 ${it.value}` : ''}</small>`;
    } else if (h.kind === 'out') {
      const o = h.data;
      html = `<b>${esc(w.room(o.to)?.name || '出口')}</b><small>往 ${esc(DIR_NAMES[o.dir] || o.dir)}・${esc(w.room(o.from)?.name || '')}</small>`;
    } else if (h.kind === 'self') {
      html = `<b>${esc(p.name)}</b><small>${esc(this.stageOf(p))}・${esc(this.sectNames(p))}</small>`;
    }
    if (!html) {
      el.hidden = true;
      return;
    }
    el.innerHTML = html;
    el.hidden = false;
    const wrap = $('#map-wrap').getBoundingClientRect();
    const box = el.getBoundingClientRect();
    let left = x - wrap.left + 14;
    let top = y - wrap.top + 14;
    if (left + box.width > wrap.width - 8) left = Math.max(8, x - wrap.left - box.width - 12);
    if (top + box.height > wrap.height - 8) top = Math.max(8, y - wrap.top - box.height - 12);
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }

  async lookRoom() {
    const out = await this.game.capture('look');
    this.showText('四處看看', out);
  }

  // ---------- 動作選單 ----------
  closePop() {
    this.pop.hidden = true;
  }

  openPop(x, y, title, sub, actions) {
    this.pop.innerHTML = `<div class="pop-title">${esc(title)}${sub ? `<small>${sub}</small>` : ''}</div>`;
    for (const [label, fn] of actions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = richLabel(label);
      b.addEventListener('click', () => {
        this.closePop();
        fn();
      });
      this.pop.appendChild(b);
    }
    this.pop.hidden = false;
    const pr = this.pop.getBoundingClientRect();
    this.pop.style.left = `${Math.max(8, Math.min(window.innerWidth - pr.width - 8, x))}px`;
    this.pop.style.top = `${Math.max(8, Math.min(window.innerHeight - pr.height - 8, y + 8))}px`;
  }

  openLivingMenu(l, x, y) {
    const p = this.p;
    if (!l.env || l.room() !== p.room()) return;
    const ref = this.livingRef(l);
    const info = classifyLiving(l, p, this.w);
    const acts = [['👁 查看', () => this.openLook(l)]];
    if (l.sim) {
      acts.push(['🔎 完整狀態', () => this.runText(`${l.name}的狀態`, `inspect ${ref}`)]);
      acts.push(['🤝 結盟討伐…', () => this.prefill(`ally ${ref} `)]);
    }
    if (l instanceof Player) {
      acts.push(['💬 私聊…', () => this.prefill(`tell ${l.id} `)], ['🤺 切磋', () => this.send(`fight ${l.id}`)], ['🤝 結拜', () => this.send(`swear ${l.id}`)],
        ['👥 邀請組隊', () => this.send(`team invite ${l.id}`)]);
    } else {
      if (this.canTalk(l)) acts.push(['💬 對話', () => this.openDialog(l)]);
      if (l.has('bounty')) acts.push(['📜 懸賞榜', () => this.openDialog(l, null, '懸賞')]);
      if (l.shop) acts.push(['🛒 商店', () => this.openShop(l)]);
      if (l.master) acts.push(['🙇 拜師', () => this.send(`bai ${ref}`)], ['📖 學藝', () => this.openLearn(l)]);
      if (l.has('banker')) acts.push(['🏦 錢莊', () => this.openBank()]);
      if (l.has('pawn')) acts.push(['⚖️ 賣東西', () => this.openShop(l, 'sell')]);
      if (l.has('mhdealer')) acts.push(['🦾 選購 MH', () => this.runText('機甲商', 'mhbuy')]);
      if (l.has('meister')) acts.push(['💠 報名披露會', () => this.send('attend')]);
      if (l.isFatima && p.fatima) acts.push(['💠 法提瑪', () => this.runText('法提瑪', 'fatima')]);
      acts.push(['🎁 給予物品…', () => this.open('inventory', { give: l })]);
      const spar = l.has('spar') && !l.isFighting() ? this.sparState(l) : null;
      if (spar) acts.push([spar.wait ? `🤺 切磋請教（${spar.wait} 分鐘後）` : '🤺 切磋請教（對方配合你的實力，打完指點）', () => this.send(`fight ${ref}`)]);
      if (!l.has('nokill') && !l.isFatima) {
        acts.push(['🔍 估量', async () => this.toast(await this.game.capture(`consider ${ref}`))]);
        const block = this.w.d.combat.challengeBlock(p, l);
        if (block) acts.push([block.kind === 'strong' ? '🚫 不可挑戰' : `⏳ ${block.rounds} 回合後可再戰`, () => this.toast(strip(this.w.d.combat.blockText(p, l, block)), 'warn', 6000)]);
        else {
          acts.push(['⚔️ 攻擊（以命相搏）', () => this.send(`kill ${ref}`)]);
          if (!spar) acts.push(['🤺 切磋', () => this.send(`fight ${ref}`)]);
        }
      }
    }
    const sub = info.diff ? `<span style="color:${info.ring}">${DIFF_NAMES[info.diff]}</span>` : l.title ? esc(l.title) : '';
    this.openPop(x, y, l.name, sub, acts);
  }

  openItemMenu(it, x, y, mine) {
    const acts = [['👁 查看', () => this.openLook(it, mine)]];
    if (!mine) {
      const ref = this.roomItemRef(it);
      if (it.type === 'corpse') acts.push(['💰 拿走全部', () => this.send(`get all from ${ref}`)]);
      else if (!it.has('noget')) acts.push(['✋ 撿起', () => this.send(`get ${ref}`)]);
    }
    this.openPop(x, y, it.name, '', acts);
  }

  openSelfMenu(x, y) {
    const p = this.p;
    this.openPop(x, y, p.name, this.stageOf(p), [
      ['👤 角色', () => this.open('character')], ['🎒 背包', () => this.open('inventory')], ['📖 武功', () => this.open('skills')],
      ['🧘 修煉', () => this.open('cultivate')], ['👁 四處看看', () => this.lookRoom()],
    ]);
  }

  prefill(text) {
    const input = $('#cmd');
    this.setTab('logbox');
    input.value = text;
    input.focus();
  }

  // ---------- 視窗 ----------
  showModal(title, kind) {
    // 同一個視窗重新繪製（吃藥、練功、切換開關…）時保留捲動位置；只有新開視窗才回到頂端。
    const keepScroll = !this.modal.hidden && this.modalKind === kind;
    const scrollTop = keepScroll ? this.modalBody.scrollTop : 0;
    this.closePop();
    $('#modal-title').textContent = T(title);
    if (!keepScroll) {
      this.modalRefresh = null;
      $('.modal-box', this.modal).classList.remove('wide');
    }
    this.modalKind = kind;
    this.modal.hidden = false;
    this.modalBody.innerHTML = '';
    this.modalBody.scrollTop = scrollTop;
    if (keepScroll && scrollTop > 0) {
      requestAnimationFrame(() => {
        if (!this.modal.hidden && this.modalKind === kind) this.modalBody.scrollTop = scrollTop;
      });
    }
    return this.modalBody;
  }

  closeModal() {
    this.modal.hidden = true;
    this.modalKind = null;
    this.modalRefresh = null;
  }

  // 背包等視窗在狀態變化時重畫
  refreshModal() {
    if (!this.modal.hidden && this.modalRefresh) this.modalRefresh();
  }

  showText(title, text, extra) {
    const body = this.showModal(title, 'text');
    body.innerHTML = `<div class="textout">${markup(text)}</div>`;
    body.querySelector('.textout').addEventListener('click', (e) => {
      const a = e.target.closest('a.cmd');
      if (a) {
        this.closeModal();
        this.activateLink(a, e);
      }
    });
    if (extra) body.appendChild(extra);
    return body;
  }

  async runText(title, cmd) {
    const out = await this.game.capture(cmd);
    this.showText(title, out);
  }

  btnRow(buttons) {
    const row = document.createElement('div');
    row.className = 'btnrow';
    for (const [label, fn, cls] of buttons) {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = richLabel(label);
      if (cls) b.className = cls;
      b.addEventListener('click', fn);
      row.appendChild(b);
    }
    return row;
  }

  open(kind, opts = {}) {
    if (!this.p) return;
    const map = {
      inventory: () => this.openInventory(opts), skills: () => this.openSkills(), character: () => this.openCharacter(), quest: () => this.openQuest(),
      sects: () => this.openSects(),
      cultivate: () => this.openCultivate(), atlas: () => this.openAtlas(), nation: () => this.openNation(), settings: () => this.openSettings(), help: () => this.openHelp(),
      guide: () => this.openGuide(),
    };
    map[kind]?.();
  }

  async openLook(o, mine = false) {
    let ref;
    if (o instanceof Living) ref = o === this.p ? 'me' : this.livingRef(o);
    else ref = mine ? this.invRef(o) : this.roomItemRef(o);
    const out = await this.game.capture(`look ${ref}`);
    const body = this.showText(o.name, out);
    if (o instanceof Living) this.art?.(body, o);
    const head = document.createElement('div');
    head.className = 'portrait';
    if (o instanceof Living) head.appendChild(tokenCanvas(classifyLiving(o, this.p, this.w), 72));
    else head.innerHTML = `<div class="portrait-item q-${o.quality || 'common'}">${itemIconSvg(o)}</div>`;
    head.insertAdjacentHTML('beforeend', `<div class="nm">${esc(o.name)}</div>`);
    body.prepend(head);
  }

  // ---------- 對話 ----------
  storyTopics(l) {
    const p = this.p;
    const out = [];
    const main = this.w.ed.main[p.quests.main.step];
    if (main?.goal.type === 'ask' && main.goal.npc === l.protoId) out.push(firstSyn(main.goal.topic));
    const S = this.w.d.story;
    S.ensure(p);
    for (const [line, st] of S.active(p)) {
      const step = S.current(line, st);
      if (step?.goal.type === 'ask' && step.goal.npc === l.protoId) out.push(firstSyn(step.goal.topic));
    }
    for (const line of S.lines.values()) {
      if (line.giver !== l.protoId) continue;
      out.push(line.topic ? firstSyn(line.topic) : '劇情');
    }
    return [...new Set(out)];
  }

  // 切磋練功（標了 spar 的正義人物）：冷卻中回傳剩幾分鐘
  sparState(l) {
    const until = this.p.sparCd?.[l.protoId] || 0;
    const left = until - this.w.pulses;
    return { wait: left > 0 ? Math.ceil(left / 240) : 0 };
  }

  // 核心在 ask 裡另外處理、不會列在 l.ask 的話題：懸賞、罰金、師門任務、借練習機
  sysTopics(l) {
    const p = this.p;
    const out = [];
    if (l.has('bounty')) {
      out.push(['📜 懸賞', '懸賞']);
      if (p.wanted > 0) out.push([`⚖️ 繳罰金（${p.wanted * 2}）`, '罰金']);
    }
    if (l.master && !l.master.public && (p.hasFamily ? p.hasFamily(l.master.family) : p.family === l.master.family)) out.push(['🏯 師門任務', '任務']);
    if (l.has('mhdealer') && !p.mhOwned?.length) out.push(['🦾 借練習機', '借機']);
    return out;
  }

  canTalk(l) {
    return Object.keys(l.ask || {}).length > 0 || this.storyTopics(l).length > 0 || this.sysTopics(l).length > 0;
  }

  giveGoals(l) {
    const p = this.p;
    const items = [];
    const main = this.w.ed.main[p.quests.main.step];
    if (main?.goal.type === 'give' && main.goal.npc === l.protoId) items.push(main.goal.item);
    const S = this.w.d.story;
    for (const [line, st] of S.active(p)) {
      const step = S.current(line, st);
      if (step?.goal.type === 'give' && step.goal.npc === l.protoId) items.push(step.goal.item);
    }
    return items.map((id) => p.inv.find((o) => o.protoId === id)).filter(Boolean);
  }

  openDialog(l, first, topic) {
    const body = this.showModal(`與${l.name}交談`, 'dialog');
    const ref = this.livingRef(l);
    body.innerHTML = `<div class="dialog"><div class="who"></div><div><div class="bubble">${esc(first || '')}</div><div class="topics"></div>
      <form class="btnrow ask-form"><input placeholder="自己想問的話題…" style="flex:1"><button type="submit">問</button></form></div></div>`;
    const who = $('.who', body);
    who.appendChild(tokenCanvas(classifyLiving(l, this.p, this.w), 96));
    who.insertAdjacentHTML('beforeend', `<div><div class="nm">${esc(l.name)}</div><div class="muted">${esc(l.title || '')}</div></div>`);
    const bubble = $('.bubble', body);
    if (!first) bubble.textContent = l.desc || '';
    const ask = async (topic) => {
      bubble.textContent = '……';
      const out = await this.game.capture(`ask ${ref} about ${topic}`);
      bubble.innerHTML = markup(out.trim(), false) || '（對方沒有回應。）';
      renderTopics();
    };
    const topicsEl = $('.topics', body);
    const renderTopics = () => {
      topicsEl.innerHTML = '';
      const story = this.storyTopics(l);
      const normal = Object.keys(l.ask || {}).filter((k) => k !== 'default').map(firstSyn).filter((t) => !story.includes(t));
      for (const t of story) topicsEl.appendChild(chip(`❗ ${t}`, () => ask(t), 'story'));
      for (const [label, t] of this.sysTopics(l)) topicsEl.appendChild(chip(label, () => ask(t), 'sys'));
      for (const t of normal) topicsEl.appendChild(chip(t, () => ask(t)));
      for (const it of this.giveGoals(l)) {
        topicsEl.appendChild(chip(`🎁 交出${it.name}`, async () => {
          const out = await this.game.capture(`give ${this.invRef(it)} to ${ref}`);
          bubble.innerHTML = markup(out.trim(), false);
          renderTopics();
        }, 'story'));
      }
    };
    renderTopics();
    if (topic) ask(topic);
    $('.ask-form', body).addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('input', e.currentTarget);
      if (input.value.trim()) ask(input.value.trim());
      input.value = '';
    });
  }

  // ---------- 商店、錢莊、學藝 ----------
  // 買賣與背包的畫面在 bagview.js
  openShop(l, tab) {
    return openTrade(this, l, tab);
  }

  // ---------- 背包 ----------
  openInventory(opts = {}) {
    return openBag(this, opts);
  }

  // ---------- 武功 ----------
  openSkills() {
    const w = this.w;
    const S = w.d.skills;
    const render = (msg = '') => {
      const p = this.p;
      const body = this.showModal('武功', 'skills');
      const cap = S.cap(p);
      body.innerHTML = `<p class="muted">技能上限 <b style="color:var(--gold)">${cap}</b> 級（隨經驗與境界提升）　潛能 ${p.pot}</p><div class="sks"></div><div class="textout" style="margin-top:8px">${markup(msg)}</div>`;
      const list = $('.sks', body);
      const ids = Object.keys(p.skills).filter((k) => p.skills[k] > 0 || p.pts[k] > 0);
      ids.sort((a, b) => (S.def(a)?.type === 'basic' ? 0 : 1) - (S.def(b)?.type === 'basic' ? 0 : 1) || p.skills[b] - p.skills[a]);
      if (!ids.length) list.innerHTML = '<p class="muted">你目前什麼武功也不會。先去找個教頭或師父學吧。</p>';
      for (const id of ids) {
        const def = S.def(id) || {};
        const lv = p.skills[id] || 0;
        const need = S.need(lv);
        const row = document.createElement('div');
        row.className = 'sk';
        let sub = def.type === 'basic'
          ? `基本功・有效 ${S.eff(p, id)}`
          : `特殊功・可激發為 ${(def.cats || []).map((c) => S.name(c)).join('、')}`;
        const activated = S.list(p, id);
        if (def.type === 'basic' && activated.length) sub += `・激發：${activated.map((x) => S.name(x)).join('、')}`;
        const as = S.enabledAs(p, id);
        if (as.length) sub += `・目前激發為 ${as.map((c) => S.name(c)).join('、')}`;
        row.innerHTML = `<div class="nm">${esc(def.name || id)}<small>${esc(sub)}</small></div><div class="lv">${lv}</div><div class="prog" title="${p.pts[id] || 0}/${need}"><i style="width:${pct(p.pts[id] || 0, need)}"></i></div>`;
        const acts = document.createElement('div');
        acts.className = 'acts';
        if (def.type === 'special') {
          for (const cat of def.cats || []) {
            if (S.isEnabled(p, cat, id)) {
              const b = document.createElement('button');
              b.type = 'button';
              b.textContent = `練（${S.name(cat).replace('基本', '')}）`;
              b.addEventListener('click', async () => render(await this.game.capture(`practice ${cat}`)));
              acts.appendChild(b);
              const off = document.createElement('button');
              off.type = 'button';
              off.title = `取消激發（${S.name(cat)}）`;
              off.textContent = `取消激發（${S.name(cat).replace('基本', '')}）`;
              off.addEventListener('click', async () => render(await this.game.capture(`enable ${cat} ${id} off`)));
              acts.appendChild(off);
            } else {
              const b = document.createElement('button');
              b.type = 'button';
              b.textContent = `激發為${S.name(cat).replace('基本', '')}`;
              b.addEventListener('click', async () => render(await this.game.capture(`enable ${cat} ${id}`)));
              acts.appendChild(b);
            }
          }
        }
        row.appendChild(acts);
        list.appendChild(row);
      }
      const guide = S.performGuide(p);
      const ready = guide.filter((g) => g.state === 'ok');
      const locked = guide.filter((g) => g.state !== 'ok');
      if (ready.length) {
        const cats = perfCategories(ready);
        if (!cats.includes(this.skillPerfCat)) this.skillPerfCat = cats[0] || '';
        body.insertAdjacentHTML('beforeend', `<h3 class="sec">絕招</h3><div class="subtabs perf-skill-tabs" role="tablist" aria-label="絕招類別"></div>`);
        const tabs = $('.perf-skill-tabs', body);
        for (const c of cats) {
          const n = ready.filter((g) => perfCatOf(g) === c).length;
          const tab = chip(`${perfCatLabel(c)} ${n}`, () => {
            this.skillPerfCat = c;
            render();
          }, c === this.skillPerfCat ? 'on' : '');
          tab.setAttribute('role', 'tab');
          tab.setAttribute('aria-selected', String(c === this.skillPerfCat));
          tabs.appendChild(tab);
        }
        const l2 = document.createElement('div');
        l2.className = 'list';
        for (const g of ready.filter((g) => perfCatOf(g) === this.skillPerfCat)) {
          l2.insertAdjacentHTML('beforeend', `<div class="li"><div class="ic c-HIY">${iconSvg('spark')}</div><div>${esc(g.name)}<small>${esc(S.name(g.skill))} ${g.minLevel} 級・內力 ${g.cost}</small></div><div class="c-HIG">可用</div></div>`);
        }
        body.appendChild(l2);
      } else if (!locked.length) {
        body.insertAdjacentHTML('beforeend', '<p class="muted" style="margin-top:10px">絕招來自門派的特殊功夫：拜師、learn 學會，練到指定等級就能施展（help perform）。</p>');
      }
      if (locked.length) {
        body.insertAdjacentHTML('beforeend', `<h3 class="sec">還沒練成的絕招（${locked.length}）</h3>`);
        const l3 = document.createElement('div');
        l3.className = 'list';
        for (const g of locked) {
          l3.insertAdjacentHTML('beforeend', `<div class="li"><div class="ic muted">${iconSvg('lock')}</div><div>${esc(g.name)}<small>${esc(g.skillName)}・${esc(g.need)}</small></div></div>`);
        }
        body.appendChild(l3);
      }
    };
    render();
  }

  // ---------- 角色 ----------
  openCharacter() {
    const p = this.p;
    const w = this.w;
    const lvl = this.levelOf(p);
    const unified = this.stageOf(p);
    const realmInfo = getRealmInfo(lvl);
    const body = this.showModal('角色', 'character');
    const head = document.createElement('div');
    this.art?.(body, p);
    head.className = 'portrait';
    head.appendChild(tokenCanvas(classifyLiving(p, p, w), 72));
    head.insertAdjacentHTML('beforeend', `<div><div class="nm">${esc(p.name)} <span class="muted">(${esc(p.id)})</span></div><div>${markup(w.d.rank.title(p), false)}</div>
      <div class="muted">${p.gender === 'female' ? '女' : '男'}・${esc(this.w.ed.origins[p.origin]?.name || '')}・${esc(unified)}</div></div>`);
    body.appendChild(head);
    const next = REALMS[p.realm + 1];
    const realmNow = REALMS[p.realm] || REALMS[0];
    const attrPct = Math.round((realmNow.attrBonus || 0) * 100);
    const basicPct = Math.round((realmNow.basicBonus || 0) * 100);
    const attrs = [['膂力', 'str'], ['悟性', 'int'], ['根骨', 'con'], ['身法', 'dex'], ['福緣', 'luck']];
    const sects = p.sectList?.() || [];
    const sectHtml = sects.length
      ? sects.map((s) => `${esc(s.region)}・${esc(w.d.rank.familyName(s.family))}${s.master ? `（師父 ${esc(w.protos.get(s.master)?.name || s.master)}）` : ''}`).join('<br>')
      : esc(w.d.rank.familyName(p.family));
    body.insertAdjacentHTML('beforeend', `<div class="grid2"><div><h3 class="sec">先天天賦</h3><div class="attrs">${attrs.map(([n, k]) =>
      `<div class="attr" title="基礎 ${p.attrs[k]}"><span>${n}</span><div class="prog"><i style="width:${pct(p.attr ? p.attr(k) : p.attrs[k], 40)}"></i></div><b>${p.attr ? p.attr(k) : p.attrs[k]}</b></div>`).join('')}</div>
      <p class="muted">${attrPct ? `境界加成：所有屬性 +${attrPct}%（五維、氣血、精神、內力、食物、飲水）・基本功夫 +${basicPct}%・技能上限 ×${realmNow.mult}` : '凡人：尚無境界加成；突破境界後所有屬性、氣血、精神、內力、食物、飲水與基本功夫都會提高。'}</p>
      <h3 class="sec">破境階梯</h3><div>${esc(ED.realmNames?.[p.realm] || REALMS[p.realm].name)}${next ? ` → ${esc(ED.realmNames?.[p.realm + 1] || next.name)}（經驗 ${next.exp.toLocaleString()}）` : '（已達頂峰）'}</div>
      ${next ? `<div class="prog" style="margin-top:6px"><i style="width:${pct(p.exp, next.exp)}"></i></div>` : ''}
      ${ED.cultivation ? `<p class="muted">單一等級 L${lvl}｜${esc(unified)}｜當前境界上限 L${realmInfo.cap}${realmInfo.nextRealm ? ` → L${realmInfo.next} ${esc(realmInfo.nextRealm)}` : ''}</p>` : ''}</div>
      <div><h3 class="sec">資料</h3><dl class="kv">
      <dt>經驗</dt><dd>${p.exp.toLocaleString()}</dd><dt>潛能</dt><dd>${p.pot.toLocaleString()}</dd>
      <dt>${COIN}</dt><dd>${p.gold.toLocaleString()}（存款 ${p.bank.toLocaleString()}）</dd><dt>師門</dt><dd>${sectHtml}</dd>
      <dt>等級</dt><dd>${lvl}${ED.cultivation ? `（當前境界上限 L${realmInfo.cap}）` : ''}</dd><dt>名望</dt><dd>${p.fame}</dd><dt>擊殺／死亡</dt><dd>${p.kills}／${p.deaths}</dd>
      <dt>試煉塔</dt><dd>第 ${p.tower || 0} 層</dd>${p.wanted > 0 ? '<dt>通緝</dt><dd class="c-HIR">通緝中</dd>' : ''}
      ${WUXIA ? '' : `<dt>國家</dt><dd>${p.nation && w.state.nations[p.nation] ? `${this.nationName(p.nation)}・${esc(w.state.nations[p.nation].members[p.id] || '國民')}` : '無國籍'}</dd>`}
      <dt>配偶</dt><dd>${p.spouse ? esc(p.spouse.name) : '—'}</dd><dt>結拜</dt><dd>${p.sworn?.length ? p.sworn.map((x) => esc(x.name)).join('、') : '—'}</dd></dl></div></div>`);
    const out = document.createElement('div');
    out.className = 'textout';
    out.style.marginTop = '10px';
    body.appendChild(this.btnRow([
      ['📋 詳細資料', async () => (out.innerHTML = markup(await this.game.capture('score')))],
      ['⚡ 嘗試突破', async () => (out.innerHTML = markup(await this.game.capture('breakthrough')))],
      ...(ED.cultivation ? [['🧬 修仙狀態', () => this.runText('凡人修仙狀態', 'fanren status')]] : []),
      ['🏯 師門', () => this.openSects()],
      ['🏆 排行榜', async () => (out.innerHTML = markup(await this.game.capture('top')))],
      ...(WUXIA ? [] : [['🏰 國家', () => this.openNation()]]),
    ]));
    body.appendChild(out);
  }

  // ---------- 任務 ----------
  // 自動走路要經過危險區域：問一下再走
  confirmDanger({ target, rooms, worst, power }) {
    const w = this.w;
    const names = rooms.map((id) => w.room(id)?.name).filter(Boolean).slice(0, 4);
    const body = this.showModal('⚠ 危險區域', 'danger');
    const where = w.room(target)?.name || '';
    const only = rooms.length === 1 && rooms[0] === target;
    body.innerHTML = `<p class="danger-note">${only ? `「${esc(where)}」本身就是危險區域` : `往「${esc(where)}」的路繞不開危險區域：${esc(names.join('、'))}`}。
      這裡會主動攻擊的敵人約 <b>${worst}</b> 級，你的實力約 <b>${power}</b>，進去很可能沒命。</p>`;
    body.appendChild(this.btnRow([
      ['⚠ 還是要走', () => {
        this.closeModal();
        this.game.walkTo(target, { confirmed: true });
      }, 'danger'],
      ['取消', () => this.closeModal()],
    ]));
  }

  // ---------- 攻略與補給 ----------
  async openGuide() {
    const p = this.p;
    const S = this.w.d.service;
    const out = await this.game.capture('guide');
    const body = this.showModal('攻略', 'guide');
    body.innerHTML = `<div class="textout guide-text">${markup(out.trim())}</div>
      <div class="guide-actions"></div>
      <h3 class="sec">附近的補給 <small class="muted">休息一次補滿氣血、精神、內力，順便吃飽喝足</small></h3><div class="list supply"></div>`;
    $('.guide-text', body).addEventListener('click', (e) => {
      const a = e.target.closest('a.cmd');
      if (a) {
        this.closeModal();
        this.activateLink(a, e);
      }
    });
    $('.guide-actions', body).appendChild(this.btnRow([
      ['🎯 練功', () => this.runText('練功', 'hunt')],
      ['🔎 情報', () => this.runText('情報', 'intel')],
      ['🏯 師門', () => this.openSects()],
      ['📖 系統', () => this.runText('系統功能', 'features')],
      ['🧭 攻略總覽', () => this.runText('攻略總覽', 'help guide')],
    ]));
    const list = $('.supply', body);
    const KINDS = [
      ['inn', '🛏', '休息', 'rest'],
      ['food', '🍞', '食物與飲水', null],
      ['water', '💧', '水源', 'fill'],
      ['work', '💼', '打工', 'work'],
    ];
    for (const [kind, ic, label, here] of KINDS) {
      const n = S.nearest(p, kind);
      const row = document.createElement('div');
      row.className = 'li';
      const where = !n ? '<span class="muted">這一帶沒有</span>' : `${esc(n.room.name)}<small>${n.dist ? `${n.dist} 步` : '就在這裡'}</small>`;
      row.innerHTML = `<div class="ic">${iconSvg(labelParts(ic).icon || 'box')}</div><div><b>${label}</b>　${where}</div>`;
      let act = null;
      if (n?.dist) {
        act = ['前往', () => {
          this.closeModal();
          this.goTo(n.room.id);
        }];
      } else if (n && here) {
        act = [here === 'fill' ? '裝水' : label, async () => {
          this.toast(strip(await this.game.capture(here)).trim(), 'gold');
          this.openGuide();
        }];
      }
      if (act) row.appendChild(this.btnRow([act]));
      list.appendChild(row);
    }
  }

  async openQuest() {
    const w = this.w;
    const p = this.p;
    const render = () => {
      const q = w.d.ui.quest(p);
      const body = this.showModal('任務', 'quest');
      // 任務分頁：進行中（各世界接了的任務＋所在世界可接的）、每個世界、已完成
      // 換世界時回到「進行中」，免得之前點過的世界頁籤把別處接了的任務藏起來。
      if (this.questHere !== q.here) {
        this.questHere = q.here;
        this.questTab = 'active';
      }
      const KIND = { main: ['star', '主線'], sect: ['sect', '師門'], bounty: ['scroll', '懸賞'], story: ['portal', '劇情'], side: ['pin', '可接'], done: ['check', '完成'] };
      const entries = q.entries || [];
      const done = q.done || [];
      const active = entries.filter((e) => e.kind !== 'side' || e.world === q.here);
      // 世界分類使用伺服器給的完整清單，不從 entries 反推，才不會讓沒有進行中任務的世界整格消失。
      const worlds = [...new Set([...(q.worlds || []), ED.homeName, q.here, ...entries.map((e) => e.world), ...done.map((e) => e.world)].filter(Boolean))];
      const doneStories = done.filter((e) => !/^主線：/.test(e.title || ''));
      const forWorld = (x) => [...entries.filter((e) => e.world === x), ...doneStories.filter((e) => e.world === x)];
      const doneHere = doneStories.filter((e) => e.world === q.here);
      const tabs = [['active', '進行中', active.length], ...worlds.map((x) => [`w:${x}`, x, forWorld(x).length]), ['done', '已完成', done.length]];
      if (!tabs.some(([k]) => k === this.questTab)) this.questTab = 'active';
      const tab = this.questTab;
      const shown = tab === 'active' ? active : tab === 'done' ? done : forWorld(tab.slice(2));
      const none = tab === 'done' ? '還沒有完成的任務。' : tab === 'active' ? '目前沒有進行中的任務。' : '這個世界目前沒有任務。';
      const tabBar = document.createElement('div');
      tabBar.className = 'subtabs';
      tabBar.setAttribute('role', 'tablist');
      tabBar.setAttribute('aria-label', '任務分類');
      for (const [k, label, n] of tabs) {
        const tabBtn = chip(`${label} ${n}`, () => {
          this.questTab = k;
          render();
        }, k === tab ? 'on' : '');
        tabBtn.setAttribute('role', 'tab');
        tabBtn.setAttribute('aria-selected', String(k === tab));
        tabBar.appendChild(tabBtn);
      }
      body.appendChild(tabBar);
      const list = document.createElement('div');
      list.className = 'quests';
      if (!shown.length) list.innerHTML = `<p class="muted">${none}</p>`;
      for (const e of shown) {
        const [ic, kind] = KIND[e.kind] || ['📌', ''];
        const card = document.createElement('div');
        card.className = `qcard q-${e.kind}`;
        const steps = e.total ? `<span class="muted">第 ${e.step}/${e.total} 步</span>` : '';
        const world = e.world ? `<span class="muted">${esc(e.world)}</span>` : '';
        const g = e.guide && typeof e.guide === 'object' ? e.guide : null;
        const gRow = (label, key, text) => (text ? `<div class="qguide-row qguide-${key}"><span class="qguide-k">${label}</span><span class="qguide-v">${esc(text)}</span></div>` : '');
        const cmdRow = g?.command ? `<div class="qguide-row qguide-command"><span class="qguide-k">執行指令</span><button type="button" class="qguide-cmd" data-cmd="${esc(g.command)}">${esc(g.command)}</button></div>` : '';
        const guideHtml = g ? `<div class="qguide">${gRow('位置與導航', 'location', g.location)}${gRow('建議實力與隊伍', 'level', g.level)}${cmdRow}${gRow('前置與替代解', 'prerequisite', g.prerequisite)}</div>` : '';
        card.innerHTML = `<div class="qh"><span class="ic">${iconSvg(ic)}</span><span class="kind">${kind}</span><b></b>${world}${steps}</div><p></p>
          ${guideHtml}
          ${e.total ? `<div class="prog"><i style="width:${pct(e.step - 1, e.total)}"></i></div>` : ''}${e.progress ? `<div class="qp">進度 ${esc(e.progress)}</div>` : ''}`;
        $('b', card).textContent = e.title;
        $('p', card).innerHTML = markup(e.desc || '', false);
        $('.qguide-cmd', card)?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.closeModal();
          this.prefill(ev.currentTarget.dataset.cmd || '');
        });
        list.appendChild(card);
      }
      body.appendChild(list);
      if (tab !== 'done') {
        const row = document.createElement('div');
        row.className = 'btnrow';
        const travel = document.createElement('button');
        travel.type = 'button';
        travel.className = 'primary';
        travel.innerHTML = `${iconSvg('pin')}<span>前往任務地點</span>`;
        travel.disabled = !q.canTravel;
        travel.addEventListener('click', () => {
          this.closeModal();
          this.send('travel quest');
        });
        row.appendChild(travel);
        if (!q.canTravel) row.insertAdjacentHTML('beforeend', '<span class="muted" style="align-self:center">目前沒有可以自動導航的目標。</span>');
        body.appendChild(row);
      }
      // 任務本身已經列在上面，建議只留別的（學武功、突破、去哪裡練功……）
      if (tab === 'active') {
        const tips = (w.d.guide ? w.d.guide.next(p) : []).filter((t) => !/^(主線|劇情)「/.test(t));
        if (tips.length) {
          body.insertAdjacentHTML('beforeend', `<h3 class="sec">${iconSvg('bulb')} 下一步建議</h3><ul class="tips"></ul>`);
          const ul = $('.tips', body);
          for (const t of tips) {
            const li = document.createElement('li');
            li.innerHTML = markup(t, false);
            ul.appendChild(li);
          }
        }
        if (doneHere.length) body.insertAdjacentHTML('beforeend', `<p class="muted">「${esc(q.here)}」另有 ${doneHere.length} 件已完成的劇情，可切到「${esc(q.here)}」或「已完成」頁籤查看。</p>`);
      }
      const more = document.createElement('div');
      more.className = 'textout';
      more.style.marginTop = '10px';
      const btns = [['🌀 異界劇情線', async () => (more.innerHTML = markup(await this.game.capture('stories')))]];
      if (p.quests.sect) btns.push(['放棄師門任務', async () => (more.innerHTML = markup(await this.game.capture('quest cancel'))), 'danger']);
      body.appendChild(this.btnRow(btns));
      body.appendChild(more);
    };
    render();
  }

  // ---------- 修煉 ----------
  openCultivate() {
    const w = this.w;
    const S = this.w.d.skills;
    const render = (msg = '') => {
      const p = this.p;
      const body = this.showModal('修煉', 'cultivate');
      const maxEnf = Math.floor(S.eff(p, 'force') / 2);
      const maxBase = w.d.cultivate?.forceCap ? w.d.cultivate.forceCap(p) : S.eff(p, 'force') * 20;
      const realmFactor = p.realmFactor || 1;
      const maxNeili = Math.round(maxBase * realmFactor);
      body.innerHTML = `<dl class="kv"><dt>氣血</dt><dd>${p.hp}/${p.maxHp}</dd><dt>精神</dt><dd>${p.jing}/${p.maxJing}</dd>
        <dt>內力</dt><dd>${p.neili}/${p.maxNeili}（上限最多 ${maxNeili}：基礎丹田上限 ${maxBase} × 境界加成 ${realmFactor}；內功有效等級 ×10 ×2，再計入特別內功與多門內功加成）</dd><dt>加力</dt><dd>${p.enforce}（上限 ${maxEnf}）</dd></dl>
        <h3 class="sec">打坐（氣血轉內力）</h3><div class="b1"></div><h3 class="sec">吐納（內力轉精神）</h3><div class="b2"></div>
        <h3 class="sec">其他</h3><div class="b3"></div><div class="textout" style="margin-top:10px">${markup(msg)}</div>`;
      const run = (cmd) => async () => render(await this.game.capture(cmd));
      $('.b1', body).appendChild(this.btnRow([0.3, 0.6, 0.9].map((f) => [`打坐 ${Math.max(10, Math.floor(p.hp * f))}`, run(`dazuo ${Math.max(10, Math.floor(p.hp * f))}`)])));
      $('.b2', body).appendChild(this.btnRow([0.3, 0.6, 0.9].map((f) => [`吐納 ${Math.max(10, Math.floor(p.neili * f))}`, run(`tuna ${Math.max(10, Math.floor(p.neili * f))}`)])));
      $('.b3', body).appendChild(this.btnRow([
        ['💗 運功療傷', run('exert recover')], ['⚡ 突破境界', run('breakthrough')],
        [`加力 ${maxEnf}`, run(`enforce ${maxEnf}`)], ['不加力', run('enforce 0')],
      ]));
    };
    render();
  }

  // ---------- 師門索引（v101）：世界分類、搜尋、師父位置與傳授武功 ----------
  openSects() {
    const w = this.w;
    const p = this.p;
    const d = w.d.ui.sects?.(p) || { worlds: [], here: '', joinedCount: 0, totalSlots: 0, sects: [] };
    const sects = d.sects || [];
    const worlds = d.worlds || [];
    if (this.sectHere !== d.here) {
      this.sectHere = d.here;
      this.sectTab = d.here ? `w:${d.here}` : 'joined';
    }
    const joined = sects.filter((s) => s.joined);
    const tabs = [
      ['joined', '已拜入', joined.length],
      ['all', '全部', sects.length],
      ...worlds.map((x) => [`w:${x.name}`, x.name, x.count]),
    ];
    if (!tabs.some(([k]) => k === this.sectTab)) this.sectTab = joined.length ? 'joined' : (worlds[0] ? `w:${worlds[0].name}` : 'all');
    const q = (this.sectFilter || '').trim().toLowerCase();
    const base = this.sectTab === 'joined' ? joined : this.sectTab === 'all' ? sects : sects.filter((s) => s.world === this.sectTab.slice(2));
    const shown = q
      ? sects.filter((s) => s.name.toLowerCase().includes(q)
        || s.id.toLowerCase().includes(q)
        || s.world.toLowerCase().includes(q)
        || [...(s.rank1 || []), ...(s.rank2 || [])].some((m) => m.name.toLowerCase().includes(q))
        || (s.skills || []).some((sk) => sk.name.toLowerCase().includes(q) || (sk.performs || []).some((pf) => pf.toLowerCase().includes(q))))
      : base;
    const body = this.showModal('師門', 'sects');
    const activeWorld = this.sectTab.startsWith('w:') ? worlds.find((x) => x.name === this.sectTab.slice(2)) : null;
    const summary = activeWorld
      ? `${activeWorld.name}名額：已拜 ${activeWorld.used}/${activeWorld.limit} 門（全服 ${d.joinedCount}/${d.totalSlots} 門）`
      : `全服師門進度：已拜 ${d.joinedCount}/${d.totalSlots} 門（${this.w.ed.extraSectWorlds.join('、')}可拜 2 門）`;
    body.innerHTML = `<p class="muted">${esc(summary)}</p>
      <input id="sect-search" class="sect-search" type="search" value="${esc(this.sectFilter || '')}" placeholder="搜尋門派、師父、武功或絕招名…" aria-label="搜尋師門">
      <div class="subtabs" id="sect-tabs" role="tablist" aria-label="師門世界分類"></div>
      <div class="sects-list"></div>`;
    const search = $('#sect-search', body);
    search.addEventListener('input', () => {
      this.sectFilter = search.value;
      this.openSects();
      const el = $('#sect-search');
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });
    const tabBar = $('#sect-tabs', body);
    for (const [k, label, n] of tabs) {
      const btn = chip(`${label} ${n}`, () => {
        this.sectFilter = '';
        this.sectTab = k;
        this.openSects();
      }, k === this.sectTab && !q ? 'on' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(k === this.sectTab && !q));
      tabBar.appendChild(btn);
    }
    const list = $('.sects-list', body);
    if (!shown.length) {
      list.innerHTML = `<p class="muted">${q ? `找不到符合「${esc(this.sectFilter)}」的師門。` : this.sectTab === 'joined' ? '目前還沒有拜入任何師門，請點上方各世界分頁查看師父位置。' : '這個分類目前沒有師門。'}</p>`;
      return;
    }
    for (const s of shown) {
      const card = document.createElement('div');
      card.className = 'qcard sect-card';
      const masters = [...(s.rank1 || []).map((m) => ({ ...m, tier: '入門' })), ...(s.rank2 || []).map((m) => ({ ...m, tier: '掌門' }))];
      const masterHtml = masters.map((m) => `<div class="sect-master"><span class="sect-m-info"><span class="tag">${m.tier}</span><b>${esc(m.name)}</b> Lv${m.level}・${esc(m.roomName || '未知')}</span>${m.roomId ? `<span class="sect-m-btns"><button type="button" data-travel="${esc(m.roomId)}">前往</button><button type="button" data-path="${esc(m.roomId)}">路線</button></span>` : ''}</div>`).join('');
      const skillLines = (s.skills || []).slice(0, 4).map((sk) => `${esc(sk.name)}${(sk.performs || []).length ? `（${esc(sk.performs.join('、'))}）` : ''}`);
      const moreSkills = (s.skills || []).length > 4 ? ` 等 ${s.skills.length} 門` : '';
      const guideRows = [
        s.force ? `<div class="qguide-row"><span class="qguide-k">內功</span><span class="qguide-v">${esc(s.force)}</span></div>` : '',
        skillLines.length ? `<div class="qguide-row"><span class="qguide-k">傳授武學</span><span class="qguide-v">${skillLines.join('；')}${moreSkills}</span></div>` : '',
        (s.manual || s.token || s.title) ? `<div class="qguide-row"><span class="qguide-k">貢獻兌換</span><span class="qguide-v">${[s.manual && `秘笈 ${esc(s.manual)}(12)`, s.token && `信物 ${esc(s.token)}(8)`, s.title && `稱號「${esc(s.title)}」(30)`].filter(Boolean).join('｜')}</span></div>` : '',
      ].filter(Boolean).join('');
      card.innerHTML = `<div class="qh">${s.joined ? `<span class="tag">已拜・貢獻 ${s.contrib}</span>` : ''}${s.alignment ? `<span class="tag ${s.alignment === '反派' ? 'warn' : ''}">${esc(s.alignment)}</span>` : ''}<b>${esc(s.name)}</b><span class="muted" style="margin-left:auto">${esc(s.world)}</span></div>
        ${s.desc ? `<p>${esc(s.desc)}</p>` : ''}
        ${s.roots?.length ? `<div class="muted">靈根要求：${esc(s.roots.join('、'))}</div>` : ''}
        ${s.transport ? `<div class="muted">交通：${esc(s.transport)}</div>` : ''}
        <div class="sect-masters">${masterHtml}</div>
        ${guideRows ? `<div class="qguide">${guideRows}</div>` : ''}
        <div class="btnrow"><button type="button" class="sect-detail">查看文字詳情</button></div>`;
      card.querySelectorAll('[data-travel]').forEach((b) => b.addEventListener('click', () => this.goTo(b.dataset.travel)));
      card.querySelectorAll('[data-path]').forEach((b) => b.addEventListener('click', () => {
        this.closeModal();
        this.send(`path ${b.dataset.path}`);
      }));
      $('.sect-detail', card).addEventListener('click', () => {
        this.closeModal();
        this.runText(`師門詳情・${s.name}`, `sect ${s.id}`);
      });
      list.appendChild(card);
    }
  }

  // 走到某個房間：找得到路就自己走，找不到就交給核心的 travel（會搭船、走星門）
  goTo(roomId) {
    this.closeModal();
    const p = this.p;
    if (this.w.d.nav.findPath(p, p.room().id, roomId)) this.game.walkTo(roomId);
    else this.send(`travel ${roomId}`);
  }

  // ---------- 萬王之王：國家 ----------
  flag(nid) {
    const n = nid && this.w.state.nations[nid];
    const color = n ? nationColor(this.w, nid) : '#8a93a6';
    return `<span class="flag" style="--fc:${color}"></span>`;
  }

  nationName(nid) {
    const n = nid && this.w.state.nations[nid];
    return n ? `${this.flag(nid)}<span style="color:${nationColor(this.w, nid)}">${esc(n.name)}</span>` : '<span class="muted">無主</span>';
  }

  openNation() {
    let confirmDisband = 0;
    const render = (msg = '') => {
      const w = this.w;
      const p = this.p;
      const N = w.d.nation;
      const n = N.of(p);
      const rv = this.game.rivals;
      const st = rv.state;
      const body = this.showModal('國家', 'nation');
      const run = async (cmd) => render(strip(await this.game.capture(cmd)).trim());
      body.innerHTML = '<div class="nation-top"></div><p class="muted msg"></p>';
      $('.msg', body).textContent = msg;
      const top = $('.nation-top', body);
      if (!n) {
        const okRealm = (p.realm || 0) >= 2;
        const okGold = p.gold >= 10000;
        top.innerHTML = `<p>在究加太陽星團建立自己的國家，到北境荒野占領據點。據點每分鐘為國庫帶來 ${TAX_PER_CLAIM} ${COIN}的稅收，
          國庫越多，據點守衛越強；在自己國家的領地裡打怪，經驗多一成。其他國家會來攻打你的據點，剛占領的據點有 ${PROTECT_MIN} 分鐘保護期。</p>
          <ul class="reqs"><li class="${okRealm ? 'ok' : 'no'}">修真境界達到「築基」（目前：${esc(REALMS[p.realm || 0].name)}）</li>
          <li class="${okGold ? 'ok' : 'no'}">建國資金 10000 ${COIN}（身上 ${p.gold}）</li></ul>
          <form class="btnrow found"><input maxlength="6" placeholder="國名（2–6 個漢字）" style="width:180px"><button type="submit" class="primary">${iconSvg('castle')} 建國</button></form>`;
        const form = $('form', top);
        $('button', form).disabled = !(okRealm && okGold);
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const name = $('input', form).value.trim();
          if (name) run(`nation found ${name}`);
        });
      } else {
        const rank = n.members[p.id];
        const mine = claimsOf(w, n.id);
        top.innerHTML = `<div class="nation-head" style="--fc:${nationColor(w, n.id)}"><span class="flag big" style="--fc:${nationColor(w, n.id)}"></span>
          <div><b>${esc(n.name)}</b><small>你的官職：${esc(rank)}・成員 ${Object.keys(n.members).length} 人・據點 ${mine.length} 處</small></div></div>
          <dl class="kv"><dt>國庫</dt><dd>${(n.treasury || 0).toLocaleString()} ${COIN}</dd><dt>守衛等級</dt><dd>${guardLevel(n)}（國庫每 2000 提升一級，最高 80）</dd>
          <dt>稅收</dt><dd>每分鐘 ${mine.length * TAX_PER_CLAIM} ${COIN}</dd></dl>
          <form class="btnrow donate"><input type="number" min="1" placeholder="捐獻數目" style="width:130px"></form>`;
        const form = $('form', top);
        const input = $('input', form);
        form.append(...this.btnRow([
          ['捐獻', () => input.value && run(`nation donate ${Math.floor(input.value)}`)],
          ['捐 1000', () => run('nation donate 1000')], ['捐 5000', () => run('nation donate 5000')],
        ]).children);
        form.addEventListener('submit', (e) => e.preventDefault());
        top.insertAdjacentHTML('beforeend', '<h3 class="sec">成員</h3><div class="members"></div>');
        $('.members', top).innerHTML = Object.entries(n.members).map(([id, r]) => `<span class="chip">${esc(id === p.id ? p.name : id)}・${esc(r)}</span>`).join('');
        const leave = rank === '國王'
          ? ['解散國家', () => {
            if (Date.now() - confirmDisband < 4000) return run('nation disband yes');
            confirmDisband = Date.now();
            render('確定要解散嗎？所有據點都會變成無主。四秒內再按一次「解散國家」就會解散。');
          }, 'danger']
          : ['離開國家', () => run('nation leave'), 'danger'];
        top.appendChild(this.btnRow([leave]));
      }
      // 天下大勢：所有據點
      body.insertAdjacentHTML('beforeend', '<h3 class="sec">天下大勢・北境荒野的據點</h3><div class="list claims"></div>');
      const list = $('.claims', body);
      for (const room of claimRooms(w)) {
        const nid = w.state.claims?.[room.id];
        const owner = nid && w.state.nations[nid];
        const g = N.guardIn(room);
        const prot = nid && nid === p.nation ? Math.max(0, (st.protect[room.id] || 0) - (st.minute || 0)) : 0;
        const row = document.createElement('div');
        row.className = `li${nid && nid === p.nation ? ' own' : ''}`;
        const guard = owner ? (g ? `守衛 ${g.level} 級` : '<span class="c-HIY">守衛空缺</span>') : '可以直接插旗';
        row.innerHTML = `<div class="ic">${this.flag(nid)}</div><div>${esc(room.name)}<small>${this.nationName(nid)}・${guard}${prot ? `・<span class="c-HIG">保護期 ${prot} 分</span>` : ''}${room === p.room() ? '・<b>你在這裡</b>' : ''}</small></div>`;
        row.appendChild(this.btnRow([['前往', () => this.goTo(room.id)]]));
        list.appendChild(row);
      }
      // 列國
      body.insertAdjacentHTML('beforeend', '<h3 class="sec">列國</h3><div class="list realms"></div>');
      const realms = $('.realms', body);
      const all = Object.values(w.state.nations);
      if (!all.length) realms.innerHTML = '<p class="muted">星團上還沒有任何國家。</p>';
      for (const x of all) {
        const row = document.createElement('div');
        row.className = 'li';
        const who = x.ai ? `${esc(x.king)}（電腦）` : `國王 ${esc(x.king === p.id ? p.name : x.king)}`;
        row.innerHTML = `<div class="ic">${this.flag(x.id)}</div><div>${this.nationName(x.id)}${x.id === p.nation ? ' <span class="c-HIY">（本國）</span>' : ''}
          <small>${who}・據點 ${claimsOf(w, x.id).length}・守衛 ${guardLevel(x)} 級${x.desc ? `・${esc(x.desc)}` : ''}</small></div>`;
        realms.appendChild(row);
      }
      // 國戰紀錄
      body.insertAdjacentHTML('beforeend', `<h3 class="sec">國戰紀錄</h3><ul class="warlog"></ul>`);
      const ul = $('.warlog', body);
      if (!st.log.length) ul.innerHTML = `<li class="muted">${rv.enabled ? '目前天下太平。' : '電腦國家的國戰已在設定裡關閉。'}</li>`;
      for (const e of st.log.slice(0, 12)) {
        const li = document.createElement('li');
        if (e.mine) li.className = 'mine';
        const ago = Math.max(0, Math.round((Date.now() - e.t) / 60000));
        li.innerHTML = `<span class="muted">${ago ? `${ago} 分鐘前` : '剛剛'}</span> `;
        li.appendChild(document.createTextNode(e.text));
        ul.appendChild(li);
      }
    };
    render();
  }

  // ---------- 世界 ----------
  openAtlas() {
    const w = this.w;
    const p = this.p;
    const body = this.showModal(WUXIA ? '江湖輿圖' : '世界', 'atlas');
    $('.modal-box', this.modal).classList.add('wide');
    const goto = (roomId) => this.goTo(roomId);
    const atGate = p.room().id === w.ed.gateRoom;
    const worlds = w.d.nav.worlds();
    // 羅盤：選一個世界，外圈轉到北方紅線下
    const top = document.createElement('div');
    top.className = 'atlas-top';
    top.innerHTML = '<div class="worlds-dial" aria-hidden="true"></div><div class="atlas-side"><h3 class="sec">選擇去處</h3><div class="worlds-list" role="group" aria-label="各世界"></div><p class="worlds-say" aria-live="polite"></p><div class="btnrow"></div></div>';
    body.append(top);
    const dialBox = $('.worlds-dial', top);
    const dial = COMPASS.build(dialBox, { art: ART, worlds: worlds.map((x) => T(x.name)), get: cssVar });
    dial.size();
    dial.tilt(42, 0);
    const FIT = { ok: '適合你', hard: '偏難', easy: '已超過', danger: '危險' };
    const fits = worlds.map((x) => w.d.nav.worldFit(p, x.zone));
    const list = $('.worlds-list', top);
    const say = $('.worlds-say', top);
    const row = $('.btnrow', top);
    const pick = (i, warned = false) => {
      const x = worlds[i];
      dial.to(i);
      [...list.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
      say.className = `worlds-say ${fits[i]}`;
      const L = this.levelOf(p);
      say.textContent = warned ? `${T(x.name)}建議 ${x.levels} 級，你 ${L} 級，裡面隨便一個敵人都能要你的命。確定要去嗎？` : `${T(x.name)}：建議 ${x.levels} 級，你 ${L} 級，${FIT[fits[i]]}。`;
      row.replaceChildren(chip(atGate ? (warned ? '還是要去' : '前往') : `先去${WUXIA ? '驛站' : '萬界星門'}`, async () => {
        if (!atGate) return goto(w.ed.gateRoom);
        await this.game.capture(`portal ${x.key}`);
        if (p.room().id !== w.ed.gateRoom) return this.closeModal();
        return pick(i, true);
      }, 'primary big'));
    };
    worlds.forEach((x, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = fits[i];
      b.innerHTML = `<b>${esc(x.name)}</b><small>${esc(x.levels)} 級・${FIT[fits[i]]}</small>`;
      b.addEventListener('click', () => pick(i));
      list.append(b);
    });
    const best = ['ok', 'hard', 'easy', 'danger'].map((f) => fits.indexOf(f)).find((i) => i >= 0);
    pick(best ?? 0);
    body.insertAdjacentHTML('beforeend', `<h3 class="sec">${WUXIA ? '柳溪一帶' : '究加太陽星團'}</h3>`);
    const areas = document.createElement('div');
    areas.className = 'list';
    for (const a of w.ed.areas) {
      const z = w.zones.get(a.zone);
      if (!z) continue;
      const lm = w.ed.landmarks.find(([, r]) => r.startsWith(`${a.zone}/`));
      const d = document.createElement('div');
      d.className = 'zone-card';
      const known = z.rooms.filter((r) => this.game.visited.has(r.id)).length;
      d.innerHTML = `<div><b>${esc(z.name)}</b> <span class="muted">建議 ${esc(a.levels)}</span><small>${esc(a.how)}・探索 ${known}/${z.rooms.length}</small></div>`;
      if (lm) d.appendChild(this.btnRow([['前往', () => goto(lm[1])]]));
      areas.appendChild(d);
    }
    body.appendChild(areas);
    const more = document.createElement('details');
    more.className = 'more';
    more.innerHTML = `<summary>所有地標（${new Set(w.ed.landmarks.map(([, r]) => r)).size}）</summary>`;
    body.append(more);
    const chips = document.createElement('div');
    chips.className = 'chips';
    const seen = new Set();
    for (const [name, room] of w.ed.landmarks) {
      if (seen.has(room)) continue;
      seen.add(room);
      chips.appendChild(chip(name, () => goto(room)));
    }
    more.appendChild(chips);
  }

  // ---------- 設定 ----------
  openSettings() {
    const p = this.p;
    const body = this.showModal('設定', 'settings');
    const S = p.settings;
    const rows = [
      ['autoloot', '自動摸屍', '打倒怪物時自動拿走屍體上的東西', !!S.autoloot],
      ['numbers', '傷害數字', '戰鬥訊息後面附上傷害數字', S.numbers !== false],
      ['combat', '精簡戰鬥訊息', '看不到別人沒打中的招式', S.combat === 'brief'],
      ['brief', '移動時不顯示長描述', '訊息區本來就只顯示一行；這個選項影響「看」的輸出', !!S.brief],
      ['hints', '新手提示', '重要時機第一次發生時跳出一句說明（每種只出現一次）', S.hints !== false],
    ];
    const rivalsOn = prefs.get('rivals', true) !== false;
    for (const [k, label, help, on] of rows) {
      const d = document.createElement('div');
      d.className = 'setting';
      d.innerHTML = `<div>${esc(label)}<small>${esc(help)}</small></div>`;
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = on ? '開' : '關';
      if (on) b.className = 'primary';
      b.addEventListener('click', async () => {
        const v = k === 'combat' ? (on ? 'full' : 'brief') : on ? 'off' : 'on';
        await this.game.capture(`set ${k} ${v}`);
        this.openSettings();
      });
      d.appendChild(b);
      body.appendChild(d);
    }
    // 地圖與畫面
    const choice = (label, help, key, opts, def) => {
      const d = document.createElement('div');
      d.className = 'setting';
      d.innerHTML = `<div>${esc(label)}<small>${esc(help)}</small></div>`;
      const now = prefs.get(key, def);
      d.appendChild(this.btnRow(opts.map(([v, t]) => [t, () => {
        prefs.set(key, v);
        this.onPrefs?.();
        this.openSettings();
      }, v === now ? 'primary' : ''])));
      body.appendChild(d);
    };
    choice('滑動地圖的方式', '自動：觸控板兩指滑動＝移動、捏合＝縮放；滑鼠滾輪＝縮放。判斷錯了可以自己指定', 'wheel', [['auto', '自動'], ['pan', '滑動＝移動'], ['zoom', '滑動＝縮放']], 'auto');
    choice('小地圖', '整個區域放不下時，左下角出現小地圖，點一下就移過去', 'mini', [[true, '開'], [false, '關']], true);
    if (this.stageSettings) this.stageSettings(body);
    else choice('房間景色', '右側的房景與戰鬥背景。精簡：不分層；關閉：不畫', 'scene', [['auto', '完整'], ['lite', '精簡'], ['off', '關閉']], 'auto');
    if (!WUXIA) {
      const d = document.createElement('div');
      d.className = 'setting';
      d.innerHTML = '<div>電腦國家與國戰<small>單機版由電腦扮演三個對手國家，會擴張、攻打你的據點（關掉後天下太平）</small></div>';
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = rivalsOn ? '開' : '關';
      if (rivalsOn) b.className = 'primary';
      b.addEventListener('click', () => {
        prefs.set('rivals', !rivalsOn);
        this.game.rivals.enabled = !rivalsOn;
        this.openSettings();
      });
      d.appendChild(b);
      body.appendChild(d);
    }
    const wimpy = document.createElement('div');
    wimpy.className = 'setting';
    wimpy.innerHTML = `<div>自動逃跑<small>氣血低於這個百分比時自動逃跑（0 是關閉）</small></div><div><input type="range" min="0" max="80" step="5" value="${S.wimpy || 0}"> <b>${S.wimpy || 0}%</b></div>`;
    const range = $('input', wimpy);
    range.addEventListener('input', () => ($('b', wimpy).textContent = `${range.value}%`));
    range.addEventListener('change', () => this.game.capture(`set wimpy ${range.value}`));
    body.appendChild(wimpy);
    const fog = document.createElement('div');
    fog.className = 'setting';
    const reveal = prefs.get('reveal', false);
    fog.innerHTML = `<div>顯示整張地圖<small>關閉時只看得到走過的地方（戰爭迷霧）</small></div>`;
    fog.appendChild(this.btnRow([[reveal ? '開' : '關', () => {
      prefs.set('reveal', !reveal);
      this.onPrefs?.();
      this.openSettings();
    }, reveal ? 'primary' : '']]));
    body.appendChild(fog);
    const fs = document.createElement('div');
    fs.className = 'setting';
    fs.innerHTML = '<div>字體大小</div>';
    fs.appendChild(this.btnRow([['A−', () => this.bumpFont(-1)], ['A＋', () => this.bumpFont(1)]]));
    body.appendChild(fs);
    body.insertAdjacentHTML('beforeend', '<h3 class="sec">存檔</h3><p class="muted">進度存在這個瀏覽器裡（每 5 分鐘、離開頁面時自動存檔）。可以匯出成檔案或複製成文字備份，帶到別的裝置在標題畫面匯入。</p>');
    body.appendChild(this.btnRow([
      ['💾 立刻存檔', async () => this.toast(await this.game.capture('save'), 'gold')],
      ['⬇ 匯出存檔', async () => {
        await this.game.capture('save');
        const data = this.game.storage.exportPlayer(p.id);
        const filename = `${WUXIA ? 'luopan' : 'fss-mud'}-${p.id}.json`;
        if (this.downloads) {
          try {
            await this.downloads.save({ filename, data });
            this.toast('存檔已匯出。', 'gold');
          } catch (e) {
            if (e?.code === 'declined') return;
            if (e?.code === 'rate_limited') return this.toast('已經有一個下載在等待確認，請稍後再試。', 'warn');
            this.copySave(data, '這裡沒辦法下載檔案，請改用複製。');
          }
          return;
        }
        if (this.downloads === null) return this.copySave(data, '這裡沒辦法下載檔案，請改用複製。');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }],
      ['📋 複製存檔', async () => {
        await this.game.capture('save');
        this.copySave(this.game.storage.exportPlayer(p.id));
      }],
      ['🚪 登出回標題', () => {
        this.closeModal();
        this.onLogout?.();
      }, 'danger'],
    ]));
  }

  async copySave(data, why = '') {
    try {
      await navigator.clipboard.writeText(data);
      this.toast(`${why ? why.replace('請改用複製。', '已改為複製存檔文字。') : '存檔已複製。'}到別的裝置在標題畫面按「貼上存檔」即可匯入。`, 'gold');
    } catch {
      const body = this.showModal('複製存檔', 'text');
      body.innerHTML = '<p class="muted"></p><textarea class="save-text" readonly rows="8" spellcheck="false"></textarea>';
      body.querySelector('p').textContent = `${why || '瀏覽器不允許自動複製，'}請全選下面的文字手動複製，到別的裝置在標題畫面按「貼上存檔」匯入。`;
      const ta = body.querySelector('textarea');
      ta.value = data;
      ta.focus();
      ta.select();
    }
  }

  bumpFont(d) {
    const cur = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fs')) || 14;
    const v = Math.max(12, Math.min(19, cur + d));
    document.documentElement.style.setProperty('--fs', `${v}px`);
    prefs.set('fs', v);
  }

  // ---------- 說明 ----------
  async openHelp() {
    const body = this.showModal('說明', 'help');
    body.innerHTML = `<div class="grid2"><div><h3 class="sec" style="margin-top:0">圖形版操作</h3><ul style="line-height:1.9;padding-left:18px;margin:0">
      ${WUXIA ? '<li>上方場景：點人物開動作選單、點出口走過去；戰鬥在場景上演出，指令在訊息下方，數字鍵 1–6 放絕招</li><li>訊息下方的圓角按鈕列出此刻能做的事（任務、買賣、學藝、挑戰、休息）；地圖右上「放大」可以看大圖</li>' : ''}<li>點地圖上的格子：走過去（遠的地方會自動尋路）</li><li>點人物棋子或右側人物列：查看、對話、交易、拜師、戰鬥</li>
      <li>移動地圖：觸控板兩指滑動、滑鼠按住拖曳，或按住 Shift 加方向鍵；左下角的小地圖點哪裡就看哪裡</li><li>縮放：觸控板捏合、滑鼠滾輪，或按 ＋、－；按 0 或 ◎ 回到自己身上與原本大小</li><li>地圖有三種畫法：2D 平面、2.5D 等角、3D 沙盤（單指拖曳轉動，兩指滑動移動）</li><li>伸出格子的箭頭通往其他區域；📍 是任務目標</li>
      <li>鍵盤：方向鍵／WASD／數字鍵移動，PageUp／PageDown 上下樓，Enter 輸入指令</li>
      <li>I 背包、K 武功、C 角色、J 任務、G 攻略、M 世界、${WUXIA ? '' : 'N 國家、'}L 看、Esc 關閉視窗</li>
      <li>🧭 攻略（G）：依實力說明現在該做什麼，並列出最近的休息處、食物、水源與打工處，一鍵前往；攻略、說明裡可以打開「練功」（hunt）與「情報」（intel）</li>
      <li>${WUXIA ? '客棧、廟宇、門派客房、各地入口' : '旅店、神殿、門派客房、異界入口'}可以 🛏 休息（補滿並吃飽喝足，實力 20 以下免費）；麥田、酒館、碼頭等地方可以 💼 打工</li>
      <li>地圖上紅框是危險區域、橘框要小心（會主動攻擊的敵人比你強）；自動走路會繞開，非經過不可時先問你</li>
      <li>人物旁的 Lv 是等級；輸給誰之後 30 回合內不能再戰，差太多會標「不可挑戰」。「可切磋請教」的高人會配合你的實力過招並指點</li>
      <li>不同世界可以同時拜師（共 ${Object.keys(this.w.ed.families).length} 個門派、最多同時保有 ${this.w.ed.totalSlots} 門師門，${this.w.ed.extraSectWorlds.join('、')}可拜 2 門）；師門武功與絕招全部保留（help family）</li>
      <li>模擬玩家（青綠棋子）會在各世界走動練功：點它可以查看完整狀態（inspect），或找它結盟討伐比你高 5 級以上的敵人（ally）</li>
      <li>雙手可以各拿一把劍或刀（右手、左手）；背包依兵器、防具、飾品、丹藥、食物、秘笈、材料、任務物品分開放；每一類都能一次賣掉或丟掉，按 ★ 保留的不會被動到</li>
      <li>任務分頁有「進行中」、各個世界與「已完成」：進行中會列出已接的任務與所在世界可接的劇情支線</li>
      <li>裝備名字的顏色是品質：<span class="q-fine">綠＝精良</span>、<span class="q-rare">藍＝稀有</span>、<span class="q-legend">金＝傳說</span>；🔒 表示境界還不夠，穿不上</li>
      <li>到鐵匠鋪可以強化裝備，到錢莊可以把物品存進倉庫</li>
      ${WUXIA ? '' : '<li>🏰 國家（N）：築基後可以建國，到北境荒野占領據點、捐獻國庫、抵禦其他國家的進攻</li>'}</ul></div>
      <div><h3 class="sec" style="margin-top:0">棋子顏色（難度）</h3><ul style="line-height:1.9;padding-left:18px;margin:0">
      <li><span style="color:#6dff7a">亮綠</span> 輕而易舉　<span style="color:#3fbf4f">綠</span> 游刃有餘</li><li><span style="color:#ffe45c">亮黃</span> 旗鼓相當　<span style="color:#e0a030">黃</span> 略佔下風</li>
      <li><span style="color:#ff5a5a">紅</span> 凶險萬分　<span style="color:#d070ff">紫</span> 以卵擊石</li><li>👑 首領　⭐ 菁英　金框是商人、紫框是師父</li></ul></div></div>
      <h3 class="sec">遊戲說明</h3><div class="chips"></div><div class="textout" style="margin-top:10px"></div>`;
    const out = $('.textout', body);
    const chips = $('.chips', body);
    for (const [t, c] of [['新手導覽', 'help newbie'], ['所有說明', 'help'], ['攻略總覽', 'help guide'], ['系統功能', 'features'], [WUXIA ? '武學境界' : '修真境界', 'help realm'], ['師門', 'help family'], ['師門索引', 'sect'], ['模擬玩家', 'help sim'], ['絕招', 'help perform'], ['指令清單', 'commands'], ['區域等級', 'areas'], ['切磋練功', 'help spar'], ['補給與危險', 'help supply'], ['時間', 'time']]) {
      chips.appendChild(chip(t, async () => (out.innerHTML = markup(await this.game.capture(c)))));
    }
    out.innerHTML = markup(await this.game.capture('help newbie'));
  }
}
