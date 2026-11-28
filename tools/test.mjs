// 机制测试运行器：node tools/test.mjs [名字过滤...]
// 每个测试都在干净加载的页面里运行；测试内抛错或期间出现 JS 异常都算失败。
import { launch, fileUrl } from './cdp.mjs';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
const root = join(import.meta.dirname, '..');
const pageTests = ['tests_page.js', 'tests_page2.js'].map(f => readFileSync(join(import.meta.dirname, f), 'utf8')).join(';');
const filters = process.argv.slice(2);
const s = await launch({ width: 640, height: 360 });
let pass = 0, fail = 0; const failures = [];
const load = async () => {
  await s.goto(fileUrl(join(root, 'index.html')) + '?test=1&mute=1');
  for (let i = 0; i < 100; i++) { if (await s.eval('!!window.__ready')) break; await new Promise(r => setTimeout(r, 100)); }
  if (!await s.eval('!!window.__ready')) throw new Error('game did not boot: ' + s.errors.join(' | '));
  await s.eval(pageTests);
};
try {
  await load();
  const names = (await s.eval('Object.keys(window.TESTS)')).filter(n => !filters.length || filters.some(f => n.includes(f)));
  const t0 = Date.now();
  for (const name of names) {
    await load();
    const errBefore = s.errors.length;
    let res;
    try { res = await s.eval(`TESTS[${JSON.stringify(name)}]().then(r => ({ ok: true, r: String(r) }), e => ({ ok: false, r: String(e && e.message || e) }))`); }
    catch (e) { res = { ok: false, r: 'eval error: ' + e.message.slice(0, 400) }; }
    const jsErr = s.errors.slice(errBefore);
    if (res.ok && jsErr.length === 0) { pass++; console.log('PASS', name.padEnd(34), res.r); }
    else {
      fail++; failures.push(name);
      console.log('FAIL', name.padEnd(34), res.r);
      for (const e of jsErr.slice(0, 2)) console.log('       js:', String(e).split('\n').slice(0, 3).join(' | ').slice(0, 420));
    }
  }
  console.log(`\n${pass} passed, ${fail} failed  (${((Date.now() - t0) / 1000).toFixed(1)}s)` + (fail ? '\n  failed: ' + failures.join(', ') : ''));
} finally { await s.close(); }
process.exit(fail ? 1 : 0);
