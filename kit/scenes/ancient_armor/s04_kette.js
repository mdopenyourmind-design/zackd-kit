// s04_kette — S04 · BEATS.s04 – BEATS.s05 (6,51 – 8,56) · câu 3 nửa đầu · lead Opus. KE_HOACH 4/S04 + CONTRACT mục 4.10 (θ +30°, phía máy).
// GIÁ: manocanh mặc áo xích 4-trong-1 trên vải lanh. Máy đẩy 24 → 48 px/cm (đích trượt từ giữa ngực tới trung điểm đường chém).
// Kiếm vào từ trên-trái lúc schwerthiebe − 0,45, chạm xích đúng schwerthiebe ở (θ +30°, y +9), trượt 20 cm xuống-phải trong 0,40 s (trục lưỡi
// lệch 35° so với hướng trượt, mép lưỡi cách vải ≥ 0,4 cm), 3 cụm tia lửa × 12, sóng gợn trên xích lan từ điểm chạm đang trượt; không mắt nào đứt.
import * as THREE from 'three';
import { BEATS, LOOK, filmT, guardScene, distForPx, physicsConfig, shakeAt, sparksAt, ss, easeOut, D2R, createStandStage, createSword } from './common.js';
import { createTrail } from '../../fx/trails.js';

export const id = 'aa_kette';
export const duration = 2.05;
const HIT = BEATS.schwerthiebe, SLIDE = 0.40, IN = 0.45, OFF = 1.65;   // OFF: nổi trên mặt manocanh (vải 0,6 + xích 0,5 + nửa mắt)
const camera = (ctx) => {
  const t0 = ctx.params?.t0 ?? BEATS.s04, L = (x) => x - t0, d = ctx.entry?.dur ?? duration;
  return {
    subject: { center: [-2, -2, 0], size: [32, 50, 36] }, analyticAnchors: true,
    shots: [
      { t0: 0, t1: L(8.15), preset: 'custom', target: [-6, 1, 4], from: { dist: distForPx(24), azim: -30, elev: 8, frameX: 540, frameY: 880, drift: 0.15 },
        to: { target: 'slash_mid', dist: distForPx(48), azim: -22, elev: 4, frameX: 545, frameY: 810, drift: 0.15 }, ease: 'inOutSine', fStop: 8, focus: 'target',
        whipIn: { dir: 'right', dur: 0.1, deg: 8 } },
      { t1: d, preset: 'custom', target: 'slash_mid', to: { dist: distForPx(49), azim: -21.5, elev: 4, frameX: 545, frameY: 810, drift: 0.15 }, fStop: 8, focus: 'target',
        whipOut: { dir: 'right', dur: 0.1, deg: 8 } },
    ],
  };
};
export const config = {
  ...LOOK('mail', { look: { exposure: 1.2 } }), camera,
  physics: (ctx) => (ctx.state.sw ? physicsConfig('stand', [
    { name: 'kiem', object: ctx.state.sw.group, role: 'solid', support: 'none' },
    { name: 'ao_xich', object: ctx.state.st.mail.mesh, role: 'solid', support: 'fixed' },
  ], [{ a: 'kiem', b: 'ao_xich', type: 'allow_overlap', timeWindow: [0, 99] }]) : []),
};

export async function setup(ctx) {
  const s = ctx.state;
  s.st = await createStandStage(ctx, { era: null, mail: true, footprint: false });
  const b = s.st.bust;
  s.P0 = b.surface(30, 9, OFF); s.P1 = b.surface(72, -6, OFF);
  s.n0 = b.normal(30, 9); s.mid = b.surface(51, 1.5, OFF);
  s.d = s.P1.clone().sub(s.P0).normalize();
  s.sw = await createSword(ctx); ctx.scene.add(s.sw.group);
  s.trail = createTrail(ctx, { path: (T) => tipPos(s, T), length: 0.12, width: 1.4, color: '#EEF3F7', head: '#FFFFFF', alpha: 0.35, minSpeed: 30, fullSpeed: 90, t0: HIT - IN });
  ctx.scene.add(s.trail.object3D);
  s.sparks = [0, 0.13, 0.27].map((dt, i) => { const u = dt / SLIDE, c = s.P0.clone().lerp(s.P1, u); const n = b.normal(30 + 42 * u, 9 - 15 * u);
    const sp = sparksAt(ctx, { at: c.toArray(), dir: n.clone().addScaledVector(s.d, -0.6).normalize().toArray(), t0: HIT + dt, count: 12, cone: 55, speed: [60, 160], width: [0.05, 0.11], g: 300, seed: 400 + i });
    ctx.scene.add(sp.object3D); return sp; });
  s.st.mail.setWave({ path: [s.P0.clone(), s.P1.clone()], t0: HIT, t1: HIT + SLIDE, amp: 0.35, speed: 60, decay: 0.25, freq: 7 });
  s.stats = {};
  guardScene(ctx);
}
// điểm chạm trên mép lưỡi (thế giới) theo giờ phim: vào → trượt → rời ra phía dưới-phải
function contact(s, T) {
  if (T < HIT) { const a = HIT - T; return s.P0.clone().addScaledVector(s.d, -60 * a).addScaledVector(s.n0, 90 * a); }
  if (T <= HIT + SLIDE) { const u = (T - HIT) / SLIDE; return s.P0.clone().lerp(s.P1, u); }
  const a = T - HIT - SLIDE; return s.P1.clone().addScaledVector(s.d, 60 * a).addScaledVector(s.n0, 40 * a * a * 3);
}
const _M = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
function placeSword(s, T) {
  const c = contact(s, T);
  // trục lưỡi (local +y) lệch 35° so với hướng trượt, mép lưỡi (local −x) chĩa vào mặt xích, mặt lưỡi ⟂ local z
  const n = s.n0;
  const dt = s.d.clone().addScaledVector(n, -s.d.dot(n)).normalize(), side = new THREE.Vector3().crossVectors(n, dt).normalize();
  _y.copy(dt).multiplyScalar(Math.cos(35 * D2R)).addScaledVector(side, Math.sin(35 * D2R)).normalize();   // mũi kiếm về dưới-phải, chuôi ở trên-trái (ngoài khung)
  _x.copy(n); _z.crossVectors(_x, _y).normalize(); _x.crossVectors(_y, _z).normalize();
  { const r = 28 * D2R, c = Math.cos(r), sn = Math.sin(r), x2 = _x.clone().multiplyScalar(c).addScaledVector(_z, sn); _z.multiplyScalar(c).addScaledVector(_x, -sn); _x.copy(x2); }   // lăn 28° quanh trục lưỡi: thấy một phần mặt lưỡi (không chỉ một vạch)
  _M.makeBasis(_x, _y, _z);
  s.sw.group.quaternion.setFromRotationMatrix(_M);
  // điểm tiếp xúc = mép lưỡi (local x = −hw) ở 55 cm dọc lưỡi; nhấc 0,15 cm khỏi đỉnh mắt xích
  const off = new THREE.Vector3(-1.45, 55, 0).applyQuaternion(s.sw.group.quaternion);
  s.sw.group.position.copy(c).sub(off).addScaledVector(n, 0.15);
}
function tipPos(s, T) { placeSword(s, T); return s.sw.group.localToWorld(new THREE.Vector3(0, 82, 0)); }
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  placeSword(s, T);
  s.sw.group.visible = T >= HIT - IN && T <= HIT + SLIDE + 0.32;
  s.st.mail.update(T);
  const a = T - HIT; s.st.bust.setSway(a > 0 ? 1.2 * Math.sin(2 * Math.PI * 1.8 * a) * Math.exp(-a / 0.4) * ss(0, 0.05, a) : 0, 'z');
  s.trail.update(T); s.sparks.forEach((x) => x.update(T));
  shakeAt(ctx.camera, T, [{ t0: HIT, amp: 0.2, seed: 4 }]);
  s.stats = { T: +T.toFixed(3) };
}
export function anchors(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), out = { slash_mid: s.mid.clone(), chest: new THREE.Vector3(-6, 1, 4) };
  if (T >= HIT && T <= HIT + SLIDE) out.contact = contact(s, T);
  return out;
}
void easeOut; void OFF;
