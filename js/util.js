// =====================================================================
//  util.js — 数学工具、确定性随机、颜色、像素画笔(Painter)、精灵工厂
//  桃桃大冒险 · 蜜心传说  (MOMO QUEST)
// =====================================================================
'use strict';

const TAU = Math.PI * 2;
const VW = 480, VH = 270;          // 内部分辨率
const TILE = 16;                   // 瓦片尺寸

const U = {
  clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
  clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; },
  lerp(a, b, t) { return a + (b - a) * t; },
  /** 让 v 向 target 逼近，最多移动 step */
  approach(v, target, step) { return v < target ? Math.min(v + step, target) : Math.max(v - step, target); },
  sign(v) { return v > 0 ? 1 : v < 0 ? -1 : 0; },
  rand(a = 1, b) { return b === undefined ? Math.random() * a : a + Math.random() * (b - a); },
  randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); },
  choice(arr) { return arr[(Math.random() * arr.length) | 0]; },
  chance(p) { return Math.random() < p; },
  wrap(v, n) { return ((v % n) + n) % n; },
  /** 确定性哈希：同一 (x,y) 永远得到同一个 0..1 的值，用于瓦片纹理变化 */
  hash(x, y, seed = 0) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  },
  aabb(ax, ay, aw, ah, bx, by, bw, bh) { return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by; },
  ease: {
    linear: t => t,
    inQuad: t => t * t,
    outQuad: t => 1 - (1 - t) * (1 - t),
    inOutQuad: t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    inCubic: t => t * t * t,
    outCubic: t => 1 - Math.pow(1 - t, 3),
    inOutCubic: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    outQuart: t => 1 - Math.pow(1 - t, 4),
    outBack: t => { const c = 1.70158, c3 = c + 1; return 1 + c3 * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    outElastic: t => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
    sine: t => Math.sin(t * Math.PI / 2),
  },
};

/** mulberry32 —— 带种子的伪随机数生成器 */
function RNG(seed) {
  let a = seed >>> 0;
  const f = function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + f() * (b - a);
  f.int = (a, b) => a + Math.floor(f() * (b - a + 1));
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  f.chance = p => f() < p;
  return f;
}

// ---------------------------------------------------------------------
//  颜色
// ---------------------------------------------------------------------
const _colorCache = new Map();
/** 把 CSS 颜色解析为小端 RGBA 整数 (a<<24 | b<<16 | g<<8 | r) */
function colorOf(c) {
  if (typeof c === 'number') return c | 0;
  let v = _colorCache.get(c);
  if (v !== undefined) return v;
  let r = 255, g = 0, b = 255, a = 255;
  if (c[0] === '#') {
    const h = c.length === 4
      ? [parseInt(c[1] + c[1], 16), parseInt(c[2] + c[2], 16), parseInt(c[3] + c[3], 16)]
      : [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
    r = h[0]; g = h[1]; b = h[2];
    if (c.length === 9) a = parseInt(c.slice(7, 9), 16);
  } else {
    const m = c.match(/[\d.]+/g);
    if (m) { r = +m[0]; g = +m[1]; b = +m[2]; a = m.length > 3 ? Math.round(+m[3] * 255) : 255; }
  }
  v = ((a & 255) << 24 | (b & 255) << 16 | (g & 255) << 8 | (r & 255)) >>> 0;
  _colorCache.set(c, v);
  return v;
}
function rgb(r, g, b, a) {
  return a === undefined || a >= 1
    ? '#' + ((1 << 24) | (U.clamp(Math.round(r), 0, 255) << 16) | (U.clamp(Math.round(g), 0, 255) << 8) | U.clamp(Math.round(b), 0, 255)).toString(16).slice(1)
    : `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
}
function hexToRgb(c) { const v = colorOf(c); return [v & 255, (v >> 8) & 255, (v >> 16) & 255]; }
/** amt > 0 变亮(趋向白)，amt < 0 变暗 */
function shade(c, amt) {
  const [r, g, b] = hexToRgb(c);
  return amt >= 0 ? rgb(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt)
    : rgb(r * (1 + amt), g * (1 + amt), b * (1 + amt));
}
function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgb(U.lerp(A[0], B[0], t), U.lerp(A[1], B[1], t), U.lerp(A[2], B[2], t));
}
function withAlpha(c, a) { const [r, g, b] = hexToRgb(c); return `rgba(${r},${g},${b},${a})`; }

// ---------------------------------------------------------------------
//  画布
// ---------------------------------------------------------------------
function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  return c;
}
function ctxOf(c) { const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return x; }
/** 水平镜像 */
function flipH(src) {
  const c = newCanvas(src.width, src.height), x = ctxOf(c);
  x.translate(src.width, 0); x.scale(-1, 1); x.drawImage(src, 0, 0);
  return c;
}

// ---------------------------------------------------------------------
//  Painter —— 精确到像素的绘图板（没有任何抗锯齿）
// ---------------------------------------------------------------------
const _palCache = new Map();
class Painter {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint32Array(w * h); }
  clear(c) { if (c === undefined) this.d.fill(0); else this.d.fill(colorOf(c)); }
  get(x, y) { return (x < 0 || y < 0 || x >= this.w || y >= this.h) ? 0 : this.d[y * this.w + x]; }
  set(x, y, c) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || c === undefined || c === null) return;
    const v = colorOf(c), a = v >>> 24;
    if (a === 255) { this.d[y * this.w + x] = v; return; }
    if (a === 0) return;
    const i = y * this.w + x, o = this.d[i], oa = (o >>> 24) / 255, na = a / 255, outA = na + oa * (1 - na);
    if (outA <= 0) { this.d[i] = 0; return; }
    const ch = s => Math.round((((v >>> s) & 255) * na + ((o >>> s) & 255) * oa * (1 - na)) / outA);
    this.d[i] = ((Math.round(outA * 255) << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)) >>> 0;
  }
  rect(x, y, w, h, c) {
    const x0 = Math.max(0, x | 0), y0 = Math.max(0, y | 0), x1 = Math.min(this.w, (x + w) | 0), y1 = Math.min(this.h, (y + h) | 0);
    const v = colorOf(c);
    if ((v >>> 24) === 255) { for (let j = y0; j < y1; j++) this.d.fill(v, j * this.w + x0, j * this.w + x1); }
    else for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) this.set(i, j, v);
  }
  frame(x, y, w, h, c) {
    this.rect(x, y, w, 1, c); this.rect(x, y + h - 1, w, 1, c);
    this.rect(x, y, 1, h, c); this.rect(x + w - 1, y, 1, h, c);
  }
  hline(x, y, w, c) { this.rect(x, y, w, 1, c); }
  vline(x, y, h, c) { this.rect(x, y, 1, h, c); }
  line(x0, y0, x1, y1, c) { // Bresenham
    x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  circle(cx, cy, r, c) {
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(this.w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(this.h - 1, Math.ceil(cy + r)), r2 = r * r;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= r2) this.set(x, y, c);
    }
  }
  ellipse(cx, cy, rx, ry, c) {
    const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(this.w - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(this.h, Math.ceil(cy + ry));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) this.set(x, y, c);
    }
  }
  /** 有序抖动渐变：t 在 0..1 之间决定颜色 a→b 的混合比例 */
  dither(x, y, w, h, c, level, pattern = 0) {
    const B = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]][pattern];
    const v = colorOf(c);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (B[(y + j) & 3][(x + i) & 3] < level) this.set(x + i, y + j, v);
    }
  }
  /** 撒点：在矩形内以概率 p 随机放置单像素 */
  speckle(x, y, w, h, c, rng, p = 0.1) {
    const v = colorOf(c);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (rng() < p) this.set(x + i, y + j, v);
  }
  /** 把另一个画板按 alpha 叠加过来 */
  blit(src, dx, dy) {
    dx |= 0; dy |= 0;
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const v = src.d[y * src.w + x], a = v >>> 24;
      if (a) this.set(dx + x, dy + y, a === 255 ? v : v);
    }
  }
  /** 仅复制 src 中与 mask 同位置不透明的像素 */
  blitMasked(src, mask, dx, dy) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) if (mask.d[y * mask.w + x] >>> 24) this.set(dx + x, dy + y, src.d[y * src.w + x]);
  }
  /** 颜色替换：{ '#rrggbb': '#rrggbb' } */
  replace(map) {
    const m = new Map(); for (const k in map) m.set(colorOf(k), colorOf(map[k]));
    for (let i = 0; i < this.d.length; i++) { const t = m.get(this.d[i]); if (t !== undefined) this.d[i] = t; }
    return this;
  }
  /** 调色：按亮度系数缩放 RGB，保持 alpha */
  tint(amt) {
    for (let i = 0; i < this.d.length; i++) {
      const v = this.d[i]; if (!(v >>> 24)) continue;
      const f = amt >= 0 ? c => Math.round(c + (255 - c) * amt) : c => Math.round(c * (1 + amt));
      this.d[i] = ((v & 255 << 24) | (f((v >> 16) & 255) << 16) | (f((v >> 8) & 255) << 8) | f(v & 255)) >>> 0;
    }
    return this;
  }
  /** 全部不透明像素变成单一颜色（保留 alpha 渐变） */
  silhouette(c) {
    const v = colorOf(c), r = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255;
    for (let i = 0; i < this.d.length; i++) { const o = this.d[i]; if (o >>> 24) this.d[i] = ((o >>> 24) << 24 | b << 16 | g << 8 | r) >>> 0; }
    return this;
  }
  /** 给所有不透明像素加上一层半透明颜色（受光/闪白用） */
  overlay(c) {
    const v = colorOf(c), na = (v >>> 24) / 255, nr = v & 255, ng = (v >> 8) & 255, nb = (v >> 16) & 255;
    for (let i = 0; i < this.d.length; i++) {
      const o = this.d[i]; if (!(o >>> 24)) continue;
      const ch = s => Math.round((((o >>> s) & 255) * (1 - na) + [nr, ng, nb][(s / 8) | 0] * na));
      this.d[i] = ((o >>> 24) << 24 | ch(16) << 16 | ch(8) << 8 | ch(0)) >>> 0;
    }
    return this;
  }
  /** 外描边：在与不透明像素相邻的透明像素上描一圈颜色 */
  outline(c, diagonal = false) {
    const v = colorOf(c), w = this.w, h = this.h, d = this.d, out = new Uint32Array(d);
    const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && (d[y * w + x] >>> 24) > 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (d[i] >>> 24) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1) ||
        (diagonal && (solid(x - 1, y - 1) || solid(x + 1, y - 1) || solid(x - 1, y + 1) || solid(x + 1, y + 1)))) out[i] = v;
    }
    this.d = out; return this;
  }
  /** 加 1px 边距后再描边 */
  outlined(c, diagonal = false) {
    const p = new Painter(this.w + 2, this.h + 2);
    p.blit(this, 1, 1);
    return p.outline(c, diagonal);
  }
  flipX() {
    const p = new Painter(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) p.d[y * this.w + x] = this.d[y * this.w + (this.w - 1 - x)];
    return p;
  }
  flipY() {
    const p = new Painter(this.w, this.h);
    for (let y = 0; y < this.h; y++) p.d.set(this.d.subarray((this.h - 1 - y) * this.w, (this.h - y) * this.w), y * this.w);
    return p;
  }
  sub(x, y, w, h) {
    const p = new Painter(w, h);
    for (let j = 0; j < h; j++) p.d.set(this.d.subarray((y + j) * this.w + x, (y + j) * this.w + x + w), j * w);
    return p;
  }
  /** 最近邻放大 n 倍 */
  scale(n) {
    const p = new Painter(this.w * n, this.h * n);
    for (let y = 0; y < p.h; y++) { const sy = (y / n) | 0; for (let x = 0; x < p.w; x++) p.d[y * p.w + x] = this.d[sy * this.w + ((x / n) | 0)]; }
    return p;
  }
  bbox() {
    let x0 = this.w, y0 = this.h, x1 = -1, y1 = -1;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.d[y * this.w + x] >>> 24) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  canvas() {
    const c = newCanvas(this.w, this.h), x = ctxOf(c), img = x.createImageData(this.w, this.h);
    new Uint32Array(img.data.buffer).set(this.d);
    x.putImageData(img, 0, 0);
    return c;
  }
}

/** 从字符串数组按调色板生成画板。'.' 和 ' ' 为透明 */
const ArtWarnings = [];
function spr(src, pal) {
  const rows = Array.isArray(src) ? src : src.replace(/\r/g, '').split('\n').map(r => r.replace(/\s+$/, '')).filter((r, i, a) => r.length || (i > 0 && i < a.length - 1));
  // 去掉首尾空行
  while (rows.length && !rows[0].length) rows.shift();
  while (rows.length && !rows[rows.length - 1].length) rows.pop();
  const w = Math.max(...rows.map(r => r.length)), h = rows.length;
  const p = new Painter(w, h);
  const has = Object.create(null); for (const k in pal) has[k] = pal[k];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      if (has[ch] === undefined) { ArtWarnings.push(`unknown palette char '${ch}'`); p.set(x, y, '#ff00ff'); }
      else p.set(x, y, has[ch]);
    }
  });
  return p;
}
/** 调色板简写：把 "H #ffa3c4, h #ffd0e0" 这样的字符串解析成对象 */
function pal(str) {
  const o = {};
  str.split(',').forEach(kv => { const m = kv.trim().match(/^(\S)\s+(.+)$/); if (m) o[m[1]] = m[2].trim(); });
  return o;
}

/** 给画板加 1px 深色外描边并转成画布（精灵最常用的收尾步骤） */
function outlinedCanvas(p, c = '#2a1530') { return p.outlined(c).canvas(); }
