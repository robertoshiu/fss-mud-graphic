// 選角：要角造型、從描述讀長相、門派衣飾、九境羅盤，以及圖文相符的場景。
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.FSS_EDITION = 'wuxia';
const { makeWorld } = await import('./helpers.js');
const D = await import('../gfx/stage/data.js');
const { BUILD, CAST, SECT, sectOf, STYLE, traitsOf } = await import('../gfx/stage/cast.js');
const { outfitOf, topOfOutfit } = await import('../gfx/stage/wardrobe.js');
const { BACK, HEADS, HOLDS, WAISTS } = await import('../gfx/stage/regalia.js');
const { drawFigure, figureColors, POSES } = await import('../gfx/stage/figures.js');
const { skyPalette } = await import('../gfx/stage/palette.js');
const { mold, sculptReady } = await import('../gfx/stage/sculpt/figure.js');
const { paintFace, visage } = await import('../gfx/stage/sculpt/faceart.js');
const { Clay, STRIDE } = await import('../gfx/stage/sculpt/mesh.js');
const { moodOf, MOODS, stanceOf, STANCES, themeOf } = await import('../gfx/stage/splash.js');
const { GUARD, MOVES, poseAt } = await import('../gfx/stage/moves.js');

const w = makeWorld({ edition: 'wuxia' });
const idle = { targets: [] };
const people = [...w.protos.values()].filter((p) => p.kind === 'npc').map((p) => w.clone(p.id)).filter((l) => D.shapeOf(l) === 'human').map((l) => D.actorData(w, idle, l));
const byName = (n) => people.find((a) => a.name === n);
const outline = (o) => [o.role === 'child', o.build, o.hat, o.beard, !!o.armor, !!o.cape, !!o.horn, !!o.ribbon, !!o.short, o.back, o.hold, !!o.fur, !!o.collar, o.mask, !!o.onearm, !!o.longHair, o.cut, o.guard, !!o.mantle, !!o.kasaya].join('|');

test('要角：名冊裡的人都在江湖中，而且沒有兩位同一個輪廓', () => {
  const ids = Object.keys(CAST);
  assert.ok(ids.length >= 50, `要角 ${ids.length} 位`);
  const seen = new Map();
  for (const id of ids) {
    const a = people.find((x) => x.cast === id);
    assert.ok(a, `${id} 不在遊戲裡`);
    const k = outline(outfitOf(a));
    assert.ok(!seen.has(k), `${a.name} 與 ${seen.get(k)} 的輪廓相同`);
    seen.set(k, a.name);
  }
});

test('選角：用到的體型、頭飾、道具都有畫法', () => {
  const hats = new Set(['bald', 'bamboo', 'helmet', 'cap', 'official', 'crown', 'pins', 'buns', 'scarf', 'band', 'knot', 'none', ...Object.keys(HEADS)]);
  for (const o of [...people.map(outfitOf), ...Object.values(SECT)]) {
    if (o.build) assert.ok(BUILD[o.build], `體型 ${o.build}`);
    if (o.hat) assert.ok(hats.has(o.hat), `頭飾 ${o.hat}`);
    if (o.back) assert.ok(BACK[o.back], `背上 ${o.back}`);
    if (o.waist) assert.ok(WAISTS[o.waist], `腰間 ${o.waist}`);
    if (o.hold) assert.ok(HOLDS[o.hold], `手持 ${o.hold}`);
  }
});

test('路人：輪廓夠多，不會滿街同一個人', () => {
  const groups = new Map();
  for (const a of people) { const k = outline(outfitOf(a)); groups.set(k, (groups.get(k) || 0) + 1); }
  const top = [...groups.values()].sort((a, b) => b - a);
  assert.ok(groups.size > 300, `輪廓 ${groups.size} 種`);
  assert.ok(top[0] < people.length * 0.05, `最大的一組 ${top[0]} 人`);
});

test('長相照著描述：體型、鬚髮、衣色、手上的東西；說別人的句子不算', () => {
  const t = traitsOf('身材魁梧的老者，滿頭白髮、長鬚垂胸，一身青布長衫，手搖羽扇，背負長劍。');
  assert.deepEqual([t.build, t.white, t.beard, t.hold, t.back], ['big', true, 3, 'featherfan', 'sword']);
  assert.ok(t.silk);
  assert.equal(traitsOf('十七八歲的少年，師父的白鬚垂到胸前。').beard, undefined);
  assert.equal(traitsOf('').build, undefined);
  assert.notEqual(outfitOf(byName('李尋歡')).hat, 'helmet'); // 兵器譜不是兵
  assert.equal(outfitOf(byName('一頁書')).role, 'monk');
  assert.equal(outfitOf(byName('小沙彌')).beard, 0);
});

test('門派：資料有掛的與頭銜寫得出來的都認得', () => {
  assert.equal(sectOf('shaolin', ''), 'shaolin');
  assert.equal(sectOf(null, '武當派弟子'), 'wudang');
  assert.equal(sectOf(null, '衡山派弟子'), 'hengshan');
  assert.equal(sectOf(null, '恆山派弟子'), 'hengshan2');
  assert.equal(sectOf(null, '賣糖葫蘆的'), null);
});

test('九境：主角每破一境，羅盤多一圈、輪廓更高', () => {
  const fits = Array.from({ length: 9 }, (_, realm) => outfitOf({ name: '柳無名', kind: 'player', tier: Math.min(4, realm), realm }));
  fits.forEach((f, realm) => assert.equal(f.realm, realm));
  // 前三境羅盤還在冠帽的高度以內，之後一圈圈高過頭頂
  const tops = fits.map(topOfOutfit);
  for (let i = 4; i < 9; i++) assert.ok(tops[i] > tops[i - 1], `第 ${i} 境沒有變化`);
  assert.equal(D.playerData(w, Object.assign(w.clone('liuxi/kid'), { realm: 7 })).realm, 7);
});

test('人物：每個人的站姿、出招、受擊都畫得出來', () => {
  const bad = (v) => { if (typeof v === 'string' && /NaN|undefined/.test(v)) throw new Error(`壞掉的色值：${v}`); };
  const ctx = new Proxy({ globalAlpha: 1 }, {
    get: (t, k) => (/Gradient$/.test(String(k)) ? () => ({ addColorStop: (_, c) => bad(c) }) : k in t ? t[k] : (...n) => { if (n.some((v) => typeof v === 'number' && !Number.isFinite(v))) throw new Error(`${String(k)} 的座標壞了`); }),
    set: (t, k, v) => { if (/Style$/.test(String(k))) bad(v); t[k] = v; return true; },
  });
  const colors = figureColors(skyPalette({ shichen: 0, night: true, weather: 'clear' }, {}), '#8fa8b0', { hostile: true });
  const hero = Array.from({ length: 9 }, (_, realm) => ({ name: '柳無名', shape: 'human', kind: 'player', tier: Math.min(4, realm), realm }));
  for (const a of [...people, ...hero]) for (const pose of Object.values(POSES)) for (const weapon of [null, 'sword']) assert.doesNotThrow(() => drawFigure(ctx, { ...a, weapon }, { x: 0, y: 0, size: 100, pose, colors, t: 500 }), a.name);
});

test('圖文相符：聚義廳是廳、寒潭古洞是洞、渡口在水邊、大殿掛自己的匾', () => {
  const at = (id) => D.sceneData(w.room(id), w.zones.get(w.room(id).zone));
  assert.deepEqual([at('liuxi/stockade').biome, at('liuxi/stockade').prop, at('liuxi/stockade').plaque], ['indoor', '寨', '聚義']);
  assert.equal(at('w-jianghu/train-78').biome, 'cave');
  assert.equal(at('w-xiake/entry').biome, 'water');
  assert.equal(at('w-pili/entry').indoor, false);
  assert.equal(at('w-xiake/lingjiu-hall').plaque, '靈鷲宮');
  for (const r of w.rooms.values()) { const s = at(r.id); if (s.plaque === '有求必應') assert.match(r.name, /土地|城隍|財神|山神|龍王|月老|關帝|媽祖|藥王/); }
});

test('立體人物：每個人都捏得出來，座標與法線正常、面數有上限', () => {
  const clay = new Clay();
  const check = (a, pose, dir) => {
    mold(clay, a, outfitOf(a), pose, { dir, t: 700 });
    assert.ok(clay.n > 2500 && clay.n < 40000, `${a.name}：${clay.n} 點`);
    let low = 99, high = 0;
    for (let i = 0; i < clay.n; i++) {
      const q = i * STRIDE;
      for (let k = 0; k < 6; k++) if (!Number.isFinite(clay.v[q + k])) assert.fail(`${a.name} 第 ${i} 點壞了`);
      low = Math.min(low, clay.v[q + 1]); high = Math.max(high, clay.v[q + 1]);
    }
    return [low, high];
  };
  people.forEach((a, i) => { if (!a.cast && i % 4) return; const [low, high] = check(a, POSES.idle, i % 2 ? 1 : -1); assert.ok(low > -8 && low < 3, `${a.name} 腳底 ${low}`); assert.ok(high > 80 && high < 175, `${a.name} 高 ${high}`); });
  const hero = { name: '柳無名', kind: 'player', shape: 'human', realm: 4, tier: 4 };
  for (const weapon of ['sword', 'blade', 'staff', 'spear', 'whip', 'spells', null]) for (const move of Object.keys(MOVES)) for (const k of [0.2, 0.6, 0.9]) check({ ...hero, weapon }, poseAt(move, k, GUARD[weapon] || GUARD.unarmed), 1);
});

test('立體人物：沒有 WebGL 的環境退回平面', () => {
  assert.equal(sculptReady(), false);
});

test('五官：每個人的臉都畫得出來；男女老幼、魔族各有眉眼', () => {
  const bad = (v) => { if (typeof v === 'string' && /NaN|undefined/.test(v)) throw new Error(`壞掉的色值：${v}`); };
  const ctx = new Proxy({ globalAlpha: 1 }, {
    get: (o, k) => (/Gradient$/.test(String(k)) ? (...n) => { if (n.some((v) => !Number.isFinite(v))) throw new Error('漸層座標壞了'); return { addColorStop: (_, c) => bad(c) }; } : k in o ? o[k] : (...n) => { if (n.some((v) => typeof v === 'number' && !Number.isFinite(v))) throw new Error(`${String(k)} 的座標壞了`); }),
    set: (o, k, v) => { if (/Style$/.test(String(k))) bad(v); o[k] = v; return true; },
  });
  const cv = { getContext: () => ctx };
  for (const a of people) { const V = visage(outfitOf(a), a.female); paintFace(cv, V, '#fbe4d6', '#16141a'); assert.ok(V.open > 0.05 && V.open < 0.2, a.name); }
  const kid = visage(outfitOf(byName('小石頭')), false), old = visage(outfitOf(byName('柳里正')), false), man = visage(outfitOf(byName('葉孤城')), false);
  assert.ok(kid.open > man.open, '孩童眼睛較大');
  assert.equal(old.old, true);
  assert.equal(man.old, false);
});

test('立繪：每種姿勢、每位要角都捏得出來，迎風的長髮與衣襬座標正常', () => {
  const clay = new Clay();
  const stars = people.filter((a) => a.cast);
  const cast = [...stars, { name: '柳無名', kind: 'player', shape: 'human', realm: 0, tier: 0 }, { name: '柳無名', kind: 'player', shape: 'human', realm: 8, tier: 4 }];
  cast.forEach((a, i) => {
    const fit = outfitOf(a), keys = Object.keys(STANCES), pose = STANCES[keys[i % keys.length]];
    assert.ok(MOODS[moodOf(fit)], a.name);
    mold(clay, { ...a, weapon: i % 3 ? null : 'sword' }, { ...fit, gesture: pose.rig.gesture || null }, pose, { t: 900 });
    assert.ok(clay.n > 5000 && clay.n < 60000, `${a.name}：${clay.n} 點`);
    for (let k = 0; k < clay.n * STRIDE; k++) if (!Number.isFinite(clay.v[k])) assert.fail(`${a.name} 第 ${k} 個數壞了`);
  });
});

test('仙俠行頭：要角人人有設計；每個人的姿勢、題材、色調都存在，而且夠分散', async () => {
  const { THEMES } = await import('../gfx/stage/themes.js');
  assert.deepEqual(Object.keys(STYLE).sort(), Object.keys(CAST).sort());
  const count = (l) => { const m = {}; for (const x of l) m[x] = (m[x] || 0) + 1; return Object.values(m).sort((a, b) => b - a); };
  const seen = { stance: [], theme: [], mood: [] }, stars = new Set();
  for (const a of people) {
    const f = outfitOf(a), s = stanceOf(f, { ...a, weapon: null }), th = themeOf(f, a.female), m = moodOf(f);
    assert.ok(STANCES[s.key], `${a.name} 姿勢 ${s.key}`); assert.ok(THEMES[th], `${a.name} 題材 ${th}`); assert.ok(MOODS[m], `${a.name} 色調 ${m}`);
    seen.stance.push(s.key); seen.theme.push(th); seen.mood.push(m); if (a.cast) stars.add(`${s.key}|${th}|${m}|${f.cut}`);
  }
  for (const [k, l] of Object.entries(seen)) assert.ok(count(l)[0] < people.length * 0.4, `${k} 太集中：${count(l)[0]}`);
  assert.ok(stars.size >= 40, `要角只有 ${stars.size} 種組合`);
});

test('市井小民不穿金戴甲；僧尼不留長髮', () => {
  for (const n of ['何大娘', '孫大夫', '柳里正', '馮掌櫃', '小石頭']) { const f = outfitOf(byName(n)); assert.ok(!f.guard && !f.mantle && !f.coat, n); }
  for (const a of people) if (/師太|方丈/.test(a.name)) assert.ok(['nun', 'bald', 'buddha'].includes(outfitOf(a).hat), `${a.name}：${outfitOf(a).hat}`);
});
