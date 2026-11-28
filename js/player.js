// =====================================================================
//  player.js — 实体基类、瓦片碰撞、主角「桃桃」
// =====================================================================
'use strict';

// ---- 手感参数（60fps，单位：像素/帧）----
const P = {
  WALK: 1.5, RUN: 2.6,          // 步行 / 奔跑 速度
  ACC_G: 0.16, ACC_A: 0.10,     // 地面 / 空中 加速度
  SKID: 0.26, FRICTION: 0.14,   // 反向刹车 / 地面摩擦
  JUMP_V: 5.7,                  // 起跳初速（按水平速度最多加成 0.4）
  GRAV_HOLD: 0.27, GRAV: 0.6,   // 按住跳跃上升 / 其它情况 重力
  MAX_FALL: 7.2, JUMP_BOOST: 0.4,
  COYOTE: 6, BUFFER: 8,         // 土狼时间 / 跳跃缓冲（帧）
  POUND_FALL: 9.5,
  ACID_DIVE: 120, ACID_FLOAT: 960,  // 酸雾沼泽：头没进酸水 / 头露出水面，分别能撑多少帧不被腐蚀
  DASH_SPEED: 6.2, DASH_TIME: 10,
  STOMP_BOUNCE: 4.0, STOMP_BOUNCE_HOLD: 6.6,
};

class Ent {
  constructor(x, y, w, h) {
    this.x = x; this.y = y; this.w = w; this.h = h;
    this.vx = 0; this.vy = 0; this.dir = -1; this.t = 0; this.dead = false;
    this.grounded = false; this.groundHit = false; this.hitWall = 0;
    this.isEnemy = false; this.isPlatform = false; this.isItem = false; this.anchor = 'bottom';
    this.dropTimer = 0; this.groundTiles = []; this.headTiles = null;
    this.noTiles = false; this.grav = 0.4;
  }
  get left() { return this.x; }
  get right() { return this.x + this.w; }
  get top() { return this.y; }
  get bot() { return this.y + this.h; }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
  overlaps(o) { return U.aabb(this.x, this.y, this.w, this.h, o.x, o.y, o.w, o.h); }
  /** 实体是否在镜头附近（用于激活/休眠） */
  nearCam(g, m = 48) { const c = g.cam; return this.x + this.w > c.rx - m && this.x < c.rx + VW + m && this.y + this.h > c.ry - m && this.y < c.ry + VH + m; }
  update(g) { this.t++; if (!this.noTiles) { this.vy = Math.min(this.vy + this.grav, 7); moveAndCollide(g, this); } else { this.x += this.vx; this.y += this.vy; } }
  draw(ctx, g) {}
  remove() { this.dead = true; }
}

/**
 * 实体按速度移动并与瓦片碰撞。
 * opts.oneway: 允许站在单向平台上
 */
function moveAndCollide(g, e, opts = {}) {
  const lvl = g.level, oneway = !!opts.oneway;
  e.hitWall = 0; e.groundHit = false; e.headTiles = null;
  const rowTop = () => Math.floor(e.y / 16), rowBot = () => Math.floor((e.y + e.h - 0.01) / 16);
  // ---- X 轴 ----
  e.x += e.vx;
  if (e.vx > 0) {
    const tx = Math.floor((e.x + e.w - 0.01) / 16);
    for (let ty = rowTop(); ty <= rowBot(); ty++) if (lvl.solid(tx, ty)) { e.x = tx * 16 - e.w; e.hitWall = 1; break; }
  } else if (e.vx < 0) {
    const tx = Math.floor(e.x / 16);
    for (let ty = rowTop(); ty <= rowBot(); ty++) if (lvl.solid(tx, ty)) { e.x = (tx + 1) * 16; e.hitWall = -1; break; }
  }
  // ---- Y 轴 ----
  const prevBot = e.y + e.h;
  e.y += e.vy;
  const colL = Math.floor((e.x + 0.01) / 16), colR = Math.floor((e.x + e.w - 0.01) / 16);
  if (e.vy > 0) {
    const ty = Math.floor((e.y + e.h - 0.01) / 16);
    let landed = false; e.groundTiles = [];
    for (let tx = colL; tx <= colR; tx++) {
      const s = lvl.solid(tx, ty);
      if (s || (oneway && e.dropTimer <= 0 && lvl.oneWay(tx, ty) && prevBot <= ty * 16 + 1.5)) { e.groundTiles.push([tx, ty]); landed = true; }
    }
    if (landed) { e.y = ty * 16 - e.h; e.vy = 0; e.groundHit = true; }
  } else if (e.vy < 0) {
    const ty = Math.floor(e.y / 16);
    const hits = [];
    for (let tx = colL; tx <= colR; tx++) if (lvl.solid(tx, ty)) hits.push(tx);
    if (hits.length) {
      const minTx = Math.min(...hits), maxTx = Math.max(...hits);
      // 拐角修正：只蹭到一点点边角时横向滑开，钻缝隙更顺手
      if (minTx * 16 + 16 - e.x <= 4) e.x = (minTx + 1) * 16;
      else if (e.x + e.w - maxTx * 16 <= 4) e.x = maxTx * 16 - e.w;
      else { e.y = (ty + 1) * 16; e.vy = 0; e.headTiles = hits.map(tx => [tx, ty]); }
    }
  }
  return e;
}

/** 检查实体某一侧是否贴着墙 */
function touchingWall(g, e, side) {
  const lvl = g.level, tx = Math.floor((side > 0 ? e.x + e.w + 1 : e.x - 1) / 16);
  for (let ty = Math.floor(e.y / 16); ty <= Math.floor((e.y + e.h - 0.01) / 16); ty++) if (lvl.solid(tx, ty)) return true;
  return false;
}

// ---------------------------------------------------------------------
//  主角
// ---------------------------------------------------------------------
const STOMP_SCORES = [100, 200, 400, 800, 1000, 2000, 4000, 8000];
const FORM_BY_KIND = { flame: 'flame', frost: 'frost', gale: 'gale', titan: 'titan' };

class Player extends Ent {
  constructor(x, y) {
    super(x, y, 10, 22);
    this.isPlayer = true;
    this.state = 'normal';          // normal | climb | pipe | dead | goal
    this.form = 'base';
    this.dir = 1;
    this.coyote = 0; this.jumpBuf = 0; this.invuln = 0; this.wallCoyote = 0;
    this.sx = 1; this.sy = 1;
    this.poundHover = 0; this.pounding = false;
    this.dashT = 0; this.canAirDash = true; this.dashCd = 0; this.throwT = 0;
    this.controlLock = 0; this.crouching = false; this.wallSlide = false; this.wallDir = 0; this.poundCd = 0;
    this.inWater = false; this.onIce = false; this.acid = 0;
    this.titanT = 0; this.transformT = 0; this.transformFrom = 'base';
    this.combo = 0; this.comboT = 0;
    this.anim = 'idle'; this.animT = 0; this.skidding = false;
    this.trail = []; this.carry = null; this.prevBot = y + 22; this.deadT = 0; this.goalT = 0;
    this.wasGrounded = false; this.lastVy = 0; this.blinkT = 120;
  }
  get big() { return this.form === 'titan'; }
  get frames() { return Art.frames[this.big ? 'titanBig' : this.form]; }
  get hurtbox() { return this; }

  stretch(sy, sx) { this.sy = sy; this.sx = sx; }

  // =================================================================
  //  更新
  // =================================================================
  update(g) {
    this.t++;
    for (const k of ['coyote', 'jumpBuf', 'invuln', 'dashCd', 'controlLock', 'dropTimer', 'throwT', 'wallCoyote', 'poundCd']) if (this[k] > 0) this[k]--;
    if (this.comboT > 0 && --this.comboT === 0) this.combo = 0;
    this.sx = U.approach(this.sx, 1, 0.07); this.sy = U.approach(this.sy, 1, 0.07);
    if (this.blinkT > 0) this.blinkT--; else this.blinkT = 120 + (Math.random() * 120 | 0);

    if (this.state === 'dead') { this.deadT++; this.vy = Math.min(this.vy + 0.28, 7); this.y += this.vy; return; }
    if (this.state === 'pipe') { this.pipeUpdate(g); return; }
    if (this.state === 'goal') { this.goalUpdate(g); return; }

    // 变身定格：闪烁切换新旧形态
    if (this.transformT > 0) {
      if (--this.transformT === 0) this.transformFrom = this.form;
      return;
    }
    // 巨桃计时
    if (this.big) { if (--this.titanT <= 0) this.setForm(g, 'base', true); }

    // 被移动平台携带
    if (this.carry && !this.carry.dead) { this.x += this.carry.dxF; this.y += this.carry.dyF; }
    this.carry = null;
    this.prevBot = this.y + this.h; this.prevTop = this.y;
    const lvl = g.level, I = g.in;
    this.onIce = false;
    for (const [tx, ty] of this.groundTiles || []) if (lvl.tile(tx, ty) === T.ICE) this.onIce = true;

    this.updateWater(g);

    if (this.state === 'climb') { this.climbUpdate(g); this.endStep(g); return; }

    const ix = this.controlLock > 0 ? 0 : I.axisX();
    const iy = I.axisY();
    const run = I.held('action') && this.controlLock <= 0;
    const maxSp = this.inWater ? 1.35 : (run ? P.RUN : P.WALK);

    // ---------- 水平 ----------
    this.skidding = false;
    if (this.dashT > 0) { /* 冲刺期间速度固定 */ }
    else if (ix !== 0 && !this.crouching) {
      this.dir = ix;
      const turning = Math.sign(ix) !== Math.sign(this.vx) && Math.abs(this.vx) > 0.4;
      let acc = this.grounded ? (turning ? P.SKID : P.ACC_G) : P.ACC_A;
      if (this.onIce && this.grounded) acc = turning ? P.SKID * 0.35 : P.ACC_G * 0.35;
      if (this.inWater) acc = 0.08;
      if (turning && this.grounded && Math.abs(this.vx) > 1.4) { this.skidding = true; if (this.t % 3 === 0) g.parts.dust(this.cx, this.bot, 1, -ix); }
      // 加速不能越过速度上限（反向刹车除外，那会让速度变小）
      const nv = this.vx + ix * acc;
      if (!(Math.abs(nv) > maxSp && Math.abs(nv) > Math.abs(this.vx))) this.vx = nv;
      else if (Math.abs(this.vx) <= maxSp) this.vx = ix * maxSp;             // 恰好到达上限：饱和
    } else if (this.grounded) {
      this.vx = U.approach(this.vx, 0, this.onIce ? 0.025 : (this.crouching ? P.FRICTION * 1.6 : P.FRICTION));
    } else this.vx = U.approach(this.vx, 0, 0.008);
    // 已经超速（蹬墙跳 / 冲刺 / 松开奔跑键）：缓慢回落到上限
    if (Math.abs(this.vx) > maxSp && this.dashT <= 0) this.vx = U.approach(this.vx, Math.sign(this.vx) * maxSp, 0.07);

    // ---------- 蹲下 / 起身 ----------
    const wantCrouch = this.grounded && iy > 0 && Math.abs(this.vx) < 0.5 && !this.big && !this.inWater;
    if (wantCrouch && !this.crouching) { this.crouching = true; this.y += 6; this.h = 16; }
    else if (!wantCrouch && this.crouching && !this.headBlocked(g)) { this.crouching = false; this.y -= 6; this.h = 22; }

    // ---------- 跳跃 ----------
    if (I.pressed('jump')) this.jumpBuf = P.BUFFER;
    const onOneWayOnly = this.grounded && this.groundTiles.length && this.groundTiles.every(([tx, ty]) => !lvl.solid(tx, ty) && lvl.oneWay(tx, ty));
    if (this.jumpBuf > 0 && onOneWayOnly && iy > 0) { this.jumpBuf = 0; this.dropTimer = 12; this.grounded = false; this.y += 1; }
    else if (this.canJumpNow()) this.doJump(g);
    // 游泳划水
    if (this.inWater && I.pressed('jump')) { this.vy = -3.0; g.parts.spawn({ x: this.cx, y: this.top, type: 'sprite', sprite: Art.sprites.bubble, vy: -0.5, life: 30, vx: U.rand(-0.2, 0.2) }); }

    // ---------- 下砸 ----------
    if (I.pressed('down') && !this.grounded && this.poundHover <= 0 && !this.pounding && this.dashT <= 0 && !this.inWater && !this.crouching && this.poundCd <= 0 && this.vy > -3) {
      this.poundHover = 9; this.vx = 0; this.vy = 0; AudioSys.sfx('pound_start'); g.cam.punch(-0.025);
    }

    // ---------- 能力 ----------
    if (I.pressed('action') && this.throwT <= 0 && this.dashT <= 0 && !this.pounding && this.controlLock <= 0) {
      if (this.form === 'flame' && g.count('fireball') < 2) {
        const f = new Fireball(this.cx + this.dir * 6, this.y + 8, this.dir); lvl.add(f);
        this.throwT = 12; AudioSys.sfx('fire'); this.vx -= this.dir * 0.3;
      } else if (this.form === 'frost' && g.count('snowball') < 2) {
        lvl.add(new Snowball(this.cx + this.dir * 6, this.y + 8, this.dir));
        this.throwT = 12; AudioSys.sfx('ice_throw'); this.vx -= this.dir * 0.3;
      } else if (this.form === 'gale' && this.dashCd <= 0 && (this.grounded || this.canAirDash)) {
        this.dashT = P.DASH_TIME; this.dashCd = 16; if (!this.grounded) this.canAirDash = false;
        this.vy = 0; AudioSys.sfx('dash'); g.cam.punch(0.02); g.hitstop(2);
        g.parts.ring(this.cx, this.cy, '#c8f5e8', 22, 12);
        this.stretch(0.7, 1.45);
      }
    }

    // ---------- 重力 / 冲刺 / 下砸运动 ----------
    if (this.poundHover > 0) {
      if (--this.poundHover === 0) { this.pounding = true; this.vy = P.POUND_FALL; g.parts.ring(this.cx, this.cy, '#ffffff', 16, 10); AudioSys.sfx('pound_fall'); }
    } else if (this.dashT > 0) {
      this.dashT--; this.vy = 0; this.vx = this.dir * P.DASH_SPEED;
      if (this.t % 2 === 0) this.trail.push({ x: this.x, y: this.y, anim: 'dash', dir: this.dir, life: 12 });
      if (this.t % 2 === 0) g.parts.spawn({ x: this.cx - this.dir * 6, y: this.cy + U.rand(-6, 6), vx: -this.dir * 1.5, life: 10, size: 1, color: '#e8fff5', add: true });
      if (this.dashT === 0) this.vx = this.dir * 2.8;
    } else {
      const grav = this.inWater ? 0.12 : (this.vy < 0 && I.held('jump') ? P.GRAV_HOLD : P.GRAV);
      this.vy = Math.min(this.vy + grav, this.inWater ? 1.5 : (this.pounding ? P.POUND_FALL : P.MAX_FALL));
      if (!I.held('jump') && this.vy < -2.4 && !this.inWater) this.vy = -2.4;
      // 水里按住跳跃键会往上浮：浮到头出水，再借"跃出水面"那一下窜出去，落回来又往上浮——
      // 按住不放就能在水面上一路跃过去。酸雾沼泽全靠它保命：掉进酸水里，按住跳跃键就淹不死
      if (this.inWater && I.held('jump')) this.vy = Math.max(this.vy - 0.22, -1.0);
    }

    // ---------- 瓦片碰撞 ----------
    const fallSpeed = this.vy;
    moveAndCollide(g, this, { oneway: true });
    this.wasGrounded = this.grounded;
    this.grounded = false;
    if (this.groundHit) {
      this.grounded = true; this.canAirDash = true;
      if (this.pounding) { this.pounding = false; this.poundLand(g); }
      else if (!this.wasGrounded && fallSpeed > 2.5) {
        g.parts.dust(this.cx, this.bot, fallSpeed > 5 ? 6 : 3);
        this.stretch(fallSpeed > 5.5 ? 0.62 : 0.78, fallSpeed > 5.5 ? 1.38 : 1.2);
        if (fallSpeed > 5) { AudioSys.sfx('land'); g.shake(fallSpeed > 6.5 ? 0.16 : 0.08); }
      }
      if (this.big) for (const [tx, ty] of this.groundTiles) if ([T.BRICK, T.CRACKED].includes(lvl.tile(tx, ty))) this.smashTile(g, tx, ty);
      for (const [tx, ty] of this.groundTiles) {
        const tt = lvl.tile(tx, ty);
        if (tt === T.CRUMBLE) lvl.touchCrumble(tx, ty, g);
      }
    }
    if (this.grounded && !this.wasGrounded) this.combo = 0;

    // 巨桃：撞碎面前的砖
    if (this.big && this.hitWall) {
      const tx = this.hitWall > 0 ? Math.floor((this.x + this.w) / 16) : Math.floor((this.x - 1) / 16);
      for (let ty = Math.floor(this.y / 16); ty <= Math.floor((this.y + this.h - 0.01) / 16); ty++) if ([T.BRICK, T.CRACKED].includes(lvl.tile(tx, ty))) this.smashTile(g, tx, ty);
      if (!lvl.solid(tx, Math.floor(this.cy / 16))) this.hitWall = 0;
    }

    // ---------- 蹬墙滑行 ----------
    this.wallSlide = false;
    if (!this.grounded && this.vy > 0 && !this.pounding && this.dashT <= 0 && !this.inWater && !this.big && ix !== 0 && touchingWall(g, this, ix)) {
      this.wallSlide = true; this.wallDir = ix; this.wallCoyote = 7; this.vy = Math.min(this.vy, 1.5); this.canAirDash = true;
      if (this.t % 3 === 0) g.parts.spawn({ x: this.x + (ix > 0 ? this.w : 0), y: this.y + 6 + Math.random() * 10, vx: -ix * 0.3, vy: 0.4, life: 12, size: 1.5, color: '#ffffff' });
    }
    if (this.wallSlide && I.pressed('down')) this.vy = 3.5;   // 按下快速松手下滑

    // ---------- 移动平台 ----------
    this.lastVy = fallSpeed;
    this.ridePlatforms(g);
    if (this.grounded) this.coyote = P.COYOTE;     // 走出平台边缘后仍有几帧可以起跳
    // 落地的这一帧立刻吃掉缓冲里的跳跃：按早了一点也照样起跳
    if (this.jumpBuf > 0 && this.grounded && this.state === 'normal' && this.dashT <= 0 && this.poundHover <= 0 && !this.pounding && this.dropTimer <= 0) this.doJump(g);

    // ---------- 藤蔓 / 水管 ----------
    const ctx0 = Math.floor(this.cx / 16), cty0 = Math.floor((this.y + 8) / 16);
    if (iy < 0 && !this.big && lvl.tile(ctx0, cty0) === T.VINE) { this.state = 'climb'; this.vx = 0; this.vy = 0; AudioSys.sfx('climb_grab'); }
    else if (iy > 0 && this.grounded && !this.big && !this.inWater && this.groundTiles.length) {
      const [ptx, pty] = this.groundTiles[0];
      const pt = lvl.tile(ptx, pty);
      if (pt === T.PIPE_TL || pt === T.PIPE_TR) {
        const pipe = lvl.pipes.find(p => Math.abs(p.tx - ptx) <= 1 && p.ty === pty);
        if (pipe) this.enterPipe(g, pipe);
      }
    }

    // ---------- 危险物 ----------
    this.checkHazards(g);
    this.endStep(g);
  }

  /** 每帧收尾：动画计时、残影衰减 */
  endStep(g) {
    this.animT += Math.max(0.35, Math.abs(this.vx) * 0.42 + Math.abs(this.vy) * 0.05);
    for (const tr of this.trail) tr.life--;
    this.trail = this.trail.filter(tr => tr.life > 0);
    this.groundTiles = this.groundTiles || [];
  }

  updateWater(g) {
    const lvl = g.level, I = g.in;
    const was = this.inWater;
    const tx = Math.floor(this.cx / 16), ty = Math.floor((this.y + this.h * 0.7) / 16);
    this.inWater = lvl.isWater(tx, ty);
    this.headAbove = !lvl.isWater(tx, Math.floor((this.y + 4) / 16));
    if (this.inWater && !was) {
      AudioSys.sfx('splash'); g.parts.splash(this.cx, ty * 16 + 1, THEMES[lvl.theme].water.foam, 14); g.parts.ring(this.cx, ty * 16 + 2, '#ffffff', 18, 14);
      this.vy *= 0.45;
    }
    // 跃出水面：头已出水且还在上升 → 给一个额外的跃出力
    if (was && !this.inWater && this.vy < -0.5 && I.held('jump')) this.vy = Math.min(this.vy, -4.5);
    if (this.inWater && this.t % 14 === 0) g.parts.spawn({ x: this.cx + U.rand(-4, 4), y: this.top, type: 'sprite', sprite: Art.sprites.bubble, vy: -0.4, life: 40 });
    // 酸雾沼泽的水是酸水，泡久了会被腐蚀：头没进水里计时很快，浮在水面慢，上了岸慢慢恢复。
    // 受伤后重新计时（和无敌时间一样长，够爬上岸）。这样掉进四处都是陡壁的酸水也不会卡死——泡一会儿就被送回存档点
    if (lvl.theme === 'swamp' && this.inWater) {
      this.acid = Math.min(2000, this.acid + (this.headAbove ? P.ACID_DIVE / P.ACID_FLOAT : 1));
      if (this.acid >= P.ACID_DIVE && this.hurt(g, this.cx)) this.acid = 0;
      if (this.t % 5 === 0) g.parts.spawn({ x: this.cx + U.rand(-6, 6), y: this.y + U.rand(2, this.h), vy: -0.6, life: 16, size: 2, color: '#c8ff6a', shrink: true });
    } else this.acid = Math.max(0, this.acid - 4);
  }

  /** 现在能起跳吗：有缓冲着的跳跃输入，并且在地面上 / 土狼时间内 / 贴着墙 */
  canJumpNow() {
    return this.jumpBuf > 0 && (this.grounded || this.coyote > 0 || this.wallCoyote > 0) && this.dashT <= 0 && this.poundHover <= 0 && !this.pounding;
  }
  doJump(g) {
    this.jumpBuf = 0;
    if (!this.grounded && this.coyote <= 0) {
      // 蹬墙跳：朝墙的反方向蹬出
      this.vy = -5.4; this.vx = -this.wallDir * 3.3; this.dir = -this.wallDir; this.controlLock = 9;
      g.parts.dust(this.x + (this.wallDir > 0 ? this.w : 0), this.y + this.h * 0.6, 6, -this.wallDir);
      AudioSys.sfx('walljump'); this.canAirDash = true; this.stretch(1.2, 0.85);
    } else {
      const boost = Math.min(1, Math.abs(this.vx) / P.RUN) * P.JUMP_BOOST;
      this.vy = -(P.JUMP_V + boost);
      if (this.inWater) this.vy = -3.1;
      if (this.crouching && !this.headBlocked(g)) { this.crouching = false; this.y -= 6; this.h = 22; }
      AudioSys.sfx('jump'); g.parts.dust(this.cx, this.bot, 3);
      this.stretch(1.22, 0.82);
      this.coyote = 0; this.wallCoyote = 0;
    }
    this.grounded = false;
  }

  headBlocked(g) {
    const lvl = g.level, ty = Math.floor((this.y - 6) / 16);
    for (let tx = Math.floor((this.x + 0.01) / 16); tx <= Math.floor((this.x + this.w - 0.01) / 16); tx++) if (lvl.solid(tx, ty)) return true;
    return false;
  }

  smashTile(g, tx, ty) {
    const lvl = g.level, t = lvl.tile(tx, ty);
    if (t !== T.BRICK && t !== T.CRACKED) return;
    lvl.setTile(tx, ty, T.EMPTY);
    g.parts.brickBurst(tx * 16 + 8, ty * 16 + 8, THEMES[lvl.theme][t === T.BRICK ? 'brick' : 'stone'].face);
    g.addScore(50); g.shake(0.12); AudioSys.sfx('break');
  }

  poundLand(g) {
    const lvl = g.level;
    g.shake(0.4); g.hitstop(3); AudioSys.sfx('pound_land');
    g.parts.dustRing(this.cx, this.bot, 14, '#f4efe6', 3.2);
    g.parts.ring(this.cx, this.bot - 2, '#ffffff', 34, 14);
    this.stretch(0.55, 1.5); this.poundCd = 10;
    // 砸碎脚下
    for (const [tx, ty] of this.groundTiles) {
      const t = lvl.tile(tx, ty);
      if (t === T.CRACKED) lvl.poundCracked(tx, ty, g);
      else if (t === T.CRUMBLE) lvl.poundTile(tx, ty, g);
      // 踩到开关
      for (const e of lvl.entities) if (!e.dead && e.onPound && Math.abs(e.cx - (tx * 16 + 8)) < 12 && Math.abs(e.bot - ty * 16) < 4) e.onPound(g);
    }
    // 震波：震晕/震倒附近的敌人
    for (const e of lvl.entities) {
      if (e.dead || !e.isEnemy) continue;
      if (Math.abs(e.bot - this.bot) < 12 && Math.abs(e.cx - this.cx) < 44) { if (e.onShock) e.onShock(g); }
    }
  }

  ridePlatforms(g) {
    this.groundTiles = this.groundTiles || [];
    if (this.dropTimer > 0 || this.vy < 0 || this.pounding) return;
    for (const p of g.level.entities) {
      if (!p.isPlatform || p.dead || !p.solidTop) continue;
      if (this.x + this.w > p.x + 1 && this.x < p.x + p.w - 1 && this.prevBot <= p.y + 4 && this.y + this.h >= p.y - 1 && this.y + this.h <= p.y + 11) {
        this.y = p.y - this.h; this.vy = 0; this.grounded = true; this.canAirDash = true; this.carry = p;
        if (!this.wasGrounded && this.lastVy > 2.5) { g.parts.dust(this.cx, this.bot, 3); this.stretch(0.8, 1.18); }
        if (this.pounding) { this.pounding = false; this.poundLand(g); }
        if (p.onRide) p.onRide(g, this);
        break;
      }
    }
  }

  // ---------- 攀爬藤蔓 ----------
  climbUpdate(g) {
    const lvl = g.level, I = g.in, tx = Math.floor(this.cx / 16);
    const inVine = (y) => lvl.tile(tx, Math.floor(y / 16)) === T.VINE;
    // 允许爬到藤蔓顶端上方 10px
    const topTile = (() => { let ty = Math.floor((this.y + 8) / 16); while (lvl.tile(tx, ty - 1) === T.VINE) ty--; return ty; })();
    const topY = topTile * 16 - 10;
    this.vx = I.axisX() * 0.8; this.vy = I.axisY() * 1.3;
    if (this.y < topY) { this.y = topY; this.vy = Math.max(0, this.vy); }
    if (I.pressed('jump')) { this.state = 'normal'; this.vy = -5.2; AudioSys.sfx('jump'); this.stretch(1.2, 0.85); this.grounded = false; this.coyote = 0; }
    if (this.grounded && I.axisY() > 0) this.state = 'normal';
    this.x += this.vx; this.y += this.vy;
    if (!inVine(this.y + 8) && this.y >= topY) { this.state = 'normal'; }
    this.anim = 'climb'; this.animT += Math.abs(this.vy) * 0.5;
    if (I.axisX()) this.dir = I.axisX();
    this.checkHazards(g); this.endStep(g);
  }

  // ---------- 水管 ----------
  enterPipe(g, pipe) {
    this.state = 'pipe'; this.pipeT = 0; this.pipePhase = 'down'; this.pipeData = pipe; this.vx = 0; this.vy = 0;
    AudioSys.sfx('pipe'); AudioSys.musicDuck(true);
    // 对齐到管口中心
    this.x = pipe.tx * 16 + 16 - this.w / 2;
  }
  pipeUpdate(g) {
    this.pipeT++;
    if (this.pipePhase === 'down') {
      if (this.pipeT > 20) this.y += 1.2;
      if (this.pipeT === 26) g.pipeWarp(this.pipeData);
      if (this.pipeT > 70) { this.state = 'normal'; }
    } else { // up：从管口升出（24px，20 帧）
      if (this.pipeT < 20) this.y -= 1.2; else this.y = this.pipeExitY;
      if (this.pipeT >= 26) { this.state = 'normal'; AudioSys.sfx('pipe_done'); AudioSys.musicDuck(false); }
    }
  }
  /** 从管口出来：g.pipeArrive 调用 */
  exitFromPipe(g, tx, ty) {
    this.state = 'pipe'; this.pipePhase = 'up'; this.pipeT = 0;
    this.x = tx * 16 + 16 - this.w / 2; this.pipeExitY = ty * 16 - this.h;
    this.y = this.pipeExitY + 24; this.vx = 0; this.vy = 0; AudioSys.sfx('pipe');
  }

  // ---------- 终点 ----------
  startGoal(g, goal) {
    if (this.state !== 'normal') return;
    this.state = 'goal'; this.goalT = 0; this.vx = 0; this.vy = 0; this.pounding = false; this.poundHover = 0; this.dashT = 0;
    g.onGoal(goal);
  }
  goalUpdate(g) {
    this.goalT++;
    if (this.goalT < 60) {           // 走向树
      this.vx = 1.0; this.dir = 1; this.vy = Math.min(this.vy + 0.5, 6);
      moveAndCollide(g, this, { oneway: true });
      if (this.groundHit && this.goalT > 20 && this.goalT < 50) { this.vy = -4.2; AudioSys.sfx('jump'); }  // 开心跳一下
    } else { this.vx = 0; this.vy = Math.min(this.vy + 0.5, 6); moveAndCollide(g, this, { oneway: true }); }
    this.animT += 0.3;
  }

  // ---------- 危险物 ----------
  checkHazards(g) {
    const lvl = g.level;
    if (this.y > lvl.h * 16 + 8) { this.die(g); return; }
    if (this.invuln > 0 || this.state === 'dead') return;
    const x0 = Math.floor((this.x + 1) / 16), x1 = Math.floor((this.x + this.w - 1) / 16);
    const y0 = Math.floor((this.y + 1) / 16), y1 = Math.floor((this.y + this.h - 1) / 16);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const t = lvl.tile(tx, ty);
      if (t === T.LAVA || t === T.LAVA_DEEP) {
        g.parts.splash(this.cx, ty * 16 + 2, '#ffb03a', 16); this.die(g); return;
      }
      if (t === T.SPIKE || t === T.SPIKE_DOWN) {
        const sy = t === T.SPIKE ? [ty * 16 + 4, ty * 16 + 10] : [ty * 16 + 6, ty * 16 + 12];
        const box = { x: tx * 16 + 2, y: sy[0], w: 12, h: sy[1] - sy[0] };
        if (this.overlaps(box)) { this.hurt(g, this.cx + (Math.random() - 0.5)); return; }
      }
    }
  }

  // =================================================================
  //  受伤 / 死亡 / 形态
  // =================================================================
  hurt(g, fromX = this.cx) {
    if (this.invuln > 0 || this.state !== 'normal' || this.dashT > 0) return false;
    if (this.big) { g.shake(0.1); return false; }
    g.hitstop(6); g.shake(0.3); this.combo = 0;
    if (this.form !== 'base') {
      this.setForm(g, 'base', true);
      this.invuln = 110; this.vy = -3.6; this.vx = this.cx < fromX ? -2.4 : 2.4; this.controlLock = 14;
      AudioSys.sfx('hurt'); g.parts.poof(this.cx, this.cy, '#ffffff', 10, 3);
      return true;
    }
    this.die(g); return true;
  }

  die(g) {
    if (this.state === 'dead') return;
    this.state = 'dead'; this.deadT = 0; this.vy = -7; this.vx = 0;
    this.pounding = false; this.poundHover = 0; this.dashT = 0; this.inWater = false; this.acid = 0;
    AudioSys.sfx('die'); g.onPlayerDeath();
  }

  setForm(g, form, silent = false) {
    const old = this.form;
    if (old === form) { if (form === 'titan') this.titanT = 600; return; }
    this.form = form;
    if (form === 'titan') { this.titanT = 600; this.w = 18; this.h = 40; this.x -= 4; this.y -= 18; }
    if (old === 'titan' && form !== 'titan') { this.w = 10; this.h = 22; this.x += 4; this.y += 18; this.crouching = false; }
    if (!silent) { this.transformT = 44; this.transformFrom = old; AudioSys.sfx('power'); g.hitstop(4); g.cam.punch(0.05); g.parts.sparkleBurst(this.cx, this.cy, 14, '#fff6c0'); }
    else if (old === 'titan') { g.parts.poof(this.cx, this.cy, '#fff0a8', 8, 3); AudioSys.sfx('shrink'); }
  }

  /** 被踩敌人后的弹跳 */
  stompBounce(g, hold = g.in.held('jump')) {
    this.vy = -(hold ? P.STOMP_BOUNCE_HOLD : P.STOMP_BOUNCE);
    this.pounding = false; this.poundHover = 0;
    this.stretch(1.25, 0.8);
  }

  // =================================================================
  //  绘制
  // =================================================================
  pickAnim(g) {
    if (this.state === 'dead') return 'hurt';
    if (this.state === 'goal') return this.grounded ? 'win' : 'win';
    if (this.state === 'climb') return 'climb';
    if (this.state === 'pipe') return this.crouching ? 'crouch' : (this.pipePhase === 'down' ? 'crouch' : 'idle');
    if (this.poundHover > 0 || this.pounding) return 'pound';
    if (this.dashT > 0) return 'dash';
    if (this.throwT > 0) return 'throw';
    if (this.crouching) return 'crouch';
    if (this.inWater && !this.grounded) return 'swim';
    if (!this.grounded) return this.vy < -0.5 ? 'jump' : 'fall';
    if (this.skidding) return 'skid';
    if (Math.abs(this.vx) > 0.25) return 'run';
    return 'idle';
  }

  draw(ctx, g) {
    const cam = g.cam;
    // 影子：投向脚下最近的地面
    this.drawShadow(ctx, g);

    // 冲刺残影
    ctx.save();
    ctx.translate(-cam.rx, -cam.ry);
    for (const tr of this.trail) {
      ctx.globalAlpha = tr.life / 12 * 0.5;
      this.drawFrame(ctx, Art.frames.base.white.dash[0], tr.x, tr.y, 10, 22, tr.dir, 1, 1);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    const anim = this.pickAnim(g);
    let showForm = this.form, white = false;
    if (this.transformT > 0) {          // 变身闪烁：新旧形态交替
      showForm = ((this.transformT >> 2) % 3) === 0 ? this.transformFrom : this.form;
    }
    if (this.invuln > 0 && (this.t >> 2) % 2 === 0) white = true;
    if (this.big && this.titanT < 150 && (this.t >> 3) % 2 === 0) white = true;

    const frSet = Art.frames[showForm === 'titan' ? 'titanBig' : showForm];
    const fr = white ? frSet.white : frSet;
    const F = fr[anim] || fr.idle;
    let frame = 0;
    if (anim === 'run' || anim === 'climb') frame = Math.floor(this.animT) % F.length;
    else if (anim === 'idle') frame = this.blinkT < 6 ? 1 : 0;
    else if (anim === 'win' || anim === 'swim') frame = Math.floor(this.t / 8) % F.length;
    const img = F[Math.min(frame, F.length - 1)];
    ctx.save();
    ctx.translate(-cam.rx, -cam.ry);            // 之后都在世界坐标里画
    if (this.poundHover > 0) {                   // 下砸前空翻
      ctx.translate(this.cx, this.cy); ctx.rotate(this.t * 0.75); ctx.translate(-this.cx, -this.cy);
    } else if (this.state === 'dead') {          // 死亡：倒挂
      ctx.translate(this.cx, this.cy); ctx.scale(1, -1); ctx.translate(-this.cx, -this.cy);
    }
    this.drawFrame(ctx, img, this.x, this.y, this.w, this.h, this.dir, this.sx, this.sy);
    if (this.acid > 0 && this.state === 'normal') {     // 酸水腐蚀倒计时：头顶一条越来越短的条
      const left = 1 - this.acid / P.ACID_DIVE, warn = left < 0.35 && (this.t >> 2) % 2 === 0;
      const bx = Math.round(this.cx - 9), by = Math.round(this.y - 8);
      ctx.fillStyle = '#1a1028'; ctx.fillRect(bx, by, 18, 5);
      ctx.fillStyle = warn ? '#ff6a6a' : '#a8e84a'; ctx.fillRect(bx + 1, by + 1, Math.max(1, Math.round(16 * left)), 3);
    }
    ctx.restore();
  }

  /** 把一帧画到世界坐标：脚底对齐实体底边，水平居中，支持翻转与挤压拉伸 */
  drawFrame(ctx, img, x, y, w, h, dir, sx, sy) {
    const big = img.width > 30;
    const ax = x + w / 2, feet = y + h;
    const dw = img.width * sx, dh = img.height * sy;
    const dx = Math.round(ax - dw / 2), dy = Math.round(feet - 29 * (big ? 2 : 1) * sy);
    if (dir < 0) {
      ctx.save(); ctx.translate(dx + dw, dy); ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, dw, dh); ctx.restore();
    } else ctx.drawImage(img, dx, dy, dw, dh);
  }

  drawShadow(ctx, g) {
    if (this.state === 'dead') return;
    const lvl = g.level, cam = g.cam;
    const tx = Math.floor(this.cx / 16);
    let ty = Math.floor(this.bot / 16);
    const end = Math.min(lvl.h - 1, ty + 7);
    for (; ty <= end; ty++) if (lvl.solid(tx, ty) || lvl.oneWay(tx, ty)) break;
    if (ty > end) return;
    const d = ty * 16 - this.bot;
    if (d < 0 || d > 120) return;
    const k = 1 - d / 140;
    const img = this.big ? Art.sprites.shadow_big : Art.sprites.shadow;
    ctx.globalAlpha = 0.9 * k;
    ctx.drawImage(img, Math.round(this.cx - img.width / 2 - cam.rx), ty * 16 - img.height + 2 - cam.ry);
    ctx.globalAlpha = 1;
  }
}
