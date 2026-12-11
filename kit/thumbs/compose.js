// kit/thumbs/compose.js — chạy TRONG trang kit (Chrome headless). Nhận khung 3D vừa vẽ (KIT.captureCanvas), thêm grade nhẹ
// + đồ hoạ phẳng (bản "không chữ"), rồi đặt chữ bằng Canvas 2D với font của kit, và đo các mục checklist đo được.
// Mọi toạ độ trong cấu hình tính theo khổ 1080×1920, nhân S = W / 1080 khi vẽ. Tất định: không ngẫu nhiên, không đồng hồ.
// ctx.font không nhận font-variation-settings → mỗi biến thể trục là MỘT FontFace riêng, descriptor đơn trị
// (stretch → wdth, weight → wght, variationSettings → opsz…, featureSettings → tnum). Tài liệu: kit/thumbs/README.md.

export const DEFAULTS = {
  palette: { ink: '#0B1220', white: '#FFFFFF', accent: '#FDE047', accent2: '#FF4D2E' },
  safe: { x0: 90, x1: 990, y0: 285, y1: 1635 },
  accents: [{ name: 'vàng', hex: '#FDE047' }, { name: 'đỏ cam', hex: '#FF4D2E' }],
};

// file font của kit (khoá ngắn → đường dẫn phục vụ từ ROOT). Đường dẫn khác: ghi thẳng "/kit/text/fonts/…".
export const FONT_FILES = {
  archivo: '/kit/text/fonts/Archivo/Archivo%5Bwdth,wght%5D.ttf',
  bricolage: '/kit/text/fonts/BricolageGrotesque/BricolageGrotesque%5Bopsz,wdth,wght%5D.ttf',
  spacegrotesk: '/kit/text/fonts/SpaceGrotesk/SpaceGrotesk%5Bwght%5D.ttf',
  rubik: '/kit/text/fonts/Rubik/Rubik%5Bwght%5D.ttf',
  robotoflex: '/kit/text/fonts/RobotoFlex/RobotoFlex%5BGRAD,opsz,slnt,wdth,wght%5D.ttf',
  bigshoulders: '/kit/text/fonts/BigShouldersDisplay/BigShouldersDisplay%5Bwght%5D.ttf',
  outfit: '/kit/text/fonts/Outfit/Outfit%5Bwght%5D.ttf',
  inter: '/kit/text/fonts/Inter/InterVariable.ttf',
  ibmplex: '/kit/text/fonts/IBMPlexSans/IBMPlexSans%5Bwdth,wght%5D.ttf',
  montserrat: '/kit/text/fonts/Montserrat-Black.otf',
  montserrat800: '/kit/text/fonts/Montserrat-ExtraBold.otf',
};

// ---------------- font ----------------
const bufCache = new Map();
const faceCache = new Map();
const fontKey = (it) => [it.font || 'archivo', it.weight ?? 900, it.wdth ?? '', it.opsz ?? '', it.tnum ? 't' : ''].join('_');
function familyOf(it) { return 'KT_' + fontKey(it).replace(/[^A-Za-z0-9_]/g, '_'); }
async function fontBuf(file) {
  const url = FONT_FILES[file] || file;
  if (!bufCache.has(url)) bufCache.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error('không nạp được font ' + url + ' (khoá font hợp lệ: ' + Object.keys(FONT_FILES).join(', ') + ')'); return r.arrayBuffer(); }));
  return bufCache.get(url);
}
async function ensureFace(it) {
  const family = familyOf(it);
  if (faceCache.has(family)) return faceCache.get(family);
  const p = (async () => {
    const desc = { weight: String(it.weight ?? 900) };
    if (it.wdth != null) desc.stretch = it.wdth + '%';
    if (it.opsz != null) desc.variationSettings = `'opsz' ${it.opsz}`;
    if (it.tnum) desc.featureSettings = '"tnum" 1';
    const ff = new FontFace(family, await fontBuf(it.font || 'archivo'), desc);
    await ff.load(); document.fonts.add(ff);
    return family;
  })();
  faceCache.set(family, p);
  return p;
}
// kiểm trục có tác dụng thật: wdth < 100 phải hẹp hơn wdth 100 (cùng file, cùng weight); tnum → chữ số cùng bề rộng
async function checkFaces(items) {
  const out = [], seen = new Set();
  const c = document.createElement('canvas').getContext('2d');
  for (const it of items) {
    const fam = familyOf(it); if (seen.has(fam)) continue; seen.add(fam);
    const r = { family: fam, font: it.font || 'archivo', weight: it.weight ?? 900, wdth: it.wdth ?? null, opsz: it.opsz ?? null, tnum: !!it.tnum };
    if (it.wdth != null && it.wdth !== 100) {
      const ref = { ...it, wdth: 100, tnum: false, opsz: it.opsz }; const rf = await ensureFace(ref);
      c.font = `${r.weight} 100px ${rf}`; const w100 = c.measureText('Nägel Barfuß').width;
      c.font = `${r.weight} 100px ${fam}`; const w = c.measureText('Nägel Barfuß').width;
      r.width100 = +w100.toFixed(1); r.width = +w.toFixed(1); r.wdthOk = it.wdth < 100 ? w < w100 * 0.98 : w > w100 * 1.02;
    }
    if (it.tnum) { c.font = `${r.weight} 100px ${fam}`; r.tnumOk = Math.abs(c.measureText('1111').width - c.measureText('0000').width) < 0.5; }
    out.push(r);
  }
  return out;
}

// ---------------- màu / độ chói WCAG ----------------
const lumC = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const LUT = new Float32Array(256); for (let i = 0; i < 256; i++) LUT[i] = lumC(i);
const relLum = (r, g, b) => 0.2126 * LUT[r] + 0.7152 * LUT[g] + 0.0722 * LUT[b];
const contrast = (l1, l2) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hexLum = (h) => relLum(...hexRgb(h));
function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 1e-6) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
  return [h, mx > 0 ? d / mx : 0, mx];
}

// ---------------- grade + đồ hoạ (thuộc ẢNH, có cả trong bản không chữ) ----------------
function grade(g, W, H, S, gr) {
  // làm mềm một dải ngang cố định (vd. vạch nối mặt biển env) bằng bản nhoè trộn theo mặt nạ dọc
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

function graphics(g, W, H, S, list, P) {
  for (const gr of list || []) {
    const ink = gr.ink_color || P.ink;
    if (gr.type === 'waterline' || gr.type === 'hline') {            // vạch ngang sắc: trắng + viền mực mảnh
      const y = gr.y * S, w = gr.w * S, k = gr.ink * S;
      g.fillStyle = ink; g.fillRect(0, y - w / 2 - k, W, w + 2 * k);
      g.fillStyle = gr.color || P.white; g.fillRect(0, y - w / 2, W, w);
    } else if (gr.type === 'arrow') {                                  // mũi tên dọc từ y0 tới đầu nhọn ở y1, viền mực + bóng cứng
      const s = (gr.y1 >= gr.y0) ? 1 : -1;
      const x = gr.x * S, y0 = gr.y0 * S, y1 = gr.y1 * S, w = gr.w * S, sh = w * 0.36, head = s * w * 0.95;
      const path = () => { g.beginPath(); g.moveTo(x - sh / 2, y0); g.lineTo(x + sh / 2, y0); g.lineTo(x + sh / 2, y1 - head); g.lineTo(x + w / 2, y1 - head);
        g.lineTo(x, y1); g.lineTo(x - w / 2, y1 - head); g.lineTo(x - sh / 2, y1 - head); g.closePath(); };
      const so = gr.shadow || [8, 10], lw = (gr.outline ?? 6) * 2 * S;
      g.save(); g.lineJoin = 'round';
      g.translate(so[0] * S, so[1] * S); path(); g.fillStyle = ink; g.fill(); g.lineWidth = lw; g.strokeStyle = ink; g.stroke();
      g.translate(-so[0] * S, -so[1] * S); path(); g.lineWidth = lw; g.strokeStyle = ink; g.stroke(); g.fillStyle = gr.color || P.accent2; g.fill();
      g.restore();
    } else if (gr.type === 'ring') {                                   // vòng khoanh: nét màu nhấn + viền mực
      const cx = gr.x * S, cy = gr.y * S, rx = (gr.rx ?? gr.r) * S, ry = (gr.ry ?? gr.r) * S, w = (gr.w ?? 14) * S, k = (gr.ink ?? 4) * S;
      g.save(); g.beginPath(); g.ellipse(cx, cy, rx, ry, (gr.rotate || 0) * Math.PI / 180, 0, Math.PI * 2);
      g.lineWidth = w + 2 * k; g.strokeStyle = ink; g.stroke(); g.lineWidth = w; g.strokeStyle = gr.color || P.accent2; g.stroke(); g.restore();
    } else throw new Error('đồ hoạ không biết: ' + gr.type + ' (có: waterline/hline, arrow, ring)');
  }
}

// ---------------- chữ ----------------
function setFont(g, it, fam, size, S) {
  g.font = `${it.weight ?? 900} ${size * S}px ${fam}`;
  g.letterSpacing = `${(it.track || 0) * size * S}px`;
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
}
const metric = (m) => ({ asc: m.actualBoundingBoxAscent, desc: m.actualBoundingBoxDescent, abl: m.actualBoundingBoxLeft, tw: m.actualBoundingBoxRight + m.actualBoundingBoxLeft });
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

// đo nền dưới hộp chữ (ảnh chưa có chữ) → độ chói trung bình
function bgStats(plainG, x, y, w, h) {
  const d = plainG.getImageData(Math.max(0, x | 0), Math.max(0, y | 0), Math.max(1, w | 0), Math.max(1, h | 0)).data;
  let L = 0, Lmax = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) { const l = relLum(d[i], d[i + 1], d[i + 2]); L += l; if (l > Lmax) Lmax = l; n++; }
  return { mean: L / n, max: Lmax };
}
// hộp bao (toạ độ 1080) của các góc sau khi xoay quanh (cx, cy)
function rotBounds(rects, cx, cy, deg) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [rx, ry, rw, rh] of rects) for (const [px, py] of [[rx, ry], [rx + rw, ry], [rx, ry + rh], [rx + rw, ry + rh]]) {
    const X = cx + px * c - py * s, Y = cy + px * s + py * c;
    x0 = Math.min(x0, X); y0 = Math.min(y0, Y); x1 = Math.max(x1, X); y1 = Math.max(y1, Y);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
const r1 = (v) => Math.round(v * 10) / 10;
const box1080 = (b, S) => ({ x: r1(b.x / S), y: r1(b.y / S), w: r1(b.w / S), h: r1(b.h / S) });

function drawItem(g, pg, it, fam, S, P, safe) {
  const lines = Array.isArray(it.lines) ? it.lines : String(it.text).split('\n');
  const align = it.align || 'left';
  const sh = (it.shadow === false ? [0, 0] : (it.shadow || [8, 10])).map((v) => v * S);
  const isBlock = it.kind === 'block';
  const ol = isBlock ? 0 : (it.outline ?? 13) * S;
  const padX = (it.padX ?? 32) * S;
  // cỡ chữ: tự thu nhỏ nếu dòng rộng nhất vượt maxWidth (mặc định = bề rộng vùng chữ an toàn)
  let size = it.size;
  const maxW = (it.maxWidth ?? (safe.x1 - safe.x0)) * S;
  const outerW = (m) => isBlock ? m.tw + 2 * padX : m.tw + 2 * ol;
  setFont(g, it, fam, size, S);
  let widest = Math.max(...lines.map((ln) => outerW(metric(g.measureText(ln)))));
  if (widest > maxW) { size = Math.floor(size * maxW / widest); setFont(g, it, fam, size, S); widest = Math.max(...lines.map((ln) => outerW(metric(g.measureText(ln))))); }
  const ms = lines.map((ln) => metric(g.measureText(ln)));
  const ax = (w) => align === 'center' ? (it.x ?? 540) * S - w / 2 : align === 'right' ? (it.x ?? safe.x1) * S - w : (it.x ?? safe.x0) * S;
  const out = [];
  if (!isBlock) {
    // xếp chồng các dòng: khoảng hở giữa hai viền = lineGap; cả cụm căn giữa trong [top, bottom] (hoặc bắt đầu ở top)
    const gap = (it.lineGap ?? 0.12 * size) * S;
    const hs = ms.map((m) => m.asc + m.desc + 2 * ol);
    const total = hs.reduce((a, b) => a + b, 0) + gap * (lines.length - 1);
    let y = it.bottom != null && it.top != null ? ((it.top + it.bottom) / 2) * S - total / 2 : (it.top ?? 0) * S;
    const color = it.color || P.white, oc = it.outlineColor || P.ink, sc = it.shadowColor || P.ink;
    lines.forEach((ln, i) => {
      const m = ms[i], base = y + ol + m.asc;
      const x = ax(m.tw + 2 * ol) + m.abl + ol;          // mép mực + viền bắt đầu đúng ở mép căn
      g.lineWidth = 2 * ol;
      if (sh[0] || sh[1]) { g.fillStyle = sc; g.strokeStyle = sc; if (ol) g.strokeText(ln, x + sh[0], base + sh[1]); g.fillText(ln, x + sh[0], base + sh[1]); }
      g.strokeStyle = oc; if (ol) g.strokeText(ln, x, base);
      g.fillStyle = color; g.fillText(ln, x, base);
      const bx = { x: x - m.abl - ol, y: base - m.asc - ol, w: m.tw + 2 * ol, h: m.asc + m.desc + 2 * ol };
      const bounds = { x: bx.x + Math.min(0, sh[0]), y: bx.y + Math.min(0, sh[1]), w: bx.w + Math.abs(sh[0]), h: bx.h + Math.abs(sh[1]) };
      const bs = bgStats(pg, x - m.abl, base - m.asc, m.tw, m.asc + m.desc);
      const cl = hexLum(color);
      out.push({ id: ln, kind: 'plain', ...box1080(bx, S), bounds: box1080(bounds, S), size, sizeAsked: it.size, family: fam, inkH: r1((m.asc + m.desc) / S),
        bgLum: +bs.mean.toFixed(3), contrastTextVsOutline: +contrast(cl, hexLum(oc)).toFixed(2),
        contrastOutlineVsBg: +contrast(hexLum(oc), bs.mean).toFixed(2), contrastTextVsBg: +contrast(cl, bs.mean).toFixed(2) });
      y += hs[i] + gap;
    });
  } else {
    // khối nhấn: mỗi dòng một khối bo góc xoay, chữ căn giữa khối
    const single = lines.length === 1 && it.top != null && it.bottom != null;
    const bhU = single ? it.bottom - it.top : (it.blockH ?? 0.95 * size);
    const gap = (it.lineGap ?? 14) * S;
    let y = (it.top ?? 0) * S;
    const fill = it.fill || P.accent, tc = it.color || P.ink, bc = it.borderColor || P.ink, sc = it.shadowColor || P.ink;
    const rot = it.rotate ?? -2, rad = (it.radius ?? 22) * S, bw0 = (it.border ?? 6) * S;
    lines.forEach((ln, i) => {
      const m = ms[i], bh = bhU * S, bw = m.tw + 2 * padX;
      const bx0 = ax(bw), by0 = y, cx = bx0 + bw / 2, cy = by0 + bh / 2;
      g.save(); g.translate(cx, cy); g.rotate(rot * Math.PI / 180);
      if (sh[0] || sh[1]) { g.fillStyle = sc; roundRect(g, -bw / 2 + sh[0], -bh / 2 + sh[1], bw, bh, rad); g.fill(); }
      g.fillStyle = fill; roundRect(g, -bw / 2, -bh / 2, bw, bh, rad); g.fill();
      if (bw0) { g.strokeStyle = bc; g.lineWidth = bw0; roundRect(g, -bw / 2, -bh / 2, bw, bh, rad); g.stroke(); }
      g.fillStyle = tc;
      g.fillText(ln, -bw / 2 + padX + m.abl, (m.asc - m.desc) / 2);
      g.restore();
      const e = bw0 / 2;
      const bounds = rotBounds([[-bw / 2 - e, -bh / 2 - e, bw + 2 * e, bh + 2 * e], [-bw / 2 + sh[0] - e, -bh / 2 + sh[1] - e, bw + 2 * e, bh + 2 * e]], cx, cy, rot);
      const bs = bgStats(pg, bx0, by0, bw, bh);
      out.push({ id: ln, kind: 'block', ...box1080({ x: bx0, y: by0, w: bw, h: bh }, S), bounds: box1080(bounds, S), size, sizeAsked: it.size, family: fam, inkH: r1((m.asc + m.desc) / S),
        bgLum: +bs.mean.toFixed(3), contrastTextVsFill: +contrast(hexLum(tc), hexLum(fill)).toFixed(2), contrastFillVsBg: +contrast(hexLum(fill), bs.mean).toFixed(2),
        contrastBorderVsBg: +contrast(hexLum(bc), bs.mean).toFixed(2) });
      y += bh + gap;
    });
  }
  return out;
}

// ---------------- đo checklist ----------------
function p90(arr) { if (!arr.length) return 0; const a = Float32Array.from(arr).sort(); return a[Math.min(a.length - 1, Math.floor(a.length * 0.9))]; }
const inter = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

function measure(plain, text, S, cfg, boxes, safe) {
  const W = plain.width, H = plain.height;
  const pd = plain.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const lumAt = (x, y) => { const i = ((y | 0) * W + (x | 0)) * 4; return relLum(pd[i], pd[i + 1], pd[i + 2]); };
  const res = {};
  // 1) tiêu điểm sáng nhất: p90 độ chói trong vùng tiêu điểm so với ô sáng nhất còn lại trong vùng an toàn (lưới 6×6)
  const focus = (Array.isArray(cfg.focus) ? cfg.focus : cfg.focus ? [cfg.focus] : []);
  if (focus.length) {
    const step = Math.max(1, Math.round(2 * S));
    const inFocus = (x, y) => focus.some((f) => x >= f.x && x < f.x + f.w && y >= f.y && y < f.y + f.h);
    const fl = [];
    for (const f of focus) for (let y = f.y; y < f.y + f.h; y += step / S) for (let x = f.x; x < f.x + f.w; x += step / S) fl.push(lumAt(x * S, y * S));
    const cols = 6, rows = 6, cw = 1080 / cols, ch = (safe.y1 - safe.y0) / rows;
    let best = { p90: -1 };
    const cells = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const cell = { x: c * cw, y: safe.y0 + r * ch, w: cw, h: ch };
      const ov = focus.reduce((a, f) => a + inter(cell, f), 0);
      if (ov > 0.25 * cw * ch) continue;
      const l = [];
      for (let y = cell.y; y < cell.y + ch; y += step / S) for (let x = cell.x; x < cell.x + cw; x += step / S) if (!inFocus(x, y)) l.push(lumAt(x * S, y * S));
      const v = p90(l); cells.push(v);
      if (v > best.p90) best = { p90: v, cell: { x: r1(cell.x), y: r1(cell.y), w: r1(cw), h: r1(ch) } };
    }
    const fp = p90(fl);
    res.focus = { focusP90: +fp.toFixed(3), otherMaxP90: +best.p90.toFixed(3), otherCell: best.cell, ratio: +(fp / Math.max(1e-3, best.p90)).toFixed(2), pass: fp >= best.p90 };
    // chữ đè tiêu điểm
    let ovTotal = 0, textArea = 0;
    for (const b of boxes) { textArea += b.bounds.w * b.bounds.h; for (const f of focus) ovTotal += inter(b.bounds, f); }
    res.textOnFocus = { overlapPx: Math.round(ovTotal), pctOfText: +(100 * ovTotal / Math.max(1, textArea)).toFixed(1), pass: ovTotal <= 0.02 * textArea };
  }
  // 2) chữ trong vùng an toàn (kể cả xoay + bóng + viền khối); dung sai safe.tol px (mặc định 8) cho góc khối xoay / bóng cứng
  const tol = safe.tol ?? 8;
  const outside = boxes.filter((b) => b.bounds.x < safe.x0 - tol || b.bounds.x + b.bounds.w > safe.x1 + tol || b.bounds.y < safe.y0 - tol || b.bounds.y + b.bounds.h > safe.y1 + tol);
  const ext = boxes.length ? { x0: r1(Math.min(...boxes.map((b) => b.bounds.x))), x1: r1(Math.max(...boxes.map((b) => b.bounds.x + b.bounds.w))), y0: r1(Math.min(...boxes.map((b) => b.bounds.y))), y1: r1(Math.max(...boxes.map((b) => b.bounds.y + b.bounds.h))) } : null;
  res.safe = { extent: ext, outside: outside.map((b) => b.id), pass: outside.length === 0 };
  // 3) màu nhấn: đếm vùng liền của từng màu nhấn trên ảnh CÓ chữ (thu về 1080×1920, theo sắc độ)
  const sw = 1080, shh = 1920;
  const sc = document.createElement('canvas'); sc.width = sw; sc.height = shh;
  const sg = sc.getContext('2d', { willReadFrequently: true }); sg.imageSmoothingEnabled = true; sg.imageSmoothingQuality = 'high';
  sg.drawImage(text, 0, 0, sw, shh);
  const sd = sg.getImageData(0, 0, sw, shh).data;
  const hsv = new Float32Array(sw * shh * 3);
  for (let i = 0, j = 0; i < sd.length; i += 4, j += 3) { const v = rgb2hsv(sd[i], sd[i + 1], sd[i + 2]); hsv[j] = v[0]; hsv[j + 1] = v[1]; hsv[j + 2] = v[2]; }
  const minArea = Math.round(sw * shh * (cfg.accentMinAreaPct ?? 0.002) / 100);
  res.accents = (cfg.accents || DEFAULTS.accents).map((a) => {
    const [h0, s0, v0] = rgb2hsv(...hexRgb(a.hex)); const tol = a.hueTol ?? 10, smin = a.satMin ?? Math.max(0.55, s0 * 0.8), vmin = a.valMin ?? v0 * 0.7;
    const mask = new Uint8Array(sw * shh);
    for (let k = 0; k < sw * shh; k++) { const dh = Math.abs(((hsv[k * 3] - h0 + 540) % 360) - 180); if (dh <= tol && hsv[k * 3 + 1] >= smin && hsv[k * 3 + 2] >= vmin) mask[k] = 1; }
    // nở 2 px rồi tìm vùng liền
    const R = 3, dil = new Uint8Array(sw * shh);
    for (let y = 0; y < shh; y++) for (let x = 0; x < sw; x++) if (mask[y * sw + x]) for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < sw && Y < shh) dil[Y * sw + X] = 1; }
    const seen = new Uint8Array(sw * shh), st = [];
    let regions = [];
    for (let i = 0; i < dil.length; i++) {
      if (!dil[i] || seen[i]) continue;
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, cnt = 0; st.push(i); seen[i] = 1;
      while (st.length) {
        const k = st.pop(), x = k % sw, y = (k / sw) | 0;
        if (mask[k]) { cnt++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= sw || Y >= shh) continue; const j = Y * sw + X; if (dil[j] && !seen[j]) { seen[j] = 1; st.push(j); } }
      }
      if (cnt >= 4) regions.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, cnt });
    }
    // gộp vùng chồng / sát nhau (≤ 12 px): lỗ trong chữ của khối nhấn, mảnh của cùng một vật
    for (let merged = true; merged;) {
      merged = false;
      for (let i = 0; i < regions.length && !merged; i++) for (let j = i + 1; j < regions.length && !merged; j++) {
        const p = regions[i], q = regions[j], m = 12;
        if (p.x - m < q.x + q.w && q.x - m < p.x + p.w && p.y - m < q.y + q.h && q.y - m < p.y + p.h) {
          const x = Math.min(p.x, q.x), y = Math.min(p.y, q.y);
          regions[i] = { x, y, w: Math.max(p.x + p.w, q.x + q.w) - x, h: Math.max(p.y + p.h, q.y + q.h) - y, cnt: p.cnt + q.cnt };
          regions.splice(j, 1); merged = true;
        }
      }
    }
    regions = regions.filter((r) => r.cnt >= minArea).map(({ cnt, ...r }) => ({ ...r, areaPct: +(100 * cnt / (sw * shh)).toFixed(3) }));
    regions.sort((p, q) => q.areaPct - p.areaPct);
    return { name: a.name, hex: a.hex, regions: regions.length, list: regions.slice(0, 6), pass: regions.length <= 1 };
  });
  res.accentColorsUsed = res.accents.filter((a) => a.regions > 0).length;
  // 4) khoảng thở: tỷ lệ điểm ảnh gần như phẳng (luma lệch < 0,02 so với 4 lân cận cách 4 px) trên ảnh không chữ
  const fw = 270, fh = 480;
  const pc = document.createElement('canvas'); pc.width = fw; pc.height = fh;
  const pgc = pc.getContext('2d', { willReadFrequently: true }); pgc.imageSmoothingEnabled = true; pgc.imageSmoothingQuality = 'high'; pgc.drawImage(plain, 0, 0, fw, fh);
  const qd = pgc.getImageData(0, 0, fw, fh).data, Y = new Float32Array(fw * fh);
  for (let k = 0; k < fw * fh; k++) Y[k] = (0.2126 * qd[k * 4] + 0.7152 * qd[k * 4 + 1] + 0.0722 * qd[k * 4 + 2]) / 255;
  let flat = 0, tot = 0;
  for (let y = 1; y < fh - 1; y++) for (let x = 1; x < fw - 1; x++) { const k = y * fw + x, v = Y[k]; tot++; if (Math.abs(v - Y[k - 1]) < 0.02 && Math.abs(v - Y[k + 1]) < 0.02 && Math.abs(v - Y[k - fw]) < 0.02 && Math.abs(v - Y[k + fw]) < 0.02) flat++; }
  res.flat = { pct: +(100 * flat / tot).toFixed(1), pass: flat / tot >= (cfg.flatMin ?? 0.25) };
  return res;
}

// compose(src, cfg) → { plain, text, info }. cfg = một phương án của thumbs.json (đã gộp mặc định): grade, graphics, text[], focus, accents, palette, safe.
export async function compose(src, cfg) {
  const P = { ...DEFAULTS.palette, ...(cfg.palette || {}) };
  const safe = { ...DEFAULTS.safe, ...(cfg.safe || {}) };
  const items = cfg.text || [];
  const fams = [];
  for (const it of items) fams.push(await ensureFace(it));
  await document.fonts.ready;
  const fontInfo = await checkFaces(items);
  const W = src.width, H = src.height, S = W / 1080;
  const plain = document.createElement('canvas'); plain.width = W; plain.height = H;
  const pg = plain.getContext('2d', { willReadFrequently: true });
  pg.drawImage(src, 0, 0);
  grade(pg, W, H, S, cfg.grade || {});
  graphics(pg, W, H, S, cfg.graphics, P);
  const text = document.createElement('canvas'); text.width = W; text.height = H;
  const g = text.getContext('2d', { willReadFrequently: true });
  g.drawImage(plain, 0, 0);
  g.lineJoin = 'round'; g.miterLimit = 2;
  const boxes = [];
  items.forEach((it, i) => { for (const b of drawItem(g, pg, it, fams[i], S, P, safe)) boxes.push({ item: i, ...b }); });
  const checks = measure(plain, text, S, cfg, boxes, safe);
  return { plain, text, info: { W, H, fonts: fontInfo, boxes, checks } };
}
