// s10_kreislauf — S10 `kreislauf` · BEATS.s10 – BEATS.s11 (28,94–33,63; 4,69 s) · câu 8 nửa sau · lead Opus. KE_HOACH 4/S10 + DUYET 2.3 / S10.
// Sơ đồ tuần hoàn (createCircuit): tim ở trên, ống góp đỏ trái, 5 nhánh song song, ống góp tím phải. Máy whip vào từ trên + push_macro nhẹ
// (fill 0,355 → 0,375; azim −10 → +6; elev 6 → 4; frameY 900; f/9). BEATS.parallel: 5 nhánh loé lần lượt từ trên xuống cách 0,08 s rồi cùng
// loé một lần (0,6 trong 0,2 s). BEATS.pumpt → BEATS.durch: uPhase 0 → 1 đều; thẻ „in Ruhe, ca." 0 → F10 (60) s chốt tại BEATS.durch, tim đập
// mạnh (scale 1,12). Ra: dissolve 0,3 s sang S11 (timeline).
import * as THREE from 'three';
import { clamp } from '../../core/util.js';
import { BEATS, LOOK, filmT, ss, sm, guardScene, loadFacts, createCircuit, createKmCounter, CIRCUIT } from './common.js';

export const id = 'bv_kreislauf';
export const duration = 4.69;
const FL = { step: 0.08, dur: 0.18, all: 0.20 };          // loé lần lượt: mỗi nhánh 0,18 s, lệch 0,08 s; rồi cả 5 cùng loé 0,20 s
const T_ALL = BEATS.parallel + 4 * FL.step + FL.dur;      // lúc cả 5 cùng loé
const camera = (ctx) => {
  const t0 = ctx.params?.t0 ?? BEATS.s10, d = ctx.entry?.dur ?? duration;
  return {
    subject: { center: [0, 0, 0], size: [30, 30, 4] }, analyticAnchors: true, near: 1, far: 2000,
    shots: [
      { t0: 0, t1: d, preset: 'custom', target: [0, 0, 0], from: { fill: 0.355, azim: -10, elev: 6, frameY: 900 }, to: { fill: 0.375, azim: 6, elev: 4, frameY: 900 },
        ease: 'inOutSine', fStop: 9, focus: 'target', drift: 0, whipIn: { dir: 'down', dur: 0.1, deg: 8 } },
    ],
  };
};
export const config = { ...LOOK('circuit'), camera };

// ống loé riêng từng nhánh (lớp cảnh — createCircuit chỉ có loé chung): cùng đường với nhánh (thẳng + bó 5 mao mạch toả ± 0,9 ở x −3…3)
function branchGlow(y) {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: '#FF8A80', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const seg = (x0, x1) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, x1 - x0, 16, 1, true).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, y, 0), mat); m.renderOrder = 7; g.add(m); };
  seg(CIRCUIT.xL, -3.0); seg(3.0, CIRCUIT.xR);
  for (let k = 0; k < 5; k++) {
    const off = (k - 2) * 0.45, pts = [];
    for (let i = 0; i <= 24; i++) { const x = -3.3 + (6.6 * i) / 24, w = Math.sin(Math.PI * clamp((x + 3.0) / 6.0)); pts.push(new THREE.Vector3(x, y + off * Math.pow(Math.max(0, w), 0.6), 0)); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.22, 8, false), mat); m.renderOrder = 7; g.add(m);
  }
  g.userData.mat = mat; g.name = 'loe_nhanh'; return g;
}

export async function setup(ctx) {
  const s = ctx.state, facts = await loadFacts(ctx);
  s.cir = await createCircuit(ctx); ctx.scene.add(s.cir.group);
  s.glow = CIRCUIT.branchY.map((y) => { const g = branchGlow(y); s.cir.group.add(g); return g; });
  s.counter = createKmCounter(facts, { id: 'zaehler_60s', header: 'in Ruhe, ca.', unit: 's', from: 0, to: 'F10', minW: 360, x: 540, y: 400,
    t0: BEATS.pumpt - 0.2, t1: BEATS.s11 + 0.3, count: [BEATS.pumpt, BEATS.durch], ease: (u) => u, lockAt: BEATS.durch });
  s.stats = {};
  guardScene(ctx);
}
const phaseAt = (T) => clamp((T - BEATS.pumpt) / (BEATS.durch - BEATS.pumpt));
// loé: nhô nhanh 30 % rồi tắt dần
const pulse = (T, a, dur) => { const u = (T - a) / dur; return u < 0 || u > 1 ? 0 : u < 0.3 ? sm(u / 0.3) : 1 - sm((u - 0.3) / 0.7); };
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), ph = phaseAt(T);
  // nhịp mạnh khi sóng máu về tới tim (BEATS.durch): biên độ thêm 0,05 → scale 1,12
  const beat = 0.05 * pulse(T, BEATS.durch - 0.02, 0.35);
  const flash = pulse(T, T_ALL, FL.all);
  s.cir.update(T, { phase: ph, flash, beat });
  s.glow.forEach((g, i) => { g.userData.mat.opacity = 0.75 * pulse(T, BEATS.parallel + i * FL.step, FL.dur); g.visible = g.userData.mat.opacity > 0.002; });
  s.stats = { T: +T.toFixed(3), phase: +ph.toFixed(3), bandX: +s.cir.bandX(ph).toFixed(2), flash: +flash.toFixed(2), counter: s.counter.valueAt(T), text: s.counter.text(T) };
}
export function anchors(t, ctx) {
  const a = ctx.state.cir.anchors();
  return { heart: a.heart, top_branch: a.top_branch, bottom_branch: a.bottom_branch };
}
export function overlay(g, t, ctx) { ctx.state.counter.draw(g, filmT(ctx, t), ctx); }
export function textBoxes(t, ctx) { return ctx.state.counter.boxes(filmT(ctx, t), ctx); }
export function dispose(ctx) { ctx.state.soft?.dispose?.(); }
