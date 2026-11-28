// =====================================================================
//  audio.js — WebAudio 程序化芯片音频：音效合成 + 音乐音序引擎
//  没有任何外部音频文件，所有声音都是实时合成的。
// =====================================================================
'use strict';

const AudioSys = (() => {
  let ac = null, master, sfxBus, musBus, delayNode, noiseBuf, comp;
  let unlocked = false, muted = false;
  const T0 = 0.004;

  function ensure() {
    if (ac) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ac = new AC();
    comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.6;
    comp.connect(master); master.connect(ac.destination);
    sfxBus = ac.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(comp);
    musBus = ac.createGain(); musBus.gain.value = 0.55; musBus.connect(comp);
    // 回声（洞窟音乐用）
    delayNode = ac.createDelay(0.6); delayNode.delayTime.value = 0.28;
    const fb = ac.createGain(); fb.gain.value = 0.32;
    delayNode.connect(fb); fb.connect(delayNode);
    const wet = ac.createGain(); wet.gain.value = 0.35; delayNode.connect(wet); wet.connect(musBus);
    // 噪声缓冲
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 1.2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // 脉冲波（占空比 12.5% / 25% / 50%）
    for (const duty of [0.125, 0.25, 0.5]) {
      const n = 32, re = new Float32Array(n), im = new Float32Array(n);
      for (let k = 1; k < n; k++) { re[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty); im[k] = 0; }
      PULSES[duty] = ac.createPeriodicWave(re, im);
    }
    return true;
  }
  const PULSES = {};

  function unlock() {
    if (!ensure()) return;
    if (ac.state === 'suspended') ac.resume();
    unlocked = true;
    Music.resume();
  }
  function toggleMute() { muted = !muted; if (master) master.gain.setTargetAtTime(muted ? 0 : 0.6, ac.currentTime, 0.02); return muted; }

  // ---------------- 合成原语 ----------------
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  function osc(type, f, t) {
    const o = ac.createOscillator();
    if (PULSES[type]) { o.setPeriodicWave(PULSES[type]); } else o.type = type;
    o.frequency.setValueAtTime(f, t);
    return o;
  }
  function env(t, dur, vol, attack = T0, release = 0.05, decay = 0, sus = 1) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    const end = Math.max(t + attack + 0.005, t + dur);
    if (decay > 0 && sus < 1) {
      g.gain.setTargetAtTime(vol * sus, t + attack, decay);
      g.gain.setValueAtTime(vol * sus, end);
    } else g.gain.setValueAtTime(vol, end);
    g.gain.exponentialRampToValueAtTime(0.0001, end + release);
    return g;
  }
  /** 单音：type 为 'p12'|'p25'|'p50'|'tri'|'sine'|'square'|'saw'，f1 为滑向的目标频率 */
  function tone(t, dur, o = {}) {
    const type = o.type || 'square', f0 = o.f0 || 440, f1 = o.f1, vol = o.vol === undefined ? 0.2 : o.vol;
    const os = osc(type === 'p12' ? 0.125 : type === 'p25' ? 0.25 : type === 'p50' ? 0.5 : type, f0, t);
    if (f1) { if (o.linear) os.frequency.linearRampToValueAtTime(f1, t + dur); else os.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); }
    if (o.vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = o.vib; lg.gain.value = o.vibDepth || 5; l.connect(lg); lg.connect(os.frequency); l.start(t); l.stop(t + dur + 0.2); }
    const g = env(t, dur, vol, o.attack === undefined ? T0 : o.attack, o.release === undefined ? 0.05 : o.release, o.decay || 0, o.sus === undefined ? 1 : o.sus);
    os.connect(g); g.connect(o.dest || sfxBus);
    if (o.echo) g.connect(delayNode);
    os.start(t); os.stop(t + dur + (o.release || 0.05) + 0.05);
  }
  function noise(t, dur, o = {}) {
    const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = o.filter || 'bandpass'; f.frequency.setValueAtTime(o.f0 || 1000, t); if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + dur); f.Q.value = o.q || 1;
    const g = env(t, dur, o.vol === undefined ? 0.2 : o.vol, o.attack === undefined ? T0 : o.attack, o.release === undefined ? 0.03 : o.release);
    src.connect(f); f.connect(g); g.connect(o.dest || sfxBus);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.1);
  }
  function arp(t, notes, step, o = {}) { notes.forEach((n, i) => tone(t + i * step, o.dur || step * 1.6, { ...o, f0: typeof n === 'string' ? n : mtof(n) })); }
  function sweep(t, dur, o) { tone(t, dur, { ...o, dest: sfxBus }); }

  // ---------------- 音效表 ----------------
  const SFX = {
    jump: (t, v) => { sweep(t, 0.16, { type: 'square', f0: 300, f1: 780, vol: 0.16 * v, release: 0.04 }); sweep(t, 0.1, { type: 'p25', f0: 600, f1: 1560, vol: 0.05 * v, release: 0.03 }); },
    walljump: (t, v) => { sweep(t, 0.14, { type: 'square', f0: 420, f1: 980, vol: 0.15 * v, release: 0.04 }); noise(t, 0.08, { f0: 2400, vol: 0.1 * v }); },
    land: (t, v) => { noise(t, 0.07, { filter: 'lowpass', f0: 500, vol: 0.16 * v }); sweep(t, 0.06, { type: 'tri', f0: 150, f1: 70, vol: 0.12 * v }); },
    stomp: (t, v) => { sweep(t, 0.1, { type: 'square', f0: 520, f1: 160, vol: 0.2 * v, release: 0.03 }); noise(t + 0.02, 0.08, { f0: 900, vol: 0.14 * v }); },
    kick: (t, v) => { sweep(t, 0.09, { type: 'square', f0: 700, f1: 240, vol: 0.16 * v, release: 0.03 }); noise(t, 0.06, { f0: 3000, vol: 0.1 * v }); },
    bump: (t, v) => { sweep(t, 0.07, { type: 'square', f0: 160, f1: 90, vol: 0.18 * v, release: 0.03 }); noise(t, 0.04, { filter: 'lowpass', f0: 600, vol: 0.1 * v }); },
    break: (t, v) => { noise(t, 0.2, { f0: 1800, f1: 400, vol: 0.28 * v, q: 0.6 }); arp(t, [52, 45, 40], 0.03, { type: 'square', vol: 0.08 * v, dur: 0.06, f0: undefined }); },
    peach: (t, v) => { arp(t, [83, 88], 0.06, { type: 'p50', vol: 0.16 * v, dur: 0.1, release: 0.12 }); },
    shard: (t, v) => { arp(t, [79, 83, 86, 91, 95], 0.07, { type: 'p25', vol: 0.15 * v, dur: 0.14, release: 0.25 }); tone(t + 0.36, 0.3, { type: 'sine', f0: mtof(98), vol: 0.12 * v, release: 0.3 }); },
    oneup: (t, v) => { arp(t, [76, 79, 83, 88, 91, 95], 0.07, { type: 'p25', vol: 0.15 * v, dur: 0.1, release: 0.14 }); },
    power: (t, v) => { for (let i = 0; i < 10; i++) tone(t + i * 0.035, 0.08, { type: 'p25', f0: mtof(60 + i * 2 + (i > 5 ? 2 : 0)), vol: 0.15 * v, release: 0.03 }); tone(t + 0.36, 0.25, { type: 'p50', f0: mtof(88), vol: 0.12 * v, release: 0.2 }); },
    shrink: (t, v) => { for (let i = 0; i < 8; i++) tone(t + i * 0.04, 0.07, { type: 'p25', f0: mtof(90 - i * 3), vol: 0.13 * v, release: 0.03 }); },
    hurt: (t, v) => { sweep(t, 0.12, { type: 'saw', f0: 420, f1: 160, vol: 0.14 * v }); sweep(t + 0.1, 0.2, { type: 'square', f0: 300, f1: 90, vol: 0.16 * v }); },
    die: (t, v) => { arp(t, [79, 76, 72, 67, 64, 60, 55, 48], 0.1, { type: 'p25', vol: 0.16 * v, dur: 0.12, release: 0.1 }); },
    dash: (t, v) => { noise(t, 0.18, { f0: 600, f1: 4200, vol: 0.22 * v, q: 1.2 }); sweep(t, 0.1, { type: 'p12', f0: 300, f1: 900, vol: 0.07 * v }); },
    fire: (t, v) => { sweep(t, 0.12, { type: 'square', f0: 900, f1: 300, vol: 0.12 * v, release: 0.03 }); noise(t, 0.08, { f0: 2000, vol: 0.06 * v }); },
    fire_pop: (t, v) => { noise(t, 0.12, { f0: 1500, f1: 300, vol: 0.16 * v }); },
    ice_throw: (t, v) => { sweep(t, 0.1, { type: 'p12', f0: 1200, f1: 2400, vol: 0.09 * v, release: 0.05 }); noise(t, 0.08, { filter: 'highpass', f0: 5000, vol: 0.05 * v }); },
    ice_pop: (t, v) => { arp(t, [100, 96, 91], 0.03, { type: 'sine', vol: 0.1 * v, dur: 0.08, release: 0.08 }); noise(t, 0.06, { filter: 'highpass', f0: 6000, vol: 0.06 * v }); },
    freeze: (t, v) => { arp(t, [84, 88, 91, 96, 100], 0.03, { type: 'sine', vol: 0.12 * v, dur: 0.1, release: 0.2 }); noise(t, 0.2, { filter: 'highpass', f0: 6000, vol: 0.08 * v }); },
    thaw: (t, v) => { noise(t, 0.16, { f0: 3000, f1: 800, vol: 0.1 * v }); sweep(t, 0.14, { type: 'sine', f0: 1400, f1: 500, vol: 0.07 * v }); },
    pound_start: (t, v) => { sweep(t, 0.14, { type: 'p12', f0: 900, f1: 300, vol: 0.1 * v }); },
    pound_fall: (t, v) => { sweep(t, 0.2, { type: 'saw', f0: 500, f1: 120, vol: 0.1 * v }); noise(t, 0.2, { f0: 800, f1: 300, vol: 0.1 * v }); },
    pound_land: (t, v) => { sweep(t, 0.18, { type: 'sine', f0: 130, f1: 40, vol: 0.5 * v, release: 0.08 }); noise(t, 0.2, { filter: 'lowpass', f0: 700, f1: 120, vol: 0.4 * v }); },
    spring: (t, v) => { sweep(t, 0.2, { type: 'square', f0: 260, f1: 1300, vol: 0.16 * v, release: 0.06 }); },
    bounce: (t, v) => { sweep(t, 0.05, { type: 'square', f0: 500, f1: 300, vol: 0.07 * v }); },
    splash: (t, v) => { noise(t, 0.28, { f0: 2200, f1: 500, vol: 0.2 * v, q: 0.5 }); sweep(t, 0.1, { type: 'sine', f0: 700, f1: 200, vol: 0.06 * v }); },
    crumble: (t, v) => { noise(t, 0.24, { filter: 'lowpass', f0: 1400, f1: 200, vol: 0.22 * v }); },
    rumble: (t, v) => { noise(t, 0.3, { filter: 'lowpass', f0: 180, vol: 0.3 * v, attack: 0.05 }); },
    thunder: (t, v) => { noise(t, 0.9, { filter: 'lowpass', f0: 500, f1: 60, vol: 0.45 * v, attack: 0.01, release: 0.3 }); noise(t, 0.06, { f0: 5000, vol: 0.25 * v }); },
    checkpoint: (t, v) => { arp(t, [72, 76, 79, 84], 0.08, { type: 'p25', vol: 0.14 * v, dur: 0.12, release: 0.14 }); tone(t + 0.34, 0.3, { type: 'p50', f0: mtof(88), vol: 0.1 * v, release: 0.2 }); },
    switch: (t, v) => { sweep(t, 0.18, { type: 'square', f0: 300, f1: 1200, vol: 0.15 * v, release: 0.05 }); tone(t + 0.1, 0.2, { type: 'p12', f0: mtof(84), vol: 0.1 * v, release: 0.12 }); },
    switch_back: (t, v) => { sweep(t, 0.18, { type: 'square', f0: 1200, f1: 300, vol: 0.12 * v, release: 0.05 }); },
    unlock: (t, v) => { arp(t, [67, 72, 76, 79, 84, 88], 0.06, { type: 'p25', vol: 0.14 * v, dur: 0.12, release: 0.18 }); noise(t, 0.3, { filter: 'lowpass', f0: 900, vol: 0.1 * v }); },
    key: (t, v) => { arp(t, [88, 95], 0.07, { type: 'p50', vol: 0.12 * v, dur: 0.1, release: 0.12 }); },
    pipe: (t, v) => { sweep(t, 0.35, { type: 'square', f0: 300, f1: 90, vol: 0.16 * v, release: 0.05 }); },
    pipe_done: (t, v) => { sweep(t, 0.2, { type: 'square', f0: 120, f1: 360, vol: 0.12 * v, release: 0.05 }); },
    shell_wake: (t, v) => { sweep(t, 0.12, { type: 'square', f0: 200, f1: 500, vol: 0.1 * v }); },
    screech: (t, v) => { sweep(t, 0.12, { type: 'saw', f0: 2400, f1: 1800, vol: 0.05 * v }); sweep(t + 0.12, 0.1, { type: 'saw', f0: 2600, f1: 2000, vol: 0.04 * v }); },
    boing: (t, v) => { sweep(t, 0.16, { type: 'tri', f0: 200, f1: 600, vol: 0.1 * v }); },
    plant: (t, v) => { sweep(t, 0.2, { type: 'saw', f0: 120, f1: 380, vol: 0.08 * v }); },
    cannon: (t, v) => { noise(t, 0.14, { filter: 'lowpass', f0: 900, f1: 150, vol: 0.3 * v }); sweep(t, 0.14, { type: 'square', f0: 180, f1: 60, vol: 0.18 * v }); },
    jet: (t, v) => { noise(t, 0.6, { f0: 1200, f1: 2600, vol: 0.2 * v, q: 0.5, attack: 0.03, release: 0.15 }); },
    climb_grab: (t, v) => { sweep(t, 0.06, { type: 'p12', f0: 600, f1: 900, vol: 0.06 * v }); },
    goal: (t, v) => { arp(t, [72, 76, 79, 84, 79, 84, 88, 91, 96], 0.09, { type: 'p25', vol: 0.16 * v, dur: 0.12, release: 0.2 }); },
    boss_hit: (t, v) => { sweep(t, 0.16, { type: 'saw', f0: 300, f1: 80, vol: 0.2 * v }); noise(t, 0.12, { f0: 1200, vol: 0.14 * v }); },
    boss_roar: (t, v) => { sweep(t, 0.5, { type: 'saw', f0: 140, f1: 60, vol: 0.25 * v, release: 0.1, vib: 18, vibDepth: 12 }); noise(t, 0.4, { filter: 'lowpass', f0: 500, vol: 0.14 * v }); },
    boss_defeat: (t, v) => { arp(t, [60, 59, 58, 57, 56, 55, 54, 53, 52, 48], 0.11, { type: 'saw', vol: 0.16 * v, dur: 0.12, release: 0.1 }); },
    ui_move: (t, v) => { sweep(t, 0.05, { type: 'p50', f0: 900, vol: 0.09 * v, release: 0.02 }); },
    ui_select: (t, v) => { arp(t, [79, 84, 91], 0.05, { type: 'p50', vol: 0.12 * v, dur: 0.07, release: 0.08 }); },
    ui_back: (t, v) => { arp(t, [84, 76], 0.07, { type: 'p50', vol: 0.1 * v, dur: 0.08, release: 0.06 }); },
    pause: (t, v) => { arp(t, [84, 72], 0.09, { type: 'p25', vol: 0.1 * v, dur: 0.1, release: 0.1 }); },
    text: (t, v) => { sweep(t, 0.03, { type: 'p50', f0: 1200, vol: 0.05 * v, release: 0.01 }); },
  };

  return {
    get ready() { return unlocked; },
    get muted() { return muted; },
    unlock, toggleMute,
    /** 播放音效；未解锁（用户还没交互）时静默 */
    sfx(name, vol = 1) {
      if (!unlocked || !ac || muted) return;
      const f = SFX[name]; if (!f) return;
      try { f(ac.currentTime + 0.003, vol); } catch (e) { /* 音频失败不影响游戏 */ }
    },
    get ac() { return ac; },
    get musBus() { return musBus; },
    get delay() { return delayNode; },
    tone, noise, mtof,
    music(name) { Music.play(name); },
    musicStop() { Music.stop(); },
    musicDuck(on) { if (musBus) musBus.gain.setTargetAtTime(on ? 0.12 : 0.55, ac.currentTime, 0.08); },
  };
})();

// =====================================================================
//  Music — 四声道芯片音乐音序器
//  乐曲格式见 music.js。每个音轨一段文本：音符+八度[:时值(16分音符)]，r 为休止
// =====================================================================
const Music = (() => {
  const NOTE_IDX = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  let timer = null, cur = null, step = 0, nextT = 0, songStart = 0, paused = false, pending = null;
  const cache = new Map();

  function parseTrack(tr) {
    const src = Array.isArray(tr.seq) ? tr.seq.join(' ') : tr.seq;
    const toks = src.split(/\s+/).filter(s => s && s !== '|');
    if (tr.drums) {
      const pat = [];
      for (const tk of toks) for (const ch of tk) pat.push(ch);
      return { len: pat.length, pat };
    }
    const notes = new Map(); let pos = 0;
    for (const tk of toks) {
      const m = tk.match(/^([a-g])([#b]?)(\d)(?::(\d+))?$/);
      if (!m) { pos++; continue; }
      const midi = 12 * (+m[3] + 1) + NOTE_IDX[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
      const len = m[4] ? +m[4] : 1;
      notes.set(pos, { midi, len }); pos += len;
    }
    return { len: pos, notes };
  }
  function compile(song) {
    if (cache.has(song)) return cache.get(song);
    const tracks = song.tracks.map(tr => ({ inst: tr.inst, drums: !!tr.drums, vol: tr.vol, echo: tr.echo, ...parseTrack(tr) }));
    const len = Math.max(...tracks.map(t => t.len));
    const c = { song, tracks, len };
    cache.set(song, c);
    return c;
  }

  function drum(ch, t, vol) {
    const A = AudioSys;
    if (ch === 'k') A.tone(t, 0.1, { type: 'sine', f0: 150, f1: 46, vol: 0.5 * vol, release: 0.03, dest: A.musBus });
    else if (ch === 's') { A.noise(t, 0.11, { f0: 1900, vol: 0.26 * vol, q: 0.8, dest: A.musBus }); A.tone(t, 0.05, { type: 'tri', f0: 210, f1: 150, vol: 0.16 * vol, dest: A.musBus }); }
    else if (ch === 'h') A.noise(t, 0.03, { filter: 'highpass', f0: 7500, vol: 0.1 * vol, dest: A.musBus, release: 0.01 });
    else if (ch === 'o') A.noise(t, 0.12, { filter: 'highpass', f0: 6500, vol: 0.1 * vol, dest: A.musBus, release: 0.06 });
  }

  function tick() {
    const ac = AudioSys.ac; if (!ac || paused || !cur) return;
    if (ac.state !== 'running') return;
    const stepDur = 60 / cur.song.bpm / 4;
    while (nextT < ac.currentTime + 0.16) {
      const s = step % cur.len;
      if (cur.song.once && step >= cur.len) { cur = null; return; }   // 一次性小曲：播完即停
      for (const tr of cur.tracks) {
        if (tr.drums) { const ch = tr.pat[s % tr.len]; if (ch && ch !== '.') drum(ch, nextT, (tr.vol === undefined ? 1 : tr.vol)); continue; }
        const n = tr.notes.get(s);
        if (!n) continue;
        playNote(tr, n, nextT, stepDur);
      }
      step++; nextT += stepDur;
    }
  }

  const INSTS = {
    lead: { type: 'p25', vol: 0.11, attack: 0.004, release: 0.07, decay: 0.5, sus: 0.7, vib: 5.5 },
    harm: { type: 'p12', vol: 0.055, attack: 0.004, release: 0.06, decay: 0.4, sus: 0.6 },
    bass: { type: 'tri', vol: 0.26, attack: 0.004, release: 0.05 },
    arp: { type: 'p50', vol: 0.032, attack: 0.003, release: 0.05 },
    bell: { type: 'p12', vol: 0.075, attack: 0.002, release: 0.12, decay: 0.18, sus: 0.12 },
    pad: { type: 'p25', vol: 0.035, attack: 0.12, release: 0.25, decay: 0.6, sus: 0.7 },
    pluck: { type: 'p12', vol: 0.08, attack: 0.002, release: 0.1, decay: 0.12, sus: 0.15 },
    saw: { type: 'saw', vol: 0.06, attack: 0.004, release: 0.06, decay: 0.5, sus: 0.6 },
    sine: { type: 'sine', vol: 0.14, attack: 0.006, release: 0.1, decay: 0.6, sus: 0.6 },
  };
  function playNote(tr, n, t, stepDur) {
    const base = INSTS[tr.inst] || INSTS.lead, o = { ...base };
    if (tr.vol !== undefined) o.vol *= tr.vol;
    o.f0 = AudioSys.mtof(n.midi);
    o.dur = n.len * stepDur * 0.92;
    if (tr.inst === 'bass') o.dur = n.len * stepDur * 0.85;
    o.dest = AudioSys.musBus; o.echo = !!tr.echo;
    AudioSys.tone(t, o.dur, o);
  }

  return {
    get current() { return cur ? cur.song : null; },
    play(name) {
      const song = SONGS[name];
      if (cur && cur.song === song) return;
      cur = song ? compile(song) : null; step = 0;
      if (AudioSys.ac) nextT = AudioSys.ac.currentTime + 0.06;
      if (!timer) timer = setInterval(tick, 25);
    },
    stop() { cur = null; },
    pause(v) { paused = v; if (!v && AudioSys.ac) nextT = AudioSys.ac.currentTime + 0.05; },
    resume() { if (cur && AudioSys.ac) { nextT = AudioSys.ac.currentTime + 0.06; } if (!timer) timer = setInterval(tick, 25); },
    tick,
  };
})();
