// graphics.js — bộ chữ đồ họa M4 (B.5 mục 2): tiêu đề hook (1 dòng / 2 tầng, đếm số), thẻ số liệu đếm, thẻ so sánh đôi,
// viên đếm bước có thanh tiến trình, thẻ cảnh báo. Mỗi mục được DỰNG MỘT LẦN (cỡ chữ, wdth, ngắt dòng, bề rộng khung
// theo giá trị lớn nhất) → hàm layout(t) chỉ tính alpha / tỉ lệ / dời theo t (thuần, không trạng thái).
// K = { u, W, COLOR, R, measure(text, font, lsPx) → TextMetrics, warn(key, msg, t), parse(text) → [{ w, key }], upperDE }
// layout(t, am = 1): am = hệ số alpha từ bộ xếp chỗ (ẩn tạm). Hộp trả về là hộp MỰC THẬT của khung đó (gồm viền, bóng cứng,
// xoay, phóng lò xo) — bộ xếp chỗ lấy hợp các hộp này làm bao lớn nhất; qa_safe so hộp với điểm ảnh (sai số ≤ 4 px).
// Font 0.3: nhãn phụ / viên bước / cảnh báo = Archivo; chỉ CON SỐ + đơn vị = Space Grotesk tnum.
import { GRAPHICS, clamp, easeOutCubic, easeOutQuart, easeInQuad, springFromTo, deepMerge } from './presets.js';
import { BRICOLAGE_WDTH } from './fonts.js';
import * as SP from './spacing.js';

const NNBSP = ' ';
const lerp = (a, b, k) => a + (b - a) * k;
const fadeOut = (t, t1, d) => (d > 0 ? 1 - easeInQuad(clamp((t - (t1 - d)) / d)) : 1);

// số kiểu Đức: thập phân dấu phẩy, nhóm nghìn bằng U+202F khi ≥ 10 000
export function fmtNum(n, dec = 0, { decSep = ',', thouSep = NNBSP } = {}) {
  const neg = n < 0, s = Math.abs(n).toFixed(dec);
  let [i, f] = s.split('.');
  if (thouSep && i.length > 4) i = i.replace(/\B(?=(\d{3})+(?!\d))/g, thouSep);
  return (neg ? '−' : '') + i + (f ? decSep + f : '');
}
const decOf = (v) => { const s = String(v); return s.includes('.') ? s.split('.')[1].length : 0; };

// ---------- vẽ chữ có viền + bóng cứng ----------
function strokeFill(g, text, x, y, { stroke, fill, ink, shadow, alpha = 1, fillAlpha = 1 }) {
  if (shadow) {
    g.globalAlpha = alpha; g.strokeStyle = shadow.color; g.fillStyle = shadow.color; g.lineWidth = stroke * 2;
    g.strokeText(text, x + shadow.dx, y + shadow.dy); g.fillText(text, x + shadow.dx, y + shadow.dy);
  }
  g.globalAlpha = alpha;
  if (stroke > 0) { g.strokeStyle = ink; g.lineWidth = stroke * 2; g.strokeText(text, x, y); }
  g.globalAlpha = alpha * fillAlpha; g.fillStyle = fill; g.fillText(text, x, y);
  g.globalAlpha = alpha;
}
function roundRectPath(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2)); }
// phóng hộp quanh (cx, cy) theo k (chỉ phóng ra, k < 1 giữ nguyên để hộp luôn bao)
const growBox = (b, cx, cy, k) => (k <= 1 ? b : { x: cx + (b.x - cx) * k, y: cy + (b.y - cy) * k, w: b.w * k, h: b.h * k });
const unionBox = (a, b) => { const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x + a.w, b.x + b.w), y1 = Math.max(a.y + a.h, b.y + b.h); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; };
// khoảng U+202F giữa số và đơn vị: ≥ 0,18 em của cỡ số
const unitGapOf = (K, fUnit, emPx) => Math.max(K.measure(NNBSP, fUnit, 0).width, 0.18 * emPx);
export const FONT_LABEL = (px) => `700 ${px}px KitArchivoL_w88`;
export const FONT_STEP = (px) => `800 ${px}px KitArchivoM_w84`;

// ======================================================================
// TIÊU ĐỀ HOOK / CÂU HỎI CUỐI
// tt: { text, t0, t1, kicker?, upper?, count?: [a, b], countDur?, dec?, y?, size?, hideCaptions? }
// ======================================================================
export function buildTitle(tt, K) {
  const G = deepMerge(GRAPHICS.title, tt.style), u = K.u;
  const steps = BRICOLAGE_WDTH.filter((w) => w <= G.wdth[0] && w >= G.wdth[1]);
  const fontAt = (fs, wd) => `${G.weight} ${fs}px KitBricolage_w${wd}`;
  const lsOf = (fs, tier) => (tier === 'kicker' ? G.kickerLetterSpacingU * u : G.letterSpacingU * u * fs / (G.sizeU * u));
  const maxW = K.R.xTop - K.R.x0 - 2 * G.strokeU * u - 8 * u;
  const up = (s) => (tt.upper ? K.upperDE(s) : s);
  // chữ đếm: đo theo chuỗi rộng nhất trong hai đầu
  const dec = tt.dec ?? Math.max(decOf(tt.count?.[0] ?? 0), decOf(tt.count?.[1] ?? 0));
  const fmt = (n) => fmtNum(n, dec, { decSep: tt.decSep ?? ',' });
  const countStrs = Array.isArray(tt.count) ? [fmt(tt.count[0]), fmt(tt.count[1])] : null;
  const wordsOf = (s) => K.parse(up(String(s ?? ''))).map((w) => ({ ...w, count: w.w.includes('{n}') }));
  // khoảng giữa từ theo MỰC (spacing.js): G = dấu cách thật của font (0,25–0,30 em) + phần viền / bóng / mép khối hai bên
  const SRk = Math.abs(Math.sin(G.key.rot)), shXk = G.shadow.dxU * u;
  const strokeOf = (fs, tier) => (tier === 'kicker' ? G.kickerStrokeU * u : G.strokeU * u * Math.min(1, fs / (G.sizeU * u) + 0.15));
  function groups(words, fs, wd, tier = 'main') {
    const ls = lsOf(fs, tier);
    const out = [];
    for (const w of words) { const p = out[out.length - 1]; if (w.key && p && p.key === w.key && !w.count && !p.count) { p.words.push(w); continue; } out.push({ key: w.key, words: [w], count: w.count }); }
    const font = fontAt(fs, wd), pad = G.key.padU * u * fs / (G.sizeU * u);
    for (const gp of out) {
      gp.tpl = gp.words.map((w) => w.w).join(' ');
      let tw = 0, asc = 0, desc = 0;
      const cand = gp.count ? countStrs.map((c) => gp.tpl.replace('{n}', c)) : [gp.tpl];
      for (const c of cand) { const m = (K.measureMid || K.measure)(c, font, ls); if (m.width > tw) { tw = m.width; asc = m.actualBoundingBoxAscent; desc = m.actualBoundingBoxDescent; } }
      gp.text = gp.count ? gp.tpl.replace('{n}', countStrs[1]) : gp.tpl;
      gp.tw = tw; gp.w = tw + (gp.key ? 2 * pad : 0); gp.asc = asc; gp.desc = desc;
      const st = strokeOf(fs, tier);
      if (gp.key) { const e = G.key.borderU * u * 0.5 + SRk * fs * G.key.h / 2; gp.eL = e; gp.eR = e + shXk; }
      else { gp.eL = st; gp.eR = st + shXk; }
      gp.G = SP.wordGap(K.measure(' ', font, ls).width, fs);
    }
    return out;
  }
  const width = (gs) => (gs.length ? SP.lineAdvance(gs, gs[0].G) : 0);
  // một dòng: wdth giảm dần tới minWd; trả null nếu không vừa
  const oneLine = (words, fs, minWd, tier) => { for (const wd of steps) { if (wd < minWd) break; const gs = groups(words, fs, wd, tier); if (width(gs, fs) <= maxW) return { lines: [words], wd, fs }; } return null; };
  const twoLines = (words, fs, minWd) => {
    if (words.length < 2) return null;
    for (const wd of steps) {
      if (wd < minWd) break;
      let best = null;
      for (let i = 1; i < words.length; i++) {
        const a = width(groups(words.slice(0, i), fs, wd), fs), b = width(groups(words.slice(i), fs, wd), fs), m = Math.max(a, b);
        if (m <= maxW && (!best || m < best.m)) best = { m, i };
      }
      if (best) return { lines: [words.slice(0, best.i), words.slice(best.i)], wd, fs };
    }
    return null;
  };
  function fit(words, fs0, allowTwo, tier = 'main') {
    let r = oneLine(words, fs0, 85, tier) || (allowTwo && twoLines(words, fs0, 75)) || oneLine(words, fs0, steps[steps.length - 1], tier);
    if (r) return r;
    // hạ cỡ ở wdth nhỏ nhất
    const wd = steps[steps.length - 1];
    const lines = allowTwo && words.length > 1 ? (twoLines(words, G.minU * u, wd)?.lines || [words]) : [words];
    const widest = Math.max(...lines.map((l) => width(groups(l, fs0, wd), fs0)));
    const fs = Math.max(fs0 * 0.5, fs0 * maxW / widest);
    if (fs < G.minU * u - 0.01) K.warn(`co_${tt.id}`, `tiêu đề "${tt.text}": phải co tới ${(fs / u).toFixed(0)}u (< ${G.minU}u) — rút gọn chữ`, tt.t0);
    return { lines, wd, fs };
  }
  const rows = [];
  if (tt.kicker) {
    const k = fit(wordsOf(tt.kicker), (tt.kickerSize ?? G.kickerU) * u, false, 'kicker');
    const m = fit(wordsOf(tt.text), (tt.size ?? G.mainU) * u, true);
    rows.push({ tier: 'kicker', words: k.lines[0], fs: k.fs, wd: k.wd });
    m.lines.forEach((l) => rows.push({ tier: 'main', words: l, fs: m.fs, wd: m.wd }));
  } else {
    const m = fit(wordsOf(tt.text), (tt.size ?? G.sizeU) * u, true);
    m.lines.forEach((l) => rows.push({ tier: 'main', words: l, fs: m.fs, wd: m.wd }));
  }
  // vị trí dòng: khoảng hở MỰC giữa hai tầng (gồm bóng cứng) ≥ G.tierGapU
  const SR = Math.abs(Math.sin(G.key.rot)), shX = G.shadow.dxU * u, shY = G.shadow.dyU * u;
  const extOf = (r, gp) => {   // nửa rộng / lên / xuống của một nhóm (tỉ lệ 1, gồm viền + xoay khối)
    if (gp.key) { const bw = gp.w, bh = r.fs * G.key.h; return { hw: bw / 2 + SR * bh / 2, up: bh / 2 + SR * bw / 2, dn: bh / 2 + SR * bw / 2 }; }
    return { hw: gp.tw / 2 + r.stroke, up: gp.asc + r.stroke, dn: gp.desc + r.stroke };
  };
  let y = 0;
  rows.forEach((r, i) => {
    r.groups = groups(r.words, r.fs, r.wd, r.tier); r.total = width(r.groups, r.fs); r.font = fontAt(r.fs, r.wd); r.ls = lsOf(r.fs, r.tier);
    r.stroke = strokeOf(r.fs, r.tier);
    r.up = Math.max(...r.groups.map((gp) => extOf(r, gp).up)); r.dn = Math.max(...r.groups.map((gp) => extOf(r, gp).dn));
    if (i > 0) {
      const p = rows[i - 1], diff = p.tier !== r.tier;
      const yMin = p.dn + shY + r.up + (diff ? G.tierGapU : 6) * u;
      y += diff ? yMin : Math.max(yMin, (p.fs * 0.5 + r.fs * 0.5) * G.lineHeight);
    }
    r.y = y;
    const rf = SP.reflow(r.groups, r.groups[0].G, null);
    r.groups.forEach((gp, i) => { gp.gx = rf.xs[i]; });
  });
  const mid = (rows[0].y + rows[rows.length - 1].y) / 2;
  rows.forEach((r) => { r.y -= mid; });
  // hộp tĩnh (tỉ lệ 1): chữ + viền + xoay khối + bóng cứng
  let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9;
  for (const r of rows) for (const gp of r.groups) {
    const e = extOf(r, gp);
    bx0 = Math.min(bx0, gp.gx - e.hw); bx1 = Math.max(bx1, gp.gx + e.hw + shX); by0 = Math.min(by0, r.y - e.up); by1 = Math.max(by1, r.y + e.dn + shY);
  }
  const half = Math.max(-by0, by1);
  let cy = (tt.y ?? G.y) * u;
  const cyC = Math.min(Math.max(cy, K.R.label0 + half + 8 * u), K.R.label1 - half - 8 * u);
  if (Math.abs(cyC - cy) > 0.5) K.warn(`dai_${tt.id}`, `tiêu đề "${tt.text}": tâm y ${(cy / u).toFixed(0)} ra ngoài dải 300–640 — dời vào ${(cyC / u).toFixed(0)}`, tt.t0);
  cy = cyC;
  const cx = K.W / 2;
  const box = { x: cx + bx0, y: cy + by0, w: bx1 - bx0, h: by1 - by0 };
  const plain = rows.map((r) => r.groups.map((g) => g.text).join(' ')).join(' ');
  const C = K.COLOR, sh = { dx: G.shadow.dxU * u, dy: G.shadow.dyU * u, color: G.shadow.color };

  const keyKb = (dt, r) => springFromTo(dt - G.key.delay - (tt.kicker && r.tier === 'main' ? G.mainIn.delay : 0), 0.84, 1, 60, 0.42);
  const rowScale = (dt, r, sIn) => (tt.kicker ? (r.tier === 'kicker' ? 1 : springFromTo(dt - G.mainIn.delay, G.mainIn.from, 1, G.mainIn.w0, G.mainIn.zeta)) : sIn);
  function layout(t, am = 1) {
    if (!(t >= tt.t0 && t < tt.t1)) return null;
    const dt = t - tt.t0, aOut = fadeOut(t, tt.t1, G.out) * am;
    const aIn = easeOutCubic(dt / G.in.dur);
    const sIn = springFromTo(dt, G.in.from, 1, G.in.w0, G.in.zeta);
    // hộp khung này: hộp MỰC của từng nhóm theo đúng vị trí đã xếp lại (khối bật kb) × tỉ lệ dòng + 3 px dư cho xoay / làm tròn
    let X0 = 1e9, X1 = -1e9, Y0 = 1e9, Y1 = -1e9;
    for (const r of rows) {
      const s = Math.max(1, rowScale(dt, r, sIn)), kb = keyKb(dt, r), L = Math.max(1, kb);
      const dyr = tt.kicker && r.tier === 'kicker' ? (1 - easeOutCubic(dt / G.kickerIn.dur)) * G.kickerIn.dyU * u : 0;
      const xs = SP.reflow(r.groups, r.groups[0].G, r.groups.map((gp) => (gp.key ? kb : 1))).xs;
      r.groups.forEach((gp, gi) => {
        const e = extOf(r, gp), k = gp.key ? L : 1;
        X0 = Math.min(X0, s * (xs[gi] - e.hw * k)); X1 = Math.max(X1, s * (xs[gi] + (e.hw + shX) * k));
        Y0 = Math.min(Y0, r.y + dyr - s * e.up * k); Y1 = Math.max(Y1, r.y + dyr + s * (e.dn + shY) * k);
      });
    }
    const fbox = { x: cx + X0 - 3 * u, y: cy + Y0 - 3 * u, w: X1 - X0 + 6 * u, h: Y1 - Y0 + 6 * u };
    let nStr = null;
    if (countStrs) {
      const cd = tt.countDur ?? Math.min(1.2, 0.7 * (tt.t1 - tt.t0));
      nStr = fmt(tt.count[0] + (tt.count[1] - tt.count[0]) * easeOutQuart(dt / cd));
    }
    const draw = (g) => {
      g.translate(cx, cy); g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = 'round'; g.miterLimit = 2;
      for (const r of rows) {
        let a = aIn, s = sIn, dy = 0;
        if (tt.kicker) {
          if (r.tier === 'kicker') { a = easeOutCubic(dt / G.kickerIn.dur); s = 1; dy = (1 - a) * G.kickerIn.dyU * u; }
          else { const d2 = dt - G.mainIn.delay; a = easeOutCubic(d2 / G.in.dur); s = springFromTo(d2, G.mainIn.from, 1, G.mainIn.w0, G.mainIn.zeta); }
        }
        a *= aOut; if (a <= 0.002) continue;
        g.save(); g.translate(0, r.y + dy); g.scale(s, s); g.font = r.font; g.letterSpacing = `${r.ls}px`;
        // khối từ khóa bật > 1 → xếp lại dòng để khoảng mực giữa từ giữ nguyên
        const kbr = keyKb(dt, r), xs = SP.reflow(r.groups, r.groups[0].G, r.groups.map((gp) => (gp.key ? kbr : 1))).xs;
        r.groups.forEach((gp, gi) => {
          const text = gp.count && nStr != null ? gp.tpl.replace('{n}', nStr) : gp.text;
          const tw = gp.count ? K.measure(text, r.font, r.ls).width : gp.tw;
          g.save(); g.translate(xs[gi], 0);
          if (gp.key) {
            const kb = kbr;
            const bw = gp.w, bh = r.fs * G.key.h, rad = G.key.radU * u;
            g.scale(kb, kb); g.rotate(G.key.rot);
            g.globalAlpha = a; g.fillStyle = sh.color; roundRectPath(g, -bw / 2 + sh.dx, -bh / 2 + sh.dy, bw, bh, rad); g.fill();
            g.fillStyle = C[gp.key] || C.accentKey; roundRectPath(g, -bw / 2, -bh / 2, bw, bh, rad); g.fill();
            g.lineWidth = G.key.borderU * u; g.strokeStyle = C.textInk; g.stroke();
            g.fillStyle = C.textInk; g.fillText(text, -tw / 2, r.fs * 0.03);
          } else strokeFill(g, text, -tw / 2, 0, { stroke: r.stroke, fill: C.text, ink: C.textInk, shadow: sh, alpha: a });
          g.restore();
        });
        g.restore();
      }
    };
    return { id: tt.id, text: plain, box: fbox, draw, alpha: aIn * aOut };
  }
  return { ...tt, kind: 'title', box, layout, rows };
}

// ======================================================================
// THẺ SỐ LIỆU ĐẾM — { label?, from?, to | value, dec?, unit?, t0, t1, x?, y?, dur?, danger? }
// ======================================================================
export function buildCounter(c, K) {
  const G = deepMerge(GRAPHICS.counter, c.style), u = K.u, C = K.COLOR;
  const to = Number(c.to ?? c.value), from = Number(c.from ?? 0);
  const dec = c.dec ?? Math.max(decOf(c.from ?? 0), decOf(c.to ?? c.value ?? 0));
  const fmt = (n) => fmtNum(n, dec, { decSep: c.decSep ?? ',' });
  const fNum = `700 ${G.numU * u}px KitSpaceGroteskT`, fUnit = `600 ${G.unitU * u}px KitSpaceGrotesk`, fLab = FONT_LABEL(G.labelU * u);
  const numW = Math.max(K.measure(fmt(from), fNum, 0).width, K.measure(fmt(to), fNum, 0).width);
  const unit = c.unit ? String(c.unit) : '', unitGap = unit ? unitGapOf(K, fUnit, G.numU * u) : 0;
  const unitW = unit ? K.measure(unit, fUnit, 0).width : 0;
  const label = c.label ? String(c.label) : '';
  const labW = label ? K.measure(label, fLab, 0.5 * u).width : 0;
  const pad = G.padU * u, rowW = numW + unitGap + unitW;
  const w = Math.max(G.minWU * u, pad * 2 + Math.max(rowW, labW)), labH = label ? G.labelU * u * 1.3 : 0, numH = G.numU * u * 0.98;
  const h = pad * 0.8 + labH + numH + pad * 0.8;
  const cx = (c.x ?? G.x) * u, cy = (c.y ?? G.y) * u;
  const box = { x: cx - w / 2, y: cy - h / 2, w, h };
  const plain = `${label} ${fmt(to)}${unit ? NNBSP + unit : ''}`.trim();
  function layout(t, am = 1) {
    if (!(t >= c.t0 && t < c.t1)) return null;
    const dt = t - c.t0, a = easeOutCubic(dt / G.in) * fadeOut(t, c.t1, G.out) * am; if (a <= 0.002) return null;
    const s = 0.94 + 0.06 * easeOutCubic(dt / G.in);
    const n = from + (to - from) * easeOutQuart((dt - G.in * 0.5) / (c.dur ?? G.countDur));
    const draw = (g) => {
      g.globalAlpha = a; g.translate(cx, cy); g.scale(s, s);
      g.fillStyle = G.fill; roundRectPath(g, -w / 2, -h / 2, w, h, G.radU * u); g.fill();
      g.lineWidth = 2 * u; g.strokeStyle = G.border; g.stroke();
      const x0 = -w / 2 + pad + (w - pad * 2 - Math.max(rowW, labW)) / 2; let y = -h / 2 + pad * 0.8;
      g.textBaseline = 'alphabetic'; g.textAlign = 'left';
      if (label) { g.font = fLab; g.letterSpacing = `${0.5 * u}px`; g.fillStyle = G.label; g.globalAlpha = a * 0.86; g.fillText(label, x0, y + G.labelU * u * 0.95); y += labH; g.globalAlpha = a; }
      const base = y + G.numU * u * 0.76;
      g.letterSpacing = '0px'; g.font = fNum; g.textAlign = 'right';
      g.fillStyle = c.danger != null && n >= c.danger ? C.accentForce : (C[c.key] || G.num);
      g.fillText(fmt(n), x0 + numW, base);
      if (unit) { g.textAlign = 'left'; g.font = fUnit; g.fillStyle = G.unit; g.fillText(unit, x0 + numW + unitGap, base); }
    };
    return { id: c.id, text: plain, box, draw, alpha: a };
  }
  return { ...c, kind: 'counter', box, layout };
}

// ======================================================================
// THẺ SO SÁNH ĐÔI — { t0, t1, left: { label, value, unit?, note? }, right: {…}, count?: true, y? }
// ======================================================================
export function buildCompare(cp, K) {
  const G = deepMerge(GRAPHICS.compare, cp.style), u = K.u, C = K.COLOR;
  const sides = [cp.left || {}, cp.right || {}];
  let k = 1;   // hệ số co chung nếu thẻ rộng quá chỗ
  const fonts = (kk) => ({ val: `700 ${G.valueU * u * kk}px KitSpaceGroteskT`, unit: `600 ${G.unitU * u * kk}px KitSpaceGrotesk`, lab: FONT_LABEL(G.labelU * u * kk), note: FONT_STEP(G.noteU * u * kk) });
  const fmtS = (sd, n) => fmtNum(n, sd.dec ?? decOf(sd.value ?? 0), { decSep: cp.decSep ?? ',' });
  const need = (kk) => {
    const F = fonts(kk), pad = G.padU * u * kk;
    return Math.max(...sides.map((sd) => {
      const vw = K.measure(fmtS(sd, Number(sd.value ?? 0)), F.val, 0).width + (sd.unit ? unitGapOf(K, F.unit, G.valueU * u * kk) + K.measure(sd.unit, F.unit, 0).width : 0);
      const lw = K.measure(String(sd.label ?? ''), F.lab, 0).width, nw = sd.note ? K.measure(String(sd.note), F.note, 0).width + 14 * u : 0;
      return pad * 2 + Math.max(lw, vw + nw);
    }));
  };
  const xs = (cp.x ?? G.x).map((v) => v * u);
  const maxW = Math.min(2 * (xs[0] - K.R.x0), (xs[1] - xs[0]) - G.gapU * u, 2 * (K.R.xTop - xs[1]));
  let w = need(1);
  if (w > maxW) { k = maxW / w; w = maxW; if (G.labelU * k < 34) K.warn(`co_${cp.id}`, `thẻ so sánh: phải co chữ ${(k * 100).toFixed(0)} % (nhãn < 34u) — rút gọn nhãn`, cp.t0); }
  const F = fonts(k), pad = G.padU * u * k;
  const hasNote = sides.some((s) => s.note);
  const h = pad * 0.8 + G.barU * u + 10 * u + G.labelU * u * k * 1.25 + G.valueU * u * k * 1.05 + pad * 0.8;
  const cy = (cp.y ?? G.y) * u;
  const boxes = xs.map((x) => ({ x: x - w / 2, y: cy - h / 2, w, h }));
  const box = { x: boxes[0].x, y: boxes[0].y, w: boxes[1].x + w - boxes[0].x, h };
  const plain = sides.map((s) => `${s.label ?? ''} ${fmtS(s, Number(s.value ?? 0))}${s.unit ? NNBSP + s.unit : ''}${s.note ? ' ' + s.note : ''}`).join(' | ');
  function card(g, i, a, s, n) {
    const sd = sides[i], x = xs[i];
    g.save(); g.globalAlpha = a; g.translate(x, cy); g.scale(s, s);
    g.fillStyle = G.fill; roundRectPath(g, -w / 2, -h / 2, w, h, G.radU * u); g.fill();
    g.save(); roundRectPath(g, -w / 2, -h / 2, w, h, G.radU * u); g.clip();
    g.fillStyle = i === 0 ? G.left : (C[sd.key] || G.right); g.fillRect(-w / 2, -h / 2, w, G.barU * u); g.restore();
    const x0 = -w / 2 + pad; let y = -h / 2 + pad * 0.8 + G.barU * u + 10 * u;
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.font = F.lab; g.fillStyle = C.text; g.globalAlpha = a * 0.88;
    g.fillText(String(sd.label ?? ''), x0, y + G.labelU * u * k * 0.95); y += G.labelU * u * k * 1.25; g.globalAlpha = a;
    const base = y + G.valueU * u * k * 0.82;
    const vMax = K.measure(fmtS(sd, Number(sd.value ?? 0)), F.val, 0).width;
    g.font = F.val; g.textAlign = 'right'; g.fillStyle = i === 0 ? G.valueL : G.valueR; g.fillText(fmtS(sd, n), x0 + vMax, base);
    let xe = x0 + vMax;
    if (sd.unit) { g.textAlign = 'left'; g.font = F.unit; g.fillStyle = G.unit; const gap = unitGapOf(K, F.unit, G.valueU * u * k); g.fillText(sd.unit, xe + gap, base); xe += gap + K.measure(sd.unit, F.unit, 0).width; }
    if (sd.note) { g.textAlign = 'right'; g.font = F.note; g.fillStyle = C.accentKey; g.fillText(String(sd.note), w / 2 - pad, base); }
    g.restore();
  }
  function layout(t, am = 1) {
    if (!(t >= cp.t0 && t < cp.t1)) return null;
    const aOut = fadeOut(t, cp.t1, G.in) * am, dt0 = t - cp.t0, dt1 = dt0 - G.delayRight;
    const a0 = easeOutCubic(dt0 / G.in) * aOut, a1 = easeOutCubic(dt1 / G.in) * aOut;
    if (a0 <= 0.002) return null;
    const s0 = 0.94 + 0.06 * easeOutCubic(dt0 / G.in), s1 = springFromTo(dt1, G.pop.from, 1, G.pop.w0, G.pop.zeta);
    const cnt = (sd, dt) => { const v = Number(sd.value ?? 0); return cp.count === false ? v : Number(sd.from ?? 0) + (v - Number(sd.from ?? 0)) * easeOutQuart(dt / G.countDur); };
    const draw = (g) => { card(g, 0, a0, s0, cnt(sides[0], dt0)); if (a1 > 0.002) card(g, 1, a1, s1, cnt(sides[1], dt1)); };
    const fb = a1 > 0.002 ? unionBox(boxes[0], growBox(boxes[1], xs[1], cy, s1)) : boxes[0];
    return { id: cp.id, text: plain, box: fb, draw, alpha: a0 };
  }
  void hasNote;
  return { ...cp, kind: 'compare', box, layout };
}

// ======================================================================
// VIÊN ĐẾM BƯỚC — { t0, t1, prefix?: "Schritt", items: [{ t, text }], upper?: true, y? }
// ======================================================================
export function buildSteps(sp, K) {
  const G = deepMerge(GRAPHICS.steps, sp.style), u = K.u, C = K.COLOR;
  const items = (sp.items || []).map((it, i) => (typeof it === 'string' ? { text: it, t: i === 0 ? sp.t0 : null } : { ...it }));
  items.forEach((it, i) => { if (it.t == null) it.t = i === 0 ? sp.t0 : sp.t0 + (sp.t1 - sp.t0) * i / items.length; });
  const n = sp.total ?? items.length, prefix = sp.prefix ?? 'Schritt';
  const upper = sp.upper !== false;
  const strs = items.map((it, i) => { const s = `${prefix} ${i + 1}/${n} · ${it.text}`; return upper ? K.upperDE(s) : s; });
  const font = FONT_STEP(G.sizeU * u), ls = G.letterSpacingU * u;
  const tws = strs.map((s) => K.measure(s, font, ls).width);
  const w = Math.max(...tws) + 2 * G.padXU * u, h = G.hU * u, cx = K.W / 2, cy = (sp.y ?? G.y) * u;
  const box = { x: cx - w / 2, y: cy - h / 2, w, h };
  function layout(t, am = 1) {
    if (!(t >= sp.t0 && t < sp.t1) || !items.length) return null;
    const a = easeOutCubic((t - sp.t0) / G.in) * fadeOut(t, sp.t1, G.out) * am; if (a <= 0.002) return null;
    let idx = 0; for (let i = 0; i < items.length; i++) if (t >= items[i].t) idx = i;
    const kf = idx > 0 ? easeOutCubic((t - items[idx].t) / G.flipDur) : 1;
    const kb = easeOutCubic((t - items[idx].t) / G.barDur);
    const frac = lerp(idx / n, (idx + 1) / n, kb);
    const draw = (g) => {
      g.globalAlpha = a; g.translate(cx, cy);
      g.fillStyle = G.fill; roundRectPath(g, -w / 2, -h / 2, w, h, h / 2); g.fill();
      g.save(); roundRectPath(g, -w / 2, -h / 2, w, h, h / 2); g.clip();
      g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(-w / 2, h / 2 - G.barU * u, w, G.barU * u);
      g.fillStyle = G.bar; g.fillRect(-w / 2, h / 2 - G.barU * u, w * frac, G.barU * u);
      g.font = font; g.letterSpacing = `${ls}px`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = C.text;
      const y0 = -G.barU * u * 0.5;
      if (kf < 1 && idx > 0) { g.globalAlpha = a * (1 - kf); g.fillText(strs[idx - 1], -tws[idx - 1] / 2, y0 - kf * G.flipU * u); }
      g.globalAlpha = a * kf; g.fillText(strs[idx], -tws[idx] / 2, y0 + (1 - kf) * G.flipU * u);
      g.restore();
    };
    return { id: sp.id, text: strs[idx], box, draw, alpha: a };
  }
  return { ...sp, kind: 'steps', box, layout, strs };
}

// ======================================================================
// THẺ CẢNH BÁO — { text, t0, t1, upper?: true, y?, pulseHz? }
// ======================================================================
export function buildAlert(al, K) {
  const G = deepMerge(GRAPHICS.alert, al.style), u = K.u, C = K.COLOR;
  let hz = al.pulseHz ?? G.pulseHz;
  if (hz > G.maxHz) { K.warn(`xung_${al.id}`, `cảnh báo "${al.text}": xung ${hz} Hz > ${G.maxHz} Hz (ngưỡng an toàn WCAG 2.3.1) — hạ về ${G.maxHz} Hz`, al.t0); hz = G.maxHz; }
  const text = al.upper === false ? String(al.text) : K.upperDE(String(al.text));
  const font = `${G.weight} ${G.sizeU * u}px KitArchivo_w${G.wdth}`;
  const tw = K.measure(text, font, 0).width, ic = G.sizeU * u * 0.95, gap = 18 * u;
  let w = 2 * G.padXU * u + ic + gap + tw;
  const maxW = K.R.xTop - K.R.x0;
  let k = 1; if (w > maxW) { k = maxW / w; w = maxW; K.warn(`co_${al.id}`, `cảnh báo "${al.text}": co ${(k * 100).toFixed(0)} % — rút gọn chữ`, al.t0); }
  const h = G.hU * u * Math.max(0.8, k), cx = K.W / 2, cy = (al.y ?? G.y) * u;
  const box = { x: cx - w / 2, y: cy - h / 2, w, h };
  function icon(g, x, y, s) {   // tam giác cảnh báo vẽ bằng path (không dùng ký tự / emoji)
    g.save(); g.translate(x, y);
    g.lineJoin = 'round'; g.lineWidth = s * 0.14; g.strokeStyle = G.icon; g.fillStyle = G.icon;
    g.beginPath(); g.moveTo(0, -s * 0.46); g.lineTo(s * 0.5, s * 0.40); g.lineTo(-s * 0.5, s * 0.40); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = C.textInk;
    g.beginPath(); g.roundRect(-s * 0.055, -s * 0.18, s * 0.11, s * 0.34, s * 0.05); g.fill();
    g.beginPath(); g.arc(0, s * 0.27, s * 0.07, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  function layout(t, am = 1) {
    if (!(t >= al.t0 && t < al.t1)) return null;
    const dt = t - al.t0, kin = easeOutCubic(dt / G.in), a = kin * fadeOut(t, al.t1, G.out) * am; if (a <= 0.002) return null;
    const s = 0.8 + 0.2 * kin;
    const pulse = 0.6 + 0.4 * Math.cos(2 * Math.PI * hz * dt);
    const draw = (g) => {
      g.globalAlpha = a; g.translate(cx, cy); g.scale(s, s);
      g.fillStyle = G.fill; roundRectPath(g, -w / 2, -h / 2, w, h, 16 * u); g.fill();
      g.globalAlpha = a * pulse; g.lineWidth = G.borderU * u; g.strokeStyle = G.border; g.stroke(); g.globalAlpha = a;
      const x0 = -w / 2 + G.padXU * u * k;
      icon(g, x0 + ic * k / 2, -2 * u, ic * k);
      g.save(); g.translate(x0 + (ic + gap) * k, 0); g.scale(k, k);
      g.font = font; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = G.text; g.fillText(text, 0, 2 * u);
      g.restore();
    };
    return { id: al.id, text, box, draw, alpha: a };
  }
  return { ...al, kind: 'alert', box, layout, hz };
}

export default { buildTitle, buildCounter, buildCompare, buildSteps, buildAlert, fmtNum, FONT_LABEL, FONT_STEP };
