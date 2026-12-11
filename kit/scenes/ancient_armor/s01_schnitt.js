// s01_schnitt — S01 · 0 – BEATS.s02 (1,23 s) · câu 1 nửa đầu · lead Opus. KE_HOACH 4/S01 + CONTRACT.
// MẶT CẮT ở MACRO_CAM (khung 0 = khung cuối S14b): đạn đồng trước dải thép 2 mm, trôi V0 = 1 mm/s, xoay LOOP_SPIN.
// 0,30 s: hook_snap 40 → 46 px/mm quanh điểm khung (730, 840); 0,35 s: thước vàng kẹp vào trong 0,12 s + vòng nhấn vàng nhỏ; whip phải ở cuối.
import { BEATS, V0, LOOP_SPIN, LOOK, MACRO_CAM, SECTION, filmT, guardScene, distForPx, physicsConfig, createSectionStage } from './common.js';
import { createForceRing } from '../../fx/forcefield.js';
import * as THREE from 'three';

export const id = 'aa_schnitt';
export const duration = 1.23;
const SNAP = [0.30, 0.60], GAUGE = [0.35, 0.47];
// zoom quanh điểm khung (730, 840): đích (0,0,0) dời từ x 800 sang 730 + 70 · px / 40
const fx = (px) => 730 + 70 * px / 40;
const camera = (ctx) => {
  const d = ctx.entry?.dur ?? duration;
  const hold = { dist: MACRO_CAM.dist, azim: MACRO_CAM.azim, elev: MACRO_CAM.elev, frameX: MACRO_CAM.frameX, frameY: MACRO_CAM.frameY };
  return {
    subject: { center: [0, 0, -6], size: [30, 20, 14] }, analyticAnchors: true,
    shots: [
      { t0: 0, t1: SNAP[0], preset: 'custom', target: [0, 0, 0], from: hold, to: { ...hold }, fStop: 8, focus: 'target', drift: 0 },
      { t1: SNAP[1], preset: 'custom', target: [0, 0, 0], to: { dist: distForPx(46), azim: -8, elev: 4, frameX: fx(46), frameY: 840, drift: 0 }, ease: 'inOutSine', fStop: 8, focus: 'target', limits: { log: 1.6, ang: 45 } },
      { t1: d, preset: 'custom', target: [0, 0, 0], to: { dist: distForPx(47), azim: -8.3, elev: 4, frameX: fx(47), frameY: 840, drift: 0.15 }, fStop: 8, focus: 'target',
        whipOut: { dir: 'right', dur: 0.1, deg: 8 } },
    ],
  };
};
export const config = {
  ...LOOK('section', { look: { exposure: 1.02 } }), camera,
  physics: (ctx) => (ctx.state.st ? physicsConfig('section', [
    { name: 'dan_9mm', object: ctx.state.st.bullet.group, role: 'solid', support: 'none' },
    { name: 'tam_thep', object: ctx.state.st.section.group, role: 'solid', support: 'fixed' },
  ]) : []),
};

export async function setup(ctx) {
  const s = ctx.state;
  s.st = await createSectionStage(ctx, { shards: false, gauge: true });
  const g = s.st.gauge.at;
  s.gaugePt = new THREE.Vector3((g.x0 + g.x1) / 2, g.y, 0.3);
  s.ring = createForceRing(ctx, { at: s.gaugePt.toArray(), t0: GAUGE[0], radius: 3, rings: 1, color: 'key', distort: 0, normal: [0, 0, 1], width: 0.05 });
  ctx.scene.add(s.ring.object3D);
  s.stats = {};
  guardScene(ctx);
}
const tipAt = (T) => -3.5 + V0 * T;
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  const gk = Math.min(1, Math.max(0, (T - GAUGE[0]) / (GAUGE[1] - GAUGE[0])));
  s.st.set({ k: 0, tipX: tipAt(T), mushroom: 0, spin: 2 * Math.PI * LOOP_SPIN * T, gaugeK: 1 - (1 - gk) * (1 - gk), gaugeAlpha: T >= GAUGE[0] ? 1 : 0 });
  s.ring.update(T);
  s.stats = { T: +T.toFixed(3), tipX: +tipAt(T).toFixed(3), gap: +(0 - tipAt(T)).toFixed(3), gauge: +gk.toFixed(2) };
}
export function anchors(t, ctx) {
  const s = ctx.state, a = s.st.bullet.anchors();
  // plate_front: điểm trên mặt ngoài tấm, lùi sâu z −20 (khung ≈ x 715, y 640) → dây nhãn „Brustpanzer…" không cắt nhãn thước
  return { bullet_tip: a.bullet_tip, gauge: s.gaugePt.clone(), plate_front: new THREE.Vector3(SECTION.Rc - Math.sqrt(SECTION.Rc ** 2 - 36), 6, -20) };
}
void BEATS;
