// toenail_island / storm — "Als weißer Keratin-Schneesturm sinkt alles auf den Meeresgrund": hàng nghìn mẩu móng như bão tuyết
// rơi xuống đáy cát; mẩu chạm đáy nằm lại (vị trí cuối giải tích theo t). Preset pull_scale lùi máy lộ quy mô.
import * as THREE from 'three';
import { H, setInst, chipGeometry, chipMaterial, underwaterEnv, sandFloor, kelpGeometry, kelpMaterial } from './common.js';

export const id = 'toenail_storm';
export const duration = 3.2;
const N = 3600, X = 6, Z = 5;

export const config = {
  look: { preset: 'studio_soft', backdrop: false, subject: { center: [0, 1.5, 0], radius: 7 }, exposure: 1.0, key: { dirCam: [-0.25, 0.85, -0.45], intensity: 2.8 } },
  // DOF nông: mẩu xa nhòe như tuyết (đẹp hơn, và bớt chi tiết màu mảnh mà yuv420p làm mất — cổng PSNR)
  post: { ao: { intensity: 0.5 }, grain: 0, dof: { focus: 'subject', fStop: 2.4 } },
  camera: { subject: { center: [0, 1.6, 0], size: [3, 2.4, 3] }, target: [0, 1.3, 0],
    shots: [{ preset: 'pull_scale', from: { fill: 0.9, azim: 10, elev: 8 }, to: { fillW: 0.75 } }] },
  physics: { metersPerUnit: 1, objects: [{ name: 'sand', role: 'solid', support: 'fixed' }] },
};

export async function setup(ctx) {
  const s = ctx.state;
  s.env = underwaterEnv(ctx, { density: 0.028, surfaceY: 12 });
  const sand = sandFloor({ size: 80, seg: 160, seed: 3 }); ctx.scene.add(sand);
  const kg = kelpGeometry(1.5, 0.16), km = kelpMaterial('#3F8F4E');
  const kelp = new THREE.InstancedMesh(kg, km, 90); kelp.name = 'seetang'; kelp.castShadow = true;
  for (let i = 0; i < 90; i++) { const a = H(41, i) * 6.283, r = 3.2 + 5 * H(42, i); setInst(kelp, i, Math.cos(a) * r, 0, Math.sin(a) * r - 1, 0, H(43, i) * 6, 0, 0.6 + 0.8 * H(44, i)); }
  ctx.scene.add(kelp); s.kelp = kelp; s.km = km;
  const im = new THREE.InstancedMesh(chipGeometry(0.13, 0.6), chipMaterial(ctx, { emissiveIntensity: 0.2 }), N);
  im.name = 'schneesturm'; im.frustumCulled = false; im.castShadow = true;
  im.userData.qaIgnore = im.userData.camIgnore = im.userData.lookIgnore = true;
  ctx.scene.add(im); s.im = im;
}

export function update(t, ctx) {
  const s = ctx.state;
  s.env.update(t + 3.6);
  s.km.userData.u.uTime.value = t + 3.6;
  for (let i = 0; i < N; i++) {
    const x0 = (H(1, i) - 0.5) * 2 * X, z0 = (H(2, i) - 0.5) * 2 * Z - 1;
    const y0 = 2.2 + 9 * H(3, i), v = 1.6 + 1.2 * H(4, i);
    const tLand = (y0 - 0.03) / v;
    let x = x0 + 0.25 * Math.sin(t * 1.5 + i), z = z0 + 0.2 * Math.cos(t * 1.2 + i * 0.5), y, rx, ry, rz;
    if (t < tLand) { y = y0 - v * t; rx = 3 * t + i; ry = 2 * t + i * 0.3; rz = 1.5 * t; }
    else { x = x0 + 0.25 * Math.sin(tLand * 1.5 + i); z = z0 + 0.2 * Math.cos(tLand * 1.2 + i * 0.5); y = 0.02 + 0.02 * H(5, i); rx = Math.PI / 2 * 0 + 0.1 * H(6, i); ry = i; rz = 0.1 * H(7, i); }
    setInst(s.im, i, x, y, z, rx, ry, rz, 1);
  }
  s.im.instanceMatrix.needsUpdate = true;
}

export function anchors(t, ctx) { return { sturm: [0, 1.4, 0] }; }
