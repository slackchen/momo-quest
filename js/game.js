// =====================================================================
//  game.js — 游戏主控：固定步长循环、状态机、碰撞结算、渲染管线、存档
// =====================================================================
'use strict';

const STEP = 1000 / 60;
const SAVE_KEY = 'momo-quest-save-v1';

/** 转场：光圈收放 / 淡入淡出 */
const Trans = {
  phase: 0, t: 0, dur: 0, fn: null, kind: 'iris',
  go(fn, dur = 20, kind = 'iris') { if (this.phase) return; this.phase = 1; this.t = 0; this.dur = dur; this.fn = fn; this.kind = kind; },
  update() {
    if (!this.phase) return;
    if (++this.t >= this.dur) {
      if (this.phase === 1) { if (this.fn) this.fn(); this.fn = null; this.phase = 2; this.t = 0; }
      else this.phase = 0;
    }
  },
  draw(ctx, g) {
    if (!this.phase) return;
    const k = this.phase === 1 ? this.t / this.dur : 1 - this.t / this.dur;
    if (this.kind === 'fade') { ctx.fillStyle = `rgba(8,4,14,${k.toFixed(3)})`; ctx.fillRect(0, 0, VW, VH); return; }
    // 光圈：以主角为中心的像素圆
    const p = g.player && g.level && g.state === 'play' ? g.player : null;
    const cx = p ? U.clamp(p.cx - g.cam.rx, 60, VW - 60) : VW / 2, cy = p ? U.clamp(p.cy - g.cam.ry, 50, VH - 50) : VH / 2;
    const maxR = 300, r = Math.round((1 - k) * maxR), r2 = r * r;
    ctx.fillStyle = '#08040e';
    for (let y = 0; y < VH; y += 2) {
      let start = -1;
      for (let x = 0; x <= VW; x++) {
        const inside = (x - cx) ** 2 + (y - cy) ** 2 < r2;
        if (!inside && start < 0) start = x;
        else if (inside && start >= 0) { ctx.fillRect(start, y, x - start, 2); start = -1; }
      }
      if (start >= 0) ctx.fillRect(start, y, VW - start, 2);
    }
    if (r > 0 && r < maxR) { ctx.fillStyle = '#ffb7cf'; for (let a = 0; a < TAU; a += 0.035) ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 2, 2); }
  },
};

const Game = {
  canvas: null, ctx: null, scene: null, sctx: null,
  state: 'title', time: 0, playT: 0, acc: 0, last: 0,
  level: null, player: null, parts: null, cam: null, lights: [],
  in: Input,
  lives: 3, peaches: 0, score: 0, levelStartScore: 0, levelPeaches: 0,
  checkpoint: null, shardsGot: [false, false, false], shardsTotal: 3,
  mainId: null, parentLevel: null, parentCam: 0,
  hitstopT: 0, signText: null, signT: 0, cardT: 0, pendingClear: false,
  save: null, demo: null, testMode: false, boss: null,

  // ================================================================
  //  启动
  // ================================================================
  boot() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.scene = newCanvas(VW, VH); this.sctx = ctxOf(this.scene);
    Art.init();
    Screens.init();
    this.loadSave();
    this.parts = new Particles();
    addEventListener('resize', () => this.fit());
    this.fit();
    Input.onInput = () => AudioSys.unlock();
    this.bindTouch();
    // 调试 / 自动化入口：?level=1-1 直接进入关卡，?mute 静音
    const q = new URLSearchParams(location.search);
    if (q.has('mute')) { this.noAudio = true; AudioSys.sfx = () => {}; AudioSys.music = () => {}; }
    if (q.get('level')) { const id = q.get('level'); this.lives = 9; this.startLevel(id); if (q.get('x')) { this.player.x = +q.get('x') * 16; this.player.y = (+q.get('y') || 10) * 16; this.cam.snapTo(this.player.cx, this.player.cy); this.cardT = 0; } }
    else if (q.get('screen')) { this.state = q.get('screen'); if (this.state === 'map') this.goMap(); }
    if (q.has('auto') && q.get('level')) this.demo = new Demo(q.get('demo') || 'idle');
    this.last = performance.now();
    // 测试模式：不启动实时循环，由自动化脚本逐帧推进（结果可复现）
    this.testMode = q.has('test');
    if (this.testMode) this.in = ScriptInput.inst;
    if (!this.testMode) requestAnimationFrame(t => this.frame(t));
    // 测试模式：只重绘不推进。（求解器工作时会关掉它：重绘会消耗随机数，破坏模拟的可复现性）
    else requestAnimationFrame(function repaint() { Game.render(); if (!Game.noRepaint) requestAnimationFrame(repaint); });
    this.render();
    window.__ready = true;
  },

  /** 画布按设备像素整数倍缩放并居中 */
  fit() {
    const dpr = window.devicePixelRatio || 1;
    const dw = Math.floor(innerWidth * dpr), dh = Math.floor(innerHeight * dpr);
    let s = Math.min(dw / VW, dh / VH);
    s = s >= 2 ? Math.floor(s) : Math.max(1, s);          // 大窗口用整数倍，小窗口允许分数倍
    this.canvas.width = Math.round(VW * s); this.canvas.height = Math.round(VH * s);
    this.canvas.style.width = (VW * s / dpr) + 'px'; this.canvas.style.height = (VH * s / dpr) + 'px';
    this.scale = s;
    if (this.scene) this.render();          // 改尺寸会清空画布，立刻补画一帧
  },

  bindTouch() {
    const root = document.getElementById('touch');
    if (!root) return;
    root.querySelectorAll('button').forEach(b => {
      const act = b.dataset.act;
      if (act === 'fullscreen') return;   // 全屏单独绑定：要在事件回调里同步调用（Safari 要求用户手势）
      const on = e => { e.preventDefault(); Input.setTouch(act, true); AudioSys.unlock(); };
      const off = e => { e.preventDefault(); Input.setTouch(act, false); };
      b.addEventListener('touchstart', on, { passive: false }); b.addEventListener('touchend', off); b.addEventListener('touchcancel', off);
      b.addEventListener('mousedown', on); b.addEventListener('mouseup', off); b.addEventListener('mouseleave', off);
    });
    const fs = root.querySelector('button[data-act="fullscreen"]');
    if (fs) this.bindFsButton(fs);
    this.bindStick();
  },

  // ---- 全屏切换按钮：右上角，轻点进出；不支持全屏 API 的设备（iPhone Safari）自动隐藏 ----
  bindFsButton(btn) {
    const de = document.documentElement;
    if (!(de.requestFullscreen || de.webkitRequestFullscreen)) { btn.style.display = 'none'; return; }
    const go = e => { e.preventDefault(); AudioSys.unlock(); this.toggleFullscreen(); };
    btn.addEventListener('touchstart', go, { passive: false });
    btn.addEventListener('mousedown', go);
    const sync = () => {
      const on = !!(document.fullscreenElement || document.webkitFullscreenElement);
      btn.textContent = on ? '还原' : '全屏';
      btn.classList.toggle('on', on);
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    sync();
  },

  // ---- 拖动式虚拟摇杆：左半屏任意位置按下，底盘浮到手指下；按住不松手拖到哪，方向就切到哪 ----
  bindStick() {
    const zone = document.getElementById('stickZone'), base = document.getElementById('stick'), knob = document.getElementById('stickKnob');
    if (!zone || !base || !knob) return;
    const R = 46;                // 摇杆半径：手柄帽相对圆心的最大偏移
    const ON = 13, OFF = 7;      // 方向触发/回中阈值（px）：滞回，防止在临界点来回抖
    const ACTS = ['left', 'right', 'up', 'down'];
    const cur = Object.create(null);   // 摇杆当前压着的动作；去重，避免重复触发 Input 的按下边沿
    let pid = -1, cx = 0, cy = 0, zx = 0, zy = 0;   // 拖动中的指针 id；底盘圆心与 zone 原点（屏幕坐标）

    const set = (a, v) => { if (!!cur[a] !== v) { cur[a] = v; Input.setTouch(a, v); } };
    const release = () => { for (const a of ACTS) set(a, false); };
    const clampBase = (x, y) => {      // 底盘圆心留在 zone 内且不贴边，圆环完整可见
      const m = R + 22;
      return [Math.max(m, Math.min(zone.clientWidth - m, x)), Math.max(m, Math.min(zone.clientHeight - m, y))];
    };
    const rest = () => {               // 回到待机位（左下角）
      base.style.transition = 'left .16s ease-out, top .16s ease-out';
      [cx, cy] = clampBase(R + 52, zone.clientHeight - R - 44);
      base.style.left = cx + 'px'; base.style.top = cy + 'px';
    };
    const drive = (x, y) => {          // 手柄帽跟随手指（超出半径就贴边），按偏移量判定方向
      let dx = x - cx, dy = y - cy;
      const d = Math.hypot(dx, dy) || 1, k = Math.min(1, R / d);
      knob.style.transition = 'none';
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      if (dx <= -ON) set('left', true); else if (dx > -OFF) set('left', false);
      if (dx >= ON) set('right', true); else if (dx < OFF) set('right', false);
      if (dy >= ON) set('down', true); else if (dy < OFF) set('down', false);
      if (dy <= -ON) set('up', true); else if (dy > -OFF) set('up', false);
    };

    zone.addEventListener('pointerdown', e => {
      if (pid !== -1) return;          // 已有一根手指在用摇杆，其余手指忽略
      e.preventDefault();
      const r = zone.getBoundingClientRect();
      zx = r.left; zy = r.top;
      pid = e.pointerId;
      try { zone.setPointerCapture(pid); } catch {}   // 手指拖出 zone 也继续收 move/up
      base.style.transition = 'none';
      [cx, cy] = clampBase(e.clientX - zx, e.clientY - zy);
      base.style.left = cx + 'px'; base.style.top = cy + 'px';
      AudioSys.unlock();
      drive(e.clientX - zx, e.clientY - zy);
    });
    zone.addEventListener('pointermove', e => {
      if (e.pointerId !== pid) return;
      e.preventDefault();
      drive(e.clientX - zx, e.clientY - zy);
    });
    const up = e => {
      if (e.pointerId !== pid) return;
      pid = -1;
      release();
      knob.style.transition = 'transform .1s ease-out';   // 手柄帽弹回圆心
      knob.style.transform = 'translate(0, 0)';
      rest();
    };
    zone.addEventListener('pointerup', up);
    zone.addEventListener('pointercancel', up);
    // 切后台等场景 Input.releaseAll 会清空触屏状态，摇杆自己的记忆同步归零，底盘回位
    addEventListener('blur', () => { pid = -1; release(); rest(); });
    rest();
  },

  // ================================================================
  //  主循环（固定 60Hz 逻辑步长）
  // ================================================================
  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    this.acc += Math.min(100, now - this.last); this.last = now;
    let n = 0;
    while (this.acc >= STEP && n < 4) { this.step(); this.acc -= STEP; n++; }
    if (n === 4) this.acc = 0;
    this.render();
  },

  step() {
    Input.poll();
    if (Input.pressed('mute') && !this.noAudio) AudioSys.toggleMute();
    if (Input.pressed('fullscreen')) this.toggleFullscreen();
    this.time++;
    Trans.update();
    this.update();
    Screens.update(this);
    Input.endFrame();
    if (this.in !== Input) this.in.end();
  },

  toggleFullscreen() {
    try {
      const doc = document, de = doc.documentElement;
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        const r = (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc);
        if (r && r.catch) r.catch(() => {});
      } else {
        const r = (de.requestFullscreen || de.webkitRequestFullscreen).call(de);
        if (r && r.catch) r.catch(() => {});   // 被拒绝时静默（环境不支持/用户手势失效）
      }
    } catch (e) { /* ignore */ }
  },

  update() { if (this.demo) this.demo.drive(this); if (this.signT > 0) this.signT--; },

  // ================================================================
  //  游玩逻辑
  // ================================================================
  updatePlay() {
    const I = this.in;
    if (this.cardT > 0) { this.cardT--; if (this.cardT > 40 && (I.pressed('jump') || I.pressed('action') || I.pressed('pause'))) this.cardT = 40; return; }
    if (Trans.phase === 1) return;                       // 转场出场期间世界冻结
    if (I.pressed('pause') && !this.demo) { this.go('pause'); AudioSys.sfx('pause'); Music.pause(true); return; }
    if (this.hitstopT > 0) { this.hitstopT--; this.cam.update(this); return; }   // 顿帧：世界定格，镜头继续
    this.playT++;
    const p = this.player, lvl = this.level;
    if (p.state === 'dead') {
      p.update(this);
      this.parts.update(this); this.cam.update(this);
      if (p.deadT === 150 && !this.demo) Trans.go(() => this.afterDeath(), 24, 'fade');
      else if (p.deadT === 150 && this.demo) this.afterDeath();
      return;
    }
    lvl.update(this);
    for (const e of lvl.entities) {
      if (e.dead && !(e.dying === 'flip' || e.dying === 'squash')) continue;
      e.update(this);
    }
    p.update(this);
    if (p.state !== 'pipe' || p.pipePhase === 'up') this.collisions();
    // 头顶砖块
    if (p.headTiles) {
      let hit = false;
      for (const [tx, ty] of p.headTiles) if (lvl.hitBlock(tx, ty, this)) hit = true;
      if (hit && p.vy === 0) p.vy = 0.4;
      p.headTiles = null;
    }
    this.parts.update(this);
    this.cam.update(this);
    // 清理
    if (this.playT % 12 === 0) lvl.entities = lvl.entities.filter(e => !(e.dead && !(e.dying === 'flip' || e.dying === 'squash')));
    // 通关
    if (this.pendingClear && p.state === 'goal' && p.goalT > 175 && Trans.phase === 0) { this.pendingClear = false; this.finishLevel(); }
    if (lvl.bossDefeated && this.bossEndT === undefined) { this.bossEndT = 0; }
    if (this.bossEndT !== undefined && ++this.bossEndT > 240 && this.state === 'play' && !this.demo) { this.bossEndT = undefined; this.finishLevel(); }
  },

  /** 玩家与实体之间的所有交互 */
  collisions() {
    const p = this.player, lvl = this.level;
    for (const e of lvl.entities) {
      if (e.dead) continue;
      if (e.isItem) { if (p.overlaps(e)) e.collect(this); continue; }
      if (e.isBlock) { this.solidBlock(e); continue; }
      if (e.isEnemy) { if (e.active && p.overlaps(e)) this.enemyHit(e); continue; }
      if (e.isGadget) {
        if (e.kindName === 'bounce') { if (p.vy > 0 && p.prevBot <= e.top + 8 && p.overlaps(e)) e.bounce(this, p); }
        else if (e.kindName === 'goal') { if (p.overlaps(e)) p.startGoal(this, e); }
        else if (e.kindName === 'checkpoint') { if (p.overlaps(e)) e.activate(this); }
        else if (e.kindName === 'sign') { if (Math.abs(p.cx - e.cx) < 24 && Math.abs(p.cy - e.cy) < 34) this.showSign(e); }
      }
    }
  },

  enemyHit(e) {
    const p = this.player;
    if (p.state !== 'normal') return;
    if (e.kindName === 'boss') { e.touch(this); return; }
    if (e.kindName === 'shell') return this.shellHit(e);
    const stomping = p.vy > 0.5 && p.prevBot <= e.top + Math.max(5, e.h * 0.45);
    if (p.big || p.dashT > 0) { e.burned(this); this.hitstop(2); return; }
    if (p.pounding) { if (e.spiky) return p.hurt(this, e.cx); if (e.onPound) e.onPound(this); else e.poundHit(this); p.vy = -4.5; p.pounding = false; return; }
    if (stomping && e.stompable && !e.spiky) { this.doStomp(e); return; }
    if (e.harmless) return;
    p.hurt(this, e.cx);
  },
  doStomp(e) {
    const p = this.player;
    e.stomped(this); p.stompBounce(this); p.y = e.top - p.h;
    p.combo++; p.comboT = 100;
    if (p.combo > 1) {
      const sc = STOMP_SCORES[Math.min(p.combo - 1, 7)];
      this.addScore(sc, e.cx, e.top - 6);
      if (p.combo >= 8) this.addLife(1, e.cx, e.top - 16);
    }
    this.hitstop(3); this.shake(0.14);
  },
  shellHit(s) {
    const p = this.player;
    const stomping = p.vy > 0.5 && p.prevBot <= s.top + 6;
    if (stomping) {
      if (s.moving) { s.moving = false; s.wakeT = 300; AudioSys.sfx('stomp'); } else s.kick(this, p.cx < s.cx ? 1 : -1);
      p.stompBounce(this); p.y = s.top - p.h; this.hitstop(3); return;
    }
    if (p.pounding) { s.moving = false; s.wakeT = 200; AudioSys.sfx('stomp'); return; }
    if (!s.moving) { s.kick(this, p.cx < s.cx ? 1 : -1); if (p.cx < s.cx) p.x = s.x - p.w - 1; else p.x = s.right + 1; return; }
    if (s.kickGrace <= 0) p.hurt(this, s.cx);
  },
  /** 实心方块（冰块）：可站、可顶、可推 */
  solidBlock(b) {
    const p = this.player;
    if (p.state !== 'normal' || !p.overlaps(b)) return;
    if (p.vy >= 0 && p.prevBot <= b.top + 7) {
      p.y = b.top - p.h; p.vy = 0; p.grounded = true; p.canAirDash = true; p.carry = b;
      if (!p.wasGrounded && p.lastVy > 2.5) { p.stretch(0.8, 1.18); this.parts.dust(p.cx, p.bot, 3); }
      if (p.pounding) { p.pounding = false; p.poundLand(this); }
    } else if (p.vy < 0 && p.prevTop >= b.bot - 7) { p.y = b.bot; p.vy = 0; }
    else {
      const dir = p.cx < b.cx ? 1 : -1;
      b.push(this, dir * 0.5);
      if (dir > 0) p.x = Math.min(p.x, b.x - p.w); else p.x = Math.max(p.x, b.right);
      p.vx = 0;
    }
  },

  showSign(e) { this.signEnt = e; this.signText = e.text; this.signT = 8; },
  hitstop(n) { this.hitstopT = Math.max(this.hitstopT, n); },
  shake(n) { if (this.cam) this.cam.shake(n); },

  addScore(n, x, y) {
    this.score += n;
    if (x !== undefined && n >= 100) this.parts.text(String(n), x, y, '#ffffff');
  },
  addPeach(x, y) {
    this.peaches++; this.levelPeaches++; this.score += 100;
    AudioSys.sfx('peach');
    this.parts.spawn({ type: 'sprite', sprite: Art.anims.peach, x, y, vy: -3.4, g: 0.22, life: 26, floor: y + 30 });
    this.parts.sparkles(x, y, 4, '#ffe9a8', 6);
    if (this.peaches % 100 === 0) this.addLife(1, x, y - 12);
  },
  addLife(n, x, y) { this.lives += n; if (x !== undefined) this.parts.text('+1', x, y, '#9ee87a'); },
  collectShard(e) {
    e.dead = true; this.shardsGot[e.idx] = true; this.score += 1000;
    AudioSys.sfx('shard'); this.hitstop(14); this.cam.punch(0.12);
    this.parts.sparkleBurst(e.cx, e.cy, 24, '#ffd9e6'); this.parts.ring(e.cx, e.cy, '#ff9fc0', 40, 22);
    this.parts.text(`蜜心碎片 ${this.shardsGot.filter(Boolean).length}/${this.shardsTotal}`, e.cx, e.cy - 16, '#ffd9e6');
  },
  count(kind) { return this.level.entities.filter(e => !e.dead && e.kindName === kind).length; },

  setCheckpoint(x, y) { this.checkpoint = { x, y }; this.cpLevel = this.mainId; },

  // ================================================================
  //  关卡流程
  // ================================================================
  startLevel(id, opts = {}) {
    const def = LEVELS[id];
    if (!def) throw new Error('no level ' + id);
    this.level = new Level(def); this.sub = !!def.meta.sub;
    this.parts.clear(); Background.reset();
    const spawn = opts.x !== undefined ? { x: opts.x, y: opts.y } : this.level.spawn;
    const p = this.player = new Player(spawn.x, spawn.y);
    if (opts.form) { p.form = opts.form; if (opts.form === 'titan') { p.w = 18; p.h = 40; p.x -= 4; p.y -= 18; p.titanT = 600; } }
    p.dir = 1;
    this.cam = new Camera(this.level);
    // 镜头锁定（Boss 竞技场）：出生点就在竞技场里（检查点设在里面）才一开始就锁，否则等 Boss 出场时再锁
    if (def.meta.camLock && def.meta.camLock.length) {
      const l = def.meta.camLock, r = { x: l[0] * 16, y: l[1] * 16, w: l[2] * 16, h: l[3] * 16 };
      if (p.cx >= r.x && p.cx <= r.x + r.w && p.cy >= r.y && p.cy <= r.y + r.h) this.cam.lock = r;
    }
    this.cam.snapTo(p.cx, p.cy);
    this.hitstopT = 0; this.pendingClear = false; this.bossEndT = undefined; this.signT = 0;
    this.level.dark = def.meta.dark !== undefined ? def.meta.dark : (Art.bg[def.theme].ambient ? Art.bg[def.theme].ambient.dark : 0);
    if (!def.meta.sub) {
      // 新的一关（或从检查点重来）：重置本关进度
      this.mainId = id; this.parentLevel = null; this.playT = 0;
      if (!opts.keepProgress) {
        this.checkpoint = { x: this.level.spawn.x, y: this.level.spawn.y };
        this.shardsGot = [false, false, false, false]; this.levelPeaches = 0; this.levelStartScore = this.score;
      }
      this.levelPeachTotal = this.level.entities.filter(e => e.kindName === 'peach').length;
      for (let i = 0; i < this.level.tiles.length; i++) if (this.level.tiles[i] === T.Q_PEACH) this.levelPeachTotal++;
      for (const k of this.subLevelsOf(id)) { this.levelPeachTotal += LEVELS[k].map.join('').split('*').length - 1 + LEVELS[k].map.join('').split('?').length - 1; }
      this.cardT = opts.noCard ? 0 : 110;
    }
    // 蜜心碎片：整关（主图 + 隐藏房）统一编号，已拿到的不再出现。编号按从左到右的顺序
    if (def.meta.sub && !LEVELS[this.mainId]) this.mainId = this.parentLevelOf(id);   // 调试入口直接进隐藏房（?level=1-1b）
    const bases = this.shardBases(this.mainId), base = def.meta.sub ? bases[id] || 0 : 0;
    let si = 0, total = base;
    const shards = this.level.entities.filter(e => e.kindName === 'shard').sort((a, b) => a.tx - b.tx || a.ty - b.ty);
    for (const e of shards) { e.idx = base + si++; total++; if (this.shardsGot[e.idx]) e.dead = true; }
    if (!def.meta.sub) {
      for (const k of this.subLevelsOf(id)) total += LEVELS[k].map.join('').split('S').length - 1;
      this.shardsTotal = total;
    }
    AudioSys.music(def.music || def.theme);
    // 每一关都重新认一次：没有 Boss 的关卡要清掉上一场战斗留下的引用，否则 Boss 战里退出来再进别的关，头顶还挂着一条"酸梅大王"的血条
    this.boss = def.meta.boss ? (this.level.entities.find(e => e.kindName === 'boss') || null) : null;
    this.state = 'play';
  },

  /** 某个主关卡的所有隐藏房（水管通向它的 sub 关卡） */
  subLevelsOf(mainId) {
    return Object.keys(LEVELS).filter(k => LEVELS[k].meta.sub && (LEVELS[k].meta.pipes || []).some(p => p.to && p.to.level === mainId));
  },
  /** 反过来：某个隐藏房属于哪一关 */
  parentLevelOf(subId) {
    return Object.keys(LEVELS).find(k => !LEVELS[k].meta.sub && this.subLevelsOf(k).includes(subId)) || subId;
  },
  /** 每张地图里第一枚碎片的编号（主图在前，隐藏房按 id 排序在后） */
  shardBases(mainId) {
    if (this._shardBase && this._shardBase.main === mainId) return this._shardBase.map;
    const map = {}, count = s => s.join('').split('S').length - 1;
    let base = count(LEVELS[mainId].map);
    for (const k of this.subLevelsOf(mainId).sort()) { map[k] = base; base += count(LEVELS[k].map); }
    this._shardBase = { main: mainId, map };
    return map;
  },

  /** 水管传送 */
  /** 把水管目的地里的 { level, at } 解析成具体坐标 */
  resolvePipe(dest) {
    if (!dest || dest.x !== undefined) return dest;
    const def = LEVELS[dest.level];
    if (!def) return dest;
    return { level: dest.level, ...pipeTop(def.map, dest.at || 0) };
  },
  pipeWarp(rawPipe) {
    const pipe = { ...rawPipe, to: this.resolvePipe(rawPipe.to) }, dest = pipe.to;
    if (!dest) { this.player.pipePhase = 'up'; this.player.pipeT = 0; return; }
    Trans.go(() => {
      if (this.level.def.meta.sub && dest.level === this.mainId && this.parentLevel) {
        // 从奖励房回到主关卡：恢复原来的关卡对象（砖块、敌人状态都保留）
        this.level = this.parentLevel; this.parentLevel = null; this.cam.level = this.level; this.cam.maxX = Math.max(0, this.level.w * 16 - VW); this.cam.maxY = Math.max(0, this.level.h * 16 - VH);
        this.level.dark = this.level.def.meta.dark !== undefined ? this.level.def.meta.dark : 0;
        this.parts.clear(); this.cam.lock = null; this.sub = false;
      } else {
        if (!this.level.def.meta.sub) { this.parentLevel = this.level; }
        const form = this.player.form;
        this.startLevel(dest.level, { x: (dest.x + 0) * 16 + 3, y: dest.y * 16 - 22, form: form === 'base' ? undefined : form, noCard: true });
        this.cardT = 0;
      }
      this.player.exitFromPipe(this, dest.x, dest.y);
      this.cam.snapTo(this.player.cx, this.player.cy);
    }, 22, 'fade');
  },

  afterDeath() {
    this.lives--;
    if (this.lives < 0) { this.go('gameover'); AudioSys.musicStop(); AudioSys.music('gameover'); return; }
    this.respawn();
  },
  respawn() {
    const id = this.mainId, cp = this.checkpoint || { x: this.level.spawn.x, y: this.level.spawn.y };
    this.startLevel(id, { x: cp.x, y: cp.y, keepProgress: true });   // 保留碎片 / 蜜桃 / 分数
    this.cardT = 60;
    this.cam.snapTo(this.player.cx, this.player.cy);
  },

  onPlayerDeath() { AudioSys.musicStop(); },
  onGoal(goal) {
    goal.done = true; this.pendingClear = true;
    AudioSys.musicStop(); AudioSys.music('clear');
    this.parts.sparkleBurst(goal.cx, goal.top + 10, 30, '#ffd9e6'); this.cam.punch(0.1);
    this.goalShards = this.shardsGot.filter(Boolean).length;
  },

  finishLevel() {
    const id = this.mainId, time = this.playT;
    const shards = this.shardsGot.filter(Boolean).length;
    const timeBonus = 0;
    const s = this.save;
    const prev = s.best[id];
    const rec = { time: prev && prev.time ? Math.min(prev.time, time) : time, score: Math.max(prev ? prev.score : 0, this.score - this.levelStartScore), shards: Math.max(prev ? prev.shards : 0, shards), peaches: Math.max(prev ? prev.peaches || 0 : 0, this.levelPeaches) };
    s.best[id] = rec;
    const idx = LEVEL_ORDER.indexOf(id);
    if (idx >= 0) s.unlocked = Math.max(s.unlocked, Math.min(LEVEL_ORDER.length, idx + 2));   // 解锁下一关
    if (idx === LEVEL_ORDER.length - 1) s.completed = true;
    this.writeSave();
    this.result = { id, time, shards, peaches: this.levelPeaches, score: this.score - this.levelStartScore, name: this.level.name, last: idx === LEVEL_ORDER.length - 1, boss: !!this.level.def.meta.boss };
    this.go('clear');
  },

  // ================================================================
  //  存档
  // ================================================================
  loadSave() {
    try { this.save = JSON.parse(localStorage.getItem(SAVE_KEY)) || null; } catch (e) { this.save = null; }
    if (!this.save || this.save.ver !== 1) this.save = { ver: 1, unlocked: 1, best: {}, completed: false, deaths: 0 };
  },
  writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (e) { /* 无痕模式等情况下忽略 */ } },

  go(state) {
    this.state = state;
    const s = Screens[state];
    if (s && s.enter) s.enter(this);
  },
  goMap(sel) { this.mapSel = sel === undefined ? (this.mapSel || 0) : sel; this.go('map'); AudioSys.music('map'); },

  // ================================================================
  //  渲染
  // ================================================================
  render() {
    const x = this.sctx, c = this.ctx, S = Screens[this.state] || Screens.title;
    const W = this.canvas.width, H = this.canvas.height;
    x.imageSmoothingEnabled = false; x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    S.draw(x, this);
    Trans.draw(x, this);
    // 主画布：整数倍放大，变焦时居中
    c.imageSmoothingEnabled = false; c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    const z = this.cam ? this.cam.zoom : 1;
    if (Math.abs(z - 1) > 0.001) {
      c.imageSmoothingEnabled = true;
      const w = W * z, h = H * z;
      c.drawImage(this.scene, (W - w) / 2, (H - h) / 2, w, h);
    } else c.drawImage(this.scene, 0, 0, W, H);
  },

  drawPlay(x, g) {
    const lvl = g.level, cam = g.cam;
    Background.draw(x, g);
    lvl.drawDecor(x, g, 'back');
    lvl.draw(x, g);
    for (const e of lvl.entities) if (!e.dead && e.isPlatform && !e.isEnemy && e.style !== 'ice') e.draw(x, g);
    for (const e of lvl.entities) {
      if (e === g.player || e.isEnemy && (e.dead && !(e.dying === 'flip' || e.dying === 'squash'))) continue;
      if (e.dead && !(e.dying === 'flip' || e.dying === 'squash')) continue;
      if (!e.isEnemy && e.isPlatform) continue;
      e.draw(x, g);
    }
    g.player.draw(x, g);
    lvl.drawLiquids(x, g);
    // 漂浮的浮冰画在水面之上：它是一块露在水面上的冰，不能被半透明的水染色
    for (const e of lvl.entities) if (!e.dead && e.isPlatform && !e.isEnemy && e.style === 'ice') e.draw(x, g);
    for (const e of lvl.entities) if (!e.dead && e.drawFloat) e.drawFloat(x, g);        // 必须露在水面之上的小东西（酸鲤的涟漪）
    lvl.drawDecor(x, g, 'front');
    g.parts.draw(x, cam, false);
    g.lights = Background.collectLights(g);
    Background.drawLighting(x, g);
    g.parts.draw(x, cam, true);
    Background.drawForeground(x, g, Art.bg[lvl.theme].fg);
    Background.drawWeather(x, g, Art.bg[lvl.theme].weather);
    HUD.draw(x, g);
  },
};

// ---------------------------------------------------------------------
//  演示用自动驾驶（标题背景 / ?auto=1）：简单地一直向右跑并跳
// ---------------------------------------------------------------------
class Demo {
  constructor(mode) { this.mode = mode; this.t = 0; this.jumpT = 0; }
  drive(g) {
    const I = g.in, p = g.player;
    if (!p || g.state !== 'play') return;
    this.t++;
    I.setTouch('right', true); I.setTouch('action', false); I.setTouch('jump', false); I.setTouch('down', false);
    if (this.mode === 'idle') { I.setTouch('right', false); return; }
    const lvl = g.level, tx = Math.floor(p.cx / 16), ty = Math.floor((p.bot + 2) / 16);
    const ahead = (dx) => lvl.solid(tx + dx, ty - 1) || lvl.solid(tx + dx, ty - 2);
    const gap = !lvl.solid(tx + 1, ty) && !lvl.oneWay(tx + 1, ty);
    if ((ahead(1) || gap) && p.grounded) { this.jumpT = 14; }
    if (this.jumpT > 0) { this.jumpT--; I.setTouch('jump', true); }
  }
}

/** 脚本化输入：自动化测试用。每个 press/axis 只在下一次逻辑步生效（按住类除外） */
class ScriptInput {
  constructor() { this.h = {}; this.p = {}; this.ax = 0; this.ay = 0; }
  held(a) { return !!this.h[a]; }
  get any() { return this.anyP; }
  pressed(a) { return !!this.p[a]; }
  released() { return false; }
  axisX() { return (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0); }
  axisY() { return (this.held('down') ? 1 : 0) - (this.held('up') ? 1 : 0); }
  set(a, v) { if (v && !this.h[a]) { this.p[a] = true; this.anyP = true; } this.h[a] = !!v; }
  /** 每个逻辑步结束后调用：清掉"刚按下"的标记 */
  end() { this.p = {}; this.anyP = false; }
  dir(ax, ay) { this.ax = ax; this.ay = ay; this.set('left', ax < 0); this.set('right', ax > 0); this.set('up', ay < 0); this.set('down', ay > 0); }
  clear() { this.h = {}; this.p = {}; this.ax = this.ay = 0; }
}
ScriptInput.inst = new ScriptInput();

/** 自动化 / 调试接口 */
window.MOMO = {
  g: Game,
  step(n = 1) { for (let i = 0; i < n; i++) Game.step(); Game.render(); return Game.time; },
  async run(n) { for (let i = 0; i < n; i++) { Game.step(); if (i % 400 === 399) await new Promise(r => setTimeout(r, 0)); } Game.render(); return Game.time; },
  in: ScriptInput.inst,
  /** 传送到第 tx 列（自动落到地面），用于截图巡视 */
  tp(tx, ty) {
    const G = Game, lvl = G.level, p = G.player;
    let row = ty;
    if (row === undefined) {
      // 从上往下找第一个落脚面，但头顶必须留得出两格：洞窟里洞顶石板的上面可站不了人
      const stand = y => lvl.solid(tx, y) || lvl.oneWay(tx, y);
      row = 2;
      while (row < lvl.h - 1 && !(stand(row) && !stand(row - 1) && !stand(row - 2))) row++;
    }
    G.cardT = 0; Trans.phase = 0;
    p.x = tx * 16 + 3; p.y = row * 16 - p.h - 6; p.vx = 0; p.vy = 0; p.state = 'normal'; p.deadT = 0;
    G.cam.snapTo(p.cx, p.cy);
    for (let i = 0; i < 40; i++) G.step();
    G.render();
    return MOMO.info();
  },
  find(kind, n = 0) { const l = Game.level.entities.filter(e => e.kindName === kind && !e.dead); const e = l[n]; return e ? { x: e.x, y: e.y, w: e.w, h: e.h, cx: e.cx, bot: e.bot } : null; },
  tile(tx, ty) { return Game.level.tile(tx, ty); },
  /** 测试辅助：按住若干键跑 n 帧 */
  async hold(keys, n) { for (const k of keys) MOMO.in.set(k, true); await MOMO.run(n); for (const k of keys) MOMO.in.set(k, false); },
  start(id, opts = {}) { Game.lives = 9; Game.peaches = 0; Game.score = 0; Game.startLevel(id, opts); Game.cardT = 0; Trans.phase = 0; Game.render(); },
  info() {
    const g = Game, p = g.player;
    return { state: g.state, level: g.level && g.level.id, t: g.time, playT: g.playT, x: p && +p.x.toFixed(1), y: p && +p.y.toFixed(1), vx: p && +p.vx.toFixed(2), vy: p && +p.vy.toFixed(2), grounded: p && p.grounded, form: p && p.form, pstate: p && p.state, lives: g.lives, peaches: g.peaches, score: g.score, shards: g.shardsGot, cam: g.cam && [g.cam.rx, g.cam.ry], errors: g.errors ? g.errors.length : 0 };
  },
};

addEventListener('DOMContentLoaded', () => Game.boot());
