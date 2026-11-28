// 单张高清界面截图：node tools/one.mjs out.png "脚本" [帧数=0]
import { launch, fileUrl } from './cdp.mjs';
import { join, resolve } from 'node:path';
const root = join(import.meta.dirname, '..');
const [out = 'tools/out/one.png', script = '""', frames = '0'] = process.argv.slice(2);
const s = await launch({ width: 1440, height: 810, scale: 2 });
try {
  await s.goto(fileUrl(join(root, 'index.html')) + '?test=1&mute=1');
  for (let i = 0; i < 100; i++) { if (await s.eval('!!window.__ready')) break; await new Promise(r => setTimeout(r, 100)); }
  console.log('→', JSON.stringify(await s.eval(`(async () => { ${script}; await MOMO.run(${frames}); return MOMO.info(); })()`)));
  await new Promise(r => setTimeout(r, 150));
  await s.shot(resolve(root, out));
  console.log('shot', out, '| errors:', s.errors.length); for (const e of s.errors.slice(0, 4)) console.log('  ERR', String(e).split('\n').slice(0, 3).join(' / ').slice(0, 400));
} finally { await s.close(); }
