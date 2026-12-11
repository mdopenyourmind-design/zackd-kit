// _fxtest/press — cảnh thử M11 (b): khối nhựa mềm 24 × 20 × 24 cm bị ép hai phía (cặp mũi tên ép), co theo trục x,
// phình theo y/z (giữ thể tích), đáy luôn nằm trên sàn. Lúc ép mạnh nhất: vòng sóng trên hai mặt bị ép + vòng sóng lan
// trên sàn + bụi bung ra. Nhả lực lúc 3,2 s → khối rung tắt dần. Đơn vị mét. Hiệu ứng = dữ liệu ở project.json (params.fx).
import { fxFromData } from '../../fx/index.js';
import { hardLib, bevelBox } from '../../materials/hard.js';
import { monotone, clamp } from '../../core/util.js';

export const id = '_fxtest_press';
export const duration = 4;

const W = 0.24, HH = 0.2, D = 0.24, SMAX = 0.11;
const MAG = monotone([0, 0.35, 0.9, 1.35, 2.9, 3.25, 4], [0, 0, 0.55, 1, 1, 0, 0]);
export const magAt = (t) => clamp(MAG(clamp(t, 0, 4)), 0, 1.2);
// độ ép s(t) (tỉ lệ co theo x) + rung tắt dần sau khi nhả
export function squashAt(t) {
  let s = SMAX * magAt(t) * (1 + 0.04 * Math.sin(2 * Math.PI * 1.6 * Math.max(0, t - 1.35)) * (t > 1.35 && t < 2.9 ? 1 : 0));
  if (t > 3.25) { const u = t - 3.25; s += -0.045 * Math.exp(-u / 0.22) * Math.sin(2 * Math.PI * 3.2 * u); }
  return s;
}
export function scaleAt(t) { const s = squashAt(t), sx = 1 - s, sy = 1 / Math.sqrt(sx); return [sx, sy, sy]; }
export const halfWidthAt = (t) => (W / 2) * scaleAt(t)[0];

export const config = {
  look: { preset: 'studio_soft', subject: { center: [0, 0.11, 0], radius: 0.4 } },
  post: { dof: false, bloom: { strength: 0.38 } },
  camera: {
    seed: 21,
    shots: [{ t0: 0, t1: 4, preset: 'orbit_small', target: [0, 0.12, 0], subject: { center: [0, 0.11, 0], size: [0.3, 0.24, 0.3] },
      from: { azim: -8, elev: 18, fill: 0.34 }, to: { azim: 18 } }],
  },
  physics: {
    metersPerUnit: 1,
    objects: [{ name: 'block', role: 'soft', support: 'ground' }],
  },
  text: {
    labels: [{ text: 'Druckkraft', anchor: 'druck', t0: 1.0, t1: 3.1, side: 'left' }],
  },
};

export function fxPoints(t) {
  const hw = halfWidthAt(t), hy = (HH / 2) * scaleAt(t)[1];
  return { center: [0, hy, 0], left: [-hw, hy, 0], right: [hw, hy, 0], floor: [0, 0.001, 0] };
}

export async function setup(ctx) {
  const { THREE, scene } = ctx, s = ctx.state, H = hardLib(ctx);
  const mat = await H.plastic({ color: '#E7D3AE', gloss: 0.45, scratches: 0.15 });
  s.block = new THREE.Mesh(bevelBox(W, HH, D, 0.03, { seg: 6 }), mat);
  s.block.name = 'block'; s.block.castShadow = s.block.receiveShadow = true; scene.add(s.block);
  s.mat = mat;
  s.fx = fxFromData(ctx, ctx.params.fx || [], { anchors: (t) => ({ ...fxPoints(t), mag: magAt(t), gap: halfWidthAt(t) + 0.006 }) });
}

export function update(t, ctx) {
  const s = ctx.state, sc = scaleAt(t);
  s.block.scale.set(sc[0], sc[1], sc[2]);
  s.block.position.set(0, (HH / 2) * sc[1], 0);
  s.fx.update(t);
}

export function anchors(t) {
  const hw = halfWidthAt(t), hy = (HH / 2) * scaleAt(t)[1];
  return { block: [0, hy, 0], druck: [-hw - 0.075, hy, 0] };
}

export function dispose(ctx) { ctx.state.fx?.dispose(); ctx.state.block?.geometry.dispose(); ctx.state.mat?.dispose(); }
