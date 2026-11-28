// =====================================================================
//  screens.js — 标题 / 世界地图 / 暂停 / 结算 / Game Over / 剧情 / 说明 / 结局
// =====================================================================
'use strict';

const LEVEL_ORDER = ['1-1', '1-2', '1-3', '1-4', '1-5', '1-6'];

const Screens = {
  play: { update(g) { g.updatePlay(); }, draw(x, g) { g.drawPlay(x, g); } },
  title: null, map: null, pause: null, clear: null, gameover: null, ending: null, story: null, help: null,
  init() { this.title = TitleScreen; this.map = MapScreen; this.pause = PauseScreen; this.clear = ClearScreen; this.gameover = GameOverScreen; this.ending = EndingScreen; this.story = StoryScreen; this.help = HelpScreen; MapScreen.build(); },
  update(g) { const s = this[g.state]; if (s && s.update) s.update(g); },
  draw(x, g) { const s = this[g.state]; if (s && s.draw) s.draw(x, g); else this.play.draw(x, g); },
};

/** 画一个大标题字：阴影 + 描边 + 上下双色 */
function drawLogo(x, text, cx, y, scale, t, top = '#fff6d8', bottom = '#ffb7cf', outline = '#5a1f4a') {
  const bob = Math.round(Math.sin(t * 0.05) * 2), h = 12 * scale;
  Font.draw(x, text, cx + scale, y + bob + scale, 'rgba(30,10,40,0.85)', { scale, align: 'center' });
  Font.draw(x, text, cx, y + bob, bottom, { scale, align: 'center', outline });
  x.save(); x.beginPath(); x.rect(0, y + bob, VW, Math.round(h * 0.5)); x.clip();
  Font.draw(x, text, cx, y + bob, top, { scale, align: 'center' });
  x.restore();
}
function spaced(x, text, cx, y, color, gap = 3, scale = 1) {
  const chars = [...text], w = chars.reduce((s, c) => s + (c === ' ' ? 4 : 6) * scale + gap, -gap);
  let xx = cx - w / 2;
  for (const c of chars) { if (c !== ' ') Font.draw(x, c, xx, y, color, { scale, shadow: 'rgba(20,8,28,0.9)' }); xx += (c === ' ' ? 4 : 6) * scale + gap; }
}

// =====================================================================
//  标题
// =====================================================================
const TitleScreen = {
  t: 0, sel: 0, phase: 'wait', jumpT: -1,
  fake: { level: { theme: 'field' }, cam: { rx: 0, ry: 0, x: 0, y: 0 }, time: 0 },
  enter(g) { this.t = 0; this.phase = 'wait'; this.sel = 0; this.jumpT = -1; g.parts.clear(); AudioSys.music('title'); },
  items(g) {
    const it = [{ id: 'continue', label: g.save.unlocked > 1 ? '继续冒险' : '开始冒险' }, { id: 'help', label: '操作说明' }];
    if (g.save.unlocked > 1) it.push({ id: 'new', label: '新的旅程' });
    return it;
  },
  update(g) {
    this.t++;
    if (Trans.phase) return;
    this.fake.cam.rx = this.t * 0.22; this.fake.time = this.t;
    // 小剧场：每隔一会儿跳一下
    if (this.jumpT >= 0) {
      this.jumpT++;
      if (this.jumpT === 42) { this.jumpT = -1; g.parts.dust(107, 236, 5); }
    } else if (this.t % 270 === 150) this.jumpT = 0;
    g.parts.update(this.fake);
    const I = g.in;
    if (this.phase === 'wait') { if (I.any && this.t > 24) { this.phase = 'menu'; AudioSys.sfx('ui_select'); } return; }
    const items = this.items(g);
    if (I.pressed('up')) { this.sel = (this.sel + items.length - 1) % items.length; AudioSys.sfx('ui_move'); }
    if (I.pressed('down')) { this.sel = (this.sel + 1) % items.length; AudioSys.sfx('ui_move'); }
    if (I.pressed('confirm') || I.pressed('jump')) this.choose(g);
  },
  choose(g) {
    const id = this.items(g)[this.sel].id;
    AudioSys.sfx('ui_select');
    if (id === 'help') { g.helpReturn = 'title'; g.go('help'); return; }
    const fresh = id === 'new' || g.save.unlocked <= 1;
    if (id === 'new') { g.save.unlocked = 1; g.save.best = {}; g.save.completed = false; g.writeSave(); }
    g.lives = 3; g.peaches = 0; g.score = 0;
    g.mapSel = fresh ? 0 : Math.min(g.save.unlocked - 1, LEVEL_ORDER.length - 1);
    if (fresh && !g.save.storySeen) Trans.go(() => { g.go('story'); AudioSys.music('story'); }, 30, 'fade');
    else Trans.go(() => g.goMap(g.mapSel), 30, 'fade');
  },
  draw(x, g) {
    const t = this.t, F = this.fake, tiles = Art.tiles.field;
    Background.draw(x, F);
    Background.drawWeather(x, F, 'petals');
    // 地面与装饰
    for (let tx = 0; tx < 30; tx++) { x.drawImage(tiles.ground[tx % 3][1], tx * 16, 236); x.drawImage(tiles.ground[(tx + 1) % 3][0], tx * 16, 252); }
    const deco = (name, cx, dy = 0) => { const img = Art.sprites[name]; x.drawImage(img, Math.round(cx - img.width / 2), 236 - img.height + 1 + dy); };
    deco('tree_peach', 416); deco('tree_peach2', 46); deco('bush', 330); deco('bush', 92); deco('tree_green', 392);
    deco('flower1', 128); deco('flower2', 150, 0); deco('flower0', 268); deco('flower4', 292); deco('tuft', 232); deco('tuft', 366); deco('flower2', 84);
    // 主角
    const jumping = this.jumpT >= 0 && this.jumpT < 42;
    let jy = 0, img = Art.frames.base.idle[(t % 240) > 228 ? 1 : 0];
    if (jumping) { const k = this.jumpT / 42; jy = -Math.round(Math.sin(k * Math.PI) * 46); img = Art.frames.base[this.jumpT < 19 ? 'jump' : 'fall'][0]; }
    x.drawImage(img, 96, 236 - 29 + 1 + jy);
    g.parts.draw(x, F.cam, false);
    // Logo
    const ly = 34;
    drawLogo(x, '桃桃大冒险', VW / 2, ly, 4, t);
    x.drawImage(Art.anims.peach[(t >> 3) % 4], VW / 2 - 150, ly + 28);
    x.drawImage(Art.anims.peach[(t >> 3) % 4], VW / 2 + 138, ly + 28);
    Font.draw(x, '蜜 心 传 说', VW / 2, ly + 52, '#ffe066', { scale: 2, align: 'center', outline: '#5a1f4a' });
    spaced(x, 'MOMO QUEST', VW / 2, ly + 78, '#fff8f0', 4);
    if (g.save.completed) UI.hint(x, '♥ 已拯救蜜桃王国 ♥', VW / 2, ly + 92, 'center', '#ffd35c');
    // 菜单
    if (this.phase === 'wait') {
      if ((t >> 5) % 2 === 0) Font.draw(x, '按任意键开始', VW / 2, 150, '#fff8f0', { scale: 2, align: 'center', shadow: 'rgba(20,8,28,0.9)' });
      Font.draw(x, 'PRESS ANY KEY', VW / 2, 180, '#ffe9f2', { align: 'center', shadow: 'rgba(20,8,28,0.9)' });
    } else UI.menu(x, this.items(g), this.sel, VW / 2, 146, 30, t, { scale: 2 });
    if (this.phase !== 'wait') UI.hint(x, '↑↓ 选择   Z 确认', VW / 2, VH - 11);
    UI.hint(x, 'M 静音   F 全屏', VW - 8, VH - 11, 'right', '#ffe9f2');
    UI.hint(x, 'v1.0', 8, VH - 11, 'left', '#ffe9f2');
  },
};

// =====================================================================
//  世界地图
// =====================================================================
const MapScreen = {
  t: 0, art: null, hop: 0,
  nodes: [
    { id: '1-1', x: 52, y: 206, icon: 'tree_peach2' }, { id: '1-2', x: 128, y: 166, icon: 'crystal' }, { id: '1-3', x: 202, y: 198, icon: 'pine' },
    { id: '1-4', x: 280, y: 124, icon: 'tree_sky' }, { id: '1-5', x: 354, y: 184, icon: 'tree_dead' }, { id: '1-6', x: 432, y: 134, icon: null },
  ],
  fake: { level: { theme: 'field' }, cam: { rx: 0, ry: 0, x: 0, y: 0 }, time: 0 },
  build() {
    const W = VW, H = VH, p = ditherSky(W, H, [[0, '#3f9df0'], [0.4, '#8fd4f8'], [0.56, '#dff4ff'], [0.6, '#5fc0ea'], [1, '#2f88c9']]);
    const rng = RNG(2024);
    // 海面波光
    for (let i = 0; i < 260; i++) p.set(rng() * W | 0, 168 + rng() * 100 | 0, rng() < 0.5 ? '#a8e0f7' : '#7fd0f0');
    const blob = (cx, cy, rx, ry, c) => p.ellipse(cx, cy, rx, ry, c);
    // 岛屿：深色底 → 主体 → 亮面
    blob(120, 212, 104, 46, '#3f7a4a'); blob(96, 206, 84, 36, '#6cc66a'); blob(96, 196, 70, 22, '#9ee08a');
    blob(128, 168, 34, 26, '#3f7a4a'); blob(128, 164, 28, 20, '#6cc66a'); blob(128, 158, 20, 12, '#9ee08a');
    // 雪峰
    for (let y = 146; y < 200; y++) { const hw = (y - 146) * 0.52; p.rect(202 - hw, y, hw * 2, 1, '#8aa8d8'); p.rect(202 + 1, y, hw - 1, 1, '#6f8fc0'); if (y < 168) p.rect(202 - hw, y, hw * 2, 1, y < 164 ? '#ffffff' : '#eaf2ff'); }
    for (let i = 0; i < 12; i++) p.set(186 + (rng() * 32 | 0), 170 + (rng() * 24 | 0), '#b8ccf0');
    // 云端浮岛下的云
    p.ellipse(280, 134, 26, 7, '#c8dcf5'); p.ellipse(280, 131, 26, 7, '#ffffff'); p.circle(270, 128, 6, '#ffffff'); p.circle(282, 126, 7, '#ffffff'); p.circle(292, 129, 5, '#ffffff');
    // 小城堡
    const cw = '#75608c', cd = '#4a3a5e', cl = '#9a7fb0', win = '#ffb84a';
    p.rect(410, 112, 44, 22, cw); p.rect(410, 112, 44, 1, cl);
    for (const [tx, ty, tw, th] of [[408, 96, 12, 38], [454 - 6, 96, 12, 38], [424, 84, 16, 50]]) { p.rect(tx, ty, tw, th, cw); p.rect(tx, ty, 1, th, cl); p.rect(tx + tw - 2, ty, 2, th, cd); for (let i = 0; i < tw; i += 4) p.rect(tx + i, ty - 4, 2, 4, cw); }
    for (let x = 410; x < 454; x += 6) p.rect(x, 108, 3, 4, cw);
    for (const [wx, wy] of [[412, 100], [448, 100], [417, 120], [438, 120], [430, 94]]) { p.rect(wx, wy, 2, 4, win); p.set(wx, wy - 1, win); }
    p.rect(431, 126, 4, 8, cd); p.rect(430, 70, 1, 16, cd); p.rect(431, 70, 6, 4, '#d9365a'); p.rect(431, 74, 5, 1, '#d9365a');
    blob(366, 196, 62, 40, '#3a4a3a'); blob(364, 192, 52, 32, '#7a8a58'); blob(364, 182, 34, 16, '#a3b578');
    blob(438, 148, 44, 40, '#3a1f48'); blob(438, 144, 36, 32, '#75608c'); blob(438, 136, 24, 16, '#9a7fb0');
    // 小路
    for (const [a, b] of [[52, 128], [128, 202], [202, 280], [280, 354], [354, 432]]) {
      const A = this.nodes.find(n => n.x === a), B = this.nodes.find(n => n.x === b);
      for (let k = 0; k <= 12; k++) { const u = k / 12, px = U.lerp(A.x, B.x, u), py = U.lerp(A.y, B.y, u) - Math.sin(u * Math.PI) * 22; if (k % 2 === 0) p.circle(px, py, 1.6, '#f0d9b0'); }
    }
    // 装饰
    for (const [cx, cy] of [[70, 196], [96, 222], [150, 214], [34, 224]]) { p.circle(cx, cy, 5, '#e8709f'); p.circle(cx - 2, cy - 2, 3, '#ffc3d9'); p.rect(cx, cy + 4, 1, 3, '#7a4a2e'); }
    this.art = p.canvas();
  },
  enter(g) { this.t = 0; this.hop = 0; g.parts.clear(); },
  update(g) {
    this.t++;
    const I = g.in, n = this.nodes.length;
    this.fake.cam.rx = this.t * 0.3; this.fake.time = this.t;
    g.parts.update(this.fake);
    if (this.hop > 0) this.hop--;
    if (Trans.phase) return;
    const maxSel = Math.min(g.save.unlocked, n) - 1;
    if (I.pressed('right') && g.mapSel < maxSel) { g.mapSel++; this.hop = 16; AudioSys.sfx('ui_move'); }
    if (I.pressed('left') && g.mapSel > 0) { g.mapSel--; this.hop = 16; AudioSys.sfx('ui_move'); }
    if (I.pressed('back')) { AudioSys.sfx('ui_back'); Trans.go(() => g.go('title'), 24, 'fade'); }
    if (I.pressed('confirm') || I.pressed('jump')) {
      AudioSys.sfx('ui_select');
      const id = this.nodes[g.mapSel].id;
      Trans.go(() => { g.lives = Math.max(g.lives, 3); g.peaches = 0; g.startLevel(id); }, 26, 'iris');
    }
  },
  draw(x, g) {
    const t = this.t, F = this.fake;
    Background.draw(x, F);
    x.drawImage(this.art, 0, 0);
    const rng = RNG(5);
    for (let i = 0; i < 40; i++) { const wx = (rng() * VW + t * (0.2 + rng() * 0.5)) % (VW + 20) - 10, wy = 170 + rng() * 96; if ((t + i * 7) % 90 < 60) { x.fillStyle = 'rgba(255,255,255,0.55)'; x.fillRect(wx | 0, wy | 0, 3, 1); } }
    // 路径进度
    const prog = Math.min(g.save.unlocked - 1, this.nodes.length - 1);
    x.fillStyle = '#ff7fa8';
    for (let i = 0; i < prog; i++) {
      const A = this.nodes[i], B = this.nodes[i + 1];
      for (let k = 0; k <= 14; k++) { const u = k / 14, px = U.lerp(A.x, B.x, u), py = U.lerp(A.y, B.y, u) - Math.sin(u * Math.PI) * 22 + 12; x.fillRect(Math.round(px) - 1, Math.round(py) - 1, 3, 3); }
    }
    // 节点
    this.nodes.forEach((nd, i) => {
      const unlocked = i < g.save.unlocked && !!LEVELS[nd.id], sel = i === g.mapSel;
      const bob = sel ? Math.round(Math.sin(t * 0.15) * 2) : 0;
      const img = Art.sprites[nd.icon];
      x.globalAlpha = unlocked ? 1 : 0.42;
      if (sel) { x.fillStyle = '#fff6c0'; const r = 14 + Math.round(Math.sin(t * 0.2) * 1); x.fillRect(nd.x - r, nd.y - 2, r * 2, 2); }
      if (img) {
        x.fillStyle = unlocked ? '#ff7fa8' : '#8a7a98'; x.fillRect(nd.x - 11, nd.y - 3, 22, 4); x.fillRect(nd.x - 9, nd.y + 1, 18, 2);
        x.fillStyle = unlocked ? '#ffd9e6' : '#b8b0c0'; x.fillRect(nd.x - 11, nd.y - 3, 22, 1);
        x.drawImage(img, nd.x - img.width / 2 | 0, nd.y - 2 - img.height + bob);
      }
      x.globalAlpha = 1;
      if (!unlocked) Font.draw(x, '?', nd.x, nd.y - 26, '#fff8f0', { align: 'center', scale: 2, shadow: 'rgba(20,8,28,0.9)' });
    });
    // 桃桃标记
    const cur = this.nodes[g.mapSel], hy = this.hop > 0 ? -Math.round(Math.sin(this.hop / 16 * Math.PI) * 18) : 0;
    x.drawImage(Art.sprites.face, cur.x - 11, cur.y - 2 - 52 + hy + Math.round(Math.sin(t * 0.15) * 2));
    // 信息面板
    const def = LEVELS[cur.id] || { name: '？？？' }, best = g.save.best[cur.id];
    UI.panel(x, 124, 6, 232, 60);
    UI.shadow(x, cur.id + '  ' + def.name, VW / 2, 10, '#ffe066', { scale: 2, align: 'center' });
    const shards = best ? best.shards || 0 : 0;
    const label = '蜜心碎片', lx = VW / 2 - (Font.width(label, 1) + 6 + 30) / 2;
    UI.shadow(x, label, lx, 38, '#ff9fc0');
    for (let i = 0; i < 3; i++) { x.globalAlpha = i < shards ? 1 : 0.25; x.drawImage(Art.sprites.heart, lx + Font.width(label, 1) + 6 + i * 11, 37, 10, 10); x.globalAlpha = 1; }
    UI.shadow(x, (best && best.time ? '最佳 ' + fmtTime(best.time) + '    蜜桃 ' + (best.peaches || 0) + '    得分 ' + (best.score || 0) : '尚未通关'), VW / 2, 50, '#c8b8d8', { align: 'center' });
    // 顶角
    x.drawImage(Art.sprites.face, 6, 8, 14, 12); UI.shadow(x, '×' + g.lives, 24, 10);
    UI.shadow(x, String(g.score).padStart(6, '0'), VW - 8, 10, '#ffe066', { align: 'right' });
    Font.draw(x, '蜜桃王国', 8, 26, '#ffe066', { scale: 2, shadow: 'rgba(20,8,28,0.9)' });
    UI.hint(x, '←→ 选择关卡   Z 出发   X 返回', VW / 2, VH - 26);
    if (g.save.completed) UI.hint(x, '♥ 王国已获救，随时可以重玩任意关卡 ♥', VW / 2, VH - 14, 'center', '#ffd35c');
    g.parts.draw(x, F.cam, false);
  },
};

// =====================================================================
//  暂停
// =====================================================================
const PauseScreen = {
  sel: 0, t: 0, items: ['继续游戏', '重新开始本关', '返回世界地图', '操作说明'],
  enter(g) { this.sel = 0; this.t = 0; },
  update(g) {
    this.t++;
    const I = g.in;
    if (Trans.phase) return;
    if (I.pressed('pause') || I.pressed('back')) { AudioSys.sfx('ui_back'); return this.resume(g); }
    if (I.pressed('up')) { this.sel = (this.sel + this.items.length - 1) % this.items.length; AudioSys.sfx('ui_move'); }
    if (I.pressed('down')) { this.sel = (this.sel + 1) % this.items.length; AudioSys.sfx('ui_move'); }
    if (I.pressed('confirm') || I.pressed('jump')) {
      AudioSys.sfx('ui_select');
      if (this.sel === 0) return this.resume(g);
      if (this.sel === 1) return Trans.go(() => { g.checkpoint = null; g.respawn(); Music.pause(false); }, 24, 'fade');
      if (this.sel === 2) return Trans.go(() => { Music.pause(false); g.goMap(); }, 24, 'fade');
      g.helpReturn = 'pause'; g.go('help');
    }
  },
  resume(g) { Music.pause(false); g.go('play'); },
  draw(x, g) {
    g.drawPlay(x, g);
    x.fillStyle = 'rgba(10,4,16,0.62)'; x.fillRect(0, 0, VW, VH);
    UI.panel(x, 150, 46, 180, 150);
    Font.draw(x, '暂 停', VW / 2, 54, '#ffe066', { scale: 2, align: 'center', outline: '#5a1f4a' });
    UI.menu(x, this.items, this.sel, VW / 2, 84, 22, this.t, { scale: 1, bar: false, selColor: '#ffe066' });
    UI.shadow(x, g.level.id + ' ' + g.level.name, VW / 2, 164, '#fff8f0', { align: 'center' });
    UI.shadow(x, '蜜桃 ' + g.levelPeaches + '   蜜心 ' + g.shardsGot.filter(Boolean).length + '/' + g.shardsTotal + '   ' + fmtTime(g.playT), VW / 2, 178, '#c8b8d8', { align: 'center' });
  },
};

// =====================================================================
//  通关结算
// =====================================================================
const ClearScreen = {
  t: 0,
  enter(g) { this.t = 0; },
  rank(g) {
    const r = g.result, s = r.shards, ratio = g.levelPeachTotal ? r.peaches / g.levelPeachTotal : 1;
    return s >= 3 && ratio >= 0.8 ? 'S' : s >= 2 ? 'A' : s >= 1 ? 'B' : 'C';
  },
  update(g) {
    this.t++;
    const I = g.in;
    if (Trans.phase) return;
    if (this.t > 60 && (I.pressed('confirm') || I.pressed('jump'))) {
      AudioSys.sfx('ui_select');
      if (g.result.last) Trans.go(() => g.go('ending'), 50, 'fade');
      else Trans.go(() => g.goMap(Math.min(g.save.unlocked - 1, LEVEL_ORDER.length - 1)), 30, 'fade');
    }
  },
  draw(x, g) {
    const t = this.t, r = g.result || { id: '?', name: '', time: 0, shards: 0, peaches: 0, score: 0 };
    // 背景：定格的游戏画面 + 暗化
    if (g.level) g.drawPlay(x, g);
    x.fillStyle = `rgba(10,4,16,${Math.min(0.72, t / 30 * 0.72).toFixed(2)})`; x.fillRect(0, 0, VW, VH);
    // 面板从上方弹入
    const py = Math.round((1 - U.ease.outBack(U.clamp01(t / 22))) * -40);
    UI.panel(x, 96, 34 + py, 288, 190);
    if (t > 6) Font.draw(x, r.boss ? '蜜心夺回!' : '关卡完成!', VW / 2, 42 + py, '#ffe066', { scale: 3, align: 'center', outline: '#5a1f4a' });
    if (t > 20) UI.shadow(x, r.id + '  ' + r.name, VW / 2, 82 + py, '#fff8f0', { align: 'center' });
    x.fillStyle = '#6a5580'; x.fillRect(120, 96 + py, 240, 1);
    // 左侧数据
    const rows = [
      ['蜜桃', '×' + r.peaches],
      ['蜜心碎片', r.shards + ' / 3'],
      ['用时', fmtTime(r.time)],
    ];
    rows.forEach((row, i) => {
      const at = 36 + i * 16; if (t < at) return;
      const pop = t - at < 8 ? -2 : 0, y = 104 + i * 17 + pop + py;
      UI.shadow(x, row[0], 122, y, '#ffb7cf');
      UI.shadow(x, row[1], 268, y, '#fff8f0', { align: 'right' });
    });
    if (t > 90) {
      x.fillStyle = '#6a5580'; x.fillRect(120, 156 + py, 150, 1);
      UI.shadow(x, '得分', 122, 164 + py, '#ffb7cf');
      UI.shadow(x, String(r.score), 268, 164 + py, '#ffe066', { align: 'right' });
    }
    // 右侧评价徽章
    if (t > 110) {
      const rank = this.rank(g), k = U.clamp01((t - 110) / 10), s = 1 + (1 - U.ease.outBack(k)) * 2.5;
      const col = { S: '#ffe066', A: '#ff9fc0', B: '#9fd8ff', C: '#c8b8d8' }[rank], cx = 336, cy = 138 + py;
      x.globalAlpha = 0.22; x.drawImage(glowSprite(col, 64), cx - 30, cy - 30, 60, 60); x.globalAlpha = 1;
      for (let a = 0; a < TAU; a += TAU / 24) { const rr = 24 + Math.round(Math.sin(t * 0.1 + a * 3) * 1.5); x.fillStyle = col; x.globalAlpha = 0.55; x.fillRect(Math.round(cx + Math.cos(a) * rr), Math.round(cy + Math.sin(a) * rr), 2, 2); }
      x.globalAlpha = 1;
      UI.shadow(x, '评价', cx, 100 + py, '#fff8f0', { align: 'center' });
      Font.draw(x, rank, cx, cy - 14, col, { scale: Math.max(4, Math.round(4 * s)), align: 'center', outline: '#5a1f4a' });
    }
    if (t > 130 && (t >> 5) % 2 === 0) UI.hint(x, r.last ? '按 Z 观看结局' : '按 Z 返回地图', VW / 2, VH - 24);
  },
};

const GameOverScreen = {
  t: 0,
  enter(g) { this.t = 0; this.final = g.score; },
  update(g) {
    this.t++;
    const I = g.in;
    if (Trans.phase || this.t < 90) return;
    if (I.pressed('confirm') || I.pressed('jump')) { AudioSys.sfx('ui_select'); Trans.go(() => { g.lives = 3; g.goMap(); }, 30, 'fade'); }
    if (I.pressed('back')) { AudioSys.sfx('ui_back'); Trans.go(() => { g.lives = 3; g.go('title'); }, 30, 'fade'); }
  },
  draw(x, g) {
    x.fillStyle = '#0c0614'; x.fillRect(0, 0, VW, VH);
    const rng = RNG(9); for (let i = 0; i < 50; i++) { const sx = rng() * VW, sy = rng() * VH; if (Math.sin(this.t * 0.04 + i) > -0.3) { x.fillStyle = i % 3 ? '#5a4a78' : '#ff9fc0'; x.fillRect(sx | 0, sy | 0, 1, 1); } }
    if (this.t > 20) Font.draw(x, '游戏结束', VW / 2, 70, '#ff7fa8', { scale: 4, align: 'center', outline: '#3a1030' });
    if (this.t > 60) {
      x.drawImage(Art.sprites.face_hurt, VW / 2 - 22, 126, 44, 36);
      UI.shadow(x, '得分 ' + this.final, VW / 2, 170, '#ffe066', { scale: 2, align: 'center' });
    }
    if (this.t > 90 && (this.t >> 5) % 2 === 0) UI.hint(x, '按 Z 返回地图（生命恢复为 3）    Esc 回到标题', VW / 2, VH - 30);
  },
};

// =====================================================================
//  剧情
// =====================================================================
const StoryScreen = {
  t: 0, page: 0,
  pages: [
    { text: '蜜桃王国里，蜜心树滋养着一切甘甜。\n桃花年年盛开，果子永远香甜。', scene: 'tree' },
    { text: '直到有一天，酸梅大王闯进王国，\n偷走了蜜心果实……\n桃花枯萎，万物都变酸了。', scene: 'boss' },
    { text: '桃桃捡起最后一颗蜜桃种子。\n「等着吧，我一定把蜜心夺回来！」', scene: 'momo' },
  ],
  fake: { level: { theme: 'field' }, cam: { rx: 0, ry: 0, x: 0, y: 0 }, time: 0 },
  enter(g) { this.t = 0; this.page = 0; },
  update(g) {
    this.t++;
    this.fake.time = this.t;
    const I = g.in;
    if (Trans.phase) return;
    const full = Font.width(this.pages[this.page].text.split('\n')[0]) * 4;
    if (I.pressed('back')) return this.finish(g);
    if ((I.pressed('confirm') || I.pressed('jump')) && this.t > 20) {
      if (this.t < this.pages[this.page].text.length * 2 + 20) { this.t = 999; AudioSys.sfx('text'); return; }
      AudioSys.sfx('ui_select');
      if (++this.page >= this.pages.length) this.finish(g); else this.t = 0;
    }
  },
  finish(g) { g.save.storySeen = true; g.writeSave(); AudioSys.musicStop(); Trans.go(() => g.goMap(0), 30, 'fade'); },
  draw(x, g) {
    const pg = this.pages[this.page], t = this.t, dark = pg.scene === 'boss';
    if (dark) { x.fillStyle = '#140a1c'; x.fillRect(0, 0, VW, VH); const rng = RNG(4); for (let i = 0; i < 40; i++) x.fillRect(rng() * VW | 0, rng() * 160 | 0, 1, 1); x.fillStyle = '#5a4a78'; for (let i = 0; i < 40; i++) x.fillRect(rng() * VW | 0, rng() * 160 | 0, 1, 1); }
    else Background.draw(x, this.fake);
    const gy = 172;
    x.fillStyle = dark ? '#2a1f38' : '#6cc66a'; x.fillRect(0, gy, VW, VH - gy);
    x.fillStyle = dark ? '#3a2d4e' : '#9ee08a'; x.fillRect(0, gy, VW, 2);
    if (pg.scene === 'tree') {
      x.drawImage(Art.sprites.goal_tree, VW / 2 - 32, gy - 71);
      x.drawImage(Art.sprites.heart, VW / 2 - 8, gy - 66 + Math.round(Math.sin(t * 0.06) * 2), 16, 16);
      Background.drawWeather(x, { time: t }, 'petals');
    } else if (pg.scene === 'boss') {
      const img = Art.anims.boss_laugh[(t >> 4) % 2];
      x.drawImage(img, VW / 2 - img.width / 2, gy - img.height + 1);
      x.drawImage(Art.sprites.heart, VW / 2 - 8, gy - 84 + Math.round(Math.sin(t * 0.06) * 2), 16, 16);
      if (t % 40 === 20) { x.fillStyle = 'rgba(235,225,255,0.25)'; x.fillRect(0, 0, VW, VH); }
    } else {
      const img = Art.frames.base[(t >> 5) % 2 ? 'win' : 'idle'][0];
      x.drawImage(img, VW / 2 - 11 + Math.round(Math.sin(t * 0.03) * 30), gy - 29 + 1);
      x.drawImage(Art.anims.peach[(t >> 3) % 4], VW / 2 + 30, gy - 24);
    }
    // 文本框 + 打字机
    UI.panel(x, 60, 30, 360, 112, { accent: '#ff9fc0' });
    const chars = Math.max(0, Math.floor((t - 10) / 2)), text = pg.text.slice(0, chars);
    let yy = 42;
    for (const line of text.split('\n')) { Font.draw(x, line, 76, yy, '#fff8f0', { shadow: 'rgba(20,8,28,0.9)' }); yy += 18; }
    Font.draw(x, (this.page + 1) + ' / ' + this.pages.length, 400, 128, '#c8b8d8', { align: 'right' });
    if ((t >> 5) % 2 === 0) UI.hint(x, 'Z 继续    X 跳过', VW / 2, VH - 22);
  },
};

// =====================================================================
//  操作说明 / 图鉴
// =====================================================================
const HelpScreen = {
  t: 0, tab: 0,
  controls: [
    ['移动', '← →  或  A D'],
    ['跳跃', 'Z / K / 空格（按住跳得更高）'],
    ['奔跑 · 能力', 'X / J / Shift（按住奔跑，点按释放）'],
    ['下砸', '空中按 ↓（砸碎裂纹砖、踩开关）'],
    ['蹬墙跳', '空中贴墙时按跳跃'],
    ['下水管 · 爬藤', '站在管口按 ↓ / 藤上按 ↑'],
    ['从单向平台落下', '按住 ↓ 再按跳跃'],
    ['暂停', 'Esc / P / Enter'],
  ],
  items: [
    ['peach', '蜜桃', '集满 100 颗加一条命'], ['power_flame', '焰桃', '扔出弹跳的火球'], ['power_frost', '霜桃', '冻住敌人变成冰块，能站能推'],
    ['power_gale', '风桃', '疾风冲刺，撞飞敌人'], ['power_titan', '巨桃', '短暂巨大化，横冲直撞'], ['heartshard', '蜜心碎片', '每关 3 枚，藏在隐秘处'],
    ['shell', '龟壳', '踩一下缩壳，再碰一下踢飞'], ['bounce', '弹弹菇', '落上去弹得很高'],
  ],
  foes: [
    ['sourbud', '梅栗宝', '踩扁它'], ['shelly', '莓龟', '踩进壳，再踢出去'], ['bramble', '刺刺莓', '浑身是刺，踩不得'], ['zipbat', '醋蝠', '靠近就会俯冲'],
    ['gummy', '跳跳果冻', '一蹦一蹦追着你'], ['wisp', '小怨灵', '你看着它，它就不敢动'], ['wasabi', '芥末食人花', '别在管口逗留'], ['bullet', '炮弹梅', '可以踩，也可以用火烧'],
  ],
  enter(g) { this.t = 0; this.tab = 0; },          // 每次进来都从"操作说明"这一页开始
  update(g) {
    this.t++;
    const I = g.in;
    if (Trans.phase) return;
    if (I.pressed('right')) { this.tab = (this.tab + 1) % 3; AudioSys.sfx('ui_move'); }
    if (I.pressed('left')) { this.tab = (this.tab + 2) % 3; AudioSys.sfx('ui_move'); }
    if (I.pressed('back') || I.pressed('pause') || I.pressed('confirm') || I.pressed('jump')) { AudioSys.sfx('ui_back'); g.go(g.helpReturn || 'title'); }
  },
  draw(x, g) {
    const F = { level: { theme: 'field' }, cam: { rx: this.t * 0.2, ry: 0, x: 0, y: 0 }, time: this.t };
    Background.draw(x, F);
    x.fillStyle = 'rgba(12,6,20,0.55)'; x.fillRect(0, 0, VW, VH);
    UI.panel(x, 16, 14, 448, 232);
    const tabName = ['操作说明', '图鉴 · 道具', '图鉴 · 敌人'][this.tab];
    Font.draw(x, tabName, VW / 2, 20, '#ffe066', { scale: 2, align: 'center', outline: '#5a1f4a' });
    x.fillStyle = '#ff9fc0'; x.fillRect(VW / 2 - 40, 38, 80, 1);
    for (let i = 0; i < 3; i++) { x.fillStyle = i === this.tab ? '#ff9fc0' : '#6a5580'; x.fillRect(VW / 2 - 10 + i * 8, 42, 5, 2); }
    let y = 52;
    if (this.tab === 0) {
      for (const [k, v] of this.controls) {
        UI.shadow(x, k, 40, y, '#ffb7cf'); UI.shadow(x, v, 150, y, '#fff8f0'); y += 17;
      }
      x.fillStyle = '#6a5580'; x.fillRect(36, y + 4, 408, 1); y += 12;
      UI.shadow(x, 'M 静音    F 全屏    支持手柄（A 跳跃 / X 能力 / Start 暂停）', 40, y, '#c8b8d8');
      UI.shadow(x, '受伤会失去能力形态；基础形态受伤则损失一条命。', 40, y + 14, '#c8b8d8');
      UI.shadow(x, '每关都有检查点旗，倒下后从那里继续。', 40, y + 28, '#c8b8d8');
    } else {
      const cell = (ix, iy, img, name, desc) => {
        const cx = 40 + ix * 208, cy = 54 + iy * 44;
        x.fillStyle = 'rgba(255,159,192,0.10)'; x.fillRect(cx, cy, 196, 40);
        x.fillStyle = '#ff9fc0'; x.fillRect(cx, cy, 1, 40);
        const w = Math.min(img.width, 30), h = Math.min(img.height, 32);
        x.drawImage(img, cx + 3, cy + (40 - h) / 2 | 0, w, h);
        UI.shadow(x, name, cx + 40, cy + 5, '#ffe066', { scale: 1 });
        Font.wrap(x, desc, cx + 40, cy + 19, 150, '#fff8f0', { shadow: 'rgba(20,8,28,0.9)' });
      };
      const list = this.tab === 1 ? this.items : this.foes;
      list.forEach((it, i) => { const img = Art.anims[it[0]] ? Art.anims[it[0]][0] : Art.sprites[it[0]]; cell(i % 2, i / 2 | 0, img, it[1], it[2]); });
    }
    UI.hint(x, '←→ 翻页    X / Esc 返回', VW / 2, 232);
  },
};

// =====================================================================
//  结局
// =====================================================================
const EndingScreen = {
  t: 0, lines: [
    '桃桃大冒险 · 蜜心传说', '', '蜜心果实回到了蜜心树梢。', '枯萎的桃枝重新抽出嫩芽，', '蜜桃王国又飘起了桃花。', '',
    '企划 · 程序 · 美术 · 音乐', '由 AI 与你共同完成', '', '全部像素画、瓦片、背景', '均由代码在启动时程序化生成', '全部音效与 14 首配乐', '由 WebAudio 实时合成', '',
    '特别感谢', '每一位跳进水管的你', '', '', 'THE  END', '', '按 Z 返回标题',
  ],
  enter(g) { this.t = 0; AudioSys.music('ending'); g.parts.clear(); },
  fake: { level: { theme: 'field' }, cam: { rx: 0, ry: 0, x: 0, y: 0 }, time: 0 },
  update(g) {
    this.t++; this.fake.time = this.t;
    g.parts.update(this.fake);
    const I = g.in;
    if (Trans.phase) return;
    if ((I.pressed('confirm') || I.pressed('jump') || I.pressed('back')) && this.t > 120) { AudioSys.sfx('ui_select'); Trans.go(() => g.go('title'), 40, 'fade'); }
  },
  draw(x, g) {
    const t = this.t, F = this.fake;
    // 黄昏天空
    x.drawImage(Art.bg.swamp.sky, 0, 0);
    x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.6; x.drawImage(glowSprite('#ffd27a', 64), VW / 2 - 48, 120, 96, 96); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    x.drawImage(Art.bg.field.layers[0].img, -((t * 0.05) % 960), 110);
    x.drawImage(Art.bg.field.layers[1].img, -((t * 0.12) % 960), 150);
    x.fillStyle = '#3f7a4a'; x.fillRect(0, 210, VW, 60); x.fillStyle = '#6cc66a'; x.fillRect(0, 210, VW, 3);
    for (let tx = 0; tx < 30; tx++) x.drawImage(Art.tiles.field.ground[tx % 3][1], tx * 16, 213);
    x.drawImage(Art.sprites.goal_tree, VW / 2 - 32, 214 - 71);
    x.drawImage(Art.sprites.heart, VW / 2 - 8, 214 - 66 + Math.round(Math.sin(t * 0.06) * 2), 16, 16);
    const img = Art.frames.base[(t % 70) < 35 ? 'win' : 'idle'][0];
    x.drawImage(img, VW / 2 + 62, 214 - 29 + 1 - Math.abs(Math.sin(t * 0.1)) * 14);
    Background.drawWeather(x, F, 'petals');
    // 卷轴字幕
    const total = this.lines.length * 14 + VH + 40, scroll = Math.max(0, (t - 60) * 0.55);
    const top = VH - scroll, shade = 'rgba(20,8,28,0.85)';
    this.lines.forEach((line, i) => {
      const y = top + i * 14;
      if (y < -10 || y > VH + 10) return;
      const big = line === 'THE  END';
      if (!big) { x.fillStyle = 'rgba(16,6,24,0.62)'; x.fillRect(0, y - 3, VW, 14); }
      Font.draw(x, line, VW / 2, big ? y - 6 : y, big ? '#ffe066' : i === 0 ? '#ffb7cf' : '#fff8f0', { align: 'center', scale: big ? 3 : 1, shadow: shade, outline: big ? '#5a1f4a' : null });
    });
    if (scroll >= total - VH - 20 && (t >> 5) % 2 === 0) UI.hint(x, '按 Z 返回标题', VW / 2, VH - 20);
  },
};
