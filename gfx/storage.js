// 瀏覽器存檔：localStorage。圖形版用自己的前綴，另外可以匯入文字版（fss-mud:）的角色。

import { MemoryStorage } from '../core/storage-memory.js';
import { ED, PREFIX, TEXT_PREFIX } from './edition.js';
import {
  SAVE_PREFIX, buildSavePackage, serializeSavePackage, parseSavePackage,
  mergeSaveEntries, isManagedSaveKey, isPlayerSaveKey,
} from './save-transfer.js';

export { PREFIX, TEXT_PREFIX };
// 圖形版進度另存一份文字版格式：文字版帳戶代號後面加大寫 V。
export const MIRROR_SUFFIX = 'V';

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

// localStorage 已滿時給出友善訊息（與文字版同一套提示），而不是直接冒出瀏覽器原始錯誤。
function storageQuotaError(e) {
  const quota = e?.name === 'QuotaExceededError' || e?.code === 22 || e?.code === 1014;
  return new Error(quota
    ? '瀏覽器儲存空間不足（localStorage 已滿），這次進度沒有寫入；請先按「匯出」備份，並刪除不需要的舊存檔。'
    : `無法寫入 localStorage：${e?.message || e}`);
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
    try {
      localStorage.setItem(`${PREFIX}p:${id}`, JSON.stringify(data));
      localStorage.setItem(`${PREFIX}last`, id);
    } catch (e) {
      throw storageQuotaError(e);
    }
    this.writeTextMirror(id, data);
  }

  // 把圖形版進度複製成文字版存檔；文字版帳戶名稱是原代號後面加一個大寫 V。
  writeTextMirror(id, data) {
    if (!this.persistent || !/^[a-z]{3,12}$/.test(id)) return;
    try {
      const mirror = { ...data, id: `${id}${MIRROR_SUFFIX}` };
      localStorage.setItem(`${TEXT_PREFIX}p:${mirror.id}`, JSON.stringify(mirror));
    } catch {}
  }

  async loadState() {
    if (!this.persistent) return super.loadState();
    const s = localStorage.getItem(`${PREFIX}state`);
    return s ? JSON.parse(s) : null;
  }

  async saveState(obj) {
    if (!this.persistent) return super.saveState(obj);
    try {
      localStorage.setItem(`${PREFIX}state`, JSON.stringify(obj));
    } catch (e) {
      throw storageQuotaError(e);
    }
  }

  lastId() {
    return this.persistent ? localStorage.getItem(`${PREFIX}last`) : null;
  }

  hasPlayer(id) {
    return this.persistent ? localStorage.getItem(`${PREFIX}p:${id}`) !== null : this.players.has(id);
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
    for (const p of this.listTextPlayers()) {
      if (this.hasPlayer(p.id)) continue;
      try {
        this.importTextSave(p.id);
        got.push(p.id);
      } catch {}
    }
    return got;
  }

  // 文字版存檔清單：大寫 V 結尾的是圖形版自己寫過去的鏡像，不列為可選的文字版角色。
  listTextPlayers() {
    return this.listPlayers(TEXT_PREFIX).filter((p) => /^[a-z]{3,12}$/.test(p.id));
  }

  // 讀取指定的文字版角色，複製到圖形版存檔（同代號可覆蓋，每次都讀得到最新的文字版進度）。
  importTextSave(id, { overwrite = true } = {}) {
    if (!this.persistent) throw new Error('這個瀏覽器不允許 localStorage，沒有辦法讀取文字版存檔。');
    if (!/^[a-z]{3,12}$/.test(id || '')) throw new Error('文字版角色代號只能是 3–12 個小寫英文字母。');
    if (!overwrite && this.hasPlayer(id)) throw new Error(`圖形版已經有角色「${id}」了。`);
    const raw = localStorage.getItem(`${TEXT_PREFIX}p:${id}`);
    if (!raw) throw new Error(`找不到文字版角色「${id}」的存檔。`);
    let d;
    try {
      d = JSON.parse(raw);
    } catch {
      throw new Error('文字版存檔格式損壞，請回到文字版重新存檔。');
    }
    if (!d || typeof d !== 'object' || !d.name) throw new Error(`這不是《${ED.title}》的文字版角色存檔。`);
    // 以帳戶代號為準：文字版舊存檔的 id 欄位若和鍵名不同，登入時才不會對不上。
    d.id = id;
    localStorage.setItem(`${PREFIX}p:${id}`, JSON.stringify(d));
    localStorage.setItem(`${PREFIX}last`, id);
    return d;
  }

  exportPlayer(id) {
    return this.persistent ? localStorage.getItem(`${PREFIX}p:${id}`) : this.players.get(id) || null;
  }

  importPlayer(json) {
    const d = JSON.parse(json);
    if (!d || typeof d !== 'object' || !/^[a-z]{3,12}$/.test(d.id || '') || !d.name) throw new Error(`這不是《${ED.title}》的角色存檔。`);
    if (this.persistent) localStorage.setItem(`${PREFIX}p:${d.id}`, JSON.stringify(d));
    else this.players.set(d.id, JSON.stringify(d));
    this.writeTextMirror(d.id, d);
    return d.id;
  }
}

// ---------- 文字版格式的完整存檔匯出／匯入 ----------
// 圖形版每次存檔都會把角色鏡像到 fss-mud:（代號後加大寫 V）；這裡提供文字版格式整包
// （角色、世界狀態、last）的 JSON 備份與還原，格式與文字版 web/save-transfer.js 相同。
function hasTextLocalStorage() {
  try {
    const k = `${SAVE_PREFIX}probe`;
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

function snapshotTextSaveEntries() {
  if (!hasTextLocalStorage()) return {};
  const entries = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (typeof k === 'string' && isManagedSaveKey(k)) entries[k] = localStorage.getItem(k);
    }
  } catch {
    return {};
  }
  return entries;
}

function writeTextSaveEntries(nextManaged) {
  const before = snapshotTextSaveEntries();
  try {
    for (const k of Object.keys(before)) {
      if (!Object.prototype.hasOwnProperty.call(nextManaged, k)) localStorage.removeItem(k);
    }
    for (const [k, v] of Object.entries(nextManaged)) {
      if (typeof v === 'string') localStorage.setItem(k, v);
    }
  } catch {
    try {
      for (const k of Object.keys(snapshotTextSaveEntries())) {
        if (!Object.prototype.hasOwnProperty.call(before, k)) localStorage.removeItem(k);
      }
      for (const [k, v] of Object.entries(before)) localStorage.setItem(k, v);
    } catch {}
    throw new Error('無法寫入 localStorage，已保留原本的文字版存檔。');
  }
}

export function exportSave() {
  if (!hasTextLocalStorage()) throw new Error('此瀏覽器不允許 localStorage，無法匯出存檔。');
  return buildSavePackage(snapshotTextSaveEntries(), { now: new Date() });
}

export function exportSaveJson() {
  return serializeSavePackage(exportSave());
}

export function importSave(json, { reload = true } = {}) {
  if (!hasTextLocalStorage()) throw new Error('此瀏覽器不允許 localStorage，無法匯入存檔。');
  const pkg = parseSavePackage(json);
  const current = snapshotTextSaveEntries();
  const next = mergeSaveEntries(current, pkg);
  if (!next[`${SAVE_PREFIX}last`]) {
    const first = Object.keys(next).filter(isPlayerSaveKey).sort()[0];
    if (first) next[`${SAVE_PREFIX}last`] = first.slice(`${SAVE_PREFIX}p:`.length);
  }
  writeTextSaveEntries(next);
  const result = {
    ok: true,
    exportedAt: pkg.exportedAt,
    players: Object.keys(next).filter(isPlayerSaveKey).map((k) => k.slice(`${SAVE_PREFIX}p:`.length)),
    last: next[`${SAVE_PREFIX}last`] || null,
  };
  if (reload && typeof window !== 'undefined' && typeof window.location?.reload === 'function') window.location.reload();
  return result;
}

export const importSaveJson = importSave;

function summary(d) {
  return { name: d?.name || '?', exp: d?.exp || 0, realm: d?.realm || 0, family: d?.family || null, families: d?.families || null, gender: d?.gender || 'male', location: d?.location || '' };
}
