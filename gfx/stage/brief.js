// 繪圖說明：把遊戲裡的外貌描述與選角設計寫成一段話，交給畫師或繪圖工具。
import { CAST } from './cast.js';
import { outfitOf } from './wardrobe.js';
import { cleanName } from './gallery.js';
import { moodOf, themeOf } from './splash.js';

const HAT = { loose: '披散長髮', tail: '高束馬尾、金冠束髮', long: '長髮披背、細金額飾', mane: '蓬亂狂放的長髮', futou: '軟腳幞頭', jade: '小金冠束髮', dragon: '龍紋金冠', phoenix: '羽狀華冠', lotus: '蓮花冠', flower: '挽髻，鬢邊簪紅花', ringlet: '雙髻，金環束髮', turban: '纏頭巾', hood: '兜帽', nun: '尼帽', buddha: '五佛冠', dish: '光頭，頭頂微陷', silver: '銀飾頭冠', pearl: '綴明珠的帽子', horned: '帶角的頭盔', veilhat: '垂紗帷帽', knot: '束髮髻', band: '髮帶束髮', bald: '光頭', bamboo: '斗笠', helmet: '紅纓頭盔', cap: '小帽', official: '烏紗帽', crown: '髮冠', pins: '盤髻，插髮簪', buns: '兩個小髻', scarf: '頭巾' };
const BUILD = { big: '魁梧', thin: '修長清瘦', round: '圓胖', bent: '年邁微駝', small: '矮小', girl: '八九歲女童的身形' };
const BEARD = { 1: '短鬚', 2: '長白鬚', 3: '三綹長鬚', 4: '兩撇小鬍子', 5: '濃密虯髯' };
const ITEM = { sword: '背負長劍', twin: '背負一刀一劍', heavy: '背負無鋒的玄鐵重劍', bow: '背負大弓與箭囊', biggourd: '背著朱紅大葫蘆', chest: '背著藥箱', books: '背著書箱', qin: '背著古琴', wheels: '背後五枚金屬輪', flag: '背插鏢旗', banner: '背插長旗', umbrella: '背著油紙傘', gourd: '腰掛酒葫蘆', flute: '腰插玉簫', keys: '腰掛一串鑰匙', jade: '腰繫玉佩', token: '腰掛令牌', beads: '佛珠', bagua: '腰掛八卦鏡', flame: '腰繫火焰令', snake: '腰纏小蛇', ring: '腰繫金環', pouch: '腰掛藥囊', dagger: '腰插匕首', tassel: '腰垂流蘇', coin: '腰掛銅錢', bell: '腰掛銀鈴',
  jadeflute: '手持玉簫', fan: '手持摺扇', featherfan: '手搖鵝毛羽扇', palmfan: '手拿蒲扇', whisk: '手執拂塵', broom: '手握竹掃帚', cane: '拄著拐杖', pole: '抱著長棍', greenstaff: '手持翠綠竹棒', snakestaff: '手持雙蛇纏繞的鐵杖', yoke: '肩挑兩籃貨物', branch: '拿著樹枝', needle: '拈著繡花針與紅線', cup: '拿著酒杯', drumstick: '拿著雞腿', camellia: '拈著茶花', flower: '拈著花', flameblade: '掌中燃著火焰刀', carving: '拿著木雕與小刀', dice: '拋著骰子', brush: '拿著毛筆', book: '捧著書卷', abacus: '拿著算盤', lantern: '提著燈籠', rod: '拿著釣竿', erhu: '拉著胡琴', hammer: '握著鐵錘', hoe: '扛著鋤頭' };
const FLAG = [['cape', '披風'], ['fur', '毛皮領'], ['armor', '鎧甲'], ['collar', '高立領'], ['ribbon', '長飄帶'], ['streamer', '白色長綾'], ['patch', '衣服滿是補丁'], ['torn', '衣衫破損'], ['open', '衣襟敞開'], ['onearm', '右袖空垂，獨臂'], ['kirin', '左臂覆滿赤色麒麟鱗'], ['wolf', '胸口狼頭刺青'], ['chain', '腕上斷鍊'], ['scar', '右頰刀疤'], ['blind', '雙目失明、閉著眼'], ['urna', '額間紅色佛印'], ['pale', '膚色蒼白'], ['horn', '頭生雙角'], ['spikes', '內穿軟猬甲']];
const GUARD = { wing: '上揚的金邊護肩', fang: '尖牙狀的金邊護肩', leaf: '小巧的金邊護肩', feather: '層疊羽片的護肩', beast: '獸首護肩' };
const THEME = { sword: '羽毛般的光劍', dagger: '飛刀', dragon: '一條光龍', ember: '烈焰', ice: '冰晶與雪花', lotus: '發光的蓮花與佛光', petal: '漫天花瓣', willow: '飄落的柳葉', leaf: '飄落的草葉', butterfly: '光蝶', venom: '毒霧與毒蝶', gale: '風刃', note: '音波漣漪', star: '星辰連線', void: '黑色氣團', taiji: '太極光圖', wheel: '旋轉的金輪', coin: '金錢', thread: '紅線與繡花針', feather: '巨大的羽毛', talisman: '符紙' };
const MOOD = { azure: '冷藍', jade: '青碧', violet: '紫', crimson: '赤紅', gold: '金', snow: '霜白', venom: '毒綠', ink: '水墨灰' };
const MASK = { veil: '白綢面幕遮住下半臉', half: '半截面具', ice: '冰晶面具', cloth: '蒙面布' };

// 色碼 → 說得出口的顏色
export function colorName(hex) {
  const n = parseInt(String(hex).slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 510, s = hi === lo ? 0 : (hi - lo) / (255 - Math.abs(hi + lo - 255));
  if (l > 0.86) return s < 0.35 ? '白' : '極淺的素色'; if (l < 0.14) return '玄黑'; if (s < 0.13) return l > 0.6 ? '淺灰' : '深灰';
  const d = hi - lo, h = 60 * (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4), tone = l > 0.68 ? '淺' : l < 0.32 ? '深' : '';
  return tone + (h < 16 || h >= 345 ? '紅' : h < 42 ? (l < 0.45 ? '褐' : '橙') : h < 66 ? '金黃' : h < 90 ? '黃綠' : h < 160 ? '綠' : h < 195 ? '青' : h < 250 ? '藍' : h < 295 ? '紫' : '紫紅');
}
const STYLE = '風格：東方仙俠遊戲主視覺的插畫，厚塗筆觸、半寫實五官、髮絲與布料細節清楚；夜空或雲海為底，用發光的靈氣帶出動勢，長髮與飄帶迎風，金屬飾物有高光。';
const RULE = '請畫成原創造型，不要模仿任何現有遊戲、動畫或真人演員的長相，也不要出現文字、標誌或浮水印。';
const WIDE = '構圖：橫式 16:9，至少 1600×900。人物從頭到膝，臉在畫面上方三分之一、水平位置偏右約六到七成；左側三分之一留暗，之後會疊上名號。也可以只畫人物、背景透明的 PNG，遊戲會自動配上夜空與劍氣。';
const TALL = '構圖：直式 9:16，至少 1080×1920。人物在畫面上半，臉約在由上往下兩成的位置；下半部留暗，之後會疊上標題與按鈕。';

function look(a) {
  const f = outfitOf(a), out = [];
  out.push(`${a.female ? '女性' : '男性'}${BUILD[f.build] ? `，體型${BUILD[f.build]}` : ''}`);
  out.push(`${f.white ? '白髮，' : f.hair ? `${colorName(f.hair)}色頭髮，` : '黑髮，'}${HAT[f.hat] || '束髮'}${f.beard && !a.female ? `，${BEARD[f.beard]}` : ''}`);
  out.push(`${colorName(f.silk)}色${f.short ? '短打勁裝' : f.coat ? '前後開衩的戰袍，內襯百褶長衣' : f.role === 'monk' ? '僧袍' : f.mantle ? '廣袖仙袍，肩披兩層花瓣形雲肩' : '長袍'}，${colorName(f.trim)}色鑲邊`);
  const more = [GUARD[f.guard], f.kasaya ? '斜披紅底金格袈裟' : '', f.disc ? '圓盤金屬腰飾' : '', ...FLAG.filter(([k]) => f[k]).map(([, t]) => t), MASK[f.mask], ITEM[f.back], ITEM[f.waist], ITEM[f.hold]].filter(Boolean);
  if (more.length) out.push(more.join('、'));
  return out.join('；');
}
// a：舞台用的人物資料；info：{ title, desc }
export function briefOf(a, { title = '', desc = '' } = {}) {
  const who = a.kind === 'player' ? `遊戲主角（${a.female ? '女' : '男'}）${a.realm >= 4 ? '，已臻高深境界' : '，初入江湖的年輕俠客'}` : `${cleanName(a.name)}${title ? `（${cleanName(title)}）` : ''}`;
  const extra = a.kind === 'player' ? '腰間圓形羅盤腰飾，金邊護肩與束袖，內襯白色百褶長衣。' : '';
  return [`角色：${who}。`, desc ? `遊戲裡的描述：${cleanName(desc)}` : '', `造型要點：${look(a)}。${extra}`, `氛圍：${MOOD[moodOf(outfitOf(a))]}色調，身邊環繞${THEME[themeOf(outfitOf(a), a.female)]}。`, STYLE, WIDE, RULE].filter(Boolean).join('\n');
}
export const titleBrief = (tall) => [`標題主視覺（${tall ? '直式，手機用' : '橫式，電腦用'}）：武俠單機遊戲《壬申羅盤令》。一名持劍俠客立於夜色山巔，身後巨月，腰間懸著刻滿天干地支的黃銅羅盤，衣袂與長髮迎風。`, STYLE, tall ? TALL : WIDE.replace('從頭到膝', '大半身，姿勢有張力').replace(/也可以只畫.*$/, ''), RULE].join('\n');

// 固定欄位：標題、主角、六十位要角。get(id) 回傳 { name, title, desc, gender }
export function fixedSlots(get) {
  const hero = (female, realm) => ({ kind: 'player', name: '柳無名', shape: 'human', female, realm, tier: Math.min(4, realm) });
  const list = [
    { key: '標題', group: '標題與主角', note: '橫式，電腦標題畫面', brief: titleBrief(false) }, { key: '標題直', group: '標題與主角', note: '直式，手機標題畫面', brief: titleBrief(true) },
    ...[['主角男', false, 0, '第一到第四境'], ['主角女', true, 0, '第一到第四境'], ['主角男-5', false, 4, '第五境起；沒放就沿用上面那張'], ['主角女-5', true, 4, '第五境起；沒放就沿用上面那張']].map(([key, f, r, note]) => ({ key, group: '標題與主角', note, actor: hero(f, r), brief: briefOf(hero(f, r)) })),
  ];
  for (const id of Object.keys(CAST)) {
    const p = get(id);
    if (!p) continue;
    const actor = { name: cleanName(p.name), shape: 'human', kind: 'npc', female: p.gender === 'female', cast: id };
    list.push({ key: actor.name, group: '要角', note: cleanName(p.title), actor, brief: briefOf(actor, p) });
  }
  return list;
}
