// s07_beschuss — S07 (BEATS.s07 – s08, 13,76 – 16,78) + S08 (s08 – s09, 16,78 – 18,88) · câu 5 · lead Opus. KE_HOACH 4/S07, 4/S08 + CONTRACT.
// GIÁ, giáp SẪM dày (spaet16). S07: orbit chậm, nòng cổ trượt vào từ trái (14,3–14,9), phát bắn ở beschuss − 0,35 (chớp 2 khung + 14 tia lửa + khói),
// bi chì ×3 bay thẳng tới `hit`, tới đúng `delle`; máy bám bi (pha với hit, hội tụ về hit trước ranh S08 để liền máy).
// S08: push vào vết lõm; delle: bi bẹp (0,10 s), lõm 0,55/2,4 (0,12 s), bụi xám, 2 vòng info, rung 0,3°, manocanh lắc 1,5° — KHÔNG tia lửa;
// keinLoch: đĩa chì trượt rồi rơi (trọng lực), để lại vệt chì vành khăn; bestanden: vòng vàng quanh vết lõm (+ nhãn của project.json).
import * as THREE from 'three';
import { BEATS, LOOK, STAND_SUBJECT, filmT, guardScene, distForPx, camUnproject, camProject, physicsConfig, shakeAt, ss, easeOut, D2R,
  createStandStage, createOldBarrel, createLeadBall, createMuzzleBlast, cuirassPoint, cuirassNormal } from './common.js';
import { createForceRing } from '../../fx/forcefield.js';
import { createParticles } from '../../fx/particles.js';
import { createTrail } from '../../fx/trails.js';

export const id = 'aa_beschuss';
export const duration = 3.0;
const SHOT = BEATS.beschuss - 0.35, IMP = BEATS.delle, DROP = BEATS.keinLoch;
const CAM15 = { target: [-2, -4, 0], dist: distForPx(15.9), azim: -28, elev: 6, frameX: 640, frameY: 840 };
const camera = (ctx) => {
  const t0 = ctx.params?.t0 ?? BEATS.s07, L = (x) => x - t0, d = ctx.entry?.dur ?? duration;
  if (t0 < BEATS.s08 - 1e-3) return {
    subject: { ...STAND_SUBJECT }, analyticAnchors: true,
    shots: [
      { t0: 0, t1: L(15.6), preset: 'custom', target: [-2, -4, 0], from: { dist: distForPx(15.4), azim: -42, elev: 8, frameX: 640, frameY: 840, drift: 0.15 },
        to: { dist: distForPx(15.9), azim: -28, elev: 6, frameX: 640, frameY: 840, drift: 0.15 }, ease: 'inOutSine', fStop: 11, focus: 'target' },
      { t1: d, preset: 'custom', target: [-2, -4, 0], to: { target: 'follow', dist: distForPx(28), azim: -24, elev: 6, frameX: 640, frameY: 840, drift: 0.1 }, ease: 'inOutSine', fStop: 11, focus: 'target' },
    ],
  };
  const H = ctx.state?.hit ? ctx.state.hit.toArray() : 'hit';   // điểm cố định (manocanh lắc không kéo máy theo)
  return {
    subject: { ...STAND_SUBJECT }, analyticAnchors: true,
    shots: [
      { t0: 0, t1: L(17.6), preset: 'custom', target: H, from: { dist: distForPx(28), azim: -24, elev: 6, frameX: 640, frameY: 840, drift: 0.1 },
        to: { dist: distForPx(44), azim: -30, elev: 9, frameX: 540, frameY: 800, drift: 0.12 }, ease: 'inOutSine', fStop: 11, focus: 'target' },
      { t1: d, preset: 'custom', target: H, to: { dist: distForPx(45), azim: -30.5, elev: 9, frameX: 540, frameY: 800, drift: 0.15 }, fStop: 11, focus: 'target', whipOut: { dir: 'right', dur: 0.1, deg: 8 } },
    ],
  };
};
export const config = {
  ...LOOK('dark', { look: { exposure: 1.2 } }), camera,
  physics: (ctx) => (ctx.state.ball ? physicsConfig('stand', [
    { name: 'bi_chi', object: ctx.state.ball.group, role: 'solid', support: 'none' },
    { name: 'giap', object: ctx.state.st.cuirass.outer, role: 'solid', support: 'fixed' },
  ], [{ a: 'bi_chi', b: 'giap', type: 'allow_overlap', timeWindow: [IMP - (ctx.params?.t0 ?? 0) - 0.05, DROP - (ctx.params?.t0 ?? 0) + 0.3] }]) : []),
};

export async function setup(ctx) {
  const s = ctx.state;
  s.st = await createStandStage(ctx, { era: 'spaet16', footprint: false });
  const cu = s.st.cuirass;
  s.hit = cu.hit.clone(); s.n = cu.hitN.clone();
  const dHit = camProject(CAM15, s.hit)[2];
  s.muz = camUnproject(CAM15, 190, 800, dHit);
  s.dir = s.hit.clone().sub(s.muz).normalize();
  s.q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), s.dir);
  s.bar = await createOldBarrel(ctx); ctx.scene.add(s.bar.group); s.bar.group.quaternion.copy(s.q);
  s.ball = await createLeadBall(ctx); ctx.scene.add(s.ball.group);
  s.qImp = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), s.n.clone().negate());   // đĩa bẹt áp mặt giáp
  s.impPt = s.hit.clone().addScaledVector(s.n, s.ball.radius);
  s.blast = createMuzzleBlast(ctx, { at: s.muz.toArray(), dir: s.dir.toArray(), t0: SHOT, unit: 'cm', seed: 71 }); ctx.scene.add(s.blast.object3D);
  s.trail = createTrail(ctx, { path: (T) => ballPos(s, T), length: 0.12, width: 0.9, color: '#B9BEC4', head: '#DDE2E7', alpha: 0.3, minSpeed: 6, fullSpeed: 20, t0: SHOT + 0.02, t1: IMP });
  ctx.scene.add(s.trail.object3D);
  s.ring = createForceRing(ctx, { at: s.hit.toArray(), normal: s.n.toArray(), t0: IMP, radius: 8, rings: 2, color: 'info', distort: 0, width: 0.25 }); ctx.scene.add(s.ring.object3D);
  s.ringOk = createForceRing(ctx, { at: s.hit.toArray(), normal: s.n.toArray(), t0: BEATS.bestanden, radius: 6, rings: 1, color: 'key', distort: 0, width: 0.25 }); ctx.scene.add(s.ringOk.object3D);
  s.dust = createParticles(ctx, { mode: 'burst', shape: 'dust', at: s.impPt.toArray(), dir: s.n.toArray(), cone: 70, t0: IMP, emit: 0.04, count: 20, color: '#D8DCE0',
    speed: [6, 18], drag: 2.4, life: [0.5, 0.9], size: [0.25, 0.7], grow: 1.6, g: 0, spin: [0.3, 1], seed: 72, material: { opacity: 0.4 } });
  ctx.scene.add(s.dust.object3D);
  const top = cuirassPoint(6, 11.2, 'spaet16'); s.armorTop = top.addScaledVector(cuirassNormal(6, 11.2, 'spaet16'), 0.6);
  s.stats = {};
  guardScene(ctx);
}
// vị trí tâm bi (cm, thế giới) theo giờ phim
function ballPos(s, T) {
  if (T < SHOT) return s.muz.clone().addScaledVector(s.dir, -3);
  if (T <= IMP) { const u = (T - SHOT) / (IMP - SHOT); return s.muz.clone().lerp(s.impPt, u); }
  const sp = ss(IMP, IMP + 0.10, T), dk = ss(IMP, IMP + 0.12, T) * 0.55;
  const p = s.hit.clone().addScaledVector(s.n, s.ball.radius + (0.45 - s.ball.radius) * sp - dk);
  if (T > DROP) { const a = T - DROP, slide = Math.min(a, 0.15); p.y -= 1.0 * easeOut(slide / 0.15) + (a > 0.15 ? 0.5 * 981 * (a - 0.15) ** 2 : 0); p.addScaledVector(s.n, 0.8 * Math.min(1, a / 0.15)); }
  return p;
}
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  // nòng: trượt vào 14,3 → 14,9 (ease-out), giật lùi 1,5 cm lúc bắn
  const slide = easeOut((T - 14.3) / 0.6, 3), recoil = 1.5 * ss(SHOT, SHOT + 0.05, T) * (1 - 0.6 * ss(SHOT + 0.2, SHOT + 0.8, T));
  s.bar.group.position.copy(s.muz).addScaledVector(s.dir, -40 * (1 - slide) - recoil);
  // bi + bẹp
  const sp = ss(IMP, IMP + 0.10, T);
  s.ball.setSplat(sp);
  s.ball.group.position.copy(ballPos(s, T));
  s.ball.group.quaternion.copy(s.q).slerp(s.qImp, ss(IMP - 0.12, IMP, T));   // xoay dần trước chạm (không nhảy góc)
  s.ball.group.visible = T >= SHOT && T < DROP + 0.6;
  // vết lõm + vệt chì
  s.st.cuirass.setDent(1, { depth: 0.55, sigma: 2.4, k: ss(IMP, IMP + 0.12, T) });
  s.st.cuirass.setSmear(ss(DROP + 0.02, DROP + 0.2, T));
  // manocanh lắc 1,5° (2 Hz, tắt dần)
  const a = T - IMP; s.st.bust.setSway(a > 0 ? 1.5 * Math.sin(2 * Math.PI * 2 * a) * Math.exp(-a / 0.35) * ss(0, 0.04, a) : 0, 'z');
  s.blast.update(T); s.trail.update(T); s.ring.update(T); s.ringOk.update(T); s.dust.update(T);
  shakeAt(ctx.camera, T, [{ t0: IMP, amp: 0.3, seed: 8 }]);
  s.stats = { T: +T.toFixed(3), splat: +sp.toFixed(2), dent: +s.st.cuirass.dentDepthAt(s.hit).toFixed(3) };
}
export function anchors(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  const out = { hit: s.st.cuirass.anchors().hit, armor_top: s.armorTop.clone() };
  // đích máy bám ở S07: pha bi với hit, hội tụ về hit trước ranh S08 (liền máy)
  const w = 0.5 + 0.5 * ss(16.35, BEATS.s08 - 0.02, T);
  out.follow = (T < SHOT ? s.muz.clone() : ballPos(s, Math.min(T, IMP))).lerp(s.hit, w);
  return out;
}
void D2R;
