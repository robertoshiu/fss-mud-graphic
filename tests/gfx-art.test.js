// 插畫欄位：欄位對應、擺放、插畫包、繪圖說明、網站清單。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

globalThis.FSS_EDITION = 'wuxia';
const { artFor, coverRect, KEY_OK, readPack, slotKeys, standRect } = await import('../gfx/stage/gallery.js');
const { colorName, fixedSlots } = await import('../gfx/stage/brief.js');
const { CAST } = await import('../gfx/stage/cast.js');
const { copyArt } = await import('../tools/bundle.mjs');
const { briefText, unpack } = await import('../tools/art.mjs');
const { makeWorld } = await import('./helpers.js');

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const pack = (items) => JSON.stringify({ kind: 'fss-art', v: 1, items });
const temp = () => fs.mkdtemp(path.join(os.tmpdir(), 'fss-art-'));

test('欄位：主角分男女與第五境，其他人用名字；沒放圖時一律照舊', () => {
  assert.deepEqual(slotKeys({ kind: 'player', female: false, realm: 0 }), ['主角男']);
  assert.deepEqual(slotKeys({ kind: 'player', female: true, realm: 6 }), ['主角女-5', '主角女']);
  assert.deepEqual(slotKeys({ kind: 'npc', name: '{HIR}小龍女{NOR}' }), ['小龍女']);
  assert.equal(artFor({ kind: 'npc', name: '小龍女' }), null);
});

test('擺放：滿版圖蓋滿不留邊，臉盡量落在指定位置；去背圖的臉對準', () => {
  for (const [w, h] of [[1920, 1080], [800, 1400], [1000, 1000], [3000, 700]]) for (const [fw, fh] of [[1440, 900], [390, 844], [560, 291]]) for (const fx of [0.1, 0.5, 0.9]) {
    const art = { w, h, fx, fy: 0.25, face: 0.12 }, q = coverRect(art, fw, fh, { tx: 0.7, ty: 0.3 });
    assert.ok(q.x <= 0.01 && q.y <= 0.01 && q.x + q.w >= fw - 0.01 && q.y + q.h >= fh - 0.01, `${w}x${h} → ${fw}x${fh} 有空隙`);
    assert.ok(Math.abs(q.w / q.h - w / h) < 1e-6, '沒有變形');
    const s = standRect(art, fw, fh, { tx: 0.6, ty: 0.36, big: 0.25 });
    assert.ok(Math.abs(s.x + fx * s.w - 0.6 * fw) < 1e-6 && Math.abs(s.h * art.face - 0.25 * fh) < 1e-6);
  }
});

test('插畫包：只收圖片，名稱不能藏路徑；數值收進範圍', () => {
  const got = readPack(pack({ 小龍女: { fx: 9, fy: -1, face: 0.2, credit: 'x'.repeat(99), data: `data:image/png;base64,${PNG}` }, '../../evil': { data: `data:image/png;base64,${PNG}` }, 網頁: { data: 'data:text/html;base64,PGI+' }, 腳本: { data: 'data:image/svg+xml;base64,PHN2Zz4=' } }));
  assert.deepEqual(got.map((x) => x.key), ['小龍女']);
  assert.deepEqual([got[0].meta.fx, got[0].meta.fy, got[0].meta.credit.length], [1, 0, 60]);
  for (const bad of ['', '{}', '[]', 'null', pack({}), pack({ 甲: { data: 'x' } })]) assert.throws(() => readPack(bad), /插畫包/);
  assert.ok(!KEY_OK.test('a/b') && !KEY_OK.test('..') && KEY_OK.test('主角男-5'));
});

test('繪圖說明：標題、主角與每位要角都有，內容取自遊戲裡的描述', async () => {
  const w = makeWorld({ edition: 'wuxia' }), slots = fixedSlots((id) => w.protos.get(id));
  assert.equal(slots.length, 6 + Object.keys(CAST).length);
  assert.equal(new Set(slots.map((s) => s.key)).size, slots.length, '欄位名稱不重複');
  for (const s of slots) { assert.match(s.key, KEY_OK); assert.ok(s.brief.length > 120, s.key); assert.doesNotMatch(s.brief, /undefined|NaN|\{[A-Z]{3}\}/, s.key); }
  const yang = slots.find((s) => s.key === '楊過').brief;
  assert.match(yang, /獨臂/); assert.match(yang, /玄鐵重劍/);
  assert.equal(colorName('#ffffff'), '白'); assert.match(colorName('#b8402c'), /紅/); assert.match(colorName('#2f6fa3'), /藍/);
  assert.equal(await fs.readFile(new URL('../art/繪圖說明.md', import.meta.url), 'utf8'), await briefText(), '請執行 node tools/art.mjs brief');
});

test('網站：插畫包拆進資料夾，再產生網站清單；沒有圖也有空清單', async () => {
  const a = await temp(), b = await temp(), file = path.join(a, 'p.json');
  await fs.writeFile(path.join(a, '小龍女.jpg'), 'old');
  await fs.writeFile(file, pack({ 小龍女: { fx: 0.6, fy: 0.2, face: 0.1, credit: '某畫師', data: `data:image/png;base64,${PNG}` } }));
  assert.deepEqual(await unpack(file, a), ['小龍女']);
  assert.equal(await copyArt(a, path.join(b, 'art')), 1);
  const j = JSON.parse(await fs.readFile(path.join(b, 'art/art.json'), 'utf8'));
  assert.deepEqual(j.items.小龍女, { file: '小龍女.png', fx: 0.6, fy: 0.2, face: 0.1, credit: '某畫師' });
  assert.equal(await copyArt(path.join(a, '沒有這個'), path.join(b, 'none')), 0);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(b, 'none/art.json'), 'utf8')).items, {});
  await Promise.all([a, b].map((d) => fs.rm(d, { recursive: true, force: true })));
});
