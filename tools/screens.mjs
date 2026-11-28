// 界面走查：把各个界面各截一张，拼成总览图 tools/out/screens.png
import { launch, fileUrl } from './cdp.mjs';
import { join, resolve } from 'node:path';
import { writeFileSync, mkdirSync } from 'node:fs';
const root = join(import.meta.dirname, '..');
const out = resolve(root, process.argv[2] || 'tools/out/screens.png');
const only = process.argv[3] || '';
const CW = 640, CH = 360, NCOL = 3;
const shots = [
  ['title-wait', `Game.save.completed = false; Game.save.unlocked = 1; Game.go('title');`, 70],
  ['title-menu', `Game.save.unlocked = 4; Game.save.completed = true; Game.go('title'); await MOMO.run(40); MOMO.in.set('jump', true); Game.step(); await MOMO.run(30);`, 0],
  ['story-1', `Game.go('story');`, 230],
  ['story-2', `MOMO.in.set('confirm', true); Game.step(); MOMO.in.set('confirm', false); await MOMO.run(30); MOMO.in.set('confirm', true); Game.step(); MOMO.in.set('confirm', false);`, 260],
  ['map', `Game.save.unlocked = 6; Game.lives = 5; Game.score = 12345; Game.goMap(3);`, 50],
  ['help-1', `Game.helpReturn = 'title'; Game.go('help');`, 30],
  ['help-2', `MOMO.in.set('right', true); Game.step(); MOMO.in.set('right', false);`, 20],
  ['pause', `MOMO.start('1-1'); await MOMO.run(140); Game.peaches = 23; Game.shardsGot = [true, false, false]; MOMO.in.set('pause', true); Game.step(); MOMO.in.set('pause', false); MOMO.in.set('down', true); Game.step(); MOMO.in.set('down', false);`, 20],
  ['play-card', `MOMO.start('1-1'); Game.cardT = 90;`, 30],
  ['play-sign', `Game.cardT = 0; MOMO.tp(4);`, 20],
  ['clear', `MOMO.start('1-1'); Game.peaches = 40; Game.levelPeaches = 40; Game.levelPeachTotal = 52; Game.shardsGot = [true, true, false]; Game.level.entities.filter(e => e.isEnemy).forEach(e => e.dead = true); MOMO.tp(300); MOMO.in.set('right', true); await MOMO.run(260); MOMO.in.clear();`, 230],
  ['gameover', `Game.lives = 0; Game.score = 9870; Game.go('gameover');`, 170],
  ['ending-a', `Game.go('ending');`, 420],
  ['ending-b', ``, 1500],
];
const s = await launch({ width: CW, height: CH, scale: 1 });
const tiles = [], labels = [];
try {
  await s.goto(fileUrl(join(root, 'index.html')) + '?test=1&mute=1');
  for (let i = 0; i < 100; i++) { if (await s.eval('!!window.__ready')) break; await new Promise(r => setTimeout(r, 100)); }
  for (const [name, code, frames] of shots) {
    if (only && !name.includes(only)) continue;
    await s.eval(`(async () => { ${code} await MOMO.run(${frames}); return Game.state; })()`);
    await new Promise(r => setTimeout(r, 90));
    const r = await s.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: CW, height: CH, scale: 1 } });
    tiles.push(r.data); labels.push(name + ' [' + await s.eval('Game.state') + ']');
  }
  const nrow = Math.ceil(tiles.length / NCOL);
  const sheet = await s.eval(`(async () => {
    const c = document.createElement('canvas'); c.width = ${CW} * ${NCOL}; c.height = ${CH} * ${nrow};
    const x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height);
    const imgs = ${JSON.stringify(tiles)}, labels = ${JSON.stringify(labels)};
    for (let i = 0; i < imgs.length; i++) { const im = new Image(); im.src = 'data:image/png;base64,' + imgs[i]; await im.decode(); const px = (i % ${NCOL}) * ${CW}, py = Math.floor(i / ${NCOL}) * ${CH}; x.drawImage(im, px, py); x.fillStyle = 'rgba(0,0,0,0.7)'; x.fillRect(px, py, x.measureText(labels[i]).width + 150, 18); x.fillStyle = '#0f0'; x.font = '12px monospace'; x.fillText(labels[i], px + 4, py + 13); }
    return c.toDataURL('image/png'); })()`);
  mkdirSync(join(root, 'tools/out'), { recursive: true });
  writeFileSync(out, Buffer.from(sheet.split(',', 1)[0] === 'data:image/png;base64' ? sheet.split(',')[1] : '', 'base64'));
  console.log('screens →', out, '|', labels.join(', '), '| errors:', s.errors.length);
  for (const e of s.errors.slice(0, 6)) console.log('  ERR', String(e).split('\n').slice(0, 3).join(' / ').slice(0, 400));
} finally { await s.close(); }
