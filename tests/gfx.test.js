// 圖形版外殼的測試：地圖排版、地形判斷、棋子分類、遊戲外殼與單一 HTML 打包。

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWorld } from './helpers.js';
import { layoutRooms, layoutZone, VEC } from '../gfx/layout.js';
import { terrainOf, roomIcon, PALETTE, TERRAIN_NAMES, seeded } from '../gfx/terrain.js';
import { classifyLiving, itemIcon, sealChar } from '../gfx/tokens.js';
import { Game } from '../gfx/game.js';
import { BrowserStorage, PREFIX } from '../gfx/storage.js';
import { markup, esc } from '../gfx/ui.js';
import { buildPage } from '../tools/bundle.mjs';

test('地圖排版：每個區域的房間都有不重疊的格子，出口方向大致正確', () => {
  const w = makeWorld();
  let total = 0;
  for (const [zoneId, zone] of w.zones) {
    const lay = layoutZone(w, zoneId);
    assert.equal(lay.pos.size, zone.rooms.length, `${zoneId} 有房間沒排到`);
    const cells = new Set();
    for (const [id, p] of lay.pos) {
      const key = `${p.x},${p.y}`;
      assert.ok(!cells.has(key), `${zoneId} 的 ${id} 和別的房間疊在一起`);
      cells.add(key);
    }
    total += lay.pos.size;
    for (const e of lay.edges) {
      assert.ok(lay.pos.has(e.from) && lay.pos.has(e.to));
      assert.ok(['flat', 'bend', 'vertical'].includes(e.kind));
    }
    for (const o of lay.outs) assert.notEqual(o.zone, zoneId, '跨區出口指回自己的區域');
  }
  assert.equal(total, w.rooms.size, '有房間不屬於任何區域');
});

test('地圖排版：方向向量放對位置', () => {
  const mk = (id, exits) => ({ id, exits });
  const rooms = [mk('a', { east: 'b', north: 'c' }), mk('b', { west: 'a' }), mk('c', { south: 'a' })];
  const lay = layoutRooms(rooms);
  const a = lay.pos.get('a');
  const b = lay.pos.get('b');
  const c = lay.pos.get('c');
  assert.deepEqual([b.x - a.x, b.y - a.y], VEC.east);
  assert.deepEqual([c.x - a.x, c.y - a.y], VEC.north);
  assert.equal(lay.edges.length, 2, '雙向出口只畫一條路');
});

test('地形與圖示：每個房間都有已知地形，重要設施有圖示', () => {
  const w = makeWorld();
  for (const r of w.rooms.values()) {
    const t = terrainOf(r);
    assert.ok(PALETTE[t], `${r.id} 的地形 ${t} 沒有配色`);
    assert.ok(TERRAIN_NAMES[t], `${r.id} 的地形 ${t} 沒有名稱`);
  }
  assert.equal(terrainOf(w.room('village/clinic')), 'interior');
  assert.ok(roomIcon(w.room('capital/fatima-workshop'), w), '工坊沒有圖示');
  const a = seeded('x');
  const b = seeded('x');
  assert.equal(a(), b(), '同一個種子要畫出同一張圖');
});

test('棋子：玩家、法蒂瑪、商人、師父分類正確', async () => {
  const g = new Game({ seed: 3, stepMs: 0, logger() {} });
  await g.boot();
  await g.create({ id: 'tok', name: '棋子俠', gender: 'female', gift: [20, 20, 20, 20], origin: 'commoner' });
  const p = g.player;
  const self = classifyLiving(p, p, g.world);
  assert.equal(self.role, 'self');
  assert.equal(self.kind, 'player');
  await g.walkTo('capital/plaza');
  const seen = new Set();
  for (const r of g.world.rooms.values()) {
    for (const l of r.livings()) {
      if (l === p) continue;
      const info = classifyLiving(l, p, g.world);
      assert.ok(info.glyph && info.ring, `${l.name} 沒有棋子字或外圈色`);
      seen.add(info.role);
    }
  }
  for (const role of ['merchant', 'master', 'npc']) assert.ok(seen.has(role), `世界裡找不到 ${role} 類的人物`);
  assert.equal(sealChar('星團'), '星');
  for (const it of p.inv) assert.ok(itemIcon(it), `${it.name} 沒有圖示`);
  const icon = (id) => itemIcon(g.world.protos.get(id));
  assert.equal(icon('common/iron-sword'), '🗡️');
  for (const [id, proto] of g.world.protos) {
    if (proto.type !== 'weapon') continue;
    const sk = proto.weapon?.skill;
    if (sk === 'blade') assert.equal(icon(id), '🔪', `${proto.name} 應該是刀`);
    if (sk === 'whip') assert.equal(icon(id), '🪢', `${proto.name} 應該是鞭`);
  }
});

test('面板資料：背包品質、強化與倉庫指令用 @uid 指向', async () => {
  const g = new Game({ seed: 9, stepMs: 0, logger() {} });
  await g.boot();
  await g.create({ id: 'gear', name: '裝備俠', gender: 'male', gift: [20, 20, 20, 20], origin: 'commoner' });
  const w = g.world;
  const p = g.player;
  const I = w.d.items;
  const sword = w.clone('common/iron-sword');
  I.applyQuality(sword, 'rare');
  I.rename(sword);
  sword.moveTo(p);
  p.gold = 10000;
  await g.walkTo('capital/smithy');
  let d = w.d.ui.inv(p).items.find((x) => x.key === `@${sword.uid}`);
  assert.equal(d.quality, 'rare');
  assert.ok(d.actions.includes('enhance'), '鐵匠鋪裡應該能強化');
  await g.capture(`enhance @${sword.uid}`);
  assert.equal(sword.plus, 1, '+1 強化必定成功');
  await g.walkTo('capital/bank');
  d = w.d.ui.inv(p).items.find((x) => x.key === `@${sword.uid}`);
  assert.ok(d.actions.includes('store'));
  await g.capture(`store @${sword.uid}`);
  assert.equal(p.storage.length, 1);
  const st = w.d.ui.inv(p).storage;
  await g.capture(`retrieve ${st[0].key}`);
  assert.equal(p.storage.length, 0);
  assert.ok(p.inv.some((o) => o.plus === 1 && o.quality === 'rare'), '取回的劍要保留品質與強化');
});

test('遊戲外殼：建角、自動走路、擷取指令輸出、存檔前綴', async () => {
  const storage = new BrowserStorage();
  const g = new Game({ seed: 5, stepMs: 0, storage, logger() {} });
  await g.boot();
  const texts = [];
  g.on('text', (t) => texts.push(t));
  await g.create({ id: 'walker', name: '行路客', gender: 'male', gift: [20, 20, 20, 20], origin: 'commoner' });
  assert.equal(g.player.room().id, 'village/clinic');
  assert.ok(g.visited.has('village/clinic'));
  assert.ok(await g.walkTo('capital/plaza'), '走不到首都廣場');
  assert.equal(g.player.room().id, 'capital/plaza');
  assert.ok(g.visited.size > 3, '沿途房間沒有記為去過');
  const q = await g.capture('score');
  assert.match(q, /行路客/);
  await assert.rejects(() => g.create({ id: 'x', name: '名', gender: 'male', gift: [1, 1, 1, 1], origin: 'commoner' }));
  await g.world.saveAll();
  const ids = storage.listPlayers(PREFIX).map((c) => c.id);
  assert.ok(ids.includes('walker'), '存檔沒有出現在角色清單');
});

test('訊息標記：色碼轉成 span、可點的指令變成連結、HTML 被跳脫', () => {
  const html = markup('{HIR}危險{NOR} <b>');
  assert.match(html, /<span class="c-HIR">危險<\/span>/);
  assert.ok(html.includes('&lt;b&gt;'));
  assert.equal(esc('"&'), '&quot;&amp;');
});

test('單一 HTML：樣式、圖示、程式全部內嵌，沒有外部檔案', async () => {
  const page = await buildPage();
  assert.ok(page.startsWith('<!DOCTYPE html>'));
  assert.ok(!/<script[^>]+src=/i.test(page), '還有外部 script');
  assert.ok(!/<link[^>]+rel="stylesheet"/i.test(page), '還有外部樣式表');
  assert.ok(!/href="(?!data:|#)[^"]+\.(css|svg|js)"/i.test(page), '還有外部資源連結');
  assert.ok(!/\bimport\s*\{[^}]*\}\s*from\s*['"]/.test(page), '還有沒轉換的 import');
  assert.match(page, /星團群俠錄/);
  assert.ok(page.length > 300000);
});
