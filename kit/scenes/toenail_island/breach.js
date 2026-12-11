// toenail_island / breach — "Plötzlich bricht der Berg durch die Wellen – neben einem Fischkutter": đỉnh núi trắng (mẩu móng
// nén chặt) trồi khỏi mặt Biển Bắc, nước tràn khỏi sườn thành bọt, tàu cá nhỏ bập bềnh bên cạnh. Preset orbit_small.
import * as THREE from 'three';
import { water } from '../../materials/liquid.js';
import { clamp } from '../../core/util.js';
import { H, ss, setInst, moundGeometry, chipTexture, fishingCutter, envKind, seaStub } from './common.js';

export const id = 'toenail_breach';
export const duration = 3.0;
const riseAt = (t) => ss(0.25, 1.7, t);
const BOAT = [6, 15];

export const config = {
  look: { preset: 'studio_soft', exposure: 0.78, backdrop: { floor: false }, subject: { center: [5, 3, 3], radius: 22 }, key: { dirCam: [-0.3, 0.45, -0.85], intensity: 3.0 }, rim: { intensity: 1.0 } },
  post: { ao: { intensity: 0.6 }, grain: 0.008 },
  camera: { subject: { center: [3.5, 3, 1.5], size: [20, 7, 12] }, target: [3, 3, 1],
    shots: [{ preset: 'orbit_small', from: { fillW: 0.95, azim: -32, elev: 8 }, to: { azim: 6 } }] },
  physics: (ctx) => ctx.state.physics || { metersPerUnit: 1, objects: [] },
};

export async function setup(ctx) {
  const s = ctx.state;
  const W = envKind(ctx) === 'sea' ? seaStub({ amp: 0.22 }) : water(ctx, { preset: 'sea_shallow', size: [700, 500], center: [0, -180], focus: [4, 2], bottomSize: [300, 200], bottomCenter: [0, -60], level: 0, depth: 9, seed: 31, name: 'nordsee_b', glitter: 0.5, mist: 0.5 });
  ctx.scene.add(W.group); s.water = W;
  const rm = new THREE.MeshPhysicalMaterial({ map: chipTexture(ctx, { base: '#D9CDB8', r0: 14, r1: 12, count: 2400, repeat: [8, 8] }), roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.35 });
  W.caustics(rm);
  const berg = new THREE.Mesh(moundGeometry({ radius: 8, height: 10, seed: 44, peak: 0.25, sharp: 1.7 }), rm);
  berg.name = 'berg'; berg.castShadow = true; berg.receiveShadow = true; ctx.scene.add(berg); s.berg = berg;
  const boat = fishingCutter({ length: 7.5 }); boat.rotation.y = 0.25; ctx.scene.add(boat); s.boat = boat;
  // Gischt: Tropfen, die am Rand hochgeschleudert werden (Parabel, g)
  const NS = 420;
  const spray = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), new THREE.MeshStandardMaterial({ color: '#FFFFFF', emissive: new THREE.Color('#CFE6F0'), emissiveIntensity: 0.55, roughness: 0.3, transparent: true, opacity: 0.8 }), NS);
  spray.frustumCulled = false; spray.userData.qaIgnore = spray.userData.camIgnore = spray.userData.lookIgnore = true; ctx.scene.add(spray); s.spray = spray; s.NS = NS;
  for (let k = 0; k < 6; k++) W.addDrop(Math.cos(k) * 6, Math.sin(k) * 6, 0.5 + 0.18 * k, 3.5);
  s.physics = { metersPerUnit: 1, objects: [...W.physics(), { name: 'berg', role: 'solid', support: 'none' }, { name: 'kutter', role: 'solid', support: 'none' }] };
}

export function update(t, ctx) {
  const s = ctx.state, T = t + 27;
  s.water.update(T);
  const r = riseAt(t);
  s.berg.position.y = -10.5 + 9.6 * r;
  const h = s.water.heightAt(BOAT[0], BOAT[1], T);
  const hx = s.water.heightAt(BOAT[0] + 2, BOAT[1], T) - s.water.heightAt(BOAT[0] - 2, BOAT[1], T);
  const hz = s.water.heightAt(BOAT[0], BOAT[1] + 1, T) - s.water.heightAt(BOAT[0], BOAT[1] - 1, T);
  // Bugwelle vom Berg schaukelt den Kutter stärker
  const kick = 0.6 * Math.sin(Math.max(0, t - 1.0) * 5) * Math.exp(-Math.max(0, t - 1.0) * 1.2) * ss(0.95, 1.05, t);
  s.boat.position.set(BOAT[0], h - 0.15 + 0.25 * kick, BOAT[1]);
  s.boat.rotation.set(Math.atan2(hz, 2) * 0.8 + 0.06 * kick, 0.25, -Math.atan2(hx, 4) * 0.8 + 0.1 * kick);
  for (let i = 0; i < s.NS; i++) {
    const a = H(91, i) * 6.283, rr = 4 + 4.5 * H(92, i);
    const t0 = 0.45 + 1.1 * H(93, i), v = 4 + 7 * H(94, i), vo = 1.5 + 3 * H(95, i), g = 9.81;
    const d = t - t0, y = v * d - 0.5 * g * d * d;
    const vis = d > 0 && y > -0.2;
    const size = (0.12 + 0.28 * H(96, i)) * clamp(1 - d / 1.6);
    setInst(s.spray, i, Math.cos(a) * (rr + vo * Math.max(0, d)), Math.max(-0.3, y), Math.sin(a) * (rr + vo * Math.max(0, d)), 0, 0, 0, vis ? size : 0);
  }
  s.spray.instanceMatrix.needsUpdate = true;
}

export function anchors(t, ctx) { return { berg: [0, Math.max(0.5, -10.5 + 9.6 * riseAt(t) + 7), 0] }; }
export function dispose(ctx) { ctx.state.water?.dispose?.(); ctx.state.__lqPasses?.dispose(); }
