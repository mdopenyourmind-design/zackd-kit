// toenail_island / seabed — "Dort erstickt es Seetang und Fische – Schicht um Schicht": cận đáy biển, rong lay, đàn cá nhỏ;
// một lớp trắng (mẩu móng) dày dần và phủ rong từ gốc lên. Độ dày lớp là hàm giải tích của t. Preset orbit_small.
import * as THREE from 'three';
import { createNoise } from '../../core/util.js';
import { H, ss, setInst, chipGeometry, chipMaterial, underwaterEnv, sandFloor, kelpGeometry, kelpMaterial, fishGeometry, chipTexture } from './common.js';

export const id = 'toenail_seabed';
export const duration = 3.1;
const NK = 70, NF = 9, NC = 900;
const layerAt = (t) => 0.02 + 0.3 * ss(0.1, 3.0, t);

export const config = {
  look: { preset: 'studio_soft', backdrop: false, subject: { center: [0, 0.5, 0], radius: 3 }, exposure: 1.08, key: { dirCam: [-0.3, 0.8, -0.5], intensity: 2.8 } },
  post: { ao: { intensity: 0.7 }, grain: 0.01 },
  camera: { subject: { center: [0, 0.55, 0], size: [3.2, 1.3, 2.4] }, target: [0, 0.45, 0],
    shots: [{ preset: 'orbit_small', from: { fill: 0.55, azim: -30, elev: 10 }, to: { azim: 25 } }] },
  physics: { metersPerUnit: 1, objects: [{ name: 'sand', role: 'solid', support: 'fixed' }] },
};

export async function setup(ctx) {
  const s = ctx.state;
  s.env = underwaterEnv(ctx, { density: 0.09, surfaceY: 9 });
  const sand = sandFloor({ size: 60, seg: 220, seed: 5, amp: 0.05 }); ctx.scene.add(sand);
  // weiße Schicht: verformte Fläche, Höhe ~ layerAt(t) · Maske
  const nz = createNoise(17);
  const lg = new THREE.PlaneGeometry(14, 14, 160, 160); lg.rotateX(-Math.PI / 2);
  const pa = lg.attributes.position, mask = new Float32Array(pa.count);
  for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), z = pa.getZ(i); mask[i] = Math.max(0, 0.75 + 0.35 * nz.fbm2(x * 0.5, z * 0.5)) * Math.exp(-(x * x + z * z) / 60); }
  lg.setAttribute('mask', new THREE.BufferAttribute(mask, 1));
  const lm = new THREE.MeshStandardMaterial({ map: chipTexture(ctx, { base: '#CDBFA6', r0: 14, r1: 12, count: 2200, repeat: [6, 6] }), roughness: 0.7 });
  lm.userData.u = { uH: { value: 0.1 } };
  lm.onBeforeCompile = (sh) => { sh.uniforms.uH = lm.userData.u.uH; sh.vertexShader = 'attribute float mask; uniform float uH;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += mask * uH - 0.04;'); };
  lm.customProgramCacheKey = () => 'layer_v1';
  const layer = new THREE.Mesh(lg, lm); layer.name = 'schicht'; layer.receiveShadow = true; layer.castShadow = false; ctx.scene.add(layer); s.lm = lm;
  // Seetang
  const km = kelpMaterial('#3F8F4E');
  const kelp = new THREE.InstancedMesh(kelpGeometry(1.25, 0.15), km, NK); kelp.name = 'seetang'; kelp.castShadow = true;
  for (let i = 0; i < NK; i++) { const a = H(51, i) * 6.283, r = 0.25 + 2.2 * Math.sqrt(H(52, i)); setInst(kelp, i, Math.cos(a) * r, 0, Math.sin(a) * r, 0, H(53, i) * 6, 0, 0.55 + 0.6 * H(54, i)); }
  ctx.scene.add(kelp); s.km = km;
  // Fische
  const fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 });
  const fish = new THREE.InstancedMesh(fishGeometry(0.22), fm, NF); fish.name = 'fische'; fish.castShadow = true; fish.frustumCulled = false;
  fish.userData.qaIgnore = fish.userData.camIgnore = fish.userData.lookIgnore = true;
  ctx.scene.add(fish); s.fish = fish;
  // fallende Schnipsel
  const im = new THREE.InstancedMesh(chipGeometry(0.06, 0.6), chipMaterial(ctx, { emissiveIntensity: 0.4 }), NC);
  im.frustumCulled = false; im.castShadow = true; im.userData.qaIgnore = im.userData.camIgnore = im.userData.lookIgnore = true;
  ctx.scene.add(im); s.im = im;
}

export function update(t, ctx) {
  const s = ctx.state, T = t + 6.8;
  s.env.update(T);
  const lh = layerAt(t);
  s.lm.userData.u.uH.value = lh;
  s.km.userData.u.uTime.value = T; s.km.userData.u.uCover.value = 1; s.km.userData.u.uCoverH.value = lh * 2.6;
  // Fische: schwimmen quer, werden schneller und verlassen das Bild (flüchten)
  for (let i = 0; i < NF; i++) {
    const y = 0.45 + 0.5 * H(61, i), z = -0.8 + 1.6 * H(62, i), sp = 0.35 + 0.25 * H(63, i);
    const flee = ss(1.2, 3.0, t);
    const x = -1.6 + 0.4 * H(64, i) + sp * t + 2.2 * flee * flee;
    setInst(s.fish, i, x, y + 0.04 * Math.sin(T * 3 + i) + 0.4 * flee * H(65, i), z, 0, 0.2 * Math.sin(T * 2 + i), 0.08 * Math.sin(T * 6 + i), 1);
  }
  s.fish.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < NC; i++) {
    const x = (H(71, i) - 0.5) * 6, z = (H(72, i) - 0.5) * 5;
    const y0 = 0.2 + 3.4 * H(73, i), v = 0.7 + 0.4 * H(74, i);
    const tl = Math.max(0, (y0 - lh) / v);
    const y = t < tl ? y0 - v * t : lh + 0.01;
    setInst(s.im, i, x + 0.08 * Math.sin(Math.min(t, tl) * 2 + i), y, z, t < tl ? 2 * t + i : 0.1, i, t < tl ? 1.4 * t : 0.05, y < lh + 0.02 && H(75, i) < 0.6 ? 0 : 1);
  }
  s.im.instanceMatrix.needsUpdate = true;
}

export function anchors(t, ctx) { return { grund: [0, 0.4, 0] }; }
