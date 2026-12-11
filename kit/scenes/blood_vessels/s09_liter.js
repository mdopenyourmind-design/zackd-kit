// s09_liter.js — S09 `liter` (BEATS.s09–s10, 1,39 s) · câu 8 nửa đầu „… deine 5 Liter Blut?" (DUYET_TAI_SAN mục 4: S09 rút gọn — một cú đẩy liền, BỎ hook_snap, BỎ nhịp máu tụt).
// Tài sản chỉ từ common.js: createCylinder (ống đong + máu), createKmCounter (thẻ „Blut" — thẻ kit dùng Space Grotesk làm „1" nứt nên CONTRACT bắt dùng createKmCounter).
// Cú máy: hộp = cyl.subject (16;52;16), fill 0,43 → 0,45 suốt shot, azim 14, elev 8, frameX 400 (−140 px), frameY 832, f/8; whipOut down 0,1 s cuối shot.
// Máu L(T): 0 → levelForLiters(LITERS) từ BEATS.s09 + 0,07 (27,62) tới BEATS.s09 + 0,76 (28,31, đầu từ „Liter"), ease-out; 28,31 → 28,84 mặt máu sóng sánh (biên độ 0,6 cm
// tắt dần) rồi lặng. LITERS đọc từ facts.json (F10: „Lượng máu ~5 L"), không gõ tay. Thẻ „Blut": 0 → LITERS đồng bộ mức máu (mỗi vạch = 1 lít), chốt tại BEATS.s09 + 0,76 + tick (lead).
// params.liter (tuỳ chọn): { amp (0,6) }. Anchors: surface, mouth, mark5, base.
import * as THREE from 'three';
import { BEATS, LOOK, filmT, ss, loadFacts, guardScene, createCylinder, createKmCounter } from './common.js';

export const id = 'bv_liter';
export const duration = 1.39;

const T_START = BEATS.s09 + 0.07, T_LOCK = BEATS.s09 + 0.76, T_CALM = BEATS.s09 + 1.29;   // 27,62 · 28,31 · 28,84
const SUBJ = { center: [0, 26, 0], size: [16, 52, 16] };

const camera = (ctx) => {
  const end = ctx.entry?.dur ?? (BEATS.s10 - BEATS.s09);
  return { subject: SUBJ, near: 20, far: 600, analyticAnchors: true,
    shots: [{ t0: 0, t1: end, preset: 'custom', target: [0, 26, 0], from: { fill: 0.43, azim: 14, elev: 8, frameX: 400, frameY: 832 }, to: { fill: 0.45 }, fStop: 8,
      whipOut: { dir: 'down', dur: 0.1, deg: 8 } }] };
};
export const config = { ...LOOK('cylinder'), camera };

/** số lít trong lời nói / thẻ: „Lượng máu ~5 L" ở claim của F10 */
function litersOf(facts) {
  const c = String(facts.F10?.claim || ''), m = c.match(/~\s*(\d+(?:[.,]\d+)?)\s*L\b/);
  if (!m) throw new Error('[s09_liter] F10.claim không có „~N L"');
  return Number(m[1].replace(',', '.'));
}

export async function setup(ctx) {
  const s = ctx.state, P = ctx.params.liter || {}, facts = await loadFacts(ctx);
  s.liters = litersOf(facts);
  s.cyl = createCylinder(ctx); ctx.scene.add(s.cyl.group);
  s.Lmax = s.cyl.levelForLiters(s.liters);
  s.amp = P.amp ?? 0.6;
  s.lvl = (T) => { const x = Math.max(0, Math.min(1, (T - T_START) / (T_LOCK - T_START))); return s.Lmax * (1 - (1 - x) * (1 - x) * (1 - x)); };   // outCubic
  s.ampAt = (T) => (T < T_LOCK ? s.amp * (0.25 * Math.min(1, Math.max(0, (T - T_START) / 0.2)) + 0.75 * ss(T_LOCK - 0.12, T_LOCK, T)) : s.amp * (1 - ss(T_LOCK, T_CALM, T)));   // sóng dâng khi máu dừng (liên tục), tắt dần tới T_CALM
  // thẻ: lít đã vượt (mỗi vạch = 1 lít); +0,0005 vạch dung sai số học: „5" hiện đúng lúc máu chạm vạch 5 (≤ 2 khung trước BEATS.s09 + 0,76)
  s.litOf = (T) => Math.min(s.liters, Math.floor(s.lvl(T) / s.cyl.markStep + 0.0005));
  s.counter = createKmCounter(facts, { id: 'zaehler_liter', header: 'Blut', unit: 'Liter', from: 0, to: s.liters, minW: 360, x: 735, y: 400,
    t0: T_START, t1: BEATS.s09 + 1.35, lockAt: T_LOCK, valueAt: (T) => s.litOf(T) });
  guardScene(ctx);
}

export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  s.cyl.setLevel(s.lvl(T), s.ampAt(T), T);
}
export function anchors(t, ctx) { return ctx.state.cyl.anchors(); }
export function overlay(g, t, ctx) { ctx.state.counter.draw(g, filmT(ctx, t), ctx); }
export function textBoxes(t, ctx) { return ctx.state.counter.boxes(filmT(ctx, t), ctx); }
export function dispose(ctx) { ctx.state.soft?.dispose?.(); }
