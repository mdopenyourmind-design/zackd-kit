// toenail_island / sink — "Und schwimmen? Fehlanzeige. Keratin ist dichter als Salzwasser.": dưới mặt nước, một mẩu móng lớn
// (vật liệu keratin của kit) chìm lắc lư giữa hàng trăm mẩu khác; bọt khí nhỏ đi lên. Preset follow_lead bám mẩu chính.
import * as THREE from 'three';
import { createSoft } from '../../materials/soft.js';
import { H, setInst, chipGeometry, chipMaterial, underwaterEnv } from './common.js';

export const id = 'toenail_sink';
export const duration = 3.6;
const N = 900, BOX = 5;

// mẩu chính: chìm với vận tốc cuối, lắc ngang (giải tích)
export function leadPos(t) {
  return [0.18 * Math.sin(t * 2.1), 1.2 - 0.62 * t + 0.03 * Math.sin(t * 4.2), 0.1 * Math.sin(t * 1.6 + 1)];
}

export const config = {
  look: { preset: 'studio_soft', backdrop: false, subject: { center: [0, 0, 0], radius: 3 }, exposure: 1.05, key: { dirCam: [-0.2, 0.9, -0.3], intensity: 2.6 } },
  post: { ao: { intensity: 0.3 }, grain: 0.01, dof: { focus: 'subject', fStop: 8 } },
  camera: { analyticAnchors: true, subject: 'leitmong', target: 'keratin',
    shots: [{ preset: 'follow_lead', from: { dist: 1.15, elev: 6, azim: -14 }, to: { dist: 1.0 } }] },
  physics: { metersPerUnit: 1, objects: [{ name: 'leitmong', role: 'solid', support: 'none' }] },
};

export async function setup(ctx) {
  const s = ctx.state;
  s.env = underwaterEnv(ctx, { density: 0.12, surfaceY: 4.5 });
  s.soft = await createSoft(ctx);
  const lead = new THREE.Mesh(chipGeometry(0.22, 1.6), s.soft.keratin({ bed: null, thickness: 0.6, gloss: 0.55 }));
  lead.name = 'leitmong'; lead.castShadow = true; ctx.scene.add(lead); s.lead = lead;
  const im = new THREE.InstancedMesh(chipGeometry(0.07, 0.7), chipMaterial(ctx, { emissiveIntensity: 0.35 }), N);
  im.name = 'schnipsel'; im.frustumCulled = false; im.userData.qaIgnore = im.userData.camIgnore = im.userData.lookIgnore = true;
  ctx.scene.add(im); s.im = im;
  // Luftbläschen (steigen auf, wackeln)
  const bm = new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', transmission: 0.0, transparent: true, opacity: 0.35, roughness: 0.05, clearcoat: 1, depthWrite: false });
  const bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 10), bm, 70); bub.frustumCulled = false;
  bub.userData.qaIgnore = bub.userData.camIgnore = bub.userData.lookIgnore = true; ctx.scene.add(bub); s.bub = bub;
}

export function update(t, ctx) {
  const s = ctx.state;
  s.env.update(t);
  const p = leadPos(t);
  s.lead.position.set(p[0], p[1], p[2]);
  s.lead.rotation.set(0.5 + 0.35 * Math.sin(t * 2.1), 0.8 + 0.4 * t, 0.25 * Math.sin(t * 1.7));
  const yc = p[1];
  for (let i = 0; i < N; i++) {
    const v = 0.45 + 0.35 * H(3, i);
    const x = (H(1, i) - 0.5) * BOX * 1.6, z = (H(2, i) - 0.5) * BOX - 1.2;
    let y = (H(4, i) - 0.5) * BOX * 1.4 - v * t; // relativ, dann um die Kamera wickeln
    const span = BOX * 1.4; y = ((y - yc + span / 2) % span + span) % span - span / 2 + yc;
    const near = Math.hypot(x - p[0], (y - p[1]) * 1.3, z - p[2]);
    setInst(s.im, i, x + 0.05 * Math.sin(t * 2 + i), y, z, 2.1 * t * (0.5 + H(5, i)) + i, 1.3 * t + i * 0.7, 0.9 * t + i * 0.3, near < 0.28 ? 0 : 1);
  }
  s.im.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < 70; i++) {
    const r = 0.006 + 0.012 * H(8, i), sp = 0.5 + 0.4 * H(9, i);
    const x = (H(6, i) - 0.5) * 3, z = (H(7, i) - 0.5) * 2 - 0.6;
    let y = (H(10, i) - 0.5) * 4 + sp * t; y = ((y - yc + 2) % 4 + 4) % 4 - 2 + yc;
    setInst(s.bub, i, x + 0.03 * Math.sin(t * 5 + i), y, z, 0, 0, 0, r);
  }
  s.bub.instanceMatrix.needsUpdate = true;
}

export function anchors(t, ctx) {
  const p = leadPos(t);
  return { keratin: p, wasser: [p[0] + 0.05, p[1] + 0.09, p[2] - 0.02] };   // máy cách ~1 đv, fov hẹp → lệch nhỏ đã đủ xa trên hình
}
export function dispose(ctx) { ctx.state.soft?.dispose(); }
