// s07_kamikaze — S07 `kamikaze` (KE_HOACH mục 4 + DUYET): cận quanh mũi dằm. 48 vi khuẩn xanh ngọc bám thân dằm; 90 bạch cầu ập vào từ
// 3 phía (trái, phải-dưới, dưới) trong 0,7–1,2 s; vi khuẩn bị nuốt rải từ BEATS.kamikaze + 0,6 → + 2,2 (đốm xanh mờ dần trong thân);
// từ BEATS.burst0: ≈ 60 % số con vỡ (co 15 % trong 0,08 s → 5 giọt vàng bay ≤ 0,05 u rồi hút về tâm ổ mủ trong 0,5 s); ổ mủ lớn dần
// (growK của common.js). Còn lại ≥ 25 con nguyên vẹn quanh ổ mủ. Máy push_macro fill 0,40 → 0,72, azim 22° → 14°, elev 11°, đích mũi dằm, f/11.
import * as THREE from 'three';
import { BEATS, PAL, filmT, setupSection, SECTION_CONFIG, createWbc, createBacteria, pusMaterial, ss, H } from './common.js';

export const id = 'splinters_kamikaze';
export const duration = 3.27;
const SUB = { center: [0.19, 1.66, 0.3], size: [0.5, 0.5, 0.2] };
const camera = (ctx) => ({ subject: SUB, near: 0.02, far: 80,
  shots: [{ preset: 'push_macro', target: 'splinter_tip', from: { fill: 0.40, azim: 22, elev: 11, frameY: 820 }, to: { fill: 0.72, azim: 14, elev: 11 }, fStop: 11, focus: 'target' }] });
export const config = { ...SECTION_CONFIG({ fStop: 11 }), camera };

const N = 45, NB = 48, ND = 3, NBURST = 8;   // DUYET_NHAP mục 3: 45 bạch cầu, giọt vàng ≤ 24 (8 con vỡ × 3)
export async function setup(ctx) {
  const s = ctx.state, sec = await setupSection(ctx), K = BEATS.kamikaze;
  s.bact = createBacteria(ctx, sec);
  s.wbc = createWbc(ctx, { count: N });
  const end = (ctx.params?.t0 ?? K) + (ctx.entry?.dur ?? duration);
  s.end = end;
  const tip = sec.anchors(K).splinter_tip, ax = sec.axis.clone(), side = new THREE.Vector3(-ax.y, ax.x, 0).normalize();
  // vi khuẩn: nguyên tới BEATS.burst0, rồi mờ dần (bị nuốt) rải trong 1,2 s
  for (let b = 0; b < NB; b++) s.bact.eatAt[b] = BEATS.burst0 + 1.2 * (b / NB) + 0.05 * H(80, b);
  // bạch cầu: chỉ bám MỘT bên (−side, phía trái) nửa dưới thân dằm, cách trục ≥ 1,5 × bề rộng dằm (≥ 0,13 u); phía kia thân dằm luôn trống
  s.cells = [];
  const dirs = [Math.PI, -0.7, -Math.PI / 2];
  for (let i = 0; i < N; i++) {
    const along = 0.42 * H(82, i), off = 0.13 + 0.09 * H(83, i);
    const goal = tip.clone().addScaledVector(ax, along).addScaledVector(side, -off).add(new THREE.Vector3(0, i % 4 === 0 ? -0.05 * H(84, i) : 0, 0));
    const d = dirs[i % 3] + (H(84, i) - 0.5) * 0.7, R0 = 0.35 + 0.15 * H(85, i);
    const start = goal.clone().add(new THREE.Vector3(Math.cos(d) * R0, Math.sin(d) * R0, 0));
    const arrive = K + 0.7 + 0.5 * H(86, i);
    s.cells.push({ goal, start, arrive, depart: arrive - (0.7 + 0.5 * H(87, i)), eat: Infinity, burst: Infinity, fade: end - 0.45 + 0.2 * H(88, i) });
  }
  // 8 con vỡ (gần mũi dằm nhất), rải từ BEATS.burst0; con còn lại tan trước cuối shot để ổ mủ lộ ra
  const order = s.cells.map((c, i) => i).sort((a, b) => s.cells[a].goal.distanceTo(tip) - s.cells[b].goal.distanceTo(tip)).slice(0, NBURST);
  const span = Math.max(0.6, end - 0.5 - BEATS.burst0);
  order.forEach((i, k) => { s.cells[i].burst = Math.max(s.cells[i].arrive + 0.15, BEATS.burst0 + span * k / NBURST + 0.03 * H(89, i)); });
  // giọt vàng
  const dg = new THREE.SphereGeometry(0.010, 16, 12);
  s.drops = new THREE.InstancedMesh(dg, pusMaterial({ opacity: 1, glow: 0.2 }), N * ND); s.drops.name = 'giot_mu'; s.drops.frustumCulled = false; s.drops.userData.qaIgnore = s.drops.userData.camIgnore = true;
  ctx.scene.add(s.drops); if (ctx.look?.markBloom) ctx.look.markBloom(s.drops);
  // đốm xanh trong thân con đã nuốt
  s.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.006, 12, 8), new THREE.MeshStandardMaterial({ color: PAL.bacteria, emissive: new THREE.Color(PAL.bacteria), emissiveIntensity: 0.4, transparent: true, opacity: 0.6 }), NB);
  s.dots.frustumCulled = false; s.dots.renderOrder = 4; s.dots.userData.qaIgnore = s.dots.userData.camIgnore = true; ctx.scene.add(s.dots);
  s.focusPoint = tip.clone();
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(), P = new THREE.Vector3(), Zx = new THREE.Vector3(0, 0, 1);
const HID = new THREE.Matrix4().compose(new THREE.Vector3(0, -60, -60), new THREE.Quaternion(), new THREE.Vector3(1e-4, 1e-4, 1e-4));
function cellPos(s, c, i, T, out) {
  const k = ss(c.depart, c.arrive, T);
  out.copy(c.start).lerp(c.goal, k);
  out.x += 0.006 * Math.sin(T * 3.1 + i) * (0.3 + k); out.y += 0.006 * Math.cos(T * 2.7 + i * 1.7) * (0.3 + k);
  out.z = s.sec.faceZ(out.x, out.y) + s.wbc.radius;
  return out;
}
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), sec = s.sec, w = s.wbc, ab = sec.abscess.mesh;
  sec.update(T);
  s.bact.update(T);
  const center = ab.position;
  for (let i = 0; i < N; i++) {
    const c = s.cells[i];
    if (T < c.depart - 0.01) { w.hide(i); }
    else if (T >= c.burst + 0.08 || T >= c.fade + 0.25) { w.hide(i); }
    else {
      cellPos(s, c, i, T, P);
      const pre = (T >= c.burst ? 1 - 0.15 * (T - c.burst) / 0.08 : 1) * (T >= c.fade ? Math.max(0.02, 1 - (T - c.fade) / 0.25) : 1);
      Q.setFromAxisAngle(Zx, 0.5 * Math.sin(T * 1.7 + i));
      w.set(i, P, Q, pre, 1 + 0.1 * Math.sin(T * 18.85 + i), new THREE.Vector3(1, 0, 0));
    }
    // giọt: bung ra ≤ 0,05 u trong 0,15 s rồi hút về tâm ổ mủ trong 0,5 s
    for (let d = 0; d < ND; d++) {
      const k = i * ND + d, dt = T - c.burst;
      if (!(dt >= 0 && dt < 0.65)) { s.drops.setMatrixAt(k, HID); continue; }
      cellPos(s, c, i, c.burst, P);
      const a = (d / ND) * Math.PI * 2 + H(91, i), out = P.clone().add(new THREE.Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(0.05 * ss(0, 0.15, dt)));
      const pull = ss(0.15, 0.65, dt), q = out.lerp(new THREE.Vector3(center.x, center.y, sec.faceZ(center.x, center.y) + 0.02), pull);
      const sc = 1 - 0.6 * ss(0.5, 0.65, dt);
      s.drops.setMatrixAt(k, M.compose(q, Q.identity(), S1.set(sc, sc, sc)));
    }
    if (i < NB) {
      const de = T - c.eat;
      if (de >= 0 && de < 0.8 && T < c.burst) { cellPos(s, c, i, T, P); const sc = 1 - de / 0.8; s.dots.setMatrixAt(i, M.compose(P.clone().add(new THREE.Vector3(0.004, 0.003, 0.004)), Q.identity(), S1.set(sc, sc, sc))); }
      else s.dots.setMatrixAt(i, HID);
    }
  }
  w.commit(); s.drops.instanceMatrix.needsUpdate = true; s.dots.instanceMatrix.needsUpdate = true;
  s.focusPoint.copy(sec.anchors(T).splinter_tip);
}
export function anchors(t, ctx) {
  const T = filmT(ctx, t), a = ctx.state.sec.anchors(T);
  const b = ctx.state.bact.clusters[2].clone().addScaledVector(ctx.state.sec.axis, ctx.state.sec.out);
  return T < BEATS.kamikaze + 2.0 ? { splinter_tip: a.splinter_tip, bacteria: b } : { splinter_tip: a.splinter_tip };   // neo nhãn chỉ trong lúc nhãn hiện
}
export function dispose(ctx) { ctx.state.soft?.dispose(); }
