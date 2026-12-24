// 畫面共用的小工具：跳脫、色碼轉 HTML、按鈕、偏好設定。

import { iconSvg, labelParts } from './icons.js';
import { PREFIX, T } from './edition.js';

export const esc = (s) => String(T(s) ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const $ = (s, root = document) => root.querySelector(s);
const TOKENS = /(\{(?:RED|HIR|GRN|HIG|YEL|HIY|BLU|HIB|MAG|HIM|CYN|HIC|WHT|HIW|NOR)\}|\{LINK=[^{}]*\}|\{\/LINK\})/;

// 把「🎯 練功」這類按鈕文字轉成統一線條圖示＋文字；所有標籤都先跳脫再組。
export function richLabel(label) {
  const { icon, text } = labelParts(label);
  if (!icon) return esc(label);
  return `${iconSvg(icon)}${text ? `<span>${esc(text)}</span>` : ''}`;
}

// {HIR}紅字{NOR}、{LINK=look boar|npc}野豬{/LINK} → HTML
export function markup(text, links = true) {
  const parts = String(T(text)).split(TOKENS);
  let html = '';
  let color = false;
  let inLink = false;
  for (const p of parts) {
    if (!p) continue;
    if (p.startsWith('{LINK=')) {
      if (!links) continue;
      const [cmd, kind = 'dir'] = p.slice(6, -1).split('|');
      html += `<a class="cmd" role="button" tabindex="0" data-cmd="${esc(cmd)}" data-kind="${esc(kind)}">`;
      inLink = true;
    } else if (p === '{/LINK}') {
      if (inLink) html += '</a>';
      inLink = false;
    } else if (/^\{[A-Z]{3}\}$/.test(p)) {
      if (inLink) continue;
      if (color) html += '</span>';
      color = p !== '{NOR}';
      if (color) html += `<span class="c-${p.slice(1, -1)}">`;
    } else html += esc(p);
  }
  if (inLink) html += '</a>';
  if (color) html += '</span>';
  return html;
}

const UI_PREFIX = `${PREFIX}ui:`;
export const prefs = {
  get(k, d = null) {
    try {
      const v = localStorage.getItem(UI_PREFIX + k);
      return v === null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(UI_PREFIX + k, JSON.stringify(v));
    } catch {}
  },
};

export const pct = (a, b) => `${b > 0 ? Math.max(0, Math.min(100, (a / b) * 100)) : 0}%`;

export function chip(label, fn, cls = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = richLabel(label);
  if (cls) b.className = cls;
  b.addEventListener('click', fn);
  return b;
}
