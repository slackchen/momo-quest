// =====================================================================
//  background.js — 运行时背景渲染：天空 / 天体 / 视差层 / 天气 / 前景 / 光照
// =====================================================================
'use strict';

const Background = {
  wp: [],                 // 天气粒子（屏幕空间）
  flash: 0, nextFlash: 300, bolt: null,
  lcanvas: null, lctx: null, fgCache: {},
  stars: null,

  reset() { this.wp.length = 0; this.nextFlash = 240 + (Math.random() * 400 | 0); this.flash = 0; },

  draw(ctx, g) {
    const theme = g.level.theme, bg = Art.bg[theme], cam = g.cam, time = g.time;
    const camY = cam.y || 0;                       // 界面用的简化相机可能没有 y
    // 天空（超出部分用最底色补齐）
    ctx.fillStyle = theme === 'cave' ? '#17122c' : '#e6f7ff';
    ctx.fillRect(0, 0, VW, VH);
    ctx.drawImage(bg.sky, 0, -Math.round(camY * 0.05));
    this.drawCelestial(ctx, g, bg);
    if (bg.aurora) this.drawAurora(ctx, time);
    if (bg.rainbow) this.drawRainbow(ctx, cam, time);
    for (const L of bg.layers) {
      const w = L.img.width;
      const off = U.wrap(Math.round(cam.rx * L.factor + time * L.auto), w);
      const y = L.y - Math.round(camY * L.vfactor);
      ctx.drawImage(L.img, -off, y);
      if (w - off < VW) ctx.drawImage(L.img, w - off, y);
      if (L.base && y + L.img.height < VH) { ctx.fillStyle = L.base; ctx.fillRect(0, y + L.img.height, VW, VH - y - L.img.height); }   // 深渊下方继续延伸
    }
    if (bg.lightning) this.drawLightning(ctx, g);
  },

  drawCelestial(ctx, g, bg) {
    const s = bg.sun, time = g.time, cam = g.cam;
    if (bg.stars) {
      if (!this.stars) { this.stars = []; const r = RNG(7); for (let i = 0; i < bg.stars; i++) this.stars.push([r() * VW, r() * 150, 1 + r() * 1.5]); }
      ctx.fillStyle = '#fff3d0';
      for (const [x, y, tw] of this.stars) if (Math.sin(time * 0.05 * tw + x) > -0.2) ctx.fillRect((x - cam.rx * 0.01) | 0, y | 0, 1, 1);
    }
    if (!s) return;
    const x = Math.round(s.x - cam.rx * 0.015), y = Math.round(s.y - cam.y * 0.03);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55 + Math.sin(time * 0.03) * 0.06;
    const gr = s.moon ? 70 : 96;
    ctx.drawImage(glowSprite(s.glow, 64), x - gr / 2, y - gr / 2, gr, gr);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    if (s.moon) {
      const p = this.moon || (this.moon = (() => { const q = new Painter(44, 44); q.circle(22, 22, 20, s.color); q.circle(15, 17, 4, shade(s.color, -0.12)); q.circle(27, 27, 5.5, shade(s.color, -0.12)); q.circle(26, 13, 2.5, shade(s.color, -0.1)); q.circle(12, 29, 3, shade(s.color, -0.1)); return q.canvas(); })());
      ctx.drawImage(p, x - 22, y - 22);
    } else {
      // 太阳：像素圆盘 + 缓慢旋转的光芒
      const r = s.r;
      ctx.fillStyle = s.color;
      for (let yy = -r; yy <= r; yy++) { const hw = Math.sqrt(r * r - yy * yy); ctx.fillRect(Math.round(x - hw), y + yy, Math.round(hw * 2), 1); }
      ctx.fillStyle = '#ffffff';
      for (let yy = -r * 0.55; yy <= 0; yy++) { const hw = Math.sqrt((r * 0.55) ** 2 - yy * yy) * 0.8; ctx.fillRect(Math.round(x - hw + 2), Math.round(y + yy - 2), Math.round(hw), 1); }
      ctx.fillStyle = withAlpha(s.color, 0.22);
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + time * 0.004, len = r + 9 + Math.sin(time * 0.05 + i) * 3; ctx.fillRect(Math.round(x + Math.cos(a) * len), Math.round(y + Math.sin(a) * len), 2, 2); }
    }
  },

  drawAurora(ctx, time) {
    ctx.globalCompositeOperation = 'lighter';
    const cols = ['rgba(120,255,190,0.10)', 'rgba(150,200,255,0.08)', 'rgba(220,150,255,0.07)'];
    for (let band = 0; band < 3; band++) {
      ctx.fillStyle = cols[band];
      for (let x = 0; x < VW; x += 2) {
        const y = 34 + band * 11 + Math.sin(x * 0.018 + time * 0.012 + band * 1.7) * 15 + Math.sin(x * 0.05 - time * 0.02) * 4;
        const h = 16 + Math.sin(x * 0.03 + time * 0.02 + band) * 6;
        ctx.fillRect(x, Math.round(y), 2, Math.round(h));
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  },

  drawRainbow(ctx, cam, time) {
    ctx.globalAlpha = 0.16;
    const cols = ['#ff6f8f', '#ffb36b', '#ffe066', '#7ee08a', '#6fc8f5', '#a88ff5'];
    const cx = 250 - cam.rx * 0.02, cy = 250, r0 = 200;
    for (let b = 0; b < cols.length; b++) {
      ctx.fillStyle = cols[b];
      for (let a = Math.PI * 1.08; a < Math.PI * 1.92; a += 0.004) {
        ctx.fillRect(Math.round(cx + Math.cos(a) * (r0 + b * 4)), Math.round(cy + Math.sin(a) * (r0 + b * 4)), 2, 2);
      }
    }
    ctx.globalAlpha = 1;
  },

  drawLightning(ctx, g) {
    if (this.flash > 0) {
      this.flash--;
      const a = this.flash / 14;
      ctx.fillStyle = `rgba(235,225,255,${(a * 0.34).toFixed(3)})`; ctx.fillRect(0, 0, VW, VH);
      if (this.bolt && this.flash > 8) {
        ctx.fillStyle = '#ffffff';
        for (const [x, y] of this.bolt) ctx.fillRect(x, y, 2, 3);
      }
    }
    if (--this.nextFlash <= 0) {
      this.nextFlash = 380 + (Math.random() * 600 | 0); this.flash = 14;
      const bolt = []; let x = 60 + Math.random() * 360, y = 0;
      while (y < 150) { bolt.push([x | 0, y | 0]); x += (Math.random() - 0.5) * 26; y += 6 + Math.random() * 8; }
      this.bolt = bolt; AudioSys.sfx('thunder', 0.5);
    }
  },

  // ---------------------------------------------------------------
  //  天气
  // ---------------------------------------------------------------
  newWeather(type, anywhere) {
    const r = Math.random, vx = (a, b) => a + r() * (b - a);
    switch (type) {
      case 'petals': return { x: anywhere ? vx(0, VW) : vx(-10, VW + 10), y: anywhere ? vx(0, VH) : -8, vx: vx(-0.9, -0.3), vy: vx(0.25, 0.7), ph: vx(0, 6), c: U.choice(['#ffc3d9', '#ff9fc0', '#ffe3ec']), t: 0 };
      case 'snow': return { x: anywhere ? vx(0, VW) : vx(-20, VW + 20), y: anywhere ? vx(0, VH) : -6, vx: vx(-0.3, 0.2), vy: vx(0.35, 1.1), ph: vx(0, 6), s: r() < 0.3 ? 2 : 1, t: 0 };
      case 'rain': return { x: anywhere ? vx(0, VW + 40) : vx(0, VW + 60), y: anywhere ? vx(0, VH) : -12, vx: -1.6, vy: vx(5.5, 7), t: 0 };
      case 'embers': return { x: vx(-10, VW + 10), y: anywhere ? vx(0, VH) : VH + 6, vx: vx(-0.3, 0.3), vy: vx(-1.3, -0.45), ph: vx(0, 6), c: U.choice(['#ff9a3a', '#ffd35c', '#ff6a2f']), t: 0 };
      case 'motes': return { x: vx(0, VW), y: vx(0, VH), vx: vx(-0.15, 0.15), vy: vx(-0.12, 0.05), ph: vx(0, 6), c: U.choice(['#b89cff', '#8fe8ff', '#ffb8e0']), t: 0 };
      case 'leaves': return r() < 0.25 ? { x: -30, y: vx(0, VH), vx: vx(4, 7), vy: 0, streak: true, len: vx(6, 18), t: 0 } : { x: -16, y: vx(-10, VH), vx: vx(1.4, 2.8), vy: vx(-0.3, 0.5), ph: vx(0, 6), c: U.choice(['#9ee08a', '#ffc3d9', '#7fd37a', '#ffd35c']), t: 0 };
      default: return null;
    }
  },
  drawWeather(ctx, g, type) {
    if (!type) return;
    const want = { petals: 28, snow: 80, rain: 64, embers: 36, motes: 30, leaves: 22 }[type];
    const W = this.wp;
    if (W.length && W[0].type !== type) W.length = 0;
    while (W.length < want) { const p = this.newWeather(type, W.length > 0 || g.time > 30); if (p) { p.type = type; W.push(p); } else break; }
    for (let i = W.length - 1; i >= 0; i--) {
      const p = W[i]; p.t++;
      let sway = 0;
      if (p.ph !== undefined) sway = Math.sin(p.t * 0.06 + p.ph);
      p.x += p.vx + sway * (type === 'petals' ? 0.5 : type === 'snow' ? 0.35 : type === 'embers' ? 0.25 : 0.3);
      p.y += p.vy;
      if (p.x < -40 || p.x > VW + 80 || p.y > VH + 12 || p.y < -30) {
        const n = this.newWeather(type, false); if (n) { n.type = type; W[i] = n; } else W.splice(i, 1);
        continue;
      }
      const x = Math.round(p.x), y = Math.round(p.y);
      switch (type) {
        case 'petals': ctx.fillStyle = p.c; if ((p.t >> 3) % 2) ctx.fillRect(x, y, 2, 1); else ctx.fillRect(x, y, 1, 2); break;
        case 'snow': ctx.fillStyle = p.s === 2 ? '#ffffff' : 'rgba(255,255,255,0.75)'; ctx.fillRect(x, y, p.s, p.s); break;
        case 'rain': ctx.fillStyle = 'rgba(190,210,255,0.42)'; ctx.fillRect(x, y, 1, 5); break;
        case 'embers': ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = p.c; ctx.globalAlpha = 0.6 + Math.sin(p.t * 0.2 + p.ph) * 0.35; ctx.fillRect(x, y, 1, 1); if (p.t % 3 === 0) ctx.fillRect(x, y - 1, 1, 1); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; break;
        case 'motes': ctx.fillStyle = p.c; ctx.globalAlpha = 0.25 + (Math.sin(p.t * 0.07 + p.ph) + 1) * 0.25; ctx.fillRect(x, y, 1, 1); ctx.globalAlpha = 1; break;
        case 'leaves':
          if (p.streak) { ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(x, y, Math.round(p.len), 1); }
          else { ctx.fillStyle = p.c; if ((p.t >> 2) % 2) ctx.fillRect(x, y, 2, 2); else { ctx.fillRect(x, y, 2, 1); ctx.fillRect(x + 1, y + 1, 1, 1); } }
          break;
        default: break;
      }
    }
  },

  // ---------------------------------------------------------------
  //  前景层（视差 > 1，增强纵深）
  // ---------------------------------------------------------------
  fgArt(kind) {
    if (this.fgCache[kind]) return this.fgCache[kind];
    const W = 640; let p;
    if (kind === 'grass') {
      p = new Painter(W, 26); const rng = RNG(91);
      for (let i = 0; i < 150; i++) { const x = rng() * W | 0, h = 6 + rng() * 18, lean = rng() < 0.5 ? -1 : 1; for (let y = 0; y < h; y++) p.set(x + (y > h * 0.6 ? lean : 0), 26 - y, y > h - 4 ? '#2f7a3c' : '#24602f'); }
    } else if (kind === 'stalactites') {
      p = new Painter(W, 22); const rng = RNG(93);
      for (let x = 0; x < W; x += 3 + (rng() * 9 | 0)) { const h = 6 + rng() * 16, w = 3 + rng() * 3; for (let y = 0; y < h; y++) p.rect(x - (w * (1 - y / h) / 2) | 0, y, Math.max(1, w * (1 - y / h) | 0), 1, '#0d0a1c'); }
    } else if (kind === 'reeds') {
      p = new Painter(W, 30); const rng = RNG(95);
      for (let i = 0; i < 70; i++) { const x = rng() * W | 0, h = 12 + rng() * 18; p.rect(x, 30 - h, 1, h, '#150f22'); if (rng() < 0.4) p.rect(x - 1, 30 - h, 3, 5, '#1d1430'); }
    } else if (kind === 'chains') {
      p = new Painter(W, 34); const rng = RNG(97);
      for (let i = 0; i < 16; i++) { const x = rng() * W | 0, h = 10 + rng() * 24; for (let y = 0; y < h; y += 3) { p.rect(x, y, 3, 2, '#3a3450'); p.set(x + 1, y, '#5a5275'); } p.circle(x + 1, h, 2.5, '#2a2540'); }
    } else if (kind === 'fog') {
      p = new Painter(W, 46); const rng = RNG(96);
      for (let i = 0; i < 16; i++) { const cx = rng() * W, r = 18 + rng() * 22; for (let k = 0; k < 4; k++) p.circle(cx + (rng() - 0.5) * r, 30 + rng() * 10, r * (0.5 + rng() * 0.4), 'rgba(190,230,170,0.10)'); }
    } else if (kind === 'wisps') {
      p = new Painter(W, 60); const rng = RNG(99);
      for (let i = 0; i < 10; i++) { const cx = rng() * W, cy = 10 + rng() * 40, r = 14 + rng() * 18; for (let k = 0; k < 5; k++) p.circle(cx + (rng() - 0.5) * r * 1.6, cy, r * (0.4 + rng() * 0.4), 'rgba(255,255,255,0.16)'); }
    }
    return (this.fgCache[kind] = p.canvas());
  },
  drawForeground(ctx, g, kind) {
    if (!kind) return;
    const img = this.fgArt(kind), w = img.width, cam = g.cam;
    const off = U.wrap(Math.round(cam.rx * 1.28 + g.time * 0.1), w);
    let y = VH - img.height + 2;
    if (kind === 'stalactites' || kind === 'chains') y = -2;
    if (kind === 'fog') y = VH - 34 + Math.round(Math.sin(g.time * 0.013) * 3);
    if (kind === 'wisps') y = Math.round(70 + Math.sin(g.time * 0.01) * 20 - cam.y * 0.3);
    ctx.drawImage(img, -off, y); ctx.drawImage(img, w - off, y);
    if (w - off < VW) ctx.drawImage(img, w * 2 - off, y);
  },

  // ---------------------------------------------------------------
  //  光照：收集光源 → 低分辨率遮罩 → 暖色叠加
  // ---------------------------------------------------------------
  collectLights(g) {
    const L = [];
    const add = (x, y, r, color, a = 1) => L.push({ x, y, r, color, a });
    const cam = g.cam, lvl = g.level, th = lvl.theme, t = g.time;
    for (const e of lvl.entities) {
      if (e.dead || !e.nearCam(g, 80)) continue;
      if (e.kindName === 'torch' && e.lit) add(e.cx, e.top, 62, '#ff9a3a', 0.9 + Math.sin(t * 0.3 + e.x) * 0.1);
      else if (e.isShot) add(e.cx, e.cy, 34, e.light);
      else if (e.kindName === 'firebar') add(e.cx, e.cy, 52, e.ghost ? '#5fe8c8' : '#ff8a3a', 0.85);
      else if (e.kindName === 'firejet' && e.phase === 'fire') add(e.cx, e.bot - 20, 60, e.gas ? '#8ae85a' : '#ff9a3a');
      else if (e.kindName === 'shard') add(e.cx, e.cy, 34, '#ff8fb5', 0.8);
      else if (e.kindName === 'goal' && !e.done) add(e.cx, e.top + 10, 64, '#ff9fc0', 0.9);
      else if (e.kindName === 'checkpoint' && e.on) add(e.cx, e.top + 20, 36, '#ffb8d0', 0.7);
      else if (e.kindName === 'switch') add(e.cx, e.cy, 26, lvl.roseOn ? '#9fd0ff' : '#ffb8d0', 0.6);
      else if (e.light) add(e.cx, e.cy, e.lightR || 40, e.light);
    }
    for (const d of lvl.decor) {
      if (d.layer !== 'back') continue;
      if (d.x + 20 < cam.rx || d.x - 20 > cam.rx + VW) continue;
      const n = d.img.__name || '';
      if (n.startsWith('crystal')) add(d.x + d.img.width / 2, d.y + d.img.height / 2, 44, n === 'crystal' ? '#5fe0e8' : n === 'crystal2' ? '#b07ff5' : '#ff8fd0', 0.75 + Math.sin(t * 0.08 + d.x) * 0.15);
      else if (n === 'shroom_glow') add(d.x + d.img.width / 2, d.y + 4, 26, '#7ff0e0', 0.6);
      else if (n === 'lantern') add(d.x + d.img.width / 2, d.y + 10, 44, '#ffb84a', 0.85 + Math.sin(t * 0.25 + d.x) * 0.1);
    }
    // 岩浆 / 发光的水面
    if (th === 'castle') {
      const x0 = Math.max(0, cam.rx >> 4), x1 = Math.min(lvl.w - 1, (cam.rx + VW) >> 4);
      for (let ty = Math.max(0, cam.ry >> 4); ty <= Math.min(lvl.h - 1, (cam.ry + VH) >> 4); ty++) for (let tx = x0; tx <= x1; tx += 2) if (lvl.tile(tx, ty) === T.LAVA) add(tx * 16 + 8, ty * 16 + 4, 34, '#ff7a2f', 0.8);
    }
    if (lvl.dark > 0.2) { const p = g.player; if (p.state !== 'dead') add(p.cx, p.cy, p.big ? 110 : 84, '#fff0d8', 1); }
    return L;
  },

  drawLighting(ctx, g) {
    const L = g.lights, dark = g.level.dark || 0;
    if (dark > 0.02) {
      if (!this.lcanvas) { this.lcanvas = newCanvas(VW / 4, VH / 4); this.lctx = ctxOf(this.lcanvas); }
      const lx = this.lctx, s = 4;
      lx.globalCompositeOperation = 'source-over';
      lx.clearRect(0, 0, VW / 4, VH / 4);
      lx.fillStyle = withAlpha(bgColor(g.level.theme), dark); lx.fillRect(0, 0, VW / 4, VH / 4);
      lx.globalCompositeOperation = 'destination-out';
      for (const l of L) {
        const x = (l.x - g.cam.rx) / s, y = (l.y - g.cam.ry) / s, r = l.r / s;
        if (x < -r || y < -r || x > VW / s + r || y > VH / s + r) continue;
        const gr = lx.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(0,0,0,${Math.min(1, l.a).toFixed(2)})`);
        gr.addColorStop(0.5, `rgba(0,0,0,${(l.a * 0.55).toFixed(2)})`);
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        lx.fillStyle = gr; lx.beginPath(); lx.arc(x, y, r, 0, TAU); lx.fill();
      }
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.lcanvas, 0, 0, VW, VH);
      ctx.imageSmoothingEnabled = false;
    }
    // 暖色光晕（叠加）
    ctx.globalCompositeOperation = 'lighter';
    for (const l of L) {
      if (l.x < g.cam.rx - l.r || l.x > g.cam.rx + VW + l.r || l.y < g.cam.ry - l.r || l.y > g.cam.ry + VH + l.r) continue;
      const a = (dark > 0.02 ? 0.3 : 0.14) * l.a;
      if (a <= 0.01) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(glowSprite(l.color, 64), Math.round(l.x - l.r - g.cam.rx), Math.round(l.y - l.r - g.cam.ry), l.r * 2, l.r * 2);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  },
};

function bgColor(theme) {
  return { cave: '#070512', swamp: '#0a0618', castle: '#08030e' }[theme] || '#06040e';
}
