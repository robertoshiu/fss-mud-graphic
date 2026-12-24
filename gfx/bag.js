// 背包的整理規則：分類、排序、保留、批次賣出與丟棄。純函式，不碰 DOM，也不改物品；真正的動作一律送遊戲指令。

export const CATS = [
  ['weapon', '兵器', 'sword'], ['armor', '防具', 'shield'], ['trinket', '飾品', 'amulet'], ['pill', '丹藥', 'pill'], ['food', '食物飲水', 'bread'],
  ['book', '秘笈書籍', 'book'], ['stuff', '材料', 'gem'], ['quest', '任務物品', 'star'], ['misc', '雜物', 'box'],
];
export const CAT_NAME = Object.fromEntries(CATS.map(([k, n]) => [k, n]));
export const SORTS = [['kind', '依種類'], ['quality', '依品質'], ['value', '依價值'], ['weight', '依重量'], ['name', '依名稱']];
const Q = { legend: 3, rare: 2, fine: 1, common: 0 };
const SLOT_ORDER = ['head', 'body', 'hands', 'feet', 'accessory'];
const STUFF = /皮$|皮毛|骨$|牙$|角$|爪$|羽|鱗|膽$|筋$|晶|礦|鐵錠|砂$|絲$|藤$|玉石|碎片|零件|木料|草$/;

// d：核心 ui.inv 的一列；it：真正的物品
export function catOf(d, it) {
  if (d.quest) return 'quest';
  if (d.type === 'weapon' || it?.weapon) return 'weapon';
  if (d.type === 'armor' || it?.armor) return it?.armor?.slot === 'accessory' ? 'trinket' : 'armor';
  if (d.type === 'pill') return it?.pill?.effect === 'realm' ? 'stuff' : 'pill';
  if (d.type === 'food' || d.type === 'drink') return 'food';
  if (d.type === 'book') return 'book';
  return STUFF.test(String(d.name)) ? 'stuff' : 'misc';
}

// 「保留」記的是哪一種東西（同款同品質同強化），換一次存檔也認得
export const keepKey = (it) => `${it.protoId || it.name}|${it.quality || 'common'}|${it.plus || 0}`;
// 不是任務物品、但丟了會後悔的東西：一開始就幫忙保留
export const PRECIOUS = new Set(['liuxi/whole-token|common|0']);

// 一列資料補上畫面與批次動作要用的欄位
export function enrich(rows, p, world, keeps) {
  const I = world.d.items;
  const byUid = new Map(p.inv.map((o) => [`@${o.uid}`, o]));
  return rows.map((d) => {
    const it = byUid.get(d.key);
    if (!it) return null;
    const cat = catOf(d, it);
    const key = keepKey(it);
    let cmp = '';
    if (!d.equipped && (it.weapon || it.armor) && I) {
      const cur = it.weapon ? p.equip.weapon : p.equip[it.armor.slot];
      if (d.reqOk && I.betterGear(it, cur)) cmp = 'up';
      else if (cur && I.gearScore(it) < I.gearScore(cur)) cmp = 'down';
    }
    return {
      ...d, it, cat, keepKey: key, keep: keeps.has(key) || (PRECIOUS.has(key) && !keeps.has(`!${key}`)), cmp,
      price: Math.floor((d.value || 0) * 0.4), fine: Q[d.quality] > 0 || (it.plus || 0) > 0,
    };
  }).filter(Boolean);
}

export function sortRows(rows, by = 'kind') {
  const slot = (d) => (d.cat === 'armor' ? SLOT_ORDER.indexOf(d.it.armor.slot) : d.cat === 'weapon' ? 0 : 0);
  const kind = (d) => (d.cat === 'weapon' ? d.it.weapon.skill : '');
  const name = (a, b) => String(a.name).localeCompare(String(b.name), 'zh-Hant');
  const cmp = {
    kind: (a, b) => slot(a) - slot(b) || kind(a).localeCompare(kind(b)) || Q[b.quality] - Q[a.quality] || b.value - a.value,
    quality: (a, b) => Q[b.quality] - Q[a.quality] || b.value - a.value,
    value: (a, b) => b.value - a.value,
    weight: (a, b) => b.weight * b.count - a.weight * a.count,
    name,
  }[by] || name;
  return [...rows].sort((a, b) => cmp(a, b) || name(a, b));
}

// 依分類分組，照固定順序；空的分類不列
export function groupRows(rows, by) {
  return CATS.map(([k, label, icon]) => {
    const list = sortRows(rows.filter((d) => d.cat === k), by);
    return { cat: k, label, icon, list, count: list.reduce((n, d) => n + d.count, 0), worth: list.reduce((n, d) => n + d.price * d.count, 0) };
  }).filter((g) => g.list.length);
}

// 批次動作會動到哪些、留下哪些。kind＝sell｜drop；fine＝連精良以上（與強化過的）也一起
export function plan(rows, kind, { fine = false, buyer = () => true } = {}) {
  const go = [];
  const stay = [];
  for (const d of rows) {
    if (d.equipped) continue;
    const why = d.quest ? '任務物品' : d.keep ? '已保留' : d.fine && !fine ? '精良以上' : kind === 'sell' && d.price <= 0 ? '不值錢' : kind === 'sell' && !buyer(d.it) ? '這家不收' : '';
    if (why) stay.push({ ...d, why });
    else go.push(d);
  }
  return { go, stay, count: go.reduce((n, d) => n + d.count, 0), total: go.reduce((n, d) => n + d.price * d.count, 0) };
}

// 一列可能代表好幾個相同的東西：找出每一個的編號
export function objectsOf(d, p) {
  if (d.count <= 1) return [d.it];
  const plain = (o) => !(o.quality && o.quality !== 'common') && !o.plus && !o.equipped;
  return p.inv.filter((o) => o.protoId === d.it.protoId && plain(o)).slice(0, d.count);
}
