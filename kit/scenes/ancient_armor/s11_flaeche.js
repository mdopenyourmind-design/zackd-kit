// s11_flaeche — S11 `flaeche` (BEATS.s11–s12, 2,18 s) · câu 7 nửa sau „knapp acht Joule pro Quadratmillimeter" · Sonnet. KE_HOACH 4/S11 + CONTRACT (giọng thật).
// GIÁ, giáp blank15 NGUYÊN VẸN (không lõm, không thủng — đây là phép tính). 24 → 36 px/cm, azim −40 → −34, đích = hit (560, 830); whipIn phải đầu shot, whipOut phải cuối shot.
// Vệt lực: khung đầu R 13,0 mix 0 alpha 0,30 („bóng ma" của cú búa S05); s11 + 0,10 → BEATS.acht: R 13,0 → 0,45 (cấp số nhân — kế hoạch ghi ease-in nhưng ease-in làm số thẻ đứng ở 0,0 rồi nhảy vọt 0,0 → 7,8 trong 0,1 s cuối), mix 0 → 1 (ease-in) (xanh → đỏ), alpha 0,30 → 0,90.
// Thẻ „Energie pro Fläche" (F10): hiện min(F10 = 7,8; F08 = 500 J / diện tích vệt mm²) — diện tích = π (10 R)² mm², R tính bằng cm → số lấy từ chính cỡ vệt đang vẽ; số chốt 7,8 tại acht (lò xo + tick do thẻ).
// Lúc chốt (acht): forceRing đỏ 2 vòng R 3 cm tại hit; chấm đỏ nhấp nháy 2 nhịp (alpha 0,9 ↔ 0,6, 3 Hz) rồi giữ 0,9. Neo: hit.
import * as THREE from 'three';
import { BEATS, LOOK, STAND_CAM, CUIRASS, cuirassPoint, camPose, filmT, easeIn, lerp, loadFacts, factValue, guardScene, createStandStage, createStatCard } from './common.js';
import { createForceRing } from '../../fx/forcefield.js';

export const id = 'aa_flaeche';
export const duration = 2.18;

const HIT0 = cuirassPoint(CUIRASS.hitTheta, CUIRASS.y0 + (CUIRASS.y1 - CUIRASS.y0) * CUIRASS.hitV, 'blank15');
const T0 = BEATS.s11 + 0.10, T1 = BEATS.acht;                          // vệt co: 26,52 → 27,03
const R0 = 13.0, R1 = 0.45;

const camera = (ctx) => {
  const d = ctx.entry?.dur ?? duration, A = { frameX: 560, frameY: 830 };
  const a = camPose(STAND_CAM, { px: 24, azim: -40, elev: 6, ...A }), b = camPose(STAND_CAM, { px: 36, azim: -34, elev: 6, ...A });
  const base = { preset: 'custom', target: HIT0.toArray(), fStop: STAND_CAM.fStop, focus: 'target' };
  return { subject: { center: STAND_CAM.target, size: [30, 42, 38] }, shots: [
    { ...base, t0: 0, t1: 0.10, from: a, to: a, drift: 0.1, whipIn: { dir: 'right', dur: 0.1, deg: 8 } },
    { ...base, t1: 1.15, to: b, ease: 'inOutSine', drift: 0.1 },
    { ...base, t1: d, to: b, drift: 0.1, whipOut: { dir: 'right', dur: 0.1, deg: 8 } },
  ] };
};
export const config = { ...LOOK('stand'), camera, physics: (ctx) => ctx.state.st?.physics() };

/** R(T), mix, alpha của vệt lực theo giờ phim */
function foot(T) {
  const u = Math.min(1, Math.max(0, (T - T0) / (T1 - T0))), e = easeIn(u, 1.3);
  let alpha = lerp(0.30, 0.90, e);
  if (T > T1) { const k = (T - T1) * 3; alpha = k < 2 ? 0.75 + 0.15 * Math.cos(2 * Math.PI * k) : 0.9; }   // 3 Hz, 2 nhịp
  return { R: R0 * Math.pow(R1 / R0, u), mix: e, alpha };   // R co theo cấp số nhân (diện tích ∝ R² → số 500/diện tích tăng đều theo log, không nhảy vọt ở cuối)
}

export async function setup(ctx) {
  const s = ctx.state, facts = await loadFacts(ctx);
  const st = s.st = await createStandStage(ctx, { era: 'blank15', footprint: true });
  s.F08 = factValue(facts, 'F08'); s.F10 = factValue(facts, 'F10');
  s.value = (T) => { const R = foot(T).R, area = Math.PI * (10 * R) ** 2; return Math.min(s.F10, s.F08 / area); };
  const an = st.anchors(), n = an.hit_n.clone().sub(an.hit).normalize();
  s.ring = createForceRing(ctx, { at: an.hit.toArray(), t0: BEATS.acht, radius: 3, rings: 2, speed: 14, color: '#FF4D4D', core: '#FFD0D0', width: 0.08, distort: 0, normal: n.toArray() });
  ctx.scene.add(s.ring.object3D);
  s.card = createStatCard(facts, { id: 'karte_78', header: 'Energie pro Fläche', prefix: '≈', unit: 'J/mm²', from: 0, to: 'F10', dec: 1, x: 540, y: 385,
    t0: BEATS.s11 + 0.05, t1: BEATS.s12 - 0.10, lockAt: BEATS.acht, valueAt: (T) => s.value(T) });
  s.stats = {};
  guardScene(ctx);
}
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), f = foot(T);
  s.st.footprint.set(f);
  s.ring.update(T);
  s.stats = { T: +T.toFixed(3), R: +f.R.toFixed(2), mix: +f.mix.toFixed(2), alpha: +f.alpha.toFixed(2), card: s.card.valueAt(T) };
}
export function anchors(t, ctx) { return ctx.state.st.anchors(); }
export function overlay(g, t, ctx) { ctx.state.card.draw(g, filmT(ctx, t), ctx); }
export function textBoxes(t, ctx) { return ctx.state.card.boxes(filmT(ctx, t), ctx); }
void THREE;
