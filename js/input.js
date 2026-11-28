// =====================================================================
//  input.js — 键盘 / 手柄 / 触屏 统一输入
// =====================================================================
'use strict';

const Input = (() => {
  const BIND = {
    left:    ['ArrowLeft', 'KeyA'],
    right:   ['ArrowRight', 'KeyD'],
    up:      ['ArrowUp', 'KeyW'],
    down:    ['ArrowDown', 'KeyS'],
    // W/↑ 故意不算跳：菜单里 ↑↓ 用来移选择，而菜单把"跳"当"确认"，混进来按一下上就选中了
    jump:    ['KeyZ', 'Space', 'KeyK'],
    action:  ['KeyX', 'KeyJ', 'KeyL', 'ShiftLeft', 'ShiftRight'],
    pause:   ['Escape', 'KeyP', 'Enter'],
    confirm: ['Enter', 'KeyZ', 'Space', 'KeyK'],
    back:    ['Escape', 'KeyX', 'KeyJ', 'Backspace'],
    fullscreen: ['KeyF'],
    mute:    ['KeyM'],
  };
  const PAD = { // 标准手柄按键
    jump: [0], action: [2, 1, 3], pause: [9], confirm: [0], back: [1],
    up: [12], down: [13], left: [14], right: [15],
  };
  const keyDown = Object.create(null), keyHit = Object.create(null), keyUp = Object.create(null);
  const padDown = Object.create(null), padHit = Object.create(null), prevPad = Object.create(null);
  const touchDown = Object.create(null), touchHit = Object.create(null);
  let anyHit = false, lastCode = null, padIndex = -1;

  const PREVENT = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyZ', 'KeyX', 'Tab', 'Backspace', 'Slash', 'Quote']);

  addEventListener('keydown', e => {
    if (PREVENT.has(e.code)) e.preventDefault();
    if (!e.repeat) { keyHit[e.code] = true; anyHit = true; lastCode = e.code; onInput && onInput(); }
    keyDown[e.code] = true;
  });
  addEventListener('keyup', e => { keyDown[e.code] = false; keyUp[e.code] = true; });
  addEventListener('blur', releaseAll);
  let onInput = null;

  function releaseAll() {
    for (const k in keyDown) keyDown[k] = false;
    for (const k in touchDown) touchDown[k] = false;
  }

  function padButton(i, b) {
    const p = navigator.getGamepads && navigator.getGamepads()[i];
    return p ? (p.buttons[b] ? p.buttons[b].pressed : false) : false;
  }
  function padAxis(i, n) {
    const p = navigator.getGamepads && navigator.getGamepads()[i];
    return p && p.axes[n] !== undefined ? p.axes[n] : 0;
  }

  const api = {
    BIND,
    /** 用户任意输入的回调（用于启动音频等） */
    set onInput(fn) { onInput = fn; },
    get lastCode() { return lastCode; },
    held(a) {
      const ks = BIND[a]; if (ks) for (const k of ks) if (keyDown[k]) return true;
      return !!(padDown[a] || touchDown[a]);
    },
    pressed(a) {
      const ks = BIND[a]; if (ks) for (const k of ks) if (keyHit[k]) return true;
      return !!(padHit[a] || touchHit[a]);
    },
    released(a) {
      const ks = BIND[a]; if (ks) for (const k of ks) if (keyUp[k]) return true;
      return false;
    },
    get any() { return anyHit; },
    /** 左右方向：-1 / 0 / 1（触屏与手柄取最值） */
    axisX() { return (api.held('right') ? 1 : 0) - (api.held('left') ? 1 : 0); },
    axisY() { return (api.held('down') ? 1 : 0) - (api.held('up') ? 1 : 0); },
    releaseAll,
    /** 每帧逻辑更新前调用：轮询手柄 */
    poll() {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let active = -1;
      for (let i = 0; i < pads.length; i++) {
        const p = pads[i]; if (!p) continue;
        let any = false;
        for (const b of p.buttons) if (b.pressed) any = true;
        if (any || i === padIndex) { active = i; break; }
      }
      for (const a in PAD) {
        let v = false;
        if (active >= 0) {
          for (const b of PAD[a]) if (padButton(active, b)) v = true;
          if (a === 'left' && padAxis(active, 0) < -0.45) v = true;
          if (a === 'right' && padAxis(active, 0) > 0.45) v = true;
          if (a === 'up' && padAxis(active, 1) < -0.5) v = true;
          if (a === 'down' && padAxis(active, 1) > 0.5) v = true;
        }
        padHit[a] = v && !prevPad[a];
        if (v && !prevPad[a]) { anyHit = true; onInput && onInput(); }
        prevPad[a] = v; padDown[a] = v;
      }
      padIndex = active;
    },
    /** 每帧结束时调用 */
    endFrame() {
      for (const k in keyHit) delete keyHit[k];
      for (const k in keyUp) delete keyUp[k];
      for (const k in padHit) delete padHit[k];
      for (const k in touchHit) delete touchHit[k];
      anyHit = false;
    },
    /** 触屏 / 自动化测试：直接写入虚拟按键 */
    setTouch(action, v) {
      if (v && !touchDown[action]) touchHit[action] = true;
      touchDown[action] = !!v;
      if (v) { anyHit = true; onInput && onInput(); }
    },
    clearTouch() { for (const k in touchDown) touchDown[k] = false; },
  };
  return api;
})();
