// 武俠版場景舞台：地貌對應、出招收集、情境指令。每個測試檔是獨立行程，所以可以先設定版本再載入。
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.FSS_EDITION = 'wuxia';
const { Game } = await import('../gfx/game.js');
const { MemoryStorage } = await import('../core/storage-memory.js');
const D = await import('../gfx/stage/data.js');
const { BIOMES, FEATURES } = await import('../gfx/stage/biomes.js');
await import('../gfx/stage/indoor.js');
const { speciesOf } = await import('../gfx/stage/creatures.js');
const { suggestions, nextStep } = await import('../gfx/suggest.js');
const { zhDirs } = await import('../gfx/jianghu.js');
const { buildPage } = await import('../tools/bundle.mjs');

async function hero(seed = 7) {
  const game = new Game({ storage: new MemoryStorage({ passwordless: true }), seed, stepMs: 0, logger() {} });
  await game.create({ id: 'tester', name: '柳無名', gender: 'male', gift: [20, 20, 20, 20], origin: 'commoner' });
  const p = game.player;
  const w = game.world;
  const go = (id) => p.moveTo(w.room(id));
  return { game, p, w, go };
}

test('場景：每一間房都對得到畫得出來的地貌與地標', async () => {
  const { w } = await hero();
  let indoor = 0;
  for (const room of w.rooms.values()) {
    const s = D.sceneData(room, w.zones.get(room.zone));
    assert.ok(BIOMES[s.biome], `${room.id}：沒有 ${s.biome} 這種地貌`);
    if (s.feature) assert.ok(FEATURES[s.feature], `${room.id}：沒有 ${s.feature} 這個地標`);
    if (s.biome === 'indoor') indoor++;
  }
  assert.ok(indoor > 50);
  const at = (id) => D.sceneData(w.room(id), w.zones.get(w.room(id).zone));
  assert.equal(at('liuxi/clinic').biome, 'indoor');
  assert.equal(at('liuxi/clinic').plaque, '回春堂');
  assert.equal(at('liuxi/kiln').biome, 'cave');
  assert.equal(at('liuxi/square').feature, 'willow');
});

test('生物：雞、鹿、貓依名字畫，不再一律畫成狼', () => {
  const of = (name) => speciesOf({ name, shape: D.shapeOf({ name, gender: 'none', has: (f) => f === 'animal' }) });
  assert.equal(of('花母雞'), 'hen');
  assert.equal(of('島上野鹿'), 'deer');
  assert.equal(of('黃斑山貓'), 'cat');
  assert.equal(of('後山野豬'), 'boar');
});

test('出招收集：有開打、出招、收場；而且不改變戰鬥結果', async () => {
  const run = async (watch) => {
    const { game, p, w, go } = await hero(99);
    const feed = watch ? new D.FightFeed(w, () => game.player) : null;
    go('liuxi/east-road');
    await game.send('kill boar', { echo: false });
    const packets = [];
    for (let i = 0; i < 400 && p.isFighting(); i++) {
      w.pulse();
      const x = feed?.flush();
      if (x) packets.push(x);
    }
    const tail = feed?.flush();
    if (tail) packets.push(tail);
    return { hp: p.hp, exp: p.exp, foes: p.room().livings().filter((l) => l !== p).map((l) => l.hp), packets };
  };
  const plain = await run(false);
  const watched = await run(true);
  assert.deepEqual([watched.hp, watched.exp, watched.foes], [plain.hp, plain.exp, plain.foes]);
  const events = watched.packets.flatMap((x) => x.events);
  assert.equal(events[0].t, 'start');
  assert.equal(events.at(-1).t, 'end');
  const mine = events.filter((e) => e.t === 'attack' && e.from === 'me');
  assert.ok(mine.length, '自己有出招');
  assert.ok(mine.every((e) => ['hit', 'dodge', 'parry'].includes(e.result) && e.left >= 0 && e.left <= 100 && e.cat));
  assert.ok(events.some((e) => e.t === 'down' && e.dead), '野豬倒下');
  assert.equal(new Set(watched.packets.map((x) => x.fightId)).size, 1);
  assert.deepEqual(watched.packets.map((x) => x.seq), watched.packets.map((_, i) => i));
});

test('情境指令：依房間與任務列出可以做的事', async () => {
  const { w, p, go } = await hero();
  const labels = () => suggestions(w, p).map((c) => c.label).join('｜');
  assert.match(labels(), /向孫大夫買賣/);
  go('liuxi/square');
  const quest = suggestions(w, p).find((c) => c.tone === 'quest');
  assert.match(quest.label, /劫鏢/);
  assert.match(quest.cmd, /^ask @\d+ about 劫鏢$/);
  go('liuxi/field');
  assert.match(labels(), /挑戰花母雞/);
  assert.match(labels(), /打工賺錢/);
  p.hp = 10;
  p.neili = 100;
  assert.equal(suggestions(w, p)[0].cmd, 'exert recover');
  assert.equal(nextStep(w, p).cmd, 'travel quest');
});

test('訊息區的出口連結換成中文方向', () => {
  assert.equal(zhDirs('{LINK=north|dir}north{/LINK}、{LINK=rest|dir}rest{/LINK}'), '{LINK=north|dir}北{/LINK}、{LINK=rest|dir}rest{/LINK}');
});

test('打包：舞台樣式只進武俠版', async () => {
  const [wx, full] = [await buildPage('wuxia'), await buildPage()];
  assert.match(wx, /\.wuxia \.gfx-stage \{/);
  assert.doesNotMatch(full, /\.wuxia \.gfx-stage \{/);
  assert.doesNotMatch(wx, /href="wuxia\.css"/);
  assert.doesNotMatch(full, /href="wuxia\.css"/);
});

// 假的畫布：什麼都不畫，但色值算壞（NaN、undefined）就當場丟出錯誤
function fakeCanvas() {
  const bad = (v) => { if (typeof v === 'string' && /NaN|undefined/.test(v)) throw new Error(`壞掉的色值：${v}`); };
  const gradient = { addColorStop: (_, c) => bad(c) };
  const state = {};
  const ctx = new Proxy(state, {
    get(t, k) {
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => gradient;
      if (k === 'createPattern') return () => ({});
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      return k in t ? t[k] : () => {};
    },
    set(t, k, v) {
      if (k === 'fillStyle' || k === 'strokeStyle') bad(v);
      t[k] = v;
      return true;
    },
  });
  return { width: 0, height: 0, getContext: () => ctx };
}

test('場景：武俠版每一間房、每個時段都畫得出來', async () => {
  globalThis.document = { createElement: fakeCanvas };
  const { paintLandscape } = await import('../gfx/stage/landscape.js');
  const { setInterior } = await import('../gfx/stage/indoor.js');
  const { w } = await hero();
  const skies = [{ shichen: 0, night: true, weather: 'clear' }, { shichen: 6, night: false, weather: 'rain' }];
  const done = new Set();
  for (const room of w.rooms.values()) {
    const scene = D.sceneData(room, w.zones.get(room.zone));
    const key = [scene.biome, scene.feature, scene.prop, scene.tone, scene.qi].join();
    if (done.has(key)) continue;
    done.add(key);
    setInterior(scene);
    for (const sky of skies) assert.doesNotThrow(() => paintLandscape({ w: 600, h: 260, dpr: 1, scene, sky }), `${room.id}（${key}）`);
  }
  assert.ok(done.size > 25, `畫過 ${done.size} 種組合`);
  delete globalThis.document;
});
