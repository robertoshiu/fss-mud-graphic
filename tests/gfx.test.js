// 圖形版外殼的測試：地圖排版、地形判斷、棋子分類、遊戲外殼與單一 HTML 打包。

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { makeWorld } from './helpers.js';
import { layoutRooms, layoutZone, VEC } from '../gfx/layout.js';
import { terrainOf, roomIcon, PALETTE, TERRAIN_NAMES, seeded } from '../gfx/terrain.js';
import { classifyLiving, itemIcon, sealChar } from '../gfx/tokens.js';
import { Game } from '../gfx/game.js';
import { BrowserStorage, PREFIX } from '../gfx/storage.js';
import { markup, esc } from '../gfx/ui.js';
import { buildPage } from '../tools/bundle.mjs';
import { AI_NATIONS, TAX_PER_CLAIM, PROTECT_MIN, claimRooms, claimsOf, guardLevel } from '../gfx/nations.js';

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

test('萬王之王：電腦國家建立、擴張、攻城與稅收', async () => {
  const g = new Game({ seed: 11, stepMs: 0, logger() {} });
  await g.boot();
  await g.create({ id: 'king', name: '開國君', gender: 'male', gift: [20, 20, 20, 20], origin: 'commoner' });
  const w = g.world;
  const R = g.rivals;
  const ais = R.aiNations();
  assert.equal(ais.length, AI_NATIONS.length, '電腦國家沒有建立');
  assert.equal(R.seed(), false, '重複 seed 不該再建國');
  const rooms = claimRooms(w);
  assert.equal(rooms.length, 6);
  for (const n of ais) {
    const mine = claimsOf(w, n.id);
    assert.ok(mine.length >= 1, `${n.name}沒有據點`);
    for (const id of mine) {
      const guard = w.d.nation.guardIn(w.room(id));
      assert.ok(guard, `${n.name}的據點沒有守衛`);
      assert.equal(guard.level, guardLevel(n));
    }
  }
  // 無主據點：電腦國家直接插旗
  const free = rooms.find((r) => !w.state.claims[r.id]);
  const [a, b] = ais;
  let r = R.attack(a, free);
  assert.equal(r.kind, 'expand');
  assert.equal(w.state.claims[free.id], a.id);
  assert.equal(w.d.nation.guardIn(free).claimGuard, a.id);
  // 攻打別國：國庫極多的一方必定攻下
  b.treasury = 200000;
  r = R.attack(b, free);
  assert.equal(r.kind, 'won');
  assert.equal(w.state.claims[free.id], b.id);
  assert.equal(w.d.nation.guardIn(free).claimGuard, b.id, '攻下後應該換上新主人的守衛');
  assert.ok(R.state.log.length >= 2, '國戰紀錄沒有寫入');
  // 稅收：每個據點每分鐘 TAX_PER_CLAIM，電腦國家另有基本收入
  const before = b.treasury;
  const claims = claimsOf(w, b.id).length;
  const war = R.war;
  R.war = () => null; // 只驗稅收，不讓同一次 tick 的國戰改變據點數
  R.tick();
  assert.equal(b.treasury, before + claims * TAX_PER_CLAIM + 15);
  R.war = war;
  R.enabled = false;
  const frozen = b.treasury;
  R.tick();
  assert.equal(b.treasury, frozen, '關掉電腦國家後不該再跑國戰');
});

test('萬王之王：玩家建國占地、保護期、親自守城與失守', async () => {
  const g = new Game({ seed: 12, stepMs: 0, logger() {} });
  await g.boot();
  await g.create({ id: 'guardian', name: '守城人', gender: 'male', gift: [20, 20, 20, 20], origin: 'commoner' });
  const w = g.world;
  const p = g.player;
  const R = g.rivals;
  p.realm = 2;
  p.gold = 20000;
  await g.capture('nation found 星火國');
  assert.ok(p.nation, '建國失敗');
  const mine = w.state.nations[p.nation];
  assert.equal(mine.name, '星火國');
  const room = claimRooms(w).find((r) => !w.state.claims[r.id]);
  R.flip(room, p.nation);
  // 剛占領的據點有保護期，不會被選為國戰目標
  R.tick();
  assert.equal(R.state.protect[room.id], R.state.minute + PROTECT_MIN);
  for (let i = 0; i < 40; i++) {
    const res = R.war();
    if (res) assert.notEqual(res.room, room.id, '保護期內不該被攻打');
    if (w.state.claims[room.id] !== p.nation) break;
  }
  assert.equal(w.state.claims[room.id], p.nation);
  // 玩家就在據點裡：敵軍先鋒殺到眼前
  w.d.move.teleport(p, room);
  const [attacker] = R.aiNations();
  let res = R.attack(attacker, room);
  assert.equal(res.kind, 'raid');
  let raider = room.livings().find((l) => l.raider === attacker.id);
  assert.ok(raider, '沒有出現敵軍先鋒');
  assert.ok(raider.flags.has('aggressive'));
  // 擊倒先鋒：守住據點，國庫拿到戰利品
  const t0 = mine.treasury;
  raider.hp = 0;
  assert.equal(R.resolveRaid(), true);
  assert.equal(w.state.claims[room.id], p.nation);
  assert.equal(mine.treasury, t0 + 500);
  assert.ok(!R.state.raid);
  assert.ok(!room.livings().includes(raider), '倒下的先鋒要移走');
  // 再來一次，這次玩家逃走：據點失守
  res = R.attack(attacker, room);
  assert.equal(res.kind, 'raid');
  w.d.move.teleport(p, w.room('village/clinic'));
  assert.equal(R.resolveRaid(), true);
  assert.equal(w.state.claims[room.id], attacker.id, '玩家離開後據點應該被奪走');
  assert.ok(!room.livings().some((l) => l.raider), '先鋒沒有移走');
  assert.equal(w.d.nation.guardIn(room).claimGuard, attacker.id);
});

test('危險區域：自動走路繞開、繞不開先問、確認後才走進去', async () => {
  const g = new Game({ seed: 13, stepMs: 0, logger() {} });
  await g.boot();
  await g.create({ id: 'scout', name: '探路客', gender: 'male', gift: [20, 20, 20, 20], origin: 'commoner' });
  const w = g.world;
  const p = g.player;
  const S = w.d.service;
  const deadly = (id) => S.dangerFor(p, id) === 'deadly';
  // 繞得開：路上不會有致命的房間
  const safe = g.planWalk('capital/plaza');
  assert.ok(safe.path?.length > 3);
  assert.deepEqual(safe.danger, []);
  let cur = p.room().id;
  for (const d of safe.path) {
    cur = w.room(cur).exits[d];
    assert.ok(!deadly(cur), `${cur} 是危險區域，應該繞開`);
  }
  // 繞不開：先發出 danger 事件，不動
  const asked = [];
  g.on('danger', (d) => asked.push(d));
  const far = g.planWalk('wilds/watchtower');
  assert.ok(far.danger.length > 0, '哨塔的路上應該有危險區域');
  assert.equal(await g.walkTo('wilds/watchtower'), false);
  assert.equal(asked.length, 1);
  assert.ok(asked[0].worst >= asked[0].power + 15);
  assert.equal(p.room().id, 'village/clinic', '沒確認之前不該出發');
  // 站在危險區域門口：沒確認不進去；確認後走得進去
  const door = [...w.rooms.values()].find((r) => !deadly(r.id) && Object.values(r.exits).includes('wilds/battlefield'));
  w.d.move.teleport(p, door);
  assert.equal(await g.walkTo('wilds/battlefield'), false);
  assert.equal(asked.length, 2);
  assert.deepEqual(asked[1].rooms, ['wilds/battlefield']);
  assert.equal(p.room(), door);
  assert.equal(await g.walkTo('wilds/battlefield', { confirmed: true }), true);
  assert.equal(p.room().id, 'wilds/battlefield');
});

test('休息、打工與賣給商店：用圖形版送出的指令都能完成', async () => {
  const g = new Game({ seed: 14, stepMs: 0, logger() {} });
  await g.boot();
  await g.create({ id: 'worker', name: '打工仔', gender: 'female', gift: [20, 20, 20, 20], origin: 'commoner' });
  const w = g.world;
  const p = g.player;
  const S = w.d.service;
  assert.ok(S.canRestHere(p.room()), '診所應該能休息');
  assert.equal(S.restCost(p), 0, '新手休息免費');
  p.hp = 1;
  await g.capture('rest');
  assert.equal(p.hp, p.maxHp);
  const job = S.nearest(p, 'work');
  assert.ok(job, '附近要有打工的地方');
  assert.ok(await g.walkTo(job.room.id));
  const gold = p.gold;
  await g.capture('work');
  assert.ok(p.gold > gold, '打工沒有賺到錢');
  p.busy = 0; // 打工後會忙一下（遊戲裡隔一個心跳就好）
  // 武器鋪收武器、不收食物
  const sword = w.clone('common/iron-sword');
  sword.moveTo(p);
  const bread = w.clone('common/bread');
  bread.moveTo(p);
  assert.ok(await g.walkTo('capital/smithy'));
  const before = p.gold;
  await g.capture(`sell @${sword.uid}`);
  assert.ok(!p.inv.includes(sword), '武器鋪應該收下鐵劍');
  assert.equal(p.gold, before + Math.floor(sword.value * 0.4));
  await g.capture(`sell @${bread.uid}`);
  assert.ok(p.inv.includes(bread), '武器鋪不該收麵包');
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

test('存檔鏡像與文字版讀取：圖形版進度複製到 fss-mud:p:<代號>V，每次都能重新讀取文字版存檔', async () => {
  const store = new Map();
  const fake = {
    get length() { return store.size; },
    key(i) { return [...store.keys()][i] ?? null; },
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
  };
  const prev = globalThis.localStorage;
  globalThis.localStorage = fake;
  try {
    const st = new BrowserStorage();
    assert.equal(st.persistent, true);
    await st.savePlayer('walker', { id: 'walker', name: '行路客', exp: 123, realm: 1 });
    assert.equal(JSON.parse(fake.getItem(`${PREFIX}p:walker`)).name, '行路客');
    const mirror = JSON.parse(fake.getItem('fss-mud:p:walkerV'));
    assert.equal(mirror.id, 'walkerV', '鏡像存檔的帳戶名稱要在代號後加大寫 V');
    assert.equal(mirror.name, '行路客');
    assert.equal(mirror.exp, 123);
    assert.ok(!st.listTextPlayers().some((x) => x.id === 'walkerV'), '鏡像存檔不列為可選的文字版角色');

    // 文字版角色即使圖形版已有同代號，也能重新讀取最新進度（覆蓋圖形版同名存檔）。
    fake.setItem('fss-mud:p:oldhero', JSON.stringify({ id: 'oldhero', name: '文字俠', exp: 999, realm: 2, family: 'shaolin' }));
    assert.ok(st.listTextPlayers().some((x) => x.id === 'oldhero'));
    await st.savePlayer('oldhero', { id: 'oldhero', name: '圖形俠', exp: 1 });
    assert.equal(JSON.parse(fake.getItem(`${PREFIX}p:oldhero`)).name, '圖形俠');
    assert.equal(st.importTextSave('oldhero', { overwrite: true }).name, '文字俠');
    assert.equal(JSON.parse(fake.getItem(`${PREFIX}p:oldhero`)).name, '文字俠', '讀取文字版存檔要覆蓋圖形版同名角色');
    fake.setItem('fss-mud:p:oldhero', JSON.stringify({ id: 'oldhero', name: '文字俠二', exp: 1000, realm: 3 }));
    st.importTextSave('oldhero');
    assert.equal(JSON.parse(st.exportPlayer('oldhero')).name, '文字俠二');

    // 圖形版存檔另寫一份文字版格式，但不改動原本的文字版角色。
    await st.savePlayer('oldhero', { id: 'oldhero', name: '圖形俠二', exp: 2 });
    assert.equal(JSON.parse(fake.getItem('fss-mud:p:oldhero')).name, '文字俠二');
    assert.equal(JSON.parse(fake.getItem('fss-mud:p:oldheroV')).name, '圖形俠二');
    assert.throws(() => st.importTextSave('walkerV'), /小寫英文字母/);
    assert.throws(() => st.importTextSave('nobody'), /找不到/);
  } finally {
    if (prev === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prev;
  }
});

test('訊息標記：色碼轉成 span、可點的指令變成連結、HTML 被跳脫', () => {
  const html = markup('{HIR}危險{NOR} <b>');
  assert.match(html, /<span class="c-HIR">危險<\/span>/);
  assert.ok(html.includes('&lt;b&gt;'));
  assert.equal(esc('"&'), '&quot;&amp;');
});

test('介面優化：Modal 重繪保留捲動、標題 resize 單一監聽、游標中心縮放與地圖裁切、手機保留戰報與狀態條', async () => {
  const ui = await readFile(new URL('../gfx/ui.js', import.meta.url), 'utf8');
  const title = await readFile(new URL('../gfx/title.js', import.meta.url), 'utf8');
  const map = await readFile(new URL('../gfx/mapview.js', import.meta.url), 'utf8');
  const css = await readFile(new URL('../gfx/style.css', import.meta.url), 'utf8');
  // Modal：同視窗重繪時記錄並還原捲動位置，且 flex 內容可真正捲動。
  assert.match(ui, /const keepScroll = !this\.modal\.hidden && this\.modalKind === kind;/);
  assert.match(ui, /this\.modalBody\.scrollTop = scrollTop/);
  assert.match(ui, /mapHover\(h, x, y\)/);
  assert.match(ui, /qguide-cmd/);
  assert.match(ui, /openSects\(\) \{/);
  assert.match(ui, /levelOf\(p = this\.p\)/);
  assert.match(ui, /fanrenStageOf\(this\.levelOf\(p\)\)/);
  assert.match(css, /\.modal-body \{ overflow-y: auto; min-height: 0;/);
  assert.match(css, /max-height: calc\(100dvh - 32px\)/);
  // 標題星空：resize 只在建構時綁一次，不再每次登出重啟動畫時重複綁定。
  assert.match(title, /this\.onWindowResize = \(\) => this\.skyResize\?\.\(\);/);
  assert.match(title, /window\.addEventListener\('resize', this\.onWindowResize\)/);
  assert.doesNotMatch(title, /window\.addEventListener\('resize', resize\)/);
  // 地圖：以游標為中心縮放、視口裁切、狀態角標改用 SVG、房間任務標記。
  assert.match(map, /setZoom\(z, sx = this\.W \/ 2, sy = this\.H \/ 2\)/);
  assert.match(map, /const inView = \(id\) =>/);
  assert.match(map, /this\.drawIcon\(ctx, 'swords'/);
  assert.match(map, /this\.drawIcon\(ctx, 'ghost'/);
  assert.match(map, /snap\?\.mark/);
  // 行動版：戰報保留、機甲與低食物／飲水條不被藏掉。
  assert.match(css, /\.bt-log \{ display: block; min-height: 0;/);
  assert.match(css, /\.hud-bars \.bar\[data-k="mech"\]:not\(\[hidden\]\), \.hud-bars \.bar\.sm\.low/);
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
