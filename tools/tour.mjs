// 关卡巡视：把角色依次传送到指定的几列，各截一张屏，拼成总览图
//   node tools/tour.mjs 1-1 12,40,66,...                      → tools/out/tour_1-1.png（每屏 640x360，3 列）
//   node tools/tour.mjs 1-2 40,60 out.png 1 2                  → 每屏 960x540（2 倍放大），1 列：看细节用
// 传送到哪一列由 MOMO.tp 决定（落到这一列从上往下第一个头顶留得出两格的落脚面）
import { launch, fileUrl } from './cdp.mjs';
import { join, resolve } from 'node:path';
import { writeFileSync, mkdirSync } from 'node:fs';
const root = join(import.meta.dirname, '..');
const [id = '1-1', xs = '', outArg = '', ncolArg = '', scaleArg = ''] = process.argv.slice(2);
const out = resolve(root, outArg || `tools/out/tour_${id}.png`);
const cols = xs.split(',').map(Number).filter(n => !isNaN(n));
const SCALE = +(scaleArg || 4 / 3), CW = Math.round(480 * SCALE), CH = Math.round(270 * SCALE);
const NCOL = +(ncolArg || 3), NROW = Math.max(1, Math.ceil(cols.length / NCOL));
const s = await launch({ width: CW, height: CH, scale: 1 });
const tiles = [];
try {
  await s.goto(fileUrl(join(root, 'index.html')) + `?level=${id}&test=1&mute=1`);
  for (let i = 0; i < 100; i++) { if (await s.eval('!!window.__ready')) break; await new Promise(r => setTimeout(r, 100)); }
  for (const x of cols) {
    await s.eval(`MOMO.tp(${x})`);
    await new Promise(r => setTimeout(r, 120));
    const r = await s.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: CW, height: CH, scale: 1 } });
    tiles.push(Buffer.from(r.data, 'base64'));
  }
  // 拼图：在页面里合成
  const sheet = await s.eval(`(async () => {
    const c = document.createElement('canvas'); c.width = ${CW} * ${NCOL}; c.height = ${CH} * ${NROW};
    const x = c.getContext('2d');
    const imgs = ${JSON.stringify(tiles.map(t => t.toString('base64')))};
    for (let i = 0; i < imgs.length; i++) { const im = new Image(); im.src = 'data:image/png;base64,' + imgs[i]; await im.decode(); x.drawImage(im, (i % ${NCOL}) * ${CW}, Math.floor(i / ${NCOL}) * ${CH}); x.fillStyle = 'rgba(0,0,0,0.6)'; x.fillRect((i % ${NCOL}) * ${CW}, Math.floor(i / ${NCOL}) * ${CH} + 20, 90, 20); x.fillStyle = '#fff'; x.font = '14px monospace'; x.fillText('x=' + ${JSON.stringify(cols)}[i], (i % ${NCOL}) * ${CW} + 8, Math.floor(i / ${NCOL}) * ${CH} + 35); }
    return c.toDataURL('image/png'); })()`);
  mkdirSync(join(root, 'tools/out'), { recursive: true });
  writeFileSync(out, Buffer.from(sheet.split(',')[1], 'base64'));
  const info = await s.eval('JSON.stringify(MOMO.info())');
  console.log('tour', id, '→', out, '| errors:', s.errors.length, info);
  for (const e of s.errors.slice(0, 6)) console.log('  ERR', String(e).split('\n').slice(0, 3).join(' / ').slice(0, 400));
} finally { await s.close(); }
