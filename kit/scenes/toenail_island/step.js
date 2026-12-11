// toenail_island / step — "Barfuß darüber laufen? Jeder Schritt knirscht.": bàn chân trần (mô hình CC0 model_foot của kit)
// đặt xuống mặt đảo phủ mẩu móng, gót chạm trước; mẩu dưới chân bị ép dẹt và bắn nhẹ ra ngoài (giải tích theo t). Đơn vị cm.
// Preset push_macro (M5).
import * as THREE from 'three';
import { createSoft } from '../../materials/soft.js';
import { createModelFoot } from '../../characters/model_foot.js';
import { H, ss, setInst, chipGeometry, chipMaterial, chipTexture, D2R, envKind } from './common.js';

export const id = 'toenail_step';
export const duration = 2.65;
const LAND = 1.45, FLAT = 1.75, N = 3600, AREA = 70;

export const config = {
  look: { preset: 'studio_soft', backdrop: { floor: false }, unitScale: 0.01, subject: { center: [0, 4, -4], radius: 22 } },
  post: { ao: { intensity: 0.8 }, grain: 0.008, dof: { focus: 'subject', fStop: 16 } },
  camera: { subject: { center: [-1, 5, -5], size: [12, 10, 26] }, target: [-1, 3.2, -6], near: 0.5, far: 3000,
    shots: [{ preset: 'push_macro', from: { fill: 0.42, azim: 58, elev: 17 }, to: { fill: 0.58 } }] },
  physics: (ctx) => ctx.state.physics || { metersPerUnit: 0.01, objects: [] },
};

export async function setup(ctx) {
  const s = ctx.state;
  s.soft = await createSoft(ctx);
  // trên biển (env sea_*): mặt đảo phẳng quanh chân rồi thoải xuống nước ở ~4 m → hậu cảnh là bờ có bọt + biển + chân trời
  const sea = envKind(ctx) === 'sea';
  const size = sea ? 7000 : 600, seg = sea ? 160 : 1;
  const gg = new THREE.PlaneGeometry(size, size, seg, seg); gg.rotateX(-Math.PI / 2);
  if (sea) {
    const pa = gg.attributes.position;
    for (let i = 0; i < pa.count; i++) { const r = Math.hypot(pa.getX(i), pa.getZ(i) + 150); pa.setY(i, -3.6e-4 * Math.max(0, r - 220) ** 2); }
    gg.computeVertexNormals();
  }
  const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: chipTexture(ctx, { base: '#CDBFA6', r0: 14, r1: 12, count: 2400, repeat: [30 * size / 600, 30 * size / 600] }), roughness: 0.75 }));
  ground.receiveShadow = true; ground.name = 'boden'; ctx.scene.add(ground);
  const foot = await createModelFoot(ctx, { side: 'right', soft: s.soft, tone: 'peach' });
  foot.group.rotation.set(0, 180 * D2R, 0); foot.group.position.set(0, 10.6, 0); foot.setPose('rest');
  ctx.scene.add(foot.group); s.foot = foot;
  foot.group.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(foot.group);
  s.fp = { cx: (bb.min.x + bb.max.x) / 2, cz: (bb.min.z + bb.max.z) / 2, hx: (bb.max.x - bb.min.x) / 2 * 0.8, hz: (bb.max.z - bb.min.z) / 2 * 0.92 };
  const im = new THREE.InstancedMesh(chipGeometry(1.5, 0.8), chipMaterial(ctx, { emissiveIntensity: 0.25 }), N);
  im.name = 'schnipsel_boden'; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.userData.qaIgnore = true;
  ctx.scene.add(im); s.im = im;
  s.physics = { metersPerUnit: 0.01, objects: [{ name: foot.name, role: 'soft', support: 'none' }, { name: 'boden', role: 'solid', support: 'fixed' }],
    relations: [{ a: foot.name, b: 'boden', type: 'allow_overlap', maxDepthMm: 3 }] };
}

export function update(t, ctx) {
  const s = ctx.state, f = s.foot.group, fp = s.fp;
  const d = ss(0.0, LAND, t), flat = ss(LAND - 0.1, FLAT, t);
  // Ferse zuerst: Zehen angehoben, dann flach
  f.position.set(0, 10.6 + 18 * (1 - d) * (1 - d) - 0.25 * flat, 0);
  f.rotation.set(-14 * D2R * (1 - flat), 180 * D2R, 0);
  s.soft.setTime(t);
  const press = ss(LAND - 0.05, FLAT + 0.1, t);
  for (let i = 0; i < N; i++) {
    let x = (H(1, i) - 0.5) * AREA + fp.cx, z = (H(2, i) - 0.5) * AREA * 1.2 + fp.cz;
    const ex = (x - fp.cx) / fp.hx, ez = (z - fp.cz) / fp.hz, e = Math.sqrt(ex * ex + ez * ez);
    let y = 0.25 + 0.35 * H(3, i), sc = 1, rx = (H(4, i) - 0.5) * 0.5, rz = (H(5, i) - 0.5) * 0.5;
    if (e < 1.0) { sc = 1 - 0.55 * press; y = 0.25 + (0.15 + 0.2 * H(3, i)) * (1 - press); }
    else if (e < 1.6) { const k = press * (1.6 - e) / 0.6; const dx = ex / (e || 1), dz = ez / (e || 1); x += dx * 1.6 * k; z += dz * 1.6 * k; y += 0.9 * k * Math.sin(Math.PI * ss(LAND, FLAT + 0.3, t)); rx += 0.9 * k; }
    setInst(s.im, i, x, y, z, rx, H(6, i) * 6.28, rz, sc);
  }
  s.im.instanceMatrix.needsUpdate = true;
}

export function anchors(t, ctx) { return { fuss: [-1, 3, -6] }; }
export function dispose(ctx) { ctx.state.soft?.dispose(); }
