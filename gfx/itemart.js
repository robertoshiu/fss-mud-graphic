// 物品圖示：武俠版依名字與品質現場彩繪（stage/items.js），畫一次存成圖片重複使用；星團版沿用線條圖示。
import { paintItem } from './stage/items.js';
import { itemIconSvg } from './icons.js';
import { WUXIA } from './edition.js';

const cache = new Map();
const CAT = { weapon: 'weapon', armor: 'armor', pill: 'pill', book: 'book', quest: 'token', mat: 'mat' };

export function itemArt(it, cls = '', more = {}) {
  if (!WUXIA || typeof document === 'undefined') return itemIconSvg(it, cls);
  const name = String(more.name || it?.name || '');
  const slot = it?.weapon ? 'weapon' : it?.armor?.slot || '';
  const cat = it?.type === 'food' || more.cat === 'food' ? '' : CAT[more.cat] || CAT[it?.type] || '';
  const quality = more.quality || it?.quality || 'common';
  const key = `${name}|${slot}|${cat}|${quality}`;
  let url = cache.get(key);
  if (!url) {
    const c = document.createElement('canvas');
    paintItem(c, { name, slot, cat, quality }, 48);
    url = c.toDataURL();
    if (cache.size > 800) cache.clear();
    cache.set(key, url);
  }
  return `<img class="item-ico item-art${cls ? ` ${cls}` : ''}" alt="" src="${url}">`;
}
