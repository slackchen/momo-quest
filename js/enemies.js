// =====================================================================
//  enemies.js — 敌人 AI
// =====================================================================
'use strict';

/** 敌人通用基类：进入镜头才激活；支持踩死 / 火烧 / 冻结 / 翻转飞出 */
class Enemy extends Ent {
  constructor(x, y, w, h) {
    super(x, y, w, h);
    this.isEnemy = true; this.stompable = true; this.spiky = false; this.harmless = false;
    this.score = 100; this.active = false; this.dying = null; this.faceRight = false; this.kindName = 'enemy';
    this.noShell = false; this.noIce = false; this.noFire = false;
  }
  /** 实体应被清理掉了吗 */
  get gone() {
    if (!this.dead) return false;
    if (this.dying === 'flip') return this.y > (this._lvlH || 1e9) + 60;
    if (this.dying === 'squash') return this.squashT <= 0;
    return true;
  }
  update(g) {
    this.t++;
    if (this._lvlH === undefined) this._lvlH = g.level.h * 16;
    if (this.dying === 'flip') { this.vy += 0.3; this.x += this.vx; this.y += this.vy; return; }
    if (this.dying === 'squash') { this.squashT--; return; }
    if (this.dying) return;
    if (!this.active) { if (this.nearCam(g, 24)) { this.active = true; } else return; }
    this.ai(g);
    this.grounded = this.groundHit;      // 着地状态随瓦片碰撞更新（果冻起跳、悬崖回头、震波判定都依赖它）
  }
  ai(g) {}
  stomped(g) { this.flipDie(g); AudioSys.sfx('stomp'); }
  poundHit(g) { this.flipDie(g, true); AudioSys.sfx('stomp'); g.addScore(this.score * 2, this.cx, this.top); }
  burned(g) { this.flipDie(g); }
  flipped(g) { this.flipDie(g, true); }
  onShock(g) { if (this.grounded) this.flipDie(g, true); }
  /** 四脚朝天飞出屏幕 */
  flipDie(g, silent = false) {
    if (this.dead) return;
    this.dead = true; this.dying = 'flip'; this.noTiles = true;
    this.vy = -4.2; this.vx = (g.player ? (this.cx < g.player.cx ? -1 : 1) : 1) * 1.4;
    if (!silent) { AudioSys.sfx('kick'); g.addScore(this.score, this.cx, this.top); }
    g.parts.poof(this.cx, this.cy, '#ffffff', 5, 2);
  }
  /** 被冰冻：把自己封进冰块 */
  freeze(g) {
    if (this.noIce || this.dead) return;
    this.dead = true; this.dying = 'gone';
    g.level.add(new IceBlock(this.cx - 9, this.bot - 18, this));
    AudioSys.sfx('freeze'); g.parts.sparkleBurst(this.cx, this.cy, 8, '#c8ecff');
  }
  /** 以脚底对齐绘制精灵 */
  drawImg(ctx, g, img, dy = 0, flipV = false) {
    const cam = g.cam;
    const x = Math.round(this.cx - img.width / 2 - cam.rx), y = Math.round(this.bot - img.height + 1 + dy - cam.ry);
    const flipH = (this.dir > 0) !== this.faceRight;
    if (flipH || flipV) {
      ctx.save();
      ctx.translate(x + img.width / 2, y + img.height / 2);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      ctx.restore();
    } else ctx.drawImage(img, x, y);
  }
}

/** 巡逻型敌人：撞墙回头，可选在悬崖边回头 */
class Walker extends Enemy {
  constructor(x, y, w, h, speed) { super(x, y, w, h); this.speed = speed; this.ledgeTurn = false; }
  walk(g) {
    this.vx = this.dir * this.speed;
    this.vy = Math.min(this.vy + 0.35, 7);
    moveAndCollide(g, this);
    if (this.hitWall) this.dir = -this.hitWall;
    if (this.ledgeTurn && this.grounded) {
      const lvl = g.level, ahead = Math.floor((this.cx + this.dir * (this.w / 2 + 2)) / 16), below = Math.floor((this.bot + 2) / 16);
      if (!lvl.solid(ahead, below) && !lvl.oneWay(ahead, below)) this.dir = -this.dir;
    }
  }
}

// ---------------------------------------------------------------------
//  梅栗宝 Sourbud
// ---------------------------------------------------------------------
class Sourbud extends Walker {
  constructor() { super(0, 0, 14, 12, 0.45); this.kindName = 'sourbud'; }
  ai(g) { this.walk(g); }
  stomped(g) { this.dead = true; this.dying = 'squash'; this.squashT = 30; AudioSys.sfx('stomp'); g.addScore(this.score, this.cx, this.top); g.parts.dust(this.cx, this.bot, 4); }
  draw(ctx, g) {
    const f = Art.anims.sourbud[(this.t >> 4) % 2];
    if (this.dying === 'squash') this.drawImg(ctx, g, Art.sprites.sourbud_squash);
    else this.drawImg(ctx, g, f, this.dying === 'flip' ? 0 : 0, this.dying === 'flip');
  }
}
EntKinds.sourbud = Sourbud;

// ---------------------------------------------------------------------
//  莓龟 Shelly / 龟壳 Shell
// ---------------------------------------------------------------------
class Shelly extends Walker {
  constructor() { super(0, 0, 14, 15, 0.55); this.kindName = 'shelly'; this.ledgeTurn = true; this.faceRight = true; this.score = 150; }
  ai(g) { this.walk(g); }
  stomped(g) {
    // 缩进壳里
    this.dead = true; this.dying = 'gone';
    const s = new Shell(this.cx - 7, this.bot - 10); g.level.add(s);
    AudioSys.sfx('stomp'); g.addScore(this.score, this.cx, this.top);
  }
  draw(ctx, g) { this.drawImg(ctx, g, Art.anims.shelly[(this.t >> 4) % 2], 0, this.dying === 'flip'); }
}
EntKinds.shelly = Shelly;

class Shell extends Enemy {
  constructor(x, y) {
    super(x, y, 14, 10); this.kindName = 'shell'; this.moving = false; this.speed = 4.2;
    this.wakeT = 420; this.kickGrace = 0; this.score = 200; this.spin = 0; this.combo = 0; this.stompable = true;
  }
  ai(g) {
    const lvl = g.level;
    if (this.kickGrace > 0) this.kickGrace--;
    if (this.moving) {
      this.spin += 0.5;
      this.vx = this.dir * this.speed; this.vy = Math.min(this.vy + 0.35, 7);
      moveAndCollide(g, this);
      if (this.hitWall) {
        this.dir = -this.hitWall; g.shake(0.08); g.parts.dust(this.cx + this.hitWall * 7, this.cy, 3);
        // 撞碎旁边的砖块，否则"哐"一声
        const tx = Math.floor((this.cx + this.hitWall * 9) / 16);
        let broke = false;
        for (let ty = Math.floor(this.y / 16); ty <= Math.floor((this.bot - 0.01) / 16); ty++) {
          const tt = lvl.tile(tx, ty);
          if (tt === T.BRICK || tt === T.CRACKED) { lvl.setTile(tx, ty, T.EMPTY); g.parts.brickBurst(tx * 16 + 8, ty * 16 + 8, THEMES[lvl.theme].brick.face, 6); g.addScore(50); broke = true; }
        }
        AudioSys.sfx(broke ? 'break' : 'bump');
      }
      for (const e of lvl.entities) {
        if (e === this || !e.isEnemy || e.dead || e.noShell) continue;
        if (e.overlaps(this)) { e.burned(g); this.combo++; g.addScore(STOMP_SCORES[Math.min(this.combo, 7)], e.cx, e.top); g.hitstop(2); AudioSys.sfx('kick'); }
      }
    } else {
      this.vx = U.approach(this.vx, 0, 0.3); this.vy = Math.min(this.vy + 0.35, 7);
      moveAndCollide(g, this);
      if (--this.wakeT <= 0) { // 伸出腿变回莓龟
        this.dead = true; this.dying = 'gone';
        const s = new Shelly(); s.x = this.cx - 7; s.y = this.bot - 15; s.active = true; s.dir = -1; lvl.add(s);
        AudioSys.sfx('shell_wake');
      }
    }
  }
  kick(g, dir) {
    this.moving = true; this.dir = dir; this.kickGrace = 14; this.wakeT = 420;
    AudioSys.sfx('kick'); g.hitstop(2); g.shake(0.1);
  }
  stomped(g) {
    if (this.moving) { this.moving = false; this.wakeT = 300; AudioSys.sfx('stomp'); }
    else { this.kick(g, g.player.cx < this.cx ? 1 : -1); }
    g.addScore(100, this.cx, this.top);
  }
  poundHit(g) { this.moving = false; this.wakeT = 200; AudioSys.sfx('stomp'); }
  onShock(g) { if (!this.moving) this.kick(g, this.cx < g.player.cx ? 1 : -1); }
  draw(ctx, g) {
    const f = this.moving ? Art.anims.shell[(this.spin | 0) % 2] : Art.anims.shell[0];
    this.drawImg(ctx, g, f, 0, this.dying === 'flip');
  }
}
EntKinds.shell = Shell;

// ---------------------------------------------------------------------
//  刺刺莓 Bramble：不能踩
// ---------------------------------------------------------------------
class Bramble extends Walker {
  constructor() { super(0, 0, 14, 12, 0.35); this.spiky = true; this.ledgeTurn = true; this.kindName = 'bramble'; this.score = 200; }
  ai(g) { this.walk(g); }
  draw(ctx, g) { this.drawImg(ctx, g, Art.anims.bramble[(this.t >> 4) % 2], 0, this.dying === 'flip'); }
}
EntKinds.bramble = Bramble;

// ---------------------------------------------------------------------
//  醋蝠 Zipbat：倒挂 → 俯冲
// ---------------------------------------------------------------------
class Zipbat extends Enemy {
  constructor() { super(0, 0, 12, 9); this.anchor = 'top'; this.noTiles = true; this.kindName = 'zipbat'; this.mode = 'hang'; this.score = 150; }
  ai(g) {
    const p = g.player;
    if (this.mode === 'hang') {
      this.vx = 0; this.vy = Math.sin(this.t * 0.08) * 0.1;
      if (Math.abs(p.cx - this.cx) < 140 && p.cy > this.cy - 20 && p.cy < this.cy + 150 && p.state === 'normal') {
        this.mode = 'chase'; this.chaseT = 0; AudioSys.sfx('screech');
      }
    } else if (this.mode === 'chase') {
      const dx = p.cx - this.cx, dy = p.cy + 4 - this.cy, d = Math.hypot(dx, dy) || 1;
      this.vx = U.clamp(this.vx + dx / d * 0.06, -1.5, 1.5); this.vy = U.clamp(this.vy + dy / d * 0.06, -1.3, 1.3);
      this.dir = this.vx > 0 ? 1 : -1;
      if (++this.chaseT > 260) this.mode = 'return';
    } else {
      const dx = this.spawnX - this.x, dy = this.spawnY - this.y, d = Math.hypot(dx, dy);
      if (d < 2) { this.mode = 'hang'; this.vx = this.vy = 0; }
      else { this.vx = dx / d * 0.9; this.vy = dy / d * 0.9; }
      if (Math.abs(p.cx - this.cx) < 60 && p.cy > this.cy) this.mode = 'chase', this.chaseT = 0;
    }
    this.x += this.vx; this.y += this.vy;
  }
  draw(ctx, g) { this.drawImg(ctx, g, Art.anims.zipbat[(this.t >> 3) % 2], 0, this.dying === 'flip'); }
}
EntKinds.zipbat = Zipbat;

// ---------------------------------------------------------------------
//  跳跳果冻 Gummy
// ---------------------------------------------------------------------
class Gummy extends Enemy {
  constructor() { super(0, 0, 14, 10); this.kindName = 'gummy'; this.hopT = 50 + (Math.random() * 60 | 0); this.score = 150; }
  ai(g) {
    const p = g.player;
    if (this.grounded) {
      this.vx = U.approach(this.vx, 0, 0.2);
      if (--this.hopT <= 0) {
        this.vy = -4.6; this.dir = p && Math.abs(p.cx - this.cx) < 200 ? (p.cx > this.cx ? 1 : -1) : -this.dir;
        this.vx = this.dir * 1.05; this.hopT = 90 + (Math.random() * 70 | 0); AudioSys.sfx('boing', 0.3);
      }
    }
    this.vy = Math.min(this.vy + 0.25, 7);
    moveAndCollide(g, this);
    if (this.hitWall) this.dir = -this.hitWall, this.vx = 0;
  }
  draw(ctx, g) {
    const stretch = !this.grounded && this.dying !== 'squash';
    const img = stretch ? Art.anims.gummy[1] : Art.anims.gummy[0];
    this.drawImg(ctx, g, this.dying === 'squash' ? Art.anims.gummy[0] : img, 0, this.dying === 'flip');
  }
}
EntKinds.gummy = Gummy;

// ---------------------------------------------------------------------
//  小怨灵 Wisp：你背对它时它才敢靠近
// ---------------------------------------------------------------------
class Wisp extends Enemy {
  constructor() { super(0, 0, 14, 13); this.anchor = 'center'; this.noTiles = true; this.stompable = false; this.kindName = 'wisp'; this.alpha = 1; this.score = 300; }
  ai(g) {
    const p = g.player, dx = p.cx - this.cx, dy = p.cy - this.cy, d = Math.hypot(dx, dy) || 1;
    const seen = p.state === 'normal' && ((p.dir > 0) === (dx < 0)) && Math.abs(dx) < 220;
    this.seen = seen;
    // 离窝太远就先飘回去：怨灵只守着自己那一小段路，不会追着玩家跑完整关
    const hx = this.spawnX - this.x, hy = this.spawnY - this.y, hd = Math.hypot(hx, hy) || 1;
    if (hd > 112) {
      this.vx = hx / hd * 0.8; this.vy = hy / hd * 0.8;
      this.alpha = U.approach(this.alpha, 1, 0.05);
    } else if (seen) {
      this.vx = U.approach(this.vx, 0, 0.06); this.vy = U.approach(this.vy, 0, 0.06);
      this.alpha = U.approach(this.alpha, 0.3, 0.05);
    } else {
      const sp = 0.7;
      this.vx = U.clamp(this.vx + dx / d * 0.035, -sp, sp); this.vy = U.clamp(this.vy + dy / d * 0.035 + Math.sin(this.t * 0.1) * 0.03, -sp, sp);
      this.alpha = U.approach(this.alpha, 1, 0.05);
    }
    this.dir = dx > 0 ? 1 : -1;
    this.harmless = seen;
    this.x += this.vx; this.y += this.vy;
  }
  draw(ctx, g) { ctx.globalAlpha = this.alpha; this.drawImg(ctx, g, Art.anims.wisp[(this.t >> 4) % 2]); ctx.globalAlpha = 1; }
}
EntKinds.wisp = Wisp;

// ---------------------------------------------------------------------
//  芥末食人花 Wasabi：从水管里一伸一缩
// ---------------------------------------------------------------------
class Wasabi extends Enemy {
  constructor() { super(0, 0, 12, 36); this.anchor = 'pipe'; this.spiky = true; this.stompable = false; this.noTiles = true; this.kindName = 'wasabi'; this.phase = 'hidden'; this.pt = 40 + (Math.random() * 60 | 0); this.rise = 0; this.score = 200; }
  ai(g) {
    const p = g.player, near = Math.abs(p.cx - this.cx) < 34 && Math.abs(p.bot - this.baseY) < 40;
    this.pt--;
    if (this.phase === 'hidden') {
      if (this.pt <= 0 && !near) { this.phase = 'rising'; this.pt = 30; AudioSys.sfx('plant', 0.25); }
    } else if (this.phase === 'rising') {
      this.rise = Math.min(28, this.rise + 1);
      if (this.pt <= 0) { this.phase = 'out'; this.pt = 90; }
    } else if (this.phase === 'out') {
      if (this.pt <= 0 || p.big && near) { this.phase = 'sinking'; this.pt = 30; }
    } else {
      this.rise = Math.max(0, this.rise - 1);
      if (this.pt <= 0) { this.phase = 'hidden'; this.pt = 90 + (Math.random() * 80 | 0); }
    }
    this.y = this.baseY - this.rise;
    this.harmless = this.phase === 'hidden' || this.rise < 12;
  }
  draw(ctx, g) {
    // 管口以下的部分被管子遮住：用裁剪
    const cam = g.cam, img = Art.anims.wasabi[this.phase === 'out' && (this.t >> 4) % 2 ? 1 : 0];
    ctx.save();
    ctx.beginPath(); ctx.rect(this.cx - 14 - cam.rx, this.baseY - 14 - cam.ry - 40, 28, 40 + 1); ctx.clip();
    this.drawImg(ctx, g, img);
    ctx.restore();
  }
}
EntKinds.wasabi = Wasabi;

// ---------------------------------------------------------------------
//  炮台 Cannon / 炮弹梅 Bullet
// ---------------------------------------------------------------------
class Cannon extends Enemy {
  constructor() { super(0, 0, 16, 14); this.noTiles = true; this.stompable = false; this.harmless = true; this.isPlatform = true; this.solidTop = true; this.kindName = 'cannon'; this.cd = 80; this.recoil = 0; this.score = 200; this.dxF = 0; this.dyF = 0; }
  ai(g) {
    const p = g.player, dx = (p.cx - this.cx) * this.dir;
    if (this.recoil > 0) this.recoil--;
    if (--this.cd <= 0 && dx > 10 && dx < 320 && Math.abs(p.cy - (this.top + 4)) < 50 && p.state === 'normal') {
      g.level.add(new Bullet(this.cx + this.dir * 10, this.top + 3, this.dir));
      this.cd = 200; this.recoil = 8; AudioSys.sfx('cannon'); g.parts.poof(this.cx + this.dir * 10, this.top + 6, '#d8d8e8', 6, 3);
    }
  }
  onPound(g) { this.burned(g); }
  draw(ctx, g) {
    const img = Art.sprites.cannon;
    const cam = g.cam, x = Math.round(this.cx - img.width / 2 - this.dir * this.recoil * 0.8 - cam.rx), y = Math.round(this.bot - img.height + 1 - cam.ry);
    if (this.dir > 0) { ctx.save(); ctx.translate(x + img.width, y); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0); ctx.restore(); }
    else ctx.drawImage(img, x, y);
  }
}
EntKinds.cannon = Cannon;

class Bullet extends Enemy {
  constructor(x, y, dir) { super(x, y, 14, 9); this.dir = dir; this.noTiles = true; this.kindName = 'bullet'; this.score = 200; }
  ai(g) {
    this.x += this.dir * 2.3;
    if (this.t % 2 === 0) g.parts.spawn({ x: this.cx - this.dir * 8, y: this.cy + U.rand(-2, 2), vx: -this.dir * 0.3, life: 14, size: 2, shrink: true, color: '#c8c0d8', alpha: 0.7 });
    const lvl = g.level, tx = Math.floor((this.cx + this.dir * 8) / 16), ty = Math.floor(this.cy / 16);
    if (lvl.solid(tx, ty)) this.poof(g);
    if (this.t > 420) this.dead = true, this.dying = 'gone';
  }
  poof(g) { if (this.dead) return; this.dead = true; this.dying = 'gone'; g.parts.poof(this.cx, this.cy, '#ffffff', 8, 2); AudioSys.sfx('bump'); }
  burned(g) { this.poof(g); g.addScore(this.score, this.cx, this.top); }
  draw(ctx, g) { this.drawImg(ctx, g, Art.anims.bullet[0], 0, this.dying === 'flip'); }
}
EntKinds.bullet = Bullet;

// ---------------------------------------------------------------------
//  酸鱼 Sourfish：从水里跃起
// ---------------------------------------------------------------------
class Sourfish extends Enemy {
  constructor() { super(0, 0, 14, 8); this.anchor = 'center'; this.noTiles = true; this.kindName = 'sourfish'; this.state = 'wait'; this.timer = 60 + (Math.random() * 120 | 0); this.dir = -1; this.score = 150; this.faceRight = false; }
  ai(g) {
    if (this.state === 'wait') {
      if (--this.timer <= 0) {
        this.state = 'jump'; this.vy = -6.4; this.dir = g.player && Math.abs(g.player.cx - this.cx) < 160 ? (g.player.cx > this.cx ? 1 : -1) : this.dir;
        this.vx = this.dir * 0.9; g.parts.splash(this.cx, this.spawnY - 3, THEMES[g.level.theme].water.foam, 10); AudioSys.sfx('splash', 0.6);
      }
      this.y = this.spawnY; this.harmless = true;
    } else {
      this.harmless = false;
      this.vy += 0.22; this.x += this.vx; this.y += this.vy;
      if (this.vy > 0 && this.y > this.spawnY + 2) { this.state = 'wait'; this.timer = 130 + (Math.random() * 100 | 0); g.parts.splash(this.cx, this.spawnY - 3, THEMES[g.level.theme].water.foam, 10); }
    }
  }
  draw(ctx, g) {
    if (this.state === 'wait' && (this.t >> 3) % 2) return;
    const img = Art.sprites.sourfish;
    const cam = g.cam, x = Math.round(this.cx - img.width / 2 - cam.rx), y = Math.round(this.cy - img.height / 2 - cam.ry);
    const tilt = this.state === 'jump' ? U.clamp(this.vy * 0.1, -0.5, 0.5) * this.dir : 0;
    ctx.save(); ctx.translate(x + img.width / 2, y + img.height / 2); ctx.rotate(tilt); if (this.dir > 0) ctx.scale(-1, 1);
    ctx.drawImage(img, -img.width / 2, -img.height / 2); ctx.restore();
  }
}
EntKinds.sourfish = Sourfish;

// ---------------------------------------------------------------------
//  酸鲤 AcidCarp：浮在酸水面上吐泡泡。碰不得（一身酸），烧不死也踩不死——受了惊就潜进水里，
//  过一会儿再浮上来。但一发冰冻弹能把它冻成一块浮冰：踩着浮冰，就能在酸水潭中间落脚
// ---------------------------------------------------------------------
class AcidCarp extends Enemy {
  // 判定盒比看得见的鱼身高（整格水那么高）：贴着水面打水漂的冰冻弹才稳稳能碰到它
  constructor() { super(0, 0, 20, 16); this.anchor = 'center'; this.noTiles = true; this.kindName = 'acidcarp'; this.score = 150; this.baseY = 0; this.diveT = 0; this.dir = -1; }
  ai(g) {
    if (!this.baseY) this.baseY = this.y;
    if (this.diveT > 0) {           // 潜在水底：挪到关卡外面，子弹和玩家都碰不到它
      this.y = this.baseY + 400;
      if (--this.diveT <= 0) { this.y = this.baseY; g.parts.splash(this.cx, this.cy, THEMES.swamp.water.foam, 10); }
      return;
    }
    this.y = this.baseY + Math.sin(this.t * 0.06) * 1.5;
    if (this.t % 42 === 0) g.parts.spawn({ x: this.cx + U.rand(-4, 4), y: this.top, type: 'sprite', sprite: Art.sprites.bubble, vy: -0.5, vx: U.rand(-0.2, 0.2), life: 36 });
  }
  dive(g) { if (this.diveT > 0) return; this.diveT = 300; g.parts.splash(this.cx, this.cy, THEMES.swamp.water.foam, 14); AudioSys.sfx('splash', 0.7); }
  stomped(g) { this.dive(g); }      // 踩上去只是把它吓潜水，不会死：踩死的话这片酸水就没处借力了
  poundHit(g) { this.dive(g); }
  burned(g) { this.dive(g); }
  draw(ctx, g) {
    if (this.diveT > 0) return;
    // 浮在酸水面上：精灵第 6 行的上沿对齐水面（判定盒顶边）——背鳍、鱼背和眼睛露在水面之上，颜色是实的；
    // 下半截泡在酸里，被液体覆盖层染绿。整条都泡在水下的话，就只剩一团看不清的深色影子
    const img = Art.sprites.acidcarp, cam = g.cam;
    ctx.drawImage(img, Math.round(this.cx - img.width / 2 - cam.rx), Math.round(this.top - 7 - cam.ry));
  }
  /** 水面上的涟漪：一圈圈往外散，告诉玩家"这是活的"。要画在液体覆盖层之后，不然会被酸液染得看不见 */
  drawFloat(ctx, g) {
    if (this.diveT > 0) return;
    const cam = g.cam, sy = Math.round(this.baseY - 8 - cam.ry), k = (this.t % 46) / 46;      // 锚点在水面那一格正中：baseY − 8 就是水面
    const d = 15 + k * 10;
    ctx.globalAlpha = 0.75 * (1 - k); ctx.fillStyle = THEMES[g.level.theme].water.foam;
    ctx.fillRect(Math.round(this.cx - d - cam.rx), sy, 2, 1); ctx.fillRect(Math.round(this.cx + d - 1 - cam.rx), sy, 2, 1);
    ctx.globalAlpha = 1;
  }
}
EntKinds.acidcarp = AcidCarp;

// ---------------------------------------------------------------------
//  火轮 Firebar：绕中心旋转的火焰链
// ---------------------------------------------------------------------
class Firebar extends Enemy {
  constructor() { super(0, 0, 16, 16); this.anchor = 'center'; this.noTiles = true; this.stompable = false; this.kindName = 'firebar'; this.angle = Math.random() * TAU; this.spin = Math.random() < 0.5 ? 0.035 : -0.035; this.n = 6; }
  ai(g) {
    this.angle += this.spin;
    const p = g.player;
    for (let i = 0; i < this.n; i++) {
      const r = 11 + i * 8, x = this.cx + Math.cos(this.angle) * r, y = this.cy + Math.sin(this.angle) * r;
      if (!p.dead && p.state === 'normal' && p.x < x + 3 && p.x + p.w > x - 3 && p.y < y + 3 && p.y + p.h > y - 3) p.hurt(g, x);
    }
  }
  // 伤害在 ai 里单独判定（harmless = true 只是不走通用碰撞）
  get ghost() { return Game.level.theme === 'swamp'; }                     // 沼泽里是鬼火链
  draw(ctx, g) {
    const cam = g.cam, img = this.ghost ? Art.sprites.emberGhost : Art.sprites.ember;
    for (let i = 0; i < this.n; i++) {
      const r = 11 + i * 8, x = Math.round(this.cx + Math.cos(this.angle) * r), y = Math.round(this.cy + Math.sin(this.angle) * r);
      ctx.drawImage(img, x - 4 - cam.rx, y - 4 - cam.ry);
      if (this.t % 3 === i % 3) g.parts.spawn({ x, y, vy: -0.3, life: 10, size: 2, color: this.ghost ? '#7ff0d8' : '#ffb03a', add: true, shrink: true });
    }
  }
}
EntKinds.firebar = Firebar;

// ---------------------------------------------------------------------
//  喷火口 FireJet：先冒火星预警，再喷出火柱
// ---------------------------------------------------------------------
class FireJet extends Enemy {
  constructor() { super(0, 0, 10, 8); this.noTiles = true; this.stompable = false; this.kindName = 'firejet'; this.cycle = (Math.random() * 180) | 0; this.h = 8; }
  get gas() { return Game.level.theme === 'swamp'; }                       // 沼泽里喷的是毒气
  ai(g) {
    const c = this.cycle = (this.cycle + 1) % 200, p = g.player, gas = this.gas;
    this.phase = c < 110 ? 'idle' : c < 140 ? 'warn' : c < 180 ? 'fire' : 'idle';
    if (this.phase === 'warn' && this.t % 4 === 0) g.parts.spawn({ x: this.cx + U.rand(-3, 3), y: this.bot, vy: U.rand(-1.5, -0.8), g: 0.08, life: 16, size: 2, color: gas ? '#c8ff7a' : '#ffb03a', shrink: true, add: true });
    if (this.phase === 'fire') {
      if (c === 140) AudioSys.sfx('jet');
      const H = 50;
      if (p.state === 'normal' && p.x < this.x + 8 && p.x + p.w > this.x - 8 && p.y < this.bot && p.y + p.h > this.bot - H) p.hurt(g, this.cx);
      if (this.t % 2 === 0) g.parts.spawn({ x: this.cx + U.rand(-4, 4), y: this.bot - U.rand(0, 10), vy: U.rand(-3, -1.6), life: 16, size: U.rand(2, 4), color: gas ? (U.chance(0.5) ? '#4fa82a' : '#a8e84a') : (U.chance(0.5) ? '#ff6a2f' : '#ffb03a'), shrink: true, add: true });
    }
  }
  // 伤害在 ai 里单独判定
  draw(ctx, g) {
    const cam = g.cam;
    ctx.fillStyle = '#3a3048'; ctx.fillRect(Math.round(this.cx - 5 - cam.rx), Math.round(this.bot - 4 - cam.ry), 10, 4);
    ctx.fillStyle = '#8a80a0'; ctx.fillRect(Math.round(this.cx - 5 - cam.rx), Math.round(this.bot - 4 - cam.ry), 10, 1);
  }
}
EntKinds.firejet = FireJet;

// ---------------------------------------------------------------------
//  落石 Stalactite：玩家从下方经过时抖动后坠落
// ---------------------------------------------------------------------
class Stalactite extends Enemy {
  constructor() { super(0, 0, 8, 14); this.anchor = 'top'; this.noTiles = true; this.stompable = false; this.kindName = 'stalactite'; this.state = 'hang'; this.shakeT = 0; this.score = 50; }
  ai(g) {
    const p = g.player;
    if (this.state === 'hang') {
      if (Math.abs(p.cx - this.cx) < 14 && p.cy > this.cy && p.state === 'normal') { this.state = 'shake'; this.shakeT = 26; }
    } else if (this.state === 'shake') {
      this.harmless = true;
      if (--this.shakeT <= 0) { this.state = 'fall'; this.harmless = false; AudioSys.sfx('rumble', 0.4); }
    } else {
      this.vy = Math.min(this.vy + 0.4, 8); this.y += this.vy;
      if (p.state === 'normal' && p.overlaps(this)) p.hurt(g, this.cx);
      // 砸中下面的敌人：把敌人引进落石下面，也是一种打法
      for (const e of g.level.entities) {
        if (e !== this && e.isEnemy && !e.dead && !e.noShell && e.active && e.kindName !== 'switch' && e.kindName !== 'stalactite' && e.overlaps(this)) { e.flipDie(g, true); g.addScore(e.score, e.cx, e.top); g.parts.poof(e.cx, e.cy, '#ffffff', 5, 2); }
      }
      const lvl = g.level, ty = Math.floor((this.bot) / 16), tx = Math.floor(this.cx / 16);
      if (lvl.solid(tx, ty) || this.y > lvl.h * 16) { this.shatter(g); }
    }
  }
  get icy() { return Game.level.theme === 'frost'; }                       // 霜雪峰里是冰棱
  shatter(g) { this.dead = true; this.dying = 'gone'; g.parts.brickBurst(this.cx, this.bot - 2, this.icy ? '#b8e0f8' : '#8a7aa8', 6); AudioSys.sfx('break', 0.5); }
  burned(g) { this.shatter(g); g.addScore(this.score, this.cx, this.top); }
  draw(ctx, g) {
    const img = this.icy ? Art.sprites.icicle : Art.sprites.stalactite, cam = g.cam;
    const sx = this.state === 'shake' ? Math.round(Math.sin(this.t * 1.5) * 1.5) : 0;
    ctx.drawImage(img, Math.round(this.cx - img.width / 2 + sx - cam.rx), Math.round(this.y - cam.ry));
  }
}
EntKinds.stalactite = Stalactite;
