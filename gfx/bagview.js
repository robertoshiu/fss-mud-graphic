// 背包與買賣視窗。整理規則在 bag.js；這裡只管畫面，動作一律送遊戲指令（和文字版輸入的一樣）。

import { REALMS } from '../core/realms.js';
import { strip } from '../core/text.js';
import { $, chip, esc, markup, pct, prefs, richLabel } from './dom.js';
import { iconSvg } from './icons.js';
import { itemArt } from './itemart.js';
import { COIN, ED } from './edition.js';
import { CATS, CAT_NAME, SORTS, enrich, groupRows, objectsOf, plan } from './bag.js';

const QN = { common: '普通', fine: '精良', rare: '稀有', legend: '傳說' };
const SLOT_LABEL = { weapon: '右手', offhand: '左手', head: '頭部', body: '身體', hands: '手部', feet: '腳部', accessory: '飾品一', accessory2: '飾品二' };
const money = (n) => Number(n || 0).toLocaleString();
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};
const button = (label, fn, cls = '', title = '') => {
  const b = chip(label, fn, cls);
  if (title) b.title = title;
  return b;
};
const realmName = (n) => (ED.realmNames ? ED.realmNames[n] : REALMS[n].name);

// ---------- 共用：資料與批次動作 ----------
const keeps = () => new Set(prefs.get('keeps', []));
function toggleKeep(d) {
  const k = keeps();
  k.delete(d.keepKey);
  k.delete(`!${d.keepKey}`);
  k.add(d.keep ? `!${d.keepKey}` : d.keepKey);
  prefs.set('keeps', [...k]);
}

function load(ui) {
  const data = ui.w.d.ui.inv(ui.p);
  return { data, rows: enrich(data.items, ui.p, ui.w, keeps()) };
}

// 一次做很多件：逐件送指令，最後只跳一則總結。回傳真正動到的物品
async function each(ui, items, verb) {
  const p = ui.p;
  const done = [];
  for (const it of items) {
    await ui.game.capture(`${verb} @${it.uid}`);
    if (!p.inv.includes(it)) done.push(it);
  }
  return done;
}

async function sellRows(ui, rows) {
  const before = ui.p.gold;
  let n = 0;
  for (const d of rows) {
    const had = objectsOf(d, ui.p).length;
    await ui.game.capture(`sell ${d.key}${had > 1 ? ' all' : ''}`);
    n += had - (ui.p.inv.includes(d.it) ? had : 0);
  }
  const got = ui.p.gold - before;
  ui.toast(n ? `賣掉 ${n} 件，得到 ${money(got)} ${COIN}` : '沒有賣掉任何東西。', n ? 'gold' : 'warn');
}

async function dropRows(ui, rows) {
  const room = ui.p.room();
  const done = await each(ui, rows.flatMap((d) => objectsOf(d, ui.p)), 'drop');
  if (!done.length) return ui.toast('沒有丟下任何東西。', 'warn');
  return ui.toastAction(`丟下了 ${done.length} 件東西，還在腳邊。`, '撿回來', async () => {
    if (ui.p.room() !== room) return ui.toast('你已經離開那個地方了。', 'warn');
    let n = 0;
    for (const it of done) {
      if (it.env !== room) continue;
      await ui.game.capture(`get @${it.uid}`);
      if (ui.p.inv.includes(it)) n++;
    }
    ui.toast(n === done.length ? `撿回 ${n} 件。` : `撿回 ${n} 件，其餘拿不動或不見了。`, n ? '' : 'warn');
    return ui.refreshModal();
  });
}

// 批次動作前的確認：會動到什麼、會留下什麼
function confirmBatch(ui, { kind, rows, scope, buyer, back }) {
  let fine = false;
  const verb = kind === 'sell' ? '賣掉' : '丟掉';
  const render = () => {
    const plan1 = plan(rows, kind, { fine, buyer });
    const body = ui.showModal(`${verb}${scope}`, 'batch');
    const list = (ds, why) => ds.map((d) => `<li>${itemArt(d.it, `q-${d.quality}`, d)}<span class="q-${d.quality}">${esc(d.name)}</span>${d.count > 1 ? `<b>×${d.count}</b>` : ''}${why ? `<small>${d.why}</small>` : kind === 'sell' ? `<small>${money(d.price * d.count)}</small>` : ''}</li>`).join('');
    body.innerHTML = `<p class="batch-sum">${plan1.count ? `會${verb} <b>${plan1.count}</b> 件${kind === 'sell' ? `，得到 <b>${money(plan1.total)}</b> ${COIN}` : ''}。` : `沒有可以${verb}的東西。`}${kind === 'drop' ? '丟下後還會在腳邊，離開前都能撿回來。' : ''}</p>
      ${plan1.go.length ? `<ul class="batch-list">${list(plan1.go)}</ul>` : ''}
      ${plan1.stay.length ? `<h3 class="sec">會留下 ${plan1.stay.reduce((n, d) => n + d.count, 0)} 件</h3><ul class="batch-list stay">${list(plan1.stay, true)}</ul>` : ''}`;
    if (rows.some((d) => d.fine && !d.equipped && !d.keep && !d.quest)) {
      const lb = el('label', 'check', `<input type="checkbox" ${fine ? 'checked' : ''}> 連精良以上、強化過的也一起${verb}`);
      lb.firstChild.addEventListener('change', (e) => {
        fine = e.target.checked;
        render();
      });
      body.append(lb);
    }
    const ok = button(`${verb} ${plan1.count} 件`, async () => {
      ok.disabled = true;
      await (kind === 'sell' ? sellRows : dropRows)(ui, plan1.go);
      back();
    }, kind === 'sell' ? 'primary big' : 'danger big');
    ok.disabled = !plan1.count;
    const row = el('div', 'btnrow end');
    row.append(button('先不要', back, 'big'), ok);
    body.append(row);
    ok.disabled ? row.firstChild.focus() : ok.focus();
  };
  render();
}

function keepButton(ui, d, after) {
  const b = el('button', `keep${d.keep ? ' on' : ''}`, iconSvg('star'));
  b.type = 'button';
  b.title = d.keep ? '保留中：批次賣出、丟棄都會略過。點一下取消' : '保留：批次賣出、丟棄都會略過';
  b.setAttribute('aria-label', d.keep ? `取消保留${d.name}` : `保留${d.name}`);
  b.setAttribute('aria-pressed', String(d.keep));
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleKeep(d);
    after();
  });
  return b;
}
const cmpTag = (d, short) => (d.cmp === 'up' ? `<span class="cmp up" title="比身上的好">▲${short ? '' : ' 更好'}</span>` : d.cmp === 'down' ? '<span class="cmp down" title="比身上的差">▼</span>' : '');

// ---------- 背包 ----------
export function openBag(ui, opts = {}) {
  const st = { sel: null, multi: null, find: '' };
  const wide = () => ui.modal.querySelector('.modal-box').classList.add('wide');
  const reopen = () => render();
  async function render() {
    const p = ui.p;
    const { data, rows } = load(ui);
    const title = opts.give ? `把東西交給${opts.give.name}` : opts.store ? '存放到倉庫' : opts.enhance ? '強化裝備' : '背包';
    const body = ui.showModal(title, 'inventory');
    wide();
    ui.modalRefresh = render;
    const wp = data.maxWeight ? data.weight / data.maxWeight : 0;
    const loose = rows.filter((d) => !d.equipped);
    const buyer = (it) => !!ui.w.d.service?.buyerFor(p, it);
    const tab = CATS.some(([k]) => k === ui.invTab) && loose.some((d) => d.cat === ui.invTab) ? ui.invTab : 'all';
    ui.invTab = tab;
    const by = prefs.get('bagsort', 'kind');
    const q = st.find.trim();
    const seen = loose.filter((d) => (tab === 'all' || d.cat === tab) && (!q || String(d.name).includes(q) || String(d.stats).includes(q)));

    if (opts.enhance) body.append(el('p', 'muted', '選一件裝備請鐵匠強化。+4 以上要用碎晶，失敗不會損壞裝備。'));
    if (opts.store) body.append(el('p', 'muted', '選一件物品存進錢莊倉庫（最多 40 格）。'));

    // 頂列：錢、負重、搜尋、排序、批次
    const top = el('div', 'bag-top', `<div class="purse">${iconSvg('coin')}<b>${money(data.gold)}</b><small>存款 ${money(data.bank)}</small></div>
      <div class="load${wp > 0.9 ? ' full' : ''}"><span>負重 ${data.weight}／${data.maxWeight}</span><span class="prog"><i style="width:${pct(data.weight, data.maxWeight)}"></i></span></div>`);
    const find = el('input', 'bag-find');
    find.type = 'search';
    find.placeholder = '找物品';
    find.value = st.find;
    find.setAttribute('aria-label', '找物品');
    find.addEventListener('input', () => {
      st.find = find.value;
      const at = find.selectionStart;
      render().then(() => {
        const n = $('.bag-find', ui.modalBody);
        n?.focus();
        n?.setSelectionRange(at, at);
      });
    });
    const sort = el('select', 'bag-sort', SORTS.map(([k, n]) => `<option value="${k}"${k === by ? ' selected' : ''}>${n}</option>`).join(''));
    sort.setAttribute('aria-label', '排序');
    sort.addEventListener('change', () => {
      prefs.set('bagsort', sort.value);
      render();
    });
    top.append(find, sort);
    if (!opts.give && !opts.store && !opts.enhance) {
      top.append(button(st.multi ? '結束多選' : '多選', () => {
        st.multi = st.multi ? null : new Set();
        st.sel = null;
        render();
      }, st.multi ? 'on' : ''));
      if (data.canSell) top.append(button('全部賣掉', () => confirmBatch(ui, { kind: 'sell', rows: loose.filter((d) => buyer(d.it) || d.quest || d.keep), scope: '整個背包', buyer, back: reopen }), 'primary'));
      top.append(button('全部丟棄', () => confirmBatch(ui, { kind: 'drop', rows: loose, scope: '整個背包', back: reopen }), 'danger'));
    }
    body.append(top);

    // 分類頁籤
    const tabs = el('div', 'bag-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', '背包分類');
    const counts = Object.fromEntries(CATS.map(([k]) => [k, loose.filter((d) => d.cat === k).reduce((n, d) => n + d.count, 0)]));
    const total = loose.reduce((n, d) => n + d.count, 0);
    for (const [k, label, icon] of [['all', '全部', 'bag'], ...CATS]) {
      const n = k === 'all' ? total : counts[k];
      const b = el('button', k === tab ? 'on' : '', `${iconSvg(icon)}<span>${label}</span><small>${n}</small>`);
      b.type = 'button';
      b.disabled = !n && k !== 'all';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(k === tab));
      b.addEventListener('click', () => {
        ui.invTab = k;
        st.sel = null;
        render();
      });
      tabs.append(b);
    }
    body.append(tabs);

    const main = el('div', 'bag-main');
    // 身上的裝備
    const slots = el('div', 'slots');
    for (const slot of Object.keys(SLOT_LABEL)) {
      const it = p.equip[slot];
      const s = el('button', `slot${it ? ` filled qb-${it.quality || 'common'}` : ''}`, `<span class="ic">${it ? itemArt(it, `q-${it.quality || 'common'}`) : iconSvg('box', 'empty-slot')}</span><span>${it ? ui.qname(it) : '<span class="muted">（空）</span>'}<small>${SLOT_LABEL[slot]}</small></span>`);
      s.type = 'button';
      s.disabled = !it;
      if (it) s.addEventListener('click', () => pick(`@${it.uid}`));
      slots.append(s);
    }
    const bag = el('div', 'bag');
    if (!seen.length) bag.append(el('p', 'muted', q ? `找不到「${esc(q)}」。` : '背包是空的。'));
    for (const g of groupRows(seen, by)) {
      const sec = el('section', `bag-sec c-${g.cat}`);
      const head = el('header', '', `<h3>${iconSvg(g.icon)}${g.label}<small>${g.count} 件${g.worth ? `・可賣 ${money(g.worth)}` : ''}</small></h3>`);
      if (g.cat !== 'quest' && !opts.give && !opts.store && !opts.enhance) {
        const acts = el('div', 'btnrow');
        const can = plan(g.list, 'sell', { buyer });
        if (data.canSell && can.count) acts.append(button(`賣掉這類（${money(can.total)}）`, () => confirmBatch(ui, { kind: 'sell', rows: g.list, scope: `全部${g.label}`, buyer, back: reopen })));
        acts.append(button('丟掉這類', () => confirmBatch(ui, { kind: 'drop', rows: g.list, scope: `全部${g.label}`, back: reopen }), 'danger'));
        head.append(acts);
      }
      sec.append(head);
      const grid = el('div', 'cells');
      for (const d of g.list) grid.append(cell(d));
      sec.append(grid);
      bag.append(sec);
    }
    const detail = el('div', 'detail');
    detail.append(el('p', 'muted', st.multi ? '點物品加入或移出選取。' : '點一件物品看詳情。'));
    main.append(slots, bag, detail);
    body.append(main);

    if (st.multi) {
      const picked = rows.filter((d) => st.multi.has(d.key));
      const sell = plan(picked, 'sell', { fine: true, buyer });
      const bar = el('div', 'bag-bar', `<span>已選 <b>${picked.reduce((n, d) => n + d.count, 0)}</b> 件</span>`);
      const off = !picked.length;
      const add = (label, fn, cls, dis) => {
        const b = button(label, fn, cls);
        b.disabled = dis;
        bar.append(b);
      };
      add('選取這一頁', () => {
        for (const d of seen) if (!d.quest) st.multi.add(d.key);
        render();
      }, '', false);
      add('清除', () => {
        st.multi.clear();
        render();
      }, '', off);
      if (data.canSell) add(`賣出（${money(sell.total)}）`, () => confirmBatch(ui, { kind: 'sell', rows: picked, scope: '選取的物品', buyer, back: reopen }), 'primary', !sell.count);
      if (data.canStore) add('存進倉庫', async () => {
        const done = await each(ui, picked.flatMap((d) => objectsOf(d, p)), 'store');
        ui.toast(`存進倉庫 ${done.length} 件。`);
        st.multi.clear();
        render();
      }, '', off);
      add('丟棄', () => confirmBatch(ui, { kind: 'drop', rows: picked, scope: '選取的物品', back: reopen }), 'danger', off);
      body.append(bar);
    }

    function cell(d) {
      const c = el('div', `cell qb-${d.quality}${d.reqOk ? '' : ' locked'}${st.sel === d.key || st.multi?.has(d.key) ? ' on' : ''}${d.keep ? ' kept' : ''}`);
      c.dataset.key = d.key;
      c.tabIndex = 0;
      c.setAttribute('role', 'button');
      c.setAttribute('aria-label', `${d.name}${d.count > 1 ? ` ${d.count} 個` : ''}，${QN[d.quality] || ''}`);
      c.title = `${d.name}${d.stats ? `\n${d.stats}` : ''}${d.req ? `\n需要${d.req}境界` : ''}`;
      c.innerHTML = `<span class="tl">${d.count > 1 ? `<span class="n">×${d.count}</span>` : ''}${cmpTag(d, true)}${d.reqOk ? '' : `<span class="lock">${iconSvg('lock')}</span>`}</span>
        <span class="ic">${itemArt(d.it, `q-${d.quality}`, d)}</span><span class="lb q-${d.quality}">${esc(d.name)}</span>`;
      if (!d.quest) c.append(keepButton(ui, d, render));
      const go = () => {
        if (!st.multi) return pick(d.key);
        if (d.quest) return ui.toast('任務物品不能賣也不能丟。', 'warn');
        if (!st.multi.delete(d.key)) st.multi.add(d.key);
        return render();
      };
      c.addEventListener('click', go);
      c.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (e.target !== c) return;
        e.preventDefault();
        go();
      });
      return c;
    }

    async function pick(key) {
      const d = rows.find((x) => x.key === key);
      if (!d) return;
      st.sel = key;
      bag.querySelectorAll('.cell').forEach((x) => x.classList.toggle('on', x.dataset.key === key));
      const { it } = d;
      const run = (cmd) => async () => {
        const out = await ui.game.capture(cmd);
        if (!p.inv.includes(it)) st.sel = null;
        await render();
        ui.toast(strip(out).trim());
      };
      const has = (a) => d.actions.includes(a);
      const acts = [];
      if (opts.give) acts.push([`🎁 交給${opts.give.name}`, async () => {
        const out = await ui.game.capture(`give ${key} to ${ui.livingRef(opts.give)}`);
        ui.closeModal();
        ui.showText(opts.give.name, out);
      }, 'primary']);
      if (has('enhance')) {
        const c = ui.w.d.items.enhanceCost(it);
        acts.push([`🔨 強化到 +${(it.plus || 0) + 1}（${money(c.gold)} ${COIN}${c.crystals ? `＋碎晶 ${c.crystals}` : ''}・成功率 ${Math.round(c.chance * 100)}%）`, run(`enhance ${key}`), opts.enhance ? 'primary' : '']);
      }
      if (has('store')) acts.push(['📦 存進倉庫', run(`store ${key}`), opts.store ? 'primary' : '']);
      if (has('remove')) acts.push(['卸下', run(`remove ${key}`)]);
      if (has('wield')) acts.push(['⚔️ 裝備', run(`wield ${key}`), 'primary', !d.reqOk]);
      if (has('wear')) acts.push(['🛡 穿戴', run(`wear ${key}`), 'primary', !d.reqOk]);
      if (has('eat')) acts.push([it.pill ? '💊 服用' : '🍙 吃', run(`eat ${key}`), 'primary']);
      if (has('drink')) acts.push(['💧 喝', run(`drink ${key}`), 'primary']);
      if (has('study')) acts.push(['📖 研讀 ×10', run(`study ${key} 10`), 'primary']);
      if (has('sell')) acts.push([`⚖️ 賣（${money(d.price)}）`, run(`sell ${key}`)]);
      if (has('sellall')) acts.push([`⚖️ 全部賣掉 ×${d.count}（${money(d.price * d.count)}）`, run(`sell ${key} all`)]);
      if (has('give') && !opts.give) acts.push(['🎁 交給…', () => {
        ui.closeModal();
        ui.prefill(`give ${key} to `);
      }]);
      if (has('drop')) acts.push(['丟掉', async () => {
        await dropRows(ui, [{ ...d, count: 1 }]);
        st.sel = null;
        render();
      }, 'danger']);
      if (has('drop') && d.count > 1) acts.push([`全部丟掉 ×${d.count}`, async () => {
        await dropRows(ui, [d]);
        st.sel = null;
        render();
      }, 'danger']);
      const look = await ui.game.capture(`look ${key}`);
      if (st.sel !== key) return;
      const meta = [`<span class="q-${d.quality}">${QN[d.quality] || ''}</span>`, d.equipped ? '裝備中' : CAT_NAME[d.cat], d.weight ? `重 ${d.weight}` : '', d.price && !d.quest ? `賣價 ${money(d.price)}` : ''];
      if (d.req) meta.push(`<span class="${d.reqOk ? 'muted' : 'c-HIR'}">需要「${esc(d.req)}」境界${d.reqOk ? '' : '（你還不夠）'}</span>`);
      detail.innerHTML = `<div class="detail-ic qb-${d.quality}">${itemArt(it, `q-${d.quality}`, d)}</div><h3>${ui.qname(it)}${d.count > 1 ? ` ×${d.count}` : ''} ${cmpTag(d)}</h3><div class="meta">${meta.filter(Boolean).join('・')}</div>
        ${d.stats ? `<div class="stats">${esc(d.stats)}</div>` : ''}<div class="textout">${markup(look.split('\n').slice(1).join('\n').trim())}</div>`;
      const row = el('div', 'btnrow');
      for (const [label, fn, cls, dis] of acts) {
        const b = el('button', cls || '', richLabel(label));
        b.type = 'button';
        b.disabled = !!dis;
        b.addEventListener('click', fn);
        row.append(b);
      }
      detail.append(row);
      // 窄畫面詳情在格子下面：捲過去
      if (detail.offsetTop > bag.offsetTop + 40) detail.scrollIntoView({ block: 'nearest' });
    }
    if (st.sel && rows.some((d) => d.key === st.sel)) await pick(st.sel);
    else if (opts.enhance || opts.store) {
      const first = rows.find((d) => d.actions.includes(opts.enhance ? 'enhance' : 'store'));
      if (first) await pick(first.key);
    }
  }
  render();
}

// ---------- 買賣 ----------
export function openTrade(ui, l, tab = 'buy') {
  const w = ui.w;
  const I = w.d.items;
  const pawn = l.has('pawn');
  const sells = l.shop?.sells || [];
  if (!sells.length) tab = 'sell';
  const goods = sells.map((ref) => {
    const id = w.resolveId(l.proto.zone, ref);
    const proto = w.protos.get(id);
    if (!proto) return null;
    const it = w.clone(id);
    return { proto, it, ref: proto.ids?.[0] || proto.name, stats: I ? I.stats(it) : '', need: I ? I.reqRealm(it) : 0 };
  }).filter(Boolean);
  const types = new Set(goods.map((g) => g.proto.type));
  const buyer = (it) => pawn || types.has(it.type);
  const st = { cat: 'all' };
  const back = () => render();
  function render() {
    const p = ui.p;
    const { data, rows } = load(ui);
    const body = ui.showModal(`${l.name}的${pawn ? '當鋪' : '舖子'}`, 'shop');
    ui.modalRefresh = render;
    ui.modal.querySelector('.modal-box').classList.add('wide');
    const mine = rows.filter((d) => !d.equipped);
    const can = plan(mine, 'sell', { buyer });
    const seg = el('div', 'seg trade-seg');
    for (const [k, label, n] of [['buy', '買東西', goods.length], ['sell', '賣東西', can.count]]) {
      const b = el('button', k === tab ? 'on' : '', `${label}<small>${n}</small>`);
      b.type = 'button';
      b.disabled = k === 'buy' && !goods.length;
      b.setAttribute('aria-pressed', String(k === tab));
      b.addEventListener('click', () => {
        tab = k;
        render();
      });
      seg.append(b);
    }
    const top = el('div', 'bag-top', `<div class="purse">${iconSvg('coin')}<b>${money(p.gold)}</b><small>${COIN}</small></div><div class="load${data.weight / data.maxWeight > 0.9 ? ' full' : ''}"><span>負重 ${data.weight}／${data.maxWeight}</span><span class="prog"><i style="width:${pct(data.weight, data.maxWeight)}"></i></span></div>`);
    top.prepend(seg);
    body.append(top);
    if (tab === 'buy') buy(body, p);
    else sell(body, p, mine, can);
  }

  function buy(body, p) {
    const list = el('div', 'trade');
    for (const g of goods) {
      const { proto, it } = g;
      const q = it.quality || 'common';
      const cur = it.weapon ? p.equip.weapon : it.armor ? p.equip[it.armor.slot] : null;
      const ok = (p.realm || 0) >= g.need;
      const better = I && (it.weapon || it.armor) && ok && I.betterGear(it, cur);
      const row = el('div', 'trow', `<span class="ic">${itemArt(it, `q-${q}`, { name: proto.name, quality: q })}</span><div class="tn"><b class="q-${q}">${esc(proto.name)}</b>${better ? '<span class="cmp up">▲ 比身上的好</span>' : ''}${g.need ? `<span class="${ok ? 'muted' : 'c-HIR'}">需要${esc(realmName(g.need))}</span>` : ''}<small>${esc(g.stats || (proto.desc || '').slice(0, 40))}</small></div><span class="price">${money(proto.value)}</span>`);
      const btns = el('div', 'btnrow');
      for (const n of [1, 5, 10]) {
        if (n > 1 && (it.weapon || it.armor || it.book)) continue;
        const b = button(n === 1 ? '買' : `×${n}`, async () => {
          const out = await ui.game.capture(`buy ${g.ref}${n > 1 ? ` ${n}` : ''}`);
          ui.toast(strip(out).trim(), 'gold');
          render();
        }, n === 1 ? 'primary' : '');
        b.disabled = p.gold < proto.value * n;
        btns.append(b);
      }
      row.append(btns);
      list.append(row);
    }
    body.append(list);
  }

  function sell(body, p, mine, can) {
    const bar = el('div', 'sell-bar', `<p>${can.count ? `可以賣 <b>${can.count}</b> 件，共 <b>${money(can.total)}</b> ${COIN}` : '沒有可以直接賣的東西。'}<small>${pawn ? '這裡什麼都收，四成價。' : `這家收${[...types].map((t) => ({ weapon: '兵器', armor: '防具', pill: '丹藥', food: '食物', drink: '飲水', book: '秘笈', misc: '雜物' })[t]).filter(Boolean).join('、')}，四成價。`}精良以上、強化過與 ★ 保留的不會一起賣掉。</small></p>`);
    const all = button('全部賣掉', async () => {
      confirmBatch(ui, { kind: 'sell', rows: mine.filter((d) => buyer(d.it)), scope: '可賣的東西', buyer, back });
    }, 'primary big');
    all.disabled = !mine.some((d) => buyer(d.it) && !d.quest && !d.keep && d.price > 0);
    bar.append(all);
    body.append(bar);
    const ok = mine.filter((d) => !d.quest && d.price > 0 && buyer(d.it));
    const tabs = el('div', 'bag-tabs');
    const groups = groupRows(ok, prefs.get('bagsort', 'kind'));
    if (!groups.some((g) => g.cat === st.cat)) st.cat = 'all';
    for (const [k, label, icon, n] of [['all', '全部', 'bag', ok.reduce((a, d) => a + d.count, 0)], ...groups.map((g) => [g.cat, g.label, g.icon, g.count])]) {
      const b = el('button', k === st.cat ? 'on' : '', `${iconSvg(icon)}<span>${label}</span><small>${n}</small>`);
      b.type = 'button';
      b.addEventListener('click', () => {
        st.cat = k;
        render();
      });
      tabs.append(b);
    }
    if (groups.length > 1) body.append(tabs);
    for (const g of groups) {
      if (st.cat !== 'all' && st.cat !== g.cat) continue;
      const sub = plan(g.list, 'sell', { buyer });
      const sec = el('section', 'bag-sec', `<header><h3>${iconSvg(g.icon)}${g.label}<small>${g.count} 件</small></h3></header>`);
      if (sub.count) {
        const acts = el('div', 'btnrow');
        acts.append(button(`賣掉這類（${money(sub.total)}）`, () => confirmBatch(ui, { kind: 'sell', rows: g.list, scope: `全部${g.label}`, buyer, back }), 'primary'));
        sec.firstChild.append(acts);
      }
      const list = el('div', 'trade');
      for (const d of g.list) {
        const row = el('div', `trow${d.keep ? ' kept' : ''}`, `<span class="ic">${itemArt(d.it, `q-${d.quality}`, d)}</span><div class="tn"><b class="q-${d.quality}">${esc(d.name)}</b>${d.count > 1 ? `<span class="muted">×${d.count}</span>` : ''}${cmpTag(d)}<small>${esc(d.stats || CAT_NAME[d.cat])}</small></div><span class="price">${money(d.price)}</span>`);
        const btns = el('div', 'btnrow');
        const one = (label, cmd, cls) => btns.append(button(label, async () => {
          const out = await ui.game.capture(cmd);
          ui.toast(strip(out).trim(), 'gold');
          render();
        }, cls));
        one('賣', `sell ${d.key}`, d.count > 1 ? '' : 'primary');
        if (d.count > 1) one(`全賣 ${money(d.price * d.count)}`, `sell ${d.key} all`, 'primary');
        row.append(btns);
        row.prepend(keepButton(ui, d, render));
        list.append(row);
      }
      sec.append(list);
      body.append(sec);
    }
    const no = mine.filter((d) => !buyer(d.it) && !d.quest && d.price > 0);
    if (no.length) {
      const at = pawnRoom(ui);
      const box = el('div', 'other', `<h3 class="sec">這家不收（${no.reduce((n, d) => n + d.count, 0)} 件）</h3><p class="muted">${no.slice(0, 12).map((d) => esc(d.name)).join('、')}${no.length > 12 ? '……' : ''}</p>`);
      if (at) box.append(button(`去什麼都收的「${at.name}」`, () => {
        ui.closeModal();
        ui.goTo(at.id);
      }));
      body.append(box);
    }
  }
  render();
}

// 走得到的地方裡，最近的當鋪
function pawnRoom(ui) {
  const w = ui.w;
  const here = ui.p.room();
  let best = null;
  for (const r of w.rooms.values()) {
    if (!(r.spawns || []).some((s) => s.kind === 'npc' && w.protos.get(s.id)?.flags?.includes('pawn'))) continue;
    const path = w.d.nav.findPath(ui.p, here.id, r.id);
    if (path && (!best || path.length < best.n)) best = { n: path.length, r };
  }
  return best?.r || null;
}
