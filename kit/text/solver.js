// solver.js — bộ xếp chỗ chữ của M4 (thuần, tất định, chạy MỘT lần lúc dựng) + hình học dùng chung với kit/tools/qa_safe.mjs.
// Mỗi phần tử chữ: { id, kind, prio, pres: [[t0, t1)…] (khoảng hiện, đã gồm pha vào/ra), env: { rects, segs } (bao LỚN NHẤT
// trong suốt thời gian sống: viền, bóng cứng, xoay, phóng lò xo, giá trị đếm lớn nhất, quỹ đạo neo lấy mẫu) }.
// Hai phần tử trùng thời gian mà hình (nới lề) chạm nhau = xung đột. Giải theo thứ tự: (a) đổi chỗ (hàng / phía),
// (b) co, (c) lùi thời điểm hiện (còn ≥ minDur) hoặc ẩn tạm (viên bước), (d) bỏ + cảnh báo lỗi. Không bao giờ nhận hai hình giao nhau.

// ---------- hình học ----------
// hình: { type: 'rect', x0, y0, x1, y1 } | { type: 'seg', x1, y1, x2, y2, hw } (đoạn thẳng dày 2·hw)
export const rect = (x0, y0, x1, y1) => ({ type: 'rect', x0, y0, x1, y1 });
export const seg = (x1, y1, x2, y2, hw) => ({ type: 'seg', x1, y1, x2, y2, hw });
const ptSeg = (px, py, s) => {
  const dx = s.x2 - s.x1, dy = s.y2 - s.y1, L = dx * dx + dy * dy;
  const k = L > 0 ? Math.max(0, Math.min(1, ((px - s.x1) * dx + (py - s.y1) * dy) / L)) : 0;
  return Math.hypot(px - (s.x1 + k * dx), py - (s.y1 + k * dy));
};
const ptRect = (px, py, r) => Math.hypot(Math.max(0, r.x0 - px, px - r.x1), Math.max(0, r.y0 - py, py - r.y1));
const cross = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
function segsCross(a, b) {
  const d1 = cross(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1), d2 = cross(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2);
  const d3 = cross(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1), d4 = cross(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
const inRect = (x, y, r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
function segRectRaw(s, r) {
  if (inRect(s.x1, s.y1, r) || inRect(s.x2, s.y2, r)) return 0;
  const E = [seg(r.x0, r.y0, r.x1, r.y0, 0), seg(r.x1, r.y0, r.x1, r.y1, 0), seg(r.x1, r.y1, r.x0, r.y1, 0), seg(r.x0, r.y1, r.x0, r.y0, 0)];
  if (E.some((e) => segsCross(s, e))) return 0;
  return Math.min(ptRect(s.x1, s.y1, r), ptRect(s.x2, s.y2, r), ptSeg(r.x0, r.y0, s), ptSeg(r.x1, r.y0, s), ptSeg(r.x1, r.y1, s), ptSeg(r.x0, r.y1, s));
}
// khoảng hở giữa hai hình (0 = chạm / giao)
export function gap(a, b) {
  if (a.type === 'rect' && b.type === 'rect') return Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.y0 - b.y1, b.y0 - a.y1));
  if (a.type === 'seg' && b.type === 'rect') return Math.max(0, segRectRaw(a, b) - a.hw);
  if (a.type === 'rect' && b.type === 'seg') return Math.max(0, segRectRaw(b, a) - b.hw);
  const raw = segsCross(a, b) ? 0 : Math.min(ptSeg(a.x1, a.y1, b), ptSeg(a.x2, a.y2, b), ptSeg(b.x1, b.y1, a), ptSeg(b.x2, b.y2, a));
  return Math.max(0, raw - a.hw - b.hw);
}
// hình chữ nhật giao (để in báo cáo); với đoạn thẳng dùng hộp bao đã nới hw
export function bboxOf(s) { return s.type === 'rect' ? s : rect(Math.min(s.x1, s.x2) - s.hw, Math.min(s.y1, s.y2) - s.hw, Math.max(s.x1, s.x2) + s.hw, Math.max(s.y1, s.y2) + s.hw); }
export function interRect(a, b) { const A = bboxOf(a), B = bboxOf(b); return rect(Math.max(A.x0, B.x0), Math.max(A.y0, B.y0), Math.min(A.x1, B.x1), Math.min(A.y1, B.y1)); }
// hộp khai báo (KIT.textBoxesAt) → hình
export function shapeOfBox(b) {
  if (b.kind === 'leader' && b.x1 != null) return seg(b.x1, b.y1, b.x2, b.y2, (b.lw ?? 6) / 2);
  return rect(b.x, b.y, b.x + b.w, b.y + b.h);
}

// ---------- thời gian ----------
export const overlaps = (A, B) => A.some(([a0, a1]) => B.some(([b0, b1]) => a0 < b1 - 1e-9 && b0 < a1 - 1e-9));
// A trừ B (danh sách khoảng)
export function subtract(A, B) {
  let out = A.map((x) => [...x]);
  for (const [b0, b1] of B) {
    const nx = [];
    for (const [a0, a1] of out) { if (b1 <= a0 || b0 >= a1) { nx.push([a0, a1]); continue; } if (b0 > a0) nx.push([a0, b0]); if (b1 < a1) nx.push([b1, a1]); }
    out = nx;
  }
  return out.filter(([a, b]) => b - a > 1e-6);
}
export const totalDur = (A) => A.reduce((s, [a, b]) => s + b - a, 0);
function mergeIv(list) {
  const s = [...list].sort((a, b) => a[0] - b[0]), out = [];
  for (const x of s) { const l = out[out.length - 1]; if (l && x[0] <= l[1] + 1e-9) l[1] = Math.max(l[1], x[1]); else out.push([...x]); }
  return out;
}
const intersectIv = (A, B) => { const out = []; for (const [a0, a1] of A) for (const [b0, b1] of B) { const x0 = Math.max(a0, b0), x1 = Math.min(a1, b1); if (x1 > x0 + 1e-9) out.push([x0, x1]); } return mergeIv(out); };

// khoảng thời gian (trong pres) mà đã có ≥ max phần tử khác cùng hiện
function busyTimes(accepted, pres, max) {
  const ev = [];
  for (const A of accepted) for (const [a0, a1] of A.pres) { ev.push([a0, 1]); ev.push([a1, -1]); }
  ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out = []; let n = 0, start = null;
  for (const [t, d] of ev) { n += d; if (n >= max && start == null) start = t; else if (n < max && start != null) { out.push([start, t]); start = null; } }
  return intersectIv(mergeIv(out), pres);
}

const envConflict = (E, A, margin) => {
  for (const a of E.shapes) for (const b of A.shapes) if (gap(a, b) < margin) return true;
  return false;
};

// Giải. items (đã sắp theo ưu tiên giảm): { id, kind, prio, fixed?, maskable?, minDur, forced(A) → bool (xung đột bất kể hình),
//   cands: [{ key, shapes, pres, rebuild?(s) → { shapes, pres } }] (thứ tự = ưu tiên chỗ), shrinkCands?: [...] }
// Trả { placed: Map(id → { cand, pres, masks, deferredTo }), dropped: [{ id, why }], log: [...] }
export function solve(items, { margin = 20, maxConcurrent = 3, fadeMask = 0.1 } = {}) {
  const accepted = [], placed = new Map(), dropped = [], log = [];
  const tryCand = (E, c) => {
    const conflicts = accepted.filter((A) => overlaps(A.pres, c.pres) && (E.forced?.(A) || A.forcedOn?.(E) || envConflict({ shapes: c.shapes }, A, margin)));
    const busy = maxConcurrent ? busyTimes(accepted.filter((A) => !conflicts.includes(A)), c.pres, maxConcurrent) : [];
    return { conflicts, busy };
  };
  for (const E of items) {
    let done = false;
    if (E.fixed) {
      const c = E.cands[0];
      accepted.push({ ...E, shapes: c.shapes, pres: c.pres }); placed.set(E.id, { cand: c, pres: c.pres, masks: [] });
      continue;
    }
    // (a) đổi chỗ, (b) co
    for (const c of [...E.cands, ...(E.shrinkCands || [])]) {
      const r = tryCand(E, c);
      if (!r.conflicts.length && !r.busy.length) {
        accepted.push({ ...E, shapes: c.shapes, pres: c.pres }); placed.set(E.id, { cand: c, pres: c.pres, masks: [] });
        if (c !== E.cands[0]) log.push({ id: E.id, how: c.shrink ? 'co' : 'doi_cho', key: c.key });
        done = true; break;
      }
    }
    if (done) continue;
    // (a') quay lui một bậc: dời MỘT phần tử đã nhận (ưu tiên ≤ E, không cố định) sang chỗ khác để cả hai cùng có chỗ
    //      (vd. hai nhãn có dây sẽ bắt chéo: đổi phía nhãn trước; hai thẻ so sánh: dời thẻ trước lên trên).
    {
      const allC = [...E.cands, ...(E.shrinkCands || [])];
      const blockers = [...new Set(allC.flatMap((c) => tryCand(E, c).conflicts))].filter((A) => !A.fixed && A.prio <= E.prio && A.kind === E.kind);
      outer: for (const A of blockers) {
        const ai = accepted.indexOf(A);
        accepted.splice(ai, 1);
        const AC = [...A.cands, ...(A.shrinkCands || [])];
        for (const c of allC) {
          const r = tryCand(E, c); if (r.conflicts.length || r.busy.length) continue;
          const eAcc = { ...E, shapes: c.shapes, pres: c.pres };
          accepted.push(eAcc);
          for (const ca of AC) {
            const ra = tryCand(A, ca);
            if (!ra.conflicts.length && !ra.busy.length) {
              accepted.push({ ...A, shapes: ca.shapes, pres: ca.pres }); placed.set(A.id, { cand: ca, pres: ca.pres, masks: [] });
              placed.set(E.id, { cand: c, pres: c.pres, masks: [] });
              log.push({ id: A.id, how: 'quay_lui', key: ca.key, vi: E.id });
              done = true; break outer;
            }
          }
          accepted.pop();
        }
        accepted.splice(ai, 0, A);
      }
    }
    if (done) continue;
    // (c) ẩn tạm (viên bước) hoặc lùi thời điểm hiện
    for (const c of [...E.cands, ...(E.shrinkCands || [])]) {
      const r = tryCand(E, c);
      const blockIv = mergeIv([...r.conflicts.flatMap((A) => A.pres), ...r.busy]);
      if (E.maskable) {
        // nối các khoảng ẩn cách nhau < 0,5 s (không để viên bước hiện lại chớp nhoáng rồi ẩn tiếp)
        for (let i = blockIv.length - 1; i > 0; i--) if (blockIv[i][0] - blockIv[i - 1][1] < 0.5) { blockIv[i - 1][1] = Math.max(blockIv[i - 1][1], blockIv[i][1]); blockIv.splice(i, 1); }
        // ẩn trong [a, b) (mờ ra trong fadeMask TRƯỚC a, hiện lại trong fadeMask SAU b) → lúc phần tử kia có mặt thì đã ẩn hẳn
        const pres = subtract(c.pres, blockIv);
        if (totalDur(pres) >= E.minDur) {
          // kiểm lại: phần còn hiện không được xung đột
          const r2 = tryCand(E, { ...c, pres });
          if (!r2.conflicts.length && !r2.busy.length) {
            accepted.push({ ...E, shapes: c.shapes, pres }); placed.set(E.id, { cand: c, pres, masks: blockIv });
            log.push({ id: E.id, how: 'an_tam', masks: blockIv }); done = true; break;
          }
        }
        continue;
      }
      const t0 = c.pres[0][0], t1 = c.pres[c.pres.length - 1][1];
      const ends = blockIv.filter(([a]) => a < t1).map(([, b]) => b);
      let s = Math.max(t0, ...ends);
      for (let guard = 0; guard < 6 && t1 - s >= E.minDur && c.rebuild; guard++) {
        const nc = { ...c, ...c.rebuild(s), deferredTo: s };
        const r2 = tryCand(E, nc);
        if (!r2.conflicts.length && !r2.busy.length) {
          accepted.push({ ...E, shapes: nc.shapes, pres: nc.pres }); placed.set(E.id, { cand: nc, pres: nc.pres, masks: [], deferredTo: s });
          log.push({ id: E.id, how: 'lui', to: s, key: c.key }); done = true; break;
        }
        const e2 = mergeIv([...r2.conflicts.flatMap((A) => A.pres), ...r2.busy]).filter(([a]) => a < t1).map(([, b]) => b);
        const s2 = Math.max(s, ...e2);
        if (s2 <= s + 1e-6) break;
        s = s2;
      }
      if (done) break;
    }
    if (done) continue;
    // (d) bỏ
    const r = tryCand(E, E.cands[0]);
    dropped.push({ id: E.id, why: r.conflicts.length ? `chạm ${r.conflicts.map((A) => A.id).join(', ')}` : `quá ${maxConcurrent} phần tử chữ cùng lúc` });
  }
  return { placed, dropped, log };
}

export default { solve, gap, rect, seg, shapeOfBox, interRect, bboxOf, overlaps, subtract, totalDur };
