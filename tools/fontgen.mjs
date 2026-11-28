// 生成中文点阵字库子集 js/font_cjk.js：
//   node tools/fontgen.mjs <fusion-pixel-12px-monospaced-zh_hans.bdf>
// 扫描 js/*.js 里出现过的所有非 ASCII 字符（手写 5x7 字库里已有的除外），从 BDF 点阵字体里取出 12x12 字模，
// 每个字 18 字节，打包成 base64。改了游戏里的文案之后重新运行一次；
// 字库里没有的字会在运行时退回系统字体（Font.missed 里能看到是哪些）。
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const bdfPath = process.argv[2];
if (!bdfPath) { console.error('usage: node tools/fontgen.mjs <font.bdf>   (Fusion Pixel Font 12px monospaced zh_hans, BDF)'); process.exit(2); }

// ---- 1. 游戏里用到哪些字 ----
const jsDir = join(root, 'js');
const fontSrc = readFileSync(join(jsDir, 'font.js'), 'utf8');
const HAND = new Function(fontSrc + '\nreturn GLYPHS;')();          // 手写的 5x7 字库（加载时不碰任何全局对象）
const used = new Map();                                              // 字符 → 出现次数
for (const f of readdirSync(jsDir).filter(f => f.endsWith('.js') && f !== 'font_cjk.js').sort()) {
  for (const ch of readFileSync(join(jsDir, f), 'utf8')) {
    const cp = ch.codePointAt(0);
    if (cp > 0x7f && cp !== 0xfeff && !HAND[ch]) used.set(ch, (used.get(ch) || 0) + 1);
  }
}
const chars = [...used.keys()].sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
const isWide = ch => ch.codePointAt(0) > 0x2e7f;                     // 和 font.js 的 Font.isCJK 保持一致

// ---- 2. 从 BDF 里取字模 ----
const lines = readFileSync(bdfPath, 'utf8').split('\n');
let ascent = 10;
const glyphs = new Map();                                            // 码点 → { w, h, xoff, yoff, rows: [hex...] }
for (let i = 0; i < lines.length; i++) {
  const l = lines[i];
  if (l.startsWith('FONT_ASCENT ')) ascent = parseInt(l.slice(12), 10);
  else if (l.startsWith('ENCODING ')) {
    const cp = parseInt(l.slice(9), 10), ch = String.fromCodePoint(cp);
    let j = i + 1, bbx = null;
    while (j < lines.length && !lines[j].startsWith('ENDCHAR')) { if (lines[j].startsWith('BBX ')) bbx = lines[j].slice(4).split(' ').map(Number); j++; }
    if (used.has(ch)) {
      if (!bbx) { console.error('no BBX for', ch); process.exit(1); }
      let k = i + 1; while (!lines[k].startsWith('BITMAP')) k++;
      const rows = []; k++;
      while (!lines[k].startsWith('ENDCHAR')) rows.push(lines[k].trim()), k++;
      glyphs.set(cp, { w: bbx[0], h: bbx[1], xoff: bbx[2], yoff: bbx[3], rows });
    }
    i = j;
  }
}
const missing = chars.filter(ch => !glyphs.has(ch.codePointAt(0)));
const CLIP = [];                                                     // 超出 12x12 格子的字（理论上不该有）
const bytes = new Uint8Array(chars.length * 18);
chars.forEach((ch, idx) => {
  const g = glyphs.get(ch.codePointAt(0));
  if (!g) return;
  const top = ascent - (g.yoff + g.h);                               // 字模上沿在 12x12 格子里的行号
  for (let r = 0; r < g.h; r++) {
    const raw = g.rows[r] || '0', per = Math.ceil(g.w / 8);
    for (let c = 0; c < g.w; c++) {
      const on = (parseInt(raw.slice(c >> 3 << 1, (c >> 3 << 1) + 2), 16) >> (7 - (c & 7))) & 1;
      if (!on) continue;
      const y = top + r, x = g.xoff + c;
      if (y < 0 || y > 11 || x < 0 || x > 11) { if (!CLIP.includes(ch)) CLIP.push(ch); continue; }
      const n = y * 12 + x;
      bytes[idx * 18 + (n >> 3)] |= 1 << (n & 7);
    }
  }
});

// ---- 3. 写出 ----
let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
const b64 = Buffer.from(bin, 'latin1').toString('base64');
const wide = chars.filter(isWide).length;
const out = `// =====================================================================
//  font_cjk.js — 中文 / 全角符号 12x12 点阵字模（游戏里用到的 ${chars.length} 个字符的子集，每字 18 字节）
//  字形来自「缝合像素字体 Fusion Pixel Font」12px 等宽简体中文版 v2026.11.10，作者 TakWolf，
//  SIL Open Font License 1.1：https://github.com/TakWolf/fusion-pixel-font —— 许可证全文见 LICENSES/ 目录。
//  由 tools/fontgen.mjs 从 BDF 生成，请勿手改；改了游戏文案后重新运行它。
// =====================================================================
'use strict';

Font.setCjk({
  chars: ${JSON.stringify(chars.join(''))},
  bytes: Uint8Array.from(atob('${b64}'), c => c.charCodeAt(0)),
});
`;
writeFileSync(join(jsDir, 'font_cjk.js'), out);
console.log(`font_cjk.js: ${chars.length} glyphs (${wide} full-width, ${chars.length - wide} symbols) → ${(out.length / 1024).toFixed(1)} KB`);
if (missing.length) console.log('  not in the font (falls back to the system font): ' + missing.join(''));
if (CLIP.length) console.log('  clipped: ' + CLIP.join(''));
process.exit(0);
