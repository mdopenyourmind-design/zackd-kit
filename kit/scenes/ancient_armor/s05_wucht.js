// s05_wucht — S05 `platte` (BEATS.s05–s06, 2,49 s) + S06 `punkt` (BEATS.s06–s07, 2,71 s) · câu 3 nửa sau + câu 4 · Sonnet. KE_HOACH 4/S05, S06 + CONTRACT (giọng thật).
// GIÁ, giáp blank15 (nguyên vẹn tới BEATS.punkt). Mọi vật là hàm thuần của giờ phim T; hai shot dùng chung bộ hàm nên liền mạch qua ranh S05/S06.
// S05: whipIn phải; máy azim −44 → −36, elev 6, 22 → 23 px/cm (kế hoạch 20: ở 20 px/cm vệt R 13 chỉ rộng ≈ 390 px vì mặt cong co ngắn → tiêu chí „≥ 480 px" cần ≥ 22–23);
//   búa vào theo cung từ trái (stumpfe − 0,40), mặt phẳng chạm `hit` tại stumpfe; vệt lực R 1,75 → 13,0 (xanh, ease-out 0,9 s, đủ cỡ ≈ flaeche); mũi tên lực info 9 cm;
//   3 vòng info R 13 cm trên mặt cầu bám giáp (tắt < 0,6 s); manocanh lắc 1,5° (2 Hz, tắt 0,8 s); búa bật lùi 12 cm (0,7 s), rồi lùi thêm 14 cm.
// S06: búa xoay 180° quanh trục cán (s06 → +0,7) → mỏ nhọn hướng giáp; vệt lực R 13 → 0,6 và mix 0 → 1 (xanh → đỏ, ease-in) từ doch tới punkt − 0,10;
//   búa vung từ punkt − 0,30; mỏ chạm hit tại punkt: 14 tia lửa + vòng đỏ R 3 cm + rung 0,3°; setDent(0, { depth 1,0, σ 1,5, pit 0,4 / 0,35 }) 0 → 1 (ease-out) punkt → gibt + 0,10,
//   mỏ đi theo đáy vết lõm (≤ 1,3 cm); gibt + 0,22 → +0,52 mỏ rút ra, vệt lực mờ về 0. Máy giữ tới punkt − 0,35 rồi push_macro 23 → 44 px/cm, đích = hit (540, 800), azim −36 → −28, elev 6 → 10.
// Neo: hit, hit_n. Tài sản chỉ từ common.js (+ fx kit: impact, arrows).
import * as THREE from 'three';
import { BEATS, LOOK, STAND_CAM, CUIRASS, cuirassPoint, camPose, filmT, shakeAt, loadFacts, guardScene, createStandStage, createHammer, easeOut, easeIn, sm, lerp } from './common.js';
import { createImpact } from '../../fx/impact.js';
import { createForceArrow } from '../../fx/arrows.js';

export const id = 'aa_wucht';
export const duration = 2.5;

const HIT0 = cuirassPoint(CUIRASS.hitTheta, CUIRASS.y0 + (CUIRASS.y1 - CUIRASS.y0) * CUIRASS.hitV, 'blank15');   // hit khi giáp đứng yên (cm, thế giới)
const T_APP = BEATS.stumpfe - 0.40, T_HIT = BEATS.stumpfe, T_BACK = T_HIT + 0.70;
const T_FOOT = 0.90;                                                    // vệt lực R 1,75 → 13 trong 0,9 s
const T_RETR1 = BEATS.flaeche, T_RETR2 = BEATS.s06 + 0.70;              // búa lùi thêm 14 cm + xoay 180°
const T_SWING = BEATS.punkt - 0.30, T_DENT1 = BEATS.gibt + 0.10, T_PULL0 = BEATS.gibt + 0.22, T_PULL1 = BEATS.gibt + 0.52;
const R_BACK = 12, R_FAR = 26;                                          // cm, dọc pháp tuyến
const DENT = { depth: 1.0, sigma: 1.5, pit: { depth: 0.4, sigma: 0.35 } }, TIP_DEPTH = 1.3;

const cam = (o) => camPose(STAND_CAM, o);
const camera = (ctx) => {
  const t0 = ctx.params?.t0 ?? BEATS.s05, d = ctx.entry?.dur ?? duration;
  const base = { preset: 'custom', target: HIT0.toArray(), fStop: STAND_CAM.fStop, focus: 'target' };
  const subject = { center: STAND_CAM.target, size: [30, 42, 38] };
  const A = { frameX: 560, frameY: 820 };
  if (t0 < BEATS.s06 - 1e-6) {
    return { subject, shots: [{ ...base, t0: 0, t1: d, from: cam({ px: 22, azim: -44, elev: 6, ...A }), to: cam({ px: 23, azim: -36, elev: 6, ...A }), ease: 'inOutSine', drift: 0.1, whipIn: { dir: 'right', dur: 0.1, deg: 8 } }] };
  }
  const a = BEATS.punkt - 0.35 - t0, b = BEATS.punkt + 0.65 - t0, hold = cam({ px: 23, azim: -36, elev: 6, ...A }), end = cam({ px: 44, azim: -28, elev: 10, frameX: 540, frameY: 800 });
  return { subject, shots: [
    { ...base, t0: 0, t1: a, from: hold, to: hold, drift: 0.1 },
    { ...base, t1: b, to: end, ease: 'inOutSine', drift: 0.1, limits: { log: 1.2, ang: 45 } },
    { ...base, t1: d, to: end, drift: 0.1 },
  ] };
};
export const config = {
  ...LOOK('stand'), camera,
  physics: (ctx) => ctx.state.st?.physics([{ name: 'bua', object: ctx.state.hm.group, role: 'solid', support: 'none' }],
    [{ a: 'bua', b: 'giap', type: 'intentional_embed', timeWindow: [0, 99], maxDepth: 3 }]),
};

export async function setup(ctx) {
  const s = ctx.state; await loadFacts(ctx);
  const st = s.st = await createStandStage(ctx, { era: 'blank15', footprint: true });
  const hm = s.hm = await createHammer(ctx); ctx.scene.add(hm.group);
  const an = st.anchors();
  s.n0 = an.hit_n.clone().sub(an.hit).normalize();
  const Y = new THREE.Vector3(0, 1, 0), tl = new THREE.Vector3().crossVectors(Y, s.n0).normalize().negate();   // tl = hướng trái màn hình (ngang, ⟂ n)
  const h = Y.clone().multiplyScalar(-Math.cos(0.8)).addScaledVector(tl, Math.sin(0.8)); h.addScaledVector(s.n0, -h.dot(s.n0)).normalize();   // cán chỉ xuống-trái
  s.h = h; s.tl = tl;
  const x0 = s.n0.clone().negate(), y0 = h.clone().negate(), z0 = new THREE.Vector3().crossVectors(x0, y0);
  s.y0 = y0;
  s.q0 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x0, y0, z0));
  s.startVec = s.n0.clone().multiplyScalar(26).addScaledVector(tl, 24).addScaledVector(Y, -14);
  s.arrow = createForceArrow(ctx, { at: HIT0.toArray(), dir: s.n0.clone().negate().toArray(), mode: 'push', mag: [[T_HIT - 0.05, 1], [T_HIT + 0.7, 0.3]], size: 9, t0: T_HIT - 0.05, t1: T_HIT + 0.7, color: '#9FE6FF', grow: 0.08 });
  ctx.scene.add(s.arrow.object3D);
  const sph = { center: HIT0.clone().addScaledVector(s.n0, -22).toArray(), radius: 22 };
  s.imp1 = createImpact(ctx, { at: HIT0.toArray(), normal: s.n0.toArray(), t0: T_HIT, seed: 51, scale: 6,
    ring: { radius: 13, rings: 3, gap: 0.085, speed: 48, width: 0.1, color: '#9FE6FF', core: '#E8FAFF', distort: 0, sphere: sph },
    sparks: { count: 10, cone: 60, speed: [40, 110], width: [0.08, 0.14], life: [0.12, 0.3] }, dust: false, debris: false, flash: false, shake: false });
  s.imp2 = createImpact(ctx, { at: HIT0.toArray(), normal: s.n0.toArray(), t0: BEATS.punkt, seed: 52, scale: 3,
    ring: { radius: 3, rings: 1, speed: 20, width: 0.08, color: '#FF4D4D', core: '#FFD0D0', distort: 0 },
    sparks: { count: 14, cone: 60, speed: [40, 110], width: [0.08, 0.14], life: [0.12, 0.3] }, dust: false, debris: false, flash: false, shake: false });
  ctx.scene.add(s.imp1.object3D, s.imp2.object3D);
  s.stats = {};
  guardScene(ctx);
}

const swayAt = (T) => {   // manocanh lắc: hai cú (stumpfe 1,5°, punkt 1,0°), 2 Hz, tắt 0,8 s — đẩy đỉnh về +x (góc âm)
  const ring = (t0, A) => { const dt = T - t0; return dt > 0 ? A * Math.sin(2 * Math.PI * 2 * dt) * Math.exp(-dt / 0.3) * Math.min(1, dt / 0.05) : 0; };
  return -(ring(T_HIT, 1.5) + ring(BEATS.punkt, 1.0));
};
/** khoảng lùi R(T) của búa dọc pháp tuyến (cm) */
function standoff(T) {
  if (T < T_HIT) return 0;
  if (T < T_SWING) return R_BACK * easeOut((T - T_HIT) / (T_BACK - T_HIT)) + (R_FAR - R_BACK) * sm((T - T_RETR1) / (T_RETR2 - T_RETR1));
  if (T < BEATS.punkt) { const u = (T - T_SWING) / (BEATS.punkt - T_SWING); return R_FAR * (1 - easeIn(u, 2)) ; }
  if (T < T_PULL0) return 0;
  return 15 * sm((T - T_PULL0) / (T_PULL1 - T_PULL0));
}
/** mức dent k 0..1 và độ sâu mỏ đang cắm (cm) */
const dentK = (T) => (T < BEATS.punkt ? 0 : easeOut((T - BEATS.punkt) / (T_DENT1 - BEATS.punkt)));

export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), st = s.st, cu = st.cuirass, hm = s.hm;
  st.bust.setSway(swayAt(T));
  const k = dentK(T);
  cu.setDent(0, k > 0 ? { ...DENT, k } : null);
  // vệt lực: R, mix, alpha
  let R = 13, mix = 0, alpha = 0;
  if (T >= T_HIT) { const u = Math.min(1, (T - T_HIT) / T_FOOT); R = lerp(1.75, 13, easeOut(u)); alpha = Math.min(1, (T - T_HIT) / 0.05); }
  if (T >= BEATS.doch) { const u = Math.min(1, Math.max(0, (T - BEATS.doch) / (BEATS.punkt - 0.10 - BEATS.doch))), e = easeIn(u, 2); R = lerp(13, 0.6, e); mix = e; }
  if (T >= T_PULL0) alpha = 1 - sm((T - T_PULL0) / (T_PULL1 + 0.1 - T_PULL0));
  st.footprint.set({ R, mix, alpha });
  // búa: tâm đầu, hướng
  const an = st.anchors(), useCur = T >= BEATS.s06, hit = useCur ? an.hit : HIT0, n = s.n0;
  const rho = Math.PI * sm((T - BEATS.s06) / (T_RETR2 - BEATS.s06));
  const q = new THREE.Quaternion().setFromAxisAngle(s.y0, rho).multiply(s.q0);
  const kb = rho / Math.PI;                                                // 0 = mặt đập, 1 = mỏ
  const R0 = standoff(T);
  let hc = new THREE.Vector3().copy(hit).addScaledVector(n, lerp(3.9, 8.6, kb)).addScaledVector(s.y0, 0.9 * kb);
  hc.addScaledVector(n, R0);
  if (T < T_HIT) { const g = T < T_APP ? 1 : (1 - (T - T_APP) / (T_HIT - T_APP)) ** 2; hc.addScaledVector(s.startVec, g); }
  const depth = TIP_DEPTH * k; if (T >= BEATS.punkt) hc.addScaledVector(n, -depth);
  hm.group.quaternion.copy(q); hm.group.position.copy(hc);
  s.arrow.update(T); s.imp1.update(T); s.imp2.update(T);
  shakeAt(ctx.camera, T, [{ t0: T_HIT, amp: 0.25 }, { t0: BEATS.punkt, amp: 0.3 }]);
  s.stats = { T: +T.toFixed(3), R: +R.toFixed(2), mix: +mix.toFixed(2), alpha: +alpha.toFixed(2), dent: +cu.dentDepthAt(cu.hit).toFixed(2), rho: +rho.toFixed(2), standoff: +R0.toFixed(1) };
}
export function anchors(t, ctx) { return ctx.state.st.anchors(); }
