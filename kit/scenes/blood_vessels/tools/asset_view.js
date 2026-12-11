// blood_vessels / tools / asset_view.js — cảnh CHỤP ẢNH DUYỆT TÀI SẢN (KE_HOACH_CHI_TIET mục 6.2). Không phải shot của phim.
// Nằm trong tools/ nên không vào hash của shot. params.view = 'A01' …; params.T = giây phim mô phỏng; params.camera = góc máy.
import * as THREE from 'three';
import {
  BEATS, PAL, LOOK, loadFacts, factValue, kmToDeg, guardScene, createThread, createHandRig, HAND_SUBJECT, createKmCounter,
  createPitch, createGermanyMap, createGlobe, GC, createMuscleSection, createCylinder, createCircuit, createArmSection,
} from '../common.js';

export const id = 'blood_vessels_asset_view';
export const duration = 1;
// config theo loại ở các file av_<loại>.js (look được đọc trước setup nên phải là cấp module); máy quay lấy từ params.camera
export const config = { ...LOOK('hand'), camera: 'drift' };

export async function setup(ctx) {
  const s = ctx.state, v = ctx.params.view, T = ctx.params.T ?? 0;
  s.v = v; s.T = T; s.stats = { view: v, T };
  const facts = await loadFacts(ctx);
  if (v === 'A01') {
    s.rig = await createHandRig(ctx);
    s.rig.update(T, {});
    const b = new THREE.Box3().setFromObject(s.rig.hand.group);
    s.stats.hand = { segments: s.rig.segments, nodes: s.rig.nodes, box: [b.min.toArray().map((x) => +x.toFixed(2)), b.max.toArray().map((x) => +x.toFixed(2))] };
    s.anch = () => s.rig.anchors();
  }
  if (v === 'A08') {
    s.pitch = createPitch(ctx); ctx.scene.add(s.pitch.group);
    s.thread = createThread(ctx, { points: s.pitch.threadPath, radius: s.pitch.threadRadius, name: 'soi_chi' });
    ctx.scene.add(s.thread.group);
    // tiến độ tới vạch xa (z = −52,5): tỉ lệ chiều dài cung từ z = +75
    s.thread.setProgress(s.pitch.progressAtZ(-52.5));
    s.counter = createKmCounter(facts, { id: 'zaehler_105', header: 'Spielfeldlänge', unit: 'm', from: 0, to: 'F01', t0: 0, t1: 99, count: [0, 0.01], x: 735, y: 385 });
    s.anch = () => ({ thread_tip: s.thread.tipPos.clone(), pitch_center: new THREE.Vector3(0, 0, 0) });
  }
  if (v === 'A04' || v === 'A04b') {
    s.map = createGermanyMap(ctx); ctx.scene.add(s.map.group);
    s.map.setCover(0); s.map.setSpool(1, 0);
    s.stats.map = { total: +s.map.totalLength.toFixed(3), edges: s.map.edgeCount, nodes: s.map.nodeCount, cones: s.map.coneCount, deuRings: s.map.borderRings };
    s.anch = () => s.map.anchors();
  }
  if (v === 'A05') {
    s.globe = await createGlobe(ctx, facts); ctx.scene.add(s.globe.group);
    s.globe.group.quaternion.copy(s.globe.s08Quat(20));
    s.globe.setArc({ tipDeg: kmToDeg(factValue(facts, 'F08'), facts), height: 1.10, tangle: 0.15, bead: 1, half: 1, ring: 1 });
    s.counter = createKmCounter(facts, { id: 'zaehler_19000', header: 'geschätzt bis zu', footer: 'Schätzung: {F08:lo}–{F08:hi} km', unit: 'km', from: 'F06', to: 'F08', t0: 0, t1: 99, count: [0, 0.01], scale: 0.92, right: 918, top: 292 });
    s.anch = () => s.globe.anchors();
    s.stats.globe = { tipDeg: +kmToDeg(factValue(facts, 'F08'), facts).toFixed(2), beadDeg: +kmToDeg(factValue(facts, 'F06'), facts).toFixed(2), check: [118.6, 170.7, 180].map((d) => { const g = GC(d); return [d, +g.lat.toFixed(2), +g.lon.toFixed(2)]; }) };
  }
  if (v === 'A02' || v === 'A03') {
    s.mus = await createMuscleSection(ctx); ctx.scene.add(s.mus.group);
    s.mus.update(T, { dim: 1, brackets: 1, pop: [T - 2, T - 1], capR: v === 'A02' ? 0.060 : 0.035, capDim: v === 'A03' ? 1 : 0, hair: v === 'A03' ? 1 : 0, main: v === 'A03' ? 1 : 0 });
    s.stats.muscle = { fibersInSquare: s.mus.fibersIn, capsInSquare: s.mus.capsIn, capsTotal: s.mus.capsTotal };
    s.anch = () => s.mus.anchors();
  }
  if (v === 'A06') {
    s.cir = await createCircuit(ctx); ctx.scene.add(s.cir.group);
    s.cir.update(T, { phase: 0.5 });
    s.counter = createKmCounter(facts, { id: 'zaehler_60', header: 'in Ruhe, ca.', unit: 's', from: 0, to: 'F10', minW: 360, x: 540, y: 400, t0: 0, t1: 99, valueAt: () => 0.5 * factValue(facts, 'F10') });
    s.anch = () => s.cir.anchors();
  }
  if (v === 'A07') {
    s.cyl = createCylinder(ctx); ctx.scene.add(s.cyl.group);
    s.cyl.setLevel(s.cyl.levelForLiters(5), 0, T);
    s.counter = createKmCounter(facts, { id: 'zaehler_liter', header: 'Blut', unit: 'Liter', from: 0, to: 5, minW: 360, x: 735, y: 400, t0: 0, t1: 99, count: [0, 0.01] });
    s.anch = () => s.cyl.anchors();
  }
  if (v === 'A09' || v === 'A09b') {
    s.arm = await createArmSection(ctx); s.rev = v === 'A09b' ? [1, 1, 1, 0] : [1, 1, 1, 1];
    s.arm.update(T, { reveal: s.rev });
    s.stats.arm = { levelOK: s.arm.levelOK, dropped: s.arm.dropped, meshes: s.arm.nets.map((n) => Object.keys(n.meshes).join('+')), branches: s.arm.nets.map((n) => n.branches.length) };
    s.anch = () => s.arm.anchors();
  }
  guardScene(ctx);
}

export function update(t, ctx) {
  const s = ctx.state, T = s.T;
  if (s.rig) s.rig.update(T, {});
  if (s.mus) s.mus.update(T, { dim: 1, brackets: 1, pop: [T - 2, T - 1], capR: s.v === 'A02' ? 0.060 : 0.035, capDim: s.v === 'A03' ? 1 : 0, hair: s.v === 'A03' ? 1 : 0, main: s.v === 'A03' ? 1 : 0 });
  if (s.cir) s.cir.update(T, { phase: 0.5 });
  if (s.arm) s.arm.update(T, { reveal: s.rev });
}
export function anchors(t, ctx) { return ctx.state.anch ? ctx.state.anch() : {}; }
export function overlay(g, t, ctx) { if (ctx.state.counter) ctx.state.counter.draw(g, 1, ctx); }
export function textBoxes(t, ctx) { return ctx.state.counter ? ctx.state.counter.boxes(1, ctx) : []; }
export function dispose(ctx) { ctx.state.soft?.dispose?.(); }
