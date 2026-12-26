// 插畫室：替標題、主角與任何人物換上自己的插畫。圖存在這個瀏覽器，也可以打包帶走。
import { $, esc } from './dom.js';
import { artByKey, DEFAULT, dropArt, exportPack, filled, importPack, onArt, ownCount, putArt, slotState, tuneArt } from './stage/gallery.js';
import { briefOf, fixedSlots } from './stage/brief.js';
import { splashCard } from './stage/splash.js';

const make = (tag, cls = '', html = '') => { const n = document.createElement(tag); if (cls) n.className = cls; if (html) n.innerHTML = html; return n; };
const button = (label, fn, cls = '') => { const b = make('button', cls, esc(label)); b.type = 'button'; b.addEventListener('click', fn); return b; };
const ACCEPT = 'image/webp,image/png,image/jpeg,image/avif';
const pickFile = (accept, fn) => { const i = make('input'); i.type = 'file'; i.accept = accept; i.addEventListener('change', () => i.files[0] && fn(i.files[0])); i.click(); };

export class ArtRoom {
  constructor(ui, game) { this.ui = ui; this.game = game; this.find = ''; this.only = false; }

  slots() {
    this.fixed ||= fixedSlots((id) => this.game.world.protos.get(id));
    const known = new Set(this.fixed.map((s) => s.key));
    return [...this.fixed, ...filled().filter((k) => !known.has(k)).map((key) => ({ key, group: '其他人物', note: '', actor: { name: key, shape: 'human', kind: 'npc' }, brief: '' }))];
  }

  async run(fn, ok) {
    try { const v = await fn(); if (ok) this.ui.toast(typeof ok === 'function' ? ok(v) : ok, 'good'); return true; } catch (e) { this.ui.toast(e?.name === 'QuotaExceededError' ? '瀏覽器的空間不夠了，請先拿掉幾張圖。' : e?.message || '圖片存不進去。', 'warn'); return false; }
  }

  // ---------- 總覽 ----------
  open() {
    const body = this.ui.showModal('插畫室', 'art');
    $('.modal-box').classList.add('wide');
    this.off?.(); this.off = null;
    body.append(make('p', 'art-help', '替標題、主角或人物放上自己的插畫，遊戲會用在標題、首領登場、立繪與頭像；沒放的照舊由遊戲繪製。圖存在這個瀏覽器裡，清除瀏覽資料會一起消失，請記得匯出備份。'));
    const bar = make('div', 'btnrow art-bar'), find = make('input');
    Object.assign(find, { type: 'search', placeholder: '找人物', value: this.find }); find.setAttribute('aria-label', '找人物');
    const only = button('只看已放圖的', () => { this.only = !this.only; paint(); });
    bar.append(find, only, button('匯出插畫包', () => this.export()), button('匯入插畫包', () => pickFile('.json,application/json', async (f) => { if (await this.run(() => importPack(f), (n) => `收進 ${n} 張插畫。`)) this.open(); })));
    const list = make('div', 'art-list');
    const paint = () => {
      only.setAttribute('aria-pressed', String(this.only)); only.classList.toggle('primary', this.only);
      list.replaceChildren();
      let group = '';
      for (const s of this.slots()) {
        const st = slotState(s.key);
        if ((this.only && !st) || (this.find && !`${s.key}${s.note}`.includes(this.find))) continue;
        if (s.group !== group) { group = s.group; list.append(make('h3', 'sec', esc(group))); }
        const b = button('', () => this.edit(s, () => this.open()), `art-slot${st ? ' on' : ''}`);
        b.innerHTML = `<span class="art-thumb"></span><b>${esc(s.key)}</b><small>${esc(st ? (st.own ? '自己放的' : '網站內建') : s.note || '未放圖')}</small>`;
        const art = st && artByKey(s.key); if (art) $('.art-thumb', b).append(thumb(art));
        list.append(b);
      }
      if (!list.children.length) list.append(make('p', 'muted', this.only ? '還沒有放任何插畫。' : '找不到這個人物。'));
    };
    find.addEventListener('input', () => { this.find = find.value.trim(); paint(); });
    body.append(bar, list);
    paint();
    this.off = onArt(() => { if (list.isConnected) paint(); else { this.off?.(); this.off = null; } });
  }

  async export() {
    if (!ownCount()) { this.ui.toast('還沒有自己放的插畫可以匯出。', 'warn'); return; }
    await this.run(async () => {
      const url = URL.createObjectURL(await exportPack()), a = make('a'); a.href = url; a.download = '壬申羅盤令-插畫包.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    }, '已匯出插畫包。');
  }

  // 從人物身上打開：不在固定名單裡的也可以放
  forActor(a, info, back) {
    const s = this.slots().find((x) => x.key === a.name || (a.kind === 'player' && x.key === `主角${a.female ? '女' : '男'}`));
    this.edit(s && (s.group !== '其他人物') ? s : { key: a.name, note: info.title || '', actor: a, brief: briefOf(a, info) }, back);
  }

  // ---------- 單一欄位 ----------
  edit(slot, back) {
    const body = this.ui.showModal(slot.key, 'art-edit'), st = slotState(slot.key);
    $('.modal-box').classList.add('wide');
    this.off?.(); this.off = null;
    const top = make('div', 'btnrow'); top.append(button('← 返回', () => back?.()));
    body.append(top);
    const take = async (f) => { if (await this.run(() => putArt(slot.key, f, st || DEFAULT), '插畫放好了。')) this.edit(slot, back); };
    const cols = make('div', 'art-cols'), left = make('div'), right = make('div');
    const drop = make('div', 'art-drop'); drop.tabIndex = 0; drop.setAttribute('role', 'group'); drop.setAttribute('aria-label', '插畫放置區');
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); }); drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer?.files?.[0]; if (f) take(f); });
    body.onpaste = (e) => { const f = this.ui.modalKind === 'art-edit' && [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); take(f); } };
    left.append(drop);
    const acts = make('div', 'btnrow'); acts.append(button(st ? '換一張圖' : '選擇圖檔', () => pickFile(ACCEPT, take), 'primary'));
    if (st?.own) acts.append(button('拿掉這張圖', async () => { if (await this.run(() => dropArt(slot.key), '已恢復原本的樣子。')) this.edit(slot, back); }));
    left.append(acts);
    if (!st) drop.append(make('p', '', '把圖拖進來、貼上，或按下方按鈕選擇<br><small>WebP、PNG、JPG、AVIF；去背的 PNG 會自動配上夜空與劍氣</small>'));
    else this.tuner(slot, st, drop, left, right);
    if (slot.brief) {
      const t = make('textarea', 'art-brief'); t.readOnly = true; t.rows = 9; t.value = slot.brief; t.setAttribute('aria-label', '繪圖說明');
      right.append(make('h3', 'sec', '繪圖說明'), make('p', 'muted', '交給畫師，或貼進繪圖工具。'), t, button('複製說明', async () => { try { await navigator.clipboard.writeText(t.value); } catch { t.select(); document.execCommand('copy'); } this.ui.toast('已複製。', 'good'); }));
    }
    cols.append(left, right); body.append(cols);
  }

  // 圈出臉的位置與大小，旁邊即時看到各處的裁切
  tuner(slot, st, drop, left, right) {
    const cur = { fx: st.fx, fy: st.fy, face: st.face, credit: st.credit }, stage = make('div', 'art-stage'), ring = make('div', 'art-ring'), views = make('div', 'art-views');
    ring.tabIndex = 0; ring.setAttribute('role', 'slider'); ring.setAttribute('aria-label', '臉的位置，用方向鍵微調');
    drop.append(stage); let art = null;
    const place = () => { if (!art) return; const r = stage.getBoundingClientRect(), d = cur.face * r.height * 1.25; Object.assign(ring.style, { left: `${cur.fx * 100}%`, top: `${cur.fy * 100}%`, width: `${d}px`, height: `${d}px` }); ring.setAttribute('aria-valuetext', `橫 ${Math.round(cur.fx * 100)}%，直 ${Math.round(cur.fy * 100)}%`); };
    const preview = () => {
      if (!art) return;
      const a = { ...art, ...cur }, who = slot.actor || { name: '沈', kind: 'player', shape: 'human', tier: 4, realm: 4 }, tall = slot.key === '標題直', title = /^標題/.test(slot.key);
      const shots = title ? [[tall ? '手機標題' : '電腦標題', tall ? 180 : 420, tall ? 390 : 263, tall ? { tx: 0.55, ty: 0.2, big: 0.12 } : { tx: 0.72, ty: 0.26, big: 0.15 }]] : [['立繪', 420, 218, {}], ['登場', 420, 178, { tx: 0.7, ty: 0.36, big: 0.3 }]];
      views.replaceChildren(...shots.map(([label, w, h, o]) => { const f = make('figure'), cv = splashCard({ ...who, rank: null, weapon: null }, w, h, { cx: w * 0.62, tall: h * 1.62, foot: h * 1.78, ...o, art: a }); if (cv) f.append(cv); f.append(make('figcaption', '', label)); return f; }));
      if (!title) { const f = make('figure', 'art-face'); f.append(thumb(a, 72), make('figcaption', '', '頭像')); views.append(f); }
    };
    let timer = 0; const changed = (keep = true) => { place(); clearTimeout(timer); timer = setTimeout(() => { preview(); if (keep) this.run(() => tuneArt(slot.key, cur)); }, 160); };
    const show = () => { if (art) return true; art = artByKey(slot.key); if (!art) return false; const cv = make('canvas'); const k = Math.min(1, 900 / Math.max(art.w, art.h)); cv.width = art.w * k; cv.height = art.h * k; cv.getContext('2d').drawImage(art.img, 0, 0, cv.width, cv.height); stage.style.aspectRatio = `${art.w} / ${art.h}`; stage.append(cv, ring); requestAnimationFrame(() => { place(); preview(); }); return true; };
    if (!show()) { stage.append(make('p', '', '載入中…')); this.off = onArt((k) => { if (k === slot.key && !art) { stage.replaceChildren(); show(); } }); }
    const move = (e) => { const r = stage.getBoundingClientRect(); cur.fx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); cur.fy = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)); changed(); };
    stage.addEventListener('pointerdown', (e) => { if (!art) return; e.preventDefault(); try { stage.setPointerCapture(e.pointerId); } catch { /* 有的裝置不支援 */ } move(e); stage.onpointermove = move; });
    for (const ev of ['pointerup', 'pointercancel']) stage.addEventListener(ev, () => { stage.onpointermove = null; });
    ring.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); cur.fx = Math.max(0, Math.min(1, cur.fx + d[0] * 0.01)); cur.fy = Math.max(0, Math.min(1, cur.fy + d[1] * 0.01)); changed(); });
    const size = make('input'); Object.assign(size, { type: 'range', min: 3, max: 60, step: 0.5, value: cur.face * 100 }); size.addEventListener('input', () => { cur.face = size.value / 100; changed(); });
    const by = make('input'); Object.assign(by, { type: 'text', maxLength: 60, value: cur.credit, placeholder: '例如畫師名字' }); by.addEventListener('input', () => { cur.credit = by.value.trim(); changed(); });
    const field = (label, input) => { const l = make('label', 'art-field', `<span>${esc(label)}</span>`); l.append(input); return l; };
    left.append(make('p', 'muted', '拖動圓圈對準臉，再調整大小，讓圓圈剛好框住整張臉。'), field('臉的大小', size), field('作者（會顯示在圖上）', by));
    right.append(make('h3', 'sec', '遊戲裡的樣子'), views);
  }
}

function thumb(art, px = 56) {
  const c = make('canvas'), n = px * 2; c.width = c.height = n; const side = art.face * art.h * 1.75, x = c.getContext('2d');
  x.fillStyle = '#12232c'; x.fillRect(0, 0, n, n); x.imageSmoothingQuality = 'high'; x.drawImage(art.img, art.fx * art.w - side / 2, art.fy * art.h - side * 0.48, side, side, 0, 0, n, n);
  return c;
}
