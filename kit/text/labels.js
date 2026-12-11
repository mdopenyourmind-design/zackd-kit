// labels.js — nhãn bám điểm 3D: chọn chỗ đặt thẻ (thuần, tất định) và vẽ thẻ + đường dẫn + chấm neo.
// Mọi tọa độ ở đây là px ĐẦU RA (đã nhân format.u). R = vùng an toàn px (xem rectsFor trong text.js).
// Chọn chỗ: thử các ô trong dải nhãn (3 hàng × trái / phải / trên neo) và cạnh vật (trái / phải neo),
// loại ô ra ngoài vùng cho phép, chấm điểm: đè chủ thể, đè nhãn/tiêu đề cùng lúc, đường dẫn cắt nhau, độ dài đường dẫn,
// lệch phía đã yêu cầu. Ô điểm thấp nhất thắng; hòa thì giữ thứ tự thử (cố định) → cùng dữ liệu luôn cùng kết quả.

export const LABEL_ROWS = [372, 470, 568];     // tâm y các hàng trong dải nhãn 300–640 (px khung chuẩn)

const area = (r) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
export const inter = (a, b) => area({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });
const segCross = (p1, p2, p3, p4) => {
  const d = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4);
  return d1 * d2 < 0 && d3 * d4 < 0;
};
const segRect = (p, q, r) => {   // đoạn pq có đi qua hình chữ nhật r không (lấy mẫu 16 điểm — đủ cho chấm điểm)
  for (let i = 1; i < 16; i++) { const k = i / 16, x = p.x + (q.x - p.x) * k, y = p.y + (q.y - p.y) * k; if (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) return true; }
  return false;
};

// điểm gắn đường dẫn trên thẻ: cạnh gần neo nhất
export function attachPoint(rect, a, rad) {
  const cx = (rect.x0 + rect.x1) / 2, cy = (rect.y0 + rect.y1) / 2;
  if (a.y > rect.y1) return { x: Math.min(rect.x1 - rad, Math.max(rect.x0 + rad, a.x)), y: rect.y1 };
  if (a.y < rect.y0) return { x: Math.min(rect.x1 - rad, Math.max(rect.x0 + rad, a.x)), y: rect.y0 };
  return { x: a.x < cx ? rect.x0 : rect.x1, y: Math.min(rect.y1 - rad * 0.6, Math.max(rect.y0 + rad * 0.6, a.y)) || cy };
}

// Ô hợp lệ cho một thẻ cỡ (w, h)? Nhãn chỉ nằm trong y [label0, subjectBottom], x trong [x0, x1 (nửa trên: W − x0)].
export function allowed(r, R) {
  if (r.y0 < R.label0 - 0.5 || r.y1 > R.subjectBottom + 0.5 || r.x0 < R.x0 - 0.5) return false;
  const xMax = r.y1 > R.rightColY ? R.x1 : R.xTop;
  return r.x1 <= xMax + 0.5;
}

// Đưa một hộp về vùng cho phép (dời, không co). Trả hộp mới.
export function clampRect(r, R) {
  const w = r.x1 - r.x0, h = r.y1 - r.y0;
  let y0 = Math.min(Math.max(r.y0, R.label0), R.subjectBottom - h);
  const xMax = y0 + h > R.rightColY ? R.x1 : R.xTop;
  let x0 = Math.min(Math.max(r.x0, R.x0), xMax - w);
  return { x0, y0, x1: x0 + w, y1: y0 + h };
}

// Chọn chỗ. opt: { a (neo px), w, h, side ('auto' | 'left' | 'right'), avoid [rect], others [{rect, line:[p,q]}], R, u, gap }
export function choosePlacement({ a, w, h, side = 'auto', avoid = [], others = [], R, u = 1, rad = 0 }) {
  const cands = [];
  const sides = side === 'left' ? ['left'] : side === 'right' ? ['right'] : ['left', 'right'];
  for (const yc of LABEL_ROWS.map((y) => y * u)) {
    const y0 = yc - h / 2;
    for (const s of sides) cands.push({ mode: 'band', side: s, x0: s === 'left' ? R.x0 + 8 * u : R.xTop - 8 * u - w, y0 });
    cands.push({ mode: 'band', side: a.x < R.W / 2 ? 'left' : 'right', x0: a.x - w / 2, y0, over: true });
  }
  const gap = 110 * u;
  for (const s of sides) {
    const y0 = Math.min(Math.max(a.y - h / 2, R.label0), R.subjectBottom - h);
    cands.push({ mode: 'beside', side: s, x0: s === 'left' ? a.x - gap - w : a.x + gap, y0 });
  }
  let best = null;
  for (const c of cands) {
    const r = { x0: c.x0, y0: c.y0, x1: c.x0 + w, y1: c.y0 + h };
    if (!allowed(r, R)) continue;
    const p = attachPoint(r, a, rad), len = Math.hypot(p.x - a.x, p.y - a.y);
    let s = 0;
    for (const v of avoid) s += 400 * inter(r, v) / (w * h);           // đè chủ thể
    if (a.x > r.x0 - 12 * u && a.x < r.x1 + 12 * u && a.y > r.y0 - 12 * u && a.y < r.y1 + 12 * u) s += 500;   // thẻ che chính neo
    for (const o of others) {
      if (inter(r, o.rect) > 0) s += 1000;                                // đè nhãn / tiêu đề cùng lúc
      else if (inter({ x0: r.x0 - 32 * u, y0: r.y0 - 20 * u, x1: r.x1 + 32 * u, y1: r.y1 + 20 * u }, o.rect) > 0) s += 60;   // sát quá
      if (o.line && segCross(p, a, o.line[0], o.line[1])) s += 120;       // đường dẫn cắt nhau
      if (segRect(p, a, o.rect)) s += 150;                               // đường dẫn xuyên thẻ khác
      if (o.line && segRect(o.line[0], o.line[1], r)) s += 150;
    }
    s += len / u * 0.06;                                                 // đường dẫn ngắn hơn thì tốt hơn
    if (len < 40 * u) s += 40;                                           // quá sát neo: đường dẫn không đọc được
    if (side === 'auto' && ((c.side === 'left') !== (a.x < R.W / 2))) s += 25;
    if (c.mode === 'beside') s += 30;                                    // ưu tiên dải nhãn 300–640 (STYLE_BIBLE 6.2)
    if (c.over) s += 8;
    if (!best || s < best.score - 1e-9) best = { ...c, rect: r, score: s, attach: p };
  }
  return best;
}

// Vẽ một nhãn. it: { text, fs, font, rect, a, key, kDot, kLine, kChip, alpha, pad, rad, fill?, border?, barU?, barX?, letterSpacing? }; C = tokens.COLOR.
export function drawLabel(g, it, C, u) {
  const { rect, a } = it, rad = it.rad;
  const p = attachPoint(rect, a, rad);
  g.save();
  g.globalAlpha = it.alpha;
  // đường dẫn: vẽ dần từ neo về thẻ, viền mực mảnh để đọc được trên nền sáng
  if (it.kLine > 0) {
    const q = { x: a.x + (p.x - a.x) * it.kLine, y: a.y + (p.y - a.y) * it.kLine };
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(11,18,32,0.55)'; g.lineWidth = 6 * u; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(q.x, q.y); g.stroke();
    g.strokeStyle = C.text; g.lineWidth = 3 * u; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(q.x, q.y); g.stroke();
  }
  // chấm neo
  if (it.kDot > 0 && it.showDot !== false) {
    const r = 9 * u * it.kDot;
    g.fillStyle = C.textInk; g.beginPath(); g.arc(a.x, a.y, r + 2.5 * u, 0, Math.PI * 2); g.fill();
    g.fillStyle = C.text; g.beginPath(); g.arc(a.x, a.y, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = C[it.key] || C.accentKey; g.beginPath(); g.arc(a.x, a.y, r * 0.5, 0, Math.PI * 2); g.fill();
  }
  // thẻ
  if (it.kChip > 0) {
    const cx = (rect.x0 + rect.x1) / 2, cy = (rect.y0 + rect.y1) / 2, w = rect.x1 - rect.x0, h = rect.y1 - rect.y0;
    const s = 0.9 + 0.1 * it.kChip;
    g.globalAlpha = it.alpha * it.kChip;
    g.translate(cx, cy); g.scale(s, s);
    g.shadowColor = 'rgba(4,12,28,0.35)'; g.shadowBlur = 16 * u; g.shadowOffsetY = 5 * u;
    g.fillStyle = it.fill || 'rgba(11,18,32,0.88)';
    g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, rad); g.fill();
    g.shadowColor = 'transparent';
    g.lineWidth = 2 * u; g.strokeStyle = it.border || 'rgba(255,255,255,0.28)'; g.stroke();
    // vạch màu bên trái thẻ
    g.fillStyle = C[it.key] || C.accentKey;
    const bw = (it.barU ?? 6) * u;
    g.beginPath(); g.roundRect(-w / 2 + (it.barX ?? it.pad * 0.42), -h * 0.28, bw, h * 0.56, bw / 2); g.fill();
    g.font = it.font; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.letterSpacing = it.letterSpacing || '0px';
    g.fillStyle = C.text; g.fillText(it.text, -w / 2 + it.pad, it.baseline);
  }
  g.restore();
}

export default { LABEL_ROWS, choosePlacement, drawLabel, attachPoint, allowed, clampRect, inter };
