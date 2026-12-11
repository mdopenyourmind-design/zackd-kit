// toenail_island / fall — mẩu móng (phóng to cho đọc được) rơi tự do xuống mặt Biển Bắc: hố lõm, vương miện, cột nước, vòng sóng.
// Dựa trên cách dùng water() + splash() của kit (M8). Đơn vị mét, g = 9,80665. Máy thấp sát mặt nước (preset drift của M5).
import * as THREE from 'three';
import { water } from '../../materials/liquid.js';
import { splash } from '../../fx/splash.js';
import { createSoft } from '../../materials/soft.js';
import { clamp } from '../../core/util.js';
import { chipGeometry, envKind, seaStub } from './common.js';

export const id = 'toenail_fall';
export const duration = 1.4;

const T0 = 0.62, R = 0.11, G = 9.80665, U = G * T0, Y0 = 0;
const TD = 0.09, VS = 0.18;
const Y_TOP = Y0 + 0.5 * G * T0 * T0;
function chipY(t) {
  if (t <= T0) return Y_TOP - 0.5 * G * t * t;
  const s = t - T0;
  return Y0 - (VS * s + (U - VS) * TD * (1 - Math.exp(-s / TD)));
}

export const config = {
  look: { preset: 'studio_soft', exposure: 0.72, backdrop: { floor: false }, subject: { center: [0, 0.25, 0], radius: 1.0 }, key: { dirCam: [-0.1, 0.33, -0.94], intensity: 3.2 }, rim: { intensity: 1.2 } },
  post: { ao: { intensity: 0.5 }, grain: 0.008 },
  camera: { subject: { center: [0, 0.3, 0], size: [1.1, 0.9, 1.1] }, target: [0, 0.32, 0], shots: [{ preset: 'drift', from: { dist: 3.6, elev: 7, azim: 10 }, to: { dist: 3.3 } }] },
  physics: (ctx) => ctx.state.physics || { metersPerUnit: 1, objects: [] },
};

export async function setup(ctx) {
  const s = ctx.state;
  s.soft = await createSoft(ctx);
  const depth = (x, z) => clamp(2.4 - 0.3 * z + 0.08 * Math.sin(x * 0.7), 0.8, 4.5);
  const sea = envKind(ctx) === 'sea';   // biển do kit/env vẽ (bọt + gợn chỗ mẩu móng chạm nước tự động) → không dựng water() gần
  const W = sea ? seaStub() : water(ctx, { preset: 'sea_shallow', size: [160, 120], center: [0, -50], focus: [0, 0], bottomSize: [90, 60], bottomCenter: [0, -20], level: Y0, depth, seed: 13, name: 'nordsee', absorb: [0.55, 0.16, 0.12], glitter: 0.6 });
  ctx.scene.add(W.group);
  s.water = W;
  const m = s.soft.keratin({ bed: null, thickness: 0.6, gloss: 0.55 });
  W.caustics(m);
  const chip = new THREE.Mesh(chipGeometry(0.34, 1.5), m);
  chip.name = 'mong_roi'; chip.castShadow = true; chip.receiveShadow = true;
  ctx.scene.add(chip);
  s.chip = chip;
  const S = splash(ctx, { at: [0, Y0, 0], t0: T0, radius: R, speed: U, seed: 9, water: sea ? undefined : W, name: 'splash' });
  ctx.scene.add(S.group);
  s.splash = S;
  // cửa sổ freeFall của splash() có thể vượt độ dài shot (1,4 s) → kẹp vào [0, dur] (vòng tạm, ghi ở "Kit cần bổ sung")
  const D = ctx.entry?.dur ?? duration;
  const clampFF = (o) => (o.freeFall ? { ...o, freeFall: o.freeFall.map(([a, b]) => [Math.max(0, a), Math.min(D, b)]).filter(([a, b]) => b - a > 0.05) } : o);
  s.physics = { metersPerUnit: 1, objects: [...W.physics(), { name: 'mong_roi', role: 'solid', support: 'none', freeFall: [[0, T0]] }, ...S.physics().map(clampFF)] };
}

export function update(t, ctx) {
  const s = ctx.state;
  s.water.update(t);
  s.splash.update(t);
  s.soft.setTime(t);
  s.chip.position.set(0, chipY(t) + 0.02, 0);
  s.chip.rotation.set(0.9 + 2.4 * Math.min(t, T0) + 0.3 * Math.max(0, t - T0), 0.4 + 1.9 * Math.min(t, T0), 0.25 + 0.8 * Math.min(t, T0));
}

export function anchors(t, ctx) { return { splash: [0, 0.05, 0] }; }

export function dispose(ctx) { ctx.state.water?.dispose?.(); ctx.state.__lqPasses?.dispose(); ctx.state.soft?.dispose(); }
