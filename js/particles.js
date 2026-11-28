// =====================================================================
//  particles.js — 粒子系统（方块 / 精灵 / 光晕 / 文字 / 圆环）
// =====================================================================
'use strict';

const glowCache = new Map();
function glowSprite(color, size = 32) {
  const key = color + size;
  let c = glowCache.get(key);
  if (c) return c;
  c = newCanvas(size, size);
  const x = ctxOf(c), r = size / 2, gr = x.createRadialGradient(r, r, 0, r, r, r);
  const [rr, gg, bb] = hexToRgb(color);
  gr.addColorStop(0, `rgba(${rr},${gg},${bb},1)`);
  gr.addColorStop(0.35, `rgba(${rr},${gg},${bb},0.55)`);
  gr.addColorStop(1, `rgba(${rr},${gg},${bb},0)`);
  x.fillStyle = gr; x.fillRect(0, 0, size, size);
  glowCache.set(key, c);
  return c;
}

class Particles {
  constructor(max = 1000) { this.list = []; this.max = max; }

  spawn(o) {
    if (this.list.length >= this.max) this.list.shift();
    const p = Object.assign({
      x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 1, life: 30, t: 0, size: 1, color: '#ffffff', color2: null,
      add: false, type: 'px', sprite: null, fade: true, shrink: false, grow: 0, text: '', scale: 1, rot: 0, rotV: 0, alpha: 1, floor: null,
    }, o);
    p.maxLife = p.life;
    this.list.push(p);
    return p;
  }
  clear() { this.list.length = 0; }

  update(g) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      p.t++;
      if (p.t >= p.life) { L.splice(i, 1); continue; }
      if (p.type === 'text') { p.vy *= 0.92; p.y += p.vy; continue; }
      p.vy += p.g; p.vx *= p.drag; p.vy *= p.drag;
      p.x += p.vx; p.y += p.vy;
      if (p.floor !== null && p.y > p.floor) { p.y = p.floor; p.vy *= -0.45; p.vx *= 0.7; }
      p.rot += p.rotV;
    }
  }

  draw(ctx, cam, additive) {
    for (const p of this.list) {
      if (!!p.add !== additive) continue;
      const k = p.t / p.maxLife;
      let a = p.alpha;
      if (p.fade) a *= k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      if (a <= 0.01) continue;
      const x = p.x - cam.rx, y = p.y - cam.ry;
      if (x < -64 || y < -64 || x > VW + 64 || y > VH + 64) continue;
      ctx.globalAlpha = a;
      const col = p.color2 ? mix(p.color, p.color2, k) : p.color;
      switch (p.type) {
        case 'px': {
          let s = p.size; if (p.shrink) s = Math.max(1, p.size * (1 - k)); s = Math.max(1, Math.round(s));
          ctx.fillStyle = col; ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
          break;
        }
        case 'sprite': {
          const img = Array.isArray(p.sprite) ? p.sprite[(p.t >> 2) % p.sprite.length] : p.sprite;
          const sc = (p.grow ? 1 + k * p.grow : 1) * p.scale;
          const w = img.width * sc, h = img.height * sc;
          if (p.rot) { ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(p.rot); ctx.drawImage(img, -w / 2, -h / 2, w, h); ctx.restore(); }
          else ctx.drawImage(img, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
          break;
        }
        case 'glow': {
          const img = glowSprite(col);
          const s = p.size * (1 + k * (p.grow || 0));
          ctx.drawImage(img, Math.round(x - s / 2), Math.round(y - s / 2), s, s);
          break;
        }
        case 'text': Font.draw(ctx, p.text, x, y, col, { align: 'center', outline: '#2a1530', scale: p.scale, alpha: a }); break;
        default: break;
      }
    }
    ctx.globalAlpha = 1;
  }

  // ------------------- 常用粒子效果 -------------------
  dust(x, y, n = 4, dir = 0, color = '#f4efe6') {
    for (let i = 0; i < n; i++) this.spawn({ x: x + U.rand(-3, 3), y: y + U.rand(-2, 0), vx: -dir * U.rand(0.3, 1.2) + U.rand(-0.4, 0.4), vy: U.rand(-0.8, -0.1), drag: 0.9, life: U.rand(14, 24), size: U.rand(1.5, 3), shrink: true, color, alpha: 0.85 });
  }
  dustRing(x, y, n = 10, color = '#f4efe6', speed = 2.6) {
    for (let i = 0; i < n; i++) { const a = i / n * TAU; this.spawn({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed * 0.5 - 0.3, drag: 0.88, life: U.rand(16, 26), size: U.rand(2, 3.5), shrink: true, color }); }
  }
  sparkleBurst(x, y, n = 8, color = '#fff6c0') {
    for (let i = 0; i < n; i++) { const a = U.rand(0, TAU), s = U.rand(0.6, 2.6); this.spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.6, g: 0.06, drag: 0.94, life: U.rand(16, 32), type: 'sprite', sprite: Art.anims.spark[i % 2], shrink: true, add: true }); }
  }
  sparkles(x, y, n = 3, color = '#ffffff', spread = 10) {
    for (let i = 0; i < n; i++) this.spawn({ x: x + U.rand(-spread, spread), y: y + U.rand(-spread, spread), vy: U.rand(-0.5, -0.1), life: U.rand(10, 20), type: 'sprite', sprite: Art.anims.spark[i % 2], add: true });
  }
  brickBurst(x, y, color, n = 8) {
    for (let i = 0; i < n; i++) {
      const c = i % 3 === 0 ? shade(color, -0.25) : i % 3 === 1 ? color : shade(color, 0.18);
      this.spawn({ x: x + U.rand(-4, 4), y: y + U.rand(-4, 4), vx: U.rand(-2.2, 2.2), vy: U.rand(-5.2, -2.2), g: 0.3, life: 50, size: 4, rot: U.rand(0, 1), rotV: U.rand(-0.3, 0.3), color: c, type: 'px', floor: y + 40 });
    }
  }
  poof(x, y, color = '#ffffff', n = 8, size = 3) {
    for (let i = 0; i < n; i++) { const a = i / n * TAU; this.spawn({ x: x + Math.cos(a) * 3, y: y + Math.sin(a) * 3, vx: Math.cos(a) * 0.8, vy: Math.sin(a) * 0.8 - 0.2, drag: 0.9, life: U.rand(14, 22), size: U.rand(size, size + 2), shrink: true, color }); }
  }
  splash(x, y, color, n = 10) {
    for (let i = 0; i < n; i++) this.spawn({ x: x + U.rand(-6, 6), y, vx: U.rand(-1.6, 1.6), vy: U.rand(-4.2, -1.4), g: 0.22, life: U.rand(20, 36), size: U.rand(1.5, 2.5), color, floor: y + 2 });
  }
  text(str, x, y, color = '#ffffff', scale = 1) {
    this.spawn({ type: 'text', text: str, x, y, vy: -0.9, life: 46, color, scale });
  }
  ring(x, y, color = '#ffffff', size = 20, life = 16) {
    const img = tinted(Art.sprites.ring, color);
    this.spawn({ type: 'sprite', sprite: img, x, y, size, life, scale: 0.2, grow: 1.8, add: false });
  }
  burst(x, y, n, colors, speed = 3, g = 0.15) {
    for (let i = 0; i < n; i++) { const a = U.rand(0, TAU), s = U.rand(speed * 0.3, speed); this.spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g, drag: 0.97, life: U.rand(20, 40), size: U.rand(1.5, 3), color: U.choice(colors), shrink: true }); }
  }
}

/** 把一张精灵整体染成单一颜色（保留 alpha） */
const tintCache = new Map();
let tintSeq = 0;
function tinted(img, color) {
  // 精灵编号用自增计数，不能偷懒用 Math.random()：游戏里的随机数是一根可重放的种子序列，"第一次染某张图"时抽走一个数，
  // 之后同样的操作因为缓存已热就不再抽——求解器做快照/还原时随机序列会跟着缓存状态错位
  const key = img.width + 'x' + img.height + ':' + color + ':' + (img.__id || (img.__id = ++tintSeq));
  let c = tintCache.get(key);
  if (c) return c;
  c = newCanvas(img.width, img.height);
  const x = ctxOf(c); x.drawImage(img, 0, 0);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  tintCache.set(key, c);
  return c;
}
