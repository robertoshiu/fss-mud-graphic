// 插畫工具：
//   node tools/art.mjs brief             產生 art/繪圖說明.md（標題、主角、六十位要角）
//   node tools/art.mjs unpack 插畫包.json  把遊戲裡匯出的插畫包拆成 art/ 的圖檔與設定
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), ART = path.join(ROOT, 'art');
globalThis.FSS_EDITION = 'wuxia';

export async function briefText() {
  const { fixedSlots } = await import('../gfx/stage/brief.js');
  const { createWorld } = await import('../core/index.js');
  const { MemoryStorage } = await import('../core/storage-memory.js');
  const world = createWorld({ storage: new MemoryStorage(), edition: 'wuxia', logger() {} });
  const slots = fixedSlots((id) => world.protos.get(id));
  let out = '# 繪圖說明\n\n每一節是一個插畫欄位，標題就是檔名。畫好後存成 `欄位名稱.webp`（PNG、JPG、AVIF 也可以）放進這個資料夾，合併後網站就會使用；也可以在遊戲裡「設定 → 插畫 → 打開插畫室」直接放。\n\n這份檔案由 `node tools/art.mjs brief` 產生。\n', group = '';
  for (const s of slots) { if (s.group !== group) { group = s.group; out += `\n## ${group}\n`; } out += `\n### ${s.key}\n\n${s.note ? `${s.note}\n\n` : ''}${s.brief.split('\n').join('\n\n')}\n`; }
  return out;
}

export async function unpack(file, to = ART) {
  const { readPack } = await import('../gfx/stage/gallery.js');
  const list = readPack(await fs.readFile(file, 'utf8')), conf = path.join(to, 'settings.json');
  const set = JSON.parse(await fs.readFile(conf, 'utf8').catch(() => '{}'));
  await fs.mkdir(to, { recursive: true });
  for (const it of list) {
    for (const f of await fs.readdir(to)) if (/\.(?:webp|png|jpe?g|avif)$/i.test(f) && f.replace(/\.[^.]+$/, '') === it.key) await fs.rm(path.join(to, f)); // 換副檔名時不留舊圖
    await fs.writeFile(path.join(to, `${it.key}.${it.type.slice(6).replace('jpeg', 'jpg')}`), Buffer.from(it.base64, 'base64'));
    set[it.key] = it.meta;
  }
  await fs.writeFile(conf, `${JSON.stringify(set, null, 2)}\n`, 'utf8');
  return list.map((x) => x.key);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'brief') { await fs.mkdir(ART, { recursive: true }); await fs.writeFile(path.join(ART, '繪圖說明.md'), await briefText(), 'utf8'); console.log('已寫出 art/繪圖說明.md'); } else if (cmd === 'unpack' && arg) console.log(`已拆出：${(await unpack(path.resolve(arg))).join('、')}`); else { console.log('用法：node tools/art.mjs brief｜unpack <插畫包.json>'); process.exitCode = 1; }
}
