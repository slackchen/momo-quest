// 第二部分：用合成的小关卡测试其余机关（水、岩浆、尖刺、冰面、平台、开关、门、藤蔓、炮台、Boss……）
(function () {
  const P = () => Game.player;
  const check = (c, m) => { if (!c) throw new Error(m); };
  async function hold(keys, n) { await MOMO.hold(keys, n); }
  async function until(fn, max = 600) { for (let i = 0; i < max; i++) { if (fn()) return i; Game.step(); } return -1; }
  function dropOn(x, y, h = 36) { const p = P(); p.x = x - p.w / 2; p.y = y - h; p.vx = 0; p.vy = 1; p.grounded = false; p.state = 'normal'; }
  function stand(x, feetY) { const p = P(); p.x = x - p.w / 2; p.y = feetY - p.h; p.vx = 0; p.vy = 0; p.state = 'normal'; }
  function tap(key) { MOMO.in.set(key, true); Game.step(); MOMO.in.set(key, false); }
  const alive = () => P().state === 'normal';

  /** 造一个测试关卡：rows 自下而上给出最下面几行，整张图高 h 行 */
  function mk(id, theme, rows, meta = {}, h = 12) {
    const w = Math.max(...rows.map(r => r.length)), map = [];
    for (let r = 0; r < h; r++) { const i = r - (h - rows.length); map.push((i >= 0 ? rows[i] : '').padEnd(w, ' ')); }
    LEVELS[id] = { id, name: '测试·' + id, theme, map, meta };
    return id;
  }
  const G = n => '#'.repeat(n);

  // ---------------- 水 ----------------
  TESTS.water_swim_across = async () => {
    MOMO.start(mk('t-water', 'field', ['      A       ', '####~~~~~~~###', '####wwwwwww###', '####wwwwwww###', G(14), G(14)]));
    MOMO.tp(2); await hold(['right'], 20);
    const n = await until(() => P().inWater, 300); check(n >= 0, 'walking into the pool should enter water');
    let ok = -1;
    for (let f = 0; f < 420 && ok < 0; f++) {
      const out = P().x > 11 * 16;                       // 已经游到对岸：别再按跳，老实落地
      MOMO.in.set('right', !out); MOMO.in.set('jump', !out && f % 14 < 7); Game.step();
      if (out && P().grounded && !P().inWater && alive()) ok = f;
      if (!alive()) break;
    }
    MOMO.in.clear();
    check(ok >= 0, 'could not swim across the pool and climb out: x=' + (P().x / 16).toFixed(1) + ' state=' + P().state);
    return 'swam across and climbed out after ' + ok + ' frames';
  };
  TESTS.water_no_fall_damage_and_slow = async () => {
    MOMO.start(mk('t-water2', 'field', ['   A          ', '####~~~~~~~###', '####wwwwwww###', '####wwwwwww###', G(14), G(14)]));
    P().x = 6 * 16; P().y = 20; P().vy = 0; P().grounded = false;
    let maxVy = 0; const n = await until(() => { maxVy = Math.max(maxVy, P().vy); return P().inWater; }, 200);
    check(n >= 0, 'should fall into water');
    const y0 = P().y; await hold([], 30);
    check(P().y - y0 < 40, 'sinking in water should be slow, sank ' + (P().y - y0).toFixed(1));
    check(alive(), 'water is not lethal');
    return 'fell in, sank ' + (P().y - y0).toFixed(1) + 'px in 30 frames';
  };
  TESTS.sourfish_jumps = async () => {
    MOMO.start(mk('t-fish', 'field', ['   A   z      ', '####~~~~~~~###', '####wwwwwww###', '####wwwwwww###', G(14), G(14)]));
    const f = Game.level.entities.find(e => e.kindName === 'sourfish'); check(f, 'no fish'); f.active = true;
    MOMO.tp(2);
    let minY = f.y; for (let i = 0; i < 400; i++) { Game.step(); minY = Math.min(minY, f.y); }
    check(minY < f.spawnY - 24, 'fish should leap out of the water: ' + (f.spawnY - minY).toFixed(1));
    return 'fish leapt ' + ((f.spawnY - minY) / 16).toFixed(1) + ' tiles high';
  };
  TESTS.ice_block_floats = async () => {
    MOMO.start(mk('t-icef', 'field', ['   A          ', '####~~~~~~~###', '####wwwwwww###', '####wwwwwww###', G(14), G(14)]));
    const b = new IceBlock(6 * 16, 2 * 16, null); Game.level.add(b);
    await hold([], 150);
    const lvl = Game.level, topWater = lvl.isWater(Math.floor(b.cx / 16), Math.floor((b.y + 3) / 16)), bodyWater = lvl.isWater(Math.floor(b.cx / 16), Math.floor((b.y + 14) / 16));
    check(!topWater && bodyWater, 'ice block should float with its top above the surface: y=' + b.y.toFixed(1));
    dropOn(b.cx, b.y - 2, 30); const n = await until(() => P().grounded, 120);
    check(n >= 0 && Math.abs(P().bot - b.y) < 2, 'player should be able to stand on a floating ice block');
    return 'ice block floats (y=' + b.y.toFixed(1) + '), player stands on it';
  };

  // ---------------- 危险物 ----------------
  TESTS.lava_is_lethal = async () => {
    MOMO.start(mk('t-lava', 'castle', ['  A          ', '####______####', '####llllll####', G(14), G(14)]));
    MOMO.tp(2); MOMO.in.set('right', true); const n = await until(() => P().state === 'dead', 300); MOMO.in.clear();
    check(n >= 0, 'touching lava should be lethal');
    return 'lava kills';
  };
  TESTS.spikes_hurt = async () => {
    MOMO.start(mk('t-spike', 'castle', ['  A          ', '####^^^^^^####', G(14), G(14)]));
    MOMO.tp(2); MOMO.in.set('right', true); const n = await until(() => P().state === 'dead', 300); MOMO.in.clear();
    check(n >= 0, 'walking into spikes should hurt');
    return 'spikes hurt';
  };
  TESTS.spikes_can_be_jumped_over = async () => {
    // 尖刺放在地面那一行，下面垫实心
    MOMO.start(mk('t-spike2', 'castle', [' A            ', '#######^^^####', G(14)]));
    MOMO.tp(1); MOMO.in.set('right', true); MOMO.in.set('action', true);
    const n = await until(() => P().x > 5.3 * 16, 300); check(n >= 0, 'did not reach the spikes');
    MOMO.in.set('jump', true); let air = false;
    const m = await until(() => { if (!P().grounded) air = true; return (air && P().grounded) || !alive(); }, 120); MOMO.in.clear();
    check(m >= 0 && alive() && P().x > 10 * 16, 'a running start should clear a 3-tile spike bed: x=' + (P().x / 16).toFixed(1));
    return 'jumped over 3 tiles of spikes';
  };

  // ---------------- 冰面 ----------------
  TESTS.ice_is_slippery = async () => {
    MOMO.start(mk('t-ice', 'frost', ['A' + ' '.repeat(60), 'I'.repeat(61), G(61)]));
    MOMO.tp(2); MOMO.in.set('right', true); MOMO.in.set('action', true);
    const n = await until(() => P().x > 14 * 16, 400); check(n >= 0, 'did not run');
    const x0 = P().x; MOMO.in.clear(); let f = 0;
    while (Math.abs(P().vx) > 0.02 && f < 900) { Game.step(); f++; }
    const d = (P().x - x0) / 16;
    check(d > 2.5, 'releasing on ice should slide a long way: ' + d.toFixed(2) + ' tiles');
    return 'slid ' + d.toFixed(2) + ' tiles on ice (vs ~1 on grass)';
  };

  // ---------------- 平台 ----------------
  TESTS.moving_platform_carries_player = async () => {
    MOMO.start(mk('t-mov', 'sky', ['A            ', G(14), G(14)], { platforms: [{ x: 2, y: 5, w: 3, dx: 8, dy: 0, speed: 1, wait: 0 }] }));
    const pl = Game.level.entities.find(e => e.isPlatform); check(pl, 'no platform');
    dropOn(pl.cx, pl.y - 2, 24); const n = await until(() => P().grounded, 90); check(n >= 0, 'did not land on the platform');
    const x0 = P().x; await hold([], 60);
    check(P().x > x0 + 35, 'platform should carry the player: moved ' + (P().x - x0).toFixed(1));
    check(Math.abs(P().bot - pl.y) < 1.5, 'player should stay on top of the platform');
    return 'carried ' + (P().x - x0).toFixed(1) + 'px in 60 frames';
  };
  TESTS.moving_platform_vertical = async () => {
    MOMO.start(mk('t-mov2', 'sky', ['A            ', G(14), G(14)], { platforms: [{ x: 4, y: 5, w: 3, dx: 0, dy: -3, speed: 0.6, wait: 0 }] }));
    const pl = Game.level.entities.find(e => e.isPlatform);
    dropOn(pl.cx, pl.y - 2, 24); await until(() => P().grounded, 90);
    const y0 = P().y; await hold([], 80);
    check(P().y < y0 - 20, 'rising platform should lift the player: ' + (y0 - P().y).toFixed(1));
    return 'lifted ' + (y0 - P().y).toFixed(1) + 'px';
  };
  TESTS.falling_platform_collapses = async () => {
    MOMO.start(mk('t-fall', 'sky', ['A            ', G(14), G(14)], { platforms: [{ x: 4, y: 5, w: 3, fall: true }] }));
    const pl = Game.level.entities.find(e => e.isPlatform);
    dropOn(pl.cx, pl.y - 2, 24); await until(() => P().grounded, 90);
    const n = await until(() => pl.state === 'fall', 80); check(n >= 0, 'platform should collapse after being stood on');
    const m = await until(() => pl.dead, 400); check(m >= 0, 'fallen platform should disappear');
    return 'platform shook, fell and disappeared';
  };
  TESTS.crumble_tiles_break_and_return = async () => {
    MOMO.start(mk('t-crum', 'cave', ['   A         ', '###%%%%%%%###', G(14)]));
    const lvl = Game.level, R = 10; stand(6 * 16 + 8, R * 16);      // 这张 12 行的图里易碎砖在第 10 行
    const solid0 = lvl.oneWay(6, R); check(solid0, 'crumble tile should start solid');
    const n = await until(() => !lvl.oneWay(6, R), 80); check(n >= 0, 'crumble tile should break after being stood on');
    // 砖块碎掉后主角落到下面一层的地面上；再用旁边一块没被踩的砖验证"过一段时间会复原"
    await until(() => P().grounded, 60);
    Game.level.touchCrumble(3, R, Game);
    const a = await until(() => !Game.level.oneWay(3, R), 80); check(a >= 0, 'touched crumble tile should break');
    const m = await until(() => Game.level.oneWay(3, R), 400); check(m >= 0, 'crumble tile should come back after a while');
    return 'crumbled after ' + n + ' frames, returned after ' + m + ' more';
  };
  TESTS.drop_through_one_way_platform = async () => {
    MOMO.start(mk('t-drop', 'field', ['             ', '   =======   ', '             ', '             ', G(14)]));
    stand(7 * 16 + 8, 8 * 16);
    const w = await until(() => P().grounded, 40); check(w >= 0, 'should be standing on the platform');
    MOMO.in.set('down', true); Game.step(); MOMO.in.set('jump', true); Game.step(); MOMO.in.clear();
    const n = await until(() => P().grounded && P().bot === 11 * 16 && P().y > 9 * 16, 120);
    check(n >= 0, 'down + jump should drop through a one-way platform: bot=' + P().bot);
    return 'dropped through to the ground';
  };

  // ---------------- 开关 / 门 / 藤蔓 ----------------
  TESTS.switch_toggles_blocks = async () => {
    MOMO.start(mk('t-sw', 'castle', ['            QQQ ', ' A        PPP   ', '######&#########', G(16), G(16)], { blueFirst: false }));
    const lvl = Game.level;
    check(lvl.solid(10, 8) && !lvl.solid(13, 7), 'rose blocks should start solid, blue ghostly');
    const sw = Game.level.entities.find(e => e.kindName === 'switch'); dropOn(sw.cx, sw.top - 2, 30);
    const n = await until(() => !lvl.roseOn, 60); check(n >= 0, 'stomping the switch should toggle blocks');
    check(!lvl.solid(10, 8) && lvl.solid(13, 7), 'after pressing: blue solid, rose ghostly');
    lvl.switchTimer = 2; await hold([], 6);
    check(lvl.roseOn, 'blocks should revert when the timer runs out');
    return 'rose → blue → rose';
  };
  TESTS.key_opens_door = async () => {
    MOMO.start(mk('t-key', 'castle', ['      k   D   ', ' A        D    ', '###############', G(15), G(15)]));
    const lvl = Game.level; check(lvl.solid(10, 9) && lvl.solid(10, 10), 'door should block');
    MOMO.tp(2); MOMO.in.set('right', true);
    const n = await until(() => P().x > 11.5 * 16, 400); MOMO.in.clear();
    check(n >= 0, 'picking up the key should let the player pass the door: x=' + (P().x / 16).toFixed(1));
    return 'key collected, door opened';
  };
  TESTS.vine_climb = async () => {
    MOMO.start(mk('t-vine', 'field', ['     S        ', '     |        ', '     |        ', '     |        ', '     |        ', '  A  |        ', G(14)]));
    MOMO.tp(5); const y0 = P().y;
    MOMO.in.set('up', true); const n = await until(() => P().state === 'climb', 20);
    check(n >= 0, 'pressing up at a vine should start climbing');
    await hold([], 200); MOMO.in.clear();
    check(P().y < y0 - 4 * 16, 'should climb up the vine: ' + ((y0 - P().y) / 16).toFixed(1) + ' tiles');
    check(Game.shardsGot[0], 'should reach the shard at the top');
    return 'climbed ' + ((y0 - P().y) / 16).toFixed(1) + ' tiles and grabbed the shard';
  };

  // ---------------- 炮台 / 火轮 / 喷火口 / 落石 ----------------
  TESTS.cannon_fires_and_bullet_is_stompable = async () => {
    MOMO.start(mk('t-can', 'castle', ['A        c    ', '###############', G(15), G(15)]));
    const c = Game.level.entities.find(e => e.kindName === 'cannon'); c.active = true;
    const n = await until(() => Game.level.entities.some(e => e.kindName === 'bullet' && !e.dead), 260);
    check(n >= 0, 'cannon should fire when the player is in range');
    const b = Game.level.entities.find(e => e.kindName === 'bullet' && !e.dead);
    await until(() => b.x < 80, 80);                       // 等炮弹飞离炮口
    P().x = b.x + 2 * 2.3; P().y = b.y - 30; P().vx = 0; P().vy = 2; P().grounded = false; P().invuln = 200;   // 落点稍微提前一点
    const m = await until(() => b.dead, 60);
    check(m >= 0 && b.dying === 'flip', 'stomping a bullet should knock it out: ' + b.dying);
    return 'cannon fired after ' + n + ' frames; bullet stomped';
  };
  TESTS.firebar_burns = async () => {
    MOMO.start(mk('t-fire', 'castle', ['   A     n     ', '###############', G(15), G(15)]));
    const fb = Game.level.entities.find(e => e.kindName === 'firebar'); fb.active = true;
    MOMO.tp(3); MOMO.in.set('right', true); const n = await until(() => !alive(), 400); MOMO.in.clear();
    check(n >= 0, 'walking into a firebar should hurt');
    return 'firebar is dangerous';
  };
  TESTS.firejet_burns_periodically = async () => {
    MOMO.start(mk('t-jet', 'castle', ['  A     q      ', '###############', G(15), G(15)]));
    MOMO.tp(2); MOMO.tp(7); const n = await until(() => !alive(), 260);
    check(n >= 0, 'standing on a fire jet when it erupts should hurt');
    return 'fire jet erupted and hit the player';
  };
  TESTS.stalactite_drops = async () => {
    MOMO.start(mk('t-stal', 'cave', ['XXXXXXXXXXXXXX', '      x       ', '              ', '              ', '  A          ', G(14), G(14)]));
    const st = Game.level.entities.find(e => e.kindName === 'stalactite'); check(st, 'no stalactite');
    MOMO.tp(2, 10); P().invuln = 600; MOMO.in.set('right', true);      // 无敌：石头砸中主角也不会打断测试
    const n = await until(() => st.state !== 'hang', 300); MOMO.in.clear();
    check(n >= 0, 'stalactite should react when the player passes beneath');
    const m = await until(() => st.dead, 200);
    check(m >= 0, 'fallen stalactite should shatter on the ground');
    return 'stalactite shook, fell and shattered';
  };

  // ---------------- 相机 ----------------
  TESTS.camera_follows_and_clamps = async () => {
    MOMO.start(mk('t-cam', 'field', ['A' + ' '.repeat(80), G(81), G(81)]));
    check(Game.cam.rx === 0, 'camera should start clamped at the left edge');
    MOMO.tp(40); await hold([], 30);
    check(Math.abs(Game.cam.rx + 240 - P().cx) < 60, 'camera should be near the player: cam=' + Game.cam.rx + ' px=' + P().cx.toFixed(0));
    MOMO.tp(79); await hold([], 40);
    check(Game.cam.rx === Game.cam.maxX, 'camera should clamp at the right edge: ' + Game.cam.rx + ' vs ' + Game.cam.maxX);
    return 'camera follows and clamps';
  };

  // ---------------- Boss ----------------
  TESTS.boss_fight_can_be_won = async () => {
    MOMO.start(mk('t-boss', 'castle', ['A              E ', G(17), G(17), G(17)], { boss: true, camLock: [0, 0, 30, 12] }));
    const boss = Game.boss; check(boss, 'no boss spawned');
    check(Game.cam.lock, 'camera should be ready to lock onto the arena');
    MOMO.in.set('right', true); const a = await until(() => boss.activated, 300); MOMO.in.clear();
    check(a >= 0, 'boss should activate when the player comes near');
    await until(() => boss.state !== 'intro', 200);
    let hits = 0;
    for (let i = 0; i < 14 && boss.hp > 0; i++) {
      await until(() => boss.stun <= 0 && boss.state !== 'dying', 200);
      MOMO.in.set('jump', true); dropOn(boss.cx, boss.top - 2, 40);
      const hp = boss.hp; const n = await until(() => boss.hp < hp || P().grounded, 80);
      if (boss.hp < hp) hits++;
      await until(() => P().grounded || boss.hp <= 0, 120);
      if (i % 3 === 2) P().invuln = 200;
    }
    MOMO.in.clear();
    check(boss.hp === 0, 'boss should be defeatable by stomping: hp=' + boss.hp + ' hits=' + hits);
    const d = await until(() => Game.level.bossDefeated, 400); check(d >= 0, 'boss should be defeated');
    const c = await until(() => Game.state === 'clear', 500); check(c >= 0, 'defeating the boss should finish the level');
    check(Game.result && Game.result.boss, 'result should be flagged as a boss clear');
    return 'boss defeated with ' + hits + ' stomps → clear screen';
  };
  TESTS.boss_soak_no_errors = async () => {
    MOMO.start(mk('t-boss2', 'castle', ['A              E ', G(17), G(17), G(17)], { boss: true, camLock: [0, 0, 30, 12] }));
    const boss = Game.boss;
    MOMO.in.set('right', true); await until(() => boss.activated, 300); MOMO.in.clear();
    for (let f = 0; f < 2400 && boss.hp > 0; f++) { P().invuln = 30; P().state = 'normal'; Game.step(); if (f % 200 === 0) { P().x = 40 + (f % 160); P().y = 100; P().vy = 0; } }
    check(boss.activated, 'boss should have been active');
    return '2400 frames of boss fight without JS errors; boss state=' + boss.state;
  };

  // ---------------- 酸雾沼泽：酸水 / 酸鲤 ----------------
  TESTS.acid_dive_too_long_hurts = async () => {
    MOMO.start(mk('t-acid', 'swamp', ['   A          ', '####~~~~~~~###', '####wwwwwww###', '####wwwwwww###', G(14), G(14)]));
    P().setForm(Game, 'frost');
    dropOn(7 * 16, 60, 4);                                     // 丢进深水中央，沉到池底（整颗头没在水里）
    const n = await until(() => P().inWater && P().grounded, 300);
    check(n >= 0 && !P().headAbove, 'should sink to the bottom with the head underwater');
    await hold([], 60);
    check(P().acid > 40 && P().form === 'frost', 'first second underwater should be harmless: acid=' + P().acid.toFixed(0));
    const m = await until(() => P().form === 'base', 90);      // 潜满两秒：能力没了
    check(m >= 0, 'staying under acid for 2s should take the power away');
    check(P().acid < 20, 'timer should restart after a hit: ' + P().acid.toFixed(0));
    const d = await until(() => P().state === 'dead', 200);
    check(d >= 0, 'a second dunk should be fatal');
    return 'submerged in acid: power lost after 2s, fatal 2s later';
  };
  TESTS.acid_wading_is_slow_and_recovers = async () => {
    MOMO.start(mk('t-acid2', 'swamp', ['   A          ', '####~~~~~~~###', G(14), G(14), G(14)]));
    stand(7 * 16, 9 * 16); await hold([], 20);
    check(P().inWater && P().headAbove, 'wading in a shallow canal: body in water, head above');
    await hold([], 300); const a1 = P().acid;
    check(alive() && a1 > 30 && a1 < 60, 'head above water: timer runs at 1/8 speed, acid=' + a1.toFixed(0));
    MOMO.in.set('right', true); const o = await until(() => { if (P().inWater && P().grounded) MOMO.in.set('jump', Game.time % 12 < 6); return !P().inWater && P().grounded && P().x > 10 * 16; }, 300); MOMO.in.clear();   // 渠沿比渠底高一格，边走边跳上去
    check(o >= 0, 'should walk out of the canal');
    await hold([], 60);
    check(P().acid === 0, 'timer should drain back to 0 on dry land: ' + P().acid.toFixed(0));
    return 'waded 5s in shallow acid unharmed (acid=' + a1.toFixed(0) + '), timer recovered on land';
  };
  TESTS.acidcarp_dive_and_freeze = async () => {
    MOMO.start(mk('t-carp', 'swamp', ['   A          ', '####~~~~f~~###', '####wwwwwww###', '####wwwwwww###', G(14), G(14)]));
    const c = Game.level.entities.find(e => e.kindName === 'acidcarp'); check(c, 'no carp'); c.active = true;
    await hold([], 30);
    check(Math.abs(c.cy - (7 * 16 + 8)) < 3, 'carp should bob at the water surface: cy=' + c.cy.toFixed(1));
    dropOn(c.cx, c.top - 2, 30); const s = await until(() => P().vy < 0, 120);
    check(s >= 0 && P().form === 'base' && P().state === 'normal', 'landing on a carp should just bounce the player off');
    check(c.diveT > 0 && !c.dead, 'a stomped carp should dive instead of dying');
    stand(3 * 16, 7 * 16);                                    // 先站回岸上，不然它一浮上来又被踩下去
    const b = await until(() => c.diveT === 0, 400); check(b >= 0, 'carp should come back up after a while');
    Game.level.add(new Snowball(c.cx - 30, c.cy, 1));
    const f = await until(() => Game.level.entities.some(e => e.isBlock && !e.dead), 60);
    check(f >= 0, 'a snowball should freeze the carp');
    const blk = Game.level.entities.find(e => e.isBlock); await hold([], 90);
    check(Math.abs(blk.y - (7 * 16 - 4)) < 3, 'frozen carp should float with its top just above the surface: y=' + blk.y.toFixed(1));
    dropOn(blk.cx, blk.y - 2, 30); const g = await until(() => P().grounded, 120);
    check(g >= 0 && Math.abs(P().bot - blk.y) < 2 && !P().inWater, 'player should be able to stand on the floating ice');
    P().x = 3 * 16; P().y = 7 * 16 - 22; blk.life = 1; await hold([], 4);
    check(!c.dead && c.diveT === 0 && Math.abs(c.cy - (7 * 16 + 8)) < 4, 'thawed carp should swim again: cy=' + c.cy.toFixed(1));
    return 'carp bobs, bounces stompers, dives, freezes into a standable floe, thaws';
  };
  // 回归：岩浆关里冰块掉进岩浆时调用了一个不存在的方法，整个游戏直接崩掉
  TESTS.ice_block_vaporizes_in_lava = async () => {
    MOMO.start(mk('t-vapor', 'castle', ['  A           ', '####____######', '####llll######', G(15), G(15)]));
    const b = new IceBlock(5 * 16 + 4, 0, null); Game.level.add(b);
    const n = await until(() => b.dead, 120);
    check(n >= 0, 'an ice block that falls into lava should vaporize');
    const s = new Snowball(2 * 16, 4, 1); Game.level.add(s);
    const m = await until(() => s.dead, 120);
    check(m >= 0, 'a snowball that lands in lava should vaporize');
    return 'ice block and snowball vaporize in lava without errors';
  };
  // 回归：天空果园巨桃岛的整条设计解法。能力砖顶在离地 3 格的位置，顶出来的巨桃坐在砖顶上，
  // 得退到砖的侧面跳上去拿（原地跳 57px，砖顶 48px）；拿到之后一路向右，撞穿两根练习砖柱和石屋的砖墙拿到碎片。
  // 巨桃有 2.5 格高：屋前但凡有只留两格净空的东西（比如又一组能力砖）就会把它挡在屋外
  TESTS.sky_island_titan_fetch_and_house = async () => {
    MOMO.start('1-4', { x: 67 * 16 + 3, y: 12 * 16 }); await hold([], 40);
    const clear = c => [12, 13, 14].every(r => MOMO.tile(c, r) === 0);
    tap('jump'); await hold([], 70);                                 // 等巨桃从砖里完全冒出来、坐稳
    check(MOMO.tile(67, 12) === T.USED, 'bumping the power block from below should use it up: ' + MOMO.tile(67, 12));
    const up = Game.level.entities.find(e => e instanceof PowerUp && !e.dead);
    check(up && Math.abs(up.bot - 192) < 4 && Math.abs(up.cx - 67.5 * 16) < 6, 'the titan should sit on top of the block: ' + (up && up.cx + ',' + up.bot));
    await hold(['jump'], 40);                                     // 从正下方按住跳：头顶撞在砖底上，上不去
    const back = await until(() => P().grounded, 60);
    check(back >= 0 && P().bot === 240, 'the block top should not be reachable from directly below: bot=' + P().bot);
    await hold([], 20);
    await hold(['left'], 40);                                     // 退到砖的左侧面（离砖沿 10px，站定）
    P().x = Math.min(P().x, 66 * 16 - P().w - 10); P().vx = 0; await hold([], 6);
    await hold(['jump', 'right'], 40);                            // 侧面起跳，按住跳跃键
    const g = await until(() => P().grounded, 60);
    check(g >= 0 && P().bot === 192, 'a held jump from the side should land on the bench: bot=' + P().bot);
    await hold(['right'], 60);
    check(P().form === 'titan', 'walking along the bench should pick up the titan: ' + P().form);
    await hold(['right', 'action'], 240);                         // 一路向右：不跳，全靠撞
    check(clear(74) && clear(79) && clear(89), 'titan should smash both practice pillars and the house wall');
    check(Game.shardsGot[0], 'titan should reach the shard inside the stone house: x=' + (P().cx / 16).toFixed(1));
    return 'fetch the titan from the side of the block, smash pillars and the house wall, get the shard';
  };
  // 回归：Boss 战没打完就退出来（回地图、没命），再进别的关，头顶还挂着上一场剩下的"酸梅大王"血条。
  // Game.boss 原先只在带 Boss 的关卡里赋值，没有 Boss 的关卡不清空。生成 README 的界面画廊时截图抓到的
  TESTS.boss_bar_does_not_leak_into_other_levels = async () => {
    MOMO.start('1-6', { x: 291 * 16 + 3, y: 15 * 16 - 22 });            // 走到 Boss（第 300 列）跟前，触发开战
    const on = await until(() => Game.boss && Game.boss.activated, 60);
    check(on >= 0 && Game.boss.hp === Game.boss.maxHp, 'walking up to the boss should start the fight');
    Game.boss.hp = 2;                                                      // 打掉几滴血之后离开
    MOMO.start('1-1');
    check(Game.boss === null, 'a level without a boss must not keep the previous fight: ' + (Game.boss && Game.boss.name + ' hp=' + Game.boss.hp));
    MOMO.start('1-6b');
    check(Game.boss === null, 'the bonus room must not show a boss bar either');
    MOMO.start('1-6');
    check(Game.boss && !Game.boss.activated && Game.boss.hp === Game.boss.maxHp, 're-entering the castle should bring a fresh boss');
    return 'the boss reference is cleared outside the castle and reset on re-entry';
  };
})();
