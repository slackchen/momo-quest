// =====================================================================
//  art.js — 美术资源注册表 + 主角「桃桃」精灵
//  所有像素图都在启动时程序化生成（文本像素画 + 画笔），没有任何外部图片
// =====================================================================
'use strict';

const Art = {
  sprites: {},      // 名称 → 单张 canvas
  anims: {},        // 名称 → 帧数组 [canvas]
  frames: null,     // 主角各形态动画帧
  warnings: ArtWarnings,
  put(name, c) { const img = c instanceof Painter ? c.canvas() : c; img.__name = name; this.sprites[name] = img; return img; },
  putAnim(name, arr) { this.anims[name] = arr.map(c => c instanceof Painter ? c.canvas() : c); return arr; },

  init() {
    // 各构建函数分散在 art_*.js 中；逐个调用，缺失的跳过（便于单独走查美术）
    for (const fn of ['buildPlayer', 'buildEnemies', 'buildItems', 'buildTiles', 'buildDecor', 'buildBackgrounds']) {
      if (typeof globalThis[fn] === 'function') globalThis[fn]();
    }
    return this;
  },
};

// ---------------------------------------------------------------------
//  主角：桃桃
//  头部(16x13) 与 身体(16x11) 分开绘制再合成，4 种表情 × 7 种姿势
// ---------------------------------------------------------------------
const FORMS = {
  base:  { name: '蜜桃', main: '#ff6b8a', shade: '#d94a6e', hair: null },
  flame: { name: '焰桃', main: '#ff8a3a', shade: '#d6581f', hair: null },
  frost: { name: '霜桃', main: '#63b9f2', shade: '#2f86c9', hair: null },
  gale:  { name: '风桃', main: '#5fcf8f', shade: '#2f9c62', hair: null },
  titan: { name: '巨桃', main: '#ffc93c', shade: '#e0951f', hair: '#ffe08a' },
};

const P_PAL = pal(`
  H #ffa3c4, h #ffd3e3, d #e2709c,
  s #ffe4cf, S #f3bda2, e #5b2a4b, w #ffffff, c #ff8fa8, m #d5526c,
  L #7fd35b, l #3f9f4c,
  o #ff6b8a, O #d94a6e, a #fff9ef, b #8c4d3b, B #5a2c28, y #ffd35c
`);

const HEADS = {
  normal: [
    '.......l........',
    '......lLl.......',
    '...HHHHHHHHHH...',
    '..HHhhhHHHHHHH..',
    '.HHhhhHHHHHHHHH.',
    '.HhHHHHHHHHHHHH.',
    'HHHHHHHHHHHHHHHH',
    'dHHHssHHHHssHHHd',
    'dHsseesssseessHd',
    'dHssewssssewssHd',
    'dHcseesssseescHd',
    'dHcssssmmsssscHd',
    '.HSSssssssssSSH.',
  ],
  blink: [
    '.......l........',
    '......lLl.......',
    '...HHHHHHHHHH...',
    '..HHhhhHHHHHHH..',
    '.HHhhhHHHHHHHHH.',
    '.HhHHHHHHHHHHHH.',
    'HHHHHHHHHHHHHHHH',
    'dHHHssHHHHssHHHd',
    'dHssssssssssssHd',
    'dHsseesssseessHd',
    'dHcsssssssssscHd',
    'dHcssssmmsssscHd',
    '.HSSssssssssSSH.',
  ],
  happy: [
    '.......l........',
    '......lLl.......',
    '...HHHHHHHHHH...',
    '..HHhhhHHHHHHH..',
    '.HHhhhHHHHHHHHH.',
    '.HhHHHHHHHHHHHH.',
    'HHHHHHHHHHHHHHHH',
    'dHHHssHHHHssHHHd',
    'dHsseesssseessHd',
    'dHsessssssssesHd',
    'dHcsssssssssscHd',
    'dHcsssmmmmssscHd',
    '.HSSssssssssSSH.',
  ],
  hurt: [
    '.......l........',
    '......lLl.......',
    '...HHHHHHHHHH...',
    '..HHhhhHHHHHHH..',
    '.HHhhhHHHHHHHHH.',
    '.HhHHHHHHHHHHHH.',
    'HHHHHHHHHHHHHHHH',
    'dHHHssHHHHssHHHd',
    'dHsssesssssessHd',
    'dHssessssssessHd',
    'dHcsssssssssscHd',
    'dHcssssmmsssscHd',
    '.HSSssssssssSSH.',
  ],
};

const BODIES = {
  idle: [
    '......oooo......',
    '....ooaaaaoo....',
    '...oooaaaaooo...',
    '...sOoaaaaoOs...',
    '....OOaaaaOO....',
    '...oOOaaaaOOo...',
    '..oooooooooooo..',
    '..OOOOOOOOOOOO..',
    '.....sS..Ss.....',
    '.....bB..Bb.....',
    '....bbB..Bbb....',
  ],
  run1: [
    '......oooo......',
    '....ooaaaaoo....',
    '...oooaaaaooo...',
    '..s.OoaaaaoO.s..',
    '...OOOaaaaOOO...',
    '..oOOaaaaaaOOo..',
    '.ooooooooooooo..',
    '.OOOOOOOOOOOOO..',
    '.....sS...Ss....',
    '....Bbb..Bbb....',
    '....Bbb..Bbb....',
  ],
  run2: [
    '......oooo......',
    '....ooaaaaoo....',
    '...oooaaaaooo...',
    '...sOoaaaaoOs...',
    '....OOaaaaOO....',
    '...oOOaaaaOOo...',
    '...oooooooooo...',
    '...OOOOOOOOOO...',
    '......sS.Ss.....',
    '.....Bbb.Bbb....',
    '................',
  ],
  run3: [
    '......oooo......',
    '....ooaaaaoo....',
    '...oooaaaaooo...',
    '..s.OoaaaaoO.s..',
    '...OOOaaaaOOO...',
    '..oOOaaaaaaOOo..',
    '..oooooooooooo..',
    '..OOOOOOOOOOOO..',
    '....Ss.....sS...',
    '...Bbb.....Bbb..',
    '...Bbb.....Bbb..',
  ],
  jump: [
    '......oooo......',
    '..s.ooaaaaoo..s.',
    '..soOoaaaaoOos..',
    '...OOoaaaaoOO...',
    '....OOaaaaOO....',
    '...oOOaaaaOOo...',
    '..oooooooooooo..',
    '..OOOOOOOOOOOO..',
    '.....sS...Ss....',
    '....Bbb..Bbb....',
    '................',
  ],
  fall: [
    '......oooo......',
    '..s.ooaaaaoo..s.',
    '..soOoaaaaoOos..',
    '...OOoaaaaoOO...',
    '....OOaaaaOO....',
    '...oOOaaaaOOo...',
    '..oooooooooooo..',
    '..OOOOOOOOOOOO..',
    '....sS....Ss....',
    '...Bbb....Bbb...',
    '................',
  ],
  crouch: [
    '....OOaaaaOO....',
    '..oooooooooooo..',
    '..OOOOOOOOOOOO..',
    '.....sS..Ss.....',
    '.....bB..Bb.....',
    '....bbB..Bbb....',
  ],
  throw: [
    '......oooo......',
    '....ooaaaaoo....',
    '...oooaaaaoooss.',
    '...sOoaaaaoOO...',
    '....OOaaaaOO....',
    '...oOOaaaaOOo...',
    '..oooooooooooo..',
    '..OOOOOOOOOOOO..',
    '.....sS..Ss.....',
    '.....bB..Bb.....',
    '....bbB..Bbb....',
  ],
};

const OUTLINE_COLOR = '#3a1a3c';

// 姿势表：[表情, 身体, 头部Y偏移, 身体Y偏移]
const POSES = {
  idle:   [['normal', 'idle', 0, 0], ['blink', 'idle', 0, 0]],
  run:    [['normal', 'run1', 0, 0], ['normal', 'run2', 0, -1], ['normal', 'run3', 0, 0], ['normal', 'run2', 0, -1]],
  jump:   [['normal', 'jump', 0, 0]],
  fall:   [['normal', 'fall', 0, 0]],
  skid:   [['hurt', 'run1', 0, 0]],
  crouch: [['normal', 'crouch', 5, 5]],
  climb:  [['normal', 'jump', 0, 0], ['normal', 'fall', 0, 0]],
  hurt:   [['hurt', 'jump', 0, 0]],
  dash:   [['hurt', 'run1', 0, 0]],
  pound:  [['hurt', 'crouch', 2, 2]],
  throw:  [['normal', 'throw', 0, 0]],
  win:    [['happy', 'jump', 0, 0], ['happy', 'fall', 0, 0]],
  swim:   [['normal', 'jump', 0, 0], ['normal', 'fall', 0, 0]],
};

/** 合成头 + 身体 → 描边 → 画布。所有帧统一 22x30，脚底线在 y=29，水平中心 x=11 */
function composeMomo(head, body, form, white, headDY = 0, bodyDY = 0) {
  const H = spr(HEADS[head], P_PAL), B = spr(BODIES[body], P_PAL);
  const p = new Painter(20, 28);
  p.blit(B, 2, 4 + 13 + bodyDY);
  p.blit(H, 2, 4 + headDY);
  if (white) return p.silhouette(white === true ? '#ffffff' : white).outlined(white === true ? '#ffffff' : white).canvas();
  const f = FORMS[form];
  if (f.hair) p.replace({ [P_PAL.H]: f.hair, [P_PAL.h]: '#fff3c4' });
  if (form !== 'base') p.replace({ [P_PAL.o]: f.main, [P_PAL.O]: f.shade });
  return p.outlined(OUTLINE_COLOR).canvas();
}

function buildPlayer() {
  const frames = {};
  for (const form of Object.keys(FORMS)) {
    const F = { white: {} };
    for (const k in POSES) {
      F[k] = POSES[k].map(([h, b, hy, by]) => composeMomo(h, b, form, false, hy, by));
      F.white[k] = POSES[k].map(([h, b, hy, by]) => composeMomo(h, b, form, true, hy, by));
    }
    frames[form] = F;
  }
  // 巨桃形态：帧放大 2 倍（粗颗粒像素，强调"巨大"）
  const up = c => { const q = newCanvas(c.width * 2, c.height * 2); ctxOf(q).drawImage(c, 0, 0, q.width, q.height); return q; };
  const big = { white: {} };
  for (const k in POSES) {
    big[k] = frames.titan[k].map(up);
    big.white[k] = frames.titan.white[k].map(up);
  }
  frames.titanBig = big;
  Art.frames = frames;
  Art.frameAnchor = { cx: 11, feet: 29 };
  // 肖像（HUD / 对话用）
  Art.put('face', composePortrait('normal'));
  Art.put('face_happy', composePortrait('happy'));
  Art.put('face_hurt', composePortrait('hurt'));
}

function composePortrait(head) {
  const p = new Painter(20, 18); p.blit(spr(HEADS[head], P_PAL), 2, 2);
  return p.outlined(OUTLINE_COLOR).canvas();
}
