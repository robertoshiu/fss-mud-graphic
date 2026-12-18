// 圖形版入口：把遊戲外殼、地圖、戰鬥畫面、介面與標題畫面接起來，跑動畫迴圈。

import { Game } from './game.js';
import { MapView } from './mapview.js';
import { Battle } from './battle.js';
import { UI, prefs } from './ui.js';
import { Title } from './title.js';
import { strip, DIR_ALIASES } from '../core/text.js';
import { iconSvg } from './icons.js';

const $ = (s) => document.querySelector(s);

// 快捷列與地圖工具列換成一致的線條圖示（index.html 保留原本的 emoji 作為無 JS 後備）
const HOTBAR_ICONS = {
  inventory: 'bag', skills: 'book', character: 'user', quest: 'scroll', guide: 'compass', hunt: 'target',
  cultivate: 'meditate', atlas: 'globe', nation: 'castle', recall: 'home', settings: 'settings', help: 'help',
};
document.querySelectorAll('.hotbar button').forEach((b) => {
  const key = b.dataset.open || b.dataset.run;
  const slot = b.querySelector('i');
  if (slot && HOTBAR_ICONS[key]) slot.innerHTML = iconSvg(HOTBAR_ICONS[key]);
});
document.querySelectorAll('[data-icon]').forEach((el) => (el.innerHTML = iconSvg(el.dataset.icon)));
const HOTBAR_KEYS = { inventory: 'I', skills: 'K', character: 'C', quest: 'J', guide: 'G', atlas: 'M', nation: 'N', help: 'H' };
document.querySelectorAll('.hotbar button').forEach((b) => {
  const key = b.dataset.open || b.dataset.run;
  if (HOTBAR_KEYS[key]) b.title = `${b.textContent.trim()}（快捷鍵 ${HOTBAR_KEYS[key]}）`;
});
$('#btn-questnav').innerHTML = `${iconSvg('pin')}<span>任務導航</span>`;
$('#btn-center').innerHTML = iconSvg('target');
$('#btn-zoomin').innerHTML = iconSvg('plus');
$('#btn-zoomout').innerHTML = iconSvg('minus');

const game = new Game();
const ui = new UI(game);
const map = new MapView($('#map'), game, {
  onLiving: (l, x, y) => ui.openLivingMenu(l, x, y),
  onSelf: (x, y) => ui.openSelfMenu(x, y),
  onItem: (it, x, y) => ui.openItemMenu(it, x, y, false),
  onRoom: () => ui.lookRoom(),
  onHover: (h, x, y) => ui.mapHover(h, x, y),
});
const battle = new Battle($('#battle'), game, ui);
let playing = false;
let looping = false;

const title = new Title(game, {
  onPlay() {
    $('#game').hidden = false;
    playing = true;
    map.reveal = !!prefs.get('reveal', false);
    map.resize();
    map.recenter();
    ui.roomSig = '';
    ui.hudSig = '';
    requestAnimationFrame(() => (ui.logEl.scrollTop = ui.logEl.scrollHeight));
    if (!looping) {
      looping = true;
      requestAnimationFrame(loop);
    }
  },
});

ui.onPrefs = () => {
  map.reveal = !!prefs.get('reveal', false);
};
game.rivals.enabled = prefs.get('rivals', true) !== false;
ui.onLogout = async () => {
  await game.logout();
};

// ---------- 事件 ----------
const TOAST_RE = /^(獎勵：|【主線】|【懸賞】|【提示】|【國戰】|【萬王】|強化成功|強化失敗|◆|★ 你的|你.*獲得了 \d+ 點經驗|你的「.+」進步了|你完成了師門任務|你渡過了天劫|你突破|【.+ \d+\/\d+】)/;
game.on('text', (t) => {
  ui.log(t);
  battle.pushText(t);
  for (const line of strip(t).split('\n')) {
    const s = line.trim();
    // 新系統的訊息：危險警告、打工、休息、切磋指點、死亡補償
    if (/^⚠ (往 |前方|這條路)/.test(s)) {
      ui.toast(s.replace(/真的要.*$/, '').trim(), 'warn', 7000);
      continue;
    }
    const pay = s.match(/賺到 (\d+) 星團幣/);
    if (pay) {
      ui.toast(`💼 打工賺到 ${pay[1]} 星團幣`, 'gold');
      continue;
    }
    if (/氣血、精神、內力全滿，肚子也飽了/.test(s)) {
      ui.toast('🛏 休息好了：氣血、精神、內力全滿，也吃飽喝足了', 'gold');
      continue;
    }
    if (/^(你在切磋中勝了一場|這一場你輸了，但收穫不小)/.test(s)) {
      ui.toast(`🤺 ${s.length > 90 ? `${s.slice(0, 88)}…` : s}`, 'gold', 8000);
      continue;
    }
    if (/^星團的守護化解了這次死劫/.test(s)) {
      ui.toast(`✨ ${s}`, 'gold', 9000);
      continue;
    }
    if (/^★ 你的/.test(s)) {
      ui.toast(s, 'gold', 9000);
      continue;
    }
    if (!TOAST_RE.test(s)) continue;
    if (s.startsWith('【提示】')) {
      ui.toast(`💡 ${s.slice(4)}`, 'hint', 9000);
      continue;
    }
    const m = s.match(/^你的「(.+)」進步了！目前 (\d+) 級/);
    if (s.startsWith('【國戰】')) {
      const mine = game.player?.nation && game.world.state.nations[game.player.nation]?.name;
      const bad = /沒能守住|殺進了/.test(s) || (mine && s.includes(`攻陷了「${mine}」`));
      ui.toast(`⚔️ ${s.slice(4)}`, bad ? 'warn' : 'gold', 7000);
      continue;
    }
    ui.toast(m ? `📈 ${m[1]} 提升到 ${m[2]} 級` : s.length > 90 ? `${s.slice(0, 88)}…` : s, /獎勵|進步|突破|天劫|◆|強化成功|【萬王】/.test(s) ? 'gold' : /強化失敗/.test(s) ? 'warn' : '');
  }
});
game.on('echo', (line) => {
  if (!DIR_ALIASES[line]) ui.log(`› ${line}\n`, 'echo');
});
game.on('toast', ({ text, kind }) => ui.toast(text, kind));
game.on('danger', (d) => ui.confirmDanger(d));
game.on('closed', () => {
  if (!playing) return;
  playing = false;
  battle.hide();
  ui.closeModal();
  ui.clearLog();
  title.show('已經存檔並離開遊戲。');
});

// 詩號：出場時的直書動畫
const poemQueue = [];
let poemTimer = 0;
game.on('poem', (p) => {
  poemQueue.push(p);
  if ($('#poem').hidden) nextPoem();
});
function nextPoem() {
  const el = $('#poem');
  const p = poemQueue.shift();
  clearTimeout(poemTimer);
  if (!p) {
    el.hidden = true;
    return;
  }
  const lines = p.lines.map((l, i) => `<div class="poem-line" style="animation-delay:${i * 0.55}s">${escapeHtml(l)}</div>`).join('');
  el.innerHTML = `<div class="poem-inner">${lines}<div class="poem-sign" style="animation-delay:${p.lines.length * 0.55}s">——${escapeHtml(p.name)}</div></div>`;
  el.hidden = false;
  poemTimer = setTimeout(nextPoem, p.lines.length * 550 + 3200);
}
$('#poem').addEventListener('click', nextPoem);

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// ---------- 地圖工具列 ----------
$('#btn-center').addEventListener('click', () => map.recenter());
$('#btn-zoomin').addEventListener('click', () => map.setZoom(map.zoom * 1.2));
$('#btn-zoomout').addEventListener('click', () => map.setZoom(map.zoom / 1.2));
$('#btn-questnav').addEventListener('click', () => game.send('travel quest'));
$('#btn-stopwalk').addEventListener('click', () => {
  game.stopWalk();
  if (game.player?.travelling) game.send('stop', { echo: false });
});

// ---------- 鍵盤 ----------
const KEYS = {
  ArrowUp: 'north', ArrowDown: 'south', ArrowLeft: 'west', ArrowRight: 'east', w: 'north', s: 'south', a: 'west', d: 'east',
  Numpad8: 'north', Numpad2: 'south', Numpad4: 'west', Numpad6: 'east', Numpad7: 'northwest', Numpad9: 'northeast', Numpad1: 'southwest', Numpad3: 'southeast',
  PageUp: 'up', PageDown: 'down',
};
const OPEN = { i: 'inventory', k: 'skills', j: 'quest', g: 'guide', m: 'atlas', n: 'nation', c: 'character', h: 'help' };
document.addEventListener('keydown', (e) => {
  if (!playing) return;
  if (e.key === 'Escape') {
    ui.closePop();
    ui.closeModal();
    if (!$('#poem').hidden) nextPoem();
    return;
  }
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('#modal').hidden) return;
  if (battle.active && /^[1-6]$/.test(e.key)) {
    const btn = [...document.querySelectorAll('#battle .bt-actions button.pf:not(.cd)')][Number(e.key) - 1];
    if (btn) {
      e.preventDefault();
      btn.click();
      return;
    }
  }
  if (e.key === 'Enter') {
    e.preventDefault();
    ui.setTab('logbox');
    $('#cmd').focus();
    return;
  }
  const dir = KEYS[e.code] || KEYS[e.key] || (e.code.startsWith('Numpad') ? null : KEYS[e.key.toLowerCase()]);
  if (dir) {
    e.preventDefault();
    const room = game.player?.room();
    if (room?.exits[dir]) {
      game.stopWalk();
      game.send(dir, { echo: false });
    }
    return;
  }
  const k = e.key.toLowerCase();
  if (OPEN[k]) {
    e.preventDefault();
    ui.open(OPEN[k]);
  } else if (k === 'l') ui.lookRoom();
});

// ---------- 動畫迴圈 ----------
function loop(now) {
  if (playing && game.player) {
    try {
      map.frame(now);
      ui.updateHud();
      ui.updateRoom(now);
      battle.update(now);
      $('#walking').hidden = !(game.walking || game.player.travelling);
    } catch (e) {
      console.error(e);
    }
  }
  requestAnimationFrame(loop);
}

// ---------- 視窗大小（iOS 虛擬鍵盤）----------
const vv = window.visualViewport;
function fitViewport() {
  if (vv) document.body.style.setProperty('--app-h', `${Math.round(vv.height)}px`);
  if (vv && vv.offsetTop) window.scrollTo(0, 0);
}
if (vv) {
  vv.addEventListener('resize', fitViewport);
  vv.addEventListener('scroll', fitViewport);
}
fitViewport();
const fs = prefs.get('fs');
if (fs) document.documentElement.style.setProperty('--fs', `${fs}px`);

game.boot().then(() => title.show());
window.FSS_GFX = { game, map, ui };
