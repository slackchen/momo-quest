// =====================================================================
//  items.js — 道具、投射物、机关
// =====================================================================
'use strict';

/** 静止的收集物 */
class Pickup extends Ent {
  constructor(x, y, w, h) { super(x, y, w, h); this.isItem = true; this.anchor = 'center'; this.noTiles = true; this.bob = Math.random() * TAU; this.isPickup = true; }
  update(g) { this.t++; }
  drawAnim(ctx, g, frames, speed = 3) {
    const cam = g.cam, img = frames[(this.t >> speed) % frames.length];
    const bob = Math.round(Math.sin(this.t * 0.09 + this.bob) * 1.5);
    ctx.drawImage(img, Math.round(this.cx - img.width / 2 - cam.rx), Math.round(this.cy - img.height / 2 + bob - cam.ry));
  }
}

/** 这个点（像素坐标）是不是泡在岩浆里 */
const inLava = (lvl, x, y) => { const t = lvl.tile(Math.floor(x / 16), Math.floor(y / 16)); return t === T.LAVA || t === T.LAVA_DEEP; };
/** 一股白汽：冰、雪碰到岩浆时冒出来 */
function steamBurst(g, x, y, n = 12) {
  for (let i = 0; i < n; i++) g.parts.spawn({ x: x + U.rand(-8, 8), y: y + U.rand(-6, 6), vx: U.rand(-0.5, 0.5), vy: U.rand(-1.5, -0.7), drag: 0.98, life: U.rand(28, 48), size: U.rand(3, 6), color: i % 3 ? '#f4efe6' : '#e0f4ff', shrink: true, alpha: 0.7 });
}

class Peach extends Pickup {
  constructor(x, y) { super(x, y, 12, 12); this.kindName = 'peach'; }
  collect(g) { this.dead = true; g.addPeach(this.cx, this.cy - 4); }
  draw(ctx, g) { this.drawAnim(ctx, g, Art.anims.peach); }
}
EntKinds.peach = Peach;

class Shard extends Pickup {
  constructor(x, y) { super(x, y, 14, 14); this.kindName = 'shard'; this.idx = 0; }
  collect(g) { g.collectShard(this); }
  update(g) {
    super.update(g);
    if (this.t % 5 === 0 && this.nearCam(g)) g.parts.sparkles(this.cx, this.cy, 1, '#ffd9e6', 9);
  }
  draw(ctx, g) {
    const cam = g.cam;
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 + Math.sin(this.t * 0.1) * 0.12;
    ctx.drawImage(glowSprite('#ff7fa8', 32), Math.round(this.cx - 16 - cam.rx), Math.round(this.cy - 16 - cam.ry));
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    this.drawAnim(ctx, g, Art.anims.heartshard, 4);
  }
}
EntKinds.shard = Shard;

/** 从砖块里冒出来的会动的道具 */
class RisingItem extends Ent {
  constructor(x, y, w, h) { super(x, y, w, h); this.isItem = true; this.emerge = 32; this.startY = y; this.noTiles = true; this.kind = 'item'; }
  update(g) {
    this.t++;
    if (this.emerge > 0) { this.emerge--; this.y = this.startY - (32 - this.emerge) / 32 * 16; if (this.emerge === 0) { this.noTiles = false; this.onEmerged && this.onEmerged(g); } return; }
    this.vy = Math.min(this.vy + 0.3, 6);
    moveAndCollide(g, this);
    this.move(g);
  }
  move(g) { if (this.groundHit && !this.hitWall) this.vx = this.dir * 0.9; }
  bounceUp(g) { this.vy = -4; AudioSys.sfx('bump'); }
  collect(g) { this.dead = true; }
}

class GoldPeach extends RisingItem {
  constructor(x, y) { super(x, y, 12, 12); this.kindName = 'gold'; this.dir = 1; }
  onEmerged() { this.vy = -3.2; this.vx = 1.1; }
  move(g) {
    if (this.groundHit) { this.vy = -3.2; AudioSys.sfx('bump', 0.25); }
    if (this.hitWall) { this.dir = -this.hitWall; this.vx = this.dir * 1.1; }
    if (this.y > g.level.h * 16 + 40) this.dead = true;
  }
  collect(g) {
    super.collect(g); g.addLife(1, this.cx, this.top); AudioSys.sfx('oneup');
  }
  draw(ctx, g) {
    const cam = g.cam, img = Art.anims.peach_gold[(this.t >> 3) % 4];
    ctx.drawImage(img, Math.round(this.cx - img.width / 2 - cam.rx), Math.round(this.cy - img.height / 2 - cam.ry));
  }
}
EntKinds.gold = GoldPeach;

class PowerUp extends RisingItem {
  constructor(x, y, kind) { super(x, y, 14, 14); this.kindName = 'power'; this.kind = kind || 'flame'; this.dir = 1; this.still = this.kind === 'titan'; }
  onEmerged() { if (this.still) this.noTiles = true, this.vy = 0; }
  move(g) {
    if (this.still) { this.vx = 0; this.vy = 0; return; }
    if (this.hitWall) this.dir = -this.hitWall;
    if (this.t % 4 === 0) g.parts.sparkles(this.cx, this.cy, 1, '#fff6c0', 8);
  }
  collect(g) {
    super.collect(g);
    g.player.setForm(g, FORM_BY_KIND[this.kind] || 'flame');
    g.addScore(1000, this.cx, this.top);
    g.parts.text(FORM_NAME[this.kind], this.cx, this.top - 10, '#ffe066');
  }
  draw(ctx, g) {
    const cam = g.cam, img = Art.sprites['power_' + this.kind];
    ctx.drawImage(img, Math.round(this.cx - img.width / 2 - cam.rx), Math.round(this.cy - img.height / 2 - cam.ry));
  }
}
EntKinds.power = PowerUp;
const FORM_NAME = { flame: '焰桃', frost: '霜桃', gale: '风桃', titan: '巨桃' };

// ---------------------------------------------------------------------
//  投射物
// ---------------------------------------------------------------------
class Projectile extends Ent {
  constructor(x, y, w, h) { super(x, y, w, h); this.noTiles = false; this.isShot = true; this.light = '#ffb03a'; }
  hitEnemies(g) {
    for (const e of g.level.entities) {
      if (!e.isEnemy || e.dead || !e.active && e.kindName !== 'bullet' || e.isShot) continue;
      if (e.overlaps(this)) { this.onEnemy(g, e); return true; }
    }
    return false;
  }
}

class Fireball extends Projectile {
  constructor(x, y, dir) { super(x, y, 8, 8); this.dir = dir; this.vx = dir * 3.0; this.vy = 1; this.kindName = 'fireball'; }
  update(g) {
    this.t++;
    this.vy = Math.min(this.vy + 0.3, 6);
    moveAndCollide(g, this);
    if (this.groundHit) { this.vy = -3.3; if (this.t % 2 === 0) AudioSys.sfx('bounce', 0.15); }
    if (this.hitWall || this.headTiles || this.t > 150) return this.pop(g);
    if (this.hitEnemies(g)) return;
    // 点火把 / 融化冰块
    for (const e of g.level.entities) {
      if (e.dead) continue;
      if (e.kindName === 'torch' && !e.lit && e.overlaps({ x: this.x - 4, y: this.y - 4, w: this.w + 8, h: this.h + 8 })) { e.lit = true; AudioSys.sfx('fire'); g.parts.sparkleBurst(e.cx, e.top + 4, 8, '#ffb03a'); }
      if (e.isBlock && e.overlaps(this)) { e.melt(g); return this.pop(g); }
    }
    if (this.t % 2 === 0) g.parts.spawn({ x: this.cx, y: this.cy, life: 10, size: 3, color: '#ff7a2f', shrink: true, add: true });
  }
  onEnemy(g, e) { if (e.noFire) return this.pop(g, true); e.burned(g); this.pop(g); }
  pop(g, dud = false) { if (this.dead) return; this.dead = true; g.parts.poof(this.cx, this.cy, dud ? '#ffffff' : '#ffb03a', 6, 2); if (!dud) AudioSys.sfx('fire_pop'); }
  draw(ctx, g) {
    const cam = g.cam, img = Art.anims.fireball[(this.t >> 2) % 2];
    ctx.drawImage(img, Math.round(this.cx - img.width / 2 - cam.rx), Math.round(this.cy - img.height / 2 - cam.ry));
  }
}
EntKinds.fireball = Fireball;

class Snowball extends Projectile {
  constructor(x, y, dir) { super(x, y, 8, 8); this.dir = dir; this.vx = dir * 2.7; this.vy = -0.6; this.kindName = 'snowball'; this.light = '#bfe8ff'; }
  update(g) {
    this.t++;
    this.vy = Math.min(this.vy + 0.1, 3);
    moveAndCollide(g, this);
    if (inLava(g.level, this.cx, this.cy)) return this.vapor(g);   // 雪球碰到岩浆：一股白汽
    // 落进水里就像打水漂：沾到水就往上飘一下，贴着水面一路往前滑。
    // 这样站在岸上朝酸鲤的方向扔就行，不用去算抛物线（酸鲤正好浮在水面上）
    if (g.level.isWater(Math.floor(this.cx / 16), Math.floor(this.cy / 16))) this.vy = Math.max(this.vy - 0.45, -0.7);
    if (this.groundHit) this.vy = -1.7;                      // 轻轻弹一下继续飞
    if (this.hitWall || this.headTiles || this.t > 130) return this.pop(g);
    if (this.hitEnemies(g)) return;
    for (const e of g.level.entities) if (!e.dead && e.isBlock && e.overlaps(this)) { e.bumpBlock(g); return this.pop(g); }
    if (this.t % 3 === 0) g.parts.spawn({ x: this.cx, y: this.cy, life: 12, size: 2, color: '#e0f4ff', shrink: true });
  }
  onEnemy(g, e) { if (e.noIce) return this.pop(g); e.freeze(g); this.pop(g); }
  pop(g) { if (this.dead) return; this.dead = true; g.parts.sparkleBurst(this.cx, this.cy, 5, '#e0f4ff'); AudioSys.sfx('ice_pop'); }
  vapor(g) { if (this.dead) return; this.dead = true; steamBurst(g, this.cx, this.cy, 8); AudioSys.sfx('thaw', 0.6); AudioSys.sfx('splash', 0.4); }
  draw(ctx, g) {
    const cam = g.cam, img = Art.anims.snowball[(this.t >> 2) % 2];
    ctx.drawImage(img, Math.round(this.cx - img.width / 2 - cam.rx), Math.round(this.cy - img.height / 2 - cam.ry));
  }
}
EntKinds.snowball = Snowball;

// ---------------------------------------------------------------------
//  冰块：冻住的敌人。可以站、可以推、浮在水面、会融化
// ---------------------------------------------------------------------
class IceBlock extends Ent {
  constructor(x, y, prey) {
    super(x, y, 18, 18);
    this.prey = prey; this.isBlock = true; this.life = 480; this.floating = false;
    // 站在上面的人靠 dxF / dyF 跟着走（和移动平台同一套接口）。它随波上下晃，不记的话踩上去的人坐标会直接变成 NaN
    this.dxF = 0; this.dyF = 0; this.lastX = x; this.lastY = y;
    if (prey) { prey.dead = true; prey.dying = 'gone'; }
  }
  update(g) {
    this.t++;
    this.dxF = this.x - this.lastX; this.dyF = this.y - this.lastY; this.lastX = this.x; this.lastY = this.y;   // 含上一帧被人推的那一下
    const lvl = g.level;
    // 浮力：在水里上浮到水面
    if (lvl.isWater(Math.floor(this.cx / 16), Math.floor((this.y + 12) / 16))) {
      this.floating = true;
      if (lvl.isWater(Math.floor(this.cx / 16), Math.floor((this.y + 4) / 16))) this.vy = Math.max(this.vy - 0.12, -0.8);
      else this.vy = Math.min(this.vy + 0.06, 0.3);
      this.x += this.vx; this.vx *= 0.96;
      this.y += this.vy;
    } else {
      this.floating = false;
      this.vy = Math.min(this.vy + 0.3, 6);
      this.vx = U.approach(this.vx, 0, 0.12);
      moveAndCollide(g, this);
    }
    if (inLava(lvl, this.cx, this.cy)) return this.vapor(g);
    if (this.y > lvl.h * 16 + 60) { this.dead = true; this.prey = null; return; }
    if (--this.life <= 0) this.thaw(g);
  }
  /** 尝试水平推动一格距离，被挡住返回 false */
  push(g, dx) {
    const lvl = g.level, nx = this.x + dx;
    const ty0 = Math.floor((this.y + 1) / 16), ty1 = Math.floor((this.bot - 1) / 16);
    const tx = dx > 0 ? Math.floor((nx + this.w) / 16) : Math.floor(nx / 16);
    for (let ty = ty0; ty <= ty1; ty++) if (lvl.solid(tx, ty)) return false;
    for (const o of lvl.entities) if (o !== this && !o.dead && o.isBlock && U.aabb(nx, this.y, this.w, this.h, o.x, o.y, o.w, o.h)) return false;
    this.x = nx; return true;
  }
  thaw(g) {
    if (this.dead) return;
    this.dead = true;
    const p = this.prey; this.prey = null;
    if (p && !this.outOfPlay(g)) {
      p.dead = false; p.dying = null; p.x = this.cx - p.w / 2; p.y = this.bot - p.h; p.vx = 0; p.vy = 0; p.active = true; p.t = 0;
      if (g.level.solid(Math.floor(p.cx / 16), Math.floor(p.cy / 16))) p.flipDie(g, true); else g.level.add(p);
      g.parts.poof(this.cx, this.cy, '#e0f4ff', 8, 2);
    }
    AudioSys.sfx('thaw');
  }
  outOfPlay(g) { return this.y > g.level.h * 16 || this.y < -80; }
  melt(g) {
    if (this.dead) return;
    const p = this.prey; this.dead = true; this.prey = null;
    if (p) { p.dead = false; p.dying = null; p.x = this.cx - p.w / 2; p.y = this.bot - p.h; p.active = true; p.burned(g); }
    g.parts.sparkleBurst(this.cx, this.cy, 8, '#e0f4ff'); AudioSys.sfx('thaw');
  }
  /** 掉进岩浆：整块化成白汽，里面的敌人也一起没了 */
  vapor(g) {
    if (this.dead) return;
    this.dead = true; this.prey = null;
    steamBurst(g, this.cx, this.cy, 14);
    g.parts.sparkleBurst(this.cx, this.cy, 5, '#ffcf7a');
    AudioSys.sfx('thaw', 0.8); AudioSys.sfx('splash', 0.5);
  }
  bumpBlock(g) { this.vy = -3; this.push(g, 0); }
  draw(ctx, g) {
    if (this.life < 110 && (this.t >> 2) % 2) return;
    const cam = g.cam, img = Art.sprites.icecube;
    ctx.globalAlpha = 0.96;
    if (this.prey) {   // 露出里面的敌人
      const pf = Art.anims.sourbud[0];
      ctx.globalAlpha = 0.5; ctx.drawImage(pf, Math.round(this.cx - pf.width / 2 - cam.rx), Math.round(this.bot - pf.height - cam.ry + 1)); ctx.globalAlpha = 0.96;
    }
    ctx.drawImage(img, Math.round(this.x - 1 - cam.rx), Math.round(this.y - 1 - cam.ry));
    ctx.globalAlpha = 1;
  }
}
EntKinds.iceblock = IceBlock;

// ---------------------------------------------------------------------
//  弹弹菇
// ---------------------------------------------------------------------
class Bounce extends Ent {
  constructor() { super(0, 0, 14, 12); this.noTiles = true; this.isGadget = true; this.squashT = 0; this.kindName = 'bounce'; }
  update(g) { this.t++; if (this.squashT > 0) this.squashT--; }
  /** 玩家从上方落下：弹！ */
  bounce(g, p) {
    p.y = this.top - p.h; p.vy = -(g.in.held('jump') ? 10.6 : 8.2); p.pounding = false; p.poundHover = 0; p.grounded = false;
    this.squashT = 12; AudioSys.sfx('spring'); g.parts.dustRing(this.cx, this.top, 6, '#ffffff', 2);
    g.parts.ring(this.cx, this.top, '#ffb03a', 16, 10);
  }
  draw(ctx, g) {
    const cam = g.cam, img = Art.anims.bounce[this.squashT > 0 ? 1 : 0];
    ctx.drawImage(img, Math.round(this.cx - img.width / 2 - cam.rx), Math.round(this.bot - img.height + 1 - cam.ry));
  }
}
EntKinds.bounce = Bounce;

// ---------------------------------------------------------------------
//  钥匙 / 开关 / 告示牌
// ---------------------------------------------------------------------
class Key extends Pickup {
  constructor() { super(0, 0, 10, 10); this.kindName = 'key'; }
  collect(g) { this.dead = true; AudioSys.sfx('key'); g.level.unlock(g); g.parts.text('钥匙!', this.cx, this.top - 10, '#ffd35c'); }
  draw(ctx, g) { this.drawAnim(ctx, g, [Art.sprites.key]); }
}
EntKinds.key = Key;

class Switch extends Ent {
  constructor() { super(0, 0, 14, 7); this.noTiles = true; this.isGadget = true; this.kindName = 'switch'; this.isEnemy = true; this.stompable = true; this.harmless = true; this.noIce = true; this.active = true; this.cooldown = 0; }
  update(g) { this.t++; if (this.cooldown > 0) this.cooldown--; }
  /** 按下：让「按钮颜色」的方块变成实心，持续一段时间后弹回 */
  press(g) { if (this.cooldown > 0) return; this.cooldown = 30; g.level.pressSwitch(g); }
  ai(g) {}
  stomped(g) { this.press(g); g.player.stompBounce(g); }
  onPound(g) { this.press(g); }
  burned(g) { this.press(g); }
  get gone() { return false; }
  draw(ctx, g) {
    const cam = g.cam, lvl = g.level, down = lvl.switchTimer > 0;
    const blink = lvl.switchTimer > 0 && lvl.switchTimer < 100 && (g.time >> 2) % 2 === 0;
    const img = Art.sprites['switch_' + (lvl.roseOn ? 'blue' : 'rose') + (down && !blink ? '_down' : '')];
    ctx.drawImage(img, Math.round(this.cx - img.width / 2 - cam.rx), Math.round(this.bot - img.height + 1 - cam.ry));
  }
}
EntKinds.switch = Switch;

class Sign extends Ent {
  constructor() { super(0, 0, 12, 12); this.noTiles = true; this.isGadget = true; this.kindName = 'sign'; }
  update(g) { this.t++; }
  draw(ctx, g) {
    const cam = g.cam, img = Art.sprites.sign;
    ctx.drawImage(img, Math.round(this.cx - img.width / 2 - cam.rx), Math.round(this.bot - img.height + 1 - cam.ry));
  }
}
EntKinds.sign = Sign;

// ---------------------------------------------------------------------
//  检查点
// ---------------------------------------------------------------------
class Checkpoint extends Ent {
  constructor() { super(0, 0, 12, 44); this.noTiles = true; this.isGadget = true; this.kindName = 'checkpoint'; this.on = false; this.raise = 0; }
  update(g) { this.t++; if (this.on && this.raise < 1) this.raise = Math.min(1, this.raise + 0.06); }
  activate(g) {
    if (this.on) return;
    this.on = true; g.setCheckpoint(this.cx - 5, this.bot - 22);
    AudioSys.sfx('checkpoint'); g.parts.sparkleBurst(this.cx, this.top + 14, 12, '#ffd9e6');
  }
  draw(ctx, g) {
    const cam = g.cam, x = Math.round(this.cx - cam.rx), base = Math.round(this.bot - cam.ry);
    ctx.fillStyle = '#5a5070'; ctx.fillRect(x - 1, base - 44, 2, 44);
    ctx.fillStyle = '#a8a0c0'; ctx.fillRect(x - 1, base - 44, 1, 44);
    ctx.drawImage(Art.sprites.pole_ball, x - 4, base - 50);
    const fy = base - 18 - Math.round(this.raise * 22);
    const flag = this.on ? Art.anims.flag_on[(g.time >> 4) % 2] : Art.anims.flag_off[0];
    ctx.drawImage(flag, x + 1, fy - 3, flag.width * 2, flag.height * 2);
  }
}
EntKinds.checkpoint = Checkpoint;

// ---------------------------------------------------------------------
//  终点：蜜心树
// ---------------------------------------------------------------------
class Goal extends Ent {
  constructor() { super(0, 0, 40, 60); this.noTiles = true; this.isGadget = true; this.kindName = 'goal'; this.done = false; }
  update(g) {
    this.t++;
    if (this.done) return;
    if (this.t % 6 === 0) g.parts.sparkles(this.cx + U.rand(-16, 16), this.top + 6 + U.rand(-6, 10), 1, '#fff2f6', 2);
  }
  draw(ctx, g) {
    const cam = g.cam, tree = Art.sprites.goal_tree;
    const x = Math.round(this.cx - tree.width / 2 - cam.rx), y = Math.round(this.bot - tree.height + 1 - cam.ry);
    if (!this.done) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 + Math.sin(this.t * 0.08) * 0.15;
      ctx.drawImage(glowSprite('#ff7fa8', 48), x + tree.width / 2 - 24, y + 6); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    ctx.drawImage(tree, x, y);
    if (!this.done) { const h = Art.sprites.goal_heart; ctx.drawImage(h, x + tree.width / 2 - h.width / 2, y + 2 + Math.round(Math.sin(this.t * 0.06) * 2)); }
  }
}
EntKinds.goal = Goal;

// ---------------------------------------------------------------------
//  火把（光源）
// ---------------------------------------------------------------------
class Torch extends Ent {
  constructor() { super(0, 0, 8, 20); this.noTiles = true; this.isGadget = true; this.kindName = 'torch'; this.lit = true; }
  update(g) { this.t++; if (this.lit && g.level.dark && this.t % 3 === 0) g.parts.spawn({ x: this.cx + U.rand(-1, 1), y: this.top + 2, vy: -0.4, life: 14, size: 1, color: '#ffb03a', add: true }); }
  draw(ctx, g) {
    const cam = g.cam, post = Art.sprites.torch;
    ctx.drawImage(post, Math.round(this.cx - post.width / 2 - cam.rx), Math.round(this.bot - post.height + 1 - cam.ry));
    if (this.lit) { const f = Art.anims.flame[(this.t >> 3) % 4]; ctx.drawImage(f, Math.round(this.cx - f.width / 2 - cam.rx), Math.round(this.top - 6 - cam.ry)); }
  }
}
EntKinds.torch = Torch;

// ---------------------------------------------------------------------
//  移动平台 / 坠落平台
// ---------------------------------------------------------------------
class MovingPlatform extends Ent {
  constructor(x, y, w, cfg = {}) {
    super(x, y, w, 8);
    this.isPlatform = true; this.solidTop = true; this.noTiles = true;
    this.cfg = cfg; this.ox = x; this.oy = y;
    this.dx = (cfg.dx || 0) * 16; this.dy = (cfg.dy || 0) * 16;
    this.speed = cfg.speed || 0.8; this.wait = cfg.wait === undefined ? 36 : cfg.wait;
    this.mode = cfg.mode || 'pingpong'; this.style = cfg.style || 'wood';
    this.phase = cfg.phase || 0; this.dirp = 1; this.dxF = 0; this.dyF = 0; this.waitT = 0;
    this.fall = !!cfg.fall; this.state = 'idle'; this.shakeT = 0; this.dxF = 0; this.dyF = 0;
  }
  onRide(g, p) {
    if (!this.fall || this.state !== 'idle') return;
    this.state = 'shake'; this.shakeT = 26; AudioSys.sfx('rumble', 0.35);
  }
  update(g) {
    this.t++;
    if (this.fall) return this.fallUpdate(g);
    const len = Math.hypot(this.dx, this.dy) || 1, step = this.speed / len;
    if (this.waitT > 0) this.waitT--;
    else if (this.mode === 'loop') this.phase = (this.phase + step) % 1;
    else {
      this.phase += step * this.dirp;
      if (this.phase >= 1) { this.phase = 1; this.dirp = -1; this.waitT = this.wait; }
      else if (this.phase <= 0) { this.phase = 0; this.dirp = 1; this.waitT = this.wait; }
    }
    this.moveTo(this.ox + this.dx * this.phase, this.oy + this.dy * this.phase);
  }
  fallUpdate(g) {
    if (this.state === 'shake') { if (--this.shakeT <= 0) { this.state = 'fall'; this.vy = 0.5; } }
    else if (this.state === 'fall') { this.vy = Math.min(this.vy + 0.18, 5); this.moveTo(this.x, this.y + this.vy); if (this.y > g.level.h * 16 + 40) this.dead = true; }
  }
  moveTo(nx, ny) { this.dxF = nx - this.x; this.dyF = ny - this.y; this.x = nx; this.y = ny; }
  draw(ctx, g) {
    const cam = g.cam, sx = this.state === 'shake' ? Math.round(Math.sin(this.t * 1.4) * 1.5) : 0;
    const com = Art.tiles.common;
    const tile = this.style === 'ice' ? Art.tiles.frost.ice : this.style === 'plank' ? Art.tiles.field.platform : this.style !== 'cloud' ? Art.tiles[g.level.theme].platform : null;   // 浮冰用整块冰砖画（下半截沉在水里）；'plank' = 褐色木板，给背景也是白色的天空关用
    for (let i = 0; i < this.w; i += 16) {   // 云朵形的平台：首尾两块用圆角的
      const img = this.style === 'cloud' ? com[this.w === 16 ? 'cloudLR' : i === 0 ? 'cloudL' : i + 16 >= this.w ? 'cloudR' : 'cloudM'] : tile;
      ctx.drawImage(img, Math.round(this.x + i + sx - cam.rx), Math.round(this.y - cam.ry));
    }
  }
}
EntKinds.platform = MovingPlatform;
