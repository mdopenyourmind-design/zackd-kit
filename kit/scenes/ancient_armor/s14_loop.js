// s14_loop — S14a (BEATS.s14 → BEATS.alles + 0,03 = 2,44 s, GIÁ) · câu 10 nửa đầu „alte Schmiedekunst, moderne Ballistik" · Sonnet. KE_HOACH 4/S14 + CONTRACT mục 4.9.
// Đúng dàn cảnh S02: giáp blank15 NGUYÊN VẸN (không lõm), đạn ×4 treo bên trái trôi 2 cm về phía giáp trong cả shot (1 cm/s), xoay 0,5 vòng/s.
// Máy: push_macro 14,5 → 19 px/cm, azim −38 → −30, elev 6, đích trượt từ tâm giáp tới trung điểm đạn–hit (frameX 620 → 520, frameY 840) suốt shot (liền vào dissolve 0,25 s sang S14b ở alles − 0,22).
// BEATS.gegen: vòng nhấn vàng R 5,5 cm quanh đạn (hướng nhìn); vệt softbox quét ngực giáp do chính cú đẩy máy (env xoay theo máy). Không nhãn, không vệt lực. Neo: hit.
import * as THREE from 'three';
import { BEATS, LOOK, STAND_CAM, CUIRASS, D2R, cuirassPoint, camPose, camProject, camUnproject, filmT, loadFacts, guardScene, createStandStage, createBullet } from './common.js';
import { createForceRing } from '../../fx/forcefield.js';

export const id = 'aa_loop_a';
export const duration = 2.44;

const HIT0 = cuirassPoint(CUIRASS.hitTheta, CUIRASS.y0 + (CUIRASS.y1 - CUIRASS.y0) * CUIRASS.hitV, 'blank15');
const HOVER = 1.0, LEN = 6.2;                                          // cm/s, dài đạn ×4 (cm)
// mũi đạn treo ở STAND_CAM (khung ≈ (300, 810)) và hướng chĩa vào hit — cùng toán với stage.standBullet(STAND_CAM)
const TIP0 = camUnproject(STAND_CAM, 300, 810, camProject(STAND_CAM, HIT0)[2]);
const DIR = HIT0.clone().sub(TIP0).normalize();
const tipAt = (T) => TIP0.clone().addScaledVector(DIR, HOVER * (T - BEATS.s14 - 1.0));   // 2 cm: −1 cm lúc đầu → +1 cm ≈ lúc dissolve
const midAt = (T) => tipAt(T).addScaledVector(DIR, -LEN / 2).add(HIT0).multiplyScalar(0.5);

const camera = (ctx) => {
  const d = ctx.entry?.dur ?? duration, mid = midAt(BEATS.s14 + d);
  const a = camPose(STAND_CAM, { px: 14.5, azim: -38, elev: 6 }), b = camPose(STAND_CAM, { px: 19, azim: -30, elev: 6, frameX: 520, frameY: 840 });
  return { subject: { center: STAND_CAM.target, size: [30, 42, 38] }, shots: [
    { preset: 'custom', t0: 0, t1: d, target: STAND_CAM.target, from: a, to: { ...b, target: mid.toArray() }, ease: 'inOutSine', fStop: STAND_CAM.fStop, focus: 'target', drift: 0.1, limits: { log: 0.8, ang: 30 } },
  ] };
};
export const config = {
  ...LOOK('stand'), camera,
  physics: (ctx) => ctx.state.st?.physics([{ name: 'dan_x4', object: ctx.state.bullet.group, role: 'solid', support: 'none' }]),
};

export async function setup(ctx) {
  const s = ctx.state; await loadFacts(ctx);
  s.st = await createStandStage(ctx, { era: 'blank15', footprint: false });
  s.bullet = await createBullet(ctx, { scale: 4, origin: 'tip', unit: 'cm', name: 'dan_x4' }); ctx.scene.add(s.bullet.group);
  s.bullet.setDir(DIR);
  const ay = STAND_CAM.azim * D2R, el = STAND_CAM.elev * D2R;
  const axis = new THREE.Vector3(Math.sin(ay) * Math.cos(el), Math.sin(el), Math.cos(ay) * Math.cos(el)).normalize();   // ≈ hướng nhìn: vòng nhấn đối diện máy
  const c = tipAt(BEATS.gegen).addScaledVector(DIR, -LEN / 2);
  s.ring = createForceRing(ctx, { at: c.toArray(), t0: BEATS.gegen, radius: 5.5, speed: 40, rings: 1, color: '#FDE047', core: '#FFF6C2', intensity: 5, distort: 0, normal: axis.toArray(), width: 0.12 });
  ctx.scene.add(s.ring.object3D);
  s.stats = {};
  guardScene(ctx);
}
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  s.bullet.group.position.copy(tipAt(T));
  s.bullet.setSpin(2 * Math.PI * 0.5 * (T - BEATS.s14));
  s.ring.update(T);
  s.stats = { T: +T.toFixed(3), tip: tipAt(T).toArray().map((x) => +x.toFixed(2)), dent: +s.st.cuirass.dentDepthAt(s.st.cuirass.hit).toFixed(3) };
}
export function anchors(t, ctx) { return ctx.state.st.anchors(); }
