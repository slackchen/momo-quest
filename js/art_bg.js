// =====================================================================
//  art_bg.js — 六套主题的视差背景图层（启动时程序化预渲染）
// =====================================================================
'use strict';

const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

/** 条带式抖动渐变天空：分成 bands 个色带，色带之间用 1~2 像素高的有序抖动过渡（复古而不噪） */
function ditherSky(w, h, stops, bands = 14) {
  const p = new Painter(w, h), cols = stops.map(s => hexToRgb(s[1]));
  const at = t => {
    let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
    const k = U.clamp01((t - stops[i][0]) / (stops[i + 1][0] - stops[i][0]));
    return [0, 1, 2].map(c => Math.round(U.lerp(cols[i][c], cols[i + 1][c], k)));
  };
  const pack = c => (255 << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0;
  for (let y = 0; y < h; y++) {
    const u = y / (h - 1) * (bands - 1), i = Math.min(bands - 2, u | 0), f = u - i;
    const c0 = pack(at(i / (bands - 1))), c1 = pack(at((i + 1) / (bands - 1)));
    const level = f < 0.3 ? 0 : f > 0.7 ? 1 : (f - 0.3) / 0.4;
    for (let x = 0; x < w; x++) p.d[y * w + x] = BAYER[y & 3][x & 3] + 0.5 < level * 16 ? c1 : c0;
  }
  return p;
}

/** 可平铺的山丘/山脉图层：返回画板，底部被填满 */
function hillStrip(w, h, base, amp, k, color, seed, opts = {}) {
  const p = new Painter(w, h), rng = RNG(seed);
  const ph = [rng() * TAU, rng() * TAU, rng() * TAU], a = [0.62, 0.26, 0.12];
  const kk = [k, k * 2 + (rng() < 0.5 ? 0 : 1), k * 5];
  const f = x => {
    let v = 0; for (let i = 0; i < 3; i++) v += Math.sin(x / w * TAU * kk[i] + ph[i]) * a[i];
    return v;
  };
  const jag = opts.jag || 0;
  const ys = [];
  for (let x = 0; x < w; x++) {
    let v = f(x);
    if (jag) v = v * (1 - jag) + jag * (Math.abs(((x * k * 2 / w + ph[0] / TAU) % 1) * 2 - 1) * 2 - 1) * 0.8;
    ys[x] = Math.round(base - v * amp - amp * 0.3);
  }
  if (opts.sharp) for (let x = 1; x < w; x++) ys[x] = Math.min(ys[x], ys[x - 1] + 2);   // 尖锐的峰
  for (let x = 0; x < w; x++) {
    p.rect(x, ys[x], 1, h - ys[x], color);
    if (opts.light) p.set(x, ys[x], opts.light);
    if (opts.shade) for (let y = ys[x]; y < Math.min(h, ys[x] + 6); y++) if (BAYER[y & 3][x & 3] < 10 - (y - ys[x])) p.set(x, y, opts.shade);
    // 雪帽：越高越白
    if (opts.snow) { const d = base - amp - ys[x]; if (d > amp * 0.55) { p.set(x, ys[x], opts.snow); if (d > amp * 0.8) p.set(x, ys[x] + 1, opts.snow); if (d > amp * 1.0) p.set(x, ys[x] + 2, opts.snow); } }
  }
  // 山丘上的小树剪影
  if (opts.trees) {
    const [tc, n, size] = opts.trees;
    for (let i = 0; i < n; i++) {
      const x = (rng() * w) | 0, y = ys[x], s = size * (0.7 + rng() * 0.6);
      for (let j = 0; j < 3; j++) { const hw = (s - j * 2.2) | 0; p.rect(x - hw, y - s * 0.5 - j * 3, hw * 2 + 1, 3, tc); }
      p.rect(x, y - 1, 1, 2, tc);
    }
  }
  if (opts.blobs) {   // 远处的花树：暗底 + 亮面 + 树干
    const [tc, n, r] = opts.blobs, dark = shade(tc, -0.22), light = shade(tc, 0.3), trunk = opts.trunk || '#4a6a3a';
    const one = (x, y, rr) => {
      p.rect(x, y - 3, 1, 4, trunk);
      p.circle(x + 1, y - rr * 0.55 - 1, rr, dark); p.circle(x, y - rr * 0.6 - 2, rr * 0.92, tc); p.circle(x - rr * 0.3, y - rr * 0.85 - 2, rr * 0.45, light);
    };
    for (let i = 0; i < n; i++) { const x = (rng() * w) | 0, y = ys[x] + 1, rr = r * (0.7 + rng() * 0.6); one(x, y, rr); if (x < r * 2) one(x + w, y, rr); if (x > w - r * 2) one(x - w, y, rr); }
  }
  return p;
}

/** 像素云朵图层（可平铺） */
function cloudStrip(w, h, n, seed, color, shade, rMin = 8, rMax = 18, flat = false) {
  const p = new Painter(w, h), rng = RNG(seed);
  const blob = (cx, cy, r) => {
    for (let i = 0; i < 5; i++) p.circle(cx + (rng() - 0.5) * r * 1.8, cy + (rng() - 0.5) * r * 0.5 - (flat ? 0 : 2), r * (0.5 + rng() * 0.4), color);
    p.rect(cx - r * 1.3, cy, r * 2.6, r * 0.5, color);
    if (shade) p.rect(cx - r * 1.2, cy + r * 0.4, r * 2.3, Math.max(1, r * 0.22 | 0), shade);
  };
  for (let i = 0; i < n; i++) {
    const x = (rng() * w) | 0, y = 6 + rng() * (h - 24) | 0, r = rMin + rng() * (rMax - rMin);
    blob(x, y, r); if (x < r * 2.2) blob(x + w, y, r); if (x > w - r * 2.2) blob(x - w, y, r);
  }
  return p;
}

/** 松树剪影行 */
function pineStrip(w, h, base, color, seed, n, size, snow) {
  const p = new Painter(w, h), rng = RNG(seed);
  for (let i = 0; i < n; i++) {
    const x = (rng() * w) | 0, s = size * (0.7 + rng() * 0.6), y0 = base + (rng() - 0.5) * 6;
    for (let tier = 0; tier < 4; tier++) {
      const ty = y0 - s + tier * s * 0.26, hw = 2 + tier * s * 0.14, th = s * 0.34;
      for (let yy = 0; yy < th; yy++) p.rect(x - (hw * yy / th) | 0, ty + yy | 0, Math.max(1, (hw * yy / th | 0) * 2), 1, color);
      if (snow && tier < 3) p.rect(x - 1, ty + 1 | 0, 2 + (tier > 1 ? 1 : 0), 1, snow);
    }
    p.rect(x, y0 - 2, 1, 3, color);
  }
  return p;
}

/** 枯树剪影 */
function deadTree(p, x, base, hgt, color, rng) {
  p.rect(x, base - hgt, 2, hgt, color);
  const branch = (bx, by, len, ang, depth) => {
    let cx = bx, cy = by;
    for (let i = 0; i < len; i++) { cx += Math.cos(ang); cy += Math.sin(ang); p.set(cx | 0, cy | 0, color); }
    if (depth > 0 && len > 3) { branch(cx, cy, len * 0.62, ang - 0.6 - rng() * 0.3, depth - 1); branch(cx, cy, len * 0.6, ang + 0.5 + rng() * 0.3, depth - 1); }
  };
  branch(x + 1, base - hgt, hgt * 0.42, -Math.PI / 2 - 0.5, 2);
  branch(x + 1, base - hgt * 0.75, hgt * 0.34, -Math.PI / 2 + 0.6, 2);
  branch(x + 1, base - hgt * 0.95, hgt * 0.3, -Math.PI / 2 + 0.1, 1);
}

/** 城堡塔楼剪影 */
function castleStrip(w, h, base, color, light, seed) {
  const p = new Painter(w, h), rng = RNG(seed);
  let x = 0;
  while (x < w) {
    const tw = 22 + (rng() * 26 | 0), th = 40 + (rng() * 70 | 0), top = base - th;
    p.rect(x, top, tw, th, color);
    // 城齿
    for (let i = 0; i < tw; i += 6) p.rect(x + i, top - 5, 3, 5, color);
    // 尖顶
    if (rng() < 0.5) { for (let yy = 0; yy < 18; yy++) p.rect(x + (tw / 2 - (18 - yy) * tw / 36) | 0, top - 5 - 18 + yy, Math.max(1, ((18 - yy) * tw / 18) | 0), 1, shade(color, -0.12)); }
    p.rect(x, top, 1, th, light);
    // 窗户暖光
    const wn = 1 + (rng() * 3 | 0);
    for (let i = 0; i < wn; i++) { const wy = top + 12 + rng() * (th - 24) | 0, wx = x + 4 + rng() * (tw - 10) | 0; p.rect(wx, wy, 2, 4, '#ffb84a'); p.set(wx, wy - 1, '#ffb84a'); }
    x += tw + (rng() * 30 | 0);
  }
  return p;
}

/** 浮空岛剪影 */
function skyIsles(p, w, rng, count, yMin, yMax, rock, top, tree) {
  for (let i = 0; i < count; i++) {
    const cx = (rng() * w) | 0, cy = yMin + rng() * (yMax - yMin) | 0, r = 10 + rng() * 16;
    for (let y = 0; y < r * 1.3; y++) { const hw = Math.max(0, r * (1 - (y / (r * 1.3)) ** 1.6)); p.rect(cx - hw | 0, cy + y | 0, Math.max(1, hw * 2 | 0), 1, rock); }
    p.rect(cx - r | 0, cy - 2 | 0, r * 2 | 0, 3, top);
    for (let k = 0; k < 3; k++) p.circle(cx - r * 0.5 + k * r * 0.5 | 0, cy - 3, 3 + rng() * 2, tree);
    if (cx < r * 2) { /* 靠近边缘的岛不重复，留白即可 */ }
  }
}

/** 每套主题的背景配置 */
const BG_W = 960;
function buildBackgrounds() {
  const bg = {};
  const strip = (p) => p.canvas();
  const layer = (p, factor, y, opts = {}) => {
    const v = p.d[(p.h - 1) * p.w];                       // 图层左下角的颜色：用来把图层向下延伸填满
    return { img: strip(p), factor, y, vfactor: opts.vfactor === undefined ? factor * 0.5 : opts.vfactor, auto: opts.auto || 0, base: (v >>> 24) ? rgb(v & 255, (v >> 8) & 255, (v >> 16) & 255) : null };
  };

  // ============ 原野 ============
  {
    const W = BG_W;
    bg.field = {
      sky: ditherSky(VW, VH, [[0, '#3f9df0'], [0.45, '#7fcbf7'], [0.8, '#c9ecfb'], [1, '#e6f7ff']]).canvas(),
      sun: { x: 380, y: 52, r: 15, color: '#fff3b8', glow: '#ffe98a' },
      layers: [
        layer(hillStrip(W, 120, 96, 46, 3, '#b3c9f2', 5, { jag: 0.55, sharp: true, snow: '#eef4ff', light: '#cdddfb' }), 0.08, 42, { vfactor: 0.04 }),
        layer(hillStrip(W, 110, 78, 40, 2, '#8fd984', 9, { light: '#b8ec9e' }), 0.18, 96, { vfactor: 0.1 }),
        layer(hillStrip(W, 110, 80, 34, 4, '#6cc66a', 13, { light: '#9ee08a', blobs: ['#f58fb5', 26, 6], trunk: '#3f8a46' }), 0.36, 128, { vfactor: 0.2 }),
        layer(cloudStrip(W, 90, 9, 21, '#ffffff', '#cfe6f7', 10, 20, true), 0.06, 6, { vfactor: 0.03, auto: 0.05 }),
        layer(cloudStrip(W, 70, 5, 22, '#ffffff', '#c0dcf2', 14, 24), 0.14, 22, { vfactor: 0.06, auto: 0.1 }),
      ],
      weather: 'petals', fg: null, ambient: null,
    };
  }

  // ============ 洞窟 ============
  {
    const W = BG_W;
    const sky = new Painter(VW, VH); sky.clear('#17122c');
    for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) if (BAYER[y & 3][x & 3] < 6 - y / 60) sky.set(x, y, '#1f1840');
    const rock = (color, light, seed, n, amp) => {
      const p = new Painter(W, 200), rng = RNG(seed); p.rect(0, 0, W, 200, color);
      for (let i = 0; i < n; i++) { const x = rng() * W | 0, w = 14 + rng() * 40, y = rng() * 60 | 0, h = 60 + rng() * 150; p.rect(x, y, w, h, shade(color, -0.12)); p.rect(x, y, 2, h, light); for (let k = 0; k < 5; k++) p.rect(x + rng() * w | 0, y + rng() * h | 0, 1, 1, shade(color, -0.3)); }
      for (let x = 0; x < W; x++) { const y = (Math.sin(x / W * TAU * 7) * amp + Math.sin(x / W * TAU * 17) * amp * 0.5) | 0; p.rect(x, 0, 1, Math.max(0, 14 + y), '#0d0a1c'); }
      return p;
    };
    const crystals = (p, rng, n, cols, ymax) => {
      for (let i = 0; i < n; i++) {
        const x = rng() * W | 0, y = 40 + rng() * ymax | 0, h = 6 + rng() * 14, c = cols[rng() * cols.length | 0];
        for (let k = 0; k < h; k++) p.rect(x - Math.max(0, (h - k) * 0.18) | 0, y + k | 0, Math.max(1, ((h - k) * 0.36) | 0), 1, k < 2 ? '#ffffff' : c);
      }
    };
    const far = rock('#2a2248', '#453a6e', 31, 26, 6), near = rock('#3a2f5e', '#5a4c8a', 37, 20, 10);
    crystals(far, RNG(41), 30, ['#3fa8c8', '#8a5fc8'], 110); crystals(near, RNG(43), 24, ['#5fe0e8', '#b07ff5', '#ff8fd0'], 120);
    bg.cave = {
      sky: sky.canvas(), sun: null,
      layers: [layer(far, 0.15, 60, { vfactor: 0.2 }), layer(near, 0.34, 78, { vfactor: 0.4 })],
      weather: 'motes', fg: 'stalactites', ambient: { dark: 0.72, color: '#070512' },
    };
  }

  // ============ 冰原 ============
  {
    const W = BG_W;
    bg.frost = {
      sky: ditherSky(VW, VH, [[0, '#5f8fe0'], [0.4, '#9fc4f5'], [0.75, '#f0d0ee'], [1, '#ffe9f2']]).canvas(),
      sun: { x: 110, y: 58, r: 12, color: '#fff6e0', glow: '#ffd9ec' },
      aurora: true,
      layers: [
        layer(hillStrip(W, 150, 120, 74, 4, '#8aa8d8', 17, { jag: 0.7, sharp: true, snow: '#f4f8ff', light: '#b8ccf0' }), 0.08, 30, { vfactor: 0.04 }),
        layer(pineStrip(W, 60, 56, '#4f7aa8', 19, 90, 26, '#e8f2ff'), 0.22, 104, { vfactor: 0.12 }),
        layer(hillStrip(W, 100, 60, 26, 3, '#dcecfa', 23, { light: '#ffffff' }), 0.4, 140, { vfactor: 0.22 }),
        layer(pineStrip(W, 70, 66, '#2f5f7a', 29, 44, 36, '#ffffff'), 0.5, 150, { vfactor: 0.28 }),
      ],
      weather: 'snow', fg: null, ambient: null,
    };
  }

  // ============ 天空 ============
  {
    const W = BG_W;
    const far = cloudStrip(W, 120, 14, 51, '#ffd9ea', '#f5b8d6', 10, 20, true);
    const isles = new Painter(W, 120); skyIsles(isles, W, RNG(53), 7, 20, 80, '#b89ad0', '#9ee08a', '#ff9fc0');
    const mid = new Painter(W, 110); mid.blit(isles, 0, 0); mid.blit(cloudStrip(W, 110, 7, 55, '#ffffff', '#c8dcf5', 16, 28), 0, 0);
    bg.sky = {
      sky: ditherSky(VW, VH, [[0, '#3f7fe8'], [0.35, '#7fb8f7'], [0.7, '#cfe6ff'], [1, '#f5faff']]).canvas(),
      sun: { x: 390, y: 44, r: 17, color: '#fffbe0', glow: '#fff0b8' },
      rainbow: true,
      layers: [
        layer(far, 0.05, 50, { vfactor: 0.03, auto: 0.04 }),
        layer(mid, 0.2, 70, { vfactor: 0.12 }),
        layer(cloudStrip(W, 90, 5, 57, '#ffffff', '#b0cce8', 22, 36), 0.45, 120, { vfactor: 0.3, auto: 0.08 }),
        layer(cloudStrip(W, 110, 4, 59, '#ffffff', '#a8c4e4', 30, 48, true), 0.8, 180, { vfactor: 0.5, auto: 0.15 }),
      ],
      weather: 'leaves', fg: 'wisps', ambient: null,
    };
  }

  // ============ 沼泽 ============
  {
    const W = BG_W;
    const far = hillStrip(W, 130, 110, 20, 3, '#4a3a62', 61, {}), rngF = RNG(63);
    for (let i = 0; i < 24; i++) deadTree(far, rngF() * W | 0, 108, 30 + rngF() * 30, '#4a3a62', rngF);
    const near = hillStrip(W, 120, 96, 18, 4, '#2e2244', 67, {}), rngN = RNG(69);
    for (let i = 0; i < 16; i++) deadTree(near, rngN() * W | 0, 94, 44 + rngN() * 36, '#2e2244', rngN);
    bg.swamp = {
      sky: ditherSky(VW, VH, [[0, '#2a1c48'], [0.45, '#5a3a6a'], [0.8, '#a86a5a'], [1, '#d99a5a']]).canvas(),
      sun: { x: 360, y: 54, r: 20, color: '#ffe9a8', glow: '#ffd27a', moon: true },
      stars: 26,
      layers: [
        layer(far, 0.12, 60, { vfactor: 0.1 }),
        layer(cloudStrip(W, 40, 6, 71, '#6a4a78', null, 16, 26, true), 0.18, 70, { vfactor: 0.1, auto: 0.06 }),
        layer(near, 0.32, 110, { vfactor: 0.25 }),
      ],
      weather: 'rain', fg: 'fog', ambient: { dark: 0.42, color: '#0a0618' },
    };
  }

  // ============ 城堡 ============
  {
    const W = BG_W;
    const towers = castleStrip(W, 160, 160, '#2a1636', '#4a2a5a', 77);
    const wall = hillStrip(W, 110, 70, 8, 6, '#1a0e24', 79, {}); const rngW = RNG(81);
    for (let x = 0; x < W; x += 9) wall.rect(x, 56 + ((x / 9) % 2 ? 4 : 0), 5, 20, '#1a0e24');
    bg.castle = {
      sky: ditherSky(VW, VH, [[0, '#120818'], [0.5, '#2e1030'], [0.82, '#6a1c2a'], [1, '#c84a24']]).canvas(),
      sun: null, lightning: true,
      layers: [
        layer(towers, 0.1, 70, { vfactor: 0.08 }),
        layer(wall, 0.3, 150, { vfactor: 0.3 }),
      ],
      weather: 'embers', fg: 'chains', ambient: { dark: 0.5, color: '#08030e' },
    };
  }
  Art.bg = bg;
}
