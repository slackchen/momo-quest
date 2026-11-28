// 瓦片预览：每套主题画一块地形样张（自动拼接边缘 + 各类方块）
(function () {
  const S = +(new URLSearchParams(location.search).get('scale') || 4);
  Art.init();
  const q = new URLSearchParams(location.search);
  const themes = Object.keys(THEMES).filter(k => !q.get('theme') || q.get('theme').split(',').includes(k)), T = Art.tiles;
  const W = 34 * 16 * S / 1, Hh = 13 * 16 * S, GAP = 10;
  const cols = +(q.get('cols') || 2), rows = Math.ceil(themes.length / cols);
  const c = document.createElement('canvas'), x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  document.body.style.margin = '0'; document.body.style.overflow = 'hidden'; document.body.appendChild(c);
  c.width = cols * W + (cols + 1) * GAP; c.height = rows * (Hh + 16) + (rows + 1) * GAP;
  c.style.cssText = `position:absolute;left:0;top:0;width:${c.width}px;height:${c.height}px`;
  x.font = '11px monospace'; x.textBaseline = 'top';
  themes.forEach((th, i) => {
    const ox = GAP + (i % cols) * (W + GAP), oy = GAP + Math.floor(i / cols) * (Hh + 16 + GAP);
    const th2 = THEMES[th];
    // 天空底色
    x.fillStyle = th2.water.top; x.fillRect(ox, oy, W, Hh);
    const d = (img, tx, ty) => x.drawImage(img, ox + tx * 16 * S, oy + ty * 16 * S, img.width * S, img.height * S);
    // 一个小地形：中间高台 + 右侧坑
    const hgt = [0, 0, 1, 1, 2, 3, 4, 4, 4, 3, 2, 2, 1, 0, 0, 0, 0, 1, 2, 2, 3, 3, 3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const solid = {};
    const isS = (tx, ty) => ty >= 9 - (hgt[tx] || 0) && ty < 12;
    for (let tx = 0; tx < 34; tx++) for (let ty = 0; ty < 12; ty++) if (isS(tx, ty)) solid[tx + ',' + ty] = 1;
    for (let tx = 0; tx < 34; tx++) for (let ty = 0; ty < 12; ty++) {
      if (!solid[tx + ',' + ty]) continue;
      const m = (solid[tx + ',' + (ty - 1)] ? 0 : 1) | (solid[(tx + 1) + ',' + ty] ? 0 : 2) | (solid[tx + ',' + (ty + 1)] ? 0 : 4) | (solid[(tx - 1) + ',' + ty] ? 0 : 8);
      d(T[th].ground[U.hash(tx, ty, 3) * 3 | 0][m], tx, ty);
    }
    const extras = [T[th].brick, T.common.q[0], T.common.used, T[th].stone, T[th].cracked, T[th].ice, T[th].wood, T.common.rose, T.common.blue, T.common.door];
    extras.forEach((img, k) => d(img, 1 + k, 1));
    [T.common.pipeTL, T.common.pipeTR, T.common.pipeL, T.common.pipeR, T.common.cloud, T[th].platform, T[th].bridge, T[th].crumble, T.common.spike, T.common.spikeDown].forEach((img, k) => d(img, 1 + k, 3));
    x.fillStyle = '#fff'; x.fillText(th + ' ' + th2.label, ox, oy + Hh + 2);
  });
  window.__sheet = { w: c.width, h: c.height };
})();
