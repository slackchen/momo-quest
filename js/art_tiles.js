// =====================================================================
//  art_tiles.js — 六套主题瓦片集（全部程序化生成）
// =====================================================================
'use strict';

/**
 * 主题调色板。每套主题定义：地表草皮、土壤、砖块、石块、平台、水面/岩浆…
 */
const THEMES = {
  field: {
    label: '桃花原野',
    cap:   { base: '#5fc25e', light: '#a5ec7c', dark: '#3a8f48', ragged: '#2f7a3c' },
    soil:  { base: '#c9854f', dark: '#a5653a', light: '#e3a46c', speck: '#8a4e2e' },
    brick: { face: '#e48a4c', light: '#ffb476', dark: '#b55f30', mortar: '#6e3419' },
    stone: { face: '#b9b2c4', light: '#e2dcea', dark: '#8b8499', deep: '#5f596e' },
    plat:  { top: '#e8b878', face: '#b97a45', dark: '#7d4a28', nail: '#5a321a' },
    water: { top: '#5fc8f0', deep: '#2f7fc9', foam: '#eafaff' },
    leaf:  '#6cc55a',
  },
  cave: {
    label: '蜜糖洞窟',
    cap:   { base: '#8f7fae', light: '#b8a8d6', dark: '#655685', ragged: '#544672' },
    soil:  { base: '#6b5c88', dark: '#524569', light: '#8a7aa8', speck: '#3d3252' },
    brick: { face: '#7f74a8', light: '#a89cd0', dark: '#5c5280', mortar: '#3a3254' },
    stone: { face: '#8a80a8', light: '#b5abd4', dark: '#625880', deep: '#3f3858' },
    plat:  { top: '#a89cd0', face: '#7f74a8', dark: '#524569', nail: '#3d3252' },
    water: { top: '#4fb8d8', deep: '#2670a8', foam: '#d0f4ff' },
    leaf:  '#6cc55a',
  },
  frost: {
    label: '霜雪峰',
    cap:   { base: '#f4fbff', light: '#ffffff', dark: '#bfe2f2', ragged: '#9fcbe4' },
    soil:  { base: '#6c86a8', dark: '#526884', light: '#8aa6c6', speck: '#3d5068' },
    brick: { face: '#9fc8e8', light: '#d8efff', dark: '#6f9cc4', mortar: '#3f5f80' },
    stone: { face: '#a8b8cc', light: '#dce8f4', dark: '#7f90a8', deep: '#56667c' },
    plat:  { top: '#d8f0ff', face: '#9fc8e8', dark: '#5f88b0', nail: '#3f5f80' },
    water: { top: '#48a6e8', deep: '#1a5898', foam: '#eafaff' },   // 要一眼看出是「活水」，不能和浮冰的浅蓝混在一起
    leaf:  '#8fd0a0',
  },
  sky: {
    label: '天空果园',
    cap:   { base: '#8ad878', light: '#c8f5a0', dark: '#5fae52', ragged: '#4f9a46' },
    soil:  { base: '#efd39a', dark: '#d4b47a', light: '#fbe8bd', speck: '#b8955c' },
    brick: { face: '#f5e2b8', light: '#fff8e4', dark: '#d4b88a', mortar: '#a88a5a' },
    stone: { face: '#e0d8f0', light: '#ffffff', dark: '#b8acd4', deep: '#8a7ca8' },
    plat:  { top: '#ffffff', face: '#e8f0ff', dark: '#a8c0e0', nail: '#8aa6c8' },
    water: { top: '#a8e0ff', deep: '#5fa8e8', foam: '#ffffff' },
    leaf:  '#6cc55a',
  },
  swamp: {
    label: '酸雾沼泽',
    cap:   { base: '#8aa64a', light: '#b5cf6a', dark: '#5f7a30', ragged: '#4c6226' },
    soil:  { base: '#5c4a62', dark: '#46374c', light: '#766278', speck: '#30243a' },
    brick: { face: '#7a8a58', light: '#a3b578', dark: '#55623a', mortar: '#343d22' },
    stone: { face: '#7f7890', light: '#aaa3bc', dark: '#5a5468', deep: '#3a3548' },
    plat:  { top: '#a39a6a', face: '#7a6f48', dark: '#4f4830', nail: '#302c1e' },
    water: { top: '#8ac848', deep: '#4f8a2a', foam: '#e0ffc0' },   // 毒沼
    leaf:  '#8ac04a',
  },
  castle: {
    label: '酸梅城堡',
    cap:   { base: '#9a7fb0', light: '#c0a6d4', dark: '#6f558a', ragged: '#5e4678' },
    soil:  { base: '#75608c', dark: '#5b4870', light: '#9480aa', speck: '#423354' },
    brick: { face: '#7a6a90', light: '#a090b8', dark: '#554868', mortar: '#302640' },
    stone: { face: '#8a7ca0', light: '#b8aac8', dark: '#5f5470', deep: '#3c3450' },
    plat:  { top: '#b0a4c0', face: '#7a6a90', dark: '#4a3f5c', nail: '#302640' },
    water: { top: '#ff8a2f', deep: '#d94a1f', foam: '#ffe066' },   // 岩浆
    leaf:  '#8ac04a',
  },
};

// ---------------------------------------------------------------------
//  通用小工具
// ---------------------------------------------------------------------
function tilePainter(fn, w = 16, h = 16) { const p = new Painter(w, h); fn(p); return p.canvas(); }

/** 方块通用斜面：左上亮边、右下暗边、外框 */
function bevel(p, light, dark, edge, x = 0, y = 0, w = 16, h = 16) {
  p.rect(x, y, w, 1, light); p.rect(x, y, 1, h, light);
  p.rect(x, y + h - 1, w, 1, dark); p.rect(x + w - 1, y, 1, h, dark);
  if (edge) p.frame(x, y, w, h, edge);
}

const QMARK = ['.####.', '##..##', '....##', '..###.', '..##..', '......', '..##..'];

/** 问号砖（三帧流光） */
function makeQBlock(frame) {
  return tilePainter(p => {
    const face = '#ffc23c', light = '#ffe98c', dark = '#d9821f', edge = '#7a3f10';
    p.rect(0, 0, 16, 16, face);
    bevel(p, light, dark, edge);
    for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) p.set(x, y, edge);
    p.blit(spr(QMARK, pal('# ' + edge)), 5, 4);
    // 流光斜带
    const off = (frame * 8) % 32 - 8;
    for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) {
      if (x + y - off < 3 && x + y - off >= 0 && p.get(x, y) === colorOf(face)) p.set(x, y, light);
    }
  });
}

function makeGroundTile(th, mask, variant) {
  const { cap, soil } = THEMES[th];
  return tilePainter(p => {
    const rng = RNG(U.hash(mask, variant, th.length * 31 + 7) * 1e9 | 0);
    const N = mask & 1, E = mask & 2, S = mask & 4, W = mask & 8;
    p.rect(0, 0, 16, 16, soil.base);
    // 土壤颗粒
    for (let i = 0; i < 9; i++) { const x = rng() * 15 | 0, y = rng() * 15 | 0; p.set(x, y, soil.speck); if (rng() < 0.5) p.set(x + 1, y, soil.speck); }
    for (let i = 0; i < 4; i++) p.set(rng() * 15 | 0, rng() * 15 | 0, soil.light);
    const capH = th === 'castle' ? 0 : 5;
    if (N && capH) {
      p.rect(0, 0, 16, capH - 1, cap.base);
      p.rect(0, 0, 16, 1, cap.light);
      for (let x = 0; x < 16; x++) {
        const h = U.hash(x, variant, mask + 100) ;
        if (h < 0.55) p.set(x, capH - 1, cap.base);
        if (h < 0.22) { p.set(x, capH, cap.dark); p.set(x, capH - 1, cap.dark); }
        else if (h > 0.8) p.set(x, capH - 1, cap.ragged);
        if (th !== 'frost' && U.hash(x, variant, mask + 200) < 0.25) p.set(x, 1, cap.dark);
      }
      // 草皮下缘的阴影
      for (let x = 0; x < 16; x++) if (p.get(x, capH) === colorOf(soil.base)) p.set(x, capH, soil.dark);
    } else if (N) {
      // 城堡：顶部一条磨亮的石沿
      p.rect(0, 0, 16, 2, cap.base); p.rect(0, 0, 16, 1, cap.light);
    }
    if (W) {
      p.rect(0, N ? capH : 0, 1, 16 - (N ? capH : 0), soil.dark);
      if (N && capH) { p.rect(0, 1, 1, capH, cap.dark); p.set(0, 0, cap.base); }
      if (S) p.d[15 * 16] = 0;
    }
    if (E) {
      p.rect(15, N ? capH : 0, 1, 16 - (N ? capH : 0), soil.light);
      if (N && capH) { p.rect(15, 1, 1, capH, cap.base); p.set(15, capH, soil.dark); }
      if (S) p.d[15 * 16 + 15] = 0;
    }
    if (S) p.rect(0, 15, 16, 1, soil.dark);
    if (N && W) { p.d[0] = 0; }
    if (N && E) { p.d[15] = 0; }
    if (th === 'castle') {
      // 城堡地面画成石砖
      for (let y = 3; y < 16; y += 5) {
        for (let x = 0; x < 16; x++) p.set(x, y, soil.dark);
        for (let x = ((y / 5) | 0) % 2 ? 3 : 10; x < 16; x += 14) for (let yy = y + 1; yy < Math.min(16, y + 5); yy++) p.set(x, yy, soil.dark);
      }
    }
  });
}

function makeBrick(th) {
  const b = THEMES[th].brick;
  return tilePainter(p => {
    p.rect(0, 0, 16, 16, b.face);
    // 上排：整砖在 0-6 / 8-15，下排错缝
    p.rect(0, 7, 16, 1, b.mortar); p.rect(0, 15, 16, 1, b.mortar);
    p.rect(7, 0, 1, 7, b.mortar); p.rect(3, 8, 1, 7, b.mortar); p.rect(11, 8, 1, 7, b.mortar);
    p.rect(0, 0, 7, 1, b.light); p.rect(8, 0, 8, 1, b.light);
    p.rect(0, 8, 3, 1, b.light); p.rect(4, 8, 7, 1, b.light); p.rect(12, 8, 4, 1, b.light);
    p.rect(0, 6, 7, 1, b.dark); p.rect(8, 6, 8, 1, b.dark);
    p.rect(0, 14, 3, 1, b.dark); p.rect(4, 14, 7, 1, b.dark); p.rect(12, 14, 4, 1, b.dark);
    p.frame(0, 0, 16, 16, b.mortar);
  });
}

function makeStone(th, cracked = false) {
  const s = THEMES[th].stone;
  return tilePainter(p => {
    p.rect(0, 0, 16, 16, s.face);
    const rng = RNG(th.length * 5 + (cracked ? 3 : 1));
    for (let i = 0; i < 7; i++) p.set(rng() * 14 + 1 | 0, rng() * 14 + 1 | 0, s.dark);
    bevel(p, s.light, s.dark, s.deep);
    for (const [x, y] of [[1, 1], [14, 1], [1, 14], [14, 14]]) p.set(x, y, s.deep);
    if (cracked) {
      p.line(3, 2, 7, 6, s.deep); p.line(7, 6, 5, 10, s.deep); p.line(5, 10, 9, 13, s.deep); p.line(7, 6, 11, 5, s.deep); p.line(9, 13, 10, 8, s.deep);
    }
  });
}

function makeIce() {
  return tilePainter(p => {
    p.rect(0, 0, 16, 16, '#a8dcf8');
    p.rect(0, 0, 16, 1, '#e8f8ff'); p.rect(0, 0, 1, 16, '#e8f8ff');
    p.rect(0, 15, 16, 1, '#6fb0dc'); p.rect(15, 0, 1, 16, '#6fb0dc');
    p.line(2, 12, 10, 4, '#e0f4ff'); p.line(4, 14, 13, 5, '#c8ecff'); p.set(3, 3, '#ffffff');
    p.rect(6, 9, 2, 2, '#c8ecff');
  });
}

function makePipe(kind) {
  const main = '#4fc86a', light = '#a5ec7c', dark = '#2f8f4a', edge = '#16401f';
  return tilePainter(p => {
    if (kind === 'TL' || kind === 'TR') {
      p.rect(0, 0, 16, 16, main);
      if (kind === 'TL') { p.rect(0, 0, 16, 1, light); p.rect(0, 0, 1, 16, light); p.rect(1, 1, 4, 14, light); p.rect(5, 2, 2, 13, main); p.rect(0, 0, 1, 1, edge); p.rect(0, 15, 16, 1, dark); p.rect(0, 14, 16, 1, dark); }
      else { p.rect(10, 1, 4, 14, dark); p.rect(15, 0, 1, 16, dark); p.rect(0, 15, 16, 1, dark); p.rect(0, 14, 16, 1, dark); }
      p.frame(0, 0, 16, 16, edge); p.rect(0, 13, 16, 1, dark);
    } else {
      p.rect(2, 0, 12, 16, main);
      if (kind === 'L') { p.rect(2, 0, 1, 16, edge); p.rect(3, 0, 4, 16, light); p.rect(7, 0, 2, 16, main); }
      else { p.rect(9, 0, 3, 16, dark); p.rect(13, 0, 1, 16, edge); }
    }
  });
}

function makePlatform(th, style) {
  const t = THEMES[th].plat;
  return tilePainter(p => {
    if (style === 'bridge') {
      for (let x = 0; x < 16; x += 4) { p.rect(x, 1, 3, 3, t.top); p.rect(x, 4, 3, 1, t.dark); }
      p.rect(0, 2, 16, 1, t.face); return;
    }
    p.rect(0, 1, 16, 5, t.face);
    p.rect(0, 1, 16, 1, t.top); p.rect(0, 6, 16, 1, t.dark);
    p.set(2, 3, t.nail); p.set(13, 3, t.nail);
    if (th === 'frost') { p.set(5, 2, '#ffffff'); p.set(6, 2, '#ffffff'); }
  }, 16, 8);
}

/** 能站的云台：饱满的一朵云（16 x 12，碰撞面在最上面一行）。顶上一条淡金色高光 = 踩得上去；
 *  两一头没有相邻的云就做圆角并描一圈轮廓。背景里的装饰云是纯白、没有轮廓的，所以一眼能分清 */
function makeCloudTile(leftOpen, rightOpen) {
  const LX = [5, 3, 2, 1, 0, 0, 0, 0, 0, 1, 2, 4], RX = [11, 13, 14, 15, 16, 16, 16, 16, 16, 15, 14, 12];
  const COLS = ['#ffd878', '#fff1c0', '#ffffff', '#ffffff', '#ffffff', '#ffffff', '#ffffff', '#ffffff', '#dce8fb', '#a8bcf0', '#a8bcf0', '#a8bcf0'];
  return tilePainter(p => {
    for (let y = 0; y < 12; y++) p.rect(leftOpen ? 0 : LX[y], y, (rightOpen ? 16 : RX[y]) - (leftOpen ? 0 : LX[y]), 1, COLS[y]);
    for (let y = 1; y < 12; y++) { if (!leftOpen) p.set(LX[y], y, '#c8d4f4'); if (!rightOpen) p.set(RX[y] - 1, y, '#c8d4f4'); }
  }, 16, 12);
}

function makeCrumble(th) {
  const s = THEMES[th].stone;
  return tilePainter(p => {
    p.rect(0, 0, 16, 7, s.face); p.rect(0, 0, 16, 1, s.light); p.rect(0, 6, 16, 1, s.dark);
    p.line(3, 1, 5, 5, s.deep); p.line(5, 5, 4, 6, s.deep); p.line(11, 0, 9, 3, s.deep); p.line(9, 3, 12, 6, s.deep);
    p.frame(0, 0, 16, 7, s.deep);
  }, 16, 8);
}

/** 尖刺：返回画板（可再翻转成倒挂尖刺） */
function spikePainter() {
  const p = new Painter(16, 10);
  const c = '#d8d4e0', d = '#8a8498', e = '#3a3048';
  for (const x0 of [0, 8]) {
    for (let y = 0; y < 8; y++) { const hw = 0.5 + y * 0.44; p.rect(x0 + 4 - hw, y, hw * 2, 1, c); }
    p.line(x0 + 4, 0, x0 + 1, 7, e); p.line(x0 + 4, 0, x0 + 7, 7, d); p.line(x0 + 4, 1, x0 + 4, 6, '#ffffff');
  }
  p.rect(0, 8, 16, 2, d); p.rect(0, 8, 16, 1, '#ffffff');
  return p;
}

function makeSwitchBlock(c, C) {
  return tilePainter(p => {
    p.rect(0, 0, 16, 16, c);
    bevel(p, shade(c, 0.45), C, shade(C, -0.4));
    p.rect(4, 4, 8, 8, C); p.rect(5, 5, 6, 6, c); p.set(6, 6, shade(c, 0.6));
  });
}

function makeDoor() {
  return tilePainter(p => {
    p.rect(0, 0, 16, 16, '#2a2238');
    for (const x of [1, 6, 11]) { p.rect(x, 0, 3, 16, '#5a5070'); p.rect(x, 0, 1, 16, '#8a80a0'); p.rect(x + 2, 0, 1, 16, '#3a3048'); }
    p.rect(0, 5, 16, 2, '#5a5070'); p.rect(0, 11, 16, 2, '#5a5070'); p.rect(0, 5, 16, 1, '#8a80a0'); p.rect(0, 11, 16, 1, '#8a80a0');
  });
}

/** 地下空腔的背景：深色碎石，比土壤暗得多 */
function makeBackdrop(th) {
  const soil = THEMES[th].soil, rng = RNG(th.length * 13 + 5);
  return tilePainter(p => {
    p.rect(0, 0, 16, 16, shade(soil.base, -0.58));
    for (let i = 0; i < 7; i++) { const x = rng() * 14 | 0, y = rng() * 15 | 0; p.set(x, y, shade(soil.base, -0.42)); if (rng() < 0.5) p.set(x + 1, y, shade(soil.base, -0.42)); }
    for (let i = 0; i < 5; i++) p.set(rng() * 15 | 0, rng() * 15 | 0, shade(soil.base, -0.7));
  });
}

function makeWood(th) {
  const t = THEMES[th].plat;
  return tilePainter(p => {
    p.rect(0, 0, 16, 16, t.face);
    for (const x of [0, 8]) { p.rect(x, 0, 1, 16, t.dark); p.rect(x + 1, 0, 1, 16, t.top); p.rect(x + 7, 0, 1, 16, t.dark); }
    p.rect(4, 4, 1, 1, t.nail); p.rect(12, 11, 1, 1, t.nail);
  });
}

function buildTiles() {
  const T = {};
  for (const th of Object.keys(THEMES)) {
    const set = {};
    set.ground = [];
    for (let v = 0; v < 3; v++) { set.ground[v] = []; for (let m = 0; m < 16; m++) set.ground[v][m] = makeGroundTile(th, m, v); }
    set.brick = makeBrick(th);
    set.stone = makeStone(th, false);
    set.cracked = makeStone(th, true);
    set.ice = makeIce();
    set.platform = makePlatform(th);
    set.bridge = makePlatform(th, 'bridge');
    set.crumble = makeCrumble(th);
    set.wood = makeWood(th);
    set.backdrop = makeBackdrop(th);
    T[th] = set;
  }
  const common = {
    q: [makeQBlock(0), makeQBlock(1), makeQBlock(2)],
    used: tilePainter(p => { p.rect(0, 0, 16, 16, '#a8785a'); bevel(p, '#c89a78', '#7a5238', '#4a2e1e'); for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) p.set(x, y, '#4a2e1e'); }),
    pipeTL: makePipe('TL'), pipeTR: makePipe('TR'), pipeL: makePipe('L'), pipeR: makePipe('R'),
    cloud: makeCloudTile(false, false), cloudL: makeCloudTile(false, true), cloudM: makeCloudTile(true, true), cloudR: makeCloudTile(true, false), cloudLR: makeCloudTile(false, false),
    spike: spikePainter().canvas(),
    rose: makeSwitchBlock('#ff7fa8', '#d94870'),
    blue: makeSwitchBlock('#5aa9ff', '#2f6fc9'),
    door: makeDoor(),
  };
  common.spikeDown = spikePainter().flipY().canvas();
  T.common = common;
  Art.tiles = T;
}
