// blood_vessels / _tam.js — CẢNH TẠM cho shot chưa dựng (giai đoạn 1). Chỉ đặt tài sản của common.js ở tư thế tĩnh để bản nháp chạy
// qua mọi cổng; build_project.mjs tự thay bằng file shot thật (s01_hook.js …) ngay khi file đó có. Không dùng cho phim cuối.
//   params.tam = 'hand' | 'pitch' | 'arm' | 'muscle' | 'map' | 'globe' | 'cylinder' | 'circuit'; params.camera = cú máy tĩnh.
import * as THREE from 'three';
import { BEATS, LOOK, filmT, loadFacts, factValue, kmToDeg, guardScene, createHandRig, createPitch, createThread, createArmSection,
  createMuscleSection, createGermanyMap, createGlobe, createCylinder, createCircuit } from './common.js';

export const id = 'blood_vessels_tam';
export const duration = 3;
export const config = { ...LOOK('globe'), camera: 'drift' };

export async function setup(ctx) {
  const s = ctx.state, k = ctx.params.tam || 'hand', facts = await loadFacts(ctx);
  s.k = k;
  if (k === 'hand') { s.a = await createHandRig(ctx); s.anch = () => ({ palm: s.a.anchors().palm }); }
  if (k === 'pitch') { s.a = createPitch(ctx); ctx.scene.add(s.a.group); s.t = createThread(ctx, { points: s.a.threadPath, radius: s.a.threadRadius }); ctx.scene.add(s.t.group); s.t.setProgress(s.a.progressAtZ(-52.5)); s.anch = () => ({ pitch: new THREE.Vector3(0, 0, 0) }); }
  if (k === 'arm') { s.a = await createArmSection(ctx); s.anch = () => ({ block_face: s.a.anchors().block_face }); }
  if (k === 'muscle') { s.a = await createMuscleSection(ctx); ctx.scene.add(s.a.group); s.a.update(99, { dim: 1, brackets: 1, pop: [0, 1], capR: 0.06 }); s.anch = () => ({ square_center: s.a.anchors().square_center }); }
  if (k === 'map') { s.a = createGermanyMap(ctx); ctx.scene.add(s.a.group); s.a.setCover(1); s.anch = () => ({ germany_center: s.a.anchors().germany_center }); }
  if (k === 'globe') { s.a = await createGlobe(ctx, facts); ctx.scene.add(s.a.group); s.a.group.quaternion.copy(s.a.s08Quat(20)); s.a.setArc({ tipDeg: kmToDeg(factValue(facts, 'F08'), facts), height: 1.1, tangle: 0.15, half: 1, ring: 1 }); s.anch = () => ({ erde: new THREE.Vector3(0, 0, 0) }); }
  if (k === 'cylinder') { s.a = createCylinder(ctx); ctx.scene.add(s.a.group); s.a.setLevel(s.a.levelForLiters(5)); s.anch = () => ({ surface: s.a.anchors().surface }); }
  if (k === 'circuit') { s.a = await createCircuit(ctx); ctx.scene.add(s.a.group); s.anch = () => ({ heart: s.a.anchors().heart }); }
  guardScene(ctx);
}
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  if (s.k === 'hand') s.a.update(T, {});
  if (s.k === 'arm') s.a.update(T, {});
  if (s.k === 'circuit') s.a.update(T, { phase: ((T - BEATS.pumpt) / (BEATS.durch - BEATS.pumpt) % 1 + 1) % 1 });
}
export function anchors(t, ctx) { return ctx.state.anch ? ctx.state.anch() : {}; }
export function dispose(ctx) { ctx.state.soft?.dispose?.(); }
