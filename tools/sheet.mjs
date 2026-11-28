// 用法: [MODE=sprites|frames] [ONLY=子串] [COLS=10] node tools/sheet.mjs out.png scale js/a.js js/b.js ...
import { launch, fileUrl } from './cdp.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const root = join(import.meta.dirname, '..');
const [out = 'tools/out/sheet.png', scale = '5', ...scripts] = process.argv.slice(2);
const files = scripts.length ? scripts : ['js/util.js', 'js/input.js', 'js/art.js'];
const params = `mode=${process.env.MODE || 'sprites'}&anims=${process.env.ANIMS || ''}&scale=${scale}&only=${process.env.ONLY || ''}&cols=${process.env.COLS || 10}&theme=${process.env.THEME || ''}`;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#333}</style></head><body><script>
window.onerror=(m,s,l,c)=>{document.title='ERR '+m+' @'+l+':'+c;};</script>` +
  files.map(f => `<script src="${fileUrl(join(root, f))}"></script>`).join('') +
  `<script src="${fileUrl(join(import.meta.dirname, process.env.PAGE || 'sheetpage.js'))}"></script></body></html>`;
const tmp = join(root, 'tools', 'out', '_sheet.html');
mkdirSync(join(root, 'tools', 'out'), { recursive: true });
writeFileSync(tmp, html);
const s = await launch({ width: 1600, height: 1000 });
try {
  await s.goto(fileUrl(tmp) + '?' + params);
  await new Promise(r => setTimeout(r, 300));
  const sz = JSON.parse(await s.eval('JSON.stringify(window.__sheet || null)'));
  if (!sz) throw new Error('sheet failed: ' + await s.eval('document.title') + ' | ' + s.errors.join(' | '));
  const { w, h } = sz;
  await s.send('Emulation.setDeviceMetricsOverride', { width: w, height: Math.ceil(h), deviceScaleFactor: 1, mobile: false });
  await new Promise(r => setTimeout(r, 150));
  await s.shot(resolve(root, out));
  const warns = await s.eval('typeof ArtWarnings !== "undefined" ? JSON.stringify(ArtWarnings) : "[]"');
  console.log('sheet', w + 'x' + Math.ceil(h), '→', out, '| errors:', s.errors.length, '| palette warnings:', warns);
} finally { await s.close(); }
