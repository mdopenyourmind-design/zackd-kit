// s13_kette2 — S13 · BEATS.s13 – BEATS.s14 (32,32 – 34,15) · câu 9 · lead Opus. KE_HOACH 4/S13 + CONTRACT.
// Miếng xích treo (swatch 30 × 38 cm, mép trên ngoài khung) ở 64 px/cm; đạn 9 mm ×1 bay 55 cm/s (phim) vào từ trái, xuyên ở kettenhemd + 0,35,
// 12 mắt hở bay ra theo +x, vành mắt bị đẩy lệch, gợn sóng, 16 tia lửa MẶT TRƯỚC, rung 0,25°, miếng xích ngả ra sau 5° rồi về (1,5 Hz).
// Đạn ra phía sau-phải 35 cm/s, rời khung trước keine + 0,4. Nhãn „Simulation" (F13) do project.json bám neo `hole`. Ra: dip xanh (transition S14a).
import * as THREE from 'three';
import { BEATS, LOOK, filmT, guardScene, distForPx, physicsConfig, shakeAt, sparksAt, createMail, createBullet } from './common.js';
import { createTrail } from '../../fx/trails.js';

export const id = 'aa_kette2';
export const duration = 1.83;
const HIT = BEATS.kettenhemd + 0.35, V_IN = 55, V_OUT = 35;
const camera = (ctx) => {
  const t0 = ctx.params?.t0 ?? BEATS.s13, L = (x) => x - t0, d = ctx.entry?.dur ?? duration;
  const a = { dist: distForPx(60), azim: -48, elev: 4, frameX: 600, frameY: 820, drift: 0.12 };
  return {
    subject: { center: [0, 0, 0], size: [2, 38, 30] }, analyticAnchors: true,
    shots: [
      { t0: 0, t1: L(BEATS.kettenhemd + 0.30), preset: 'custom', target: [0, 0, 0], from: a, to: { ...a, dist: distForPx(61) }, fStop: 8, focus: 'target', whipIn: { dir: 'right', dur: 0.1, deg: 8 } },
      { t1: L(BEATS.kettenhemd + 0.62), preset: 'custom', target: [0, 0, 0], to: { ...a, dist: distForPx(67), azim: -44.5 }, ease: 'inOutSine', fStop: 8, focus: 'target', limits: { log: 1.2, ang: 30 } },
      { t1: d, preset: 'custom', target: [0, 0, 0], to: { ...a, dist: distForPx(68), azim: -44 }, fStop: 8, focus: 'target' },
    ],
  };
};
export const config = {
  ...LOOK('mail', { look: { exposure: 1.2 } }), camera,
  physics: (ctx) => (ctx.state.b ? physicsConfig('stand', [
    { name: 'dan_9mm', object: ctx.state.b.group, role: 'solid', support: 'none' },
    { name: 'mieng_xich', object: ctx.state.mail.mesh, role: 'solid', support: 'fixed' },
  ], [{ a: 'dan_9mm', b: 'mieng_xich', type: 'allow_overlap', timeWindow: [0, 99] }]) : []),
};
const bx = (T) => (T < HIT ? V_IN * (T - HIT) : V_OUT * (T - HIT));

export async function setup(ctx) {
  const s = ctx.state;
  s.mail = await createMail(ctx, { shape: 'swatch' }); ctx.scene.add(s.mail.group);
  s.mail.setHole({ center: [0, 0, 0], t0: HIT, dir: [1, 0, 0] });
  s.mail.setWave({ center: [0, 0, 0], t0: HIT, amp: 0.5, speed: 60, decay: 0.25, freq: 7 });
  s.b = await createBullet(ctx, { scale: 1, origin: 'center', unit: 'cm', name: 'dan_9mm' }); ctx.scene.add(s.b.group);
  s.trail = createTrail(ctx, { path: (T) => [bx(T), 0, 0], length: 0.10, width: 0.4, color: '#FFD2A1', head: '#FFF1DE', alpha: 0.45, minSpeed: 10, fullSpeed: 40 });
  ctx.scene.add(s.trail.object3D);
  s.sparks = sparksAt(ctx, { at: [-0.3, 0, 0], dir: [-1, 0, 0.2], t0: HIT, count: 16, cone: 70, speed: [40, 120], width: [0.04, 0.09], g: 200, seed: 1301 });
  ctx.scene.add(s.sparks.object3D);
  s.stats = {};
  guardScene(ctx);
}
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  s.b.group.position.set(bx(T), 0, 0); s.b.setSpin(2 * Math.PI * 2.2 * T);
  s.b.group.visible = bx(T) > -40 && bx(T) < 40;
  s.mail.update(T);
  const a = T - HIT; s.mail.setSwing(a > 0 ? 5 * Math.sin(2 * Math.PI * 1.5 * a) * Math.exp(-a / 0.6) * Math.min(1, a / 0.05) : 0);
  s.trail.update(T); s.sparks.update(T);
  shakeAt(ctx.camera, T, [{ t0: HIT, amp: 0.25, seed: 13 }]);
  s.stats = { T: +T.toFixed(3), bx: +bx(T).toFixed(2) };
}
export function anchors(t, ctx) {
  const T = filmT(ctx, t), out = { hole: new THREE.Vector3(0, 0, 0) };
  if (Math.abs(bx(T)) < 6) out.bullet = new THREE.Vector3(bx(T), 0, 0);
  return out;
}
