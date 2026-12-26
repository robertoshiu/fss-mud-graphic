// 情境指令：依房間現況列出「現在可以做什麼」，按重要程度排序。只讀核心整理好的房卡（core/daemons/here.js）。
// 每一項是 { label, icon, tone?, cmd? , open?: { kind, uid } }：cmd 直接送出，open 由介面開對應的視窗。

const EASY = new Set(['HIG', 'GRN', 'HIY']); // 打得過的對手才直接放「動手」按鈕
const MAX = 9;

const uid = (key) => Number(String(key).slice(1));

export function suggestions(world, p) {
  if (!p?.room?.() || p.isFighting()) return [];
  const here = world.d.here.build(p);
  if (!here) return [];
  const out = [];
  const add = (label, icon, extra, rank) => out.push({ label, icon, ...extra, rank });

  if (p.ghost) add('看看四周', 'eye', { cmd: 'look' }, 0);
  // 身體狀況
  if (!p.ghost && p.hp < p.maxHp * 0.6 && p.neili >= 20) add('運功療傷', 'heart', { cmd: 'exert recover', tone: 'warn' }, 1);
  if (here.can.includes('rest') && (p.hp < p.maxHp || p.jing < p.maxJing || p.food < p.maxFood * 0.4 || p.water < p.maxWater * 0.4)) add(here.restCost ? `休息（${here.restCost}）` : '休息', 'bed', { cmd: 'rest' }, 2);
  if (p.food < p.maxFood * 0.3) add('吃東西', 'bread', { cmd: 'eat', tone: 'warn' }, 1.5);
  if (p.water < p.maxWater * 0.3) add('喝水', 'drop', { cmd: 'drink', tone: 'warn' }, 1.6);

  let kills = 0;
  for (const who of here.people) {
    const id = uid(who.key);
    if (who.quest) add(`${who.quest.label}・${who.name}`, 'scroll', { cmd: who.quest.cmd, tone: 'quest' }, 3);
    if (who.can.includes('shop')) add(`向${who.name}買賣`, 'shop', { open: { kind: 'shop', uid: id } }, 5);
    if (who.can.includes('learn') || who.can.includes('bai')) add(`向${who.name}學藝`, 'grad', { open: { kind: 'talk', uid: id } }, 5.5);
    if (who.can.includes('talk') && who.kind === 'folk' && !who.quest) add(`與${who.name}攀談`, 'chat', { open: { kind: 'talk', uid: id } }, 6);
    if (who.can.includes('kill') && EASY.has(who.diff) && (who.kind === 'foe' || who.kind === 'beast' || who.kind === 'boss') && kills < 2) {
      kills++;
      add(`挑戰${who.name}${who.level ? ` Lv${who.level}` : ''}`, 'swords', { cmd: `kill ${who.key}`, tone: 'foe' }, 4);
    }
  }
  if (here.things.some((t) => t.kind === 'corpse')) add('摸屍', 'coin', { cmd: 'loot' }, 2.5);
  if (here.things.some((t) => t.kind === 'item' && !t.fixed)) add('撿起地上物品', 'box', { cmd: 'get all' }, 2.6);
  if (here.can.includes('work')) add('打工賺錢', 'briefcase', { cmd: 'work' }, 7);
  if (here.can.includes('fill')) add('裝水', 'drop', { cmd: 'fill' }, 7.5);
  if (here.can.includes('portal')) add('搭車遠行', 'portal', { open: { kind: 'atlas' } }, 4.5);
  add('四處看看', 'eye', { cmd: 'look' }, 9);
  return out.sort((a, b) => a.rank - b.rank).slice(0, MAX);
}

// 主線或進行中劇情的下一步（只讀任務狀態）
export function nextStep(world, p) {
  if (!p) return null;
  if (p.ghost) return { title: '魂魄', desc: '沿著虛數迴廊往北走，到「復生之門」輸入 out 就能復活。' };
  const main = world.ed.main[p.quests.main.step];
  if (main) return { title: main.title, desc: main.desc, cmd: 'travel quest' };
  const story = world.d.story?.active?.(p)?.[0];
  if (story) {
    const [line, st] = story;
    return { title: line.title, desc: line.steps[st.step]?.desc || '', cmd: 'travel quest' };
  }
  return null;
}
