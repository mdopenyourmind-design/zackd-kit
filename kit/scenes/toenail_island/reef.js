// toenail_island / reef — "Über 80 Jahre wachsen so rund 2 Millionen Tonnen Riff": time-lapse đáy biển, rạn trắng từ mẩu móng
// lớn dần thành núi ngầm (tỉ lệ là hàm giải tích của t), ánh sáng nhấp nhô như ngày đêm trôi nhanh. Preset pull_scale.
import * as THREE from 'three';
import { H, ss, setInst, underwaterEnv, sandFloor, kelpGeometry, kelpMaterial, moundGeometry, chipTexture } from './common.js';

export const id = 'toenail_reef';
export const duration = 3.1;
const growAt = (t) => ss(0.1, 2.5, t);

export const config = {
  look: { preset: 'studio_soft', backdrop: false, subject: { center: [0, 3, 0], radius: 12 }, exposure: 1.05, key: { dirCam: [-0.3, 0.8, -0.5], intensity: 2.9 } },
  post: { ao: { intensity: 0.8 }, grain: 0.01 },
  camera: { subject: { center: [0, 3.0, 0], size: [11, 5, 9] }, target: [0, 2.6, 0],
    shots: [{ preset: 'pull_scale', from: { fill: 0.75, azim: 20, elev: 12 }, to: { fillW: 0.9 } }] },
  physics: { metersPerUnit: 1, objects: [{ name: 'riff', role: 'solid', support: 'fixed' }] },
};

export async function setup(ctx) {
  const s = ctx.state;
  s.env = underwaterEnv(ctx, { density: 0.02, surfaceY: 20, top: '#9ADCF5', mid: '#3A97C6', bottom: '#1D5F88' });
  const sand = sandFloor({ size: 160, seg: 200, seed: 9, amp: 0.15 }); ctx.scene.add(sand);
  const tex = chipTexture(ctx, { base: '#CFC2AA', r0: 12, r1: 10, count: 2600, repeat: [10, 10] });
  const rm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, color: '#FFFFFF' });
  const reef = new THREE.Mesh(moundGeometry({ radius: 7, height: 6.5, seed: 33, peak: 0.35, sharp: 1.8 }), rm);
  reef.position.y = -0.3; reef.name = 'riff'; reef.castShadow = true; reef.receiveShadow = true; ctx.scene.add(reef); s.reef = reef;
  const km = kelpMaterial('#3F8F4E');
  const kelp = new THREE.InstancedMesh(kelpGeometry(1.4, 0.18), km, 140); kelp.castShadow = true; kelp.name = 'seetang';
  for (let i = 0; i < 140; i++) { const a = H(81, i) * 6.283, r = 3 + 14 * Math.sqrt(H(82, i)); setInst(kelp, i, Math.cos(a) * r, 0, Math.sin(a) * r, 0, H(83, i) * 6, 0, 0.6 + 0.9 * H(84, i)); }
  ctx.scene.add(kelp); s.km = km; s.kelp = kelp;
}

export function update(t, ctx) {
  const s = ctx.state, g = growAt(t);
  // Zeitraffer: Wasser-Shimmer läuft 40× schneller
  s.env.update(40 * t);
  s.km.userData.u.uTime.value = 9 * t; s.km.userData.u.uCover.value = 1; s.km.userData.u.uCoverH.value = 0.2 + 1.4 * g;
  const k = 0.06 + 0.94 * g;
  s.reef.scale.set(0.35 + 0.65 * g, k, 0.35 + 0.65 * g);
}

export function anchors(t, ctx) { return { riff: [0, 0.4 + 2.6 * growAt(t), 0] }; }
