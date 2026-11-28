// 全量回归：把关卡求解器的所有车道（整关严格 / 整关普通 / 每枚碎片 / 奖励房往返 / 审计）并行跑一遍，汇总成一张表。
//   node tools/regress.mjs [并发数=4] [只跑这些关卡，如 1-3 1-6 ...]
// 每条车道都要求 ok 且重放一致（verified）。有任何一条不过，退出码为 1。
// 想加新车道：往下面 LANES 里添一行即可（参数原样透传给 tools/solve.mjs）。
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sweepProfiles } from './cdp.mjs';

const root = join(import.meta.dirname, '..');
const conc = Math.max(1, +(process.argv[2] || 4));
const only = process.argv.slice(3);

// 各关专有的车道（整关严格 / 普通 / 奖励房 / 审计是通用的，下面自动生成）
const LANES = {
  '1-1': [['碎片 0', '--from=186 --goals=shard:0 --seconds=400'], ['碎片 1', '--from=256 --goals=shard:1 --seconds=400']],
  '1-2': [['碎片 0', '--goals=shard:0 --seconds=900'], ['碎片 1', '--goals=shard:1,goal --seconds=900']],
  // 碎片车道按"设计解法"定出发点：两块浮冰隔着 8 格（风桃冲刺）、潭心石台要先把酸鲤冻成浮冰（霜桃）
  '1-3': [['碎片 0', '--goals=shard:0 --seconds=900'], ['碎片 1（风桃）', '--from=204 --form=gale --goals=shard:1 --seconds=600']],
  // 天空果园的碎片 0 关在石屋里：一条车道带着巨桃去撞墙，一条从屋前空手出发、自己回头顶能力砖拿巨桃（验证"巨桃用掉了还能补救"）
  '1-4': [['碎片 0（巨桃）', '--from=81 --form=titan --goals=shard:0 --seconds=400'], ['碎片 0（自己拿巨桃）', '--from=81 --goals=form:titan,shard:0 --seconds=600'],
          ['碎片 1', '--from=200 --goals=shard:1 --seconds=400']],
  '1-5': [['碎片 0（霜桃）', '--from=80 --form=frost --goals=shard:0 --seconds=600'], ['碎片 1', '--from=295 --goals=shard:1 --seconds=400']],
  // 城堡的终点在 Boss 身后：普通 / 严格都要先拿钥匙再打 Boss；奖励房从 229 列（有地面的位置）出发，用冰霜形态走一遍
  '1-6': [['碎片 0（机关室）', '--strict --from=122 --goals=shard:0,x:160 --seconds=400'], ['碎片 1（巨桃）', '--from=162 --goals=form:titan,shard:1 --seconds=400'],
          ['冰窖往返（冰霜）', '--from=229 --form=frost --goals=enterPipe,shard:2,exitPipe,x:262 --seconds=600']],
};
const COMMON = {
  '1-1': { strict: '--seconds=1800', normal: '--seconds=1800', bonus: '--beam=128 --seconds=1800' },
  '1-2': { strict: '--seconds=1800', normal: '--seconds=1800', bonus: '--beam=128 --seconds=1800' },
  '1-3': { strict: '--seconds=1800', normal: '--seconds=1800', bonus: '--beam=128 --seconds=1800' },
  '1-4': { strict: '--seconds=1800', normal: '--seconds=1800', bonus: '--beam=256 --seconds=3000' },   // 奖励房往返要走完最长的关，束宽得给够
  '1-5': { strict: '--seconds=1800', normal: '--seconds=1800', bonus: '--beam=128 --seconds=1800' },
  '1-6': { strict: '--goals=key,boss --beam=48 --seconds=3000', normal: '--goals=key,boss --beam=48 --seconds=3000', bonus: '' },   // 奖励房见上面的专有车道
};

const jobs = [];
for (const [id, extra] of Object.entries(LANES)) {
  if (only.length && !only.includes(id)) continue;
  const c = COMMON[id];
  const cols = [3, 60, 120, 180, 240].join(',');         // 审计：均匀取几列，各放一次主角乱按一通，检查快照/还原是否逐帧一致
  // 短车道排在前面：关卡有问题的话，几分钟内就能看到，不用等整关的长车道跑完
  for (const [name, args] of extra) jobs.push({ id, name, args });
  jobs.push({ id, name: '审计', args: '--audit --cols=' + cols + ' --seconds=200' });
  jobs.push({ id, name: '整关严格', args: c.strict + ' --strict' });
  jobs.push({ id, name: '整关普通', args: c.normal });
  if (c.bonus) jobs.push({ id, name: '奖励房往返', args: c.bonus + ' --goals=enterPipe,shard:2,exitPipe,goal' });
}

const run = job => new Promise(res => {
  const t0 = Date.now();
  const p = spawn(process.execPath, [join(root, 'tools', 'solve.mjs'), job.id, ...job.args.split(' ').filter(Boolean)], { cwd: root });
  let out = '';
  p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.on('close', () => {
    const line = out.split('\n').filter(l => l.startsWith('{')).pop();
    let r = null; try { r = JSON.parse(line); } catch (e) { /* 没有 JSON 结果行 */ }
    if (!r && /audit ok:/.test(out)) r = { ok: true, verified: true, frames: 0, seconds: 0 };   // 审计输出的是一行文字，不是 JSON
    // 车道自己打印的警告（比如临时目录没删掉）：通过的车道只显示结果行，不单独收着就悄悄溜过去了
    res({ ...job, r, secs: (Date.now() - t0) / 1000, warns: out.split('\n').filter(l => l.startsWith('warning: ')),
      tail: out.split('\n').filter(l => l.trim()).slice(-2).join(' / ').slice(0, 200) });
  });
});
const queue = jobs.slice(), done = [];
const label = r => r.id.padEnd(4) + r.name.padEnd(14, '　');
await Promise.all(Array.from({ length: conc }, async () => { while (queue.length) { const j = queue.shift(); const r = await run(j); done.push(r); console.log(r.r && r.r.ok && r.r.verified ? 'ok  ' : 'FAIL', label(r), r.r ? JSON.stringify(r.r).slice(0, 150) : r.tail, ...r.warns.map(w => '\n     ' + w)); } }));

console.log('\n===== 回归汇总 =====');
let bad = 0;
for (const r of done) {
  const pass = r.r && r.r.ok && r.r.verified;
  if (!pass) bad++;
  console.log((pass ? 'PASS ' : 'FAIL ') + label(r) + (r.r ? `${pass ? '' : r.r.status || ''} frames=${r.r.frames ?? '-'} t=${(r.r.seconds ?? 0).toFixed ? (r.r.seconds ?? 0).toFixed(0) + 's' : '-'} wall=${r.secs.toFixed(0)}s` : r.tail));
}
// 警告不算车道不过（退出码只看上面那张表），但要单独列出来，别让它们混在 37 行 PASS 里看不见
const warned = done.filter(r => r.warns.length);
for (const r of warned) for (const w of r.warns) console.log('WARN ' + label(r) + w);
console.log(`\n${done.length - bad} passed, ${bad} failed` + (warned.length ? `, ${warned.length} lane(s) printed warnings` : ''));
// 车道各自收尾时没删掉的临时目录，等所有车道都结束了再清一遍：那时候多半已经没人占着了；
// 还在的就隔几秒再试，最多再等 40 秒（刚收尾的目录要静下来一会儿才轮得到清）。留着 3 秒的新旧宽限，
// 免得撞上恰好在这一刻刚建好目录、还没上锁的别的浏览器
const leftovers = () => readdirSync(tmpdir()).filter(n => n.startsWith('momo-prof-')).length;
let removed = 0;
for (const wait of [0, 5000, 5000, 5000, 5000, 5000, 5000, 5000]) {
  if (wait) await new Promise(r => setTimeout(r, wait));
  removed += sweepProfiles(3000).removed;
  if (!leftovers()) break;
}
if (removed) console.log(`removed ${removed} browser profile dir(s) that lanes could not remove at the time`);
if (leftovers()) console.log(`warning: ${leftovers()} browser profile dir(s) are still in the temp folder (a browser is using them, or a file is held) — the next tool run will try again, or delete them by hand`);
console.log(`browser profile dirs left behind: ${leftovers()}`);
process.exit(bad ? 1 : 0);
