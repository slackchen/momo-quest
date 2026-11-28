// =====================================================================
//  solver_page.js — 自动通关求解器（由 tools/solve.mjs 注入到 ?test=1 的页面）
//
//  做法：用真实的游戏模拟（Game.step）做束搜索（beam search）。
//   · 每隔 K 帧决策一次，从一组固定动作里选一个（走/跑/跳/下/上/放技能……）
//   · 随机数换成可存档的种子随机数，整个模拟完全可复现
//   · 游戏状态可以快照 / 还原，所以搜索可以在任意节点上分叉
//   · 找到的路线会从头重放一遍再确认，顺便可以边重放边截图
// =====================================================================
window.SOLVER = (function () {
  'use strict';
  const K = 4;                                   // 每个动作持续的帧数
  const RNG = { s: 1 };
  function rng() { RNG.s = (RNG.s + 0x6D2B79F5) | 0; let t = RNG.s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }

  // ---------------------------------------------------------------------
  //  快照 / 还原
  // ---------------------------------------------------------------------
  const isEnt = v => v instanceof Ent;
  function snapshot() {
    const g = Game, lvl = g.level;
    if (Trans.phase !== 0) throw new Error('snapshot during a transition (phase ' + Trans.phase + ')');
    const ents = [], idx = new Map();
    // 先占位、再记字段：字段里可能引用别的实体（浮冰里的酸鲤），记那些字段时会往 ents 里继续追加记录。
    // 要是等字段全记完才追加自己，自己的序号就被后来者占了——还原出来浮冰会变成一条死鱼
    const rec = e => { const o = { __cls: Object.getPrototypeOf(e).constructor, p: {} }; idx.set(e, ents.length); ents.push(o); for (const k in e) { const x = e[k]; if (typeof x !== 'function') o.p[k] = val(x); } return o; };
    const val = v => {
      if (v === null || typeof v !== 'object') return v;
      if (isEnt(v)) { let i = idx.get(v); if (i === undefined) { rec(v); i = idx.get(v); } return { __e: i }; }
      if (Array.isArray(v)) return v.map(val);
      if (v.constructor === Object) { const o = {}; for (const k in v) { const x = v[k]; if (typeof x !== 'function') o[k] = val(x); } return o; }
      return v;                                  // 图片、关卡定义之类的静态对象：原样引用
    };
    return {
      rng: RNG.s, lvl, cam: g.cam,
      time: g.time, playT: g.playT, state: g.state, lives: g.lives, peaches: g.peaches, score: g.score,
      levelStartScore: g.levelStartScore, levelPeaches: g.levelPeaches, hitstopT: g.hitstopT, signT: g.signT,
      signEnt: val(g.signEnt), signText: g.signText, cardT: g.cardT, pendingClear: g.pendingClear, boss: val(g.boss), bossEndT: g.bossEndT,
      shardsGot: g.shardsGot.slice(), shardsTotal: g.shardsTotal, checkpoint: g.checkpoint ? { ...g.checkpoint } : null, cpLevel: g.cpLevel, sub: g.sub,
      parentLevel: g.parentLevel, parentCam: g.parentCam, mainId: g.mainId, goalShards: g.goalShards,
      tiles: lvl.tiles.slice(), ents, list: lvl.entities.map(val),
      // 在奖励房里的时候，主关卡对象在旁边闲置。回程那一帧它会先被更新一下（火喷口、酸鲤的计时器都在走），
      // 不记的话还原后它的状态比快照多了几帧，随机数的消耗次数就跟从头重放对不上
      plist: g.parentLevel ? g.parentLevel.entities.map(val) : null,
      pstate: g.parentLevel ? levelState(g.parentLevel) : null,
      crumble: [...lvl.crumble].map(([k, c]) => [k, { ...c }]), bumps: [...lvl.bumps].map(([k, c]) => [k, { ...c }]),
      roseOn: lvl.roseOn, switchTimer: lvl.switchTimer, unlocked: lvl.unlocked, bossDefeated: lvl.bossDefeated,
      player: rec(g.player),
      cx: g.cam.x, cy: g.cam.y, look: g.cam.look, trauma: g.cam.trauma, zoom: g.cam.zoom, zoomV: g.cam.zoomV, sx: g.cam.sx, sy: g.cam.sy,
      maxX: g.cam.maxX, maxY: g.cam.maxY, lock: g.cam.lock ? { ...g.cam.lock } : null,
      held: { ...g.in.h },
    };
  }
  function restore(s) {
    const g = Game;
    const objs = s.ents.map(c => Object.create(c.__cls.prototype));
    const val = v => {
      if (v === null || typeof v !== 'object') return v;
      if (v.__e !== undefined) return objs[v.__e];
      if (Array.isArray(v)) return v.map(val);
      if (v.constructor === Object) { const o = {}; for (const k in v) o[k] = val(v[k]); return o; }
      return v;
    };
    const fill = (c, o) => { const p = c.p; for (const k in p) o[k] = val(p[k]); return o; };
    s.ents.forEach((c, i) => fill(c, objs[i]));
    const lvl = s.lvl, cam = s.cam;
    lvl.entities = s.list.map(val); lvl.tiles.set(s.tiles);
    lvl.crumble = new Map(s.crumble.map(([k, c]) => [k, { ...c }])); lvl.bumps = new Map(s.bumps.map(([k, c]) => [k, { ...c }]));
    lvl.roseOn = s.roseOn; lvl.switchTimer = s.switchTimer; lvl.unlocked = s.unlocked; lvl.bossDefeated = s.bossDefeated;
    g.level = lvl; g.cam = cam; cam.level = lvl; cam.maxX = s.maxX; cam.maxY = s.maxY;
    g.player = fill(s.player, Object.create(s.player.__cls.prototype));
    g.time = s.time; g.playT = s.playT; g.state = s.state; g.lives = s.lives; g.peaches = s.peaches; g.score = s.score;
    g.levelStartScore = s.levelStartScore; g.levelPeaches = s.levelPeaches; g.hitstopT = s.hitstopT; g.signT = s.signT;
    g.signEnt = val(s.signEnt); g.signText = s.signText; g.cardT = s.cardT; g.pendingClear = s.pendingClear; g.boss = val(s.boss); g.bossEndT = s.bossEndT;
    g.shardsGot = s.shardsGot.slice(); g.shardsTotal = s.shardsTotal; g.checkpoint = s.checkpoint ? { ...s.checkpoint } : null; g.cpLevel = s.cpLevel; g.sub = s.sub;
    g.parentLevel = s.parentLevel; g.parentCam = s.parentCam; g.mainId = s.mainId; g.goalShards = s.goalShards;
    if (s.plist) { const pl = g.parentLevel; pl.entities = s.plist.map(val); restoreLevelState(pl, s.pstate); }
    cam.x = s.cx; cam.y = s.cy; cam.look = s.look; cam.trauma = s.trauma; cam.zoom = s.zoom; cam.zoomV = s.zoomV; cam.sx = s.sx; cam.sy = s.sy;
    cam.lock = s.lock ? { ...s.lock } : null;
    g.in.h = { ...s.held }; g.in.p = {}; g.in.anyP = false;
    g.parts.clear(); Trans.phase = 0; Trans.fn = null;
    RNG.s = s.rng;
  }
  /** 关卡对象上会变的东西（实体列表另算） */
  function levelState(l) {
    return { tiles: l.tiles.slice(), crumble: [...l.crumble].map(([k, c]) => [k, { ...c }]), bumps: [...l.bumps].map(([k, c]) => [k, { ...c }]),
      roseOn: l.roseOn, switchTimer: l.switchTimer, unlocked: l.unlocked, bossDefeated: l.bossDefeated };
  }
  function restoreLevelState(l, t) {
    l.tiles.set(t.tiles); l.crumble = new Map(t.crumble.map(([k, c]) => [k, { ...c }])); l.bumps = new Map(t.bumps.map(([k, c]) => [k, { ...c }]));
    l.roseOn = t.roseOn; l.switchTimer = t.switchTimer; l.unlocked = t.unlocked; l.bossDefeated = t.bossDefeated;
  }

  /** 全量状态摘要（数字/布尔/字符串属性全算进去），用来验证快照还原是否分毫不差 */
  function digest() {
    const g = Game, out = [], seen = new Map();
    const id = o => { if (!seen.has(o)) seen.set(o, seen.size); return '#' + seen.get(o); };
    const ser = v => {
      if (v === null || typeof v !== 'object') return typeof v === 'function' ? 'f' : String(v);
      if (isEnt(v)) return id(v);
      if (Array.isArray(v)) return '[' + v.map(ser).join(',') + ']';
      if (v.constructor === Object) { const ks = Object.keys(v).sort(); return '{' + ks.map(k => k + ':' + ser(v[k])).join(',') + '}'; }
      return '?';
    };
    let th = 0; for (let i = 0; i < g.level.tiles.length; i++) th = (Math.imul(th, 31) + g.level.tiles[i]) | 0;
    out.push('rng' + RNG.s, 't' + g.time, 'pt' + g.playT, 'P' + ser(g.player), 'cam' + [g.cam.x, g.cam.y, g.cam.look, g.cam.trauma, g.cam.zoom, g.cam.zoomV, g.cam.sx, g.cam.sy].join(','));
    id(g.player); for (const e of g.level.entities) out.push(e.constructor.name + ser(e));
    out.push('lvl' + g.level.id + g.sub, 'sign' + ser(g.signEnt), 'boss' + ser(g.boss), 'hs' + g.hitstopT, 'st' + g.signT, 'card' + g.cardT, 'pend' + g.pendingClear,
      'sw' + g.level.roseOn + g.level.switchTimer + g.level.unlocked, 'cr' + JSON.stringify([...g.level.crumble]), 'bm' + JSON.stringify([...g.level.bumps]), 'tiles' + th,
      'sh' + g.shardsGot.join('') + g.peaches + g.score + g.lives + g.levelPeaches, 'par' + (g.parentLevel ? g.parentLevel.entities.map(ser).join('') : 'null'), 'ck' + JSON.stringify(g.checkpoint));
    return out.join('|');
  }

  // ---------------------------------------------------------------------
  //  动作
  // ---------------------------------------------------------------------
  // dir: -1/0/1   run: 按住 X（奔跑）   jump: 按住跳   down / up   tap: 只按一帧 X（发火球 / 冲刺）
  const ACTS = [];
  for (const dir of [-1, 0, 1]) {
    for (const run of [0, 1]) {
      ACTS.push({ dir, run, jump: 1 });                                     // 跳（按住）
      if (!run) ACTS.push({ dir, run: 0, jump: 0, down: 1 });               // 蹲 / 下砸 / 钻水管
      ACTS.push({ dir, run, jump: 0 });                                     // 走 / 跑 / 站
      ACTS.push({ dir, run: 0, jump: 0, tap: 1 });                          // 边走边发技能
    }
    ACTS.push({ dir, run: 0, jump: 0, up: 1 });                             // 爬藤蔓
  }
  ACTS.push({ dir: 0, run: 0, jump: 1, down: 1 });                         // 跳 + 下：从单向平台上落下去
  // X 既是奔跑（按住）又是技能（按下）。所以"奔跑跳 + 空中冲刺"得把按着的 X 松开一帧再按下去——retap 就是这个动作
  for (const dir of [-1, 0, 1]) { ACTS.push({ dir, run: 1, jump: 1, retap: 1 }); ACTS.push({ dir, run: 1, jump: 0, retap: 1 }); }
  const ACT_NAME = a => (a.dir < 0 ? '←' : a.dir > 0 ? '→' : '·') + (a.run ? '跑' : '') + (a.jump ? '跳' : '') + (a.down ? '下' : '') + (a.up ? '上' : '') + (a.tap ? '技能' : '') + (a.retap ? '重按冲刺' : '');
  function press(a, frame) {
    const I = Game.in;
    I.set('left', a.dir < 0); I.set('right', a.dir > 0); I.set('up', !!a.up); I.set('down', !!a.down);
    I.set('jump', !!a.jump); I.set('action', a.run ? !(a.retap && frame === 0) : (!!a.tap && frame === 0));
  }
  function releaseAll() { const I = Game.in; for (const k of ['left', 'right', 'up', 'down', 'jump', 'action']) I.set(k, false); }
  /** 执行一个动作（K 帧；遇到转场就一直等到转场结束）。返回实际帧数 */
  function act(a) {
    let n = 0;
    for (; n < K; n++) { press(a, n); Game.step(); if (Game.player.state === 'dead') break; }
    while (Trans.phase && n < 90) { press(a, 0); Game.step(); n++; }
    return n;
  }

  // ---------------------------------------------------------------------
  //  目标（按顺序完成）
  // ---------------------------------------------------------------------
  //   { x: 列号 }                  走到这一列（按横坐标计进度）
  //   { tx, ty, r }                到达某个点（列, 行），距离 r 格以内算到达
  //   { enterPipe }                钻进当前关卡的可进入水管（走到管口上按 ↓）
  //   { exitPipe }                 从奖励房的水管回到主关卡
  //   { shard: n }                 拿到第 n 枚蜜心碎片（按与碎片的距离计进度）
  //   { goal }                     碰到终点蜜心树
  //   { boss }                     打败 Boss
  //   { key }                       拿到钥匙（门会打开）
  //   { switch }                    踩下开关（玫瑰/蓝方块互换，8 秒后弹回）
  //   { stay: n }                  在原地安全地待 n 帧（验证某个位置站得住）
  function pipePoint(lvl) { const p = lvl.pipes[0]; return { x: p.tx * 16 + 16, y: p.ty * 16 - 11 }; }
  function shardEnt(n) { return Game.level.entities.find(e => e.kindName === 'shard' && e.idx === n) || null; }
  function entOf(kind) { return Game.level.entities.find(e => e.kindName === kind && !e.dead) || null; }
  function goalDone(gl, st) {
    const g = Game, p = g.player;
    if (gl.x !== undefined) return p.cx >= gl.x * 16;
    if (gl.tx !== undefined) return Math.hypot(p.cx - (gl.tx * 16 + 8), p.cy - (gl.ty * 16 + 8)) <= (gl.r || 0.6) * 16;
    if (gl.enterPipe) return !!g.level.def.meta.sub && st.wasMain;
    if (gl.exitPipe) return !g.level.def.meta.sub && st.wasSub;
    if (gl.shard !== undefined) return !!g.shardsGot[gl.shard];
    if (gl.boss) return !!g.level.bossDefeated;
    if (gl.key) return !!g.level.unlocked;
    if (gl.switch) return !g.level.roseOn;
    if (gl.form) return p.form === gl.form;
    if (gl.stay !== undefined) return st.elapsed >= gl.stay;
    return p.state === 'goal' || g.state === 'clear';       // goal
  }
  // 到某个点的进度。垂直距离按方向区别对待：
  //   在目标下方时算得很重（往上爬 = 蹬墙跳、弹跳，高度是实实在在的进展）；
  //   在目标上方时算得很轻（随时能落下去）。两边一样重的话，目标在地面时"翻上路上的水管"反而会被算成退步
  // 贴着墙下滑时，按"再蹬一次能到的高度"算（约高 50px）：不然这类节点评分不高，总会被"站在目标正下方原地跳"的节点挤出束
  const near = (x, y) => {
    const p = Game.player, dy = (p.wallSlide ? p.cy - 50 : p.cy) - y;
    return 4000 - (Math.abs(dy) * (dy > 0 ? 2.5 : 0.5) + Math.abs(p.cx - x));
  };
  function goalProgress(gl, st) {
    const g = Game, p = g.player;
    if (gl.x !== undefined) return Math.min(p.cx, gl.x * 16);
    if (gl.tx !== undefined) return near(gl.tx * 16 + 8, gl.ty * 16 + 8);
    // 钻水管：管子里的进度也算数。否则"刚进管"的节点永远比"已经沉下去一半"的节点站得高，束搜索会原地打转
    const inPipe = p.state === 'pipe' ? 800 + Math.min(26, p.pipeT || 0) * 4 : 0;
    if (gl.enterPipe) { const q = pipePoint(g.level); return 4000 - Math.hypot(p.cx - q.x, p.cy - q.y) + inPipe; }
    if (gl.exitPipe) { const q = g.level.def.meta.sub ? pipePoint(g.level) : { x: p.cx, y: p.cy }; return 4000 - Math.hypot(p.cx - q.x, p.cy - q.y) + inPipe; }
    if (gl.shard !== undefined) { const s = shardEnt(gl.shard); return s ? near(s.cx, s.cy) : 4000; }
    if (gl.form) {   // 变身：先站到"能力砖正下方的落脚点"，顶出道具后再追道具本身
      //   目标点先取砖下面的地面而不是砖本身：否则"站在砖顶上"的节点分数最高，束里全是砖顶上跳来跳去的节点，谁也不肯钻到砖底下去顶
      const tiles = g.level.tiles, w = g.level.w, hgt = g.level.h;
      //   顶过砖的节点要整体高出一截（+2000）：道具一冒出来，"追道具"的分数比"站在砖底下"低，
      //   不加这个高度级的话，刚顶完砖的那条线会被没顶过砖的节点挤出束，等于白顶
      const item = g.level.entities.find(e => e.kindName === 'power' && !e.dead && e.kind === gl.form);
      //   直接摆在关卡里的能力果（1-6 的巨桃 / 风桃）没有 emerge 这个字段：同样按"追道具"算
      let best = item && !(item.emerge > 0) ? near(item.cx, item.cy) : null, bd = Infinity;   // 道具已经完全冒出来了（巨桃会坐在砖顶上不动）：跳上砖顶去拿
      for (let i = 0; i < tiles.length; i++) if (tiles[i] === T.Q_POWER) {
        const tx = i % w, ty = (i / w) | 0;
        let fy = ty * 16 + 8;
        for (let r = ty + 1; r < Math.min(hgt, ty + 9); r++) if (tiles[r * w + tx] !== T.EMPTY) { fy = r * 16 - 11; break; }
        const d = Math.abs(p.cx - (tx * 16 + 8)) + Math.abs(p.cy - fy) * 0.5;
        if (d < bd) { bd = d; best = Math.max(best || 0, near(tx * 16 + 8, fy)); }
      }
      return (item ? 2000 : 0) + (best === null ? 4000 : best);
    }
    if (gl.key) { const k = entOf('key'); return k ? near(k.cx, k.cy) : 4000; }
    if (gl.switch) { const s = entOf('switch'); return s ? near(s.cx, s.cy) : 4000; }
    // 每打中一下都是实打实的进度；没打中之前按离 Boss 的距离算（不封顶：竞技场前还有大半关，封顶太早的话走到半路就没梯度了）
    if (gl.boss) { const b = g.boss; return g.level.bossDefeated ? 1e7 : b ? (b.maxHp - b.hp) * 4000 + Math.max(0, 4000 - Math.hypot(p.cx - b.cx, p.cy - b.cy)) : Math.min(p.cx, 290 * 16); }
    if (gl.stay !== undefined) return 3000 + Math.min(st.elapsed, gl.stay);
    // goal：往右走。抓着藤蔓往上爬的那段时间没有水平进展，把已经爬升的高度也算成进度：
    // 不然爬藤的节点会被"贴着右边墙根站着"的节点挤出束，永远爬不到顶
    if (p.state === 'climb') {
      const lvl = Game.level, tx = Math.floor(p.cx / 16);
      let ty = Math.floor((p.y + 8) / 16);
      while (lvl.tile(tx, ty + 1) === T.VINE) ty++;                 // 藤蔓的最底下一格
      return p.cx + Math.max(0, ty * 16 + 16 - p.cy) * 1.5;
    }
    return p.cx;
  }
  /** 从第 gi 个目标开始逐个判断，返回第一个没完成的目标序号；t 是当前帧数 */
  function evalGoals(goals, gi, st, t) {
    if (Game.level.def.meta.sub) st.wasSub = true; else st.wasMain = true;
    while (gi < goals.length) {
      const g = goals[gi];
      if (g.stay !== undefined) { st.elapsed = t - st.t0; if (st.elapsed < g.stay) break; }
      else if (!goalDone(g, st)) break;
      gi++; st.t0 = t;
    }
    return gi;
  }

  // ---------------------------------------------------------------------
  //  准备一关
  // ---------------------------------------------------------------------
  function prepare(level, opts = {}) {
    const g = Game;
    g.noRepaint = true; Math.random = rng; RNG.s = opts.seed || 1;
    Trans.phase = 0; Trans.fn = null;
    g.demo = null; g.lives = 9; g.peaches = 0; g.score = 0; g.mainId = opts.mainId || level; g.parentLevel = null; g.parentCam = 0;
    g.boss = null; g.bossEndT = undefined; g.checkpoint = null; g.cpLevel = null; g.pendingClear = false; g.goalShards = 0;
    g.signEnt = null; g.signText = null;                 // 上一轮搜索收尾时可能正停在一块告示牌前，不清掉的话这一轮的摘要里会多出一个它
    g.startLevel(level, opts.spawn || {});
    g.cardT = 0; Trans.phase = 0;
    if (opts.strict) {                            // 严格模式：关卡里不留任何能力道具，主角只能用最基础的身手
      for (const e of g.level.entities) if (e.kindName === 'power') e.dead = true;
      for (let i = 0; i < g.level.tiles.length; i++) if (g.level.tiles[i] === T.Q_POWER) g.level.tiles[i] = T.Q_PEACH;
    }
    if (opts.form) { g.player.setForm(g, opts.form, true); g.player.transformT = 0; }
    if (opts.from !== undefined) {                // 从某一列的地面上开始（只验证关卡中段的某个挑战）
      const p = g.player, lvl = g.level, tx = opts.from; let ty = lvl.h - 2;          // 找最下面一层落脚面的表面（洞窟关卡上面有洞顶，所以从下往上找）
      const feet = y => lvl.solid(tx, y) || lvl.oneWay(tx, y);
      while (ty > 1 && !(feet(ty) && !feet(ty - 1))) ty--;
      if (!feet(ty)) ty = lvl.h - 4;                                                   // 这一列是深渊：放到半空让它掉下去
      p.x = tx * 16 + 3; p.y = ty * 16 - p.h - 2; g.cam.snapTo(p.cx, p.cy);
    }
    if (opts.start) opts.start(g);
    releaseAll();
  }

  // ---------------------------------------------------------------------
  //  快照还原的自检
  // ---------------------------------------------------------------------
  /** 先做 at 个随机动作，快照，再做 n 个；然后还原快照，用同一串动作再做 n 个，逐帧比较状态摘要 */
  function audit(level, opts = {}, at = 30, n = 80, seed = 3) {
    prepare(level, { ...opts, seed });
    const acts = []; let q = seed; for (let i = 0; i < at + n; i++) { q = (Math.imul(q, 1103515245) + 12345) | 0; acts.push(ACTS[(q >>> 8) % ACTS.length]); }
    for (let i = 0; i < at; i++) act(acts[i]);
    const s = snapshot(), snapInfo = MOMO.info();
    const a = []; for (let i = at; i < at + n; i++) { act(acts[i]); a.push(digest()); }
    restore(s);
    const c = []; for (let i = at; i < at + n; i++) { act(acts[i]); c.push(digest()); }
    for (let i = 0; i < n; i++) {
      if (a[i] !== c[i]) { let j = 0; while (j < a[i].length && a[i][j] === c[i][j]) j++; return { ok: false, slice: i, snap: snapInfo, diff: a[i].slice(Math.max(0, j - 120), j + 200) + '\n      vs\n      ' + c[i].slice(Math.max(0, j - 120), j + 200) }; }
    }
    return { ok: true, slices: n, end: MOMO.info() };
  }
  function selfTest(level, seed = 7) {
    const a = audit(level, {}, 40, 60, seed);
    if (!a.ok) throw new Error('snapshot/restore mismatch: ' + a.diff);
    return 'snapshot/restore exact (' + a.slices + ' slices), ended at col ' + (a.end.x / 16).toFixed(1);
  }

  // ---------------------------------------------------------------------
  //  束搜索
  // ---------------------------------------------------------------------
  const stat = {};
  const hook = { onIter: null, every: 1 };       // 调试：每轮把束里的节点交给回调看一眼
  function resetStat() { for (const k of Object.keys(stat)) delete stat[k]; stat.deaths = []; stat.expansions = 0; stat.slices = 0; }
  function deathInfo() {
    const g = Game, p = g.player, lvl = g.level;
    let cause = 'unknown';
    if (p.y > lvl.h * 16) cause = 'pit';
    else {
      const t = lvl.tile(Math.floor(p.cx / 16), Math.floor((p.y + p.h - 2) / 16));
      if (t === T.LAVA || t === T.LAVA_DEEP) cause = 'lava'; else if (t === T.SPIKE || t === T.SPIKE_DOWN) cause = 'spikes';
      else { const e = lvl.entities.find(e => e.isEnemy && !e.dead && Math.abs(e.cx - p.cx) < 22 && Math.abs(e.cy - p.cy) < 34); if (e) cause = e.kindName; }
    }
    return { col: +(p.cx / 16).toFixed(1), row: +(p.cy / 16).toFixed(1), cause, level: lvl.def.id };
  }
  /** 默认先用窄束搜（主线够用，快）。卡住了就把束宽翻倍重搜：蹬墙跳、竖井这类挑战里「贴着墙下滑」的节点评分不高，
   *  窄束会把它们挤掉，可它们偏偏是唯一的出路。显式给了 beam 就只用那个宽度 */
  async function solve(opts) {
    const deadline = Date.now() + (opts.maxSeconds || 600) * 1000;
    let beam = opts.beam || 32, tries = 0, r;
    for (;;) {
      tries++; r = await search({ ...opts, beam, deadline });
      if (r.ok || opts.beam !== undefined || beam >= 256 || !['stalled', 'exhausted'].includes(r.status)) break;
      beam *= 2;
    }
    r.beam = beam; r.tries = tries; return r;
  }
  async function search(opts) {
    const beamSize = opts.beam, perCell = opts.perCell || 8, maxFrames = opts.maxFrames || 60 * 300, stallFrames = opts.stallFrames || 1500;
    const goals = opts.goals, t0 = Date.now(), secs = () => +((Date.now() - t0) / 1000).toFixed(1);
    const isSub = () => !!Game.level.def.meta.sub;
    resetStat(); prepare(opts.level, opts);
    const st0 = { wasMain: !isSub(), wasSub: false, t0: 0, elapsed: 0 }, gi0 = evalGoals(goals, 0, st0, 0);
    if (gi0 >= goals.length) return { ok: true, path: '', frames: 0, expansions: 0, slices: 0, seconds: 0, deaths: 0, trivial: true, verified: true };
    let beam = [{ s: snapshot(), t: 0, gi: gi0, st: st0, reach: goalProgress(goals[gi0], st0), path: '', px: Game.player.cx, py: Game.player.cy }];
    const value = n => n.gi * 1e6 + n.reach + (600 - n.py) * 0.01;      // 同样的进度下，站得高的优先（爬塔、上平台用得上）
    const motion = p => p.vx < -0.3 ? 'L' : p.vx > 0.3 ? 'R' : 'S';
    let best = -Infinity, bestAt = 0, iter = 0, status = 'stalled', msR = 0, msS = 0, msP = 0;
    while (beam.length) {
      const cands = [], seen = new Set();
      for (const node of beam) {
        for (let ai = 0; ai < ACTS.length; ai++) {
          stat.expansions++;
          let t0 = performance.now();
          restore(node.s);
          let t1 = performance.now();
          const n = act(ACTS[ai]);
          let t2 = performance.now();
          if (Game.player.state === 'dead') { const d = deathInfo(); d.t = node.t + n; stat.deaths.push(d); continue; }
          if (Game.state !== 'play') { stat.odd = (stat.odd || 0) + 1; continue; }
          const st = { wasMain: node.st.wasMain, wasSub: node.st.wasSub, t0: node.st.t0, elapsed: node.st.elapsed }, gi = evalGoals(goals, node.gi, st, node.t + n);
          const path = node.path + ai.toString(36) + (ai > 35 ? '.' : '');
          if (gi >= goals.length) {
            const res = { ok: true, path, frames: node.t + n, expansions: stat.expansions, slices: iter + 1, seconds: secs(), deaths: stat.deaths.length, strict: !!opts.strict };
            res.verified = verify(opts, path); stat.result = res; return res;
          }
          const p = Game.player;
          // 同一轮里位置和速度都相同的节点只留一个
          const kk = gi + ':' + Math.round(p.cx) + ',' + Math.round(p.cy) + ',' + Math.round(p.vx * 4) + ',' + Math.round(p.vy * 4) + ',' + p.state + (p.grounded ? 1 : 0) + p.form;
          if (seen.has(kk)) continue; seen.add(kk);
      // sig：形态和世界状态的摘要（碎片数 / 开关 / 门 / 分数档 / 浮冰）。同样的位置，世界不一样就值得各留一个。
      //   浮冰必须算进来：站在岸边"扔过冰冻弹"和"什么都没扔"的节点位置一模一样，不算的话刚扔出弹的那条线会被挤掉，永远冻不出路来
      const sig = p.form + (Game.level.roseOn ? 'r' : 'b') + (Game.level.unlocked ? 'U' : 'u') + Game.shardsGot.filter(Boolean).length + Math.min(9, (Game.score / 250) | 0)
        + 'F' + Game.level.entities.filter(e => e.isBlock && !e.dead).map(e => Math.round(e.x / 16)).sort().join('.');
          const c = { s: null, t: node.t + n, gi, st, reach: goalProgress(goals[gi], st), path, px: p.cx, py: p.cy, from: node, ai, mot: motion(p), jh: Game.in.held('jump'), sig };
          c.s = snapshot();
          msP += performance.now() - t2;
          cands.push(c); msR += t1 - t0; msS += t2 - t1;
        }
      }
      cands.sort((x, y) => value(y) - value(x) || x.t - y.t);
      // 束的筛选：32px 的格子里，按「运动方向 × 是否按着跳 × 形态和世界状态」分桶，每桶只留最好的一个，每格最多 perCell 个。
      //   必须按是否按着跳分桶：按着跳站在地上的节点松开跳之前再也跳不起来，不分桶的话它会挤掉同格子里所有其它节点
      const next = [], cells = new Map();
      for (const c of cands) {
        if (next.length >= beamSize) break;
        if (c.t > maxFrames) continue;
        const ck = c.gi + ':' + Math.floor(c.px / 32) + ':' + Math.floor(c.py / 32), cell = cells.get(ck) || { n: 0, buckets: new Set() }, bk = c.mot + (c.jh ? 'J' : 'j') + c.sig;
        if (cell.n >= perCell || cell.buckets.has(bk)) continue;
        cell.n++; cell.buckets.add(bk); cells.set(ck, cell);
        next.push(c);
      }
      beam = next; iter++;
      if (!beam.length) { status = 'exhausted'; break; }
      const top = value(beam[0]);
      if (top > best + 0.5) { best = top; bestAt = beam[0].t; } else if (beam[0].t - bestAt > stallFrames) { status = 'stalled'; break; }
      if (beam[0].t >= maxFrames) { status = 'timeout'; break; }
      if (Date.now() > opts.deadline) { status = 'walltime'; break; }
      stat.best = { gi: beam[0].gi, goals: beam[0].gi + '/' + goals.length, col: +(beam[0].px / 16).toFixed(1), row: +(beam[0].py / 16).toFixed(1), t: beam[0].t, reach: Math.round(beam[0].reach) };
      stat.slices = iter; stat.wall = secs();
      stat.ms = { restore: +msR.toFixed(0), sim: +msS.toFixed(0), snap: +msP.toFixed(0) };
      if (hook.onIter && iter % hook.every === 0) { hook.onIter(beam.map(n => ({ s: n.s, t: n.t, gi: n.gi, col: +(n.px / 16).toFixed(2), row: +(n.py / 16).toFixed(2), reach: Math.round(n.reach), path: n.path })), iter); }
      if (iter % 16 === 0) await new Promise(r => setTimeout(r, 0));
    }
    const by = {}; for (const d of stat.deaths) { const k = d.level + ' col ' + Math.round(d.col) + ' row ' + Math.round(d.row) + ' ' + d.cause; by[k] = (by[k] || 0) + 1; }
    stat.result = { ok: false, status, best: stat.best, expansions: stat.expansions, slices: iter, seconds: secs(), deaths: stat.deaths.length,
      topDeaths: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 12), path: beam[0] ? beam[0].path : '', odd: stat.odd || 0 };
    return stat.result;
  }

  // ---------------------------------------------------------------------
  //  重放
  // ---------------------------------------------------------------------
  function decode(path) { const out = []; for (const ch of path) if (ch !== '.') out.push(ACTS[parseInt(ch, 36)]); return out; }
  /** 从头按路线重放一遍，确认真的能完成全部目标 */
  function verify(opts, path) {
    prepare(opts.level, opts);
    const st = { wasMain: !Game.level.def.meta.sub, wasSub: false, t0: 0, elapsed: 0 }; let gi = 0, t = 0;
    for (const a of decode(path)) {
      t += act(a);
      if (Game.player.state === 'dead') return false;
      gi = evalGoals(opts.goals, gi, st, t);
      if (gi >= opts.goals.length) return true;
    }
    releaseAll();
    return false;
  }
  /** 从头开始（先自己 prepare），按路线重放，每 step 个动作渲染一帧并返回一次（给外面截图）。
   *  中途不松键：松了再按会多出一个"刚按下"，和搜索时的轨迹就对不上了 */
  function replay(opts, path, step) {
    prepare(opts.level, opts);
    const acts = decode(path), goals = opts.goals; let i = 0, t = 0, gi = 0;
    const st = { wasMain: !Game.level.def.meta.sub, wasSub: false, t0: 0, elapsed: 0 };
    return { total: acts.length, next() { const end = Math.min(i + step, acts.length); for (; i < end; i++) t += act(acts[i]); gi = evalGoals(goals, gi, st, t); Game.render(); return { i, total: acts.length, done: gi >= goals.length, dead: Game.player.state === 'dead', info: MOMO.info() }; } };
  }
  function describe(path) { return decode(path).map(ACT_NAME).join(' '); }

  // 渲染也会用随机数（天气、粒子）。让它用自己的随机数源，免得截一帧图就把模拟带偏
  const VIS = { s: 0x9E3779B9 };
  const visRng = () => { VIS.s = (VIS.s + 0x6D2B79F5) | 0; let t = VIS.s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rawRender = Game.render.bind(Game);
  Game.render = function () { const save = Math.random; Math.random = visRng; try { rawRender(); } finally { Math.random = save; } };

  return { solve, prepare, selfTest, audit, snapshot, restore, digest, replay, describe, verify, ACTS, stat, hook, K, act, press, releaseAll };
})();
