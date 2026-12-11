// s06_rasen — S06 `rasen` (KE_HOACH mục 4 + DUYET mục 5): máy bám bạch cầu dẫn đầu lăn trong động mạch (0,55 u/s, lăn không trượt),
// 320 tế bào rải 3 hàng so le ± 60 % lòng mạch (mật độ 30 % → 100 % trong 1,25 s); BEATS.extravasate: con dẫn đầu ép dẹt qua thành mạch 0,35 s,
// 40 con theo sau trong 0,9 s; rồi bò 0,22 u/s về mũi dằm (thân co giãn ±10 % ở 3 Hz). Thành mạch bán trong 0,35 + lòng mạch đỏ.
// Máy follow_lead (đích 'lead', làm mượt 0,12 s, elev 18°, azim 22° → 30°, con dẫn đầu ≈ 150 px), f/5,6 nét ở con dẫn đầu.
import * as THREE from 'three';
import { BEATS, filmT, setupSection, SECTION_CONFIG, createWbc, ss, H } from './common.js';

export const id = 'splinters_rasen';
export const duration = 2.86;
const camera = (ctx) => ({ subject: ctx.state.sec?.subject, near: 0.02, far: 80, analyticAnchors: true,
  shots: [{ preset: 'follow_lead', target: 'lead', smooth: 0.12, from: { dist: 1.55, elev: 18, azim: 22, frameY: 860 }, to: { azim: 30, dist: 1.5 }, fStop: 5.6, focus: 'target' }] });
export const config = { ...SECTION_CONFIG({ fStop: 5.6 }), camera };

const V = 0.55, VC = 0.22, NFLOW = 280, NFOL = 40, SQ = 0.35;
export async function setup(ctx) {
  const s = ctx.state, sec = await setupSection(ctx);
  sec.setVesselOpacity(0.35, ['artery'], 0.45);
  s.wbc = createWbc(ctx, { count: NFLOW + NFOL, lead: true });
  // đường tâm thân động mạch: tham số theo quãng đường (x, y)
  const P = sec.trunk('artery').points, cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  s.tr = { P, cum, L: cum[cum.length - 1], r: sec.trunk('artery').r0 };
  const tip = sec.anchors(BEATS.extravasate).splinter_tip;
  // điểm chui ra: trên thân mạch ngay dưới-trái mũi dằm
  let best = 0, bd = 1e9; for (let i = 0; i < P.length; i++) { const d = Math.abs(P[i][0] - (tip.x - 0.06)); if (d < bd) { bd = d; best = i; } }
  s.sE = cum[best]; s.tip = tip;
  s.focusPoint = new THREE.Vector3();
}
function at(tr, s0, out = { p: new THREE.Vector3(), d: new THREE.Vector3(), n: new THREE.Vector3() }) {
  const { P, cum } = tr, s = Math.min(Math.max(s0, 0), tr.L - 1e-6);
  let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
  const k = (s - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]);
  out.p.set(P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k, 0);
  out.d.set(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], 0).normalize();
  out.n.set(-out.d.y, out.d.x, 0); if (out.n.y < 0) out.n.negate();
  return out;
}
// một tế bào: chảy trong mạch tới lúc td (bắt đầu chui), ép qua thành 0,35 s, rồi bò tới đích goal. Trả { p, q, sq, axis, z } theo T.
const _q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
function cellAt(s, T, td, lane, goal, rc, wbc, out) {
  const tr = s.tr, sec = s.sec;
  if (T < td) {   // trong lòng mạch
    const a = at(tr, s.sE - V * (td - T));
    out.p.copy(a.p).addScaledVector(a.n, lane * tr.r * 0.6); out.p.z = sec.faceZ(out.p.x, out.p.y) + 0.01;
    out.q.copy(wbc.roll(a.d, V * T, rc)); out.sq = 1; out.axis = null; out.scale = 0.75; return out;
  }
  const a = at(tr, s.sE), X = a.p.clone().addScaledVector(a.n, tr.r + rc * 0.9);
  if (T < td + SQ) {  // ép dẹt qua thành mạch (trục ép ⟂ hướng đi = dọc thành mạch)
    const k = (T - td) / SQ, e = k * k * (3 - 2 * k);
    out.p.copy(a.p).addScaledVector(a.n, lane * tr.r * 0.6 * (1 - e)).lerp(X, e); out.p.z = sec.faceZ(out.p.x, out.p.y) + 0.01 + 0.006 * e;
    out.q.copy(wbc.roll(a.d, V * td, rc)); out.sq = 1 - 0.55 * Math.sin(Math.PI * k); out.axis = a.d.clone(); out.scale = 0.75 + 0.25 * e; return out;
  }
  const dist = X.distanceTo(goal), tt = Math.min(1, (T - td - SQ) * VC / Math.max(dist, 1e-4));
  const e = tt < 1 ? tt * (2 - tt) * 0.15 + tt * 0.85 : 1;
  out.p.copy(X).lerp(goal, e); out.p.z = sec.faceZ(out.p.x, out.p.y) + rc;
  _q.setFromAxisAngle(Z, 0.4 * Math.sin(T * 2.1 + lane * 3)); out.q.copy(_q);
  out.sq = 1 + 0.1 * Math.sin(T * 18.85 + lane * 5); out.axis = goal.clone().sub(X).normalize(); out.scale = 1; return out;
}
function leadAt(s, T, out) {
  const goal = s.tip.clone().add(new THREE.Vector3(-0.07, -0.06, 0));
  return cellAt(s, T, BEATS.extravasate, 0, goal, s.wbc.leadRadius, s.wbc, out);
}
const C = { p: new THREE.Vector3(), q: new THREE.Quaternion(), sq: 1, axis: null, scale: 1 };
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), sec = s.sec, w = s.wbc, tr = s.tr, rc = w.radius;
  sec.update(T);
  leadAt(s, T, C); w.setLead(C.p, C.q, C.sq, C.axis); s.focusPoint.copy(C.p);
  // 40 con theo sau
  for (let j = 0; j < NFOL; j++) {
    const td = BEATS.extravasate + SQ + 0.9 * (j + 1) / NFOL - SQ * 0.5, lane = (j % 3) - 1;
    const ang = 2.0 + 1.6 * H(61, j), rad = 0.09 + 0.08 * H(62, j);
    const goal = s.tip.clone().add(new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.8 - 0.02, 0));
    cellAt(s, T, td, lane + (H(63, j) - 0.5) * 0.5, goal, rc, w, C);
    w.set(j, C.p, C.q, C.scale, C.sq, C.axis);
  }
  // dòng chảy: 280 con, mật độ 30 % → 100 % trong 1,25 s đầu shot
  const ramp = 0.3 + 0.7 * ss(BEATS.rasen, BEATS.rasen + 1.25, T);
  for (let i = 0; i < NFLOW; i++) {
    const idx = NFOL + i;
    if (H(71, i) > ramp) { w.hide(idx); continue; }
    const v = V * (0.88 + 0.24 * H(72, i)), sv = (H(73, i) * tr.L + v * (T - BEATS.rasen)) % tr.L;
    const a = at(tr, sv), lane = ((i % 3) - 1) + (H(74, i) - 0.5) * 0.5;
    if (sv < 0.04 || sv > tr.L - 0.04 || Math.abs(sv - (s.sE - V * (BEATS.extravasate - T))) < 0.03) { w.hide(idx); continue; }   // không đè con dẫn đầu
    C.p.copy(a.p).addScaledVector(a.n, lane * tr.r * 0.6); C.p.z = sec.faceZ(C.p.x, C.p.y) + 0.01;
    w.set(idx, C.p, w.roll(a.d, sv, rc), 0.75);
  }
  w.commit();
}
export function anchors(t, ctx) { const o = { p: new THREE.Vector3(), q: new THREE.Quaternion() }; leadAt(ctx.state, filmT(ctx, t), o); return { lead: o.p.clone() }; }
export function dispose(ctx) { ctx.state.soft?.dispose(); }
