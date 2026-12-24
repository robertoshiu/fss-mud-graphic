// 版本：同一套圖形外殼，依頁面開頭設定的 FSS_EDITION 變成星團版（full）或武俠版《壬申羅盤令》（wuxia）。
// 內容裁切與用語在 core/editions.js；這裡放畫面需要的名稱、存檔前綴與美術造型。

import { editionDef, applyTerms } from '../core/editions.js';

export const EDITION = globalThis.FSS_EDITION || 'full';
export const ED = editionDef(EDITION);
export const WUXIA = EDITION === 'wuxia';
const TAG = EDITION === 'full' ? '' : `-${EDITION}`;
export const PREFIX = `fss-gfx${TAG}:`; // 圖形版自己的存檔
export const TEXT_PREFIX = `fss-mud${TAG}:`; // 同版本文字版的存檔
export const COIN = ED.client?.money || '星團幣';
export const GATE = ED.client?.gate || '星門';
export const ART = ED.client?.art || 'star'; // 棋子、羅盤、沙盤的造型（gfx/art/）

// 遊戲核心的物件是原文，畫到畫面上之前換成這個版本的用語；同樣的字串只算一次
const memo = new Map();
export function T(s) {
  if (!ED.terms.length || s == null) return s;
  const k = String(s);
  let v = memo.get(k);
  if (v === undefined) {
    if (memo.size > 6000) memo.clear();
    v = applyTerms(ED, k);
    memo.set(k, v);
  }
  return v;
}
