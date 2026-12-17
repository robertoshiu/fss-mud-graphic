// 絕招類別：戰鬥快捷列與武功面板共用同一組分類與順序。

export const PERF_CAT_ORDER = ['sword', 'blade', 'whip', 'staff', 'spells', 'unarmed', 'force', 'dodge', 'parry'];
export const PERF_CAT_NAMES = {
  sword: '劍法', blade: '刀法', whip: '鞭法', staff: '杖法', spells: '魔導', unarmed: '拳腳',
  force: '內功', dodge: '輕功', parry: '招架', pilot: '駕駛', literate: '讀書',
};

export const perfCatLabel = (c) => PERF_CAT_NAMES[c] || String(c);
export const perfCatOf = (p) => p?.cat || String(p?.key || '').split('.')[0] || 'other';

export function perfCategories(performs) {
  const cats = [];
  for (const p of performs || []) {
    const c = perfCatOf(p);
    if (!cats.includes(c)) cats.push(c);
  }
  return cats.sort((a, b) => {
    const ia = PERF_CAT_ORDER.indexOf(a);
    const ib = PERF_CAT_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
}

