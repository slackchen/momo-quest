// =====================================================================
//  hud.js — 界面小部件 + 游玩中 HUD
// =====================================================================
'use strict';

const UI = {
  /** 像素风窗口：半透明深底 + 亮边 + 粉色四角 */
  panel(ctx, x, y, w, h, opts = {}) {
    x = Math.round(x); y = Math.round(y);
    ctx.fillStyle = opts.fill || 'rgba(30,16,40,0.93)'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = opts.border || '#8a6aa8'; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
    ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x + 1, y + 1, w - 2, 1);
    ctx.fillStyle = opts.accent || '#ff9fc0';
    for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w - 1, y, -1, 1], [x, y + h - 1, 1, -1], [x + w - 1, y + h - 1, -1, -1]]) {
      ctx.fillRect(cx, cy, 1, 1); ctx.fillRect(cx + dx, cy, 2, 1); ctx.fillRect(cx, cy + dy, 1, 2);
    }
  },
  text(ctx, str, x, y, color = '#fff8f0', opts = {}) { return Font.draw(ctx, str, x, y, color, opts); },
  shadow(ctx, str, x, y, color, opts = {}) { return Font.draw(ctx, str, x, y, color, { shadow: 'rgba(20,8,28,0.9)', ...opts }); },
  /** 菜单项，选中时前面有蜜桃光标 */
  menu(ctx, items, sel, x, y, lineH, t, opts = {}) {
    const scale = opts.scale || 2;
    items.forEach((it, i) => {
      const on = i === sel, yy = y + i * lineH;
      const label = typeof it === 'string' ? it : it.label;
      const disabled = typeof it === 'object' && it.disabled;
      const col = disabled ? '#8a7a98' : on ? (opts.selColor || '#ffe066') : (opts.color || '#fff8f0');
      const w = Font.width(label, scale);
      const xx = opts.align === 'left' ? x : x - w / 2;
      if (on) {
        const bob = Math.round(Math.sin(t * 0.18) * 1.5);
        ctx.drawImage(Art.anims.peach[(t >> 3) % 4], Math.round(xx - 16 + bob), Math.round(yy + (12 * scale - 12) / 2));
        if (opts.bar !== false) { ctx.fillStyle = 'rgba(255,159,192,0.16)'; ctx.fillRect(Math.round(xx - 22), yy - 3, w + 40, 12 * scale + 6); }
      }
      Font.draw(ctx, label, xx, yy, col, { scale, shadow: 'rgba(20,8,28,0.9)' });
    });
  },
  /** 文本按钮 */
  hint(ctx, str, x, y, align = 'center', color = '#fff8f0') {
    Font.draw(ctx, str, x, y, color, { align, shadow: 'rgba(20,8,28,0.9)' });
  },
  bar(ctx, x, y, w, h, k, fg, bg = 'rgba(0,0,0,0.5)') {
    ctx.fillStyle = bg; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = '#3a2248'; ctx.fillRect(x, y, w, h);
    const fw = Math.round(w * U.clamp01(k));
    ctx.fillStyle = fg; ctx.fillRect(x, y, fw, h);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x, y, fw, 1);
  },
};

const HUD = {
  draw(x, g) {
    if (!g.level) return;
    const p = g.player, t = g.time;
    // ---------- 左上：蜜桃 / 蜜心 / 生命 ----------
    x.drawImage(Art.anims.peach[(t >> 3) % 4], 8, 6);
    UI.shadow(x, '×' + String(g.peaches).padStart(2, '0'), 22, 9);
    for (let i = 0; i < g.shardsTotal; i++) {
      const on = g.shardsGot[i];
      x.globalAlpha = on ? 1 : 0.28;
      x.drawImage(Art.sprites.heart, 8 + i * 10, 22, 9, 9);
      x.globalAlpha = 1;
    }
    x.drawImage(Art.sprites.face, 5, 34, 11, 10);
    UI.shadow(x, '×' + Math.max(0, g.lives), 20, 36);
    // ---------- 右上：分数 / 时间 ----------
    UI.shadow(x, String(g.score).padStart(6, '0'), VW - 8, 8, '#ffe066', { align: 'right' });
    const sec = Math.floor(g.playT / 60), mm = String(Math.floor(sec / 60)).padStart(2, '0'), ss = String(sec % 60).padStart(2, '0');
    UI.shadow(x, mm + ':' + ss, VW - 8, 20, '#fff8f0', { align: 'right' });
    // 形态提示
    if (p.form !== 'base' && p.form !== 'titan') {
      const img = Art.sprites['power_' + p.form];
      x.drawImage(img, VW - 20, 32);
    }
    // 巨桃计时条
    if (p.big) {
      const w = 80;
      UI.text(x, '巨桃', VW / 2 - w / 2 - 4, VH - 22, '#ffe066', { align: 'right', shadow: 'rgba(20,8,28,0.9)' });
      UI.bar(x, VW / 2 - w / 2, VH - 20, w, 5, p.titanT / 600, p.titanT < 150 && (t >> 3) % 2 ? '#ffffff' : '#ffc93c');
    }
    // 连击
    if (p.combo > 1) UI.shadow(x, '连击 ×' + p.combo, VW - 10, 46, '#ff9fc0', { align: 'right', scale: 1 });

    // ---------- Boss 血条 ----------
    // 开战（吼叫 + 落闸）那一刻才亮血条；之前 Boss 头上只有"!"提示
    if (g.boss && g.boss.activated && !g.boss.dead && g.boss.hp > 0) {
      const w = 150, bx = VW / 2 - w / 2;
      UI.text(x, g.boss.name, VW / 2, 6, '#ffd9e6', { align: 'center', shadow: 'rgba(20,8,28,0.9)' });
      UI.bar(x, bx, 17, w, 6, g.boss.hp / g.boss.maxHp, '#ff4f6e');
    }

    // ---------- 告示牌气泡 ----------
    if (g.signT > 0 && g.signText) {
      const s = g.signEnt;
      // 牌子上的字是按换行符分好行的：行数和框宽都要按拆好的行算（按总宽度估的话，两行的牌子会被算成一行）
      const maxW = 190, scale = 1, ls = Font.lines(g.signText, maxW, scale);
      const w = Math.min(maxW, Math.max(...ls.map(l => Font.width(l, scale)))) + 14, h = ls.length * 12 + 10;
      let bx = (s ? s.cx - g.cam.rx : VW / 2) - w / 2, by = (s ? s.top - g.cam.ry : 100) - h - 14;
      bx = U.clamp(bx, 4, VW - w - 4); by = Math.max(20, by);
      UI.panel(x, bx, by, w, h, { accent: '#c8a070', border: '#a8784a', fill: 'rgba(50,32,28,0.94)' });
      Font.wrap(x, g.signText, bx + 7, by + 5, maxW, '#fff3d8', { lineHeight: 12 });
      x.fillStyle = '#a8784a';
      const tipX = U.clamp((s ? s.cx - g.cam.rx : VW / 2), bx + 8, bx + w - 8);
      x.fillRect(tipX - 3, by + h, 7, 1); x.fillRect(tipX - 2, by + h + 1, 5, 1); x.fillRect(tipX - 1, by + h + 2, 3, 1); x.fillRect(tipX, by + h + 3, 1, 1);
    }

    // ---------- 关卡开场卡片 ----------
    if (g.cardT > 0) {
      const k = g.cardT, fadeIn = U.clamp01((110 - k) / 14), fadeOut = U.clamp01(k / 36);
      const a = Math.min(fadeIn, fadeOut), slide = (1 - U.ease.outCubic(fadeIn)) * -20;
      x.globalAlpha = a * 0.55; x.fillStyle = '#14081e'; x.fillRect(0, 92, VW, 62); x.globalAlpha = a;
      x.fillStyle = '#ff9fc0'; x.fillRect(0, 92, VW, 1); x.fillRect(0, 153, VW, 1);
      UI.shadow(x, g.level.id, VW / 2 + slide, 98, '#ffe066', { align: 'center', scale: 2 });
      UI.shadow(x, g.level.name, VW / 2 + slide, 122, '#fff8f0', { align: 'center', scale: 2 });
      if (!g.level.def.meta.sub) UI.shadow(x, '蜜心碎片 ' + g.shardsGot.filter(Boolean).length + '/' + g.shardsTotal + '   最佳 ' + fmtTime(g.save && g.save.best[g.level.id] && g.save.best[g.level.id].time), VW / 2, 142, '#c8b8d8', { align: 'center' });
      x.globalAlpha = 1;
    }
  },
};

function fmtTime(frames) {
  if (!frames) return '--:--';
  const sec = Math.floor(frames / 60);
  return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
}
