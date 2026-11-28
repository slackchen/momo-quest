// 自动通关求解器：让机器人把关卡真的打一遍，证明它通得过
//   node tools/solve.mjs 1-1                          主线通关（可以用关卡里拿到的能力）
//   node tools/solve.mjs 1-1 --strict                 严格模式：拿掉所有能力道具，只用最基础的身手
//   node tools/solve.mjs 1-1 --goals=shard:1          自定义目标，逗号分隔、按顺序完成：
//                                                       goal  boss  enterPipe  exitPipe  key  switch  form:名字  x:列号  shard:序号  at:列/行[/半径]  stay:帧数
//   node tools/solve.mjs 1-1 --audit                  快照 / 还原自检（搜索可靠性的前提）
//   node tools/solve.mjs 1-1 --shots                  按找到的路线重放，每 2 秒截一张图 → tools/out/solve_1-1*.png
//   node tools/solve.mjs 1-1 --replay [--big]         不重新求解，按上次保存的路线回放截图（--big 每张 960x540）
//   加 --step=6 可以截得密一点（每 6 个动作一张，默认 30；适合看一小段挑战）
// 其它选项：--beam=32（默认；卡住时会自动翻倍重搜，显式给了就固定）--seconds=900 --stall=1500（帧） --form=flame --seed=1 --from=列号（从关卡中段开始）
import { launch, fileUrl } from './cdp.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const root = join(import.meta.dirname, '..');
const args = process.argv.slice(2);
const id = args.find(a => !a.startsWith('--')) || '1-1';
const flag = n => args.includes('--' + n);
const val = (n, d) => { const a = args.find(x => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; };
function parseGoals(s) {
  if (!s) return [{ goal: true }];
  if (s.trim().startsWith('[')) return JSON.parse(s);
  return s.split(',').map(t => {
    const [k, v] = t.split(':');
    if (['goal', 'boss', 'enterPipe', 'exitPipe', 'key', 'switch'].includes(k)) return { [k]: true };
    if (k === 'form') return { form: v };                                    // 变成某个形态（flame / frost / gale / titan）：先站到能力砖跟前，再靠搜索把道具拿到手
    if (k === 'at') { const [tx, ty, r] = v.split('/').map(Number); return { tx, ty, r: r || 0.6 }; }
    return { [k]: +v };
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const opts = { level: id, goals: parseGoals(val('goals', '')), strict: flag('strict'), maxSeconds: +val('seconds', 900), stallFrames: +val('stall', 1500), seed: +val('seed', 1) };
if (val('form')) opts.form = val('form');
if (val('from')) opts.from = +val('from');
if (val('beam')) opts.beam = +val('beam');            // 不给就由页面里的 solve 自己定（默认 32，卡住自动翻倍）
const tag = id.replace(/\W/g, '_') + (opts.strict ? '_strict' : '') + (opts.from ? '_from' + opts.from : '') + (val('goals') ? '_' + val('goals').replace(/\W/g, '') : '');
const savedPath = join(root, 'tools', 'out', `solve_${tag}.json`);
mkdirSync(join(root, 'tools', 'out'), { recursive: true });

const s = await launch({ width: 960, height: 540 });
// 主流程返回退出码，不在里面 process.exit()：那会跳过后面的 finally，浏览器和它的临时目录就留在了那儿
async function main() {
  await s.goto(fileUrl(join(root, 'index.html')) + '?test=1&mute=1');
  for (let i = 0; i < 100; i++) { if (await s.eval('!!window.__ready')) break; await sleep(100); }
  await s.eval(readFileSync(join(root, 'tools', 'solver_page.js'), 'utf8'));

  if (flag('audit')) {
    console.log('self test:', await s.eval(`SOLVER.selfTest(${JSON.stringify(id)})`));
    const cols = (val('cols', '2,30,60,100,140,190,230,258,290') + '').split(',').map(Number);
    const form = val('form') ? { form: val('form') } : {};
    let bad = 0;
    for (const c of cols) {
      const r = await s.eval(`SOLVER.audit(${JSON.stringify(id)}, Object.assign({ start: g => { MOMO.tp(${c}); g.cardT = 0; } }, ${JSON.stringify(form)}), 20, 80, ${c + 11})`);
      if (r.ok) console.log(`  col ${c}: ok (${r.slices} slices) → x=${(r.end.x / 16).toFixed(1)} y=${(r.end.y / 16).toFixed(1)} state=${r.end.pstate} form=${r.end.form}`);
      else { bad++; console.log(`  col ${c}: MISMATCH at slice ${r.slice} (snapshot was at x=${(r.snap.x / 16).toFixed(1)} y=${(r.snap.y / 16).toFixed(1)})\n    ${r.diff}`); }
    }
    console.log(bad ? `AUDIT FAILED (${bad}/${cols.length})` : `audit ok: ${cols.length} start points, snapshot/restore is exact`);
    console.log('page errors:', s.errors.length); for (const e of s.errors.slice(0, 5)) console.log('  ERR', String(e).split('\n').slice(0, 3).join(' / ').slice(0, 500));
    return bad ? 1 : 0;
  }

  // ---------------- 求解 ----------------
  let res;
  if (flag('replay')) {
    const saved = JSON.parse(readFileSync(savedPath, 'utf8'));
    res = { ok: true, path: saved.path, frames: saved.frames, replayOnly: true };
    console.log(`replaying saved route for ${tag}: ${saved.frames} frames`);
  } else {
    await s.eval(`window.__res = null; SOLVER.solve(${JSON.stringify(opts)}).then(r => { window.__res = r; }, e => { window.__res = { ok: false, error: String(e && e.stack || e) }; }); 'started'`);
    let last = -1, wall = 0;
    for (;;) {
      await sleep(1500); wall += 1.5;
      res = await s.eval('window.__res');
      const st = await s.eval('JSON.stringify({ slices: SOLVER.stat.slices, exp: SOLVER.stat.expansions, deaths: SOLVER.stat.deaths.length, best: SOLVER.stat.best, ms: SOLVER.stat.ms, wall: SOLVER.stat.wall })').then(JSON.parse);
      if (st.slices !== last && st.best) { last = st.slices; console.log(`[${(st.wall || 0).toFixed(0).padStart(4)}s] slice ${String(st.slices).padStart(5)} | goal ${st.best.goals} | col ${st.best.col} row ${st.best.row} | t=${st.best.t} reach=${st.best.reach} | expansions ${st.exp} deaths ${st.deaths} | ms/exp ${st.ms ? ((st.ms.restore + st.ms.sim + st.ms.snap) / Math.max(1, st.exp)).toFixed(2) : '-'}`); }
      if (res) break;
      if (wall > opts.maxSeconds + 60) { console.log('driver timeout'); break; }
    }
    res = await s.eval('window.__res');
    if (!res) return 2;
    if (res.error) { console.log('SOLVER ERROR:\n' + res.error); for (const e of s.errors.slice(0, 5)) console.log('  ERR', String(e).split('\n').slice(0, 4).join(' / ').slice(0, 600)); return 1; }
    const { path, topDeaths, ...brief } = res;
    console.log(JSON.stringify(brief));
    if (topDeaths) console.log('where the bots died (top):\n  ' + topDeaths.map(([k, n]) => `${n.toString().padStart(5)}  ${k}`).join('\n  '));
    if (res.ok) writeFileSync(savedPath, JSON.stringify({ opts, path, frames: res.frames }));
  }

  // ---------------- 结果 / 回放截图 ----------------
  if (!res.ok) { console.log('page errors:', s.errors.length); return 1; }
  const { path } = res;
  const names = await s.eval(`SOLVER.describe(${JSON.stringify(path)}).split(' ')`);
  const runs = []; for (const n of names) { const l = runs[runs.length - 1]; if (l && l[0] === n) l[1]++; else runs.push([n, 1]); }
  console.log(`route (${(res.frames / 60).toFixed(1)} s of game time, ${names.length} moves):` + runs.map(([n, k]) => `\n  ${n}${k > 1 ? ' ×' + k : ''}`).join(''));
  if (flag('shots') || flag('replay')) {
    // 截图需要页面持续重绘（求解时为了可复现是关掉的）
    await s.eval(`window.__rp = SOLVER.replay(${JSON.stringify(opts)}, ${JSON.stringify(path)}, ${+val('step', 30)});
      Game.noRepaint = false; requestAnimationFrame(function repaint() { Game.render(); if (!Game.noRepaint) requestAnimationFrame(repaint); }); 'ok'`);
    const big = flag('big'), NCOL = big ? 2 : 4, TW = big ? 960 : 480, TH = big ? 540 : 270, LH = big ? 22 : 16, PER = big ? 6 : 12;
    const tiles = [];
    let replayed = false, lastInfo = null;
    for (;;) {
      const r = await s.eval('window.__rp.next()');
      lastInfo = r.info;
      await sleep(80);
      const shot = await s.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 960, height: 540, scale: 1 } });
      const sh = r.info.shards.filter(Boolean).length;
      tiles.push({ png: Buffer.from(shot.data, 'base64').toString('base64'), label: `t=${(r.i * 4 / 60).toFixed(0)}s  x=${(r.info.x / 16).toFixed(1)}  y=${(r.info.y / 16).toFixed(1)}  ${r.info.form}${sh ? '  shards ' + sh : ''}` });
      if (r.i >= r.total) { replayed = r.done; break; }
    }
    if (!replayed) console.log('REPLAY MISMATCH: the rendered replay did not reach the goals — the screenshots are not of the verified run');
    for (let k = 0; k * PER < tiles.length; k++) {
      const part = tiles.slice(k * PER, k * PER + PER), nrow = Math.ceil(part.length / NCOL);
      const url = await s.eval(`(async () => {
        const c = document.createElement('canvas'); c.width = ${TW} * ${NCOL}; c.height = (${TH} + ${LH}) * ${nrow};
        const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
        const items = ${JSON.stringify(part)};
        for (let i = 0; i < items.length; i++) { const im = new Image(); im.src = 'data:image/png;base64,' + items[i].png; await im.decode();
          const px = (i % ${NCOL}) * ${TW}, py = Math.floor(i / ${NCOL}) * (${TH} + ${LH}); x.drawImage(im, px, py + ${LH}, ${TW}, ${TH});
          x.fillStyle = '#000'; x.fillRect(px, py, ${TW}, ${LH}); x.fillStyle = '#cfe'; x.font = '${big ? 16 : 12}px monospace'; x.fillText(items[i].label, px + 6, py + ${LH} - 5); }
        return c.toDataURL('image/png'); })()`);
      const out = resolve(root, `tools/out/solve_${tag}${big ? '_big' : ''}${k ? '_' + (k + 1) : ''}.png`);
      writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
      console.log('sheet', out, `(${part.length} shots)`);
    }
    console.log('replay ended at', `x=${(lastInfo.x / 16).toFixed(1)} y=${(lastInfo.y / 16).toFixed(1)} state=${lastInfo.pstate} shards=${lastInfo.shards.filter(Boolean).length}`);
  }
  console.log('page errors:', s.errors.length); for (const e of s.errors.slice(0, 5)) console.log('  ERR', String(e).split('\n').slice(0, 3).join(' / ').slice(0, 500));
  return res.verified === false ? 1 : 0;
}
let code = 1;
try { code = await main(); } finally { await s.close(); }
process.exitCode = code;
