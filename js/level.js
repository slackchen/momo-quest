// =====================================================================
//  level.js — 瓦片定义、ASCII 关卡解析、砖块交互、地形绘制、装饰生成
// =====================================================================
'use strict';

// ---- 瓦片类型 ----
const T = {
  EMPTY: 0,
  GROUND: 1, BRICK: 2, Q_PEACH: 3, Q_POWER: 4, Q_LIFE:5, USED: 6, STONE: 7, CRACKED: 8, ICE: 9, WOOD: 10,
  PIPE_TL: 11, PIPE_TR: 12, PIPE_L: 13, PIPE_R: 14,
  PLATFORM: 15, CLOUD: 16, BRIDGE: 17, CRUMBLE: 18,
  SPIKE: 19, SPIKE_DOWN: 20,
  WATER: 21, WATER_DEEP: 22, LAVA: 23, LAVA_DEEP: 24,
  VINE: 25, ROSE: 26, BLUE: 27, DOOR: 28,
};
const SOLID_TILES = new Set([T.GROUND, T.BRICK, T.Q_PEACH, T.Q_POWER, T.Q_LIFE, T.USED, T.STONE, T.CRACKED, T.ICE, T.WOOD,
  T.PIPE_TL, T.PIPE_TR, T.PIPE_L, T.PIPE_R]);
const ONEWAY_TILES = new Set([T.PLATFORM, T.CLOUD, T.BRIDGE, T.CRUMBLE]);
const BLOCK_TILES = new Set([T.BRICK, T.Q_PEACH, T.Q_POWER, T.Q_LIFE, T.USED, T.CRACKED]);   // 可被顶的方块

// ---- 地图字符 → 瓦片 ----
const CHAR_TILE = {
  '#': T.GROUND, 'X': T.STONE, 'B': T.BRICK, 'K': T.CRACKED, 'I': T.ICE, 'W': T.WOOD,
  '?': T.Q_PEACH, 'M': T.Q_POWER, '+': T.Q_LIFE, 'U': T.USED,
  '[': T.PIPE_TL, ']': T.PIPE_TR, '{': T.PIPE_L, '}': T.PIPE_R,
  '=': T.PLATFORM, '-': T.CLOUD, ',': T.BRIDGE, '%': T.CRUMBLE,
  '^': T.SPIKE, 'v': T.SPIKE_DOWN,
  '~': T.WATER, 'w': T.WATER_DEEP, '_': T.LAVA, 'l': T.LAVA_DEEP,
  '|': T.VINE, 'P': T.ROSE, 'Q': T.BLUE, 'D': T.DOOR,
};
// ---- 地图字符 → 实体（kind[:参数], 锚点）----
const CHAR_ENT = {
  '*': ['peach', 'center'], 'S': ['shard', 'center'], 'o': ['gold', 'center'],
  '1': ['power:flame', 'center'], '2': ['power:frost', 'center'], '3': ['power:gale', 'center'], '4': ['power:titan', 'center'],
  'u': ['bounce', 'bottom'], 'k': ['key', 'center'], '&': ['switch', 'bottom'],
  'n': ['firebar', 'center'], 'c': ['cannon', 'bottom'],
  'g': ['sourbud', 'bottom'], 't': ['shelly', 'bottom'], 'y': ['bramble', 'bottom'], 'b': ['zipbat', 'top'],
  'j': ['gummy', 'bottom'], 'h': ['wisp', 'center'], 'z': ['sourfish', 'center'],
  's': ['sign', 'bottom'], 'F': ['checkpoint', 'bottom'], 'G': ['goal', 'bottom'], 'E': ['boss', 'bottom'],
  '!': ['torch', 'bottom'], 'x': ['stalactite', 'top'], 'q': ['firejet', 'bottom'], 'f': ['acidcarp', 'center'],
};
const EntKinds = {};   // 实体类注册表（各实体文件填充）

// 每套主题的默认装饰配置
const THEME_DECOR = {
  field:  { seed: 11, trees: 0.10, treeKinds: ['tree_peach', 'tree_peach2', 'tree_peach', 'tree_green'], bushes: 0.07, bushKinds: ['bush'], flowers: 0.55, flowerKinds: ['flower0', 'flower1', 'flower2', 'flower3', 'flower4'], tufts: 0.6, tuftKinds: ['tuft'], extras: [['rock', 0.02]] },
  cave:   { seed: 23, trees: 0.05, treeKinds: ['stalagmite', 'shroom_blue'], bushes: 0.07, bushKinds: ['crystal2', 'crystal3'], flowers: 0.12, flowerKinds: ['crystal', 'shroom_glow', 'shroom_glow'], tufts: 0.1, tuftKinds: ['rock'], extras: [] },
  frost:  { seed: 37, trees: 0.11, treeKinds: ['pine', 'pine2', 'pine', 'snowman'], bushes: 0.07, bushKinds: ['bush_snow'], flowers: 0.14, flowerKinds: ['rock'], tufts: 0.5, tuftKinds: ['tuft_snow'], extras: [] },
  sky:    { seed: 41, trees: 0.10, treeKinds: ['tree_sky', 'tree_sky', 'tree_peach2'], bushes: 0.08, bushKinds: ['bush_pink'], flowers: 0.5, flowerKinds: ['flower2', 'flower4', 'flower0'], tufts: 0.5, tuftKinds: ['tuft'], extras: [] },
  swamp:  { seed: 53, trees: 0.10, treeKinds: ['tree_dead', 'tree_dead', 'shroom_glow'], bushes: 0.08, bushKinds: ['bush_swamp'], flowers: 0.3, flowerKinds: ['reed', 'reed', 'shroom_glow'], tufts: 0.5, tuftKinds: ['tuft_swamp'], extras: [['lantern', 0.012]] },
  castle: { seed: 67, trees: 0.03, treeKinds: ['stalagmite'], bushes: 0.03, bushKinds: ['rock'], flowers: 0.05, flowerKinds: ['rock'], tufts: 0, tuftKinds: [], extras: [['torch', 0.06]] },
};

class Level {
  constructor(def) {
    this.def = def;
    this.id = def.id; this.name = def.name; this.theme = def.theme; this.music = def.music || def.theme;
    const rows = def.map;
    this.h = rows.length; this.w = Math.max(...rows.map(r => r.length));
    this.tiles = new Uint8Array(this.w * this.h);
    this.entities = [];
    this.spawn = { x: 40, y: 40 };
    this.pipeIndex = 0; this.signIndex = 0; this.pipes = []; this.signs = [];
    this.goal = null; this.boss = null; this.checkpointEnts = [];
    this.roseOn = !def.meta.blueFirst; this.switchTimer = 0;
    this.unlocked = false; this.doors = [];
    this.crumble = new Map();
    this.bumps = new Map();
    this.decor = [];
    this.lights = [];           // 静态光源 [{x,y,r,color}]
    this.parse();
    this.entCols = new Set(); for (const e of this.entities) if (e.tx !== undefined) this.entCols.add(e.tx);
    this.findEnclosed();
    this.makeDecor();
    // 移动平台
    for (const p of def.meta.platforms || []) this.add(new MovingPlatform(p.x * 16, p.y * 16, p.w * 16, p));
  }

  key(tx, ty) { return ty * this.w + tx; }
  inBounds(tx, ty) { return tx >= 0 && ty >= 0 && tx < this.w && ty < this.h; }
  tile(tx, ty) {
    if (ty < 0) return T.EMPTY;
    if (tx < 0 || tx >= this.w || ty >= this.h) return ty >= this.h ? T.EMPTY : T.STONE;   // 左右边界视为墙
    return this.tiles[ty * this.w + tx];
  }
  solid(tx, ty) {
    const t = this.tile(tx, ty);
    if (SOLID_TILES.has(t)) return true;
    if (t === T.ROSE) return this.roseOn;
    if (t === T.BLUE) return !this.roseOn;
    if (t === T.DOOR) return !this.unlocked;
    return false;
  }
  oneWay(tx, ty) {
    const t = this.tile(tx, ty);
    if (t === T.CRUMBLE) { const c = this.crumble.get(tx + ',' + ty); return !(c && c.state === 'gone'); }
    return ONEWAY_TILES.has(t);
  }
  setTile(tx, ty, t) {
    if (!this.inBounds(tx, ty)) return;
    const i = ty * this.w + tx, old = this.tiles[i];
    this.tiles[i] = t;
    // 挖开了一块实心砖（巨桃撞墙、开门…）：后面的暗洞可能就和外面通了，下次绘制前重算"封闭区域"
    if (old !== t && (SOLID_TILES.has(old) || old === T.DOOR) && !SOLID_TILES.has(t)) this.enclosed = null;
  }
  add(e) { this.entities.push(e); return e; }
  isLiquid(tx, ty) { const t = this.tile(tx, ty); return t === T.WATER || t === T.WATER_DEEP || t === T.LAVA || t === T.LAVA_DEEP; }
  isWater(tx, ty) { const t = this.tile(tx, ty); return t === T.WATER || t === T.WATER_DEEP; }

  // ---------------------------------------------------------------
  //  解析 ASCII 地图
  // ---------------------------------------------------------------
  parse() {
    const m = this.def.meta, rows = this.def.map;
    for (let ty = 0; ty < this.h; ty++) {
      const row = rows[ty] || '';
      for (let tx = 0; tx < this.w; tx++) {
        const ch = row[tx] || ' ';
        if (ch === ' ' || ch === '.') continue;
        if (CHAR_TILE[ch] !== undefined) { this.tiles[this.key(tx, ty)] = CHAR_TILE[ch]; continue; }
        if (ch === 'A') { this.spawn = { x: tx * 16 + 3, y: ty * 16 + 16 - 22 }; continue; }
        if (ch === '<' || ch === '>') { this.tiles[this.key(tx, ty)] = ch === '<' ? T.PIPE_TL : T.PIPE_TR; if (ch === '<') this.spawnEnt('wasabi', tx, ty, m); continue; }
        if (ch === '(' || ch === ')') {
          this.tiles[this.key(tx, ty)] = ch === '(' ? T.PIPE_TL : T.PIPE_TR;
          if (ch === '(') this.pipes.push({ tx, ty, ...(m.pipes && m.pipes[this.pipeIndex]) || {} }), this.pipeIndex++;
          continue;
        }
        if (ch === 'D') { this.tiles[this.key(tx, ty)] = T.DOOR; this.doors.push([tx, ty]); continue; }
        const e = CHAR_ENT[ch];
        if (e) {
          // 实体字符本身不占瓦片。但要是左右两边都是同一种液体，这里显然也是液体（写在水面上的鱼、泡在水里的蜜桃）——
          // 不补上的话，水面上会缺一格，游到那儿会突然"不在水里"
          const lq = c => { const t = CHAR_TILE[c]; return t === T.WATER || t === T.WATER_DEEP || t === T.LAVA || t === T.LAVA_DEEP ? t : 0; };
          const side = d => { for (let i = tx + d; i >= 0 && i < row.length; i += d) { const c = row[i]; if (c === ' ' || c === '.') return 0; if (CHAR_TILE[c] !== undefined) return lq(c); } return 0; };   // 越过相邻的实体字符往外找
          const l = side(-1), r = side(1);
          if (l && l === r) this.tiles[this.key(tx, ty)] = l;
          const ent = this.spawnEnt(e[0], tx, ty, m, e[1]); if (e[0] === 'sign') this.signs.push(ent); continue;
        }
        if (typeof console !== 'undefined') console.warn(`[level ${this.id}] unknown map char '${ch}' @${tx},${ty}`);
      }
    }
    this.signs.forEach((s, i) => { s.text = (m.signs || [])[i] || ''; });
  }

  /** 按锚点把实体放到瓦片上 */
  spawnEnt(kind, tx, ty, meta, anchor) {
    const Cls = EntKinds[kind.split(':')[0]];
    if (!Cls) { console.warn('[level] no entity class for ' + kind); return null; }
    const e = new Cls(0, 0, kind.includes(':') ? kind.split(':')[1] : undefined);
    e.tx = tx; e.ty = ty;
    this.place(e, tx, ty, anchor || e.anchor || 'bottom');
    e.spawnX = e.x; e.spawnY = e.y;
    if (e.startY !== undefined) e.startY = e.y;     // 从砖里冒出来的道具（金桃、能力果）记着自己的出生高度：摆好位置后要更新，否则第一帧会瞬移到地图顶端
    this.add(e);
    return e;
  }
  place(e, tx, ty, anchor) {
    const L = tx * 16, Tp = ty * 16;
    if (anchor === 'pipe') { e.x = L + 16 - e.w / 2; e.baseY = Tp; e.y = Tp; }   // 食人花：藏在管口里
    else if (anchor === 'center') { e.x = L + 8 - e.w / 2; e.y = Tp + 8 - e.h / 2; }
    else if (anchor === 'top') { e.x = L + 8 - e.w / 2; e.y = Tp; }
    else { e.x = L + 8 - e.w / 2; e.y = Tp + 16 - e.h; }   // bottom
  }

  /** 找出与外界不相通的空腔（藏在地下的洞、隧道），在这些格子后面铺暗色背景 */
  findEnclosed() {
    const w = this.w, h = this.h, pass = i => { const t = this.tiles[i]; return !SOLID_TILES.has(t) && t !== T.ROSE && t !== T.BLUE && t !== T.DOOR; };
    const open = new Uint8Array(w * h), q = [];
    const seed = i => { if (pass(i) && !open[i]) { open[i] = 1; q.push(i); } };
    for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
    while (q.length) {
      const i = q.pop(), x = i % w, y = (i / w) | 0;
      if (x > 0) seed(i - 1); if (x < w - 1) seed(i + 1); if (y > 0) seed(i - w); if (y < h - 1) seed(i + w);
    }
    this.enclosed = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) if (pass(i) && !open[i]) this.enclosed[i] = 1;
  }

  // ---------------------------------------------------------------
  //  砖块交互
  // ---------------------------------------------------------------
  bump(tx, ty) { this.bumps.set(tx + ',' + ty, { t: 0 }); }
  bumpOffset(tx, ty) { const b = this.bumps.get(tx + ',' + ty); return b ? -Math.round(Math.sin(b.t / 10 * Math.PI) * 7) : 0; }

  /** 从下方顶砖。返回 true 表示砖块被顶起（有动画） */
  hitBlock(tx, ty, g, byPlayer = true) {
    const t = this.tile(tx, ty), p = g.player;
    if (!BLOCK_TILES.has(t)) { AudioSys.sfx('bump'); return false; }
    const strong = byPlayer && p && (p.form !== 'base');
    if (t === T.BRICK) {
      if (strong || (p && p.big)) {
        this.setTile(tx, ty, T.EMPTY); g.shake(3); g.hitstop(2); AudioSys.sfx('break');
        g.parts.brickBurst(tx * 16 + 8, ty * 16 + 8, THEMES[this.theme].brick.face);
        g.addScore(50, tx * 16 + 8, ty * 16); this.bumpKill(tx, ty, g); return false;
      }
    } else if (t === T.CRACKED) {
      if (strong || (p && p.big)) {
        this.setTile(tx, ty, T.EMPTY); g.shake(4); g.hitstop(2); AudioSys.sfx('break');
        g.parts.brickBurst(tx * 16 + 8, ty * 16 + 8, THEMES[this.theme].stone.face);
        this.bumpKill(tx, ty, g); return false;
      }
    } else if (t === T.Q_PEACH || t === T.Q_POWER || t === T.Q_LIFE) {
      this.setTile(tx, ty, T.USED);
      if (t === T.Q_PEACH) { g.addPeach(tx * 16 + 8, ty * 16 - 4); }
      else if (t === T.Q_POWER) { const kind = this.def.meta.power || 'flame'; this.add(new PowerUp(tx * 16 + 2, ty * 16 - 2, kind)); }
      else { this.add(new GoldPeach(tx * 16 + 2, ty * 16 - 14)); }
    }
    this.bump(tx, ty);
    this.bumpKill(tx, ty, g);
    return true;
  }

  /** 砖块被顶起时：震死上方敌人、弹起上方道具 */
  bumpKill(tx, ty, g) {
    const bx = tx * 16, by = ty * 16;
    for (const e of this.entities) {
      if (e.dead || !e.h) continue;
      if (e.x + e.w > bx && e.x < bx + 16 && Math.abs(e.y + e.h - by) < 3) {
        if (e.isEnemy) { e.flipped(g); g.addScore(200, e.x + e.w / 2, e.y); }
        else if (e.bounceUp) e.bounceUp(g);
      }
    }
  }

  /** 下砸砸碎裂纹石：裂纹会沿着同一排相邻的裂纹石一起裂开 */
  poundCracked(tx, ty, g) {
    const broken = [[tx, ty]];
    for (const dir of [1, -1]) { let x = tx, n = 0; while (n++ < 5 && this.tile(x + dir, ty) === T.CRACKED) { x += dir; broken.push([x, ty]); } }
    for (const [x, y] of broken) {
      this.setTile(x, y, T.EMPTY);
      g.parts.brickBurst(x * 16 + 8, y * 16 + 8, THEMES[this.theme].stone.face);
      g.addScore(50);
    }
  }

  /** 下砸砸碎脚下的砖 */
  poundTile(tx, ty, g) {
    const t = this.tile(tx, ty);
    if (t === T.CRACKED || t === T.BRICK) {
      this.setTile(tx, ty, T.EMPTY);
      g.parts.brickBurst(tx * 16 + 8, ty * 16 + 8, t === T.CRACKED ? THEMES[this.theme].stone.face : THEMES[this.theme].brick.face);
      g.addScore(50); return true;
    }
    if (t === T.CRUMBLE) { this.breakCrumble(tx, ty, g); return true; }
    return false;
  }

  touchCrumble(tx, ty, g) {
    const k = tx + ',' + ty, c = this.crumble.get(k);
    if (!c) this.crumble.set(k, { t: 26, state: 'shake' });
  }
  breakCrumble(tx, ty, g) {
    const k = tx + ',' + ty;
    this.crumble.set(k, { t: 200, state: 'gone' });
    g.parts.brickBurst(tx * 16 + 8, ty * 16 + 4, THEMES[this.theme].stone.face, 5);
    AudioSys.sfx('crumble');
  }
  crumbleOffset(tx, ty) {
    const c = this.crumble.get(tx + ',' + ty);
    return c && c.state === 'shake' ? [(U.hash(c.t, tx, 5) - 0.5) * 2 | 0, 0] : [0, 0];
  }

  /** 开门（拿到钥匙） */
  unlock(g) {
    if (this.unlocked) return;
    this.unlocked = true;
    for (const [tx, ty] of this.doors) {
      g.parts.sparkleBurst(tx * 16 + 8, ty * 16 + 8, 6, '#ffd35c');
      if (this.tile(tx, ty - 1) !== T.DOOR) g.parts.dust(tx * 16 + 8, ty * 16, 6);
    }
    AudioSys.sfx('unlock'); g.shake(2);
  }

  /** Boss 出场时落下闸门：把 [tx, ty, w, h] 范围里的空格填成石块，把人关在竞技场里 */
  dropGate(g, [tx, ty, w, h]) {
    let n = 0;
    for (let y = ty; y < ty + h; y++) for (let x = tx; x < tx + w; x++) {
      if (this.tile(x, y) !== T.EMPTY) continue;
      this.setTile(x, y, T.STONE); n++;
      g.parts.brickBurst(x * 16 + 8, y * 16 + 8, THEMES[this.theme].stone.light, 3);
    }
    if (n) { AudioSys.sfx('pound_land', 0.7); g.shake(0.3); }
  }

  // ---------------------------------------------------------------
  //  开关：玫瑰/蓝 方块互换
  // ---------------------------------------------------------------
  pressSwitch(g) {
    this.roseOn = !this.roseOn;
    this.switchTimer = 480;
    AudioSys.sfx('switch'); g.shake(3); g.hitstop(4);
    for (let ty = 0; ty < this.h; ty++) for (let tx = 0; tx < this.w; tx++) {
      const t = this.tiles[this.key(tx, ty)];
      if (t === T.ROSE || t === T.BLUE) {
        const on = (t === T.ROSE) === this.roseOn;
        if (on) g.parts.sparkleBurst(tx * 16 + 8, ty * 16 + 8, 2, t === T.ROSE ? '#ff9fc0' : '#9fd0ff');
      }
    }
  }

  update(g) {
    for (const [k, b] of this.bumps) { if (++b.t > 10) this.bumps.delete(k); }
    for (const [k, c] of this.crumble) {
      if (c.state === 'shake') { if (--c.t <= 0) this.breakCrumble(+k.split(',')[0], +k.split(',')[1], g); }
      else if (--c.t <= 0) this.crumble.delete(k);
    }
    if (this.switchTimer > 0 && --this.switchTimer === 0) { this.roseOn = !this.roseOn; AudioSys.sfx('switch_back'); }
  }

  // ---------------------------------------------------------------
  //  地形遮罩（自动拼接）
  // ---------------------------------------------------------------
  groundMask(tx, ty) {
    return (this.tile(tx, ty - 1) === T.GROUND ? 0 : 1) | (this.tile(tx + 1, ty) === T.GROUND ? 0 : 2) |
      (this.tile(tx, ty + 1) === T.GROUND ? 0 : 4) | (this.tile(tx - 1, ty) === T.GROUND ? 0 : 8);
  }

  // ---------------------------------------------------------------
  //  绘制
  // ---------------------------------------------------------------
  draw(ctx, g) {
    const cam = g.cam, set = Art.tiles[this.theme], com = Art.tiles.common;
    const x0 = Math.max(0, Math.floor(cam.rx / 16) - 1), x1 = Math.min(this.w - 1, Math.ceil((cam.rx + VW) / 16) + 1);
    const y0 = Math.max(0, Math.floor(cam.ry / 16) - 1), y1 = Math.min(this.h - 1, Math.ceil((cam.ry + VH) / 16) + 1);
    const qf = com.q[[0, 1, 2, 1][(g.time / 9 | 0) % 4]];
    // 暗色洞穴背景
    if (!this.enclosed) this.findEnclosed();
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (this.enclosed[this.key(tx, ty)]) ctx.drawImage(set.backdrop, tx * 16 - cam.rx, ty * 16 - cam.ry);
    const blink = this.switchTimer > 0 && this.switchTimer < 100 && (g.time >> 2) % 2 === 0;
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const t = this.tiles[this.key(tx, ty)];
      if (!t) continue;
      let img = null, dx = 0, dy = 0, ghost = false;
      switch (t) {
        case T.GROUND: img = set.ground[(U.hash(tx, ty, 77) * 3) | 0][this.groundMask(tx, ty)]; break;
        case T.BRICK: img = set.brick; dy = this.bumpOffset(tx, ty); break;
        case T.Q_PEACH: case T.Q_POWER: case T.Q_LIFE: img = qf; dy = this.bumpOffset(tx, ty); break;
        case T.USED: img = com.used; break;
        case T.STONE: img = set.stone; break;
        case T.CRACKED: img = set.cracked; break;
        case T.ICE: img = set.ice; break;
        case T.WOOD: img = set.wood; break;
        case T.PIPE_TL: img = com.pipeTL; break; case T.PIPE_TR: img = com.pipeTR; break;
        case T.PIPE_L: img = com.pipeL; break; case T.PIPE_R: img = com.pipeR; break;
        case T.PLATFORM: img = set.platform; break;
        case T.BRIDGE: img = set.bridge; break;
        case T.CLOUD: {   // 云台按左右有没有相邻的云选圆角
          const l = this.tile(tx - 1, ty) === T.CLOUD, r = this.tile(tx + 1, ty) === T.CLOUD;
          img = l ? (r ? com.cloudM : com.cloudR) : (r ? com.cloudL : com.cloudLR); break;
        }
        case T.CRUMBLE: {
          img = set.crumble; const o = this.crumbleOffset(tx, ty); dx = o[0]; dy = o[1];
          const c = this.crumble.get(tx + ',' + ty);
          if (c && c.state === 'gone') img = null; break;
        }
        case T.SPIKE: img = com.spike; break;
        case T.SPIKE_DOWN: img = com.spikeDown; break;
        case T.ROSE: img = com.rose; ghost = !this.roseOn || blink; break;
        case T.BLUE: img = com.blue; ghost = this.roseOn || blink; break;
        case T.DOOR: img = com.door; break;
        default: break;
      }
      if (!img) continue;
      if (ghost) { ctx.globalAlpha = blink && ((t === T.ROSE) === this.roseOn) ? 1 : 0.22; }
      ctx.drawImage(img, tx * 16 - cam.rx + dx, ty * 16 - cam.ry + dy);
      ctx.globalAlpha = 1;
    }
    this.drawVines(ctx, g, x0, x1, y0, y1);
  }

  drawVines(ctx, g, x0, x1, y0, y1) {
    const cam = g.cam, th = THEMES[this.theme];
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (this.tiles[this.key(tx, ty)] !== T.VINE) continue;
      const baseX = tx * 16 + 8 - cam.rx, y = ty * 16 - cam.ry;
      const isTop = this.tile(tx, ty - 1) !== T.VINE;
      for (let yy = 0; yy < 16; yy++) {
        const wy = ty * 16 + yy;
        const sway = Math.round(Math.sin(wy * 0.18 + g.time * 0.06) * 2) * (isTop ? 1 : 1);
        ctx.fillStyle = '#3f9c47'; ctx.fillRect(baseX - 1 + sway, y + yy, 3, 1);
        ctx.fillStyle = '#7ee06a'; ctx.fillRect(baseX - 1 + sway, y + yy, 1, 1);
        // 叶子
        if (wy % 6 === 0) { ctx.fillStyle = '#5fc25e'; ctx.fillRect(baseX + sway + 2, y + yy, 3, 2); }
        else if (wy % 6 === 3) { ctx.fillStyle = '#3f9c47'; ctx.fillRect(baseX + sway - 4, y + yy, 3, 2); }
      }
      if (isTop) { ctx.fillStyle = '#5fc25e'; ctx.fillRect(baseX - 4, y - 3, 8, 3); ctx.fillStyle = '#9ee87a'; ctx.fillRect(baseX - 2, y - 4, 4, 1); }
    }
  }

  /** 水/岩浆：在实体之后绘制（半透明，产生"浸没"感） */
  drawLiquids(ctx, g) {
    const cam = g.cam, th = THEMES[this.theme];
    const x0 = Math.max(0, Math.floor(cam.rx / 16) - 1), x1 = Math.min(this.w - 1, Math.ceil((cam.rx + VW) / 16) + 1);
    const y0 = Math.max(0, Math.floor(cam.ry / 16) - 1), y1 = Math.min(this.h - 1, Math.ceil((cam.ry + VH) / 16) + 1);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const t = this.tiles[this.key(tx, ty)];
      if (t !== T.WATER && t !== T.WATER_DEEP && t !== T.LAVA && t !== T.LAVA_DEEP) continue;
      const lava = t === T.LAVA || t === T.LAVA_DEEP, top = t === T.WATER || t === T.LAVA;
      const x = tx * 16 - cam.rx, y = ty * 16 - cam.ry;
      if (lava) {
        ctx.fillStyle = th.water.deep; ctx.fillRect(x, y, 16, 16);
        if (top) {
          ctx.fillStyle = th.water.top;
          for (let i = 0; i < 16; i++) { const h = 3 + Math.round(Math.sin((tx * 16 + i) * 0.35 + g.time * 0.08) * 1.5 + Math.sin(g.time * 0.05 + tx) * 1); ctx.fillRect(x + i, y, 1, h); }
          ctx.fillStyle = th.water.foam;
          for (let i = 0; i < 16; i++) if (Math.sin((tx * 16 + i) * 0.35 + g.time * 0.08) > 0.93) ctx.fillRect(x + i, y, 1, 2);
        }
        continue;
      }
      ctx.fillStyle = withAlpha(th.water.deep, 0.62); ctx.fillRect(x, y, 16, 16);
      if (top) {
        const wy = Math.round(Math.sin(tx * 16 * 0.2 + g.time * 0.07) * 1.5);
        const shallow = this.tile(tx, ty + 1) !== T.WATER_DEEP;      // 只有一格深的浅水整格都是亮色；深水只亮最上面一条
        ctx.fillStyle = withAlpha(th.water.top, 0.75); ctx.fillRect(x, y + wy, 16, shallow ? 16 - wy : 6);
        ctx.fillStyle = withAlpha(th.water.foam, 0.85);
        for (let i = 0; i < 16; i += 4) { const on = ((tx * 16 + i + (g.time >> 2)) % 12) < 6; if (on) ctx.fillRect(x + i, y + wy, 3, 1); }
      } else if ((tx * 7 + ty * 13 + (g.time >> 4)) % 11 === 0) {     // 深水里缓缓移动的微光
        ctx.fillStyle = withAlpha(th.water.top, 0.16); ctx.fillRect(x + 3, y + 5, 9, 1); ctx.fillRect(x + 6, y + 10, 6, 1);
      }
    }
  }

  // ---------------------------------------------------------------
  //  装饰自动生成
  // ---------------------------------------------------------------
  makeDecor() {
    const cfg = { ...(THEME_DECOR[this.theme] || THEME_DECOR.field), ...(this.def.meta.deco || {}) };
    const w = this.w, h = this.h, sd = cfg.seed + this.id.length;
    const clear = (tx, ty, n = 3) => { for (let i = 1; i <= n; i++) { const t = this.tile(tx, ty - i); if (t !== T.EMPTY && t !== T.VINE) return false; } return true; };
    for (let ty = 1; ty < h; ty++) for (let tx = 1; tx < w - 1; tx++) {
      if (this.tiles[this.key(tx, ty)] !== T.GROUND) continue;
      const above = this.tile(tx, ty - 1);
      if (above !== T.EMPTY) continue;
      if (Math.abs((tx * 16) - this.spawn.x) < 40 && ty * 16 > this.spawn.y - 4) continue;   // 出生点旁不放
      const r = U.hash(tx, ty, sd);
      // 出生点、告示牌、检查点、终点旁边不放装饰，免得挡住
      if (this.entCols.has(tx) || this.entCols.has(tx - 1) || this.entCols.has(tx + 1)) continue;
      const flat = this.tile(tx - 1, ty) === T.GROUND && this.tile(tx + 1, ty) === T.GROUND && this.tile(tx - 1, ty - 1) === T.EMPTY && this.tile(tx + 1, ty - 1) === T.EMPTY;
      const put = (name, layer = 'back') => { const img = Art.sprites[name]; if (!img) return; this.decor.push({ img, x: tx * 16 + 8 - img.width / 2, y: ty * 16 - img.height, layer }); };
      if (r < cfg.trees) { if (flat && tx > 3 && clear(tx, ty, 5)) put(cfg.treeKinds[(U.hash(tx, ty, sd + 1) * cfg.treeKinds.length) | 0]); continue; }
      if (r < cfg.trees + cfg.bushes) { if (flat && clear(tx, ty, 2)) put(cfg.bushKinds[(U.hash(tx, ty, sd + 2) * cfg.bushKinds.length) | 0]); continue; }
      let acc = cfg.trees + cfg.bushes;
      if (r < acc + cfg.flowers) { if (clear(tx, ty)) put(cfg.flowerKinds[(U.hash(tx, ty, sd + 3) * cfg.flowerKinds.length) | 0], 'front'); continue; }
      acc += cfg.flowers;
      if (r < acc + cfg.tufts) { if (clear(tx, ty)) put(cfg.tuftKinds[(U.hash(tx, ty, sd + 4) * cfg.tuftKinds.length) | 0], 'front'); continue; }
      for (const [name, p] of cfg.extras || []) { if (U.hash(tx, ty, sd + name.length) < p && flat && clear(tx, ty, 5)) { put(name, name === 'torch' ? 'back' : 'front'); break; } }
    }
    // 手动追加
    for (const d of this.def.meta.extraDeco || []) { const img = Art.sprites[d.name]; if (img) this.decor.push({ img, x: d.tx * 16 + 8 - img.width / 2 + (d.dx || 0), y: d.ty * 16 - img.height + (d.dy || 0), layer: d.layer || 'back' }); }
    this.decor.sort((a, b) => a.layer === b.layer ? 0 : a.layer === 'back' ? -1 : 1);
  }

  drawDecor(ctx, g, layer) {
    const cam = g.cam;
    for (const d of this.decor) {
      if (d.layer !== layer) continue;
      if (d.x + d.img.width < cam.rx - 4 || d.x > cam.rx + VW + 4 || d.y + d.img.height < cam.ry - 4 || d.y > cam.ry + VH + 4) continue;
      ctx.drawImage(d.img, Math.round(d.x - cam.rx), Math.round(d.y - cam.ry));
    }
  }
}
