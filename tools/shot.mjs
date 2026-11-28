// 截图工具：node tools/shot.mjs out.png "查询串" ["加载后执行的JS"] [scale] [width] [height]
import { launch, fileUrl } from './cdp.mjs';
import { join, resolve } from 'node:path';
const root = join(import.meta.dirname, '..');
const [out = 'tools/out/shot.png', query = '', script = '', scale = '2', width = '960', height = '540'] = process.argv.slice(2);
const s = await launch({ width: +width, height: +height, scale: +scale });
const t0 = Date.now();
try {
  await s.goto(fileUrl(join(root, 'index.html')) + (query ? '?' + query : ''));
  for (let i = 0; i < 100; i++) { if (await s.eval('!!window.__ready')) break; await new Promise(r => setTimeout(r, 100)); }
  if (!await s.eval('!!window.__ready')) throw new Error('game did not boot: ' + s.errors.join(' | '));
  await new Promise(r => setTimeout(r, 250));
  if (script) console.log('eval →', JSON.stringify(await s.eval(script)));
  await new Promise(r => setTimeout(r, 120));
  await s.shot(resolve(root, out));
  console.log('shot', out, '|', ((Date.now() - t0) / 1000).toFixed(1) + 's', '| js errors:', s.errors.length);
  for (const e of s.errors.slice(0, 8)) console.log('  ERR', String(e).split('\n').slice(0, 3).join(' / ').slice(0, 400));
} finally { await s.close(); }
