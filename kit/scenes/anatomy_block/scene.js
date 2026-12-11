// anatomy_block — cảnh giải phẫu DÙNG CHUNG, khai hoàn toàn bằng dữ liệu (M9).
// Mục timeline: { "scene": "anatomy_block", "params": { "anatomy": { block, hairs, vessels, foreign, abscess, inflame, swell, sweat, cut, focus },
//                                                          "camera": { …shot M5… }, "look": "macro_wet", "fStop": 9 } }
// Không có params.anatomy → dùng DEFAULT_SPEC bên dưới (dằm gỗ + viêm + ổ mủ). Xem kit/anatomy/README.md.
import { buildAnatomy } from '../../anatomy/anatomy.js';

export const id = 'anatomy_block';
export const duration = 5;

export const DEFAULT_SPEC = {
  seed: 11,
  block: { layers: { corneum: 0.018, epidermis: 0.085, dermis: 0.62, fat: 0.5, muscle: 0.22 } },
  hairs: { seed: 31, face: [{ x: -0.55, tilt: -10 }, { x: 0.42, tilt: 12, shafts: 2 }], top: { count: 18 } },
  foreign: { type: 'splinter', entry: [0.02], angle: 32, t0: 0.4, t1: 1.3 },
  abscess: { radius: 0.11, t0: 1.8, t1: 4.8 },
  inflame: { t0: 1.0, t1: 4.6 },
  swell: { at: 'entry', t0: 1.2, t1: 4.8 },
  vessels: { seed: 7, face: { embed: 0.45 }, layers: ['dermis', 'fat'], trunks: [{ kind: 'artery', radius: 0.035, at: 0.22 }, { kind: 'vein', radius: 0.045, at: 0.1 }] },
  focus: 'abscess',
};

export const config = {
  look: { preset: 'macro_wet' },
  post: { dof: { focus: (t, ctx) => ctx.state.focusPoint, fStop: 5.6 }, ao: { intensity: 0.95, radius: 0.09, radius2: 0.022 }, grain: 0.005 },
  camera: { preset: 'drift', subject: { center: [0, 1.25, 0.3], size: [1.4, 1.1, 0.4] }, target: [0, 1.25, 0.3] },
  subject: (t, ctx) => ctx.state.subjectBox,
  physics: (ctx) => (ctx.state.anat ? ctx.state.anat.physics() : []),
};

export async function setup(ctx) {
  const spec = ctx.params.anatomy || DEFAULT_SPEC;
  const s = ctx.state;
  s.anat = await buildAnatomy(ctx, spec);
  s.focusPoint = s.anat.focusAt(0).clone();
  const sb = spec.subject || { center: [0, 1.2, s.anat.block.Z1], size: [1.2, 1.0, 0.3] };
  s.subjectBox = [[sb.center[0] - sb.size[0] / 2, sb.center[1] - sb.size[1] / 2, sb.center[2] - sb.size[2] / 2], [sb.center[0] + sb.size[0] / 2, sb.center[1] + sb.size[1] / 2, sb.center[2] + sb.size[2] / 2]];
  ctx.camera.near = 0.02; ctx.camera.far = 80;
}

export function update(t, ctx) {
  const s = ctx.state;
  s.anat.update(t);
  s.focusPoint.copy(s.anat.focusAt(t));
}

export function anchors(t, ctx) {
  const a = ctx.state.anat.anchors(), sel = ctx.params.anchors;
  if (!sel) return a;
  const out = {}; for (const k of sel) if (a[k]) out[k] = a[k];
  return out;
}

export function dispose(ctx) {
  ctx.state.anat?.cut?.dispose();
  ctx.state.soft?.dispose();
  ctx.scene.traverse((o) => { if (o.isMesh) o.geometry?.dispose(); });
}
