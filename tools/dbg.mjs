// 调试小工具：在测试页面里执行一段脚本（已注入 tools/solver_page.js），打印返回值，可选截图
//   node tools/dbg.mjs "SOLVER.prepare('1-1', {from: 128}); return MOMO.info();"
//   node tools/dbg.mjs tools/out/x.png "MOMO.start('1-1', {x: 100}); await MOMO.run(30); return 1;"
import { launch, fileUrl } from './cdp.mjs';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const root = join(import.meta.dirname, '..');
const argv = process.argv.slice(2);
const shotArg = argv.find(a => /\.png$/i.test(a));
const script = argv.filter(a => a !== shotArg).join(' ');
const s = await launch({ width: 960, height: 540 });
try {
  await s.goto(fileUrl(join(root, 'index.html')) + '?test=1&mute=1');
  for (let i = 0; i < 100; i++) { if (await s.eval('!!window.__ready')) break; await new Promise(r => setTimeout(r, 100)); }
  await s.eval(readFileSync(join(root, 'tools', 'solver_page.js'), 'utf8'));
  const r = await s.eval(`(async () => { ${script} })()`);
  console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 1));
  if (shotArg) {
    await s.eval(`Game.noRepaint = false; requestAnimationFrame(function repaint() { Game.render(); if (!Game.noRepaint) requestAnimationFrame(repaint); }); 1`);
    await new Promise(r => setTimeout(r, 250));
    await s.shot(resolve(root, shotArg));
    console.log('shot', shotArg);
  }
  console.log('errors:', s.errors.length); for (const e of s.errors.slice(0, 5)) console.log('  ERR', String(e).split('\n').slice(0, 4).join(' / ').slice(0, 600));
} finally { await s.close(); }
