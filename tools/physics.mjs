// 手感量化：在真实浏览器里实测跳跃高度 / 距离 / 各形态参数
import { launch, fileUrl } from './cdp.mjs';
import { join } from 'node:path';
const root = join(import.meta.dirname, '..');
const s = await launch({ width: 640, height: 360 });
try {
  await s.goto(fileUrl(join(root, 'index.html')) + '?level=1-1&test=1&mute=1');
  for (let i = 0; i < 100; i++) { if (await s.eval('!!window.__ready')) break; await new Promise(r => setTimeout(r, 100)); }
  const r = await s.eval(`(async () => {
    const out = {}, T16 = 16;
    Game.level.entities.filter(e => e.isEnemy).forEach(e => e.dead = true);   // 手感测试不受敌人干扰
    const jump = async (keys, warm) => {
      MOMO.tp(2); const p = Game.player; if (warm) await MOMO.hold(warm, 90);
      for (const k of keys) MOMO.in.set(k, true);
      const y0 = p.bot, x0 = p.x; let minY = y0, apexT = 0, landT = 0, vx0 = p.vx;
      for (let i = 0; i < 120; i++) { Game.step(); if (p.bot < minY) { minY = p.bot; apexT = i; } if (i > 5 && p.grounded) { landT = i; break; } }
      MOMO.in.clear();
      return { v0: +vx0.toFixed(2), heightPx: +(y0 - minY).toFixed(1), heightTiles: +((y0 - minY) / T16).toFixed(2), apexFrames: apexT, airFrames: landT, distPx: +(p.x - x0).toFixed(1), distTiles: +((p.x - x0) / T16).toFixed(2) };
    };
    out.standJump = await jump(['jump']);
    out.walkJump = await jump(['jump', 'right'], ['right']);
    out.runJump = await jump(['jump', 'right', 'action'], ['right', 'action']);
    // 不按住跳跃（最高点前松开）
    MOMO.tp(2); { const p = Game.player, y0 = p.bot; let minY = y0; MOMO.in.set('jump', true); for (let i = 0; i < 6; i++) Game.step(); MOMO.in.set('jump', false); for (let i = 0; i < 80; i++) { Game.step(); if (p.bot < minY) minY = p.bot; if (i > 8 && p.grounded) break; } out.releaseAfter6 = +((y0 - minY) / T16).toFixed(2); MOMO.in.clear(); }
    // 速度与加速
    MOMO.tp(2); await MOMO.hold(['right'], 120); out.walkSpeed = +Game.player.vx.toFixed(2);
    MOMO.tp(2); await MOMO.hold(['right', 'action'], 120); out.runSpeed = +Game.player.vx.toFixed(2);
    for (const [name, keys, target] of [['runAccel', ['right', 'action'], 2.55], ['walkAccel', ['right'], 1.45]]) { MOMO.tp(2); const p = Game.player, x0 = p.x; keys.forEach(k => MOMO.in.set(k, true)); let n = 0; while (p.vx < target && n < 300) { Game.step(); n++; } out[name] = { frames: n, tiles: +((p.x - x0) / T16).toFixed(2) }; MOMO.in.clear(); }
    MOMO.tp(2); await MOMO.hold(['right', 'action'], 90); { const p = Game.player, x0 = p.x; MOMO.in.clear(); let n = 0; while (Math.abs(p.vx) > 0.01 && n < 300) { Game.step(); n++; } out.coastStop = { frames: n, tiles: +((p.x - x0) / T16).toFixed(2) }; }
    MOMO.tp(2); await MOMO.hold(['right', 'action'], 90); { const p = Game.player, x0 = p.x; MOMO.in.clear(); MOMO.in.set('left', true); let n = 0; while (p.vx > -1.4 && n < 300) { Game.step(); n++; } out.skidTurn = { frames: n, tiles: +((p.x - x0) / T16).toFixed(2) }; MOMO.in.clear(); }
    // 最大下落速度 & 从 4 格高落地帧数
    out.maxFall = P.POUND_FALL ? 7.2 : 0; out.params = { walk: P.WALK, run: P.RUN, jumpV: P.JUMP_V, gravHold: P.GRAV_HOLD, grav: P.GRAV, coyote: P.COYOTE, buffer: P.BUFFER };
    return out;
  })()`);
  for (const [k, v] of Object.entries(r)) console.log(k.padEnd(14), JSON.stringify(v));
  console.log('errors:', s.errors.length, s.errors.slice(0, 3));
} finally { await s.close(); }
