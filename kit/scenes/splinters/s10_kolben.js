// s10_kolben — S10 `kolben` · KHÓ NHẤT (KE_HOACH mục 4 + DUYET mục 8). Nhịp a: dằm đi lên 3 nấc tại BEATS.kolben (mỗi nấc 0,065 u / 0,24 s,
// splinterOut của common.js), mỗi nấc 1 vòng sóng vàng ở đáy buồng; mũi tên lực đỏ #FF4D4D đẩy dọc trục dưới mũi dằm (mag 0,5 nền, nhảy 1,2 mỗi nấc).
// Nhịp b từ BEATS.band: mũi tên tắt 0,3 s; băng chuyền biểu bì 0,05 u/s (createConveyor); dằm nhích 0,035 u tới BEATS.durch0.
// Máy một cú: đích splinter_mid (làm mượt 0,12 s), fill 0,60 → 0,80 quanh BEATS.band, elev 8° → 14°, azim −4° → +6°, frameY 900 → 760.
import * as THREE from 'three';
import { BEATS, filmT, setupSection, SECTION_CONFIG, createConveyor, ss } from './common.js';
import { createForceArrow } from '../../fx/arrows.js';
import { createForceRing } from '../../fx/forcefield.js';

export const id = 'splinters_kolben';
export const duration = 5.48;
const camera = (ctx) => {
  const t0 = ctx.params?.t0 ?? BEATS.kolben[0] - 0.7, d = ctx.entry?.dur ?? duration, b = BEATS.band - t0, sec = ctx.state.sec;
  const fixT = sec ? sec.anchors(BEATS.kolben[0] - 0.3).splinter_mid.clone().addScaledVector(sec.axis, 0.105).toArray() : 'splinter_mid';
  return { subject: ctx.state.sec?.subject, near: 0.02, far: 80, analyticAnchors: true,
    // DUYET_NHAP mục 4: mũi dằm, buồng mủ, mũi tên luôn trong y 420–1170 (không chạm dải phụ đề 1190–1340); cỡ ×0,9
    shots: [
      // nhịp a: đích CỐ ĐỊNH (giữa hành trình 3 nấc) → dằm đi lên thấy được trên khung (mỗi nấc ≈ 70 px)
      { t0: 0, t1: b - 0.12, preset: 'custom', target: fixT, from: { fill: 0.54, elev: 8, azim: -4, frameY: 660 }, to: { fill: 0.55, elev: 9, azim: -2, frameY: 660 }, fStop: 9, focus: 'target' },
      { t0: b - 0.12, t1: b + 0.45, preset: 'custom', target: 'splinter_mid', smooth: 0.12, from: { fill: 0.55, elev: 9, azim: -2, frameY: 660 }, to: { fill: 0.58, elev: 12, azim: 4, frameY: 700 }, fStop: 10, focus: 'target' },
      { t0: b + 0.45, t1: d, preset: 'custom', target: 'splinter_mid', smooth: 0.12, from: { fill: 0.58, elev: 12, azim: 4, frameY: 700 }, to: { fill: 0.59, elev: 13, azim: 6, frameY: 700 }, fStop: 10, focus: 'target' },
    ] };
};
export const config = { ...SECTION_CONFIG({ fStop: 9 }), camera };

export async function setup(ctx) {
  const s = ctx.state, sec = await setupSection(ctx);
  const K = BEATS.kolben;
  const mag = (t) => { let m = 0.5; for (const k of K) m += 0.7 * Math.exp(-Math.max(0, t - k) / 0.12) * ss(k - 0.06, k, t); return m; };
  s.arrow = createForceArrow(ctx, { mode: 'push', color: 'force', size: 0.2, t0: K[0] - 0.55, t1: BEATS.band + 0.3, mag,
    dir: sec.axis.toArray(), at: (t) => { const a = sec.anchors(t).splinter_tip.clone().addScaledVector(sec.axis, -0.03); a.z += 0.07; return a.toArray(); } });
  ctx.scene.add(s.arrow.object3D);
  s.rings = K.map((k, i) => createForceRing(ctx, { t0: k - 0.04, rings: 1, radius: 0.16, color: 'key', normal: [0, 0, 1], seed: 30 + i, intensity: 2.2, distort: 0,
    at: (t) => { const a = sec.anchors(k).splinter_tip.clone().addScaledVector(sec.axis, -0.06); a.z = sec.faceZ(a.x, a.y) + 0.03; return a.toArray(); } }));
  for (const r of s.rings) ctx.scene.add(r.object3D);
  s.conv = createConveyor(ctx, sec);
}
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  s.sec.update(T); s.focusPoint.copy(s.sec.anchors(T).splinter_mid);
  s.arrow.update(T); for (const r of s.rings) r.update(T); s.conv.update(T);
}
export function anchors(t, ctx) { const T = filmT(ctx, t), a = ctx.state.sec.anchors(T); return T >= BEATS.band ? { splinter_mid: a.splinter_mid, epidermis_label: a.epidermis_label } : { splinter_mid: a.splinter_mid }; }   // neo nhãn „Oberhaut“ chỉ khi nhãn hiện
export function dispose(ctx) { ctx.state.soft?.dispose(); }
