// README 用的画廊：每关挑一处有代表性的地方各截一张屏，拼成 screenshots/levels.png；
// 标题、剧情、地图、说明、暂停、结算各截一张，拼成 screenshots/ui.png
//   node tools/gallery.mjs              → 两张都生成
//   node tools/gallery.mjs levels       → 只生成关卡画廊；  gallery.mjs ui → 只生成界面画廊
//   node tools/gallery.mjs levels 3     → 只截第 3 张（调机位用）
// 截图前先在测试页面里跑一小段脚本：把主角摆到有代表性的位置、摆好这一关的能力形态，再等相机跟稳
import { launch, fileUrl } from './cdp.mjs';
import { join, resolve, dirname } from 'node:path';
import { writeFileSync, mkdirSync } from 'node:fs';
const root = join(import.meta.dirname, '..');
const which = (process.argv[2] || 'all').toLowerCase();
const pick = +(process.argv[3] || 0);
const SCALE = 2, CW = 480 * SCALE, CH = 270 * SCALE, GAP = 6, CAP = 30;

// [标签, 截图前在页面里执行的脚本, 之后再空跑的帧数]
// 主角离告示牌太近（24 像素内）会弹出说明气泡，机位要避开
const GROUND = 15 * 16 - 22;      // 主脚线的地面在第 15 行，主角 22px 高
const at = (id, col, y) => `MOMO.start('${id}', { x: ${col} * 16 + 3, y: ${y} });`;
const form = f => `Game.player.setForm(Game, '${f}', true);`;
const LEVELS = [
  // 站在一排问号砖底下；右边的梅栗宝离得够远，等相机跟稳的这 90 帧里走不过来
  ['1-1 桃花原野', `${at('1-1', 36, GROUND)} ${form('flame')}`, 90],
  ['1-2 蜜糖洞窟', `${at('1-2', 60, GROUND)} ${form('frost')}`, 90],
  ['1-3 霜雪峰', `MOMO.start('1-3'); MOMO.tp(160); ${form('gale')}`, 90],
  // 巨桃站在告示牌和云朵台阶之间：砖柱、云台上的蜜桃、石屋（里面是碎片）都进画面。巨桃 40px 高
  ['1-4 天空果园', `${at('1-4', 84, 15 * 16 - 40)} ${form('titan')} Game.player.transformT = 0;`, 40],
  // 酸潭左岸的边上：潭里的酸鲤、潭心的石台和碎片都进画面
  ['1-5 酸雾沼泽', `${at('1-5', 81, GROUND)} ${form('frost')}`, 90],
  // Boss（第 300 列）要等主角走到离它 190 像素内才开打：吼 2 秒、落闸、血条亮出来。截在吼到一半的时候
  ['1-6 酸梅城堡', `${at('1-6', 291, GROUND)} ${form('flame')}`, 100],
];
const UIS = [
  ['标题', `Game.save.completed = false; Game.save.unlocked = 1; Game.go('title'); await MOMO.run(80);`, 0],
  ['剧情', `Game.go('story');`, 240],
  ['世界地图', `Game.save.unlocked = 6; Game.lives = 5; Game.score = 12345; Game.goMap(3);`, 60],
  ['操作说明', `Game.helpReturn = 'title'; Game.go('help');`, 40],
  ['暂停', `MOMO.start('1-1'); await MOMO.run(40); Game.peaches = 23; Game.shardsGot = [true, false, true]; MOMO.in.set('pause', true); Game.step(); MOMO.in.set('pause', false); MOMO.in.set('down', true); Game.step(); MOMO.in.set('down', false);`, 20],
  ['通关结算', `MOMO.start('1-1'); Game.peaches = 40; Game.levelPeaches = 40; Game.levelPeachTotal = 52; Game.shardsGot = [true, true, false]; Game.level.entities.filter(e => e.isEnemy).forEach(e => e.dead = true); MOMO.tp(300); MOMO.in.set('right', true); await MOMO.run(260); MOMO.in.clear();`, 230],
];

const stitch = (s, tiles, labels, ncol) => s.eval(`(async () => {
  const nrow = Math.max(1, Math.ceil(${tiles.length} / ${ncol}));
  const c = document.createElement('canvas');
  c.width = ${GAP} + ${ncol} * (${CW} + ${GAP}); c.height = ${GAP} + nrow * (${CH} + ${GAP});
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  x.fillStyle = '#14101c'; x.fillRect(0, 0, c.width, c.height);
  const imgs = ${JSON.stringify(tiles)}, labels = ${JSON.stringify(labels)};
  for (let i = 0; i < imgs.length; i++) {
    const im = new Image(); im.src = 'data:image/png;base64,' + imgs[i]; await im.decode();
    const px = ${GAP} + (i % ${ncol}) * (${CW} + ${GAP}), py = ${GAP} + Math.floor(i / ${ncol}) * (${CH} + ${GAP});
    x.drawImage(im, px, py);
    if (labels[i]) {
      x.fillStyle = 'rgba(20,16,28,0.85)'; x.fillRect(px, py + ${CH} - ${CAP} - 10, Font.width(labels[i], 2) + 24, ${CAP});
      Font.draw(x, labels[i], px + 12, py + ${CH} - ${CAP} - 3, '#fff6e0', { scale: 2 });
    }
  }
  return c.toDataURL('image/png'); })()`);

const s = await launch({ width: CW, height: CH, scale: 1 });
try {
  await s.goto(fileUrl(join(root, 'index.html')) + '?test=1&mute=1');
  for (let i = 0; i < 100; i++) { if (await s.eval('!!window.__ready')) break; await new Promise(r => setTimeout(r, 100)); }
  if (!await s.eval('!!window.__ready')) throw new Error('game did not boot: ' + s.errors.join(' | '));
  for (const [name, list, ncol] of [['levels', LEVELS, 2], ['ui', UIS, 2]]) {
    if (which !== 'all' && which !== name) continue;
    const shots = pick ? [list[pick - 1]].filter(Boolean) : list;
    if (!shots.length) continue;
    const tiles = [], labels = [], states = [];
    for (const [label, code, frames] of shots) {
      states.push(await s.eval(`(async () => { ${code} await MOMO.run(${frames}); return Game.state + ' ' + JSON.stringify(MOMO.info()); })()`));
      await new Promise(r => setTimeout(r, 120));
      const r = await s.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: CW, height: CH, scale: 1 } });
      tiles.push(r.data); labels.push(label);
    }
    const out = resolve(root, pick ? `tools/out/_gallery_${name}_${pick}.png` : `screenshots/${name}.png`);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, Buffer.from((await stitch(s, tiles, labels, shots.length === 1 ? 1 : ncol)).split(',')[1], 'base64'));
    console.log(name, '→', out, '| errors:', s.errors.length);
    shots.forEach(([label], i) => console.log('  ', label.padEnd(10, '　'), states[i].slice(0, 170)));
  }
  for (const e of s.errors.slice(0, 6)) console.log('  ERR', String(e).split('\n').slice(0, 3).join(' / ').slice(0, 400));
} finally { await s.close(); }
