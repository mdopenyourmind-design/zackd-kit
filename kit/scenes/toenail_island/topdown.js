// toenail_island / topdown — "Auf flacher Sandbank: rund 40 Bundesliga-Felder – gut ein Drittel von Helgolands Nachbar Düne": nhìn từ trên,
// đảo trắng nằm trên bãi cát ngầm (nước nông lộ cát), 40 sân bóng (8 × 5, mỗi sân 105 × 68 m) hiện dần phủ mặt đảo để so quy mô.
// Đơn vị: 1 = 10 m. Preset rise_topdown (M5).
import * as THREE from 'three';
import { water } from '../../materials/liquid.js';
import { makeCanvas, clamp } from '../../core/util.js';
import { H, ss, setInst, moundGeometry, chipTexture, envKind, seaStub, shoreOverlay } from './common.js';

export const id = 'toenail_topdown';
export const duration = 4.55;
const PW = 10.5, PH = 6.8, GAP = 0.5, NX = 8, NY = 5;   // 40 sân (F07, Annahme dày 3 m) — bản cũ 10 × 7 = 70
const GW = NX * PW + (NX - 1) * GAP, GH = NY * PH + (NY - 1) * GAP;   // ≈ 87,5 × 36 (×10 m)
const TOP = 1.6;   // Plateauhöhe (16 m) — minh hoạ
const ISLE_K = 0.62;   // đảo thu nhỏ theo 40 sân (≈ 0,29 km² phần phẳng)

export const config = {
  look: { preset: 'studio_soft', exposure: 0.9, backdrop: { floor: false }, subject: { center: [0, 1, 0], radius: 75 }, key: { dirCam: [-0.35, 0.6, -0.7], intensity: 3.0 } },
  post: { ao: { intensity: 0.5 }, grain: 0.008 },
  camera: { subject: { center: [0, 0.8, 0], size: [GW + 14, 3, GH + 14] }, target: [0, 0.8, 0], near: 10, far: 30000,
    shots: [{ preset: 'rise_topdown', from: { fillW: 0.98, azim: 0, elev: 24 }, to: { elev: 52 } }] },
  physics: (ctx) => ctx.state.physics || { metersPerUnit: 10, objects: [] },
};

function pitchTexture(ctx) {
  const { canvas, g } = makeCanvas(420, 272);
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#3FA34D' : '#47B256'; g.fillRect(i * 35, 0, 35, 272); }
  g.strokeStyle = '#FFFFFF'; g.lineWidth = 4;
  g.strokeRect(8, 8, 404, 256); g.beginPath(); g.moveTo(210, 8); g.lineTo(210, 264); g.stroke();
  g.beginPath(); g.arc(210, 136, 36, 0, Math.PI * 2); g.stroke();
  g.strokeRect(8, 72, 64, 128); g.strokeRect(348, 72, 64, 128);
  return ctx.canvasTexture(canvas, { srgb: true });
}

export async function setup(ctx) {
  const s = ctx.state;
  // flache Sandbank: Wassertiefe klein nahe der Insel (Sand schimmert durch), tiefer außen
  const depth = (x, z) => { const r = Math.hypot(x / 1.25, z) ; return clamp(0.12 + 0.012 * Math.max(0, r - 55) + 0.0006 * Math.max(0, r - 55) ** 2, 0.12, 4); };
  const sea = envKind(ctx) === 'sea';
  const W = sea ? seaStub() : water(ctx, { preset: 'sea_shallow', size: [2000, 2000], center: [0, -300], focus: [0, 0], bottomSize: [600, 600], bottomCenter: [0, -60], level: 0, depth, seed: 41, name: 'nordsee_t', glitter: 0.25, mist: 0.6 });
  ctx.scene.add(W.group); s.water = W;
  const itex = chipTexture(ctx, { base: '#E2D8C6', r0: 12, r1: 10, count: 2400, repeat: [14, 14] });
  const im = new THREE.MeshStandardMaterial({ map: itex, emissiveMap: itex, emissive: new THREE.Color('#FFFFFF'), emissiveIntensity: sea ? 0.12 : 0.45, roughness: 0.8 });
  const isle = new THREE.Mesh(moundGeometry({ radius: 70, height: TOP + 0.5, seed: 52, sharp: 5, seg: 200, detail: 0.03 }), im);
  isle.scale.set(1.12 * ISLE_K, 1, 0.78 * ISLE_K); isle.position.y = -0.4; isle.name = 'insel'; isle.castShadow = true; isle.receiveShadow = true;
  ctx.scene.add(isle); s.isle = isle;
  // trên biển kit/env (shot khai contact: false): vầng nước nông + bọt bờ tự dựng từ bản đồ độ cao của đảo (bãi cát nông)
  // AO màn hình trên mặt biển nhìn từ ~2 km tạo ô vuông mờ → tắt AO riêng shot này khi ở biển
  if (sea && !(ctx.postOverride && ctx.postOverride.__m5)) ctx.postOverride = { ...(ctx.postOverride || {}), ao: false };
  if (sea) { isle.userData.waterContact = false; s.shore = shoreOverlay(isle, { seaY: 0, deep: 1.2, reach: 22, band: 0.09, opacity: 0.8, noiseScale: 0.6 }); ctx.scene.add(s.shore.mesh); }
  const ptex = pitchTexture(ctx);
  const pm = new THREE.MeshStandardMaterial({ map: ptex, emissiveMap: ptex, emissive: new THREE.Color('#FFFFFF'), emissiveIntensity: sea ? 0.08 : 0.4, roughness: 0.9 });
  const pitches = new THREE.InstancedMesh(new THREE.PlaneGeometry(PW, PH).rotateX(-Math.PI / 2), pm, NX * NY);
  pitches.name = 'felder'; pitches.receiveShadow = true; pitches.userData.qaIgnore = true; ctx.scene.add(pitches); s.pitches = pitches;
  s.physics = { metersPerUnit: 10, objects: [...W.physics(), { name: 'insel', role: 'solid', support: 'none' }] };
}

export function update(t, ctx) {
  const s = ctx.state;
  s.water.update(t + 30);
  s.shore?.update(t);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const k = j * NX + i;
    const order = (i + j * 0.7 + 3 * H(7, k)) / (NX + NY * 0.7 + 3);
    const a = ss(1.2 + 1.6 * order, 1.45 + 1.6 * order, t);
    const x = -GW / 2 + PW / 2 + i * (PW + GAP), z = -GH / 2 + PH / 2 + j * (PH + GAP);
    setInst(s.pitches, k, x, TOP + 0.12 + 0.4 * (1 - a), z, 0, 0, 0, a);
  }
  s.pitches.instanceMatrix.needsUpdate = true;
}

export function anchors(t, ctx) { return { insel: [GW * 0.28, TOP, -GH * 0.2] }; }
export function dispose(ctx) { ctx.state.shore?.dispose(); ctx.state.water?.dispose?.(); ctx.state.__lqPasses?.dispose(); }
