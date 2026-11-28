// =====================================================================
//  music.js — 配乐
//  每首曲子 = 和弦进行(每小节一个) + 手写旋律 + 节奏型；
//  贝斯、琶音、鼓点由代码按和弦自动生成。
//  记谱：音名+八度[:时值(16分音符)]，r 休止，| 是小节线（仅便于阅读）
// =====================================================================
'use strict';

const CH_ROOT = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const NAME = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];
const NN = (midi) => NAME[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);

/** 解析和弦记号：C / Am / F#m / Bb → { root(midi, 3 octave), minor } */
function chord(token) {
  const m = token.match(/^([A-Ga-g])([#b]?)(m?)$/);
  if (!m) throw new Error('bad chord ' + token);
  const semi = CH_ROOT[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return { root: 12 * 4 + semi, minor: !!m[3] };
}
const third = c => c.root + (c.minor ? 3 : 4), fifth = c => c.root + 7;

const ARP_TYPES = {
  up16: c => [c.root + 12, third(c) + 12, fifth(c) + 12, c.root + 24, c.root + 12, third(c) + 12, fifth(c) + 12, c.root + 24, c.root + 12, third(c) + 12, fifth(c) + 12, c.root + 24, c.root + 12, third(c) + 12, fifth(c) + 12, c.root + 24].map(n => NN(n) + ':1'),
  up8: c => [c.root + 12, third(c) + 12, fifth(c) + 12, c.root + 24, c.root + 24, fifth(c) + 12, third(c) + 12, c.root + 12].map(n => NN(n) + ':2'),
  ballad8: c => [c.root + 12, c.root + 24, third(c) + 12, c.root + 24, fifth(c) + 12, c.root + 24, third(c) + 12, c.root + 24].map(n => NN(n) + ':2'),
  pulse: c => [c.root + 12, c.root + 24, c.root + 12, c.root + 24, third(c) + 12, c.root + 24, third(c) + 12, c.root + 24, fifth(c) + 12, c.root + 24, fifth(c) + 12, c.root + 24, c.root + 24, fifth(c) + 12, third(c) + 12, c.root + 12].map(n => NN(n) + ':1'),
  waltz: c => [c.root + 12, third(c) + 12, c.root + 12, fifth(c) + 12, c.root + 12, third(c) + 12, c.root + 12, fifth(c) + 12, c.root + 12, third(c) + 12, c.root + 12, fifth(c) + 12].map(n => NN(n) + ':1'),
  none: () => [],
};
const BASS_TYPES = {
  oct8: c => [c.root, c.root + 12, fifth(c), c.root + 12, c.root, c.root + 12, fifth(c), c.root + 12].map(n => NN(n) + ':2'),
  root8: c => Array(8).fill(c.root).map(n => NN(n) + ':2'),
  walk: c => [c.root, fifth(c), c.root + 12, fifth(c), third(c), c.root + 12, fifth(c), c.root + 12].map(n => NN(n) + ':2'),
  funk: c => [[c.root, 2], [c.root, 2], [c.root, 2], [fifth(c), 3], [c.root, 2], [c.root, 2], [third(c), 1], [c.root + 12, 2]].map(([n, l]) => NN(n) + ':' + l),
  drive: c => [c.root, c.root, c.root, c.root + 12, c.root, c.root, c.root + 12, c.root, c.root, c.root, c.root + 12, c.root + 12].map((n, i) => NN(n) + ':1'),
  waltz: c => [c.root, fifth(c), c.root + 12].map(n => NN(n) + ':4'),
  drone: c => [NN(c.root) + ':16'],
};
const DRUMS = {
  pop: 'k.h.s.h.k.k.s.h.', rock: 'k.h.s.h.k.h.s.hhk', light: 'k...h...s.h.h...', drive: 'k.h.k.h.s.h.k.hh',
  waltz: 'k..h..s..h..', swing: 'k..hs..hk..hs..h', none: null,
  half: 'k.......h.......',
};

function buildSong(d) {
  const chords = d.chords.trim().split(/\s+/).map(chord);
  const arpType = ARP_TYPES[d.arp || 'none'], bassType = BASS_TYPES[d.bass || 'root8'];
  const tracks = [];
  const meter = d.meter === 3 ? 12 : 16;
  tracks.push({ inst: d.leadInst || 'lead', seq: d.melody, vol: d.leadVol, echo: d.echo });
  if (d.harm) tracks.push({ inst: d.harmInst || 'harm', seq: d.harm, vol: d.harmVol });
  if (d.arp && d.arp !== 'none') tracks.push({ inst: d.arpInst || 'arp', seq: chords.map(c => arpType(c).join(' ')).join(' | '), vol: d.arpVol, echo: d.arpEcho });
  tracks.push({ inst: d.bassInst || 'bass', seq: chords.map(c => bassType(c).join(' ')).join(' | '), vol: d.bassVol });
  if (d.pad) tracks.push({ inst: 'pad', seq: chords.map(c => `${NN(c.root + 12)}:16`).join(' '), vol: d.padVol });
  const dr = DRUMS[d.drums || 'none'];
  if (dr) tracks.push({ drums: true, seq: chords.map((c, i) => (d.fill && i % 4 === 3 && d.fill) || dr).join(' ') });
  return { bpm: d.bpm, tracks, once: !!d.once };
}

const SONGS = {};

// ---- 标题 / 结局：蜜心传说主题曲 ----
const THEME_MELODY = `
  e5:4 g5:4 c6:4 g5:4  | a5:2 g5:2 d5:4 b4:4 r:4 | c5:4 e5:4 a5:4 e5:4  | f5:4 e5:2 d5:2 c5:4 r:4 |
  e5:4 g5:4 c6:4 d6:4  | b5:4 g5:4 d5:4 b4:4     | a5:4 c6:4 a5:4 f5:4  | g5:6 d5:2 b4:4 r:4     |
  c6:4 b5:2 g5:2 e5:4 g5:4 | a5:4 g5:2 d5:2 b4:4 r:4 | e5:4 a5:4 c6:4 b5:2 a5:2 | g5:4 b5:4 e5:4 r:4 |
  f5:2 a5:2 c6:4 a5:4 f5:4 | g5:4 b5:4 d6:4 b5:4 | c6:8 e5:4 g5:4 | c6:12 r:4`;
SONGS.title = buildSong({
  bpm: 112, chords: 'C G Am F C G F G C G Am Em F G C C', melody: THEME_MELODY,
  arp: 'ballad8', arpVol: 0.9, bass: 'walk', drums: 'light', leadVol: 1,
});
SONGS.ending = buildSong({
  bpm: 92, chords: 'C G Am F C G F G C G Am Em F G C C', melody: THEME_MELODY,
  arp: 'up8', arpVol: 0.8, arpEcho: true, bass: 'walk', drums: 'none', leadVol: 1, echo: true, leadInst: 'sine',
});

// ---- 1-1 桃花原野：轻快跳跃 ----
SONGS.field = buildSong({
  bpm: 152, chords: 'D A Bm G D A G A D A Bm G Em A D D', arp: 'up8', bass: 'oct8', drums: 'pop', fill: 'k.h.s.h.s.s.s.sh',
  melody: `
    fs5:2 a5:2 d6:4 a5:2 fs5:2 d5:4 | e5:2 cs5:2 e5:2 a5:4 cs6:4 r:2 | b5:2 a5:2 fs5:4 d5:4 fs5:4 | g5:4 b5:4 a5:2 g5:2 fs5:4 |
    a5:2 d6:2 fs6:2 d6:2 a5:4 fs5:4 | e6:4 cs6:4 a5:4 e5:4 | d5:2 e5:2 g5:2 a5:2 b5:4 d6:4 | cs6:4 a5:4 e5:4 r:4 |
    fs5:2 a5:2 d6:4 a5:2 fs5:2 d5:4 | e5:2 cs5:2 e5:2 a5:4 b5:2 cs6:2 | d6:4 b5:4 fs5:4 b5:4 | a5:4 g5:4 fs5:4 e5:4 |
    e5:4 g5:4 b5:4 e6:4 | cs6:4 a5:4 e5:2 cs5:2 e5:4 | d6:4 a5:4 fs5:4 d5:4 | fs5:4 a5:4 d6:8`,
});

// ---- 1-2 蜜糖洞窟：神秘回声 ----
SONGS.cave = buildSong({
  bpm: 92, chords: 'Am Am F F Dm Dm E E Am Am F F Dm E Am Am', arp: 'none', bass: 'drone', bassVol: 0.7, drums: 'none', pad: true, padVol: 0.8,
  leadInst: 'pluck', echo: true, leadVol: 1.3,
  melody: `
    a4:6 c5:2 e5:4 r:4 | d5:4 c5:4 b4:4 r:4 | a4:6 c5:2 f5:4 r:4 | e5:4 c5:4 a4:4 r:4 |
    d5:4 f5:4 a5:4 r:4 | g5:4 f5:4 d5:4 r:4 | e5:4 gs5:4 b5:4 r:4 | a5:2 g5:2 e5:4 b4:4 |
    c6:4 a5:4 e5:4 r:4 | d5:2 e5:2 c5:4 a4:4 | f5:4 e5:4 c5:4 a4:4 | d5:6 c5:2 a4:4 r:4 |
    d5:4 f5:4 a5:4 d6:4 | cs6:4 b5:4 gs5:4 e5:4 | a5:8 e5:4 c5:4 | a4:12 r:4`,
});

// ---- 1-3 霜雪峰：雪之圆舞曲 ----
SONGS.frost = buildSong({
  bpm: 150, meter: 3, chords: 'G C D G C D Em C D G C G Am D G Em Am D G C D G D G',
  arp: 'none', bass: 'waltz', drums: 'waltz', leadInst: 'bell', leadVol: 1.25, echo: true,
  harm: `
    b4:4 d5:4 g5:4 | g5:4 e5:4 e5:4 | fs5:4 d5:4 a4:4 | d5:4 g5:4 b5:4 | g5:4 e5:4 d5:4 | e5:4 fs5:4 d5:4 |
    g5:4 b4:4 d5:4 | g5:4 e5:4 c5:4 | d5:4 fs5:4 a4:4 | b4:4 g4:4 b4:4 | g5:4 e5:4 e5:4 | d5:4 b4:4 g4:4 |
    e5:4 a5:4 c5:4 | a5:4 fs5:4 d5:4 | d5:4 g5:4 b5:4 | g5:4 e5:4 b4:4 | c5:4 e5:4 a5:4 | d5:4 fs5:4 a4:4 |
    b4:4 d5:4 g5:4 | g5:4 e5:4 c5:4 | a4:4 d5:4 fs5:4 | b4:4 g4:4 d5:4 | d5:4 fs5:4 a5:4 | g5:4 b4:4 g4:4`,
  harmVol: 1,
  melody: `
    d5:4 g5:4 b5:4 | c6:4 b5:2 a5:2 g5:4 | a5:4 fs5:4 d5:4 | g5:4 b5:4 d6:4 | e6:4 d6:2 c6:2 b5:4 | a5:6 d5:6 |
    e5:4 g5:4 b5:4 | c6:4 b5:2 g5:2 e5:4 | a5:4 d6:4 fs5:4 | g5:6 d5:6 | e5:4 g5:4 c6:4 | b5:4 g5:4 d5:4 |
    a5:4 c6:4 e6:4 | d6:4 cs6:2 a5:2 fs5:4 | g5:4 b5:4 d6:4 | e6:4 b5:4 g5:4 | a5:4 c6:4 e6:4 | fs5:4 a5:4 d6:4 |
    d6:4 b5:4 g5:4 | e6:4 c6:4 a5:4 | a5:4 fs5:4 d5:4 | g5:8 r:4 | a5:4 fs5:4 a5:4 | g5:10 r:2`,
});

// ---- 1-4 天空果园：漂浮 ----
SONGS.sky = buildSong({
  bpm: 122, chords: 'C G Am F C G F G Am Em F G C G F C', arp: 'up16', arpInst: 'sine', arpVol: 0.6, arpEcho: true,
  bass: 'root8', bassVol: 0.8, drums: 'light', leadVol: 1,
  melody: `
    e5:2 g5:2 c6:4 b5:2 g5:2 e5:4 | d5:2 g5:2 b5:4 a5:2 g5:2 d5:4 | c5:2 e5:2 a5:4 g5:2 e5:2 c5:4 | f5:4 a5:4 c6:4 a5:4 |
    g5:2 c6:2 e6:4 d6:2 c6:2 g5:4 | b5:4 g5:4 d5:4 g5:4 | a5:4 c6:4 f5:4 a5:4 | b5:4 d6:4 g5:4 r:4 |
    e6:4 c6:4 a5:4 e5:4 | b5:4 g5:4 e5:4 b4:4 | a5:2 c6:2 f6:4 e6:4 c6:4 | d6:4 b5:4 g5:4 d5:4 |
    e5:4 g5:4 c6:4 e6:4 | d6:4 b5:4 g5:4 b5:4 | c6:4 a5:4 f5:4 a5:4 | g5:4 e5:4 c5:8`,
});

// ---- 1-5 酸雾沼泽：阴郁律动 ----
SONGS.swamp = buildSong({
  bpm: 104, chords: 'Em Em C C G G D D Em Em C C Am B Em Em', arp: 'none', bass: 'funk', drums: 'swing', leadInst: 'saw', leadVol: 1.1, echo: true,
  melody: `
    e4:2 r:2 g4:2 b4:4 a4:2 g4:2 e4:2 | r:4 d4:2 e4:2 g4:4 fs4:4 | e4:2 g4:2 c5:4 b4:2 g4:2 e4:4 | r:2 d4:2 e4:2 g4:4 e4:6 |
    d4:2 g4:2 b4:4 d5:4 b4:4 | a4:2 g4:2 fs4:4 d4:4 r:4 | a4:2 d5:2 fs5:4 e5:2 d5:2 a4:4 | cs5:4 a4:4 fs4:4 d4:4 |
    e5:2 r:2 d5:2 b4:4 g4:2 b4:2 e5:2 | fs5:4 e5:2 d5:2 b4:8 | c5:4 b4:2 g4:2 e4:4 g4:4 | a4:4 c5:4 e5:4 d5:4 |
    c5:2 a4:2 e4:4 c4:4 e4:4 | ds5:4 b4:4 fs4:4 ds4:4 | e4:4 g4:4 b4:4 e5:4 | b4:8 e4:8`,
});

// ---- 1-6 酸梅城堡 / Boss：紧张推进 ----
const BOSS_MELODY = `
  d5:2 r:2 d5:2 r:2 f5:2 e5:2 d5:2 cs5:2 | d5:2 a4:2 d5:2 r:2 f5:2 g5:2 a5:4 | bb5:4 a5:2 g5:2 f5:4 e5:4 | e5:2 g5:2 c6:4 b5:2 g5:2 e5:4 |
  d5:2 r:2 d5:2 r:2 f5:2 e5:2 d5:2 a4:2 | bb4:2 d5:2 g5:4 f5:2 e5:2 d5:2 cs5:2 | d5:4 f5:4 bb5:4 a5:4 | gs5:4 e5:4 cs5:4 a4:4 |
  a5:2 g5:2 f5:2 e5:2 d5:4 cs5:2 d5:2 | f5:2 d5:2 bb4:4 d5:4 f5:4 | e5:2 g5:2 c6:4 g5:4 e5:4 | cs6:4 a5:4 e5:4 cs5:4 |
  d5:4 fs5:4 a5:4 d6:4 | bb5:4 a5:4 g5:4 f5:4 | e5:4 cs5:4 a4:4 e5:4 | d5:12 r:4`;
SONGS.castle = buildSong({ bpm: 138, chords: 'Dm Dm Bb C Dm Dm Bb A Dm Bb C A Dm Bb A Dm', arp: 'none', bass: 'drive', drums: 'rock', leadInst: 'saw', leadVol: 0.9, melody: BOSS_MELODY });
SONGS.boss = buildSong({ bpm: 168, chords: 'Dm Dm Bb C Dm Dm Bb A Dm Bb C A Dm Bb A Dm', arp: 'pulse', arpVol: 0.8, bass: 'drive', drums: 'rock', fill: 'k.h.s.h.s.s.s.ss', leadInst: 'lead', leadVol: 1.15, melody: BOSS_MELODY });

// ---- 世界地图 ----
SONGS.map = buildSong({
  bpm: 132, chords: 'C Am F G C Am Dm G', arp: 'up8', bass: 'oct8', drums: 'pop',
  melody: `
    g5:2 e5:2 c5:2 e5:2 g5:4 e5:4 | a5:2 g5:2 e5:2 c5:2 a4:8 | f5:2 a5:2 c6:4 a5:2 f5:2 c5:4 | b4:2 d5:2 g5:4 b5:4 d6:4 |
    e6:2 c6:2 g5:4 e5:4 c5:4 | a5:2 c6:2 e6:4 c6:2 a5:2 e5:4 | d5:2 f5:2 a5:4 d6:4 a5:4 | b5:4 g5:4 d5:4 r:4`,
});

// ---- 巨桃形态：横冲直撞 ----
SONGS.titan = buildSong({
  bpm: 180, chords: 'C C F G', arp: 'none', bass: 'drive', drums: 'drive', leadInst: 'saw', leadVol: 1.2,
  melody: `
    c6:2 e6:2 g6:2 e6:2 c6:2 e6:2 g6:2 e6:2 | d6:2 f6:2 a6:2 f6:2 d6:2 f6:2 a6:2 f6:2 |
    e6:2 g6:2 c7:2 g6:2 f6:2 a6:2 c7:2 a6:2 | d6:2 g6:2 b6:2 g6:2 d6:2 g6:2 b6:2 d7:2`,
});

// ---- 一次性小曲 ----
SONGS.clear = buildSong({ bpm: 140, chords: 'C C C', once: true, arp: 'none', bass: 'root8', drums: 'none', leadVol: 1.2,
  melody: 'g5:2 c6:2 e6:2 g6:6 e6:2 g6:2 | c7:12 r:4 | c7:16' });
SONGS.gameover = buildSong({ bpm: 84, chords: 'Am E Am', once: true, arp: 'none', bass: 'drone', drums: 'none', leadInst: 'sine', leadVol: 1.2, echo: true,
  melody: 'e5:4 c5:4 b4:4 gs4:4 | a4:4 e4:4 b4:4 r:4 | a4:16' });
SONGS.story = buildSong({ bpm: 76, chords: 'Am F C G Am F C E', arp: 'ballad8', arpVol: 0.7, bass: 'root8', drums: 'none', leadInst: 'sine', leadVol: 1, echo: true,
  melody: 'r:8 a4:4 c5:4 | e5:8 d5:4 c5:4 | r:8 e5:4 g5:4 | a5:12 r:4 | r:8 a5:4 g5:4 | e5:8 d5:4 e5:4 | c5:8 r:8 | b4:12 r:4' });
