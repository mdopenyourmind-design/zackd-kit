// s01_hook — S01 `hook` (KE_HOACH mục 4 + DUYET mục 1): MACRO đầu ngón trỏ dựng đứng, dằm gỗ nhô ở (540, 800) ngay khung 0.
// Máy hook_snap (đích dam_dau, FINGER_CAM: đầu ngón ≈ 660 px, f/16): +13 % trong 0,4 s, tổng +18 %, azim +3°, elev −1°.
// Ngón "thở" 0,3 mm ở 1,2 Hz; quầng ửng đập 0,50 ↔ 0,60. Khung 0 = khung cuối S13 (light_loop.js dùng cùng FINGER_CAM).
import * as THREE from 'three';
import { filmT, createFinger, FINGER_CONFIG, FINGER_CAM, FINGER_SUBJECT } from './common.js';

export const id = 'splinters_hook';
export const duration = 1.42;
const camera = { subject: { ...FINGER_SUBJECT }, near: 0.3, far: 3000,
  // DUYET_NHAP mục 9: snap +18 % dồn vào 0,30–0,55 s rồi giữ; 3 khung cuối lia xuống (nhoè hướng) nối cú lặn S02
  shots: [{ preset: 'custom', target: 'dam_dau', from: { fill: FINGER_CAM.fill, azim: FINGER_CAM.azim, elev: FINGER_CAM.elev, frameY: 800 }, fStop: FINGER_CAM.fStop, focus: 'target',
    keys: [{ s: 0 }, { s: 0.30, mFill: 1.0 }, { s: 0.55, mFill: 1.16, dAzim: 2.2, dElev: -0.6 }, { at: 1, mFill: 1.19, dAzim: 3, dElev: -1 }],
    limits: false, whipOut: { dir: 'down', dur: 0.05, deg: 5 } }] };
export const config = { ...FINGER_CONFIG({ post: { motion: { whip: true, maxPx: 60 } } }), camera };

export async function setup(ctx) {
  const s = ctx.state;
  s.f = await createFinger(ctx);
  s.objs = [s.f.hand.group, s.f.splinter, s.f.flush, s.f.shadow];
  s.base = s.objs.map((o) => o.position.clone());
  s.focusPoint = s.f.anchors().dam_dau.clone();
}
const breath = (t) => 0.03 * Math.sin(2 * Math.PI * 1.2 * t);   // cm, khung 0 = 0
export function update(t, ctx) {
  const s = ctx.state, dy = breath(t);
  s.objs.forEach((o, i) => { o.position.copy(s.base[i]); o.position.y += dy; });
  s.f.setFlush((0.55 + 0.05 * Math.sin(2 * Math.PI * 1.2 * t)) / 0.55);
  s.focusPoint.copy(s.f.anchors().dam_dau); s.focusPoint.y += dy;
  s.soft.setTime(filmT(ctx, t));
}
export function anchors(t, ctx) { const a = ctx.state.f.anchors().dam_dau.clone(); a.y += breath(t); return { dam_dau: a }; }
export function dispose(ctx) { ctx.state.soft?.dispose(); }
