// 虚拟摇杆手感冒烟测试：node tools/sticktest.mjs
// 真实模式（无 ?test）加载页面，合成 PointerEvent 驱动摇杆，断言 Input 状态随拖动实时切换。
import { launch, fileUrl } from './cdp.mjs';
import { join, resolve } from 'node:path';
const root = join(import.meta.dirname, '..');
const s = await launch({ width: 1024, height: 600, scale: 2 });
let fail = 0;
const expect = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}  got=${JSON.stringify(got)}${ok ? '' : `  want=${JSON.stringify(want)}`}`);
};
try {
  await s.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await s.send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 600, deviceScaleFactor: 2, mobile: true });
  await s.goto(fileUrl(join(root, 'index.html')) + '?mute=1');
  for (let i = 0; i < 100; i++) { if (await s.eval('!!window.__ready')) break; await new Promise(r => setTimeout(r, 100)); }

  // 合成指针事件的公共脚本：返回工具函数
  await s.eval(`window.__stick = (() => {
    const zone = document.getElementById('stickZone');
    const mk = (type, x, y, id = 7) => new PointerEvent(type, {
      pointerId: id, pointerType: 'touch', isPrimary: true,
      clientX: x, clientY: y, bubbles: true, cancelable: true,
    });
    return {
      rect: () => zone.getBoundingClientRect(),
      fire: (t, x, y) => zone.dispatchEvent(mk(t, x, y)),
      st: () => ({ l: Input.held('left'), r: Input.held('right'), u: Input.held('up'), d: Input.held('down') }),
      base: () => { const b = document.getElementById('stick').style; return b.left + ',' + b.top; },
    };
  })()`);

  const zoneOk = await s.eval('__stick.rect().width > 0');
  if (!zoneOk) throw new Error('stickZone 不可见：pointer:coarse 媒体模拟未生效');

  // —— 场景 1：中央按下 → 左拖 → 不松手直接拖到右侧（核心诉求）→ 斜下 → 回中 —— //
  const p = await s.eval(`(() => { const k = __stick, r = k.rect();
    const sx = r.left + r.width / 2, sy = r.top + r.height * 0.7;
    k.fire('pointerdown', sx, sy); const grab = k.st();
    k.fire('pointermove', sx - 30, sy); const left = k.st();
    return { sx, sy, grab, left }; })()`);
  expect('按下（中心，死区）', p.grab, { l: false, r: false, u: false, d: false });
  expect('左拖 30px', p.left, { l: true, r: false, u: false, d: false });
  await s.shot(resolve(root, 'tools/out/stick-drag-left.png'));

  const q = await s.eval(`(() => { const k = __stick;
    const r = k.rect(); const sx2 = r.left + r.width / 2, sy2 = r.top + r.height * 0.7;
    k.fire('pointermove', sx2 + 30, sy2); const right = k.st();          // 不松手跨过中心到右侧
    k.fire('pointermove', sx2 + 30, sy2 + 30); const dr = k.st();        // 右下斜拖
    k.fire('pointermove', sx2, sy2); const center = k.st();              // 拉回圆心
    return { right, dr, center }; })()`);
  expect('不松手拖到右侧（跨摇杆）', q.right, { l: false, r: true, u: false, d: false });
  expect('右下斜拖（两方向同时）', q.dr, { l: false, r: true, u: false, d: true });
  expect('拉回圆心（全部回中）', q.center, { l: false, r: false, u: false, d: false });
  await s.shot(resolve(root, 'tools/out/stick-drag-right.png'));

  // —— 场景 2：松手 → 全部释放，底盘回待机位；贴边按下 → 底盘浮到手指处（钳制） —— //
  const z = await s.eval(`(() => { const k = __stick, r = k.rect();
    k.fire('pointerup', r.left + r.width / 2, r.top + r.height * 0.7); const up = k.st();
    const restBase = k.base();
    k.fire('pointerdown', r.left + 2, r.top + 2); const corner = k.st();
    const floatBase = k.base();
    k.fire('pointerup', r.left + 2, r.top + 2);
    return { up, restBase, corner, floatBase }; })()`);
  expect('松手后全部释放', z.up, { l: false, r: false, u: false, d: false });
  expect('贴边按下时底盘浮到手指处（钳制在 68,68）', z.floatBase, '68px,68px');

  await s.shot(resolve(root, 'tools/out/stick-rest.png'));

  // —— 场景 3：全屏按钮。headless Chrome 拒绝真实进入全屏（环境限制），改为验证： —— //
  //   ① 轻点按钮触发 Game.toggleFullscreen  ② fullscreenchange 事件驱动按钮文案/样式切换  //
  const fsOk = await s.eval(`(() => {
    const b = document.querySelector('button[data-act="fullscreen"]');
    if (!b || b.style.display === 'none' || !b.getBoundingClientRect().width) return false;
    window.__fsBtn = b;
    window.__fsCalls = 0;
    const orig = Game.toggleFullscreen.bind(Game);
    Game.toggleFullscreen = () => { window.__fsCalls++; return orig(); };
    return true; })()`);
  if (!fsOk) { fail++; console.log('FAIL 全屏按钮不可见或不支持'); }
  else {
    const c = await s.eval('(() => { const r = window.__fsBtn.getBoundingClientRect(); return [r.left + r.width/2, r.top + r.height/2]; })()');
    await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c[0], y: c[1] }] });
    await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await new Promise(r => setTimeout(r, 300));
    const called = await s.eval('window.__fsCalls');
    expect('轻点全屏按钮 → 触发 Game.toggleFullscreen', called, 1);
    // headless 进不了真全屏：临时遮蔽 fullscreenElement 驱动状态同步逻辑
    await s.eval(`Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: document.documentElement });
      document.dispatchEvent(new Event("fullscreenchange"))`);
    const on = await s.eval('({ label: window.__fsBtn.textContent, on: window.__fsBtn.classList.contains("on") })');
    expect('全屏状态 → 按钮变「还原」并高亮', on, { label: '还原', on: true });
    await s.shot(resolve(root, 'tools/out/stick-fullscreen-label.png'));
    await s.eval(`delete document.fullscreenElement;
      document.dispatchEvent(new Event("fullscreenchange"))`);
    const off = await s.eval('({ label: window.__fsBtn.textContent, on: window.__fsBtn.classList.contains("on") })');
    expect('还原状态 → 按钮变回「全屏」', off, { label: '全屏', on: false });
  }

  // —— 场景 4：暂停按钮（端到端：真实游戏循环里点暂停 → 暂停画面 → 再点恢复）—— //
  await s.goto(fileUrl(join(root, 'index.html')) + '?mute=1&level=1-1');
  for (let i = 0; i < 100; i++) { if (await s.eval('!!window.__ready')) break; await new Promise(r => setTimeout(r, 100)); }
  await new Promise(r => setTimeout(r, 2200));   // 等关卡牌显示完（牌显示期间暂停被忽略）
  const pauseOk = await s.eval(`(() => {
    const b = document.querySelector('button[data-act="pause"]');
    if (!b || !b.getBoundingClientRect().width) return false;
    window.__pBtn = b; window.__taps = 0;
    b.addEventListener('touchstart', () => window.__taps++, { capture: true });
    return Game.state; })()`);
  if (pauseOk !== 'play') { fail++; console.log(`FAIL 未进入关卡（state=${pauseOk}）`); }
  else {
    const tapBtn = async sel => {
      const c = await s.eval(`(() => { const r = window.__${sel}Btn.getBoundingClientRect(); return [r.left + r.width/2, r.top + r.height/2]; })()`);
      await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c[0], y: c[1] }] });
      await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await new Promise(r => setTimeout(r, 350));
    };
    await tapBtn('p');
    const paused = await s.eval('({ taps: window.__taps, state: Game.state })');
    expect('轻点暂停 → 进入暂停画面', paused, { taps: 1, state: 'pause' });
    await s.shot(resolve(root, 'tools/out/stick-pause.png'));
    await tapBtn('p');
    const resumed = await s.eval('({ taps: window.__taps, state: Game.state })');
    expect('再点暂停按钮 → 恢复游戏', resumed, { taps: 2, state: 'play' });
  }

  console.log(fail ? `\n${fail} 项失败` : '\n全部通过');
  console.log('errors:', s.errors.length); for (const e of s.errors.slice(0, 4)) console.log(' ERR', String(e).split('\n')[0]);
} finally { await s.close(); }
process.exitCode = fail ? 1 : 0;
