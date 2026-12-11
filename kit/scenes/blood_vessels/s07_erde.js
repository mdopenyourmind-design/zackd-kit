// s07_erde — S07 `alpen` (BEATS.s07 – s08, 20,62–23,34) + S08 `erde` (s08 – s09, 23,34–27,55) · câu 6 + 7 · lead Opus · CÙNG FILE, hai mục timeline.
// Địa cầu (createGlobe) — xoay QUẢ CẦU (globe.group), máy giữ azim 0 / elev 0 và chỉ đổi dist / frameY (CONTRACT mục 4.6).
// S07: điểm dưới máy (48° B; 11° Đ) → (22° B; 10° Đ), dist 2,1 → 4,2 R; cung bám mặt đất (h 1,006) uTip 5,3° → 52,1° (20,95 → 23,55): vượt Alpen,
//      Địa Trung Hải, châu Phi, dừng ở vịnh Guinea (0,8° B — 5.800 km dư thật). Không số km.
// S08: kéo về tư thế cuối s08Quat(20) (23,34 → 25,60), dist 4,2 → 9,9 R; cung bật lên h 1,10 (0,6 s từ BEATS.amEnde) và dài ra 52,1° → 170,7°
//      (BEATS.amEnde → BEATS.km19), mạng đỏ ở Đức nhạt dần (tangle 1 → 0,15); vòng thước 24,2–24,8; hạt vàng bật khi đầu sợi qua 118,6°;
//      vạch nửa vòng từ 25,6; 25,60 → 27,55 xoay 12° quanh pháp tuyến mặt phẳng cung; thẻ „geschätzt bis zu" 13.200 → 19.000 (chốt BEATS.km19).
import * as THREE from 'three';
import { clamp } from '../../core/util.js';
import { BEATS, LOOK, filmT, ss, sm, D2R, guardScene, loadFacts, factValue, kmToDeg, createGlobe, createKmCounter, geoDir, gcDir, BERLIN } from './common.js';
import { createForceRing } from '../../fx/forcefield.js';

export const id = 'bv_erde';
export const duration = 2.72;
const T_POSE = 25.60;            // hết cú kéo về tư thế cuối S08
const ES = (x) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(x));   // = inOutSine của máy (xoay cầu khớp với dist / frameY)
const isS08 = (ctx) => (ctx.params?.t0 ?? 0) >= BEATS.s08 - 0.01;

const camera = (ctx) => {
  const t0 = ctx.params?.t0 ?? BEATS.s07, L = (x) => x - t0, d = ctx.entry?.dur ?? duration, sub = { center: [0, 0, 0], size: [2.2, 2.2, 2.2] };
  if (!isS08(ctx)) return { subject: sub, near: 0.01, far: 200, shots: [
    { t0: 0, t1: d, preset: 'custom', target: [0, 0, 0], from: { dist: 2.1, azim: 0, elev: 0, frameY: 850 }, to: { dist: 4.2, azim: 0, elev: 0, frameY: 600 },
      ease: 'inOutSine', fStop: 11, focus: 'surface', drift: 0, whipIn: { dir: 'down', dur: 0.1, deg: 8 } },
  ] };
  return { subject: sub, near: 0.01, far: 200, shots: [
    { t0: 0, t1: L(T_POSE), preset: 'custom', target: [0, 0, 0], from: { dist: 4.2, azim: 0, elev: 0, frameY: 600 }, to: { dist: 9.9, azim: 0, elev: 0, frameY: 780 },
      ease: 'inOutSine', fStop: 11, focus: 'target', drift: 0 },
    { t1: d, preset: 'custom', target: [0, 0, 0], to: { dist: 9.6, azim: 0, elev: 0, frameY: 780 }, ease: 'inOutSine', fStop: 11, focus: 'target' },
  ] };
};
export const config = { ...LOOK('globe'), camera };

export async function setup(ctx) {
  const s = ctx.state, facts = await loadFacts(ctx);
  s.facts = facts;
  s.globe = await createGlobe(ctx, facts); ctx.scene.add(s.globe.group);
  s.tipEnd = kmToDeg(factValue(facts, 'F08'), facts);           // 170,68°
  s.beadDeg = s.globe.beadDeg;                                  // 118,58°
  s.qA = s.globe.faceQuat(48, 11); s.qB = s.globe.faceQuat(22, 10); s.qC = s.globe.s08Quat(20);
  s.nArc = new THREE.Vector3().crossVectors(geoDir(BERLIN.lat, BERLIN.lon), gcDir(90)).normalize();   // pháp tuyến mặt phẳng cung (hệ cầu)
  // thời điểm đầu sợi qua hạt (giải số trên hàm tipAt)
  s.tBead = Infinity; for (let T = BEATS.amEnde; T <= BEATS.km19; T += 0.002) if (tipAt(s, T) >= s.beadDeg) { s.tBead = T; break; }
  if (isS08(ctx)) {
    s.counter = createKmCounter(facts, { id: 'zaehler_19000', header: 'geschätzt bis zu', footer: 'Schätzung: {F08:lo}–{F08:hi} km', unit: 'km', from: 'F06', to: 'F08',
      scale: 0.92, right: 918, top: 296,   // top 296: lò xo chốt ×1,06 → mép trên 290 ≥ 288
      t0: 24.45, t1: 27.45, count: [BEATS.geschaetzt, BEATS.km19], lockAt: BEATS.km19 });
    s.ring = createForceRing(ctx, { t0: BEATS.km19, rings: 1, radius: 0.07, color: 'key', normal: [0, 0, 1], seed: 71, intensity: 2.2, distort: 0,
      at: () => { const a = s.globe.anchors().arc_tip; return [a.x, a.y, a.z + 0.02]; } });
    ctx.scene.add(s.ring.object3D);
  }
  // bề rộng sợi 10–18 px ở MỌI cỡ cảnh (KE_HOACH 2.1): ống cung dựng r 0,016 R — máy sát (2,1 R) thì ≈ 50 px → co bán kính theo khoảng cách.
  // Cung nằm trên vòng tròn đơn vị trong mặt phẳng cung lớn → tâm ống tại mỗi đỉnh = hình chiếu chuẩn hoá lên mặt phẳng đó (hình học của bản dựng này).
  const g = s.globe.arc.mesh.geometry; s.arcBase = g.attributes.position.array.slice(); s.arcK = -1;
  s.stats = {};
  guardScene(ctx);
}
const R_ARC = 0.016 / 1.05;
function distAt(T) {
  if (T < BEATS.s08) return 2.1 * Math.pow(4.2 / 2.1, ES((T - BEATS.s07) / (BEATS.s08 - BEATS.s07)));
  if (T < T_POSE) return 4.2 * Math.pow(9.9 / 4.2, ES((T - BEATS.s08) / (T_POSE - BEATS.s08)));
  return 9.9 * Math.pow(9.6 / 9.9, ES((T - T_POSE) / (BEATS.s09 - T_POSE)));
}
function setArcThickness(s, T, h) {
  const k = clamp((14 * (distAt(T) - h) * Math.tan(15 * D2R)) / 960 / 2 / (R_ARC * h), 0.05, 1.2);
  if (Math.abs(k - s.arcK) < 1e-4) return k; s.arcK = k;
  const P = s.globe.arc.mesh.geometry.attributes.position, B = s.arcBase, n = s.nArc, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { v.set(B[3 * i], B[3 * i + 1], B[3 * i + 2]); c.copy(v).addScaledVector(n, -v.dot(n)).normalize(); v.sub(c).multiplyScalar(k).add(c); P.setXYZ(i, v.x, v.y, v.z); }
  P.needsUpdate = true; s.globe.arc.tip.scale.setScalar(k);
  return k;
}

/** góc cung đầu sợi (độ) theo giờ phim */
function tipAt(s, T) {
  if (T < BEATS.amEnde) return 5.3 + (52.1 - 5.3) * sm(clamp((T - 20.95) / (23.55 - 20.95)));
  const a = 5.3 + (52.1 - 5.3) * sm(clamp((BEATS.amEnde - 20.95) / (23.55 - 20.95)));
  return a + ((s.tipEnd ?? 170.68) - a) * sm(clamp((T - BEATS.amEnde) / (BEATS.km19 - BEATS.amEnde)));   // smootherstep: chậm rõ ở cuối, dừng trước vạch
}
function tipLL(s, T) { const d = tipAt(s, T), p = gcDir(d); return { lat: Math.asin(p.y) / D2R, lon: Math.atan2(p.x, p.z) / D2R }; }
function quatAt(s, T) {
  if (T < BEATS.s08) {   // điểm dưới máy bám theo đầu sợi (dẫn trước nhẹ) từ (48; 11) về (22; 10): đầu sợi giữ trong y 700–1000
    const u = ES((T - BEATS.s07) / (BEATS.s08 - BEATS.s07)), lead = s.globe ? tipLL(s, T) : { lat: 48, lon: 11 };
    const w = Math.sin(Math.PI * u) * 0.55, lat0 = 48 + (22 - 48) * u, lon0 = 11 + (10 - 11) * u;
    return s.globe.faceQuat(lat0 + (lead.lat + 8 - lat0) * w, lon0 + (lead.lon - lon0) * w);
  }
  if (T < T_POSE) return s.qB.clone().slerp(s.qC, ES((T - BEATS.s08) / (T_POSE - BEATS.s08)));
  const th = 12 * D2R * ES((T - T_POSE) / (BEATS.s09 - T_POSE));
  return s.qC.clone().multiply(new THREE.Quaternion().setFromAxisAngle(s.nArc, th));
}
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), tip = tipAt(s, T);
  s.globe.group.quaternion.copy(quatAt(s, T)); s.globe.group.updateMatrixWorld(true);
  const prog = clamp((tip - 52.1) / ((s.tipEnd ?? 170.68) - 52.1));
  const bk = T < s.tBead ? 0 : (() => { const k = clamp((T - s.tBead) / 0.2); return k < 0.6 ? 1.3 * sm(k / 0.6) : 1.3 - 0.3 * sm((k - 0.6) / 0.4); })();
  const h = 1.006 + (1.10 - 1.006) * ss(BEATS.amEnde, BEATS.amEnde + 0.6, T), k = setArcThickness(s, T, h);
  s.globe.setArc({ tipDeg: tip, height: h, tangle: T < BEATS.amEnde ? 1 : 1 - 0.85 * prog,
    bead: bk, ring: ss(24.2, 24.8, T), half: ss(25.6, 25.8, T) });
  if (s.ring) s.ring.update(T);
  const ll = s.globe.arcTipLatLon();
  s.stats = { T: +T.toFixed(3), tipDeg: +tip.toFixed(2), tipLat: +ll.lat.toFixed(1), tipLon: +ll.lon.toFixed(1), arcK: +k.toFixed(3), tangle: +(T < BEATS.amEnde ? 1 : 1 - 0.85 * prog).toFixed(2),
    counter: s.counter ? s.counter.valueAt(T) : null };
}
export function anchors(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), a = s.globe.anchors(), out = { arc_tip: a.arc_tip };
  if (T < 22.1) out.alps = a.alps;
  if (T >= T_POSE - 0.4) { out.berlin = a.berlin; out.half_mark = a.half_mark; }
  if (T >= s.tBead) out.bead = a.bead;
  return out;
}
export function overlay(g, t, ctx) { if (ctx.state.counter) ctx.state.counter.draw(g, filmT(ctx, t), ctx); }
export function textBoxes(t, ctx) { return ctx.state.counter ? ctx.state.counter.boxes(filmT(ctx, t), ctx) : []; }
export function dispose(ctx) { ctx.state.soft?.dispose?.(); }
