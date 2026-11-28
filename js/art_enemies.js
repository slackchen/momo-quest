// =====================================================================
//  art_enemies.js — 敌人与 Boss 精灵
// =====================================================================
'use strict';

function buildEnemies() {
  const A = Art;

  // ---- 梅栗宝 Sourbud：会走路的酸梅子（栗宝位） ----
  const SB = pal('p #a06fd0, P #cfa6f0, q #6f41a0, g #6cc55a, k #2e1a3a, w #ffffff, f #4a2a6e');
  const sbTop = [
    '.......gg.......',
    '....pppppppp....',
    '..ppPPpppppppp..',
    '.ppPPPppppppppq.',
    '.pPPppppppppqq..',
    'pppkkppppppkkppp',
    'pppppkppppkppppp',
    'pppwwwppppwwwppp',
    'pppwkwppppwkwppp',
    'pppwwwppppwwwppp',
    'ppppppkppkpppppp',
    'pppppppkkppppppp',
  ];
  const sbA = outlinedCanvas(spr([...sbTop, 'ppffffppppffffpp', '.ffff....ffff...'], SB));
  const sbB = outlinedCanvas(spr([...sbTop, 'pppffffppffffppp', '..ffff....ffff..'], SB));
  A.putAnim('sourbud', [sbA, sbB]);
  // 被踩扁
  const sbSq = newCanvas(18, 10), sx = ctxOf(sbSq);
  sx.drawImage(sbA, 0, 0, 18, 7); A.put('sourbud_squash', sbSq);

  // ---- 莓龟 Shelly：粉色浆果壳的小龟（乌龟位） ----
  const SH = pal('g #7ee0a0, G #3f9c62, r #ff7396, R #d94870, c #fff3e0, k #2e1a3a, w #ffffff');
  const shTop = [
    '.........gggg...',
    '........gggggg..',
    '........ggwkgg..',
    '...rrrr.gggggg..',
    '..rrrrrrgggggg..',
    '.rrrrrrrrgggg...',
    '.rrccrrrrrgg....',
    'rrrrrrrrrrrr....',
    'rrccrrrccrrr....',
    'rrrrrrrrrrrr....',
    'rrccrrrccrrr....',
    '.rrrrrrrrrr.....',
    '.cccccccccc.....',
    '..RRRRRRRR......',
  ];
  const shA = outlinedCanvas(spr([...shTop, '..gg....ggg.....', '..gg....gggg....'], SH));
  const shB = outlinedCanvas(spr([...shTop, '....gg..gg......', '...ggg..ggg.....'], SH));
  A.putAnim('shelly', [shA, shB]);
  const shellA = outlinedCanvas(spr([
    '....rrrrrr......',
    '..rrrrrrrrrr....',
    '.rrrrrrrrrrrr...',
    '.rrccrrrccrrr...',
    'rrrrrrrrrrrrrr..',
    'rrccrrrccrrrrr..',
    'rrrrrrrrrrrrrr..',
    '.cccccccccccc...',
    '..RRRRRRRRRR....',
  ], SH));
  const shellB = outlinedCanvas(spr([
    '....rrrrrr......',
    '..rrrrrrrrrr....',
    '.rrrrrrrrrrrr...',
    '.rrrrrccrrrrr...',
    'rrrccrrrrrccrr..',
    'rrrrrrrccrrrrr..',
    'rrrrrrrrrrrrrr..',
    '.cccccccccccc...',
    '..RRRRRRRRRR....',
  ], SH));
  A.putAnim('shell', [shellA, shellB]);

  // ---- 刺刺莓 Bramble：浑身是刺、不能踩（刺猬位） ----
  const BR = pal('b #c8386e, B #8e2250, h #ff7fa8, t #f4f0e8, k #2e1a3a, w #ffffff');
  const bramble = () => {
    const p = new Painter(22, 16);
    p.ellipse(11, 8.5, 7, 6, BR.b);
    // 刺
    const thorns = [[-6, -5], [0, -7], [6, -5], [-7.5, 0], [7.5, 0], [-6, 5], [0, 7], [6, 5]];
    for (const [dx, dy] of thorns) { p.line(11, 8, 11 + dx * 1.25, 8 + dy * 1.25, BR.t); p.set(11 + dx * 1.25, 8 + dy * 1.25, BR.h); }
    // 高光与底影
    for (let y = 0; y < 16; y++) for (let x = 0; x < 22; x++) {
      const dx = (x + 0.5 - 11) / 7, dy = (y + 0.5 - 8.5) / 6, d = dx * dx + dy * dy;
      if (d <= 1 && d > 0.55 && dx < -0.1 && dy < -0.1) p.set(x, y, BR.h);
      if (d <= 1 && d > 0.6 && dy > 0.25) p.set(x, y, BR.B);
    }
    return p;
  };
  const brA = bramble(), brB = bramble();
  const face = (p, shift) => {
    const y = 7 + shift;
    p.set(8, y, BR.k); p.set(9, y, BR.k); p.set(13, y, BR.k); p.set(14, y, BR.k);      // 眼
    p.set(8, y - 1, BR.k); p.set(14, y - 1, BR.k); p.set(7, y - 1, BR.k); p.set(15, y - 1, BR.k); // 眉
    p.set(11, y + 2, BR.k);
  };
  face(brA, 0); face(brB, 1);
  A.putAnim('bramble', [outlinedCanvas(brA), outlinedCanvas(brB)]);

  // ---- 醋蝠 Zipbat：倒挂着，靠近就会俯冲 ----
  const ZB = pal('b #6a58b8, B #3d2f7a, w #ffffff, k #1e1636, y #ffe066, f #ff8fa8');
  const zbUp = outlinedCanvas(spr([
    '.B............B.',
    '.BB..........BB.',
    '.BBB..B..B..BBB.',
    '.BBBB.bbbbbBBBB.',
    '..BBBbbfbfbbbB..',
    '...BBbwybbywbB..',
    '....Bbbbbbbb....',
    '.....bwbbwb.....',
    '......bBb.......',
  ], ZB));
  const zbDown = outlinedCanvas(spr([
    '......B..B......',
    '.....bbbbbb.....',
    '.....bwybbywb...',
    '.BB..bbbbbbb....',
    '.BBBBbbbbbbb....',
    '..BBBbwbbwb.....',
    '...BB..bBb......',
    '..B....bB.......',
  ], ZB));
  A.putAnim('zipbat', [zbUp, zbDown]);

  // ---- 跳跳果冻 Gummy：一蹦一蹦的酸果冻 ----
  const GU = pal('g #b5e864, G #74b83c, h #eafac0, k #2e3a1a, w #ffffff, p #ff9fb8');
  const guSq = outlinedCanvas(spr([
    '....gggggggg....',
    '..gghhgggggggg..',
    '.gghggggggggggg.',
    '.ggkwkgggggkwkg.',
    '.gggggggkkggggg.',
    'gGGGGGGGGGGGGGGg',
    '.GGGGGGGGGGGGGG.',
  ], GU));
  const guSt = outlinedCanvas(spr([
    '......gggg......',
    '....gghhgggg....',
    '...gghggggggg...',
    '...gggggggggg...',
    '..ggkwkggggkwkg.',
    '..ggggggggggggg.',
    '..ggggggkkggggg.',
    '..ggggggggggggg.',
    '..gGGGGGGGGGGgg.',
    '...GGGGGGGGGGG..',
    '....GGGGGGGGG...',
  ], GU));
  A.putAnim('gummy', [guSq, guSt]);

  // ---- 小怨灵 Wisp：你不看它它才靠近 ----
  const WI = pal('w #f6f2ff, W #c9bfe8, k #2e1a3a, b #7fc8f5');
  const wiTop = [
    '.....wwwwww.....',
    '...wwwwwwwwww...',
    '..wwwwwwwwwwww..',
    '.wwkkwwwwwwkkww.',
    '.wwkkwwwwwwkkww.',
    'wwkkkkwwwwkkkkww',
    'wwwwwwwwwwwwwwww',
    'wwwbwwwwwwwwbwww',
    'wwwwbwwkkwwbwwww',
    '.wwwwwwwwwwwwww.',
  ];
  A.putAnim('wisp', [
    outlinedCanvas(spr([...wiTop, '.WwwWwwWwwWwwWW.', '..W..W..W..W.W..'], WI)),
    outlinedCanvas(spr([...wiTop, '.wWwwWwwWwwWwwW.', '.W..W..W..W..W..'], WI)),
  ]);

  // ---- 芥末食人花 Wasabi Snap：从水管里探头 ----
  const WS = pal('y #ffd84a, Y #e0a52e, o #ff9a3a, k #3a1a2e, w #ffffff, r #ff6b8a, s #4fb04a, S #2f7a3a');
  const wsStem = [
    '.......ss.......',
    '..S....ss....S..',
    '.SSS...ss...SSS.',
    '..SSSS.ss.SSSS..',
    '...SSSSssSSSS...',
    '....SSSssSSS....',
    '......sss.......',
    '.......ss.......',
    '.......ss.......',
    '.......ss.......',
    '.......ss.......',
  ];
  const wsHeadOpen = [
    '....yyyyyyyy....',
    '..yyyyyyyyyyyy..',
    '.yyyyoooooooyyy.',
    '.yyyooooooooyyy.',
    'yyyyrrrrrrrryyyy',
    'yyrwwwwwwwwwwryy',
    'yyrkkkkkkkkkkryy',
    'yyrkkkkkkkkkkryy',
    'yyrwwwwwwwwwwryy',
    'yyyyrrrrrrrryyyy',
    '.YyyyyyyyyyyyyY.',
    '..YYyyyyyyyyYY..',
  ];
  const wsHeadClosed = [
    '....yyyyyyyy....',
    '..yyyyyyyyyyyy..',
    '.yyyyoooooooyyy.',
    '.yyyooooooooyyy.',
    'yyyyyyyyyyyyyyyy',
    'yyyrrrrrrrrrryyy',
    'yyyyyyyyyyyyyyyy',
    'YyyyyyyyyyyyyyyY',
    '.YyyyyyyyyyyyyY.',
    '..YYyyyyyyyyYY..',
  ];
  A.putAnim('wasabi', [
    outlinedCanvas(spr([...wsHeadOpen, ...wsStem], WS)),
    outlinedCanvas(spr([...wsHeadClosed, '................', ...wsStem], WS)),
  ]);

  // ---- 炮弹梅 Sour Bullet ----
  const BL = pal('k #4a4560, K #2a2638, h #807aa0, w #ffffff, o #ff9a3a, r #ff5f7a');
  A.putAnim('bullet', [outlinedCanvas(spr([
    '....kkkkkk......',
    '..kkhkkkkkkk....',
    'okkkkKKkkKKkkk..',
    'kkkkkwwkkwwkkkk.',
    'kkkkkwKkkKwkkkk.',
    'kkkkkkkkkkkkkkkk',
    '.kkkkkkkkkkkkkk.',
    '..kkkkkkkkkkkk..',
    '....KKKKKKKK....',
  ], BL))]);

  // ---- 酸鱼 Sourfish：从水里跃出 ----
  const FISH = [
    '..b..........bb.',
    '.bbbb.....bbbbB.',
    'bbhbbbbbbbbbbBB.',
    'bkwbbbbbbbbbbbB.',
    'bbpkbbbbbbbbbbB.',
    'bbbbbbbbbpppbBB.',
    '.BbbbbbbbbbbbB..',
    '..BB.......BBB..',
  ];
  A.put('sourfish', outlinedCanvas(spr(FISH, pal('b #5fb0e8, B #2f7fc0, h #c0e8ff, w #ffffff, k #1e1636, p #ff8fa8'))));
  // ---- 酸鲤 AcidCarp：浮在沼泽的酸水面上。一身的酸，碰不得；冻成冰块就是一块能踩的浮冰 ----
  // 锦鲤配色（橙身白肚）在深紫的夜景和翠绿的酸水前都扎眼；背鳍尖上挂着酸液（绿）。头朝左
  const CARP = pal('o #ff9a3c, O #d9552a, h #ffd98a, w #fff6e0, k #2e1a3a, g #c8ee4a, p #ff8fa8');
  // 第 6 行的上沿是水面：背鳍、鱼背、眼睛露在水面上
  A.put('acidcarp', outlinedCanvas(spr([
    '.........ggggggg........',
    '........gOOOOOOOg....OO.',
    '...hhhoooOOOOOOOOoooOOOO',
    '.hhhooooooooooooooooOOOO',
    'ohhooooooooooooooooooOOO',
    'oowkoooooooooooooooOOO.',
    '.oooooooopkoooooooooOO..',
    '.oooooooopkoooooooooOOOO',
    '.owwwwoooooooooooooOOOO',
    '..owwwwwwwwwwooooooOOO.',
    '...owwwwwwwwwwwwoooooOO',
    '......oowwwwwwOOwwwoo...',
    '.......oowwwwwwwoo......',
    '.........oooooo.........',
  ], CARP)));

  // ---- 炮台 Cannon ----
  const CN = pal('k #55506e, K #2a2638, h #8a85a8, r #ff5f7a');
  A.put('cannon', spr([
    '..KKKKKKKKKKK...',
    '.Kkkkkkkkkkkkk..',
    '.Kkkhhhhhhhhkk..',
    '.Kkkkkkkkkkkrr..',
    '.Kkkkkkkkkkkrr..',
    '.Kkkhhhhhhhhrr..',
    '.Kkkkkkkkkkkkk..',
    '..KKKKKKKKKKK...',
    '....KKKKKKK.....',
    '...KkkkkkkkK....',
    '...KkkkkkkkK....',
    '...KkkkkkkkK....',
    '..KKKKKKKKKKK...',
  ], CN));

  // ---- 弹弹菇 Bounce mushroom ----
  const BM = pal('r #ff7fa8, R #d94870, c #fff6ea, k #3a1a2e, g #e8d5b8');
  const bmTop = ['....rrrrrrrr....', '..rrrccrrrrrrr..', '.rrrccccrrrrrrr.', '.rrrrccrrrccrrr.', 'rrrrrrrrrrccrrrr', 'rrrrrrrrrrrrrrrr', 'rRRRRRRRRRRRRRRr'];
  A.putAnim('bounce', [
    outlinedCanvas(spr([...bmTop, '..gggggggggggg..', '...gggggggggg...', '...gggggggggg...'], BM)),
    outlinedCanvas(spr([...bmTop, '.RRRRRRRRRRRRRR.'], BM)),
  ]);

  // ---- 酸梅大王 King Sourplum（Boss，由部件程序化合成）----
  buildBoss();
}

// ---------------------------------------------------------------------
//  Boss：酸梅大王 —— 大酸梅 + 金冠 + 披风，40x44
// ---------------------------------------------------------------------
const BOSS_PAL = pal('p #7a48b8, P #5a2f90, q #9c6fd8, h #b892e8, k #2a1530, w #ffffff, r #ff4f6e, y #ffd35c, Y #e0a020, c #d9365a, C #a8243f, t #ffe4cf');

const BOSS_CROWN = [
  '...y.....y.....y.',
    '..yyy...yyy...yyy',
    '..yYyy.yYyy.yYyy',
    '.yyyyyyyyyyyyyyy',
    '.yYyyYyyyyyYyyYy',
];
const BOSS_EYES = {
  angry: [
    '  kkkk      kkkk  ',
    ' kkkkkk    kkkkkk ',
    ' kwwkkwk  kwwkkwk',
    ' wwwrrwk  wwwrrwk',
    ' wwwrrwk  wwwrrwk',
    ' kwwwwkk  kwwwwkk',
  ],
  hurt: [
    ' kkk        kkk  ',
    '   kkk    kkk    ',
    '     kkkkkk      ',
    '   kkk    kkk    ',
    ' kkk        kkk  ',
    '                ',
  ],
  dizzy: [
    '  kkkk    kkkk   ',
    ' kk  kk  kk  kk  ',
    ' kk k kk kk k kk ',
    ' kk  kk  kk  kk  ',
    '  kkkk    kkkk   ',
    '                ',
  ],
};
const BOSS_MOUTH = {
  frown: [
    ' kkkkkkkkkkkkkkkk ',
    'kkwwkkkkkkkkkkwwkk',
    'kkkkkkkkkkkkkkkkkk',
    ' kkkkkkkkkkkkkkkk ',
  ],
  open: [
    ' kkkkkkkkkkkkkkkk ',
    'kkwwkkkkkkkkwwkkkk',
    'kkkkrrrrrrrrrrkkkk',
    'kkkkrrrrrrrrrrkkkk',
    ' kkkkkkkkkkkkkkkk ',
    '  kkkkkkkkkkkkkk  ',
  ],
  grin: [
    '  kkkkkkkkkkkkkk  ',
    ' kwwwwwwwwwwwwwwk ',
    ' kkkkkkkkkkkkkkkk ',
    '                  ',
  ],
};

/** 合成一帧 Boss。opts: { eyes, mouth, armL, armR, squash } */
function bossFrame(opts) {
  const W = 52, H = 48;
  const p = new Painter(W, H);
  const cx = 26, base = 44;
  const sq = opts.squash || 0;               // >0 压扁，<0 拉长
  const bw = 36 + sq * 6, bh = 32 - sq * 8;
  const by = base - bh;
  // 披风（在身体后面向两侧和下方露出）
  p.ellipse(cx, by + bh * 0.62, bw / 2 + 7, bh / 2 + 5, BOSS_PAL.C);
  p.ellipse(cx, by + bh * 0.5, bw / 2 + 3, bh / 2 + 3, BOSS_PAL.c);
  // 脚
  p.ellipse(cx - 11, base - 1, 8, 5, BOSS_PAL.P);
  p.ellipse(cx + 11, base - 1, 8, 5, BOSS_PAL.P);
  // 身体
  p.ellipse(cx, by + bh / 2, bw / 2, bh / 2, BOSS_PAL.p);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (x + 0.5 - cx) / (bw / 2), dy = (y + 0.5 - (by + bh / 2)) / (bh / 2), d = dx * dx + dy * dy;
    if (d <= 1) {
      if (d > 0.62 && (dx > 0.15 || dy > 0.3)) p.set(x, y, BOSS_PAL.P);
      else if (d > 0.3 && dx < -0.25 && dy < -0.25) p.set(x, y, BOSS_PAL.q);
      if (d > 0.3 && d < 0.55 && dx < -0.4 && dy < -0.45) p.set(x, y, BOSS_PAL.h);
    }
  }
  // 手臂
  const armL = opts.armL || 0, armR = opts.armR || 0;   // 上举角度 0..1
  p.ellipse(cx - bw / 2 - 2, by + bh * 0.6 - armL * 14, 6, 6, BOSS_PAL.P);
  p.ellipse(cx + bw / 2 + 2, by + bh * 0.6 - armR * 14, 6, 6, BOSS_PAL.P);
  // 眼睛 + 嘴
  const eyes = spr(BOSS_EYES[opts.eyes], BOSS_PAL), mouth = spr(BOSS_MOUTH[opts.mouth], BOSS_PAL);
  p.blit(eyes, cx - 10, by + 9);
  p.blit(mouth, cx - 9, by + 18);
  // 金冠
  p.blit(spr(BOSS_CROWN, BOSS_PAL), cx - 8, by - 5);
  return p.outlined(BOSS_PAL.k);
}

function buildBoss() {
  A_putBoss('idle', [bossFrame({ eyes: 'angry', mouth: 'frown' }), bossFrame({ eyes: 'angry', mouth: 'frown', squash: 0.35 })]);
  A_putBoss('attack', [bossFrame({ eyes: 'angry', mouth: 'open', armL: 1, armR: 1 }), bossFrame({ eyes: 'angry', mouth: 'open', armL: 1, armR: 1, squash: 0.5 })]);
  A_putBoss('hurt', [bossFrame({ eyes: 'hurt', mouth: 'open', armL: 1, armR: 1 })]);
  A_putBoss('dizzy', [bossFrame({ eyes: 'dizzy', mouth: 'grin', squash: 0.3 }), bossFrame({ eyes: 'dizzy', mouth: 'grin', squash: 0.5 })]);
  A_putBoss('laugh', [bossFrame({ eyes: 'angry', mouth: 'grin', armL: 0.5, armR: 0.5 }), bossFrame({ eyes: 'angry', mouth: 'grin', armL: 1, armR: 1, squash: 0.3 })]);
}
function A_putBoss(name, painters) { Art.anims['boss_' + name] = painters.map(p => p.canvas()); }
