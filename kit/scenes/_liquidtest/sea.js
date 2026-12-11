// _liquidtest / sea — cảnh (a): hòn sỏi rơi tự do xuống mặt biển nông (preset sea_shallow), hố lõm → vương miện → giọt bay
// parabol → cột Worthington → vòng sóng lan. Đơn vị: mét (metersPerUnit 1, g = 9,80665). Máy thấp 9°, chân trời ở dải nhãn.
import * as THREE from 'three';
import { water } from '../../materials/liquid.js';
import { splash } from '../../fx/splash.js';
import { createNoise, clamp } from '../../core/util.js';

export const id = '_liquidtest_sea';
export const duration = 4;

const T0 = 0.85, R = 0.12, G = 9.80665, U = G * T0, Y0 = 0;
const TD = 0.085, VS = 0.22;                    // trong nước: hằng thời gian cản, tốc độ chìm cuối
const Y_TOP = Y0 + 0.5 * G * T0 * T0;

function pebbleY(t) {
  if (t <= T0) return Y_TOP - 0.5 * G * t * t;
  const s = t - T0;
  return Y0 - (VS * s + (U - VS) * TD * (1 - Math.exp(-s / TD)));
}

export const config = {
  look: { preset: 'studio_soft', exposure: 0.74, backdrop: { floor: false }, subject: { center: [0, 0.25, 0], radius: 1.0 }, key: { dirCam: [-0.1, 0.33, -0.94], intensity: 3.2 }, rim: { intensity: 1.2 } },
  post: { ao: { intensity: 0.5 }, grain: 0.008 },
  camera: { subject: { center: [0, 0.3, 0], size: [1.1, 0.9, 1.1] }, target: [0, 0.28, 0], shots: [{ preset: 'drift', from: { dist: 4.4, elev: 8.5, azim: 0 }, to: { dist: 4.1 } }] },
  physics: (ctx) => ctx.state.physics || { metersPerUnit: 1, objects: [] },
};

export async function setup(ctx) {
  const s = ctx.state;
  const depth = (x, z) => clamp(1.95 - 0.33 * z + 0.08 * Math.sin(x * 0.7), 0.55, 4.2);
  const W = water(ctx, { preset: 'sea_shallow', size: [160, 120], center: [0, -50], focus: [0, 0], bottomSize: [90, 60], bottomCenter: [0, -20], level: Y0, depth, seed: 3, name: 'bien' });
  ctx.scene.add(W.group);
  s.water = W;

  // sỏi: ellipsoid méo theo nhiễu, ướt vừa
  const nz = createNoise(91);
  const g = new THREE.IcosahedronGeometry(1, 5), pa = g.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
    const k = 1 + 0.07 * nz.noise3(x * 1.6, y * 1.6, z * 1.6) + 0.015 * nz.noise3(x * 6, y * 6, z * 6);
    pa.setXYZ(i, x * k * R * 1.12, y * k * R * 0.82, z * k * R * 1.0);
  }
  g.computeVertexNormals();
  const pm = new THREE.MeshPhysicalMaterial({ color: '#8F8578', roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.18 });
  W.caustics(pm);
  const peb = new THREE.Mesh(g, pm); peb.name = 'soi'; peb.castShadow = true; peb.receiveShadow = true;
  ctx.scene.add(peb);
  s.peb = peb;

  const S = splash(ctx, { at: [0, Y0, 0], t0: T0, radius: R, speed: U, seed: 5, water: W, name: 'splash' });
  ctx.scene.add(S.group);
  s.splash = S;

  s.physics = {
    metersPerUnit: 1,
    objects: [
      ...W.physics(),
      { name: 'soi', role: 'solid', support: 'none', freeFall: [[0, T0]] },
      ...S.physics(),
    ],
  };
}

export function update(t, ctx) {
  const s = ctx.state;
  s.water.update(t);
  s.splash.update(t);
  s.peb.position.set(0, pebbleY(t), 0);
  s.peb.rotation.set(0.35 + 1.1 * Math.min(t, T0) + 0.25 * Math.max(0, t - T0), 0.6 + 0.7 * Math.min(t, T0), 0.2);
}

export function anchors(t, ctx) { return { splash: [0, 0.05, 0] }; }

export function dispose(ctx) { ctx.state.water?.dispose(); ctx.state.__lqPasses?.dispose(); }
