import * as THREE from 'three';
// s03_milliarden — S03 `milliarden` · BEATS.s03 – BEATS.s04 (7,44–9,35; 1,91 s) · câu 3 nửa đầu · lead Opus. DUYET_TAI_SAN mục 4/S03.
// Khối da–cơ (createArmSection): máy whip vào từ trên, lặn từ mặt da xuống mặt cắt (elev 40 → 10), rồi đẩy macro tới tư thế cuối
// (fill 0,66, đích block_face — cả trung bì lẫn cơ trong khung). Thân + cấp 1–2 có sẵn; cấp 3 lộ 7,90–8,25; mao mạch bung từ
// BEATS.milliarden trong 0,8 s (xong 9,05), phát sáng 0,5 rồi hạ về 0,25 lúc 9,35. Không nhãn. Ra: dissolve 0,25 s sang S04 (timeline).
import { clamp } from '../../core/util.js';
import { BEATS, LOOK, filmT, ss, sm, guardScene, createArmSection } from './common.js';

export const id = 'bv_milliarden';
export const duration = 1.91;
const T_FULL = 9.05, M_UP = 0.17;
const camera = (ctx) => {
  const t0 = ctx.params?.t0 ?? BEATS.s03, L = (x) => x - t0, d = ctx.entry?.dur ?? duration;
  const DC = ctx.state.dermis || 'dermis_center', MC = ctx.state.muscleT || 'muscle_center';   // điểm cố định (khối không dời) — neo chủ thể chỉ còn 'focus'
  return {
    analyticAnchors: true, near: 0.01, far: 60,
    // hộp chủ thể cố định = khối 2,4 × 1,4 (fill tính theo hộp này): khung luôn hẹp hơn bề rộng khối → không lộ mép hông / mặt sau
    subject: { center: [0, 1.1, 0.6], size: [2.4, 1.4, 0.2] },
    shots: [
      // lặn: từ trên mặt da (elev 40) xuống nhìn thẳng mặt cắt trung bì; whip vào hướng xuống
      { t0: 0, t1: L(8.10), preset: 'custom', target: DC, from: { fill: 1.0, azim: -8, elev: 40, frameY: 800 }, to: { fill: 1.1, azim: -8, elev: 10, frameY: 860 },
        ease: 'inOutSine', fStop: 9, focus: 'target', whipIn: { dir: 'down', dur: 0.1, deg: 8 }, limits: { ang: 75 } },
      // push_macro: đích trượt trung bì → cơ, cận dần (khung cuối gần như kín thớ cơ đỏ → dissolve sang S04)
      // P6 (DUYET_NHAP_1 mục 6): tư thế cuối đẩy gần hơn (fill 2,0 → 2,6) và đích nâng 0,17 u trên tâm cơ → mô phủ kín tới y 1920 từ 9,05 s (dissolve sạch)
      { t1: L(T_FULL), preset: 'custom', target: DC, to: { target: MC, fill: 2.6, azim: -2, elev: 6, frameY: 1150 }, ease: 'inOutSine', fStop: 9, focus: 'target' },
      { t1: d, preset: 'custom', target: MC, to: { fill: 2.7, azim: -2, elev: 6, frameY: 1150 }, ease: 'inOutSine', fStop: 9, focus: 'target' },
    ],
  };
};
export const config = { ...LOOK('tissue'), camera };

export async function setup(ctx) {
  const s = ctx.state;
  s.sec = await createArmSection(ctx);
  { const a = s.sec.anchors(); s.dermis = a.dermis_center.toArray(); s.muscle = a.muscle_center.toArray(); s.muscleT = a.muscle_center.clone().add(new THREE.Vector3(0, M_UP, 0)).toArray(); }
  s.stats = {};
  guardScene(ctx);
}
function revealAt(T) {
  return [1, 1, sm(clamp((T - 7.90) / 0.35)), clamp((T - BEATS.milliarden) / 0.8)];
}
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), rv = revealAt(T);
  const capGlow = T < BEATS.milliarden ? 0.5 : 0.5 - 0.25 * ss(BEATS.milliarden + 0.8, BEATS.s04, T);
  s.sec.update(T, { reveal: rv, capGlow });
  s.stats = { T: +T.toFixed(3), reveal: rv.map((v) => +v.toFixed(2)), capGlow: +capGlow.toFixed(2) };
}
// neo chủ thể = đích máy: trung bì tới 8,10, rồi trượt về cơ cùng nhịp inOutSine của shot 2 (cơ ở dưới vùng an toàn lúc đầu shot, trung bì ra khỏi khung lúc cuối)
export function anchors(t, ctx) {
  const T = filmT(ctx, t), a = ctx.state.sec.anchors(), u = clamp((T - 8.10) / (T_FULL - 8.10)), e = 0.5 - 0.5 * Math.cos(Math.PI * u);
  return { focus: a.dermis_center.clone().lerp(new THREE.Vector3(...ctx.state.muscleT), e) };
}
export function dispose(ctx) { ctx.state.soft?.dispose?.(); }
