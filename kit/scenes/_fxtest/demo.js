// _fxtest/demo — cảnh trưng bày phụ (KHÔNG nằm trong timeline của project.json; dùng projects/_fxtest/demo.json để chụp
// fx_sheet): mũi tên mô-men quanh một đai ốc thép, bong bóng nổi trong cốc, hạt hút về một điểm, vòng sóng trên mặt cầu.
import { fxFromData } from '../../fx/index.js';
import { hardLib, bevelCylinder } from '../../materials/hard.js';

export const id = '_fxtest_demo';
export const duration = 4;
export const config = {
  look: { preset: 'studio_soft', subject: { center: [0, 0.1, 0], radius: 0.4 } },
  post: { dof: false, bloom: { strength: 0.4 } },
  camera: { seed: 41, shots: [{ t0: 0, t1: 4, preset: 'drift', target: [0, 0.1, 0], subject: { center: [0, 0.1, 0], size: [0.5, 0.25, 0.3] }, from: { azim: 0, elev: 20, fill: 0.36 } }] },
};
const FX = [
  { type: 'torqueArrow', at: [-0.12, 0.06, 0], axis: [0, 1, 0], radius: 0.085, sweep: 260, start: -250, thickness: 0.0075, t0: 0.3, grow: 0.7 },
  { type: 'bubbles', at: [0.13, 0.01, 0], radius: 0.035, height: 0.2, speed: 0.12, count: 34, size: [0.004, 0.011], t0: 0 },
  { type: 'radial', at: [0.0, 0.2, 0], radius: 0.09, attract: true, count: 60, size: [0.003, 0.006], period: 1.4, t0: 0, color: '#FDE047' },
  { type: 'forceRing', at: [0.0, 0.23, 0], sphere: { center: [0, 0.2, 0], radius: 0.03 }, radius: 0.09, speed: 0.2, rings: 3, gap: 0.25, t0: 0.6, distort: 0, width: 0.0035 },
];
export async function setup(ctx) {
  const { THREE, scene } = ctx, s = ctx.state, H = hardLib(ctx);
  const st = await H.steel({ variant: 'polished', wear: 0.2 });
  s.nut = new THREE.Mesh(bevelCylinder(0.05, 0.06, 0.006, { radial: 6 }), st); s.nut.position.set(-0.12, 0, 0);
  s.glass = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.22, 64, 1, true), new THREE.MeshPhysicalMaterial({ color: '#CDEFFF', roughness: 0.05, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
  s.glass.position.set(0.13, 0.11, 0);
  s.ball = new THREE.Mesh(new THREE.SphereGeometry(0.03, 64, 48), new THREE.MeshPhysicalMaterial({ color: '#F2DA58', roughness: 0.3, clearcoat: 1 }));
  s.ball.position.set(0, 0.2, 0);
  for (const m of [s.nut, s.ball]) { m.castShadow = m.receiveShadow = true; }
  scene.add(s.nut, s.glass, s.ball);
  s.fx = fxFromData(ctx, ctx.params.fx || FX);
}
export function update(t, ctx) { ctx.state.nut.rotation.y = 0.4 * t; ctx.state.fx.update(t); }
export function anchors() { return { nut: [-0.12, 0.03, 0] }; }
export function dispose(ctx) { ctx.state.fx?.dispose(); }
