// s02_frage — S02 `frage` (BEATS.s02–s03, 2,11 s) + S03 `denkfehler` (BEATS.s03–s04, 3,17 s) · câu 1 nửa sau + câu 2 · Sonnet. KE_HOACH 4/S02, S03 + CONTRACT mục 2 (giọng thật).
// GIÁ, giáp blank15 trên manocanh, STAND_CAM. Đạn ×4 (6,2 cm) treo bên trái, trôi 1 cm/s về phía giáp, xoay 0,5 vòng/s.
// S02: whipIn phải; orbit_small azim −44 → −32, elev 8 → 6, 15,2 → 15,9 px/cm tới ĐÚNG STAND_CAM ở cuối shot; vòng nhấn vàng bán kính 4 cm quanh đạn tại BEATS.kugel.
// S03: giữ STAND_CAM; đạn lao vào `hit` trong 0,12 s (ja − 0,12 → ja), `impact` tại ja (36 tia lửa nón 70°, chớp 2 khung, 1 vòng key R 6 cm, rung 0,25°),
//   nảy lên-trái parabol tới ≈ (−26; +20) cm so với hit lúc ja + 0,26 rồi ĐỨNG, lộn 3 vòng/s; manocanh lắc 1°. τ: thuận tới ja + 0,26, đứng tới genau − 0,35,
//   NGƯỢC (inOutSine) về τ = ja − 0,12 lúc denkfehler (đạn treo lại, không bắn lại: sau đó chỉ trôi chậm 0,5 cm/s). Máy 4,60 → 5,75 hook_snap ngược 15,9 → 14,3 px/cm, azim −32 → −28; whipOut phải cuối shot.
// Neo: hit (+ hit_n). Nhãn „Annahme: prallt ab", tiêu đề ~Denkfehler~ và phụ đề do project.json. Tài sản chỉ từ common.js (+ fx của kit: impact, forcefield).
import * as THREE from 'three';
import { BEATS, LOOK, STAND_CAM, D2R, camPose, filmT, warp, shakeAt, loadFacts, guardScene, createStandStage, createBullet } from './common.js';
import { createImpact } from '../../fx/impact.js';
import { createForceRing } from '../../fx/forcefield.js';

export const id = 'aa_frage';
export const duration = 2.11;

const TL = BEATS.ja - 0.12;                         // đạn rời chỗ treo
const T_BOUNCE = BEATS.ja + 0.26;                   // nảy tới điểm cao nhất rồi đứng
const T_REW0 = BEATS.genau - 0.35, T_REW1 = BEATS.denkfehler;
const HOVER = 1.0, HOVER2 = 0.5;                    // cm/s: trôi treo (S02 + đầu S03) / sau khi tua
const APEX = [-26, 20, 0];                          // tâm đạn ở điểm cao nhất, so với hit (cm)
const TUMBLE = 2 * Math.PI * 3 * 0.26;              // góc lộn tổng (3 vòng/s trong 0,26 s, giảm tốc về 0 ở điểm cao nhất)
const tauOf = warp([[BEATS.s03, BEATS.s03], [T_BOUNCE, T_BOUNCE], [T_REW0, T_BOUNCE], [T_REW1, TL, 'sine'], [T_REW1 + 1, TL]]);

const camera = (ctx) => {
  const t0 = ctx.params?.t0 ?? BEATS.s02, d = ctx.entry?.dur ?? duration;
  const hold = (c = {}) => camPose(STAND_CAM, c);
  const base = { preset: 'custom', target: STAND_CAM.target, fStop: STAND_CAM.fStop, focus: 'target' };
  if (t0 < BEATS.s03 - 1e-6) {
    return { subject: { center: STAND_CAM.target, size: [30, 42, 38] },
      shots: [{ ...base, t0: 0, t1: d, from: hold({ px: 15.2, azim: -44, elev: 8 }), to: hold(), ease: 'inOutSine', drift: 0.1, whipIn: { dir: 'right', dur: 0.1, deg: 8 } }] };
  }
  const a = T_REW0 - t0, b = T_REW1 - t0;
  return { subject: { center: STAND_CAM.target, size: [30, 42, 38] },
    shots: [
      { ...base, t0: 0, t1: a, from: hold(), to: hold(), drift: 0.1 },
      { ...base, t1: b, to: hold({ px: 14.3, azim: -28 }), ease: 'inOutSine', drift: 0.1 },
      { ...base, t1: d, to: hold({ px: 14.3, azim: -28 }), drift: 0.1, whipOut: { dir: 'right', dur: 0.1, deg: 8 } },
    ] };
};
export const config = {
  ...LOOK('stand'), camera,
  physics: (ctx) => ctx.state.st?.physics([{ name: 'dan_x4', object: ctx.state.bullet.group, role: 'solid', support: 'none' }],
    [{ a: 'dan_x4', b: 'giap', type: 'allow_overlap', timeWindow: [0, 99], maxDepth: 3 }]),
};

export async function setup(ctx) {
  const s = ctx.state; await loadFacts(ctx);
  const st = s.st = await createStandStage(ctx, { era: 'blank15', footprint: false });
  const b = s.bullet = await createBullet(ctx, { scale: 4, origin: 'tip', unit: 'cm', name: 'dan_x4' }); ctx.scene.add(b.group);
  s.len = b.length();                                                    // 6,2 cm
  const sb = st.standBullet(STAND_CAM), an = st.anchors();
  s.hit = an.hit.clone(); s.n = an.hit_n.clone().sub(an.hit).normalize();
  s.dir = sb.dir.clone(); s.tip0 = sb.tip.clone();
  s.L0 = s.tip0.clone().addScaledVector(s.dir, HOVER * (TL - BEATS.s03));   // mũi lúc rời chỗ treo (trôi HOVER cm/s, gốc = sb.tip tại s03)
  s.C = s.hit.clone().addScaledVector(s.n, 0.1);                         // mũi chạm (hở 1 mm trước mặt giáp)
  s.cen = (tip, dir) => tip.clone().addScaledVector(dir, -s.len / 2);
  const ay = STAND_CAM.azim * D2R, el = STAND_CAM.elev * D2R;
  s.axis = new THREE.Vector3(Math.sin(ay) * Math.cos(el), Math.sin(el), Math.cos(ay) * Math.cos(el)).normalize();   // trục nhìn: lộn trong mặt phẳng khung
  s.qDir = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), s.dir);
  s.apex = s.hit.clone().add(new THREE.Vector3(...APEX));
  // quỹ đạo tâm đạn theo giờ phim THỰC T (trail cần hàm của giờ thực, kể cả lúc tua ngược)
  s.state = (T) => {
    const tau = tauOf(T);
    let c, psi = 0, spin;
    const hov = (tt) => s.L0.clone().addScaledVector(s.dir, -HOVER * (TL - tt));
    if (T >= T_REW1) { c = s.cen(s.L0.clone().addScaledVector(s.dir, HOVER2 * (T - T_REW1)), s.dir); spin = 2 * Math.PI * 0.5 * ((TL - BEATS.s02) + (T - T_REW1)); }
    else if (tau <= TL) { c = s.cen(hov(T), s.dir); spin = 2 * Math.PI * 0.5 * (T - BEATS.s02); }
    else {
      const e = tau - TL, spin0 = 2 * Math.PI * 0.5 * (TL - BEATS.s02);
      if (e <= 0.12) c = s.cen(s.L0.clone().lerp(s.C, e / 0.12), s.dir);
      else { const u = Math.min(1, (e - 0.12) / 0.26), k = u * (2 - u), start = s.cen(s.C, s.dir);
        c = start.clone().lerp(s.apex, k); c.y += 4 * 3 * k * (1 - k); psi = TUMBLE * k; }
      spin = spin0 + 2 * Math.PI * 2 * Math.min(e, 0.38);
    }
    return { c, psi, spin, tau };
  };
  s.trail = b.makeTrail(ctx, (T) => s.state(T).c.toArray(), { pxPerUnit: STAND_CAM.px, length: 0.10, alpha: 0.5 }); ctx.scene.add(s.trail.object3D);
  s.ring0 = createForceRing(ctx, { at: s.cen(s.L0.clone().addScaledVector(s.dir, HOVER * (BEATS.kugel - TL)), s.dir).toArray(), t0: BEATS.kugel, radius: 5.5, speed: 40, rings: 1, color: '#FDE047', core: '#FFF6C2', intensity: 5, distort: 0, normal: s.axis.toArray(), width: 0.12 });
  ctx.scene.add(s.ring0.object3D);
  s.imp = createImpact(ctx, { at: s.hit.toArray(), normal: s.n.toArray(), t0: BEATS.ja, seed: 31, scale: 6,
    ring: { radius: 6, rings: 1, color: 'key', distort: 0, speed: 60, width: 0.14 },
    sparks: { count: 36, cone: 70, speed: [60, 160], width: [0.08, 0.16], life: [0.12, 0.35] },
    dust: false, debris: false, flash: { color: '#FFE9A8', frames: 2, reach: 8, size: 3 }, shake: false });
  ctx.scene.add(s.imp.object3D);
  s.stats = {};
  guardScene(ctx);
}

export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), o = s.state(T), tau = o.tau;
  const q = new THREE.Quaternion().setFromAxisAngle(s.axis, o.psi).multiply(s.qDir);   // lộn quanh trục nhìn
  const dirNow = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  s.bullet.group.quaternion.copy(q);
  s.bullet.group.position.copy(o.c).addScaledVector(dirNow, s.len / 2);
  s.bullet.setSpin(o.spin);
  // manocanh lắc 1° (hàm của τ): đẩy đỉnh về +x
  const dt = tau - BEATS.ja;
  s.st.bust.setSway(dt > 0 ? -1.0 * Math.sin(2 * Math.PI * 2.5 * dt) * Math.exp(-dt / 0.35) * Math.min(1, dt / 0.05) : 0);
  s.ring0.update(T); s.imp.update(tau);
  shakeAt(ctx.camera, tau, [{ t0: BEATS.ja, amp: 0.25 }]);
  s.stats = { T: +T.toFixed(3), tau: +tau.toFixed(3), center: o.c.toArray().map((x) => +x.toFixed(2)) };
}
export function anchors(t, ctx) { return ctx.state.st.anchors(); }
