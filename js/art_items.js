// =====================================================================
//  art_items.js — 道具、机关、场景装饰
// =====================================================================
'use strict';

const ITEM_OUTLINE = '#3a1a3c';

// ---------------------------------------------------------------------
//  蜜桃（金币位）
// ---------------------------------------------------------------------
const PEACH_ROWS = [
  '.......t....',
  '....LLLt....',
  '..phhppppp..',
  '.phhppppppp.',
  '.phpppppppp.',
  'phpppppppppp',
  'pppppppppPPp',
  'pppppppppPPp',
  '.pppppppPPP.',
  '.PpppppPPP..',
  '..PPppPPPP..',
  '....PPPP....',
];
function makePeach(main, hi, blush, leaf = '#6cc55a', n = 4) {
  const base = spr(PEACH_ROWS, pal(`p ${main}, h ${hi}, P ${blush}, L ${leaf}, t #8a5a3a`)).canvas();
  const frames = [];
  for (const k of [1, 0.62, 0.18, 0.62]) {
    const w = Math.max(1, Math.round(12 * k)), c = newCanvas(12, 12), x = ctxOf(c);
    x.drawImage(base, (12 - w) / 2 | 0, 0, w, 12);
    frames.push(c);
  }
  return frames;
}

// ---------------------------------------------------------------------
//  能力果实
// ---------------------------------------------------------------------
const POWER_ROWS = [
  '........t.......',
  '......LLt.......',
  '.....LLLLt......',
  '...pppppppppp...',
  '..phhhppppppp...',
  '.phhhhppppppppp.',
  '.phhhpppppppppp.',
  '.phhppppppppppp.',
  'pphppppppppppppP',
  'ppppppppppppppPP',
  'pppppppppppppPPP',
  '.pppppppppppPPP.',
  '.PpppppppppPPPP.',
  '.PPpppppPPPPPP..',
  '..PPPPPPPPPPP...',
  '....PPPPPPP.....',
];
const EMBLEMS = {
  flame: ['...ww..', '..www..', '.wwwww.', '.wwww..', 'wwwwww.', '.wwww..'],
  frost: ['...w...', '.w.w.w.', '..www..', 'wwwwwww', '..www..', '.w.w.w.', '...w...'],
  gale:  ['....ww.', '...www', '..www.', '.www..', 'www...', 'ww....'],
  titan: ['..www..', '.www...', 'wwwww..', '..www..', '.www...', '.ww....'],
};
function makePower(kind, main, hi, blush) {
  const p = spr(POWER_ROWS, pal(`p ${main}, h ${hi}, P ${blush}, L #6cc55a, t #8a5a3a`));
  const e = spr(EMBLEMS[kind], pal('w #ffffff'));
  p.blit(e, 5, 5);
  // 徽记阴影，增强立体感
  return p.outlined(ITEM_OUTLINE).canvas();
}

// ---------------------------------------------------------------------
//  其它道具
// ---------------------------------------------------------------------
const HEART_ROWS = [
  '..hhh......hhh..',
  '.hhwwhh..hhhhhh.',
  'hhhwwwwhhhhhhhhh',
  'hhwwwwhhhhhhhPPP',
  'hhwwwhhhhhhhhPPP',
  'hhhwhhhhhhhhhPPP',
  'hhhhhhhhhhhhPPPP',
  '.hhhhhhhhhhhhPPP',
  '.hhhhhhhhhhhPPP.',
  '..hhhhhhhhhhPP..',
  '...hhhhhhhhhP...',
  '....hhhhhhh.....',
  '.....hhhhhh.....',
  '......hhhh......',
];
const HEART_PAL = pal('h #ff6f9c, w #ffd9e6, P #c93a6e');

function heartCanvas(w = 16) {
  const p = spr(HEART_ROWS, HEART_PAL);
  return p.outlined(ITEM_OUTLINE).canvas();
}

const KEY_ROWS = [
  '.yyy....',
  'y...y...',
  'y...y...',
  '.yyy....',
  '..y.y...',
  '..y..y..',
  '..y...yy',
  '..y...yy',
];

function buildItems() {
  const A = Art;
  A.putAnim('peach', makePeach('#ffb36b', '#ffe3a0', '#ff7f7a'));
  A.putAnim('peach_gold', makePeach('#ffd84a', '#fff6c0', '#ff9a3a', '#ff8fa8'));
  A.put('power_flame', makePower('flame', '#ff6a3d', '#ffc07a', '#d93a2e'));
  A.put('power_frost', makePower('frost', '#5fb0f0', '#c8ecff', '#2f6fc9'));
  A.put('power_gale', makePower('gale', '#58cc7a', '#c0f5a8', '#2f9c5e'));
  A.put('power_titan', makePower('titan', '#ffc93c', '#fff0a8', '#e0801f'));
  A.put('heart', heartCanvas());

  // 蜜心碎片：带闪光的心形宝石
  const hs = [0, 1].map(i => {
    const p = new Painter(22, 22); p.blit(spr(HEART_ROWS, HEART_PAL), 3, 4);
    p.outlined(ITEM_OUTLINE);
    const sp = i ? [[2, 2], [19, 12]] : [[19, 3], [3, 14]];
    for (const [x, y] of sp) { p.set(x, y, '#ffffff'); p.set(x - 1, y, '#fff6c0'); p.set(x + 1, y, '#fff6c0'); p.set(x, y - 1, '#fff6c0'); p.set(x, y + 1, '#fff6c0'); }
    return p.canvas();
  });
  A.putAnim('heartshard', hs);

  // 投射物
  const fb = (a, b) => outlinedCanvas(spr(['..aa..', '.aaaa.', 'aabbaa', 'aabbaa', '.aaaa.', '..aa..'], pal(`a ${a}, b ${b}`)), '#7a1f1f');
  A.putAnim('fireball', [fb('#ffd35c', '#ff7a2f'), fb('#fff0a8', '#ffb03a')]);
  A.putAnim('snowball', [outlinedCanvas(spr(['..ww..', '.wbbw.', 'wbbbbw', 'wbbbbw', '.wbbw.', '..ww..'], pal('w #ffffff, b #9fd8ff')), '#3a6fb0'),
    outlinedCanvas(spr(['..ww..', '.wbbw.', 'wbbbbw', 'wbbbbw', '.wbbw.', '..ww..'], pal('w #eaf6ff, b #c8ecff')), '#3a6fb0')]);
  // 火星 / 冰晶粒子
  A.putAnim('spark', [outlinedCanvas(spr(['..w..', '.wyw.', 'wyryw', '.wyw.', '..w..'], pal('w #fff6c0, y #ffd35c, r #ff7a2f'))),
    outlinedCanvas(spr(['..r..', '.ryr.', 'ryyyr', '.ryr.', '..r..'], pal('w #fff, y #ffd35c, r #ff7a2f')))]);

  // 弹药 / 特效小球
  const ball = (c1, c2) => { const p = new Painter(8, 8); p.circle(4, 4, 3.6, c1); p.circle(3, 3, 1.6, c2); return p.canvas(); };
  A.put('ember', ball('#ff7a2f', '#ffe066'));
  A.put('emberGhost', ball('#3fd8b8', '#d8fff4'));     // 沼泽里的鬼火
  A.put('bubble', (() => { const p = new Painter(8, 8); p.circle(4, 4, 3.4, 'rgba(200,240,255,0.35)'); p.circle(3, 3, 1.3, 'rgba(255,255,255,0.9)'); p.set(5, 5, 'rgba(255,255,255,0.7)'); return p.canvas(); })());
  // 阴影
  A.put('shadow', (() => { const p = new Painter(14, 4); p.ellipse(7, 2, 6.6, 1.8, 'rgba(20,10,30,0.35)'); return p.canvas(); })());
  A.put('shadow_big', (() => { const p = new Painter(22, 6); p.ellipse(11, 3, 10.5, 2.6, 'rgba(20,10,30,0.35)'); return p.canvas(); })());
  A.put('ring', (() => { const p = new Painter(24, 24); for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) { const d = Math.hypot(x + 0.5 - 12, y + 0.5 - 12); if (d > 9.5 && d < 12) p.set(x, y, '#ffffff'); } return p.canvas(); })());

  // 冰块（冻住的敌人 / 可站立）
  const ice = new Painter(18, 18);
  ice.rect(0, 0, 18, 18, 'rgba(170,225,255,0.55)');
  ice.frame(0, 0, 18, 18, '#eaf8ff');
  ice.frame(1, 1, 16, 16, 'rgba(120,190,240,0.8)');
  ice.line(3, 12, 11, 4, '#ffffff'); ice.line(5, 14, 14, 5, 'rgba(255,255,255,0.6)');
  ice.set(2, 2, '#ffffff'); ice.rect(2, 2, 3, 1, '#ffffff'); ice.rect(2, 3, 1, 2, '#ffffff');
  A.put('icecube', ice.canvas());

  // 检查点旗帜
  const flag = ['..rrrrrrrr.', '.rrrrrrrrrr', 'rrrhhhhrrrr', 'rrrrhhrrrrr', '.rrrrrrrrrr', '..rrrrrrrr.', '...rrrrr...'];
  A.putAnim('flag_off', [outlinedCanvas(spr(flag, pal('r #b8b0c8, h #e8e4f4')))]);
  A.putAnim('flag_on', [
    outlinedCanvas(spr(flag, pal('r #ff6f9c, h #ffe3ec'))),
    outlinedCanvas(spr(['..rrrrrrrr.', 'rrrrrrrrrr.', 'rrrhhhhrrr.', '.rrrrhhrrr.', '..rrrrrrrr.', '...rrrrrr..', '....rrr...'], pal('r #ff6f9c, h #ffe3ec'))),
  ]);
  // 终点旗杆顶球
  A.put('pole_ball', ball('#ffd35c', '#fff6c0'));

  // 钥匙
  A.put('key', outlinedCanvas(spr(KEY_ROWS, pal('y #ffd35c')), '#7a5a10'));

  // 开关（玫瑰 / 蓝）
  A.put('switch_rose', outlinedCanvas(spr(['..ccc..', '.ccccc.', 'ccccccc', 'CCCCCCC', 'kkkkkkk'], pal('c #ff7fa8, C #d94870, k #3a2a4a'))));
  A.put('switch_rose_down', outlinedCanvas(spr(['ccccccc', 'CCCCCCC', 'kkkkkkk'], pal('c #ff7fa8, C #d94870, k #3a2a4a'))));
  A.put('switch_blue', outlinedCanvas(spr(['..ccc..', '.ccccc.', 'ccccccc', 'CCCCCCC', 'kkkkkkk'], pal('c #5aa9ff, C #2f6fc9, k #3a2a4a'))));
  A.put('switch_blue_down', outlinedCanvas(spr(['ccccccc', 'CCCCCCC', 'kkkkkkk'], pal('c #5aa9ff, C #2f6fc9, k #3a2a4a'))));

  // 告示牌
  A.put('sign', outlinedCanvas(spr([
    '.wwwwwwwwwww...',
    '.wkkkkkkkkkw...',
    '.wkwwwwwwwwkw..'.slice(0, 16),
    '.wkkkkkkkkkw...',
    '.wkwwwwwwwww...',
    '.wwwwwwwwwww...',
    '......t.......',
    '......t.......',
    '......t.......',
  ], pal('w #c88a5a, k #7a4a2e, t #8a5a3a')), '#3a2218'));

  buildDecor();
}

// ---------------------------------------------------------------------
//  场景装饰（程序化生成）
// ---------------------------------------------------------------------
function leafBlob(p, cx, cy, r, cols, rng) {
  // 一簇圆组成的树冠：底层暗色，逐层叠亮色与高光点
  for (let i = 0; i < 7; i++) p.circle(cx + (rng() - 0.5) * r * 1.3, cy + (rng() - 0.5) * r * 0.9, r * (0.45 + rng() * 0.3), cols[0]);
  for (let i = 0; i < 7; i++) p.circle(cx + (rng() - 0.5) * r * 1.1, cy + (rng() - 0.5) * r * 0.7 - 1, r * (0.38 + rng() * 0.25), cols[1]);
  for (let i = 0; i < 5; i++) p.circle(cx + (rng() - 0.5) * r * 0.8, cy + (rng() - 0.5) * r * 0.5 - 2, r * (0.25 + rng() * 0.2), cols[2]);
  for (let i = 0; i < 14; i++) p.set((cx + (rng() - 0.5) * r * 1.7) | 0, (cy + (rng() - 0.5) * r * 1.2) | 0, cols[3]);
}

function makeTree(seed, canopy, trunk, w = 44, h = 52, blossom = true) {
  const rng = RNG(seed), p = new Painter(w, h), cx = w / 2, base = h;
  // 树干
  const tw = 5 + (rng() * 2 | 0);
  for (let y = h * 0.42 | 0; y < base; y++) {
    const t = (y - h * 0.42) / (h * 0.58), ww = tw + t * 3;
    p.rect(cx - ww / 2, y, ww, 1, trunk[0]);
    p.rect(cx - ww / 2, y, 1, 1, trunk[1]);
    p.rect(cx + ww / 2 - 1, y, 1, 1, trunk[2]);
  }
  // 枝杈
  p.line(cx, h * 0.55 | 0, cx - 9, h * 0.4 | 0, trunk[0]); p.line(cx + 1, h * 0.55 | 0, cx + 10, h * 0.4 | 0, trunk[0]);
  // 树冠
  leafBlob(p, cx, h * 0.3, w * 0.33, canopy, rng);
  leafBlob(p, cx - w * 0.2, h * 0.42, w * 0.2, canopy, rng);
  leafBlob(p, cx + w * 0.2, h * 0.4, w * 0.2, canopy, rng);
  if (blossom) for (let i = 0; i < 10; i++) {
    const x = (cx + (rng() - 0.5) * w * 0.75) | 0, y = (h * 0.32 + (rng() - 0.5) * h * 0.4) | 0;
    if (p.get(x, y) >>> 24) { p.set(x, y, '#fff2f6'); p.set(x + 1, y, '#ffd9e6'); p.set(x, y + 1, '#ffd9e6'); }
  }
  return p;
}

function makePine(seed) {
  const rng = RNG(seed), p = new Painter(28, 40);
  p.rect(12, 28, 4, 12, '#6a4a3a'); p.rect(15, 28, 1, 12, '#4a3030');
  const g = ['#2f8f5e', '#3fae6e', '#5fcf8a'];
  for (let i = 0; i < 4; i++) {
    const y = 22 + i * 6 - i * i * 0.8, hw = 4 + i * 3.2;
    for (let yy = 0; yy < 9; yy++) for (let xx = -hw - yy * 0.9; xx <= hw + yy * 0.9; xx++) {
      p.set(14 + xx, (y + yy) | 0, g[Math.min(2, ((yy / 4) | 0) + (xx < 0 ? 0 : 1))]);
    }
  }
  for (let yy = 0; yy < 9; yy++) for (let xx = -3 - yy * 0.9; xx <= 3 + yy * 0.9; xx++) p.set(14 + xx, 6 + yy, g[2]);
  // 积雪
  for (let i = 0; i < 5; i++) { const x = 14 + (rng() - 0.5) * 18 | 0, y = 10 + rng() * 20 | 0; if (p.get(x, y) >>> 24) { p.set(x, y, '#ffffff'); p.set(x + 1, y, '#eaf6ff'); p.set(x, y - 1, '#ffffff'); } }
  p.rect(11, 4, 7, 2, '#ffffff'); p.rect(12, 3, 5, 1, '#ffffff');
  return p;
}

function makeCrystal(seed, color) {
  const rng = RNG(seed), w = 16, h = 26, p = new Painter(w, h);
  const [r, g, b] = hexToRgb(color);
  const dark = shade(color, -0.35), light = shade(color, 0.55);
  const shard = (cx, top, bot, hw) => {
    for (let y = top; y < bot; y++) {
      const t = (y - top) / (bot - top), ww = Math.max(1, Math.round(hw * (1 - t * t * 0.9) * (y - top < 4 ? (y - top) / 4 : 1)));
      p.rect(cx - ww, y, ww * 2, 1, color);
      if (ww > 1) { p.rect(cx - ww, y, 1, 1, light); p.rect(cx + ww - 1, y, 1, 1, dark); }
    }
  };
  shard(8, 0, 22, 5); shard(3, 8, 24, 3); shard(13, 11, 24, 3);
  p.set(7, 4, '#ffffff'); p.set(7, 5, '#ffffff'); p.set(6, 6, '#ffffff');
  return p;
}

function buildDecor() {
  const A = Art;
  // 桃花树（原野）
  const blossom = ['#e8709f', '#ff9fc0', '#ffc3d9', '#ffffff'];
  A.put('tree_peach', makeTree(11, blossom, ['#9a6248', '#c08a66', '#6a4030']).canvas());
  A.put('tree_peach2', makeTree(23, blossom, ['#9a6248', '#c08a66', '#6a4030'], 36, 44).canvas());
  A.put('tree_green', makeTree(7, ['#3f9c4a', '#5fc25e', '#8ee07a', '#c8f5a8'], ['#9a6248', '#c08a66', '#6a4030']).canvas());
  // 云端果园：白叶粉花的"云朵树"
  A.put('tree_sky', makeTree(31, ['#c9a3e6', '#e0c3f5', '#f5e6ff', '#ffffff'], ['#d9b98a', '#f0d9b0', '#a88a5a'], 40, 46).canvas());
  // 沼泽枯树
  const dead = new Painter(36, 46), dr = RNG(5);
  for (let y = 16; y < 46; y++) { const ww = 4 + (y - 16) * 0.12; dead.rect(18 - ww / 2, y, ww, 1, '#4a3a4a'); dead.rect(18 - ww / 2, y, 1, 1, '#6a5a6a'); }
  dead.line(18, 24, 7, 8, '#4a3a4a'); dead.line(7, 8, 2, 4, '#4a3a4a'); dead.line(19, 20, 30, 6, '#4a3a4a'); dead.line(30, 6, 35, 2, '#4a3a4a'); dead.line(18, 28, 12, 18, '#4a3a4a');
  for (let i = 0; i < 6; i++) dead.set(16 + (dr() * 4 | 0), 20 + (dr() * 20 | 0), '#2a1a2a');
  A.put('tree_dead', dead.canvas());
  // 雪松
  A.put('pine', makePine(3).canvas()); A.put('pine2', makePine(9).canvas());

  // 灌木
  for (const [name, cols] of [['bush', ['#3f9c4a', '#5fc25e', '#8ee07a']], ['bush_snow', ['#4a7a9a', '#7fb0cc', '#eaf6ff']], ['bush_swamp', ['#3a5a3a', '#5a8a4a', '#8ac05a']], ['bush_pink', ['#d9608f', '#ff8fb5', '#ffc3d9']]]) {
    const rng = RNG(name.length * 17), p = new Painter(22, 12);
    for (let i = 0; i < 6; i++) p.circle(4 + rng() * 14, 7 + rng() * 3, 3 + rng() * 2, cols[0]);
    for (let i = 0; i < 6; i++) p.circle(5 + rng() * 12, 5 + rng() * 3, 2.5 + rng() * 1.5, cols[1]);
    for (let i = 0; i < 5; i++) p.set(5 + rng() * 12 | 0, 3 + rng() * 4 | 0, cols[2]);
    A.put(name, p.canvas());
  }
  // 花草
  const flowers = ['#ffffff', '#ffd35c', '#ff8fb5', '#9fd8ff', '#ffb36b'];
  flowers.forEach((c, i) => {
    const p = new Painter(8, 9);
    p.set(3, 5, '#3f9c4a'); p.set(3, 6, '#3f9c4a'); p.set(3, 7, '#3f9c4a'); p.set(3, 8, '#2f7a3a'); p.set(4, 7, '#5fc25e');
    const r = 1 + (i % 2);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) p.set(3 + dx, 3 + dy, c);
    p.set(3, 3, i % 2 ? '#ff9a3a' : '#ffe066'); if (r === 2) { p.set(2, 2, c); p.set(4, 4, c); }
    A.put('flower' + i, p.canvas());
  });
  for (const [name, c, c2] of [['tuft', '#3f9c4a', '#7ee06a'], ['tuft_snow', '#9fc8e0', '#ffffff'], ['tuft_swamp', '#4a6a3a', '#8ac05a']]) {
    const p = new Painter(10, 7);
    for (const [x, h] of [[1, 3], [3, 5], [5, 4], [7, 5], [9, 3]]) { for (let y = 0; y < h; y++) p.set(x, 6 - y, y > h - 3 ? c2 : c); }
    A.put(name, p.canvas());
  }
  // 岩石 / 蘑菇
  const rock = new Painter(14, 9); rock.ellipse(7, 6, 6.5, 4, '#8a8498'); rock.ellipse(5, 4, 3.5, 2, '#b0aac0'); rock.rect(0, 8, 14, 1, '#5a5568'); A.put('rock', rock.canvas());
  for (const [name, cap, spot] of [['shroom', '#ff7fa8', '#fff6ea'], ['shroom_blue', '#5fb0f0', '#dff4ff'], ['shroom_glow', '#7ff0e0', '#ffffff']]) {
    const p = new Painter(12, 11); p.rect(5, 6, 3, 5, '#f0e0c8'); p.rect(5, 6, 1, 5, '#d0b89a'); p.ellipse(6, 6, 5.6, 4.6, cap); p.rect(0, 6, 12, 1, 'rgba(0,0,0,0)'); p.rect(1, 6, 10, 1, shade(cap, -0.3)); p.set(3, 3, spot); p.set(7, 2, spot); p.set(8, 5, spot); p.set(5, 5, spot);
    A.put(name, p.canvas());
  }
  // 水晶
  A.put('crystal', makeCrystal(1, '#5fe0e8').canvas());
  A.put('crystal2', makeCrystal(2, '#b07ff5').canvas());
  A.put('crystal3', makeCrystal(3, '#ff8fd0').canvas());
  // 钟乳石 / 石笋。会掉下来的落石用玫瑰色，顶上一道裂缝，和灰紫色的洞顶砖石区分开
  const stal = new Painter(10, 16); for (let y = 0; y < 16; y++) { const hw = Math.max(0, 4 - y * 0.27); stal.rect(5 - hw, y, hw * 2, 1, y === 0 ? '#2a1a34' : y > 12 ? '#70405a' : '#b8708a'); if (hw > 1 && y > 0) stal.rect(5 - hw, y, 1, 1, '#f0b0c0'); } A.put('stalactite', stal.canvas());
  // 冰棱：霜雪峰里的落冰，同一个形状换成淡蓝色，免得雪山上挂着紫色的石头
  const ic = new Painter(10, 16); for (let y = 0; y < 16; y++) { const hw = Math.max(0, 4 - y * 0.27); ic.rect(5 - hw, y, hw * 2, 1, y === 0 ? '#2a3a5a' : y > 12 ? '#78b0e0' : '#b8e0f8'); if (hw > 1 && y > 0) ic.rect(5 - hw, y, 1, 1, '#ffffff'); } A.put('icicle', ic.canvas());
  const stalag = new Painter(12, 10); for (let y = 0; y < 10; y++) { const hw = 0.5 + y * 0.55; stalag.rect(6 - hw, 9 - y, hw * 2, 1, '#6a5a80'); stalag.rect(6 - hw, 9 - y, 1, 1, '#9a8ab0'); } A.put('stalagmite', stalag.canvas());
  // 芦苇 / 灯笼草
  const reed = new Painter(8, 18); reed.rect(3, 2, 1, 16, '#6a9a4a'); reed.rect(2, 0, 3, 7, '#7a5a3a'); reed.rect(2, 0, 3, 1, '#5a3f2a'); reed.set(5, 8, '#8ac05a'); reed.set(6, 10, '#8ac05a'); A.put('reed', reed.canvas());
  // 栅栏
  const fence = new Painter(16, 13); fence.rect(1, 3, 2, 10, '#d9b98a'); fence.rect(13, 3, 2, 10, '#d9b98a'); fence.rect(0, 5, 16, 2, '#c8a070'); fence.rect(0, 9, 16, 2, '#c8a070'); fence.rect(1, 3, 2, 1, '#f0d9b0'); fence.rect(13, 3, 2, 1, '#f0d9b0'); A.put('fence', fence.canvas());
  // 雪人
  const snowman = new Painter(16, 22); snowman.ellipse(8, 16, 6.5, 5.5, '#ffffff'); snowman.ellipse(8, 8, 4.6, 4.4, '#ffffff'); snowman.set(6, 7, '#2e1a3a'); snowman.set(10, 7, '#2e1a3a'); snowman.rect(9, 8, 3, 1, '#ff9a3a'); snowman.rect(4, 12, 8, 1, '#ff5f7a'); snowman.rect(5, 13, 2, 3, '#ff5f7a'); for (let y = 0; y < 12; y++) for (let x = 0; x < 16; x++) { const dx = (x + 0.5 - 8) / 6.5, dy = (y + 0.5 - 16) / 5.5; if (dx * dx + dy * dy <= 1 && dx * dx + dy * dy > 0.55 && dx > 0.2) snowman.set(x, y, '#d0e8f5'); } A.put('snowman', snowman.canvas());
  // 火把 / 灯笼
  const torch = new Painter(8, 20); torch.rect(3, 6, 2, 14, '#7a5a3a'); torch.rect(2, 4, 4, 3, '#5a4a5a'); A.put('torch', torch.canvas());
  const lantern = new Painter(12, 24); lantern.rect(5, 0, 1, 20, '#5a4a5a'); lantern.rect(5, 3, 5, 1, '#5a4a5a'); lantern.rect(8, 4, 1, 2, '#5a4a5a'); lantern.rect(7, 6, 5, 7, '#ff6f7a'); lantern.frame(7, 6, 5, 7, '#8a2a3a'); lantern.rect(8, 8, 3, 3, '#ffe066'); A.put('lantern', lantern.canvas());
  // 旗帜（城堡）
  const banner = new Painter(12, 22); banner.rect(1, 1, 10, 1, '#c8a070'); banner.rect(2, 2, 8, 14, '#a8243f'); banner.rect(2, 2, 8, 1, '#d9365a'); for (let y = 0; y < 4; y++) banner.rect(2 + y, 16 + y, 8 - y * 2, 1, '#a8243f'); banner.ellipse(6, 9, 2.4, 2.2, '#ffd35c'); banner.rect(4, 12, 1, 2, '#8a5a3a'); A.put('banner', banner.canvas());
  // 终点：蜜心树（大树 + 发光蜜心果）
  const goal = makeTree(99, ['#e8709f', '#ff9fc0', '#ffc3d9', '#ffffff'], ['#9a6248', '#c08a66', '#6a4030'], 64, 72);
  A.put('goal_tree', goal.canvas());
  const gh = new Painter(24, 24); gh.blit(spr(HEART_ROWS, HEART_PAL), 4, 5); A.put('goal_heart', gh.outlined('#ffffff').canvas());
  // 火焰
  A.putAnim('flame', [0, 1, 2, 3].map(i => {
    const p = new Painter(10, 14), rng = RNG(i + 3);
    p.ellipse(5, 9, 3.6, 4.2, '#ff6a2f'); p.ellipse(5 + (rng() - 0.5) * 2, 8 - i % 2, 2.6, 3.4, '#ffa03a'); p.ellipse(5 + (rng() - 0.5) * 2, 9, 1.4, 2.2, '#ffe86a');
    p.set(5 + (i % 2 ? 1 : -1), 2, '#ff6a2f'); p.set(5 + (i % 2 ? -1 : 1), 3, '#ffa03a');
    return p.canvas();
  }));
  // 小鸟（背景点缀）
  A.putAnim('bird', [outlinedCanvas(spr(['..ww...', '.wwwk..', 'wwwww..', '.www...', '..w....'], pal('w #ffffff, k #3a1a3c'))),
    outlinedCanvas(spr(['.......', 'k..ww..', '.wwwww.', '..www..', '...w...'], pal('w #ffffff, k #3a1a3c')))]);
}
