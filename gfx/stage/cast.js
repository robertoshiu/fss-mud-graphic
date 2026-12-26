// 選角：誰長什麼樣。三層資料，前面的優先：
//   1. CAST  五十位要角，逐位照遊戲裡的外貌描述設計
//   2. 描述  其他人從自己的描述讀出體型、鬚髮、衣色與手上的東西
//   3. SECT  門派的衣色、頭飾與信物
// 這裡只有資料與判讀，怎麼畫在 wardrobe.js（衣冠）與 regalia.js（道具）。

// 體型：s 肩寬、b 腰腹、h 下襬、kx／ky 整體比例、hunch 駝背
export const BUILD = Object.freeze({
  '': { s: 1, b: 1, h: 1, kx: 1, ky: 1, hunch: 0 },
  big: { s: 1.5, b: 1.16, h: 1.06, kx: 1.08, ky: 1.07, hunch: 0 }, // 魁梧：倒三角
  thin: { s: 0.86, b: 0.76, h: 0.74, kx: 0.96, ky: 1.1, hunch: 0 }, // 瘦長
  round: { s: 1.2, b: 1.85, h: 1.34, kx: 1, ky: 0.93, hunch: 0 }, // 圓胖
  bent: { s: 1.04, b: 1.12, h: 0.96, kx: 1, ky: 0.92, hunch: 1 }, // 佝僂
  small: { s: 0.94, b: 0.94, h: 0.92, kx: 0.84, ky: 0.84, hunch: 0 }, // 矮小
  girl: { s: 0.94, b: 0.94, h: 0.98, kx: 0.7, ky: 0.7, hunch: 0 }, // 女童身形
});

const C = (silk, trim, more) => ({ role: 'youth', silk, trim, ...more });
// back 背上、waist 腰間、hold 手持（空手時才拿著）、armed 平時就握著兵器、short 短打露褲靴
export const CAST = Object.freeze({
  // 柳溪鎮
  'liuxi/chief': C('#4a3a34', '#b8402c', { role: 'robber', build: 'big', hat: 'loose', beard: 5, fur: '#8a7a68', short: true, scar: true, armed: true }),
  'liuxi/trainer': C('#5a5348', '#c9a25a', { build: 'big', hat: 'scarf', beard: 1, short: true, hold: 'pole' }),
  'liuxi/shopkeeper': C('#a8573a', '#ecd2a6', { role: 'merchant', build: 'round', hat: 'pins', apron: '#5f7f6a', hold: 'yoke' }),
  'liuxi/doctor': C('#6f7f6a', '#e2d7b0', { role: 'clerk', build: 'bent', hat: 'scarf', hair: '#b9bcc0', beard: 3, back: 'chest', hold: 'cane' }),
  'liuxi/elder': C('#5b5a6a', '#d8c48a', { role: 'elder', build: 'thin', hat: 'futou', white: true, beard: 2, waist: 'keys', hold: 'palmfan' }),
  'liuxi/kid': C('#b0703c', '#d0584e', { role: 'child', hat: 'buns', short: true, hold: 'branch' }),
  // 天朝與雪亭
  'w-eastern/sage': C('#26282f', '#d9a441', { role: 'elder', build: 'big', hat: 'dragon', hair: '#c9ccd0', beard: 3, armor: true, cape: true }),
  // 再戰江湖
  'w-jianghu/linghu': C('#4d7f86', '#c9553f', { hat: 'tail', waist: 'gourd', hold: 'cup', back: 'sword', open: true }),
  'w-jianghu/renying': C('#e4e0d6', '#7f9a86', { hat: 'veilhat', back: 'qin', ribbon: true }),
  'w-jianghu/feng-qingyang': C('#dcd8cc', '#8a9aa6', { role: 'elder', build: 'thin', hat: 'jade', white: true, beard: 2, back: 'sword' }),
  'w-jianghu/huashan-traitor': C('#5a4a80', '#e6dcc0', { hat: 'jade', beard: 3, hold: 'fan', back: 'sword' }),
  'w-jianghu/dongfang': C('#c23a3c', '#f0b45a', { build: 'thin', hat: 'flower', longHair: true, ribbon: true, cape: true, hold: 'needle', pale: true, rouge: true }),
  'w-jianghu/zuo-lengchan': C('#5d6066', '#c9a24a', { build: 'big', hat: 'jade', beard: 1, cape: true, collar: true, armed: true }),
  'w-jianghu/dingxian': C('#8f8d86', '#6d5a48', { role: 'monk', build: 'thin', hat: 'nun', hold: 'beads', white: true, beard: 0 }),
  'w-jianghu/renwo-xing': C('#3b3f4a', '#8f2f2a', { build: 'big', hat: 'loose', hair: '#8d9298', beard: 5, torn: true, chain: true }),
  // 俠客古道
  'w-xiake/hong-qigong': C('#7a6a4a', '#b8402c', { role: 'elder', hat: 'loose', white: true, beard: 5, patch: true, short: true, back: 'biggourd', hold: 'drumstick' }),
  'w-xiake/huangrong': C('#7fb58a', '#f0c65a', { hat: 'ringlet', ribbon: true, spikes: true, hold: 'greenstaff' }),
  'w-xiake/guojing': C('#8a6a48', '#5b4632', { build: 'big', hat: 'band', short: true, back: 'bow' }),
  'w-xiake/bandit-chief': C('#d8b45a', '#f6ecd0', { hat: 'jade', longHair: true, ribbon: true, hold: 'fan' }),
  'w-xiake/ouyang-feng': C('#e2dccb', '#6b8f4a', { build: 'big', hat: 'turban', hair: '#a7845a', beard: 1, hold: 'snakestaff' }),
  'w-xiake/huang-yaoshi': C('#4f8f86', '#dfe9d8', { build: 'thin', hat: 'futou', beard: 3, waist: 'flute' }),
  'w-xiake/zhou-botong': C('#8f7a52', '#d9c79a', { role: 'elder', build: 'round', hat: 'mane', white: true, beard: 5, torn: true, short: true }),
  'w-xiake/yideng': C('#a39c8c', '#7d5a3a', { role: 'monk', build: 'thin', hat: 'bald', white: true, beard: 2, hold: 'beads' }),
  'w-xiake/duan-yu': C('#69a5a0', '#f3ead0', { hat: 'futou', back: 'books', hold: 'camellia' }),
  'w-xiake/jiumozhi': C('#e0a832', '#8f2f22', { role: 'monk', hat: 'buddha', beard: 0, cape: true, hold: 'flameblade' }),
  'w-xiake/zhang-wuji': C('#e8e2d4', '#c8402a', { hat: 'knot', cape: true, waist: 'flame' }),
  'w-xiake/xie-xun': C('#5a4634', '#d9a441', { build: 'big', hat: 'mane', hair: '#d8a640', beard: 5, blind: true, fur: '#9a7440', armed: true }),
  'w-xiake/miejue': C('#8a8880', '#4a4f5a', { role: 'monk', hat: 'nun', beard: 0, frown: true, armed: true, collar: true }),
  'w-xiake/yang-guo': C('#4f7f8a', '#c9d0d2', { hat: 'tail', hair: '#5a6068', onearm: true, back: 'heavy', torn: true }),
  'w-xiake/xiao-longnv': C('#f2f2ee', '#c4dbe6', { build: 'thin', hat: 'long', longHair: true, ribbon: true, pale: true, streamer: true }),
  'w-xiake/li-mochou': C('#e0a040', '#f0e2b8', { role: 'daoist', hat: 'lotus', ribbon: true, hold: 'whisk', longHair: true }),
  'w-xiake/jinlun': C('#b8342a', '#e6b84f', { role: 'monk', build: 'thin', hat: 'dish', beard: 0, back: 'wheels', cape: true }),
  'w-xiake/xiao-feng': C('#7d7a74', '#4a5f78', { build: 'big', hat: 'loose', beard: 1, open: true, wolf: true, short: true, waist: 'gourd' }),
  'w-xiake/xu-zhu': C('#9a8f78', '#6b4a32', { role: 'monk', build: 'round', hat: 'bald', beard: 0, ears: true, waist: 'ring' }),
  'w-xiake/ding-chunqiu': C('#e9ead8', '#7fb84a', { role: 'elder', hat: 'jade', white: true, beard: 2, hold: 'featherfan', ribbon: true }),
  'w-xiake/tianshan-tonglao': C('#d86a5a', '#f0d890', { build: 'girl', hat: 'phoenix', cape: true, glare: true }),
  'w-xiake/li-qiushui': C('#f0ece6', '#b9a0c4', { build: 'thin', hat: 'pins', mask: 'veil', longHair: true, ribbon: true, streamer: true }),
  'w-xiake/wei-xiaobao': C('#d9a441', '#7a2f8a', { build: 'small', hat: 'pearl', waist: 'dagger', hold: 'dice' }),
  // 風雲城
  'w-fengyun/man-champ': C('#f4f3ee', '#2b2f38', { build: 'thin', hat: 'jade', hair: '#14151b', armed: true, pale: true }),
  'w-fengyun/pass-lord': C('#eef1f6', '#a9c6e8', { hat: 'long', longHair: true, ribbon: true, cape: true, back: 'sword', pale: true }),
  'w-fengyun/ling-suqiu': C('#5f8580', '#e6e0cc', { build: 'thin', hat: 'futou', fur: '#a89a86', hold: 'carving', waist: 'gourd' }),
  'w-fengyun/duan': C('#b83c34', '#2b2f38', { hat: 'knot', beard: 4, cape: true, hold: 'cup' }),
  'w-fengyun/chu-liuxiang': C('#eceae2', '#7fb0d0', { hat: 'band', hold: 'fan', ribbon: true, waist: 'jade' }),
  'w-fengyun/xiongba': C('#3a2f4a', '#e6b84f', { build: 'big', hat: 'dragon', beard: 1, cape: true, collar: true, fur: '#5a4a3a' }),
  'w-fengyun/nie-feng': C('#5aa39c', '#e8efe8', { hat: 'long', longHair: true, windhair: true, armed: true }),
  'w-fengyun/bu-jingyun': C('#1f2230', '#c23a2e', { build: 'big', hat: 'mane', hair: '#26283a', cape: true, kirin: true }),
  'w-fengyun/di-shitian': C('#eef4f8', '#7fc4e6', { build: 'thin', hat: 'phoenix', mask: 'ice', longHair: true, hair: '#dfe9f0', cape: true, ribbon: true }),
  // 武林神話
  'w-xiuzhen/zhang-sanfeng': C('#c9c6b6', '#4a4f5a', { role: 'daoist', build: 'round', hat: 'jade', white: true, beard: 2, hold: 'whisk', waist: 'bagua' }),
  'w-xiuzhen/sweeping-monk': C('#7f8f96', '#5a4a3a', { role: 'monk', build: 'bent', hat: 'bald', white: true, beard: 1, hold: 'broom' }),
  // 苦境武林
  'w-pili/su-huanzhen': C('#f3f1ea', '#d9b9d0', { hat: 'lotus', longHair: true, hair: '#e6e6ea', hold: 'whisk', cape: true, ribbon: true }),
  'w-pili/yiyeshu': C('#e6cf92', '#8f2f22', { role: 'monk', build: 'big', hat: 'long', longHair: true, beard: 0, cape: true, sash: true, urna: true }),
  'w-pili/ye-xiaochai': C('#d8dcde', '#5a6a7a', { hat: 'loose', hair: '#e8eaec', back: 'twin', cape: true }),
  'w-pili/longsu': C('#5a3a80', '#e6c36a', { hat: 'phoenix', longHair: true, hair: '#cbb8dc', hold: 'fan', cape: true, collar: true }),
  'w-pili/zhuwen-cangri': C('#a8302c', '#1f1a20', { hat: 'tail', hold: 'fan', waist: 'gourd', open: true, ribbon: true }),
  'w-pili/kuangdao': C('#6a5a48', '#c8762c', { build: 'big', hat: 'mane', hair: '#4a3626', beard: 5, fur: '#a8824a', short: true, waist: 'flute', armed: true }),
  'w-pili/jianzi': C('#ecebe2', '#5a6a7a', { role: 'daoist', hat: 'jade', hair: '#e2e4e6', back: 'sword', hold: 'whisk', longHair: true }),
  'w-pili/fojian': C('#6f6a5c', '#d9b45a', { build: 'big', hat: 'long', longHair: true, sash: true, urna: true, short: true, waist: 'beads', armed: true }),
  'w-pili/aoxiao': C('#3f6fae', '#f0f2f4', { hat: 'tail', cape: true, ribbon: true, armed: true }),
  'w-fengyun/wu-ming': C('#5f6266', '#8a8f94', { build: 'thin', hat: 'knot', beard: 1, hold: 'erhu' }),
  'w-fengyun/jue-wushen': C('#4a4038', '#e6b84f', { build: 'big', hat: 'horned', beard: 5, armor: true, cape: true, collar: true }),
});

// 仙俠行頭：每位要角穿哪一式、立繪用什麼姿勢與題材。
//   cut   coat 戰袍／robe 仙袍加雲肩／plain 樸素（市井與隱者）／short 短打加護肩／kasaya 袈裟
//   pose  立繪姿勢（splash.js 的 STANCES）；theme 題材；mood 色調；其餘覆寫 CAST
const X = (cut, pose, theme, mood, more) => ({ cut, pose, theme, mood, ...more });
export const STYLE = Object.freeze({
  'liuxi/chief': X('short', 'brace', 'ember', 'crimson', { guard: 'beast', trim: '#c9893a', silk: '#3a2b2a' }),
  'liuxi/trainer': X('short', 'hold', 'gale', 'gold', { guard: 'leaf' }), 'liuxi/shopkeeper': X('plain', 'hold', 'petal', 'gold', { build: 'round' }),
  'liuxi/doctor': X('plain', 'hold', 'leaf', 'jade'), 'liuxi/elder': X('plain', 'hold', 'willow', 'jade', { silk: '#4b5568', trim: '#d8c48a' }), 'liuxi/kid': X('plain', 'hold', 'willow', 'jade'),
  'w-eastern/sage': X('coat', 'brace', 'dragon', 'gold', { guard: 'wing' }),
  'w-jianghu/linghu': X('coat', 'draw', 'sword', 'azure', { silk: '#27505c', trim: '#d9b45a', underRobe: '#e4e6e2', hold: null, hairLong: 1 }),
  'w-jianghu/renying': X('robe', 'flow', 'note', 'violet', { hat: 'pins', silk: '#ece8f2', trim: '#8f7ac0', hold: null }),
  'w-jianghu/feng-qingyang': X('robe', 'seal', 'sword', 'snow'), 'w-jianghu/huashan-traitor': X('robe', 'hold', 'sword', 'violet', { guard: 'leaf', silk: '#3c2f66' }),
  'w-jianghu/dongfang': X('robe', 'flow', 'thread', 'crimson', { silk: '#a81e2c', trim: '#e8b84f', guard: 'leaf', hat: 'phoenix' }),
  'w-jianghu/zuo-lengchan': X('coat', 'brace', 'ice', 'snow', { silk: '#2f3a4a', guard: 'wing', trim: '#b9c8d8' }), 'w-jianghu/dingxian': X('kasaya', 'pray', 'lotus', 'gold'),
  'w-jianghu/renwo-xing': X('coat', 'spread', 'void', 'violet', { silk: '#1e1c2c', trim: '#8f5ad0', guard: 'fang', torn: false }),
  'w-xiake/hong-qigong': X('plain', 'spread', 'dragon', 'gold', { patch: true }), 'w-xiake/huangrong': X('robe', 'hold', 'petal', 'jade', { guard: 'leaf', silk: '#6fb08a' }),
  'w-xiake/guojing': X('coat', 'spread', 'dragon', 'gold', { silk: '#5a4030', trim: '#d8a850', guard: 'wing', underRobe: '#e6dcc8', short: false, hat: 'band' }),
  'w-xiake/bandit-chief': X('coat', 'hold', 'star', 'gold', { silk: '#c9a040', trim: '#fbf0cc', guard: 'leaf', underRobe: '#f6f0dc' }),
  'w-xiake/ouyang-feng': X('coat', 'hold', 'venom', 'venom', { silk: '#d9d4c4', trim: '#5f8a3c', guard: 'fang', underRobe: '#3f5f3a' }),
  'w-xiake/huang-yaoshi': X('robe', 'hold', 'note', 'jade', { hold: 'jadeflute', silk: '#2f7a74', trim: '#cfe6da', waist: 'jade' }), 'w-xiake/zhou-botong': X('plain', 'spread', 'gale', 'azure'),
  'w-xiake/yideng': X('kasaya', 'pray', 'lotus', 'gold', { hold: null }), 'w-xiake/duan-yu': X('robe', 'hold', 'petal', 'azure', { silk: '#4f9aa0', back: null }),
  'w-xiake/jiumozhi': X('kasaya', 'spread', 'ember', 'crimson'), 'w-xiake/zhang-wuji': X('coat', 'spread', 'ember', 'crimson', { silk: '#f0ece2', trim: '#d8482c', guard: 'wing', underRobe: '#8f2a20' }),
  'w-xiake/xie-xun': X('coat', 'brace', 'ember', 'gold', { silk: '#3f2f24', guard: 'beast' }), 'w-xiake/miejue': X('kasaya', 'draw', 'sword', 'snow', { guard: 'leaf' }),
  'w-xiake/yang-guo': X('coat', 'brace', 'feather', 'azure', { arms: 'heavy', silk: '#234a5c', trim: '#c9d4d8', guard: 'feather', torn: false, underRobe: '#d9e2e4' }),
  'w-xiake/xiao-longnv': X('robe', 'flow', 'butterfly', 'snow', { trim: '#a9cfe4', guard: 'leaf' }), 'w-xiake/li-mochou': X('robe', 'flow', 'ember', 'gold', { guard: 'leaf', silk: '#d89a30' }),
  'w-xiake/jinlun': X('kasaya', 'spread', 'wheel', 'gold', { guard: 'wing' }), 'w-xiake/xiao-feng': X('coat', 'spread', 'dragon', 'azure', { silk: '#3a3d46', trim: '#a98a5a', guard: 'beast', fur: '#6f6458', short: false, underRobe: '#c9c4b8' }),
  'w-xiake/xu-zhu': X('kasaya', 'pray', 'ice', 'snow'), 'w-xiake/ding-chunqiu': X('robe', 'hold', 'venom', 'venom', { guard: 'leaf' }),
  'w-xiake/tianshan-tonglao': X('robe', 'spread', 'ice', 'crimson', { guard: 'wing' }), 'w-xiake/li-qiushui': X('robe', 'flow', 'butterfly', 'violet', { guard: 'leaf' }), 'w-xiake/wei-xiaobao': X('robe', 'hold', 'coin', 'gold', { silk: '#d09a2c' }),
  'w-fengyun/man-champ': X('coat', 'draw', 'sword', 'snow', { trim: '#4a5a70', guard: 'wing', underRobe: '#c9d6e4' }), 'w-fengyun/pass-lord': X('robe', 'seal', 'sword', 'azure', { guard: 'wing', silk: '#eef1f8', trim: '#5f94d8' }),
  'w-fengyun/ling-suqiu': X('coat', 'seal', 'dagger', 'snow', { hold: null, silk: '#3f5f66', trim: '#d8dcd0', hat: 'long', longHair: true, guard: null, underRobe: '#e6e8e4' }), 'w-fengyun/duan': X('coat', 'seal', 'star', 'crimson', { hold: null, silk: '#8f2226', trim: '#e6c06a', guard: 'leaf', underRobe: '#f0e6da' }),
  'w-fengyun/chu-liuxiang': X('robe', 'hold', 'petal', 'azure', { guard: 'leaf', trim: '#5fa0cc' }), 'w-fengyun/xiongba': X('coat', 'brace', 'dragon', 'gold', { silk: '#221a30', guard: 'wing', armor: false }),
  'w-fengyun/nie-feng': X('coat', 'draw', 'gale', 'jade', { silk: '#2c6f6c', trim: '#dfeee6', guard: 'feather', underRobe: '#e6efe9' }), 'w-fengyun/bu-jingyun': X('coat', 'spread', 'ember', 'crimson', { guard: 'fang', trim: '#d8482c' }),
  'w-fengyun/di-shitian': X('robe', 'spread', 'ice', 'snow', { guard: 'wing' }), 'w-xiuzhen/zhang-sanfeng': X('robe', 'hold', 'taiji', 'snow', { silk: '#dcdcd2', trim: '#2f3a48', build: '' }), 'w-xiuzhen/sweeping-monk': X('kasaya', 'hold', 'lotus', 'gold', { humble: true }),
  'w-pili/su-huanzhen': X('robe', 'hold', 'lotus', 'violet', { guard: 'leaf', trim: '#c99ac0' }), 'w-pili/yiyeshu': X('kasaya', 'pray', 'lotus', 'gold', { guard: 'wing', silk: '#efe2bc' }), 'w-pili/ye-xiaochai': X('coat', 'draw', 'sword', 'snow', { silk: '#cfd6dc', trim: '#4a6a8a', guard: 'wing', hat: 'tail', hairLong: 1.1, underRobe: '#5a6e84' }),
  'w-pili/longsu': X('robe', 'hold', 'star', 'violet', { guard: 'wing', silk: '#46247a' }), 'w-pili/zhuwen-cangri': X('coat', 'hold', 'ember', 'crimson', { silk: '#7a1c22', trim: '#e6b04a', guard: 'fang', hairLong: 1.1, underRobe: '#1c1418' }),
  'w-pili/kuangdao': X('coat', 'brace', 'gale', 'gold', { short: false, silk: '#4a3a2c', guard: 'wing', underRobe: '#d8ccb4' }), 'w-pili/jianzi': X('robe', 'seal', 'sword', 'snow', { hold: null, guard: 'leaf', trim: '#6f86a0' }),
  'w-pili/fojian': X('kasaya', 'brace', 'lotus', 'gold', { short: false, guard: 'wing' }), 'w-pili/aoxiao': X('coat', 'draw', 'sword', 'azure', { silk: '#2a56a0', trim: '#eef2f6', guard: 'wing', hairLong: 1.1, underRobe: '#eef1f6' }),
  'w-fengyun/wu-ming': X('robe', 'hold', 'note', 'ink', { silk: '#3f444c', trim: '#a9b0b8' }), 'w-fengyun/jue-wushen': X('coat', 'spread', 'void', 'crimson', { guard: 'fang' }),
});

// 門派：[衣色, 襟帶色, 其他]。取自各派在遊戲裡的身分
const S = (silk, trim, more = {}) => ({ silk, trim, ...more });
export const SECT = Object.freeze({
  tianchao: S('#7a2f2a', '#e6c36a', { armor: true, hat: 'helmet' }), baixiang: S('#e8e2d2', '#c8862c', { hat: 'turban', waist: 'beads' }), fengshan: S('#4a5f7c', '#c9d6e6', { back: 'sword' }),
  xueting: S('#8c5a38', '#e8dcc0', { back: 'flag', short: true }), 'norton-paladins': S('#5f6f8a', '#e6c36a', { armor: true, cape: true, hat: 'helmet' }), 'xueyin-villa': S('#d4e2ea', '#7f9ab0', { fur: '#f0f0ec' }),
  riyue: S('#2a2630', '#c23a2e', { waist: 'token', cape: true }), shaolin: S('#c08a34', '#7d2f22', { role: 'monk', hat: 'bald' }), huashan: S('#4f86a0', '#e8efe8', { back: 'sword', waist: 'tassel' }),
  songshan: S('#8a6f3a', '#3a3530', { waist: 'token' }), taishan: S('#4a5a52', '#d9cfa8', { role: 'daoist', hat: 'jade' }), hengshan2: S('#8f8d86', '#6d5a48', { role: 'monk', hat: 'nun' }), hengshan: S('#5a6f5a', '#c9b98a', { back: 'qin' }),
  qingcheng: S('#3f6f5a', '#d8e0c8', { hat: 'turban' }), fuwei: S('#9a4a34', '#f0dca0', { back: 'flag', short: true }), meizhuang: S('#7a5f8a', '#e8d6dc', { hat: 'futou', hold: 'brush' }), gaibang: S('#7a6a4a', '#a8854a', { patch: true, short: true, hat: 'loose', hold: 'greenstaff' }),
  taohua: S('#5fa08a', '#f2b8c4', { waist: 'flute' }), 'xiake-quanzhen': S('#4a5f78', '#e6e0cc', { role: 'daoist', hat: 'jade', waist: 'bagua' }), quanzhen: S('#4a5f78', '#e6e0cc', { role: 'daoist', hat: 'jade', waist: 'bagua' }),
  mingjiao: S('#e6dfd0', '#c8402a', { waist: 'flame', hat: 'turban' }), gumu: S('#eef0ee', '#a9c6d0', { ribbon: true, hat: 'long', longHair: true }), lingjiu: S('#6a8fb0', '#f0e6c8', { cape: true, waist: 'ring' }), wudu: S('#3a4a7a', '#d8dce0', { hat: 'silver', waist: 'snake', short: true }),
  xiaoyao: S('#7fb0b8', '#f3f0e0', { hat: 'jade', hold: 'fan', ribbon: true }), murong: S('#d0b468', '#f6ecd0', { hold: 'fan' }), emei: S('#c9c0d0', '#7a5b86', { waist: 'tassel', back: 'sword' }), kongtong: S('#6f5a4a', '#c9a25a', { waist: 'bagua' }),
  baituo: S('#e2dccb', '#6b8f4a', { hat: 'turban', waist: 'snake' }), xingxiu: S('#5f7a3a', '#d9c45a', { back: 'banner', waist: 'pouch' }), shenlong: S('#2f6f6a', '#e6b84f', { waist: 'snake', short: true }), dali: S('#d8b84a', '#7a2f2a', { hat: 'jade', waist: 'jade' }),
  xueshan: S('#c4d6e2', '#4a6f8a', { fur: '#f0f0ec', back: 'sword' }), jinshi: S('#c08a34', '#5a2f1a', { back: 'flag', short: true }), tianxia: S('#2f4f78', '#d9a441', { cape: true, waist: 'token' }), zhonghua: S('#e0dccf', '#4a4f5a', { hat: 'futou' }),
  wushuang: S('#5a6470', '#c9d6e6', { back: 'sword', cape: true }), wushen: S('#4a3a52', '#d9a441', { armor: true, mask: 'half' }), tianmen: S('#d9e6ee', '#7fc4e6', { mask: 'ice', cape: true }), baijian: S('#7f6a52', '#d9dee2', { back: 'twin' }), jinqian: S('#d0a030', '#5a4a2a', { waist: 'coin', hat: 'cap' }),
  wudang: S('#3f4f5f', '#e8e6da', { role: 'daoist', hat: 'jade', back: 'sword', waist: 'bagua' }), 'xiuzhen-shaolin': S('#c08a34', '#7d2f22', { role: 'monk', hat: 'bald' }), penglai: S('#8fc4c8', '#f6ecd0', { hat: 'lotus', ribbon: true }), shushan: S('#4f6fa8', '#e8efe8', { back: 'sword', cape: true, hat: 'jade' }),
  kunlun: S('#a9bcc8', '#4a6a8a', { fur: '#e6e8ea', hat: 'jade' }), sanren: S('#d8d4c4', '#7f6a8a', { hat: 'long', longHair: true, hold: 'fan' }), fomen: S('#d9b45a', '#8f2f22', { role: 'monk', hat: 'buddha', cape: true }), yidu: S('#4a1f2a', '#d8562e', { role: 'demon', hat: 'none', horn: true, cape: true }),
  xuanzong: S('#4a3f6a', '#c9b8e6', { role: 'daoist', hat: 'jade', back: 'qin' }), shenzu: S('#c9c4a8', '#4a8f8a', { hat: 'phoenix', cape: true }), rumen: S('#6a4a8a', '#e6c36a', { hat: 'futou', back: 'books' }), tianmo: S('#2e2338', '#b8402c', { role: 'demon', hat: 'none', horn: true, collar: true, cape: true }),
  daozong: S('#5f4a3a', '#d8dee2', { back: 'twin', hat: 'tail', short: true }), tiandu: S('#3a4a6a', '#e6c36a', { armor: true, cape: true, hat: 'dragon' }),
});
// 頭銜寫得出門派、資料卻沒有掛門派的人
const SECT_WORD = [['shaolin', /少林/], ['wudang', /武當/], ['huashan', /華山/], ['songshan', /嵩山/], ['taishan', /泰山/], ['hengshan2', /恆山/], ['hengshan', /衡山/], ['qingcheng', /青城/], ['riyue', /日月神教|日月教|黑木崖/], ['fuwei', /福威/], ['meizhuang', /梅莊/], ['gaibang', /丐幫/], ['taohua', /桃花島/], ['quanzhen', /全真/], ['mingjiao', /明教/], ['gumu', /古墓/], ['lingjiu', /靈鷲/], ['wudu', /五毒/], ['xiaoyao', /逍遙派/], ['murong', /慕容/], ['emei', /峨嵋/], ['kongtong', /崆峒/], ['baituo', /白駝/], ['xingxiu', /星宿派/], ['shenlong', /神龍/], ['dali', /大理/], ['xueshan', /雪山派/], ['jinshi', /金獅/], ['tianxia', /天下會/], ['zhonghua', /中華閣/], ['wushuang', /無雙城/], ['wushen', /無神絕宮/], ['tianmen', /天門(?!關)/], ['baijian', /拜劍/], ['jinqian', /金錢幫/], ['penglai', /蓬萊/], ['shushan', /蜀山/], ['kunlun', /崑崙/], ['yidu', /異度/], ['tianmo', /魔界/], ['rumen', /儒門/], ['xuanzong', /玄宗/], ['daozong', /刀宗|神刀門/], ['fomen', /佛門/], ['tiandu', /天都/], ['tianchao', /天朝.*(?:禁衛|將|兵)/], ['xueting', /雪亭鏢局|遠安鏢局/], ['xueyin-villa', /雪吟莊/], ['norton-paladins', /聖騎士/]];
export function sectOf(family, title) {
  if (SECT[family]) return family;
  return SECT_WORD.find(([, re]) => re.test(title || ''))?.[0] || null;
}

// ---------- 從外貌描述讀出長相 ----------
const DYE = { 白: '#eceae2', 素: '#e6e2d6', 雪: '#eef1f4', 黑: '#23252e', 玄: '#2a2c36', 墨: '#262a33', 青: '#4f8586', 綠: '#5f9a66', 碧: '#4f9a88', 藍: '#3f6f9f', 紅: '#b03a30', 緋: '#c24a42', 朱: '#b8402c', 絳: '#8f2f34', 紫: '#6a4a8a', 黃: '#d0a040', 灰: '#85837c', 褐: '#7a5a40' };
const CLOTH = /([白素雪黑玄墨青綠碧藍紅緋朱絳紫黃灰褐])(?:色|布|金|綢|緞|羅|紗|衲)?(?:的)?(?:粗布|粗|舊|長|短|道|僧|錦|勁|戰|官|宮|輕|布|繡|常)?(?:[衣袍衫裙裳裝襖衲服])/;
const BODY = [['bent', /佝僂|駝背|弓著背|彎著腰|弓腰|拄著/], ['round', /(?<!不)(?:肥|胖)|圓滾|福態|圓臉|大腹|肚腩/], ['big', /魁梧|魁偉|壯碩|虎背|鐵塔|壯漢|大漢|偉岸|高大|膀大|粗壯|彪形|敦實/], ['small', /矮小|瘦小|五短|矮胖/], ['thin', /瘦(?!小)|枯槁|頎長|修長|纖|窈窕|竹竿|竹槓/]];
const HELD = [['whisk', /拂塵/], ['featherfan', /羽扇/], ['palmfan', /蒲扇|大扇/], ['fan', /摺扇|折扇|紙扇|玉扇|道扇|團扇|搖扇|扇子/], ['broom', /竹掃|掃帚|掃把|掃地/], ['cane', /拐杖|枴杖|拄著|竹杖/], ['book', /捧著?.{0,4}(?:書|卷|冊)|手卷|書卷/], ['brush', /毛筆|判官筆|執筆/], ['beads', /佛珠|念珠/], ['cup', /酒杯|酒盞|茶盞|端著.{0,3}[酒茶]/], ['abacus', /算盤/], ['lantern', /提著.{0,3}燈|燈籠/], ['rod', /釣竿|魚竿|垂釣/], ['hammer', /鐵錘|鐵鎚|大錘/], ['hoe', /鋤頭|鋤/], ['flower', /拈花|花枝|捧花/]];
const CARRY = [['qin', /古琴|抱琴|琴匣|背琴/], ['bow', /大弓|長弓|背弓|弓箭|箭囊/], ['chest', /藥箱|藥簍|藥囊/], ['books', /書箱|書簍|書匣/], ['biggourd', /大葫蘆/], ['umbrella', /紙傘|油傘|背傘/], ['twin', /雙[劍刀]|一刀一劍/], ['sword', /背(?:負|著|後|上).{0,8}[劍刀]/]];
const WAIST = [['gourd', /葫蘆|酒壺|酒囊/], ['flute', /玉簫|洞簫|玉笛|竹笛|長簫/], ['keys', /鑰匙/], ['jade', /玉佩|玉珮/], ['token', /腰牌|令牌/], ['pouch', /藥囊|錦囊|布袋/], ['bell', /銀鈴|鈴鐺/], ['dagger', /匕首|短刀/]];
// 說的是別人：「老方丈的白鬚」「他師父」之類的句子不算自己的長相
const OTHERS = /[^，。；、]*(?:師父|方丈|師兄|師姊|師妹|父親|母親|主人|掌門|幫主|老爺|師祖)(?:的|那)[^，。；、]*/g;
const pick = (list, d) => list.find(([, re]) => re.test(d))?.[0] || '';

export function traitsOf(desc) {
  const d = String(desc || '').replace(OTHERS, '');
  if (!d) return {};
  const t = {};
  const put = (k, v) => { if (v) t[k] = v; };
  put('build', pick(BODY, d));
  put('hold', pick(HELD, d)); put('back', pick(CARRY, d)); put('waist', pick(WAIST, d));
  put('silk', DYE[d.match(CLOTH)?.[1]]);
  if (/白髮|銀髮|鬚髮皆白|鬚髮花白|滿頭白|鶴髮|白鬚|銀髯|白髯|頭髮花白|蒼髮|鬚眉皆白/.test(d) || /老者|老人|老僧|老翁|老婦|老嫗|老尼|老道|年逾|花甲|古稀|[六七八九]旬|[六七八九]十[多來餘]?歲/.test(d)) t.white = true;
  else if (/少年|少女|十[一二三四五六七八九]歲|二十(?:出頭|來歲|多歲|餘歲)|年輕|沙彌|青年|小伙/.test(d)) t.young = true;
  if (/鬚|鬍|髯/.test(d)) t.beard = /三綹|長鬚|長髯|垂胸|銀髯|白髯/.test(d) ? 3 : /絡腮|虯|鋼髯|滿臉/.test(d) ? 5 : t.white ? 2 : 1;
  if (/披頭散髮|亂髮|蓬頭|披散/.test(d)) t.hat = 'loose';
  else if (/斗笠/.test(d)) t.hat = 'bamboo';
  else if (/光頭|剃度|戒疤/.test(d)) t.hat = 'bald';
  else if (/兜帽|風帽|斗篷罩/.test(d)) t.hat = 'hood';
  else if (/綸巾|方巾|儒巾|書生|文士/.test(d)) t.hat = 'futou';
  else if (/頭巾|包巾|纏頭/.test(d)) t.hat = 'scarf';
  else if (/高馬尾|馬尾|束髮/.test(d)) t.hat = 'tail';
  if (/披風|斗篷|大氅/.test(d)) t.cape = true;
  if (/狐裘|貂|皮裘|獸皮|虎皮|狼皮/.test(d)) t.fur = '#a08a6a';
  if (/面紗|面幕|輕紗遮/.test(d)) t.mask = 'veil'; else if (/面具/.test(d)) t.mask = 'half'; else if (/蒙面/.test(d)) t.mask = 'cloth';
  if (/鎧|甲冑|鐵甲|重甲/.test(d)) t.armor = true;
  if (/補丁|破爛|襤褸/.test(d)) t.patch = true;
  if (/獨臂|斷臂|右袖空/.test(d)) t.onearm = true;
  if (/短打|勁裝|短褐|短衫|赤膊|捲著褲|挽起/.test(d)) t.short = true;
  return t;
}
