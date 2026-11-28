// 精灵表页面：把 Art.sprites / Art.anims / Art.frames 全部平铺展示，供截图走查
// ?mode=sprites&scale=6   或   ?mode=frames&scale=3
(function () {
  if (typeof Art !== 'undefined' && Art.init) Art.init();
  const q = new URLSearchParams(location.search);
  const mode = q.get('mode') || 'sprites';
  const S = +(q.get('scale') || 5);
  const only = q.get('only');           // 只看名字包含该子串的精灵
  const c = document.createElement('canvas'), x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  document.body.style.margin = '0'; document.body.style.overflow = 'hidden';
  document.body.appendChild(c);
  const items = [];
  if (mode === 'sprites') {
    for (const k in Art.sprites) if (!only || k.includes(only)) items.push({ label: 's:' + k, frames: [Art.sprites[k]] });
    for (const k in Art.anims) if (!only || k.includes(only)) items.push({ label: 'a:' + k, frames: Art.anims[k] });
  }
  let W, H, cols, cellW, cellH, pad = 8, lab = 13;
  const fr = Art.frames;
  const forms = fr ? Object.keys(fr).filter(f => !only || f.includes(only)) : [];
  const af = (q.get('anims') || '').split(',').filter(Boolean);
  const anims = fr ? Object.keys(fr[forms[0]]).filter(k => k !== 'white' && (!af.length || af.includes(k))) : [];
  let colW, maxFrames;
  if (mode === 'frames') {
    maxFrames = Math.max(...forms.map(f => anims.map(a => fr[f][a].length)).flat());
    colW = (maxFrames * 2 + 1) * (22 * S + 4) + 30;
    W = 70 + forms.length * colW; H = anims.length * (32 * S + 10) + 30;
  } else {
    cols = +(q.get('cols') || 10);
    cellH = Math.max(16, ...items.map(i => Math.max(...i.frames.map(f => f.height)))) * S;
    cellW = Math.min(1800 / cols, Math.max(40, ...items.map(i => i.frames.reduce((s, f) => s + f.width * S + 4, 0))));
    W = cols * (cellW + pad) + pad; H = Math.max(1, Math.ceil(items.length / cols)) * (cellH + lab + pad) + pad;
  }
  c.width = W; c.height = H; c.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px`;
  for (let j = 0; j < H; j += 8) for (let i = 0; i < W; i += 8) { x.fillStyle = ((i + j) / 8) % 2 ? '#3c3c48' : '#45454f'; x.fillRect(i, j, 8, 8); }
  x.font = '11px monospace'; x.textBaseline = 'top';
  if (mode === 'frames') {
    forms.forEach((f, i) => { x.fillStyle = '#ffe'; x.fillText(f, 70 + i * colW, 4); });
    anims.forEach((a, j) => {
      const y = 20 + j * (32 * S + 10);
      x.fillStyle = '#9f9'; x.fillText(a, 4, y + 10 * S);
      forms.forEach((f, i) => {
        let ox = 70 + i * colW;
        for (const img of fr[f][a]) { x.drawImage(img, ox, y, img.width * S, img.height * S); ox += img.width * S + 4; }
        if (f === 'base') for (const img of fr[f].white[a]) { x.drawImage(img, ox, y, img.width * S, img.height * S); ox += img.width * S + 4; }
      });
    });
  } else {
    items.forEach((it, n) => {
      const cx = pad + (n % cols) * (cellW + pad), cy = pad + Math.floor(n / cols) * (cellH + lab + pad);
      let ox = 0;
      for (const f of it.frames) { x.drawImage(f, cx + ox, cy + cellH - f.height * S, f.width * S, f.height * S); ox += f.width * S + 4; }
      x.fillStyle = '#ffe'; x.fillText(it.label, cx, cy + cellH + 1);
    });
  }
  window.__sheet = { w: W, h: H };
})();
