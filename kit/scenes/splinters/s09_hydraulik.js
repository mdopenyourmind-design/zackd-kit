// s09_hydraulik — S09 `hydraulik` · KHUNG CHỮ KÝ (KE_HOACH mục 4 + DUYET mục 2, 4, 6): buồng mủ lớn dần thành khoang kín sáng, vách mô viêm,
// vòm da phồng 0,14 u, mô hai bên dạt ra; BEATS.arrows: 2 mũi tên trắng viền mực ép vào vách (mag 0,3 → 1,0 trong 1,2 s);
// thanh thang 0–100 mbar (2D, x 510–910, y 556) chạy cùng pha bộ đếm 65 mbar (bộ đếm khai ở project.json, x 500–918). F09.
// Máy push_macro fill 0,46 → 0,60, azim −10° → −4°, elev 11° → 8°, đích ổ mủ, frameY 900, f/9.
import * as THREE from 'three';
import { BEATS, filmT, setupSection, SECTION_CONFIG, CHAMBER, createScaleBar, ss } from './common.js';
import { createArrowPair } from '../../fx/arrows.js';

export const id = 'splinters_hydraulik';
export const duration = 3.86;
const camera = (ctx) => ({ subject: ctx.state.sec?.subject, near: 0.02, far: 80,
  shots: [{ preset: 'push_macro', target: 'abscess', from: { fill: 0.46, azim: -10, elev: 11, frameY: 900 }, to: { fill: 0.60, azim: -4, elev: 8 }, fStop: 9, focus: 'target' }] });
export const config = { ...SECTION_CONFIG({ fStop: 9 }), camera };

export async function setup(ctx) {
  const s = ctx.state, sec = await setupSection(ctx);
  const across = new THREE.Vector3(-sec.axis.y, sec.axis.x, 0).normalize();
  s.arrows = createArrowPair(ctx, { kind: 'compress', axis: across.toArray(), color: '#FFFFFF', size: 0.2, t0: BEATS.arrows,
    at: (t) => { const p = sec.abscess.mesh.position.clone(); p.z += 0.07; return p.toArray(); },
    gap: (t) => CHAMBER.across * sec.growK + CHAMBER.wall + 0.03,
    mag: (t) => 0.3 + 0.7 * ss(BEATS.arrows, BEATS.arrows + 1.2, t) });
  ctx.scene.add(s.arrows.object3D);
  s.bar = createScaleBar({ x: 510, w: 400, t1: (ctx.params?.t0 ?? 0) + (ctx.entry?.dur ?? duration) + 1 });
}
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  s.sec.update(T); s.focusPoint.copy(s.sec.abscess.mesh.position);
  s.arrows.update(T);
}
export function overlay(g, t, ctx) { ctx.state.bar.draw(g, filmT(ctx, t), ctx); }
export function textBoxes(t, ctx) { return ctx.state.bar.boxes(filmT(ctx, t), ctx); }
export function anchors(t, ctx) { const a = ctx.state.sec.anchors(filmT(ctx, t)); return { abscess: a.abscess, splinter_tip: a.splinter_tip }; }
export function dispose(ctx) { ctx.state.soft?.dispose(); }
