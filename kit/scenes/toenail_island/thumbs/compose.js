// compose.js — chạy TRONG trang kit (Chrome headless): nhận khung 3D vừa vẽ, thêm grade nhẹ (vignette / làm tối vùng chữ)
// rồi đặt chữ bằng Canvas 2D với font của kit (Archivo, Bricolage Grotesque) qua FontFace + descriptor đơn trị
// (stretch → trục wdth, weight → wght, variationSettings → opsz, featureSettings → tnum) — ctx.font không nhận font-variation-settings.
// Toạ độ trong LAYOUT tính theo khổ 1080×1920, nhân S = W / 1080 khi vẽ. Tất định: không ngẫu nhiên, không đồng hồ.

const INK = '#0B1220', YEL = '#FDE047', WHITE = '#FFFFFF';
const FONT_URL = {
  archivo: '/kit/text/fonts/Archivo/Archivo%5Bwdth,wght%5D.ttf',
  bricolage: '/kit/text/fonts/BricolageGrotesque/BricolageGrotesque%5Bopsz,wdth,wght%5D.ttf',
};
// họ font riêng của thumbnail (tên không trùng sổ font của kit)
const FACES = [
  { family: 'ThArchivo75n', file: 'archivo', desc: { weight: '900', stretch: '75%', featureSettings: '"tnum" 1' } },
  { family: 'ThArchivo80', file: 'archivo', desc: { weight: '900', stretch: '80%' } },
  { family: 'ThArchivo82', file: 'archivo', desc: { weight: '900', stretch: '82%' } },
  { family: 'ThArchivo84', file: 'archivo', desc: { weight: '900', stretch: '84%' } },
  { family: 'ThArchivo100', file: 'archivo', desc: { weight: '900', stretch: '100%' } },
  { family: 'ThBrico90', file: 'bricolage', desc: { weight: '800', stretch: '90%', variationSettings: "'opsz' 96", featureSettings: '"tnum" 1' } },
];

// Bố cục theo THUMBNAIL_SPEC.md. top/bottom = dải dọc của mực chữ (plain) hoặc của khối vàng (block).
export const LAYOUT = {
  a: {
    grade: { vignette: 0.2, seams: [{ y: 1700, h: 60, blur: 14 }], bands: [{ y0: 1150, y1: 1920, a: 0.38, color: '#071A30' }, { y0: 0, y1: 760, a: 0.22, color: '#0B2A4A', dir: 'up', mode: 'source-over' }] },
    items: [
      { kind: 'plain', text: '82 Mrd.', family: 'ThArchivo75n', size: 256, x: 90, top: 1196, bottom: 1378, track: -0.01 },
      { kind: 'block', text: 'Nägel?', family: 'ThArchivo82', size: 190, x: 90, top: 1404, bottom: 1612, padX: 34, track: -0.01 },
    ],
  },
  b: {
    grade: { vignette: 0.2, bands: [{ y0: 0, y1: 520, a: 0.2, color: '#0B2A4A', dir: 'up', mode: 'source-over' }] },
    graphics: [{ type: 'waterline', y: 760, w: 4, ink: 2 }, { type: 'arrow', x: 860, y0: 950, y1: 1250, w: 124 }],
    items: [
      { kind: 'block', text: 'Sinkt!', family: 'ThArchivo82', size: 214, x: 90, top: 380, bottom: 560, padX: 36, track: -0.01 },
      { kind: 'plain', text: '82 Mrd.', family: 'ThBrico90', size: 100, x: 96, top: 592, bottom: 672, outline: 10, shadow: [6, 8], track: 0 },
    ],
  },
  c: {
    // tiền cảnh ngà tối bớt về phía dưới → bàn chân là vùng sáng nhất (checklist), mẩu móng vẫn đọc rõ
    grade: { vignette: 0.2, bands: [{ y0: 1080, y1: 1920, a: 0.34, color: '#2A2218', mode: 'source-over' }] },
    items: [
      { kind: 'plain', text: 'Barfuß', family: 'ThArchivo80', size: 226, x: 90, top: 336, bottom: 518, track: -0.01 },
      { kind: 'block', text: 'drauf?', family: 'ThArchivo80', size: 200, x: 90, top: 534, bottom: 700, padX: 34, track: -0.01 },
    ],
  },
};

let fontsReady = null;
async function loadFonts() {
  if (fontsReady) return fontsReady;
  fontsReady = (async () => {
    const bufs = {};
    for (const [k, u] of Object.entries(FONT_URL)) { const r = await fetch(u); if (!r.ok) throw new Error('không nạp được font ' + u); bufs[k] = await r.arrayBuffer(); }
    for (const f of FACES) { const ff = new FontFace(f.family, bufs[f.file], f.desc); await ff.load(); document.fonts.add(ff); }
    await document.fonts.ready;
    // kiểm trục có tác dụng thật: cùng chữ, wdth 75 phải hẹp hơn wdth 100 rõ rệt
    const c = document.createElement('canvas').getContext('2d');
    c.font = '900 100px ThArchivo100'; const w100 = c.measureText('Nägel Barfuß').width;
    c.font = '900 100px ThArchivo80'; const w80 = c.measureText('Nägel Barfuß').width;
    c.font = '900 100px ThArchivo75n'; const d1 = c.measureText('1111').width, d0 = c.measureText('0000').width;
    return { w100: +w100.toFixed(1), w80: +w80.toFixed(1), wdthOk: w80 < w100 * 0.9, tnumOk: Math.abs(d1 - d0) < 0.5 };
  })();
  return fontsReady;
}

// độ chói tương đối WCAG của sRGB 0..255
const lumC = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const relLum = (r, g, b) => 0.2126 * lumC(r) + 0.7152 * lumC(g) + 0.0722 * lumC(b);
const contrast = (l1, l2) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
const hexLum = (h) => relLum(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16));

function grade(g, W, H, S, gr) {
  // làm mềm dải nối ngang của mặt biển env (vạch cố định trên màn hình) bằng bản nhoè dọc trộn theo mặt nạ dọc
  for (const sf of gr.seams || []) {
    const y0 = (sf.y - sf.h) * S, hh = 2 * sf.h * S;
    const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = Math.round(hh);
    const tg = tmp.getContext('2d'); tg.filter = `blur(${sf.blur * S}px)`; tg.drawImage(g.canvas, 0, y0 - 0, W, hh, 0, 0, W, hh); tg.filter = 'none';
    const mk = tg.createLinearGradient(0, 0, 0, hh); mk.addColorStop(0, 'rgba(0,0,0,0)'); mk.addColorStop(0.5, 'rgba(0,0,0,1)'); mk.addColorStop(1, 'rgba(0,0,0,0)');
    tg.globalCompositeOperation = 'destination-in'; tg.fillStyle = mk; tg.fillRect(0, 0, W, hh);
    g.drawImage(tmp, 0, y0);
  }
  for (const b of gr.bands || []) {
    const lg = g.createLinearGradient(0, b.y0 * S, 0, b.y1 * S);
    const c = b.color, A = c + Math.round(b.a * 255).toString(16).padStart(2, '0'), Z = c + '00';
    if (b.dir === 'up') { lg.addColorStop(0, A); lg.addColorStop(1, Z); }          // đậm ở y0 (trên) → nhạt dần xuống y1
    else { lg.addColorStop(0, Z); lg.addColorStop(0.35, A); lg.addColorStop(1, A); }
    g.save(); g.globalCompositeOperation = b.mode || 'multiply'; g.fillStyle = lg; g.fillRect(0, b.y0 * S, W, (b.y1 - b.y0) * S); g.restore();
  }
  if (gr.vignette) {
    const rg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.hypot(W, H) / 2);
    rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, `rgba(0,0,0,${gr.vignette})`);
    g.save(); g.fillStyle = rg; g.fillRect(0, 0, W, H); g.restore();
  }
}

// đồ hoạ phẳng thuộc ẢNH (có cả trong bản không chữ): vạch mặt nước sắc (trắng + viền mực mảnh), mũi tên đỏ cam viền mực
function graphics(g, W, H, S, list) {
  for (const gr of list || []) {
    if (gr.type === 'waterline') {
      const y = gr.y * S, w = gr.w * S, k = gr.ink * S;
      g.fillStyle = INK; g.fillRect(0, y - w / 2 - k, W, w + 2 * k);
      g.fillStyle = WHITE; g.fillRect(0, y - w / 2, W, w);
    } else if (gr.type === 'arrow') {
      const x = gr.x * S, y0 = gr.y0 * S, y1 = gr.y1 * S, w = gr.w * S, sh = w * 0.36, head = w * 0.95;
      const path = () => { g.beginPath(); g.moveTo(x - sh / 2, y0); g.lineTo(x + sh / 2, y0); g.lineTo(x + sh / 2, y1 - head); g.lineTo(x + w / 2, y1 - head);
        g.lineTo(x, y1); g.lineTo(x - w / 2, y1 - head); g.lineTo(x - sh / 2, y1 - head); g.closePath(); };
      g.save(); g.lineJoin = 'round';
      g.translate(8 * S, 10 * S); path(); g.fillStyle = INK; g.fill(); g.lineWidth = 12 * S; g.strokeStyle = INK; g.stroke();
      g.translate(-8 * S, -10 * S); path(); g.lineWidth = 12 * S; g.strokeStyle = INK; g.stroke(); g.fillStyle = '#FF4D2E'; g.fill();
      g.restore();
    }
  }
}

function setFont(g, it, S) {
  g.font = `${it.family.startsWith('ThBrico') ? 800 : 900} ${it.size * S}px ${it.family}`;
  g.letterSpacing = `${(it.track || 0) * it.size * S}px`;
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
}

function roundRect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

// đo nền dưới hộp chữ (ảnh chưa có chữ) → độ chói trung bình + tương phản
function bgStats(plainG, x, y, w, h) {
  const d = plainG.getImageData(Math.max(0, x | 0), Math.max(0, y | 0), Math.max(1, w | 0), Math.max(1, h | 0)).data;
  let L = 0, Lmax = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) { const l = relLum(d[i], d[i + 1], d[i + 2]); L += l; if (l > Lmax) Lmax = l; n++; }
  return { mean: L / n, max: Lmax };
}

export async function compose(src, variant) {
  const fontInfo = await loadFonts();
  const W = src.width, H = src.height, S = W / 1080;
  const L = LAYOUT[variant];
  const plain = document.createElement('canvas'); plain.width = W; plain.height = H;
  const pg = plain.getContext('2d', { willReadFrequently: true });
  pg.drawImage(src, 0, 0);
  grade(pg, W, H, S, L.grade || {});
  graphics(pg, W, H, S, L.graphics);
  const text = document.createElement('canvas'); text.width = W; text.height = H;
  const g = text.getContext('2d', { willReadFrequently: true });
  g.drawImage(plain, 0, 0);
  g.lineJoin = 'round'; g.miterLimit = 2;
  const boxes = [];
  for (const it of L.items) {
    setFont(g, it, S);
    const m = g.measureText(it.text);
    const asc = m.actualBoundingBoxAscent, desc = m.actualBoundingBoxDescent, tw = m.actualBoundingBoxRight + m.actualBoundingBoxLeft;
    const sh = (it.shadow || [8, 10]).map((v) => v * S);
    if (it.kind === 'plain') {
      const ol = (it.outline ?? 13) * S;
      const base = ((it.top + it.bottom) / 2) * S + (asc - desc) / 2;
      const x = it.x * S + m.actualBoundingBoxLeft + ol;     // mép mực + viền bắt đầu đúng ở x
      // bóng cứng: cả khối chữ + viền, lệch (+8, +10), không blur
      g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = 2 * ol;
      g.strokeText(it.text, x + sh[0], base + sh[1]); g.fillText(it.text, x + sh[0], base + sh[1]);
      g.strokeText(it.text, x, base);
      g.fillStyle = WHITE; g.fillText(it.text, x, base);
      const bx = { id: it.text, x: (x - m.actualBoundingBoxLeft - ol) / S, y: (base - asc - ol) / S, w: (tw + 2 * ol) / S, h: (asc + desc + 2 * ol) / S, size: it.size, family: it.family };
      const bs = bgStats(pg, x - m.actualBoundingBoxLeft, base - asc, tw, asc + desc);
      bx.bgLum = +bs.mean.toFixed(3);
      bx.contrastWhiteVsBg = +contrast(1, bs.mean).toFixed(2);
      bx.contrastWhiteVsInk = +contrast(1, hexLum(INK)).toFixed(2);
      bx.contrastInkVsBg = +contrast(hexLum(INK), bs.mean).toFixed(2);
      boxes.push(bx);
    } else {
      const bh = (it.bottom - it.top) * S, padX = (it.padX ?? 32) * S, bw = tw + 2 * padX;
      const bx0 = it.x * S, by0 = it.top * S, cx = bx0 + bw / 2, cy = by0 + bh / 2;
      g.save(); g.translate(cx, cy); g.rotate(-2 * Math.PI / 180);
      g.fillStyle = INK; roundRect(g, -bw / 2 + sh[0], -bh / 2 + sh[1], bw, bh, 22 * S); g.fill();
      g.fillStyle = YEL; roundRect(g, -bw / 2, -bh / 2, bw, bh, 22 * S); g.fill();
      g.strokeStyle = INK; g.lineWidth = 6 * S; roundRect(g, -bw / 2, -bh / 2, bw, bh, 22 * S); g.stroke();
      g.fillStyle = INK;
      g.fillText(it.text, -tw / 2 + m.actualBoundingBoxLeft, (asc - desc) / 2);
      g.restore();
      const bx = { id: it.text, x: bx0 / S, y: by0 / S, w: bw / S, h: bh / S, size: it.size, family: it.family, inkH: (asc + desc) / S };
      bx.contrastInkVsYellow = +contrast(hexLum(INK), hexLum(YEL)).toFixed(2);
      const bs = bgStats(pg, bx0, by0, bw, bh);
      bx.bgLum = +bs.mean.toFixed(3);
      bx.contrastYellowVsBg = +contrast(hexLum(YEL), bs.mean).toFixed(2);
      boxes.push(bx);
    }
  }
  return { plain, text, info: { W, H, fonts: fontInfo, boxes } };
}
