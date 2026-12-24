// 武俠版圖形外殼：版本切換、觸控板、房名、背包與商店的規則。每個測試檔是獨立行程，所以可以先設定版本再載入。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

globalThis.FSS_EDITION = 'wuxia';
const { PREFIX, TEXT_PREFIX, COIN, T, ART } = await import('../gfx/edition.js');
const { Game } = await import('../gfx/game.js');
const { MemoryStorage } = await import('../core/storage-memory.js');
const { WheelSense } = await import('../gfx/wheel.js');
const { splitName } = await import('../gfx/mapview.js');
const B = await import('../gfx/bag.js');
const { buildPage } = await import('../tools/bundle.mjs');

async function hero() {
  const game = new Game({ storage: new MemoryStorage({ passwordless: true }), seed: 7, stepMs: 0, logger() {} });
  await game.create({ id: 'tester', name: '柳無名', gender: 'male', gift: [20, 20, 20, 20], origin: 'commoner' });
  const p = game.player;
  const w = game.world;
  const give = (re, n = 1, more = {}) => {
    const proto = [...w.protos.values()].find((x) => x.kind !== 'npc' && x.type && re.test(x.name));
    for (let i = 0; i < n; i++) Object.assign(w.clone(proto.id), more).moveTo(p);
  };
  const rows = (keeps = new Set()) => B.enrich(w.d.ui.inv(p).items, p, w, keeps);
  return { game, p, w, give, rows };
}

test('版本：武俠版從柳溪鎮開始，存檔前綴、貨幣、用語、造型都分開', async () => {
  const { game, p } = await hero();
  assert.equal(p.room().zone, 'liuxi');
  assert.deepEqual([PREFIX, TEXT_PREFIX, COIN, ART], ['fss-gfx-wuxia:', 'fss-mud-wuxia:', '銀兩', 'luopan']);
  assert.doesNotMatch(T('你得到 5 星團幣'), /星團/);
  assert.equal(Object.keys(game.world.state.nations || {}).length, 0, '武俠版沒有電腦國家');
});

test('觸控板：兩指滑動移動、捏合縮放；滑鼠滾輪縮放；同一串滑動不會中途變卦；可以指定', () => {
  const s = new WheelSense();
  assert.deepEqual(s.read({ deltaX: 3, deltaY: 12 }, 0), { kind: 'pan', dx: 3, dy: 12 });
  assert.equal(s.read({ deltaX: 0, deltaY: 120, wheelDeltaY: -120 }, 100).kind, 'pan', '還在同一串滑動');
  assert.equal(s.read({ deltaX: 0, deltaY: 120, wheelDeltaY: -120 }, 1000).kind, 'zoom');
  assert.equal(s.read({ deltaX: 0, deltaY: 3, deltaMode: 1 }, 2000).kind, 'zoom', 'Firefox 滑鼠');
  const pinch = s.read({ deltaY: -10, ctrlKey: true }, 3000);
  assert.ok(pinch.kind === 'zoom' && pinch.factor > 1);
  assert.equal(s.read({ deltaX: 1, deltaY: 9 }, 3050).kind, 'pan', '捏合之後馬上滑動');
  assert.deepEqual(s.read({ deltaX: 0, deltaY: 20, shiftKey: true }, 4000), { kind: 'pan', dx: 20, dy: 0 });
  assert.equal(new WheelSense(() => 'pan').read({ deltaY: 120, wheelDeltaY: -120 }, 0).kind, 'pan');
  assert.equal(new WheelSense(() => 'zoom').read({ deltaX: 2, deltaY: 9 }, 0).kind, 'zoom');
});

test('房名：短的一行、長的兩行，只寫「・」後面', () => {
  assert.deepEqual(splitName('回春堂', 6), ['回春堂']);
  assert.deepEqual(splitName('揚州・古渡口', 6), ['古渡口']);
  assert.deepEqual(splitName('黑風寨聚義廳', 4), ['黑風寨', '聚義廳']);
  assert.deepEqual(splitName('一二三四五六七八九十', 4), ['一二三四', '五六七…']);
});

test('背包：每一種物品都有分類，任務物品自成一類', async () => {
  const { w, p, rows, give } = await hero();
  const names = new Set(B.CATS.map(([k]) => k));
  for (const proto of w.protos.values()) {
    if (proto.kind === 'npc' || !proto.type || proto.type === 'container') continue;
    const it = w.clone(proto.id);
    const cat = B.catOf({ name: it.name, type: it.book ? 'book' : it.type, quest: it.has('quest') }, it);
    assert.ok(names.has(cat), proto.id);
    if (it.has('quest')) assert.equal(cat, 'quest', proto.id);
  }
  give(/^鐵刀$/, 2); give(/^皮甲$/); give(/^金創藥$/, 3); give(/^獸皮$/, 4); give(/^識字課本$/); give(/^雪亭護符$/); give(/^寨主的半枚鐵牌$/);
  const groups = B.groupRows(rows().filter((d) => !d.equipped), 'kind');
  const of = (k) => groups.find((g) => g.cat === k);
  assert.deepEqual([of('weapon').count, of('armor').count, of('trinket').count, of('pill').count, of('stuff').count, of('book').count], [2, 1, 1, 3, 4, 1]);
  assert.ok(of('quest').count >= 1);
  assert.equal(groups.reduce((n, g) => n + g.count, 0), p.inv.filter((o) => !o.equipped).length, '沒有漏掉任何東西');
});

test('全部丟棄：任務物品、身上的、保留的、精良以上都留著；丟下的還在腳邊', async () => {
  const { game, p, rows, give } = await hero();
  give(/^鐵刀$/, 3); give(/^木劍$/); give(/^精鋼劍$/, 1, { quality: 'rare' }); give(/^鐵盔$/); give(/^寨主的半枚鐵牌$/);
  await game.capture(`wear @${p.inv.find((o) => o.name === '鐵盔').uid}`);
  const keep = new Set([B.keepKey(p.inv.find((o) => o.name === '木劍'))]);
  const plan = B.plan(rows(keep), 'drop');
  const room = p.room();
  const worn = p.inv.filter((o) => o.equipped);
  const objs = plan.go.flatMap((d) => B.objectsOf(d, p));
  assert.equal(objs.length, plan.count);
  for (const o of objs) await game.capture(`drop @${o.uid}`);
  assert.ok(objs.every((o) => o.env === room));
  const left = p.inv.map((o) => o.name);
  for (const n of ['木劍', '精鋼劍', '寨主的半枚鐵牌', '鐵盔']) assert.ok(left.includes(n), n);
  assert.ok(!left.includes('鐵刀'));
  assert.ok(worn.every((o) => p.inv.includes(o)));
  assert.deepEqual([...new Set(plan.stay.map((d) => d.why))].sort(), ['任務物品', '已保留', '精良以上'].sort());
  assert.ok(B.plan(rows(keep), 'drop', { fine: true }).go.some((d) => d.name === '精鋼劍'));
  for (const o of objs) await game.capture(`get @${o.uid}`);
  assert.ok(objs.every((o) => p.inv.includes(o)), '全部撿得回來');
});

test('全部賣掉：得到的錢和事先寫的一樣；一次超過 20 件也不會被擋', async () => {
  const { game, p, w, rows } = await hero();
  const protos = [...w.protos.values()].filter((x) => x.kind !== 'npc' && ['weapon', 'armor', 'pill', 'misc'].includes(x.type) && x.value > 5 && !(x.flags || []).includes('quest')).slice(0, 45);
  for (const x of protos) w.clone(x.id).moveTo(p);
  p.moveTo([...w.rooms.values()].find((r) => r.livings().some((l) => l.has?.('pawn'))));
  const before = p.gold;
  const plan = B.plan(rows(), 'sell', { buyer: (it) => !!w.d.service.buyerFor(p, it) });
  assert.ok(plan.count > 30);
  for (const d of plan.go) await game.capture(`sell ${d.key}${d.count > 1 ? ' all' : ''}`);
  assert.equal(p.gold - before, plan.total);
  assert.equal(p.inv.filter((o) => plan.go.some((d) => d.it === o)).length, 0);
});

test('壬申羅盤令預設保留，取消保留才會被批次動作動到', async () => {
  const { w, p, rows } = await hero();
  w.clone('liuxi/whole-token').moveTo(p);
  const find = (k) => rows(k).find((d) => d.it.protoId === 'liuxi/whole-token');
  assert.equal(find(new Set()).keep, true);
  assert.equal(find(new Set([`!${find(new Set()).keepKey}`])).keep, false);
});

test('打包：武俠版是獨立的單一檔案，名稱、圖示、字型都換過；原版不受影響', async () => {
  const [wx, full] = [await buildPage('wuxia'), await buildPage()];
  assert.match(wx, /<title>壬申羅盤令・圖形版<\/title>/);
  assert.match(wx, /<html lang="zh-Hant" class="wuxia">/);
  assert.ok(wx.includes("window.FSS_EDITION = 'wuxia'") && wx.includes('font/woff2;base64,'));
  assert.ok(!/<script[^>]+src=|<link[^>]+rel="stylesheet"/i.test(wx));
  assert.match(full, /<title>星團群俠錄・圖形版<\/title>/);
  assert.ok(!full.includes('window.FSS_EDITION =') && !full.includes('font/woff2'));
  for (const [f, page] of [['wuxia-graphic', wx], ['fss-mud-graphic', full]]) assert.equal(await readFile(new URL(`../dist/${f}.html`, import.meta.url), 'utf8'), page, `${f} 要重新打包`);
});
