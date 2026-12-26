// 插畫欄位：有圖就用圖，沒有就照舊由程式畫。
//   來源一：玩家在遊戲裡選的圖，存在這個瀏覽器（IndexedDB）
//   來源二：網站 art/ 資料夾裡的圖，清單是打包時產生的 art/art.json
// 同一個欄位兩邊都有時，以玩家自己選的為準。圖用到才載入。
import { PREFIX } from '../edition.js';

export const DEFAULT = Object.freeze({ fx: 0.5, fy: 0.28, face: 0.16 }); // 臉的中心（占寬、占高）與臉高（占圖高）
export const KEY_OK = /^[\p{L}\p{N}・·\-（）() ]{1,30}$/u;
const TYPES = /^image\/(?:webp|png|jpeg|avif)$/;
const LONG = 2000; // 存檔前把長邊縮到這麼大
const clamp = (v, a, b) => Math.max(a, Math.min(b, Number.isFinite(+v) ? +v : a));
export const cleanName = (s) => String(s ?? '').replace(/\{[A-Z]{3}\}/g, '').trim();

// 一個人可以用哪些欄位，前面的優先
export function slotKeys(a) {
  if (!a) return [];
  if (a.kind === 'player') { const base = a.female ? '主角女' : '主角男'; return (a.realm || 0) >= 4 ? [`${base}-5`, base] : [base]; }
  return [cleanName(a.name)];
}

const files = new Map(), mine = new Map(); // key → 設定；圖另外載入
const live = new Map(); // key → { state, img, … }
const ears = new Set();
let version = 0;
const tell = (key) => { version++; for (const f of ears) f(key); };
export const onArt = (f) => { ears.add(f); return () => ears.delete(f); };
export const artVersion = () => version;
const metaOf = (m = {}) => ({ fx: clamp(m.fx ?? DEFAULT.fx, 0, 1), fy: clamp(m.fy ?? DEFAULT.fy, 0, 1), face: clamp(m.face ?? DEFAULT.face, 0.03, 0.9), credit: String(m.credit || '').slice(0, 60) });

// ---------- 瀏覽器裡的倉庫 ----------
const DB = `${PREFIX}art`;
let opening;
function store(mode) {
  opening ||= new Promise((ok, no) => {
    const r = globalThis.indexedDB?.open(DB, 1);
    if (!r) { no(new Error('這個瀏覽器不能存圖片')); return; }
    r.onupgradeneeded = () => r.result.createObjectStore('art', { keyPath: 'key' });
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error || new Error('打不開圖片倉庫'));
  });
  return opening.then((db) => db.transaction('art', mode).objectStore('art'));
}
const done = (req) => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error || new Error('圖片存取失敗')); });

export async function initArt() {
  await Promise.all([
    store('readonly').then((s) => done(s.getAll())).then((rows) => { for (const r of rows) mine.set(r.key, { ...metaOf(r), blob: r.blob }); }).catch(() => {}),
    // 直接用檔案開啟（file:）時讀不到清單，就只有瀏覽器裡的圖
    /^https?:$/.test(globalThis.location?.protocol || '') ? fetch('art/art.json').then((r) => (r.ok ? r.json() : null)).then((j) => { for (const [k, m] of Object.entries(j?.items || {})) if (KEY_OK.test(k) && typeof m?.file === 'string' && !/[\\/]|^\./.test(m.file)) files.set(k, { ...metaOf(m), file: m.file }); }).catch(() => {}) : null,
  ]);
  if (mine.size || files.size) tell(null);
}

// ---------- 取圖 ----------
const source = (key) => mine.get(key) || files.get(key) || null;
function load(key) {
  const src = source(key), img = new Image(), e = { key, state: 'loading', img, stamp: src };
  live.set(key, e);
  const url = src.blob ? URL.createObjectURL(src.blob) : `art/${encodeURIComponent(src.file)}`;
  img.onload = () => {
    if (live.get(key) !== e) return;
    Object.assign(e, { state: 'ready', w: img.naturalWidth, h: img.naturalHeight, cutout: seeThrough(img), v: ++version });
    if (src.blob) URL.revokeObjectURL(url);
    tell(key);
  };
  img.onerror = () => { e.state = 'bad'; if (src.blob) URL.revokeObjectURL(url); };
  img.src = url;
  // 同時留在記憶體裡的圖有上限
  if (live.size > 14) for (const [k, o] of live) if (k !== key && o.state !== 'loading' && !/^(?:標題|主角)/.test(k)) { live.delete(k); break; }
  return e;
}
// 四周有一成以上是透明的，就當作去背圖
function seeThrough(img) {
  try {
    const n = 24, c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data; let k = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 24) k++;
    return k > n * n * 0.1;
  } catch { return false; } // 讀不到像素（本機檔案）時當成滿版圖
}
export function artByKey(...keys) {
  for (const key of keys) {
    const src = source(key);
    if (!src) continue;
    let e = live.get(key);
    if (!e || e.stamp !== src) e = load(key);
    if (e.state === 'ready') return { ...e, fx: src.fx, fy: src.fy, face: src.face, credit: src.credit, own: !!src.blob };
    if (e.state === 'loading') return null; // 等它載完，不要先閃一下別張
  }
  return null;
}
export const artFor = (a) => (mine.size || files.size ? artByKey(...slotKeys(a)) : null);
export const slotState = (key) => { const s = source(key); return s ? { own: !!s.blob, fx: s.fx, fy: s.fy, face: s.face, credit: s.credit } : null; };
export const filled = () => [...new Set([...mine.keys(), ...files.keys()])];
export const ownCount = () => mine.size;

// ---------- 放圖、改設定、拿掉 ----------
export async function shrink(file) {
  if (!TYPES.test(file.type)) throw new Error('只收 WebP、PNG、JPG、AVIF 圖檔。');
  if (file.size > 30e6) throw new Error('圖檔太大了，請先縮到 30 MB 以內。');
  const url = URL.createObjectURL(file), img = new Image();
  try {
    await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('這張圖打不開，可能已經損壞。')); img.src = url; });
    const k = Math.min(1, LONG / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    if (w < 200 || h < 200) throw new Error('圖太小了，至少要 200 像素。');
    if (k === 1 && file.size < 900e3) return file;
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h);
    const make = (type, q) => new Promise((ok) => c.toBlob(ok, type, q));
    let out = await make('image/webp', 0.88);
    if (out?.type !== 'image/webp') out = seeThrough(img) ? out : await make('image/jpeg', 0.88); // 有的瀏覽器不會寫 WebP
    return out && out.size < file.size ? out : file;
  } finally { URL.revokeObjectURL(url); }
}
async function save(key, blob, meta) {
  if (!KEY_OK.test(key)) throw new Error(`欄位名稱不合用：${key}`);
  const m = metaOf(meta);
  await done((await store('readwrite')).put({ key, blob, ...m }));
  mine.set(key, { ...m, blob }); live.delete(key); tell(key);
}
export const putArt = async (key, file, meta) => save(key, await shrink(file), meta);
export async function tuneArt(key, meta) {
  const cur = source(key);
  if (!cur) return;
  const m = metaOf({ ...cur, ...meta }), blob = cur.blob || await fetch(`art/${encodeURIComponent(cur.file)}`).then((r) => r.blob());
  await done((await store('readwrite')).put({ key, blob, ...m }));
  const next = { ...m, blob }, e = live.get(key); mine.set(key, next); if (e) e.stamp = next; // 圖沒換，不必重新載入
  tell(key);
}
export async function dropArt(key) { await done((await store('readwrite')).delete(key)); mine.delete(key); live.delete(key); tell(key); }

// ---------- 插畫包：一個 JSON 檔，換裝置或交給別人用 ----------
const toData = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
export async function exportPack() {
  const items = {};
  for (const [key, m] of mine) items[key] = { fx: m.fx, fy: m.fy, face: m.face, credit: m.credit, data: await toData(m.blob) };
  return new Blob([JSON.stringify({ kind: 'fss-art', v: 1, items })], { type: 'application/json' });
}
// 檢查內容再收；回傳可以存的項目
export function readPack(text) {
  let j;
  try { j = JSON.parse(text); } catch { throw new Error('這不是插畫包。'); }
  if (j?.kind !== 'fss-art' || !j.items || typeof j.items !== 'object') throw new Error('這不是插畫包。');
  const good = [];
  for (const [key, m] of Object.entries(j.items)) {
    const hit = KEY_OK.test(key) && /^data:(image\/(?:webp|png|jpeg|avif));base64,([A-Za-z0-9+/=]+)$/.exec(m?.data || '');
    if (hit) good.push({ key, type: hit[1], base64: hit[2], meta: metaOf(m) });
  }
  if (!good.length) throw new Error('插畫包裡沒有可以用的圖。');
  return good;
}
export async function importPack(file) {
  const list = readPack(await file.text());
  for (const it of list) await save(it.key, new Blob([Uint8Array.from(atob(it.base64), (c) => c.charCodeAt(0))], { type: it.type }), it.meta);
  return list.length;
}

// ---------- 擺放 ----------
// 滿版圖：蓋滿畫面，臉盡量落在 (tx, ty)，太小的臉放大到 big（占畫面高）
export function coverRect(art, w, h, { tx, ty, big = 0.2 }) {
  const cover = Math.max(w / art.w, h / art.h), k = Math.max(cover, Math.min(cover * 2.4, (big * h) / (art.face * art.h))), iw = art.w * k, ih = art.h * k;
  return { x: clamp(tx * w - art.fx * iw, w - iw, 0), y: clamp(ty * h - art.fy * ih, h - ih, 0), w: iw, h: ih };
}
// 去背圖：臉放在 (tx, ty)，臉高為 big
export function standRect(art, w, h, { tx, ty, big = 0.26 }) {
  const k = (big * h) / (art.face * art.h);
  return { x: tx * w - art.fx * art.w * k, y: ty * h - art.fy * art.h * k, w: art.w * k, h: art.h * k };
}
