// s01_hook — S01 `hook` · 0 – BEATS.s02 (3,35 s) · câu 1 · lead Opus. KE_HOACH 4/S01 + DUYET_TAI_SAN mục 4/S01.
// Bàn tay phải ở HAND_CAM (khung 0 = khung cuối S11), mạng mạch xuyên da. 0,35 s: sóng mạch mạnh + snap; BEATS.blutgefaesse: toàn mạng sáng
// lên 0,35 và giữ; BEATS.heraus: đầu sợi chỉ (r 0,13) chui ra ở đệm ngón trỏ, đi thẳng lên 1,5 cm rồi cong sang phải, ra mép phải ở
// y 330–420 (không vào y < 288 trước 3,0 s); mạch rút cạn (uDrain 0 → 0,92) dồn về ngón trỏ. Máy: giữ → snap → drift → bám đầu sợi → whip lên.
import * as THREE from 'three';
import { clamp } from '../../core/util.js';
import { BEATS, LOOK, HAND_SUBJECT, HAND_CAM, filmT, guardScene, createHandRig, createThread } from './common.js';

export const id = 'bv_hook';
export const duration = 3.35;
const P = { snap0: 0.25, snap1: 0.65, wave: 0.35 };   // snap 0,40 s: shot 0,25 s cho cửa sổ hòa 0,075 s → giật > 400 ở hai điểm nối
const camera = (ctx) => {
  const t0 = ctx.params?.t0 ?? 0, L = (x) => x - t0, d = ctx.entry?.dur ?? duration;
  const hold = { fill: HAND_CAM.fill, azim: HAND_CAM.azim, elev: HAND_CAM.elev, frameY: HAND_CAM.frameY };
  const tc = HAND_SUBJECT.center;
  return {
    subject: { ...HAND_SUBJECT }, analyticAnchors: true, near: 0.3, far: 3000,
    shots: [
      { t0: 0, t1: L(P.snap0), preset: 'custom', target: [...tc], from: hold, to: hold, fStop: HAND_CAM.fStop, focus: 'surface', drift: 0 },
      // hook_snap: +18 % cỡ, azim 12 → 15 trong 0,40 s (inOutSine: ease-out bắt đầu ở vận tốc đỉnh → giật > 400 ×d/s³ ở điểm nối; nới giới hạn tốc độ để giữ đủ biên độ)
      { t1: L(P.snap1), preset: 'custom', target: [...tc], to: { fill: 0.555, azim: 15, elev: 6, frameY: 830 }, ease: 'inOutSine', fStop: HAND_CAM.fStop, limits: { log: 1.2, ang: 45 } },
      { t1: L(BEATS.heraus), preset: 'custom', target: [...tc], to: { fill: 0.57, azim: 15, elev: 6, frameY: 830, drift: 0.2 }, fStop: HAND_CAM.fStop },
      // dẫn theo sợi: đích trượt từ tâm tay tới điểm phía trên-phải đầu ngón trỏ (đầu sợi đi qua), cận dần, nghiêng lên; sợi tự ra mép phải
      // khung ≈ 3,0–3,1 s (y 330–420) rồi whip lên. (Bám hẳn đầu sợi làm mất bàn tay khỏi khung — đã thử.)
      { t1: d, preset: 'custom', target: [...tc], to: { target: ctx.state.followPt || [...tc], fill: 0.80, azim: 22, elev: 10, frameY: 700, drift: 0.2 }, ease: 'inOutSine',
        fStop: HAND_CAM.fStop, focus: 'target', whipOut: { dir: 'up', dur: 0.1, deg: 8 } },
    ],
  };
};
export const config = { ...LOOK('hand'), camera, subject: (t, ctx) => ctx.state.subjectBox };

export async function setup(ctx) {
  const s = ctx.state;
  s.rig = await createHandRig(ctx);
  // đường sợi (hệ thế giới, cm): đệm ngón trỏ → thẳng lên 1,5 cm → cong sang phải → ra khỏi khung bên phải, hơi cao dần
  const tip = s.rig.indexTip.clone(), up = new THREE.Vector3(0, 1, 0);
  const pts = [
    tip.clone(), tip.clone().addScaledVector(up, 0.7).add(new THREE.Vector3(0, 0, 0.15)), tip.clone().addScaledVector(up, 1.5).add(new THREE.Vector3(0.15, 0, 0.3)),
    tip.clone().add(new THREE.Vector3(1.0, 2.5, 0.4)), tip.clone().add(new THREE.Vector3(3.2, 3.1, 0.3)), tip.clone().add(new THREE.Vector3(7.0, 3.4, 0)),
    tip.clone().add(new THREE.Vector3(12, 3.6, -0.3)), tip.clone().add(new THREE.Vector3(20, 3.7, -0.6)),
  ];
  s.followPt = tip.clone().add(new THREE.Vector3(1.0, 1.4, 0)).toArray();
  s.thread = createThread(ctx, { points: pts, radius: 0.13, name: 'soi_chi' });
  ctx.scene.add(s.thread.group);
  s.trail = s.thread.makeTrail(ctx, (T) => progress(T), { minSpeed: 6, fullSpeed: 20, t0: BEATS.heraus });
  ctx.scene.add(s.trail.object3D);
  const c = HAND_SUBJECT.center, z = HAND_SUBJECT.size;
  s.subjectBox = [[c[0] - z[0] / 2, c[1] - z[1] / 2, c[2] - z[2] / 2], [c[0] + z[0] / 2, c[1] + z[1] / 2, c[2] + z[2] / 2]];
  s.stats = {};
  guardScene(ctx);
}

// tiến độ sợi theo chiều dài cung: ease-in (chậm lúc đầu, nhanh dần) từ BEATS.heraus tới heraus + 1,40 s
function progress(T) { const u = clamp((T - BEATS.heraus) / 1.40); return Math.pow(u, 3.6); }

export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  // rút cạn chậm lúc đầu (ở 2,5 s còn ≥ 40 % mạng), dồn nhanh về cuối
  const drain = 0.92 * Math.pow(clamp((T - (BEATS.heraus + 0.1)) / (BEATS.s02 - 0.1 - (BEATS.heraus + 0.1))), 3);
  s.rig.update(T, { drain, wave: { t0: P.wave, amp: 0.5 }, fill: { t0: BEATS.blutgefaesse, level: 0.35 } });
  const p = progress(T);
  s.thread.setProgress(p);
  s.trail.update(T);
  s.stats = { T: +T.toFixed(3), p: +p.toFixed(3), drain: +drain.toFixed(3) };
}
export function anchors(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  if (T < BEATS.heraus) return { index_tip: s.rig.indexTip.clone(), thread_tip: s.rig.indexTip.clone() };
  // từ 2,9 s đầu sợi ra mép phải theo thiết kế → neo chủ thể là điểm máy bám (phía trên-phải đầu ngón trỏ)
  return T < 2.9 ? { thread_tip: s.thread.pointAt(progress(T)) } : { follow: new THREE.Vector3(...s.followPt) };
}
export function dispose(ctx) { ctx.state.soft?.dispose?.(); }
