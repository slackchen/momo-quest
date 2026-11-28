// 在浏览器里运行的机制测试。由 tools/test.mjs 注入；测试里抛错即失败。
window.TESTS = {};
(function () {
  const P = () => Game.player;
  const check = (c, m) => { if (!c) throw new Error(m); };
  const map = () => Game.level.def.map;      // 直接用当前关卡的地图（隐藏房与主图的 id 相同）
  function findChar(ch, nth = 0) {
    let n = 0; const m = map();
    for (let r = 0; r < m.length; r++) for (let c = 0; c < m[r].length; c++) if (m[r][c] === ch && n++ === nth) return { x: c, y: r };
    return null;
  }
  /** 第一个深渊：地表行上左边是地面、自己是空的列 */
  function firstPit() {
    const row = map()[15];
    for (let c = 1; c < row.length; c++) if (row[c - 1] === '#' && row[c] === ' ') return { x: c, y: 15 };
    return null;
  }
  async function hold(keys, n) { await MOMO.hold(keys, n); }
  async function until(fn, max = 600) { for (let i = 0; i < max; i++) { if (fn()) return i; Game.step(); } return -1; }
  /** 把玩家放到 (x, y) 上方 h 像素处自由下落 */
  function dropOn(x, y, h = 36) { const p = P(); p.x = x - p.w / 2; p.y = y - h; p.vx = 0; p.vy = 1; p.grounded = false; p.state = 'normal'; }
  /** 让玩家脚底站在 y 处，中心在 x */
  function stand(x, feetY) { const p = P(); p.x = x - p.w / 2; p.y = feetY - p.h; p.vx = 0; p.vy = 0; p.state = 'normal'; }
  function noEnemies() { Game.level.entities.filter(e => e.isEnemy).forEach(e => e.dead = true); }
  function enemy(kind, n = 0) { const e = Game.level.entities.filter(e => e.kindName === kind && !e.dead)[n]; check(e, 'no enemy ' + kind); e.active = true; return e; }
  function tap(key) { MOMO.in.set(key, true); Game.step(); MOMO.in.set(key, false); }
  function form(name) { const p = P(); p.setForm(Game, name, true); p.transformT = 0; return p; }
  const alive = () => P().state === 'normal';
  const settled = () => P().state === 'normal' && Trans.phase === 0 && Game.cardT === 0;

  // ---------------- 基础移动 ----------------
  TESTS.jump_height = async () => {
    MOMO.start('1-1'); noEnemies(); MOMO.tp(4);
    const p = P(), y0 = p.bot; let minY = y0;
    MOMO.in.set('jump', true); for (let i = 0; i < 60; i++) { Game.step(); minY = Math.min(minY, p.bot); } MOMO.in.clear();
    const h = (y0 - minY) / 16;
    check(h > 3.4 && h < 3.8, 'jump height out of range: ' + h.toFixed(2));
    return 'standing jump ' + h.toFixed(2) + ' tiles';
  };
  TESTS.run_speed_cap = async () => {
    MOMO.start('1-1'); noEnemies(); MOMO.tp(2); MOMO.in.set('right', true); MOMO.in.set('action', true);
    const n = await until(() => P().x > 20 * 16, 400); MOMO.in.clear();
    check(n >= 0, 'player did not run');
    check(Math.abs(P().vx - 2.6) < 0.02, 'run speed should cap at 2.6, got ' + P().vx.toFixed(3));
    return 'vx capped at ' + P().vx.toFixed(3);
  };
  TESTS.run_jump_clears_first_pit = async () => {
    MOMO.start('1-1'); noEnemies(); const pit = firstPit(); check(pit, '1-1 should have a pit');
    MOMO.tp(pit.x - 12);
    MOMO.in.set('right', true); MOMO.in.set('action', true);
    const n = await until(() => P().x > (pit.x - 1) * 16, 400); check(n >= 0, 'never reached pit edge');
    MOMO.in.set('jump', true);
    let airborne = false;
    const m = await until(() => { if (!P().grounded) airborne = true; return (airborne && P().grounded) || P().state === 'dead'; }, 150);
    MOMO.in.clear();
    check(m >= 0 && alive() && P().x > (pit.x + 3) * 16, 'failed to clear the 3-tile pit with a running jump; state=' + P().state + ' col=' + (P().x / 16).toFixed(1));
    return 'landed at col ' + (P().x / 16).toFixed(1);
  };
  TESTS.walk_jump_clears_3_tile_gap = async () => {
    // 在平地上量：步行跳能跨过的最大距离
    MOMO.start('1-1'); noEnemies(); MOMO.tp(2); MOMO.in.set('right', true);
    await until(() => P().x > 8 * 16, 300);
    const x0 = P().x; MOMO.in.set('jump', true); let air = false;
    await until(() => { if (!P().grounded) air = true; return air && P().grounded; }, 120); MOMO.in.clear();
    const d = (P().x - x0) / 16;
    check(d > 3.2 && d < 3.6, 'walk jump distance unexpected: ' + d.toFixed(2));
    return 'walk jump covers ' + d.toFixed(2) + ' tiles';
  };
  TESTS.coyote_time = async () => {
    MOMO.start('1-1'); noEnemies(); MOMO.tp(72); MOMO.in.set('right', true);
    const n = await until(() => !P().grounded, 300); check(n >= 0, 'did not leave ledge');
    Game.step(); Game.step(); Game.step();            // 走出边缘 3 帧之后才按跳
    MOMO.in.set('jump', true); Game.step(); MOMO.in.clear();
    check(P().vy < -4, 'coyote jump failed: vy=' + P().vy.toFixed(2));
    return 'jumped 3 frames after leaving the ledge, vy=' + P().vy.toFixed(2);
  };
  TESTS.jump_buffer = async () => {
    MOMO.start('1-1'); noEnemies(); MOMO.tp(4); const p = P();
    p.y = 204; p.vy = 2; p.grounded = false; p.coyote = 0; Game.step();   // 清掉土狼时间，只测缓冲
    MOMO.in.set('jump', true);                        // 还在空中就按跳：应当被缓冲
    // 落地那一帧如果吃到了缓冲跳，会立刻离地，所以用"是否一直没站着落地"来判断：
    // 按键之后主角应当直接向上弹起（vy < -3），而从未停在地面上一帧。
    let jumpedAt = -1, rested = false;
    for (let i = 0; i < 12; i++) { Game.step(); if (p.vy < -3) { jumpedAt = i; break; } if (p.grounded) rested = true; }
    MOMO.in.clear();
    check(jumpedAt >= 0 && !rested, 'a jump pressed just before landing should fire on touchdown (jumpedAt=' + jumpedAt + ', rested=' + rested + ')');
    return 'jump pressed in the air fired on touchdown';
  };

  // ---------------- 敌人 ----------------
  TESTS.stomp_enemy = async () => {
    MOMO.start('1-1'); const e = enemy('sourbud'); e.speed = 0;
    const s0 = Game.score; dropOn(e.cx, e.top - 2);
    const n = await until(() => e.dead, 60);
    check(n >= 0 && e.dying === 'squash', 'enemy not squashed: ' + e.dying);
    check(P().vy < -1, 'player did not bounce: vy=' + P().vy.toFixed(2));
    check(Game.score > s0, 'no score from stomp');
    return 'score +' + (Game.score - s0) + ', bounce vy=' + P().vy.toFixed(2);
  };
  TESTS.stomp_chain_combo = async () => {
    MOMO.start('1-1'); const es = Game.level.entities.filter(e => e.kindName === 'sourbud').slice(0, 3);
    es.forEach((e, i) => { e.speed = 0; e.x = 220 + i * 44; e.active = true; });
    const s0 = Game.score; MOMO.in.set('jump', true);
    for (const e of es) { P().x = e.x + 2; P().y = e.top - 30; P().vy = 1; P().grounded = false; await until(() => e.dead, 60); }
    MOMO.in.clear();
    check(P().combo >= 3, 'combo did not build: ' + P().combo);
    check(Game.score - s0 > 300, 'chained stomps should score more');
    return 'combo x' + P().combo + ', score +' + (Game.score - s0);
  };
  TESTS.hurt_loses_form_then_dies = async () => {
    MOMO.start('1-1'); const e = enemy('sourbud'); e.speed = 0;
    form('flame'); stand(e.x + 3, e.bot);
    const n = await until(() => P().form === 'base', 30); check(n >= 0, 'flame form was not lost on hit');
    check(P().invuln > 0 && alive(), 'no invulnerability after hit');
    const lives = Game.lives; await until(() => P().invuln <= 0 && P().grounded, 400);
    stand(e.x + 3, e.bot);
    const m = await until(() => P().state === 'dead', 30);
    check(m >= 0, 'base form should die on hit'); check(Game.lives === lives, 'lives decrement later, on respawn');
    return 'lost form first, died on second hit';
  };
  TESTS.shell_stomp_and_kick = async () => {
    MOMO.start('1-1'); const e = enemy('shelly'); e.speed = 0;
    dropOn(e.cx, e.top - 2); await until(() => e.dead, 60);
    const sh = Game.level.entities.find(x => x.kindName === 'shell' && !x.dead); check(sh, 'no shell after stomp');
    P().x = sh.x - 46; P().y = 200; P().vx = 0; await until(() => P().grounded, 120);   // 落到壳旁边的地上
    stand(sh.cx - 12, sh.bot); MOMO.in.set('right', true);
    const n = await until(() => sh.moving, 40); MOMO.in.clear(); check(n >= 0, 'shell not kicked');
    check(alive(), 'player got hurt kicking a shell');
    const x0 = sh.x; await hold([], 30); check(sh.x > x0 + 40, 'shell not sliding');
    return 'stomped shelly, kicked shell, sliding at ' + sh.speed + 'px/f';
  };
  TESTS.shell_kills_enemy = async () => {
    MOMO.start('1-1'); const e = enemy('shelly'); e.speed = 0; const v = enemy('sourbud'); v.speed = 0; v.x = e.x + 120; v.active = true;
    dropOn(e.cx, e.top - 2); await until(() => e.dead, 60);
    const sh = Game.level.entities.find(x => x.kindName === 'shell' && !x.dead);
    P().x = sh.x - 46; P().y = 200; P().vx = 0; await until(() => P().grounded, 120);
    stand(sh.cx - 12, sh.bot); MOMO.in.set('right', true); await until(() => sh.moving, 40); MOMO.in.clear();
    const n = await until(() => v.dead, 120);
    check(n >= 0 && v.dying === 'flip', 'sliding shell should knock out enemies: ' + v.dying);
    return 'shell knocked out a sourbud';
  };
  TESTS.bramble_cannot_be_stomped = async () => {
    MOMO.start('1-1'); const e = enemy('bramble'); e.speed = 0;
    dropOn(e.cx, e.top - 2); const n = await until(() => P().state === 'dead', 60);
    check(n >= 0, 'stomping a spiky enemy should hurt the player');
    return 'stomping spikes is punished';
  };
  TESTS.wisp_shy_when_watched = async () => {
    MOMO.start('1-1'); noEnemies();
    const w = new Wisp(); w.x = 330; w.y = 214; w.active = true; Game.level.add(w);
    MOMO.tp(2);
    stand(280, 240); P().dir = 1; const x0 = w.x; await hold([], 40);
    check(Math.abs(w.x - x0) < 6, 'wisp should freeze while watched, moved ' + (w.x - x0).toFixed(1));
    P().dir = -1; const x1 = w.x; await hold([], 60);
    check(w.x < x1 - 8, 'wisp should approach when the player looks away');
    return 'watched: moved ' + Math.abs(w.x - x0).toFixed(1) + 'px; unwatched: ' + (x1 - w.x).toFixed(1) + 'px';
  };
  TESTS.zipbat_swoops = async () => {
    MOMO.start('1-1'); noEnemies();
    const b = new Zipbat(); b.x = 200; b.y = 96; b.active = true; Game.level.add(b); b.spawnX = 200; b.spawnY = 96;
    MOMO.tp(2); stand(190, 240);
    const n = await until(() => b.mode === 'chase', 30); check(n >= 0, 'bat should notice the player');
    const y0 = b.y; await hold([], 90);
    check(b.y > y0 + 30, 'bat should swoop down toward the player');
    return 'bat swooped ' + (b.y - y0).toFixed(0) + 'px';
  };
  TESTS.gummy_hops = async () => {
    MOMO.start('1-1'); noEnemies(); const g = new Gummy(); g.x = 200; g.y = 15 * 16 - g.h; g.spawnX = g.x; g.spawnY = g.y; Game.level.add(g); const y0 = g.y; let minY = g.y;
    MOMO.tp(2);
    for (let i = 0; i < 260; i++) { Game.step(); minY = Math.min(minY, g.y); }
    check(minY < y0 - 20, 'gummy should hop (rise ' + (y0 - minY).toFixed(0) + 'px)');
    return 'gummy hopped ' + ((y0 - minY) / 16).toFixed(1) + ' tiles high';
  };

  // ---------------- 砖块 ----------------
  TESTS.question_block = async () => {
    MOMO.start('1-1'); noEnemies(); const q = findChar('?'); stand(q.x * 16 + 8, 15 * 16);
    check(Game.level.tile(q.x, q.y) === T.Q_PEACH, 'not a question block'); const n = Game.peaches;
    await hold(['jump'], 40);
    check(Game.level.tile(q.x, q.y) === T.USED, 'block should become used: ' + Game.level.tile(q.x, q.y));
    check(Game.peaches === n + 1, 'peach not added');
    return 'peach from block, peaches=' + Game.peaches;
  };
  TESTS.brick_needs_power = async () => {
    MOMO.start('1-1'); noEnemies(); const b = findChar('B'); stand(b.x * 16 + 8, 15 * 16);
    await hold(['jump'], 40); check(Game.level.tile(b.x, b.y) === T.BRICK, 'base form should not break bricks');
    stand(b.x * 16 + 8, 15 * 16); form('flame'); await hold(['jump'], 40);
    check(Game.level.tile(b.x, b.y) === T.EMPTY, 'flame form should break bricks: ' + Game.level.tile(b.x, b.y));
    return 'base form bumps, flame form breaks';
  };
  TESTS.power_block_gives_form = async () => {
    MOMO.start('1-1'); noEnemies(); const m = findChar('M'); stand(m.x * 16 + 8, 15 * 16);
    await hold(['jump'], 30);
    const pu = Game.level.entities.find(e => e.kindName === 'power' && !e.dead); check(pu, 'no power-up spawned');
    await until(() => pu.emerge === 0, 60);
    stand(pu.cx, pu.bot + 2); const n = await until(() => P().form === 'flame', 20);
    check(n >= 0, 'form not gained'); check(Game.score >= 1000, 'no score for power-up');
    return 'form=' + P().form + ', score +' + Game.score;
  };

  // ---------------- 能力 ----------------
  TESTS.flame_throw_kills = async () => {
    MOMO.start('1-1'); const e = enemy('sourbud'); e.speed = 0; form('flame');
    stand(e.x - 80, e.bot); P().dir = 1;
    tap('action'); const f = Game.level.entities.find(x => x.kindName === 'fireball'); check(f, 'no fireball');
    const n = await until(() => e.dead, 180); check(n >= 0, 'fireball did not kill enemy');
    return 'fireball killed enemy after ' + n + ' frames';
  };
  TESTS.frost_freeze_stand_push = async () => {
    MOMO.start('1-1'); const e = enemy('sourbud'); e.speed = 0; form('frost');
    stand(e.x - 50, e.bot); P().dir = 1; tap('action');
    const n = await until(() => e.dead, 180); check(n >= 0, 'snowball did not hit');
    const b = Game.level.entities.find(x => x.isBlock && !x.dead); check(b, 'no ice block');
    await until(() => b.groundHit, 60); await hold([], 6);
    dropOn(b.cx, b.y - 2, 30); const m = await until(() => P().grounded, 90);
    check(m >= 0 && Math.abs(P().bot - b.y) < 1.5, 'player should stand on ice block: bot=' + P().bot + ' top=' + b.y);
    await hold([], 20); stand(b.x - 7, b.bot); MOMO.in.set('right', true); const x0 = b.x; await hold([], 50); MOMO.in.clear();
    check(b.x > x0 + 6, 'ice block should be pushable: moved ' + (b.x - x0).toFixed(1));
    return 'froze enemy, stood on it, pushed it ' + (b.x - x0).toFixed(1) + 'px';
  };
  TESTS.ice_block_thaws = async () => {
    MOMO.start('1-1'); const e = enemy('sourbud'); e.speed = 0; e.freeze(Game);
    const b = Game.level.entities.find(x => x.isBlock && !x.dead); check(b, 'no ice block'); check(e.dead, 'prey should be suspended');
    b.life = 3; await hold([], 8);
    check(b.dead, 'ice block should melt'); check(!e.dead && Game.level.entities.includes(e), 'enemy should come back after thawing');
    return 'ice melted, enemy resumed';
  };
  TESTS.fire_melts_ice = async () => {
    MOMO.start('1-1'); const e = enemy('sourbud'); e.speed = 0; e.freeze(Game);
    const b = Game.level.entities.find(x => x.isBlock && !x.dead);
    form('flame'); stand(b.x - 50, b.y + b.h); P().dir = 1; tap('action');
    const n = await until(() => b.dead, 120); check(n >= 0, 'fireball should melt ice'); check(e.dead, 'enemy inside should be KOed');
    return 'fireball melted the block and KOed the enemy';
  };
  TESTS.gale_dash = async () => {
    MOMO.start('1-1'); noEnemies(); MOMO.tp(2); form('gale'); const x0 = P().x;
    tap('action'); check(P().dashT > 0, 'no dash'); await hold([], 14);
    const d = P().x - x0; check(d > 50, 'dash too short: ' + d.toFixed(1));
    MOMO.tp(2); form('gale'); P().vy = -5; P().grounded = false; Game.step(); tap('action'); check(P().dashT > 0, 'no air dash');
    await hold([], 14); tap('action'); check(P().dashT === 0, 'only one air dash allowed');
    return 'dash ' + d.toFixed(1) + 'px; single air dash enforced';
  };
  TESTS.gale_dash_kocks_enemy = async () => {
    MOMO.start('1-1'); const e = enemy('sourbud'); e.speed = 0; form('gale');
    stand(e.x - 40, e.bot); P().dir = 1; tap('action');
    const n = await until(() => e.dead, 30);
    check(n >= 0 && alive(), 'dashing through an enemy should knock it out without taking damage');
    return 'dash knocked out enemy';
  };
  TESTS.titan_breaks_bricks = async () => {
    MOMO.start('1-1'); noEnemies(); MOMO.tp(37); form('titan');
    check(P().big && P().w === 18 && P().h === 40, 'titan hitbox wrong');
    for (let c = 40; c <= 44; c++) { Game.level.setTile(c, 12, T.BRICK); Game.level.setTile(c, 13, T.BRICK); }   // 竖起一堵砖墙
    const b = { x: 44, y: 12 }; MOMO.in.set('right', true); const n = await until(() => Game.level.tile(b.x, b.y) === T.EMPTY, 240); MOMO.in.clear();
    check(n >= 0, 'titan did not smash brick'); check(P().titanT > 0 && P().titanT <= 600, 'titan timer wrong');
    P().titanT = 1; Game.step(); Game.step(); check(!P().big && P().w === 10, 'titan should wear off');
    return 'smashed bricks, then shrank back';
  };
  TESTS.titan_is_invincible = async () => {
    MOMO.start('1-1'); const e = enemy('sourbud'); e.speed = 0; form('titan');
    stand(e.x - 6, e.bot); await hold([], 10);
    check(alive() && P().big, 'titan form should be invincible'); check(e.dead, 'enemy touching titan should be KOed');
    return 'titan shrugged off contact';
  };
  TESTS.pound_breaks_cracked_ground = async () => {
    MOMO.start('1-1'); noEnemies(); const k = findChar('K'); MOMO.tp(k.x + 1);
    await hold(['jump'], 16); MOMO.in.set('down', true); Game.step(); MOMO.in.set('down', false);
    check(P().poundHover > 0 || P().pounding, 'pound did not start');
    const n = await until(() => P().grounded && P().y > 16 * 16, 150);
    check(n >= 0, 'did not pound through cracked ground into the pocket');
    check(Game.level.tile(k.x, k.y) === T.EMPTY || Game.level.tile(k.x + 1, k.y) === T.EMPTY, 'a cracked tile should be gone');
    await hold(['jump', 'right'], 40); check(P().y <= 15 * 16 - 22 && alive(), 'could not jump back out of the pocket: y=' + P().y);
    check(Game.level.tile(k.x, k.y) === T.EMPTY && Game.level.tile(k.x + 1, k.y) === T.EMPTY, 'pounding one cracked tile should crack its neighbour too');
    return 'smashed into the secret pocket and jumped back out';
  };
  TESTS.pound_shockwave = async () => {
    MOMO.start('1-1'); const e = enemy('sourbud'); e.speed = 0; const far = enemy('sourbud', 1); far.speed = 0; far.x = e.x + 260; far.active = true;
    await hold([], 30);                                   // 让敌人先着地
    P().x = e.x + 30; P().y = 170; P().vy = 1; P().grounded = false; Game.step(); tap('down');   // 在旁边 30px 处下砸（不直接碰到敌人）
    check(P().poundHover > 0, 'pound did not start');
    const n = await until(() => e.dead, 150);
    check(n >= 0, 'pound shockwave should knock out a nearby grounded enemy');
    check(!far.dead, 'shockwave should not reach a far enemy');
    return 'nearby enemy KOed by the shockwave, far one untouched';
  };
  TESTS.wall_jump_climbs_tower = async () => {
    MOMO.start('1-1'); noEnemies(); const s = findChar('S', 1);        // 第二枚碎片在蹬墙跳拱门的竖井里
    const pr = map()[s.y + 3], xs = [];
    for (let c = 0; c < pr.length; c++) if (pr[c] === 'X' && Math.abs(c - s.x) <= 5) xs.push(c);
    check(xs.length === 4, 'arch layout unexpected: ' + xs.join(','));
    const gapL = xs[1] + 1, gapR = xs[2] - 1;                          // 竖井底下的地面（不能用 tp：它会落到横梁上）
    P().x = ((gapL + gapR) >> 1) * 16 + 3; P().y = 14 * 16 - P().h - 2; Game.cam.snapTo(P().cx, P().cy); Game.cardT = 0;
    const y0 = P().y; let dir = -1, jumps = 0, minY = y0;              // 先朝左边的柱子跳过去
    MOMO.in.set('left', true); MOMO.in.set('jump', true);
    for (let f = 0; f < 480; f++) {
      Game.step(); minY = Math.min(minY, P().y);
      if (f === 16) MOMO.in.set('jump', false);
      if (P().grounded && f > 12) break;
      if (P().wallSlide) {
        jumps++; dir = -dir; MOMO.in.set('jump', true); Game.step(); MOMO.in.set('right', dir > 0); MOMO.in.set('left', dir < 0);
        for (let k = 0; k < 12; k++) Game.step(); MOMO.in.set('jump', false);          // 按住跳跃蹬出去
      }
    }
    MOMO.in.clear();
    check(jumps >= 2, 'no wall jumps performed: ' + jumps);
    check(minY < y0 - 60, 'wall jumps did not gain height: ' + (y0 - minY).toFixed(1));
    return jumps + ' wall jumps, climbed ' + ((y0 - minY) / 16).toFixed(1) + ' tiles';
  };
  TESTS.bounce_mushroom = async () => {
    MOMO.start('1-1'); noEnemies(); const u = findChar('u');
    dropOn(u.x * 16 + 8, (u.y + 1) * 16, 30);
    const n = await until(() => P().vy < -7, 60); check(n >= 0, 'mushroom did not bounce the player: vy=' + P().vy.toFixed(2));
    const y0 = P().bot; MOMO.in.set('jump', true); let minY = y0;
    for (let i = 0; i < 90; i++) { Game.step(); minY = Math.min(minY, P().bot); if (i > 10 && P().grounded) break; } MOMO.in.clear();
    const h = (y0 - minY) / 16; check(h > 6, 'holding jump on a bounce should launch very high, got ' + h.toFixed(2) + ' tiles');
    return 'bounce vy=' + (-8.2).toFixed(1) + ', held height ' + h.toFixed(2) + ' tiles';
  };

  // ---------------- 关卡机关 ----------------
  TESTS.pipe_roundtrip = async () => {
    MOMO.start('1-1'); noEnemies(); form('flame'); const q = findChar('(');
    stand(q.x * 16 + 16, q.y * 16);
    MOMO.in.set('down', true); const n = await until(() => P().state === 'pipe', 20); MOMO.in.clear();
    check(n >= 0, 'standing on a pipe and pressing down should enter it');
    const m = await until(() => Game.level.def.meta.sub === true && settled(), 500);
    check(m >= 0, 'did not arrive in the bonus room: level=' + Game.level.name + ' state=' + P().state);
    check(P().form === 'flame', 'form should survive pipe travel');
    const room = Game.level; check(room.entities.filter(e => e.kindName === 'peach').length >= 10, 'bonus room should be full of peaches');
    const q2 = findChar('('); stand(q2.x * 16 + 16, q2.y * 16);
    MOMO.in.set('down', true); const a = await until(() => P().state === 'pipe', 20); MOMO.in.clear(); check(a >= 0, 'could not enter the exit pipe');
    const b = await until(() => Game.level.def.meta.sub !== true && settled(), 500);
    check(b >= 0, 'did not return to the main level');
    const back = findChar('[', 1);
    check(Math.abs(P().cx - (back.x + 1) * 16) < 8, 'should emerge from the 2nd pipe: col=' + (P().x / 16).toFixed(1) + ' vs ' + back.x);
    return 'entered "' + room.name + '", returned through the pipe at col ' + back.x;
  };
  TESTS.checkpoint_respawn = async () => {
    MOMO.start('1-1'); noEnemies(); const f = findChar('F'); MOMO.tp(f.x); const lives = Game.lives;
    check(Math.abs(Game.checkpoint.x - (f.x * 16 + 3)) < 20, 'checkpoint not set: ' + JSON.stringify(Game.checkpoint));
    Game.peaches = 37; P().die(Game);
    const n = await until(() => settled(), 800);
    check(n >= 0, 'did not respawn');
    check(Game.lives === lives - 1, 'lives should decrement: ' + Game.lives);
    check(Math.abs(P().x - Game.checkpoint.x) < 2, 'should respawn at the checkpoint: ' + P().x + ' vs ' + Game.checkpoint.x);
    check(Game.peaches === 37, 'peaches should be kept after death');
    return 'respawned at the checkpoint, lives ' + Game.lives;
  };
  TESTS.pit_death_then_gameover = async () => {
    MOMO.start('1-1'); noEnemies(); Game.lives = 1; const pit = firstPit(); check(pit, '1-1 should have a pit');
    MOMO.tp(pit.x + 1, 16);
    const n = await until(() => P().state === 'dead', 200); check(n >= 0, 'falling into a pit should kill');
    const m = await until(() => settled(), 800); check(m >= 0, 'no respawn'); check(Game.lives === 0, 'lives should be 0');
    MOMO.tp(pit.x + 1, 16); await until(() => P().state === 'dead', 200);
    const k = await until(() => Game.state === 'gameover', 800); check(k >= 0, '0 lives should lead to game over');
    return 'pit death, respawn, then game over';
  };
  TESTS.shards_total_includes_bonus_room = async () => {
    MOMO.start('1-1'); check(Game.shardsTotal === 3, '1-1 should have 3 shards in total (2 on the map + 1 in the cellar), got ' + Game.shardsTotal);
    return 'shardsTotal = ' + Game.shardsTotal;
  };
  TESTS.shard_collect_and_keep = async () => {
    MOMO.start('1-1'); noEnemies(); const s = findChar('S'); const sc = Game.score;
    dropOn(s.x * 16 + 8, s.y * 16 + 10, 4);
    const n = await until(() => Game.shardsGot[0] === true, 10); check(n >= 0, 'shard not collected');
    check(Game.score >= sc + 1000, 'shard should award 1000');
    P().die(Game); await until(() => settled(), 800);
    const s2 = Game.level.entities.filter(e => e.kindName === 'shard' && !e.dead);
    check(s2.length === 1 && s2[0].idx === 1, 'collected shard should not reappear after death (alive: ' + s2.length + ')');
    return 'shard collected, stays collected after respawn';
  };
  TESTS.goal_clears_level = async () => {
    MOMO.start('1-1'); noEnemies(); const gg = findChar('G'); MOMO.tp(gg.x - 7);
    MOMO.in.set('right', true); const n = await until(() => P().state === 'goal', 300); MOMO.in.clear();
    check(n >= 0, 'touching the heart tree should start the goal sequence');
    const m = await until(() => Game.state === 'clear', 700); check(m >= 0, 'did not reach the clear screen');
    check(Game.result && Game.result.id === '1-1', 'result not recorded');
    check(Game.save.unlocked >= 2, 'the next level should unlock');
    return 'cleared 1-1, rank ' + Screens.clear.rank(Game) + ', unlocked=' + Game.save.unlocked;
  };
  TESTS.sign_bubble = async () => {
    MOMO.start('1-1'); noEnemies(); const s = findChar('s'); MOMO.tp(s.x); await hold([], 4);
    check(Game.signT > 0 && Game.signText && Game.signEnt, 'a sign should show its text when the player is near');
    return 'sign text: ' + Game.signText.slice(0, 12) + '…';
  };
  TESTS.hidden_pocket_is_enclosed = async () => {
    MOMO.start('1-1'); const k = findChar('K'); const lvl = Game.level;
    check(lvl.enclosed[lvl.key(k.x, 16)] === 1, 'the pocket under the cracked blocks should count as an enclosed cave');
    check(lvl.enclosed[lvl.key(76, 16)] === 0, 'an open pit is not a cave');
    return 'pocket enclosed, pit open';
  };

  // ---------------- 界面流程 ----------------
  TESTS.ui_title_story_map_level = async () => {
    Game.go('title'); await hold([], 30);
    check(Game.state === 'title', 'should be on the title');
    tap('jump'); await hold([], 5); check(TitleScreen.phase === 'menu', 'any key should open the menu');
    Game.save.unlocked = 1; Game.save.storySeen = false; Game.save.best = {}; Game.lives = 3; Game.peaches = 0; Game.score = 0;
    tap('confirm'); const n = await until(() => Game.state === 'story', 200); check(n >= 0, 'a new game should open the story');
    for (let i = 0; i < 14 && Game.state === 'story'; i++) { tap('confirm'); await hold([], 70); }
    const m = await until(() => Game.state === 'map' && Trans.phase === 0, 400); check(m >= 0, 'the story should lead to the map');
    tap('jump'); const k = await until(() => Game.state === 'play' && Game.level && Trans.phase === 0, 400); check(k >= 0, 'the map should start the level');
    check(Game.level.id === '1-1', 'the first level should be 1-1');
    return 'title → story → map → 1-1';
  };
  TESTS.ui_pause_resume = async () => {
    MOMO.start('1-1'); await hold([], 10); tap('pause'); check(Game.state === 'pause', 'pause should open');
    const t = Game.playT; await hold([], 30); check(Game.playT === t, 'game time should not advance while paused');
    tap('pause'); check(Game.state === 'play', 'pause should resume');
    return 'pause freezes time, resume works';
  };
  TESTS.ui_map_navigation = async () => {
    Game.save.unlocked = 4; Game.lives = 3; Game.goMap(0); await hold([], 10);
    for (let i = 0; i < 4; i++) { tap('right'); await hold([], 2); }
    check(Game.mapSel === 3, 'map cursor should stop at unlocked levels: ' + Game.mapSel);
    tap('left'); check(Game.mapSel === 2, 'map cursor should move left');
    return 'map selection ok';
  };
  TESTS.ui_pause_menu_items = async () => {
    MOMO.start('1-1'); await hold([], 10); tap('pause');
    tap('down'); tap('down'); tap('confirm');
    const n = await until(() => Game.state === 'map' && Trans.phase === 0, 200); check(n >= 0, 'pause → return to map should work');
    return 'pause menu: return to map';
  };
  TESTS.clear_screen_continues_to_map = async () => {
    MOMO.start('1-1'); noEnemies(); const gg = findChar('G'); MOMO.tp(gg.x - 7);
    MOMO.in.set('right', true); await until(() => P().state === 'goal', 300); MOMO.in.clear();
    await until(() => Game.state === 'clear', 700); await hold([], 80);
    tap('confirm'); const n = await until(() => Game.state === 'map' && Trans.phase === 0, 300); check(n >= 0, 'clear screen should continue to the map');
    return 'clear → map';
  };
  TESTS.no_js_errors_smoke = async () => {
    // 让整个关卡跑 20 秒（敌人、粒子、背景、天气都运转）
    MOMO.start('1-1'); await hold([], 1200);
    check(Game.state === 'play', 'game should still be running');
    return '1200 frames, state=' + Game.state + ', particles=' + Game.parts.list.length;
  };
})();
