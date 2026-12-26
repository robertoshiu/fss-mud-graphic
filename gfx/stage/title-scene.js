// 武俠版開場畫：黃昏遠山、古亭垂柳、鶴群，一名劍客立於崖前。筆法與舞台共用。

import { clamp } from './util.js';
import { GROUND, MARGIN, paintLandscape } from './landscape.js';
import { createAmbience } from './ambience.js';
import { createLights } from './lights.js';
import { drawFigure, figureColors, POSES } from './figures.js';
import { setInterior } from './indoor.js';
import { drawSplash } from './splash.js';
import { artByKey, onArt } from './gallery.js';
import { sculptReady } from './sculpt/figure.js';

const SCENE = { biome: 'mountain', feature: 'willow', seed: 12, qi: 'thin' };
const SKY = { shichen: 9, night: false, weather: 'clear' };
const HERO = '#4fb8a8';

export function createTitleScene(canvas, running) {
  const ctx = canvas.getContext('2d');
  const ambience = createAmbience();
  const lights = createLights();
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let w = 0, h = 0, dpr = 1, land = null, last = 0, t = 0, acc = 0, raf = 0;

  function size() {
    const nw = canvas.clientWidth, nh = canvas.clientHeight;
    if (!nw || !nh || (nw === w && nh === h && land)) return;
    w = nw; h = nh; dpr = Math.min(1.5, window.devicePixelRatio || 1); shown = -1e9;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    setInterior(SCENE);
    land = paintLandscape({ w, h, dpr, scene: w < 760 ? { ...SCENE, feature: null } : SCENE, sky: SKY });
    const [base, ...rest] = land.layers.splice(0, 3);
    const x = base.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    for (const c of rest) x.drawImage(c, 0, 0);
    land.layers.unshift(base);
    ambience.setup({ w, h, gy: h * GROUND, scene: SCENE, sky: SKY, P: land.P, scale: still.matches ? 0 : 1 });
    lights.setup({ raw: land.lights, w, h, night: land.P.night, sun: ambience.sun });
    draw();
  }

  // 有立體能力時改畫主視覺：巨月、羽劍與迎風的主角。畫一張較費工，依裝置速度決定多久更新一次
  let cost = 0, shown = -1e9;
  function splash() {
    const slim = w < 760, art = slim ? artByKey('標題直', '標題') : artByKey('標題', '標題直'), wait = Math.max(60, cost * 3);
    if (t - shown < wait && t > 0 && shown > 0) return true;
    const t0 = performance.now();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ok = drawSplash(ctx, w, h, { name: '沈', kind: 'player', shape: 'human', tier: 4, realm: 4 }, slim ? { t, cx: w * 0.58, tall: h * 0.58, foot: h * 0.68, mood: 'azure', px: dpr, art, tx: 0.55, ty: 0.2, big: 0.12 } : { t, cx: w * 0.73, tall: h * 1.0, foot: h * 1.13, mood: 'azure', px: dpr, art, tx: 0.72, ty: 0.26, big: 0.15 });
    if (!ok) return false;
    credit(art);
    const g = slim ? ctx.createLinearGradient(0, h * 0.24, 0, h * 0.5) : ctx.createLinearGradient(0, 0, w * 0.6, 0);
    g.addColorStop(slim ? 1 : 0, slim ? 'rgba(4,8,20,.9)' : 'rgba(4,8,20,.8)'); g.addColorStop(slim ? 0 : 1, 'rgba(4,8,20,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    shown = t || 1; cost = cost ? cost * 0.7 + (performance.now() - t0) * 0.3 : performance.now() - t0;
    return true;
  }

  // 插畫的作者名
  let tag = null;
  function credit(art) { const text = art?.credit ? `插畫：${art.credit}` : ''; if (!tag && text && canvas.parentElement) { tag = document.createElement('small'); tag.className = 'art-credit'; canvas.parentElement.append(tag); } if (tag && tag.textContent !== text) tag.textContent = text; }
  onArt((k) => { if (k === null || /^標題/.test(k)) { shown = -1e9; if (running()) draw(); } });

  function draw() {
    if (!land) return;
    const rich = splash();
    canvas.parentElement?.classList.toggle('splash', rich);
    if (rich) return;
    const P = land.P, slim = w < 760, s = t / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(land.layers[0], -MARGIN, 0, land.W, h);
    ambience.drawBack(ctx, t);
    lights.draw(ctx, t, h * 0.9);
    const colors = (x) => figureColors(P, HERO, lights.at(x));
    // 鶴群
    if (!still.matches) {
      for (let i = 0; i < 3; i++) {
        const cx = ((s * 17 + i * 74 + w * 0.3) % (w * 1.4)) - w * 0.2;
        const cy = h * (0.14 + i * 0.04) + Math.sin(s * 0.5 + i) * 8;
        const cs = Math.min(h * 0.055, 40);
        drawFigure(ctx, { shape: 'bird', name: '白鶴', phase: i }, { x: cx, y: cy + cs, size: cs, dir: 1, t, shadow: false, pose: { ...POSES.idle, wing: 0.55 + 0.42 * Math.sin(s * 3.2 + i * 1.7), lean: 0.1 }, colors: colors(cx) });
      }
    }
    // 劍客
    const mx = w * (slim ? 0.88 : 0.77);
    const ms = slim ? Math.min(h * 0.11, w * 0.22) : h * 0.36;
    const my = h * (slim ? 0.19 : GROUND + 0.085);
    if (slim) {
      // 直式畫面：面板占了下半部，讓劍客站在上方伸出來的崖石上
      const r = ctx.createLinearGradient(0, my - 8, 0, my + h * 0.1);
      r.addColorStop(0, P.depth(0.12)); r.addColorStop(1, 'rgba(8,12,20,0)');
      ctx.fillStyle = r;
      ctx.beginPath();
      ctx.moveTo(w + 4, my - 3); ctx.lineTo(w * 0.86, my); ctx.lineTo(w * 0.76, my + 2); ctx.lineTo(w * 0.77, my + 7); ctx.lineTo(w * 0.87, my + h * 0.025); ctx.lineTo(w * 0.94, my + h * 0.07); ctx.lineTo(w + 4, my + h * 0.09);
      ctx.closePath(); ctx.fill();
    }
    const L = lights.at(mx);
    drawFigure(ctx, { shape: 'human', kind: 'player', name: '沈', tier: 1, weapon: 'sword' }, { x: mx, y: my, size: ms, dir: -1, t: still.matches ? 0 : t, pose: POSES.idle, colors: figureColors(P, HERO, L), shade: L.shade });
    ambience.drawFront(ctx, t);
    ctx.drawImage(land.layers[1], -MARGIN, 0, land.W, h);
    // 文字那一側與下緣壓暗
    const g = ctx.createLinearGradient(0, 0, w * (slim ? 1.8 : 0.66), 0);
    g.addColorStop(0, 'rgba(6,14,16,.74)'); g.addColorStop(1, 'rgba(6,14,16,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const b = ctx.createLinearGradient(0, h * 0.5, 0, h);
    b.addColorStop(0, 'rgba(6,14,16,0)'); b.addColorStop(1, 'rgba(6,14,16,.82)');
    ctx.fillStyle = b; ctx.fillRect(0, h * 0.5, w, h * 0.5);
  }

  function frame(ts) {
    raf = 0;
    if (!running()) { last = 0; return; }
    raf = requestAnimationFrame(frame);
    if (document.hidden) { last = 0; return; }
    const dt = clamp(ts - (last || ts - 16), 0, 100);
    last = ts; acc += dt;
    if (acc < 32) return; // 每秒 30 格就夠
    t += acc; acc = 0;
    draw();
  }

  new ResizeObserver(size).observe(canvas);
  return {
    start() {
      size();
      if (!raf && !still.matches) raf = requestAnimationFrame(frame);
      else draw();
    },
  };
}
