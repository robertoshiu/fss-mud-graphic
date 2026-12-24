// 標題畫面：星空動畫、角色清單、建立角色（天賦滑桿、出身卡片）、匯入存檔。

import { REALMS } from '../core/realms.js';
import { ED, WUXIA, T } from './edition.js';
import { drawToken, sealChar } from './tokens.js';
import { iconSvg } from './icons.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(T(s) ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export class Title {
  constructor(game, { onPlay }) {
    this.game = game;
    this.onPlay = onPlay;
    this.gender = 'male';
    this.origin = 'commoner';
    this.sky = $('#title-sky');
    this.running = false;
    this.skyResize = null;
    this.onWindowResize = () => this.skyResize?.();
    window.addEventListener('resize', this.onWindowResize);
    this.bind();
    $('#btn-new').innerHTML = `${iconSvg('sparkles')}<span>建立新角色</span>`;
    $('#btn-paste').innerHTML = `${iconSvg('clipboard')}<span>貼上存檔</span>`;
    const fileLabel = $('.file-btn');
    const fileInput = $('#file-import');
    if (fileLabel && fileInput) {
      fileLabel.innerHTML = `${iconSvg('download')}<span>匯入存檔檔案</span>`;
      fileLabel.appendChild(fileInput);
    }
  }

  show(note = '') {
    $('#title').hidden = false;
    $('#game').hidden = true;
    $('#create').hidden = true;
    $('#title-main').hidden = false;
    $('#text-picker').hidden = true;
    $('#title-note').textContent = note || (this.game.storage.persistent ? '進度存在這個瀏覽器的 localStorage 裡。' : '這個瀏覽器不允許 localStorage，關掉頁面後進度不會保留。');
    this.renderChars();
    if (!this.running) {
      this.running = true;
      this.animate();
    }
  }

  hide() {
    $('#title').hidden = true;
    this.running = false;
  }

  renderChars() {
    const st = this.game.storage;
    const list = st.listPlayers();
    const box = $('#char-list');
    box.innerHTML = '';
    if (!list.length) box.innerHTML = `<div class="char-empty">還沒有角色。建立一個，從${WUXIA ? '柳溪鎮' : '星墜村'}開始你的旅程吧。</div>`;
    for (const c of list) {
      box.appendChild(this.charButton(c, '繼續 ›', () => this.play(() => this.game.login(c.id))));
    }
    // 每次登入標題都留著「從文字版讀取存檔」；選單打開時再讀最新的文字版存檔清單。
    const text = st.listTextPlayers ? st.listTextPlayers() : [];
    $('#btn-import-text').hidden = false;
    $('#btn-import-text').innerHTML = `${iconSvg('download')}<span>從文字版讀取存檔${text.length ? `（${text.length}）` : ''}</span>`;
  }

  charButton(c, goLabel, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'char';
    const cv = document.createElement('canvas');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = cv.height = 48 * dpr;
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);
    drawToken(ctx, { kind: 'player', role: 'self', glyph: sealChar(c.name), ring: '#ffd36a' }, 24, 23, 19);
    b.appendChild(cv);
    const names = c.families && typeof c.families === 'object'
      ? [...new Set(Object.values(c.families).map((s) => this.game.world.ed.families[s?.family]?.name).filter(Boolean))]
      : [];
    const fam = names.length ? names.join('、') : this.game.world.ed.families[c.family]?.name || '無門無派';
    const loc = this.game.world.room(c.location)?.name || '';
    b.insertAdjacentHTML('beforeend', `<div><div class="nm">${esc(c.name)} <span class="muted">${esc(c.id)}</span></div>
      <div class="meta">${esc(ED.realmNames ? ED.realmNames[c.realm || 0] : REALMS[c.realm]?.name || '')}・${esc(fam)}・經驗 ${Number(c.exp || 0).toLocaleString()}${loc ? `・${esc(loc)}` : ''}</div></div><div class="go">${esc(goLabel)}</div>`);
    b.addEventListener('click', onClick);
    return b;
  }

  renderTextPicker() {
    const st = this.game.storage;
    const box = $('#text-save-list');
    box.innerHTML = '';
    if (!st.persistent) {
      box.innerHTML = '<p class="char-empty">這個瀏覽器不允許 localStorage，沒有辦法讀取文字版存檔。</p>';
      return;
    }
    const list = st.listTextPlayers ? st.listTextPlayers() : [];
    if (!list.length) {
      box.innerHTML = '<p class="char-empty">這個瀏覽器（同網域）裡還沒有文字版存檔。先在文字版建立角色並存檔，再回來這裡讀取。</p>';
      return;
    }
    const have = new Set(st.listPlayers().map((x) => x.id));
    for (const c of list) {
      box.appendChild(this.charButton(c, have.has(c.id) ? '覆蓋並讀取 ›' : '讀取 ›', () => {
        this.play(async () => {
          st.importTextSave(c.id, { overwrite: true });
          await this.game.login(c.id);
        });
      }));
    }
  }

  toggleTextPicker() {
    const el = $('#text-picker');
    if (!el.hidden) {
      this.show();
      return;
    }
    $('#paste-box').hidden = true;
    el.hidden = false;
    this.renderTextPicker();
    el.scrollIntoView({ block: 'nearest' });
  }

  async play(fn) {
    try {
      await fn();
      this.hide();
      this.onPlay();
    } catch (e) {
      $('#title-note').textContent = e.message || String(e);
      $('#create-err').textContent = e.message || String(e);
    }
  }

  bind() {
    $('#btn-new').addEventListener('click', () => {
      $('#title-main').hidden = true;
      $('#create').hidden = false;
      $('#create-err').textContent = '';
      this.renderOrigins();
      this.updateGifts();
      $('#c-id').focus();
    });
    $('#create-back').addEventListener('click', () => this.show());
    $('#btn-import-text').addEventListener('click', () => this.toggleTextPicker());
    $('#text-picker-close').addEventListener('click', () => this.show());
    const importSave = (text) => {
      try {
        const id = this.game.storage.importPlayer(text.trim());
        this.show(`已匯入角色 ${id}。`);
        return true;
      } catch (err) {
        this.show(err instanceof SyntaxError ? '存檔文字不完整，請整段複製再貼上。' : err.message || '匯入失敗。');
        return false;
      }
    };
    $('#file-import').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (f) importSave(await f.text());
    });
    // 沒辦法下載檔案的環境（嵌入式頁面、部分 App 內瀏覽器）用複製貼上搬存檔
    $('#btn-paste').addEventListener('click', () => {
      $('#text-picker').hidden = true;
      $('#paste-box').hidden = false;
      $('#paste-text').focus();
    });
    $('#paste-cancel').addEventListener('click', () => ($('#paste-box').hidden = true));
    $('#paste-ok').addEventListener('click', () => {
      if (importSave($('#paste-text').value)) {
        $('#paste-text').value = '';
        $('#paste-box').hidden = true;
      }
    });
    document.querySelectorAll('[data-gender]').forEach((b) => b.addEventListener('click', () => {
      this.gender = b.dataset.gender;
      document.querySelectorAll('[data-gender]').forEach((x) => x.classList.toggle('on', x === b));
    }));
    document.querySelectorAll('.gift input').forEach((inp) => inp.addEventListener('input', () => this.updateGifts(inp)));
    $('#gift-rand').addEventListener('click', () => {
      let v;
      for (;;) {
        v = [0, 0, 0].map(() => 10 + Math.floor(Math.random() * 21));
        const last = 80 - v[0] - v[1] - v[2];
        if (last >= 10 && last <= 30) {
          v.push(last);
          break;
        }
      }
      document.querySelectorAll('.gift input').forEach((inp, i) => (inp.value = v[i]));
      this.updateGifts();
    });
    $('#create').addEventListener('submit', (e) => {
      e.preventDefault();
      const gift = this.gifts();
      const id = $('#c-id').value.trim().toLowerCase();
      const name = $('#c-name').value.trim();
      $('#create-err').textContent = '';
      this.play(() => this.game.create({ id, name, gender: this.gender, gift, origin: this.origin }));
    });
  }

  gifts() {
    return [...document.querySelectorAll('.gift input')].map((i) => Number(i.value));
  }

  // 拉動一條滑桿時，自動從其他項目扣回，讓總和維持 80
  updateGifts(changed) {
    const inputs = [...document.querySelectorAll('.gift input')];
    if (changed) {
      let over = this.gifts().reduce((a, b) => a + b, 0) - 80;
      for (let guard = 0; over !== 0 && guard < 200; guard++) {
        const others = inputs.filter((i) => i !== changed && (over > 0 ? Number(i.value) > 10 : Number(i.value) < 30));
        if (!others.length) break;
        const pick = others.sort((a, b) => (over > 0 ? Number(b.value) - Number(a.value) : Number(a.value) - Number(b.value)))[0];
        pick.value = Number(pick.value) + (over > 0 ? -1 : 1);
        over += over > 0 ? -1 : 1;
      }
    }
    inputs.forEach((i) => (i.parentElement.querySelector('b').textContent = i.value));
    const left = 80 - this.gifts().reduce((a, b) => a + b, 0);
    $('#gift-left').textContent = left;
    $('#gift-left').classList.toggle('bad', left !== 0);
  }

  renderOrigins() {
    const box = $('#origins');
    box.innerHTML = '';
    for (const [k, o] of Object.entries(ED.origins)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `origin ${k === this.origin ? 'on' : ''}`;
      b.innerHTML = `<b>${esc(o.name)}</b><small>${esc(o.desc)}</small>`;
      b.addEventListener('click', () => {
        this.origin = k;
        box.querySelectorAll('.origin').forEach((x) => x.classList.toggle('on', x === b));
      });
      box.appendChild(b);
    }
  }

  // 星空與彗星
  animate() {
    const cv = this.sky;
    const ctx = cv.getContext('2d');
    let stars = [];
    let W = 0;
    let H = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = cv.clientWidth;
      H = cv.clientHeight;
      cv.width = W * dpr;
      cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = Array.from({ length: Math.round((W * H) / 1800) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.5 + 0.2, t: Math.random() * 7, s: Math.random() * 0.15 + 0.02 }));
    };
    this.skyResize = resize;
    resize();
    // 武俠版：月夜遠山，薄霧慢慢飄
    const ink = (now) => {
      if (!this.running) return;
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#0a1a20');
      sky.addColorStop(0.55, '#17393d');
      sky.addColorStop(1, '#0a1517');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      const mx = W * 0.82;
      const my = H * 0.2;
      const halo = ctx.createRadialGradient(mx, my, 20, mx, my, 190);
      halo.addColorStop(0, 'rgba(244,234,200,0.34)');
      halo.addColorStop(1, 'rgba(244,234,200,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(mx - 190, my - 190, 380, 380);
      ctx.fillStyle = '#f1e6c4';
      ctx.beginPath();
      ctx.arc(mx, my, 34, 0, Math.PI * 2);
      ctx.fill();
      for (const s of stars) {
        if (s.y > H * 0.5) continue;
        ctx.globalAlpha = 0.25 + 0.4 * Math.abs(Math.sin(now / 1500 + s.t));
        ctx.fillStyle = '#e9dcb8';
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }
      ctx.globalAlpha = 1;
      for (const [base, amp, len, col, seed] of [[0.62, 0.2, 260, '#1d4649', 1], [0.74, 0.17, 190, '#14353a', 4], [0.88, 0.15, 140, '#0b2024', 9]]) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x <= W + 16; x += 16) {
          const q = x / len + seed;
          ctx.lineTo(x, H * (base - amp * (0.5 + 0.3 * Math.sin(q) + 0.15 * Math.sin(q * 2.7 + seed) + 0.05 * Math.sin(q * 7))));
        }
        ctx.lineTo(W + 16, H);
        ctx.fill();
        const fx = ((now / 60 + seed * 300) % (W + 900)) - 450;
        const fog = ctx.createRadialGradient(0, 0, 10, 0, 0, 420);
        fog.addColorStop(0, 'rgba(190,220,214,0.1)');
        fog.addColorStop(1, 'rgba(190,220,214,0)');
        ctx.save();
        ctx.translate(fx, H * base);
        ctx.scale(1, 0.16);
        ctx.fillStyle = fog;
        ctx.fillRect(-420, -420, 840, 840);
        ctx.restore();
      }
      requestAnimationFrame(ink);
    };
    const draw = (now) => {
      if (!this.running) return;
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#05070f');
      g.addColorStop(0.6, '#0c1430');
      g.addColorStop(1, '#1a1530');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const neb = ctx.createRadialGradient(W * 0.75, H * 0.3, 10, W * 0.75, H * 0.3, W * 0.5);
      neb.addColorStop(0, 'rgba(127,209,255,0.12)');
      neb.addColorStop(1, 'rgba(127,209,255,0)');
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, W, H);
      for (const s of stars) {
        s.x -= s.s;
        if (s.x < 0) s.x += W;
        ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(now / 1200 + s.t));
        ctx.fillStyle = '#dbe8ff';
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }
      ctx.globalAlpha = 1;
      const t = (now / 14000) % 1;
      const cx = W * (1.15 - t * 1.4);
      const cy = H * (0.08 + t * 0.4);
      const tail = ctx.createLinearGradient(cx, cy, cx + 260, cy - 90);
      tail.addColorStop(0, 'rgba(255,236,190,0.9)');
      tail.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.strokeStyle = tail;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + 260, cy - 90);
      ctx.stroke();
      ctx.fillStyle = '#fff8e0';
      ctx.shadowColor = '#ffd36a';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(WUXIA ? ink : draw);
  }
}
