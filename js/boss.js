// =====================================================================
//  boss.js — 酸梅大王
//  三阶段：① 蹦跳 + 跃起震地（冲击波 + 落石）
//          ② 吐酸梅团、召唤梅栗宝
//          ③ 蓄力冲撞，撞墙后自己会眩晕
// =====================================================================
'use strict';

/** 冲击波：贴着地面向两边跑，必须跳过去躲 */
class Shockwave extends Enemy {
  constructor(x, y, dir) { super(x, y, 12, 12); this.dir = dir; this.vx = dir * 2.7; this.noTiles = true; this.stompable = false; this.kindName = 'shockwave'; this.life = 80; this.harmless = false; this.noFire = true; this.noShell = true; this.noIce = true; this.score = 0; }
  ai(g) {
    this.x += this.vx;
    const lvl = g.level, tx = Math.floor((this.cx + this.dir * 8) / 16), ty = Math.floor((this.bot - 4) / 16);
    if (lvl.solid(tx, ty) || --this.life <= 0) { this.dead = true; this.dying = 'gone'; return; }
    if (this.t % 2 === 0) g.parts.spawn({ x: this.cx + U.rand(-4, 4), y: this.bot, vx: -this.dir * U.rand(0.2, 1), vy: U.rand(-2.2, -0.6), g: 0.2, life: 18, size: U.rand(1.5, 3), color: U.chance(0.5) ? '#d8c8a8' : '#a89078', shrink: true });
  }
  draw(ctx, g) {
    const cam = g.cam, x = Math.round(this.cx - cam.rx), y = Math.round(this.bot - cam.ry), k = 1 - this.t / 80;
    ctx.fillStyle = '#c8386e'; ctx.fillRect(x - 6, y - 5, 12, 5); ctx.fillRect(x - 4, y - 8, 8, 3); ctx.fillRect(x - 2, y - 10, 4, 2);
    ctx.fillStyle = '#ff7fa8'; ctx.fillRect(x - 4, y - 8, 3, 2); ctx.fillRect(x - 2, y - 10, 2, 1);
  }
}
/** 酸梅团：抛物线飞出，落地就溅开 */
class SourBlob extends Enemy {
  constructor(x, y, vx, vy) { super(x, y, 10, 10); this.vx = vx; this.vy = vy; this.noTiles = true; this.stompable = false; this.kindName = 'blob'; this.noFire = true; this.noShell = true; this.noIce = false; this.score = 0; }
  ai(g) {
    this.vy = Math.min(this.vy + 0.22, 6); this.x += this.vx; this.y += this.vy;
    const lvl = g.level, tx = Math.floor(this.cx / 16), ty = Math.floor(this.bot / 16);
    if (lvl.solid(tx, ty) || this.y > lvl.h * 16) { this.dead = true; this.dying = 'gone'; g.parts.poof(this.cx, this.bot - 3, '#c8386e', 8, 2); AudioSys.sfx('bump', 0.4); }
  }
  draw(ctx, g) { const cam = g.cam, x = Math.round(this.cx - cam.rx), y = Math.round(this.cy - cam.ry); ctx.fillStyle = '#c8386e'; ctx.fillRect(x - 5, y - 4, 10, 9); ctx.fillRect(x - 3, y - 5, 6, 11); ctx.fillStyle = '#ff7fa8'; ctx.fillRect(x - 3, y - 3, 3, 2); ctx.fillStyle = '#8e2250'; ctx.fillRect(x - 4, y + 3, 8, 1); }
}

class Boss extends Enemy {
  constructor() {
    super(0, 0, 36, 40);
    this.anchor = 'bottom'; this.kindName = 'boss'; this.name = '酸梅大王';
    this.hp = 5; this.maxHp = 5; this.state = 'intro'; this.st = 0; this.active = false; this.activated = false;
    this.noShell = true; this.stun = 0; this.hops = 0; this.frozen = 0; this.anim = 'idle';
  }
  get phase() { return this.hp >= 4 ? 1 : this.hp >= 2 ? 2 : 3; }
  get harmless() { return ['intro', 'hurt', 'frozen', 'dizzy', 'dying', 'dead'].includes(this.state); }
  set harmless(v) {}

  ai(g) {
    const p = g.player, lvl = g.level;
    if (!this.activated) {
      // 玩家走进竞技场后开打
      if (Math.abs(p.cx - this.cx) < 190) {
        this.activated = true; this.state = 'intro'; this.st = 0;
        AudioSys.musicStop(); AudioSys.sfx('boss_roar'); AudioSys.music('boss'); g.shake(0.5);
        const l = g.level.def.meta.camLock; if (l) g.cam.lock = { x: l[0] * 16, y: l[1] * 16, w: l[2] * 16, h: l[3] * 16 };
        if (g.level.def.meta.bossGate) g.level.dropGate(g, g.level.def.meta.bossGate);   // 身后的闸门落下：来时路封死
      }
      return;
    }
    this.st++;
    if (this.state !== 'charge' || this.chargePhase !== 'dash') if (Math.abs(p.cx - this.cx) > 4 && !['slam', 'hurt', 'dizzy'].includes(this.state)) this.dir = p.cx > this.cx ? 1 : -1;
    if (this.stun > 0) this.stun--;
    const S = this.state;
    this.anim = 'idle';
    switch (S) {
      case 'intro':
        this.anim = 'laugh';
        if (this.st % 30 === 0) g.shake(0.2);
        if (this.st > 120) this.setIdle(g);
        break;
      case 'idle':
        if (this.st > (this.phase === 3 ? 34 : this.phase === 2 ? 46 : 60)) this.choose(g);
        break;
      case 'hop':
        this.anim = 'attack';
        this.vy = Math.min(this.vy + 0.35, 8); moveAndCollide(g, this);
        if (this.groundHit && this.st > 6) {
          g.shake(0.22); AudioSys.sfx('pound_land', 0.5); g.parts.dustRing(this.cx, this.bot, 8, '#d8c8a8', 2);
          if (--this.hops > 0) { this.vy = -5.2; this.vx = this.dir * 1.9; this.st = 0; }
          else { this.vx = 0; this.setIdle(g); }
        }
        break;
      case 'slam':
        if (this.chargePhase === 'wind') {
          this.anim = 'attack';
          if (this.st % 4 === 0) g.shake(0.06);
          if (this.st > 34) { this.chargePhase = 'air'; this.vy = -10.5; this.vx = U.clamp((p.cx - this.cx) / 34, -3.4, 3.4); AudioSys.sfx('pound_fall'); this.st = 0; }
        } else {
          this.vy = Math.min(this.vy + 0.3, 9); moveAndCollide(g, this);
          if (this.groundHit && this.st > 8) {
            g.shake(0.7); g.hitstop(5); AudioSys.sfx('pound_land'); AudioSys.sfx('boss_roar', 0.6); g.cam.punch(-0.05);
            lvl.add(new Shockwave(this.x - 10, this.bot - 12, -1)); lvl.add(new Shockwave(this.x + this.w - 2, this.bot - 12, 1));
            g.parts.dustRing(this.cx, this.bot, 18, '#d8c8a8', 4);
            // 天花板掉落石：挂在头顶第一层实心砖的下表面上（洞顶有好几层厚也得从最下面那层往下掉）
            for (let i = 0; i < 3; i++) { const sx = U.clamp(p.cx + (i - 1) * 46 + U.rand(-14, 14), 40, lvl.w * 16 - 40), sc = Math.floor(sx / 16); let ty = 0; while (ty < lvl.h - 1 && !lvl.solid(sc, ty)) ty++; while (ty < lvl.h - 2 && lvl.solid(sc, ty + 1)) ty++; if (ty < lvl.h - 4) { const st = new Stalactite(); st.x = sx - 4; st.y = ty * 16 + 16; st.state = 'fall'; st.harmless = false; st.active = true; lvl.add(st); } }
            this.vx = 0; this.setIdle(g);
          }
        }
        break;
      case 'spit':
        this.anim = 'attack';
        if (this.st === 18 || this.st === 32 || this.st === 46) {
          const i = (this.st - 18) / 14;
          lvl.add(new SourBlob(this.cx + this.dir * 20, this.top + 14, this.dir * (1.9 + i * 0.55), -(5.4 - i * 0.9)));
          AudioSys.sfx('fire', 0.7);
        }
        if (this.st > 70) this.setIdle(g);
        break;
      case 'summon':
        this.anim = 'laugh';
        if (this.st === 30) {
          for (const side of [-1, 1]) { const e = new Sourbud(); e.x = this.cx + side * 70; e.y = this.bot - 12; e.active = true; e.dir = -side; e.noShell = false; lvl.add(e); g.parts.poof(e.cx, e.cy, '#cfa6f0', 6, 2); }
          AudioSys.sfx('screech', 0.6);
        }
        if (this.st > 60) this.setIdle(g);
        break;
      case 'charge':
        if (this.chargePhase === 'wind') {
          this.anim = 'attack';
          if (this.st % 3 === 0) g.shake(0.08);
          if (this.st > 40) { this.chargePhase = 'dash'; this.st = 0; AudioSys.sfx('dash'); AudioSys.sfx('boss_roar', 0.5); }
        } else {
          this.anim = 'attack';
          this.vx = this.dir * 4.6; this.vy = Math.min(this.vy + 0.35, 8); moveAndCollide(g, this);
          if (this.t % 2 === 0) g.parts.dust(this.cx - this.dir * 16, this.bot, 1, -this.dir);
          if (this.hitWall) { g.shake(0.6); g.hitstop(4); AudioSys.sfx('pound_land'); g.parts.dustRing(this.cx + this.dir * 18, this.cy, 10, '#d8c8a8', 3); this.vx = 0; this.state = 'dizzy'; this.st = 0; }
          else if (this.st > 110) { this.vx = 0; this.setIdle(g); }
        }
        break;
      case 'hurt':
      case 'dizzy':
        this.anim = S === 'dizzy' ? 'dizzy' : 'hurt';
        this.vx = 0; this.vy = Math.min(this.vy + 0.35, 8); moveAndCollide(g, this);
        if (this.st > (S === 'dizzy' ? 90 : 70)) this.setIdle(g);
        break;
      case 'frozen':
        if (this.st > 130) { this.setIdle(g); AudioSys.sfx('thaw'); g.parts.sparkleBurst(this.cx, this.cy, 10, '#e0f4ff'); }
        break;
      case 'dying':
        this.anim = 'dizzy';
        this.vx = 0; this.vy = Math.min(this.vy + 0.35, 8); moveAndCollide(g, this);
        if (this.st % 6 === 0) { g.shake(0.12); g.parts.poof(this.cx + U.rand(-18, 18), this.cy + U.rand(-16, 16), U.chance(0.5) ? '#cfa6f0' : '#ffffff', 5, 2); }
        if (this.st === 1) { AudioSys.sfx('boss_defeat'); AudioSys.musicStop(); }
        if (this.st > 170) {
          this.state = 'dead'; this.dead = true; this.dying = 'gone';
          lvl.bossDefeated = true;
          g.shake(0.8); g.cam.punch(0.2); AudioSys.sfx('goal');
          for (let i = 0; i < 26; i++) g.parts.spawn({ type: 'sprite', sprite: Art.anims.peach_gold[i % 4], x: this.cx, y: this.cy, vx: U.rand(-3.5, 3.5), vy: U.rand(-7, -2), g: 0.25, life: 90, floor: this.bot - 6 });
          for (let i = 0; i < 30; i++) g.parts.sparkleBurst(this.cx + U.rand(-20, 20), this.cy + U.rand(-20, 20), 1, '#fff6c0', 2);
          g.addScore(5000, this.cx, this.top);
        }
        break;
      default: break;
    }
  }
  setIdle(g) { this.state = 'idle'; this.st = 0; }
  choose(g) {
    const r = Math.random, ph = this.phase;
    if (ph === 1) { if (r() < 0.65) { this.state = 'hop'; this.hops = 1 + (r() * 2 | 0); this.vy = -5.2; this.vx = this.dir * 1.9; } else { this.state = 'slam'; this.chargePhase = 'wind'; } }
    else if (ph === 2) { const k = r(); if (k < 0.3) { this.state = 'hop'; this.hops = 2; this.vy = -5.2; this.vx = this.dir * 1.9; } else if (k < 0.55) { this.state = 'slam'; this.chargePhase = 'wind'; } else if (k < 0.85) this.state = 'spit'; else this.state = 'summon'; }
    else { const k = r(); if (k < 0.42) { this.state = 'charge'; this.chargePhase = 'wind'; } else if (k < 0.7) { this.state = 'slam'; this.chargePhase = 'wind'; } else this.state = 'spit'; }
    this.st = 0;
    if (this.state === 'slam' || this.state === 'charge') AudioSys.sfx('rumble', 0.5);
  }
  damage(g, kind) {
    if (this.stun > 0 || ['intro', 'dying', 'dead'].includes(this.state)) return false;
    this.hp = Math.max(0, this.hp - 1); this.stun = 90;
    g.hitstop(8); g.shake(0.5); g.cam.punch(0.1); AudioSys.sfx('boss_hit');
    g.parts.sparkleBurst(this.cx, this.top + 10, 16, '#fff6c0'); g.parts.poof(this.cx, this.cy, '#cfa6f0', 10, 3);
    g.addScore(1000, this.cx, this.top);
    this.frozen = 0;
    if (this.hp <= 0) { this.state = 'dying'; this.st = 0; this.vx = 0; }
    else { this.state = 'hurt'; this.st = 0; this.vx = 0; if (kind === 'stomp') this.vy = 0; }
    return true;
  }
  touch(g) {
    const p = g.player;
    if (['intro', 'dying', 'dead'].includes(this.state)) return;
    const stomping = p.vy > 0.5 && p.prevBot <= this.top + 13;
    if (stomping) {
      if (this.damage(g, 'stomp')) { p.vy = -7.6; p.y = this.top - p.h; p.pounding = false; p.poundHover = 0; p.combo = 0; }
      else { p.stompBounce(g); p.y = this.top - p.h; }
    } else if (this.harmless) { /* 眩晕/冻结时无害 */ }
    else if (p.big || p.dashT > 0) { this.damage(g, 'dash'); p.vx = -p.dir * 2; }
    else p.hurt(g, this.cx);
  }
  stomped(g) {}
  burned(g) { this.damage(g, 'fire'); }
  poundHit(g) { this.damage(g, 'stomp'); }
  freeze(g) {
    if (this.stun > 0 || ['intro', 'dying', 'dead', 'hurt'].includes(this.state)) return;
    this.state = 'frozen'; this.st = 0; this.vx = 0; AudioSys.sfx('freeze');
    g.parts.sparkleBurst(this.cx, this.cy, 20, '#c8ecff'); g.hitstop(6);
  }
  draw(ctx, g) {
    const anim = Art.anims['boss_' + (this.activated ? this.anim : 'idle')];
    const img = anim[(this.t >> 4) % anim.length];
    const cam = g.cam, flash = this.stun > 60 && (this.t >> 1) % 2 === 0;
    const ox = (this.state === 'charge' && this.chargePhase === 'wind') || (this.state === 'slam' && this.chargePhase === 'wind') ? Math.round(Math.sin(this.t * 1.3) * 1.5) : 0;
    const x = Math.round(this.cx - img.width / 2 + ox - cam.rx), y = Math.round(this.bot - img.height + 1 - cam.ry);
    if (this.dir > 0) { ctx.save(); ctx.translate(x + img.width, y); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0); ctx.restore(); }
    else ctx.drawImage(img, x, y);
    if (flash) { ctx.globalAlpha = 0.55; ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(img, this.dir > 0 ? x : x, y); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    if (this.state === 'frozen') { ctx.globalAlpha = 0.6; ctx.drawImage(Art.sprites.icecube, x - 16, y - 14, img.width + 32, img.height + 28); ctx.globalAlpha = 1; }
    if (!this.activated) { const a = (Math.sin(g.time * 0.1) + 1) / 2; UI.shadow(ctx, '!', this.cx - cam.rx, this.top - 34 - cam.ry + a * 3, '#ff4f6e', { align: 'center', scale: 2 }); }
  }
}
EntKinds.boss = Boss;
