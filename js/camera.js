// =====================================================================
//  camera.js — 带前瞻、平滑、震屏、变焦的跟随相机
// =====================================================================
'use strict';

class Camera {
  constructor(level) {
    this.level = level;
    this.x = 0; this.y = 0;
    this.look = 0;              // 水平前瞻量
    this.trauma = 0;            // 震屏强度（平方衰减）
    this.sx = 0; this.sy = 0;
    this.zoom = 1; this.zoomV = 0;   // 变焦冲击（弹簧回弹）
    this.lock = null;           // 锁定区域 {x, y, w, h}（Boss 战）
    this.maxX = Math.max(0, level.w * 16 - VW);
    this.maxY = Math.max(0, level.h * 16 - VH);
  }
  /** 立刻把镜头对准某点 */
  snapTo(px, py) {
    this.x = U.clamp(px - VW / 2, 0, this.maxX);
    this.y = U.clamp(py - VH * 0.56, 0, this.maxY);
    this.look = 0;
    if (this.lock) this.clampLock();
  }
  shake(amount) { this.trauma = Math.min(1, this.trauma + amount); }
  punch(amount) { this.zoomV += amount; }

  update(g) {
    const p = g.player, dt = 1;
    if (p) {
      // 水平：朝移动方向前瞻，静止时缓慢回中
      const wantLook = p.vx * 13 + (p.grounded ? 0 : p.dir * 6);
      this.look = U.approach(this.look, wantLook, Math.abs(wantLook - this.look) * 0.06 + 0.05);
      const tx = p.x + p.w / 2 + this.look - VW / 2;
      const ty = p.y + p.h / 2 - VH * 0.57;
      const frozen = p.state === 'dead';
      const kx = frozen ? 0 : 1 - Math.pow(0.0005, dt / 60 * 6.5);
      const ky = frozen ? 0 : 1 - Math.pow(0.002, dt / 60 * 5);
      this.x += (tx - this.x) * kx;
      this.y += (ty - this.y) * (p.grounded || p.state === 'climb' ? ky * 1.6 : ky);
    }
    this.x = U.clamp(this.x, 0, this.maxX);
    this.y = U.clamp(this.y, 0, this.maxY);
    if (this.lock) this.clampLock();
    // 震屏
    this.trauma = Math.max(0, this.trauma - 0.028);
    const sh = this.trauma * this.trauma;
    this.sx = (Math.random() * 2 - 1) * sh * 7;
    this.sy = (Math.random() * 2 - 1) * sh * 5;
    // 变焦弹簧
    this.zoomV += (1 - this.zoom) * 0.12;
    this.zoomV *= 0.82;
    this.zoom += this.zoomV;
  }
  clampLock() {
    const l = this.lock;
    if (l.w >= VW) this.x = U.clamp(this.x, l.x, l.x + l.w - VW); else this.x = l.x + (l.w - VW) / 2;
    if (l.h >= VH) this.y = U.clamp(this.y, l.y, l.y + l.h - VH); else this.y = l.y + (l.h - VH) / 2;
  }
  get rx() { return Math.round(this.x + this.sx); }
  get ry() { return Math.round(this.y + this.sy); }
}
