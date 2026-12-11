// splinters / finger — đầu ngón trỏ + dằm (khung tạm cho S01/S13 và thử tài sản). cm.
import { filmT, createFinger, FINGER_CONFIG } from './common.js';

export const id = 'splinters_finger';
export const duration = 1.4;
export const config = FINGER_CONFIG({ camera: { shots: [{ preset: 'drift', target: 'dam_dau', from: { fill: 0.5, azim: 18, elev: 12 }, fStop: 5.6 }] } });

export async function setup(ctx) {
  const s = ctx.state;
  s.f = await createFinger(ctx);
  s.focusPoint = s.f.anchors().dam_dau.clone();
}
export function update(t, ctx) { ctx.state.soft.setTime(filmT(ctx, t)); }
export function anchors(t, ctx) { return ctx.state.f.anchors(); }
export function dispose(ctx) { ctx.state.soft?.dispose(); }
