// 瀏覽器存檔：localStorage。圖形版用自己的前綴，另外可以匯入文字版（fss-mud:）的角色。

import { MemoryStorage } from '../core/storage-memory.js';

export const PREFIX = 'fss-gfx:';
export const TEXT_PREFIX = 'fss-mud:';

function probe() {
  try {
    const k = `${PREFIX}probe`;
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export class BrowserStorage extends MemoryStorage {
  constructor() {
    super({ passwordless: true });
    this.persistent = typeof localStorage !== 'undefined' && probe();
  }

  async loadPlayer(id) {
    if (!this.persistent) return super.loadPlayer(id);
    const s = localStorage.getItem(`${PREFIX}p:${id}`);
    return s ? JSON.parse(s) : null;
  }

  async savePlayer(id, data) {
    if (!this.persistent) return super.savePlayer(id, data);
    localStorage.setItem(`${PREFIX}p:${id}`, JSON.stringify(data));
    localStorage.setItem(`${PREFIX}last`, id);
  }

  async loadState() {
    if (!this.persistent) return super.loadState();
    const s = localStorage.getItem(`${PREFIX}state`);
    return s ? JSON.parse(s) : null;
  }

  async saveState(obj) {
    if (!this.persistent) return super.saveState(obj);
    localStorage.setItem(`${PREFIX}state`, JSON.stringify(obj));
  }

  lastId() {
    return this.persistent ? localStorage.getItem(`${PREFIX}last`) : null;
  }

  // 存檔清單（角色選單用）
  listPlayers(prefix = PREFIX) {
    if (!this.persistent) return [...this.players.keys()].map((id) => ({ id, ...summary(JSON.parse(this.players.get(id))) }));
    const out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(`${prefix}p:`)) continue;
      try {
        const d = JSON.parse(localStorage.getItem(k));
        out.push({ id: k.slice(prefix.length + 2), ...summary(d) });
      } catch {}
    }
    const last = this.lastId();
    return out.sort((a, b) => (b.id === last) - (a.id === last) || (b.exp || 0) - (a.exp || 0));
  }

  deletePlayer(id) {
    if (this.persistent) localStorage.removeItem(`${PREFIX}p:${id}`);
    else this.players.delete(id);
  }

  // 匯入文字版的角色（同一個網域下才讀得到）；已經有同代號的不覆蓋。回傳匯入的代號
  importTextSaves() {
    if (!this.persistent) return [];
    const got = [];
    for (const p of this.listPlayers(TEXT_PREFIX)) {
      if (localStorage.getItem(`${PREFIX}p:${p.id}`)) continue;
      localStorage.setItem(`${PREFIX}p:${p.id}`, localStorage.getItem(`${TEXT_PREFIX}p:${p.id}`));
      got.push(p.id);
    }
    return got;
  }

  exportPlayer(id) {
    return this.persistent ? localStorage.getItem(`${PREFIX}p:${id}`) : this.players.get(id) || null;
  }

  importPlayer(json) {
    const d = JSON.parse(json);
    if (!d || typeof d !== 'object' || !/^[a-z]{3,12}$/.test(d.id || '') || !d.name) throw new Error('這不是星團群俠錄的角色存檔。');
    if (this.persistent) localStorage.setItem(`${PREFIX}p:${d.id}`, JSON.stringify(d));
    else this.players.set(d.id, JSON.stringify(d));
    return d.id;
  }
}

function summary(d) {
  return { name: d?.name || '?', exp: d?.exp || 0, realm: d?.realm || 0, family: d?.family || null, families: d?.families || null, gender: d?.gender || 'male', location: d?.location || '' };
}
