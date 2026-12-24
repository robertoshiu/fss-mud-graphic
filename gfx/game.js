// 遊戲外殼：在瀏覽器裡跑文字版的遊戲核心，並把核心的輸出轉成圖形介面用的事件。
// 核心完全不改：連線物件（conn）收文字與狀態資料，必要的動畫事件用包一層 daemon 方法的方式取得。

import { createWorld, restoreState } from '../core/index.js';
import { Session } from '../core/session.js';
import { EDITION, WUXIA } from './edition.js';
import { BrowserStorage, PREFIX } from './storage.js';
import { Rivals } from './nations.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Game {
  constructor(opts = {}) {
    this.storage = opts.storage || new BrowserStorage();
    this.world = createWorld({
      storage: this.storage,
      edition: EDITION,
      seed: opts.seed,
      config: { cometEveryMin: WUXIA ? 0 : 60, cometLastMin: 10, ...(opts.config || {}) },
      logger: opts.logger || ((...a) => console.warn('[world]', ...a)),
    });
    this.handlers = new Map();
    this.session = null;
    this.captureBuf = null;
    this.walkToken = 0;
    this.stepMs = opts.stepMs ?? 230;
    this.visited = new Set();
    this.rivals = new Rivals(this);
    this.hookDaemons();
  }

  // ---------- 事件 ----------
  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(fn);
    return () => this.handlers.get(type).delete(fn);
  }

  emit(type, data) {
    for (const fn of this.handlers.get(type) || []) {
      try {
        fn(data);
      } catch (e) {
        console.error(e);
      }
    }
  }

  async boot() {
    await restoreState(this.world);
    if (!WUXIA) this.rivals.seed();
    if (typeof window !== 'undefined') {
      this.world.start();
      // 萬王之王（單機版）：每分鐘結算一次稅收、守衛增援與國戰
      setInterval(() => {
        try {
          if (this.playing && !WUXIA) this.rivals.tick();
        } catch (e) {
          console.error(e);
        }
      }, 60000);
      const save = () => this.world.saveAll().catch(() => {});
      window.addEventListener('beforeunload', save);
      document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && save());
    }
  }

  // 把幾個 daemon 方法包一層，取得動畫用的事件（閃避、招架、詩號）
  hookDaemons() {
    const w = this.world;
    const game = this;
    const combat = w.d.combat;
    const attack = combat.attack;
    combat.attack = function (a, t, opts) {
      const r = attack.call(this, a, t, opts);
      if (r && (r.result === 'dodge' || r.result === 'parry')) game.emit('miss', { a, t, result: r.result });
      return r;
    };
    const duel = w.d.duel;
    const note = duel.note;
    duel.note = function (kind, a, t, more = {}) {
      game.emit('strike', { kind, a, t, ...more });
      return note.call(this, kind, a, t, more);
    };
    // 突破、令牌合一這類值得停一下的時刻
    const ui = w.d.ui;
    const moment = ui.moment;
    ui.moment = function (p, kind, data = {}) {
      if (p && p === game.player) game.emit('moment', { kind, glyph: w.d.here.glyphOf(p, 'me'), ...data });
      return moment.call(this, p, kind, data);
    };
    const move = w.d.move;
    const poems = move.poems;
    const poemText = move.poemText;
    let entering = null;
    move.poems = function (me, room) {
      entering = me;
      try {
        return poems.call(this, me, room);
      } finally {
        entering = null;
      }
    };
    move.poemText = function (l) {
      if (entering && entering === game.player) game.emit('poem', { name: l.name, lines: l.proto.poem, npc: l });
      return poemText.call(this, l);
    };
  }

  get player() {
    return this.session?.player || null;
  }

  get playing() {
    return this.session?.state === 'playing' && !!this.player;
  }

  // ---------- 連線 ----------
  openSession() {
    if (this.session && !this.session.closed) this.session.close();
    const game = this;
    const conn = {
      cols: 72,
      send(text) {
        if (game.captureBuf) game.captureBuf.push(text);
        else if (session.state === 'playing') game.emit('text', text);
        else game.emit('pretext', text);
      },
      data(type, d) {
        game.emit(type, d);
        if (type === 'room') game.markVisited(d.id);
      },
      echo() {},
      close() {
        game.emit('closed');
      },
    };
    const session = new Session(this.world, conn);
    // 單機版沒有洗頻的問題；批次賣出、丟棄會連續送很多指令，不套用文字版的速度限制
    session.rateLimited = () => false;
    this.session = session;
    session.start();
    return session;
  }

  async login(id) {
    const s = this.openSession();
    await s.input(id);
    if (!this.playing) throw new Error('登入失敗。');
    this.loadVisited();
    this.emit('login', this.player);
  }

  // 建角：照順序回答核心 Session 的提問
  async create({ id, name, gender, gift, origin }) {
    if (!/^[a-z]{3,12}$/.test(id)) throw new Error('代號只能是 3–12 個小寫英文字母。');
    if (!/^[一-鿿]{2,6}$/.test(name)) throw new Error('名字必須是 2–6 個漢字。');
    if (gift.length !== 4 || gift.some((v) => !Number.isInteger(v) || v < 10 || v > 30) || gift.reduce((a, b) => a + b, 0) !== 80) {
      throw new Error('先天天賦要四個 10–30 的整數，總和 80。');
    }
    const keys = Object.keys(this.world.ed.origins);
    if (!keys.includes(origin)) throw new Error('請選擇出身。');
    if (this.world.players.has(id) || (await this.storage.loadPlayer(id))) throw new Error(`代號「${id}」已經有人用了。`);
    const s = this.openSession();
    for (const line of [id, 'y', name, gender === 'female' ? '2' : '1', gift.join(' '), 'y', String(keys.indexOf(origin) + 1)]) {
      await s.input(line);
    }
    if (!this.playing) throw new Error('建立角色失敗。');
    this.visited = new Set();
    this.markVisited(this.player.room()?.id);
    this.emit('login', this.player);
  }

  // 送出指令；opts.echo 在訊息區顯示指令本身
  send(line, opts = {}) {
    if (!this.session || this.session.closed) return Promise.resolve();
    if (opts.echo !== false) this.emit('echo', line);
    return this.session.input(line);
  }

  // 執行指令但不顯示在訊息區，回傳輸出文字（面板、對話框用）
  async capture(line) {
    if (!this.session) return '';
    await this.session.queue;
    const buf = [];
    this.captureBuf = buf;
    try {
      await this.session.input(line);
    } finally {
      this.captureBuf = null;
    }
    return buf.join('');
  }

  async logout() {
    this.stopWalk();
    if (this.playing) await this.send('quit', { echo: false });
    this.session = null;
  }

  // ---------- 走過的房間（地圖的戰爭迷霧）----------
  visitedKey() {
    return `${PREFIX}v:${this.player?.id}`;
  }

  loadVisited() {
    this.visited = new Set();
    try {
      const s = localStorage.getItem(this.visitedKey());
      if (s) this.visited = new Set(JSON.parse(s));
    } catch {}
    this.markVisited(this.player?.room()?.id);
  }

  markVisited(id) {
    if (!id || this.visited.has(id)) return;
    this.visited.add(id);
    clearTimeout(this.visitedTimer);
    this.visitedTimer = setTimeout(() => {
      try {
        if (this.player) localStorage.setItem(this.visitedKey(), JSON.stringify([...this.visited]));
      } catch {}
    }, 500);
  }

  // ---------- 自動走路 ----------
  stopWalk() {
    this.walkToken++;
    this.walking = null;
  }

  // 找路：先找不經過致命危險區域的路；繞不開才走原路，並回報路上的危險房間
  planWalk(roomId) {
    const p = this.player;
    const w = this.world;
    const here = p.room();
    const S = w.d.service;
    const deadly = S ? (id) => S.dangerFor(p, id) === 'deadly' : null;
    let path = deadly ? w.d.nav.findPath(p, here.id, roomId, deadly) : null;
    let danger = [];
    if (!path) {
      path = w.d.nav.findPath(p, here.id, roomId);
      if (path && S) danger = S.deadlyOnPath(p, here.id, path);
    } else if (deadly(roomId)) danger = [roomId];
    return { path, danger };
  }

  async walkTo(roomId, opts = {}) {
    const p = this.player;
    if (!p) return false;
    const w = this.world;
    const here = p.room();
    if (!here || here.id === roomId) return false;
    if (p.travelling) await this.send('stop', { echo: false });
    const { path, danger } = this.planWalk(roomId);
    if (!path) {
      this.emit('toast', { text: '找不到路可以走過去。', kind: 'warn' });
      return false;
    }
    // 非經過危險區域不可：先問玩家（和文字版 travel 要再輸入一次一樣）
    if (danger.length && !opts.confirmed) {
      const S = w.d.service;
      this.emit('danger', {
        target: roomId, rooms: [...new Set(danger)], worst: Math.max(...danger.map((id) => S.dangerOf(id))), power: w.d.leveling?.levelOf?.(p) ?? w.d.skills.power(p),
      });
      return false;
    }
    if (p.busy > 0 && !p.isFighting()) {
      this.emit('toast', { text: '你正忙著，等一下再走。' });
      return false;
    }
    const token = ++this.walkToken;
    this.walking = { target: roomId };
    this.emit('walk', this.walking);
    try {
      for (const dir of path) {
        if (token !== this.walkToken || !this.playing) return false;
        if (p.isFighting() || p.busy > 0 || p.unconscious > 0) return false;
        const before = p.room();
        // 已經確認過要冒險：替玩家「再走一次」，核心就不會擋在危險區域門口
        const next = before.exits[dir];
        if (opts.confirmed && next && w.d.service?.dangerFor(p, next) === 'deadly') p.dangerAck = { room: next, until: w.pulses + 120 };
        await this.send(dir, { echo: false });
        if (p.room() === before) return false;
        if (p.room().id === roomId) return true;
        await sleep(this.stepMs);
      }
      return p.room()?.id === roomId;
    } finally {
      if (token === this.walkToken) {
        this.walking = null;
        this.emit('walk', null);
      }
    }
  }
}
