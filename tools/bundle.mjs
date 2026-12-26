// 自寫小型打包器：把 gfx/main.js 與它引用的 core、gfx 模組包成函式作用域，連同樣式與圖示內嵌成單一 HTML。
// 只支援本專案用到的 ESM 寫法：import {a, b as c} / import X / import * as N、export default、export function|class|const|let、export { a, b }。

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { editionDef } from '../core/editions.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
// 原始碼在 Windows／Linux 檢出時換行可能不同；打包前統一成 LF，確保 dist 跨平台一致。
const LF = (s) => String(s).replace(/\r\n?/g, '\n');

function parseClause(clause) {
  clause = clause.trim();
  const out = { def: null, ns: null, named: [] };
  const ns = clause.match(/^\*\s+as\s+(\w+)$/);
  if (ns) {
    out.ns = ns[1];
    return out;
  }
  const brace = clause.match(/\{([\s\S]*)\}/);
  const before = clause.replace(/\{[\s\S]*\}/, '').replace(/,\s*$/, '').trim();
  if (before) out.def = before.replace(/,$/, '').trim();
  if (brace) {
    for (const part of brace[1].split(',').map((s) => s.trim()).filter(Boolean)) {
      const m = part.match(/^([\w$]+)(?:\s+as\s+([\w$]+))?$/);
      if (!m) throw new Error(`看不懂的 import：${part}`);
      out.named.push([m[1], m[2] || m[1]]);
    }
  }
  return out;
}

export function transform(src, file, resolve) {
  const deps = [];
  const exportsList = [];
  let code = src.replace(/^import\s+([\s\S]*?)\s+from\s+'([^']+)';?[ \t]*$/gm, (_, clause, spec) => {
    const target = resolve(spec);
    deps.push(target);
    const c = parseClause(clause);
    const lines = [];
    const req = `__require(${JSON.stringify(target)})`;
    if (c.ns) lines.push(`const ${c.ns} = ${req};`);
    if (c.def) lines.push(`const ${c.def} = ${req}.default;`);
    if (c.named.length) lines.push(`const { ${c.named.map(([a, b]) => (a === b ? a : `${a}: ${b}`)).join(', ')} } = ${req};`);
    return lines.join(' ');
  });
  // 只為了執行的模組：import './x.js';
  code = code.replace(/^import\s+'([^']+)';?[ \t]*$/gm, (_, spec) => {
    const target = resolve(spec);
    deps.push(target);
    return `__require(${JSON.stringify(target)});`;
  });
  if (/^import\s/m.test(code)) throw new Error(`${file} 有打包器看不懂的 import`);
  code = code.replace(/^export\s+default\s+/gm, '__exports.default = ');
  code = code.replace(/^export\s+((?:async\s+)?function\*?|class|const|let)\s+([\w$]+)/gm, (_, kw, name) => {
    exportsList.push([name, name]);
    return `${kw} ${name}`;
  });
  code = code.replace(/^export\s*\{([^}]*)\};?[ \t]*$/gm, (_, list) => {
    for (const part of list.split(',').map((s) => s.trim()).filter(Boolean)) {
      const m = part.match(/^([\w$]+)(?:\s+as\s+([\w$]+))?$/);
      exportsList.push([m[1], m[2] || m[1]]);
    }
    return '';
  });
  if (/^export\s/m.test(code)) throw new Error(`${file} 有打包器看不懂的 export`);
  const getters = exportsList.map(([local, name]) => `Object.defineProperty(__exports, ${JSON.stringify(name)}, { enumerable: true, get: () => ${local} });`).join('\n');
  return { code: `${code}\n${getters}`, deps };
}

export async function bundle(entry) {
  const mods = new Map();
  async function visit(abs) {
    const key = rel(abs);
    if (mods.has(key)) return key;
    mods.set(key, null);
    const src = LF(await fs.readFile(abs, 'utf8'));
    const resolve = (spec) => {
      if (!spec.startsWith('.')) throw new Error(`${key} 引用了外部模組 ${spec}，單一 HTML 不支援`);
      return rel(path.resolve(path.dirname(abs), spec));
    };
    const { code, deps } = transform(src, key, resolve);
    mods.set(key, code);
    for (const d of deps) await visit(path.join(ROOT, d));
    return key;
  }
  const entryKey = await visit(path.join(ROOT, entry));
  let out = '(function () {\n"use strict";\nconst __defs = {}, __cache = {};\n';
  out += 'function __require(id) { if (__cache[id]) return __cache[id]; const e = (__cache[id] = {}); __defs[id](e, __require); return e; }\n';
  for (const [key, code] of mods) out += `__defs[${JSON.stringify(key)}] = function (__exports, __require) {\n${code}\n};\n`;
  out += `__require(${JSON.stringify(entryKey)});\n})();\n`;
  return out;
}

export async function buildPage(edition = 'full') {
  const ed = editionDef(edition);
  const js = await bundle('gfx/main.js');
  const read = async (f) => LF(await fs.readFile(path.join(ROOT, f), 'utf8'));
  let [html, css, icon] = await Promise.all([read('gfx/index.html'), read('gfx/style.css'), read(edition === 'full' ? 'gfx/icon.svg' : `gfx/icon-${edition}.svg`)]);
  // 武俠版有自己的版面與場景舞台樣式；星團版不內嵌
  if (edition === 'wuxia') css += `\n${await read('gfx/wuxia.css')}`;
  if (edition !== 'full') {
    html = html.replace('<html lang="zh-Hant">', `<html lang="zh-Hant" class="${edition}">`)
      .replace(/<title>[^<]*<\/title>/, `<title>${ed.title}・圖形版</title>`)
      .replace(/(<meta name="claude:search" content=")[^"]*/, `$1${ed.title}圖形版：${ed.client.description}。地圖可以切換平面、等角與立體沙盤，有背包、商店、武功與任務面板。`)
      .replace(/(apple-mobile-web-app-title" content=")[^"]*/, `$1${ed.title}`)
      .replace(/(theme-color" content=")[^"]*/, '$1#47120b')
      .replace('</head>', `<script>window.FSS_EDITION = '${edition}';</script>\n</head>`);
    // 標題楷體內嵌，離線也看得到
    const font = (await fs.readFile(path.join(ROOT, `gfx/fonts/${edition}-kai.woff2`))).toString('base64');
    css += `\n@font-face { font-family: "Luopan Kai"; font-weight: 400 700; font-display: swap; src: url("data:font/woff2;base64,${font}") format("woff2"); }\n`;
  }
  const safe = (s) => s.replace(/<\/script/gi, '<\\/script');
  const iconUri = `data:image/svg+xml,${encodeURIComponent(icon.trim())}`;
  const page = html
    .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${css}\n</style>`)
    .replace('<link rel="stylesheet" href="wuxia.css">\n', '')
    .replace('<link rel="icon" href="icon.svg" type="image/svg+xml">', () => `<link rel="icon" href="${iconUri}" type="image/svg+xml">`)
    .replace('<script type="module" src="main.js"></script>', () => `<script>\n${safe(js)}\n</script>`);
  if (page.includes('src="main.js"') || page.includes('href="style.css"')) throw new Error('內嵌失敗：index.html 的標籤和打包器預期的不一樣');
  return page;
}

// 插畫：art/ 裡的圖檔以欄位名稱命名（小龍女.webp），臉的位置與作者寫在 art/settings.json。
// 複製到網站的 wuxia/art/ 並產生清單；單一 HTML 不內嵌圖片。
export async function copyArt(from, to) {
  const names = (await fs.readdir(from).catch(() => [])).filter((f) => /\.(?:webp|png|jpe?g|avif)$/i.test(f)).sort();
  const set = JSON.parse(await fs.readFile(path.join(from, 'settings.json'), 'utf8').catch(() => '{}')), items = {};
  await fs.rm(to, { recursive: true, force: true });
  await fs.mkdir(to, { recursive: true });
  for (const f of names) {
    const key = f.replace(/\.[^.]+$/, '').normalize('NFC');
    items[key] = { file: f, ...(set[key] || {}) };
    await fs.copyFile(path.join(from, f), path.join(to, f));
  }
  await fs.writeFile(path.join(to, 'art.json'), JSON.stringify({ v: 1, items }), 'utf8');
  return Object.keys(items).length;
}

async function main() {
  const dist = path.join(ROOT, 'dist');
  const site = path.join(dist, 'site');
  // 星團版放網站根目錄，武俠版《壬申羅盤令》放 wuxia/
  for (const [edition, file, dir] of [['full', 'fss-mud-graphic.html', site], ['wuxia', 'wuxia-graphic.html', path.join(site, 'wuxia')]]) {
    const page = await buildPage(edition);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dist, file), page, 'utf8');
    await fs.writeFile(path.join(dir, 'index.html'), page, 'utf8');
    console.log(`已輸出 dist/${file} 與 ${rel(dir)}/（${(Buffer.byteLength(page) / 1024).toFixed(0)} KB）`);
  }
  const pictures = await copyArt(path.join(ROOT, 'art'), path.join(site, 'wuxia/art'));
  if (pictures) console.log(`已複製 ${pictures} 張插畫`);
  await fs.writeFile(path.join(site, '.nojekyll'), '', 'utf8');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
