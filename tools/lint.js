// 关卡静态检查 + 打印地图：node tools/lint.js [关卡id...] [--brief]
// 退出码：有问题 = 1（方便放进回归脚本）
const fs = require('fs'), path = require('path');
let src = fs.readFileSync(path.join(__dirname, '..', 'js', 'levels.js'), 'utf8');
// 记录每一段地图（eval 里的 const 出不来，所以都挂到 globalThis 上）
globalThis.__SEGS = []; globalThis.__building = null;
src = src.replace('function S(...rows) { return rows; }', 'function S(...rows) { globalThis.__SEGS.push({ rows, level: globalThis.__building }); return rows; }')
  .replace(/function (level\w*)\(\) \{/g, 'function $1() { globalThis.__building = "$1";');
eval(src + ';globalThis.L = LEVELS;');
const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const brief = process.argv.includes('--brief');
const ids = args.length ? args : Object.keys(L);
// 与 level.js 保持一致的字符分类
const SOLID = '#XBK?M+UIW[]{}', STAND = SOLID + '=,-%PQ';
let bad = 0;
for (const [i, s] of globalThis.__SEGS.entries()) {
  const w = Math.max(...s.rows.map(r => r.length));
  const wide = s.rows.findIndex(r => r.length === w), ground = s.rows[s.rows.length - 1];
  // 地面行由 mapOf 自动补齐；只有"上面某一行比地面行宽"才值得看一眼（列号会跟着偏移，通常是多打了空格）
  if (wide < s.rows.length - 1 && ground.length < w) console.log(`  note: ${s.level} segment ${i}: widest row is ${w} wide but the ground row has ${ground.length} (ground auto-padded)`);
}

// ---- 文案用字检查：js/ 里（注释除外）出现过的每个非 ASCII 字符，字库里都得有字模 —— 手写的 5x7 字库，或者内嵌的中文点阵字库。
//      缺了的字运行时会悄悄换成系统字体，在像素画面里特别扎眼，光看代码发现不了 ----
{
  const jsDir = path.join(__dirname, '..', 'js');
  const HAND = new Set(Object.keys(new Function(fs.readFileSync(path.join(jsDir, 'font.js'), 'utf8') + '\nreturn GLYPHS;')()));   // 加载字库定义不碰任何全局对象
  const Font = { setCjk: d => { globalThis.__CJK = d.chars; } };                                                          // 只取字符表，字模数据用不着
  eval(fs.readFileSync(path.join(jsDir, 'font_cjk.js'), 'utf8'));
  const EMBEDDED = new Set([...globalThis.__CJK]);
  const used = new Map();                                                                                                 // 字符 → 出现在哪些文件
  const add = (ch, f) => { if (!used.has(ch)) used.set(ch, new Set()); used.get(ch).add(f); };
  for (const f of fs.readdirSync(jsDir).filter(f => f.endsWith('.js') && f !== 'font_cjk.js').sort()) {
    const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
    let i = 0, q = null;                                                                                                  // q：正处在哪种引号的字符串里（null = 代码）
    while (i < src.length) {
      const c = src[i];
      if (!q && c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (!q && c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; continue; }
      if (c === '\\') { i += 2; continue; }
      if (q) { if (c === q) q = null; else if (c.codePointAt(0) > 127) add(c, f); i++; continue; }
      if (c === "'" || c === '"' || c === '`') { q = c; i++; continue; }                                                  // 模板字面量里的 ${} 一并当作字符串内容
      if (c.codePointAt(0) > 127) add(c, f);
      i += c.length;
    }
  }
  const missing = [...used].filter(([ch]) => !HAND.has(ch) && !EMBEDDED.has(ch));
  if (missing.length) {
    bad++;
    console.log(`\n===== 文案用字`);
    for (const [ch, files] of missing) console.log(`ISSUE: '${ch}' (U+${ch.codePointAt(0).toString(16).padStart(4, '0').toUpperCase()}) has no glyph in [${[...files].join(', ')}] — it would fall back to the system font`);
    console.log('  → 中文和全角符号：node tools/fontgen.mjs <fusion-pixel-12px-monospaced-zh_hans.bdf>；符号：加进 js/font.js 的 GLYPHS');
  } else {
    const emb = [...used.keys()].filter(ch => EMBEDDED.has(ch)).length;
    console.log(`font: ${used.size} distinct non-ASCII characters in js/ text, all have glyphs (${emb} embedded CJK, ${used.size - emb} hand-written)`);
  }
}

for (const id of ids) {
  const d = L[id], m = d.map, w = Math.max(...m.map(r => r.length)), h = m.length;
  const at = (c, r) => ((m[r] || '')[c] || ' ');
  console.log(`\n===== ${id} ${d.name} | theme=${d.theme} | ${w} x ${h} | signs=${(d.meta.signs || []).length} pipes=${(d.meta.pipes || []).length}`);
  const issues = [], notes = [];
  const count = {};
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { const ch = at(c, r); if (ch !== ' ') count[ch] = (count[ch] || 0) + 1; }
  console.log('chars:', Object.entries(count).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ':' + v).join(' '));
  const stand = (c, r) => r >= 0 && r < h && STAND.includes(at(c, r));
  let signs = 0, pipes = 0, spawn = 0;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const ch = at(c, r), below = at(c, r + 1), above = at(c, r - 1);
    if (ch === 's') signs++; if (ch === '(') pipes++; if (ch === 'A') spawn++;
    // 脚下必须有地面的东西
    for (const e of 'gtuyjFGEcsq&!') if (ch === e && !stand(c, r + 1) && !'{}]'.includes(below)) issues.push(`'${e}' at col ${c} row ${r} has nothing beneath (char '${below}')`);
    if (ch === 'b' && !SOLID.includes(above)) issues.push(`'b' at col ${c} row ${r} hangs from nothing (char '${above}' above; a bat needs a ceiling)`);
    if (ch === 'x' && !SOLID.includes(above)) issues.push(`'x' at col ${c} row ${r} has no ceiling above (char '${above}')`);
    for (const e of '^_') if (ch === e && !SOLID.includes(below) && !(ch === '_' && '_l'.includes(below))) issues.push(`'${e}' at col ${c} row ${r} has nothing beneath (char '${below}')`);   // 岩浆可以叠在岩浆/深岩浆上
    if (ch === 'v' && !SOLID.includes(above)) issues.push(`'v' at col ${c} row ${r} has no ceiling above (char '${above}')`);
    if (ch === 'z' && !'~w'.includes(below) && !'~w'.includes(ch)) issues.push(`'z' at col ${c} row ${r} is not in water`);
    // 酸鲤要写在水面那一格里（它自己那格会被补成水），而且脚下得是深水或池底
    if (ch === 'f' && !'~w'.includes(below) && !'~w'.includes(at(c + 1, r)) && !'~w'.includes(at(c - 1, r))) issues.push(`'f' at col ${c} row ${r} is not sitting in a water surface row`);
    const lastRow = r === h - 1;   // 岩浆可以直接铺到地图最底下一行
    if ('~_'.includes(ch) && below === ' ' && !lastRow) issues.push(`liquid surface at col ${c} row ${r} has nothing beneath ('${below}')`);
    if ('wl'.includes(ch) && below === ' ' && !lastRow) issues.push(`deep liquid at col ${c} row ${r} has nothing beneath ('${below}')`);
    if ('~w'.includes(ch) && above !== ' ' && !'~w'.includes(above) && !'z|=*f'.includes(above)) notes.push(`water at col ${c} row ${r} is covered by '${above}' above`);
    // 水管形状
    if ('[<('.includes(ch) && !'[]>)]'.includes(at(c + 1, r))) issues.push(`pipe top at col ${c} row ${r} has no right half`);
    if ('[<('.includes(ch) && at(c + 1, r + 1) !== '}') issues.push(`pipe at col ${c} row ${r}: right half of the row below is '${at(c + 1, r + 1)}' (should be '}')`);
    if ('>])'.includes(ch) && at(c - 1, r + 1) !== '{') issues.push(`pipe at col ${c} row ${r}: left half of the row below is '${at(c - 1, r + 1)}' (should be '{')`);
    if (ch === '{' && !'[<({'.includes(above)) issues.push(`'{' at col ${c} row ${r} has '${above}' above (should be a pipe top or '{')`);
    if (ch === '}' && !'[>)}]'.includes(above)) issues.push(`'}' at col ${c} row ${r} has '${above}' above (should be a pipe top or '}')`);
    if (ch === '{' && !'{}#XIW'.includes(below)) issues.push(`'{' at col ${c} row ${r} has nothing beneath ('${below}')`);
    if (ch === '}' && !'{}#XIW'.includes(below)) issues.push(`'}' at col ${c} row ${r} has nothing beneath ('${below}')`);
    if ('[('.includes(ch) && above !== ' ') issues.push(`pipe top at col ${c} row ${r} is covered by '${above}' above (can't stand on it / get out of it)`);
    // 顶砖：正下方 6 行内要能站人
    if ('B?M+'.includes(ch)) { let k = 1; while (k <= 6 && !stand(c, r + k)) k++; if (k > 6) issues.push(`block '${ch}' at col ${c} row ${r} has nothing to stand on within 6 rows below (can't be hit)`); else if (k - 1 > 5) issues.push(`block '${ch}' at col ${c} row ${r} is ${k - 1} rows above its support (too high to hit)`); }
    if (ch === '|' && at(c, r - 1) !== '|' && !SOLID.includes(above)) notes.push(`vine at col ${c} row ${r} hangs from nothing (top is '${above}')`);
  }
  // 标准 19 行关卡：地表应该在第 15 行。第 14 行出现地形、而它正下方第 15 行却是空的，说明这一段整体高了一行
  if (h === 19) for (let c = 0; c < w; c++) {
    const a = at(c, 14), b = at(c, 15);
    if ('#XI'.includes(a) && b === ' ') issues.push(`terrain at col ${c} row 14 sits above empty row 15 (segment is one row too high?)`);
  }
  // 深渊：一列从第 10 行往下没有任何能落脚的瓦片，就是掉下去会死的坑。助跑跳最远约 6 格，留余量最多 5 格
  //   横向来回漂的移动平台（meta.platforms）能全程接住的坑不算：踩着平台过去
  //   天空关整关都是云海（掉下去就死），靠云朵和移动平台过去，这条规则不适用
  if (h === 19 && d.theme === 'sky') notes.push('sky level: bottomless drops everywhere by design (passability is proven by the solver)');
  if (h === 19 && d.theme !== 'sky') {
    const pit = c => { for (let r = 10; r < h; r++) if (stand(c, r) || '~w'.includes(at(c, r))) return false; return true; };   // 有水的坑可以游过去
    const rafts = (d.meta.platforms || []).filter(p => (p.dx || 0) > 0), rafted = (c0, c1) => rafts.some(p => p.x <= c0 && p.x + p.w + p.dx >= c1 + 1);
    let c = 0;
    while (c < w) {
      if (!pit(c)) { c++; continue; }
      let e = c; while (e < w && pit(e)) e++;
      const n = e - c, tag = `${n}-tile pit at cols ${c}-${e - 1}`;
      if (n > 5 && rafted(c, e - 1)) notes.push(tag + ' (crossed by a drifting platform)');
      else if (n > 5) issues.push(tag + ' (a running jump clears at most ~5)'); else if (n >= 4) notes.push(tag + ' (needs a run-up)');
      c = e;
    }
  }
  if (signs !== (d.meta.signs || []).length) issues.push(`signs in map: ${signs}, texts: ${(d.meta.signs || []).length}`);
  if (pipes !== (d.meta.pipes || []).length) issues.push(`enterable pipes in map: ${pipes}, pipe defs: ${(d.meta.pipes || []).length}`);
  if (spawn > 1) issues.push(`multiple spawn points: ${spawn}`);
  if (!spawn && !d.meta.sub) issues.push('no spawn point (A)');
  const shardN = (count.S || 0);
  for (const p of d.meta.pipes || []) {
    let t = p.to;
    if (!t) { issues.push('enterable pipe without destination'); continue; }
    if (!L[t.level]) { issues.push('pipe → missing level ' + t.level); continue; }
    if (t.at !== undefined) {
      const mm = L[t.level].map; let n = 0, found = null;
      for (let r = 0; r < mm.length && !found; r++) for (let c = 0; c < mm[r].length; c++) if (mm[r][c] === '[' && mm[r][c + 1] === ']') { if (n++ === t.at) { found = { x: c, y: r }; break; } }
      if (!found) { issues.push('pipe → ' + t.level + ' has no plain pipe #' + t.at); continue; }
      t = { level: t.level, ...found };
    }
    const rows = L[t.level].map, ch = (rows[t.y] || '')[t.x] || ' ';
    if (ch !== '[') issues.push("pipe → " + t.level + ' col ' + t.x + ' row ' + t.y + " is '" + ch + "' (expected '[' pipe top-left)");
    else { const under = (rows[t.y + 1] || '')[t.x] || ' ', above = (rows[t.y - 1] || '')[t.x] || ' '; if (under !== '{') issues.push("pipe exit → " + t.level + ' pipe at col ' + t.x + ' row ' + t.y + " has '" + under + "' below (should be '{')"); if (above !== ' ') issues.push("pipe exit → " + t.level + ' col ' + t.x + ' row ' + (t.y - 1) + " is blocked by '" + above + "' (player rises out here)"); }
  }
  for (const p of d.meta.platforms || []) { if (p.dx === undefined && p.dy === undefined && !p.fall) issues.push('platform without dx/dy'); if ((p.dy || 0) < 0 && p.y + p.dy < 2) issues.push(`platform at x=${p.x} rises off the top of the map`); }
  if (!d.meta.sub) {
    const subs = Object.keys(L).filter(k => L[k].meta.sub && (L[k].meta.pipes || []).some(p => p.to && p.to.level === id));
    const total = shardN + subs.reduce((s, k) => s + (L[k].map.join('').split('S').length - 1), 0);
    console.log(`shards: ${shardN} on the map + ${subs.length} bonus room(s) = ${total}` + (total === 3 ? ' (full set)' : ''));
    if (total !== 3) issues.push(`expected 3 shards for ${id}, found ${total}`);
  }
  // 打印地图（每 160 列一块，带列号）
  if (!brief) for (let x = 0; x < w; x += 160) {
    const ruler = Array.from({ length: Math.min(160, w - x) }, (_, i) => (i + x) % 10 === 0 ? String(((i + x) / 10) % 10) : (i + x) % 5 === 0 ? '+' : '-').join('');
    console.log('   ' + ruler);
    m.forEach((row, r) => { const line = row.slice(x, x + 160).padEnd(Math.min(160, w - x)).replace(/ /g, '.'); if (line.replace(/\./g, '').length) console.log(String(r).padStart(2) + ' ' + line); });
  }
  for (const n of notes) console.log('  note: ' + n);
  if (issues.length) { bad++; console.log('ISSUES:\n  - ' + issues.join('\n  - ')); } else console.log('no issues');
}
process.exit(bad ? 1 : 0);
