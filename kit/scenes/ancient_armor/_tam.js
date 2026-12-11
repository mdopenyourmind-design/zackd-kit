// ancient_armor / _tam.js — CẢNH TẠM cho shot chưa dựng (giai đoạn 1). Chỉ đặt tài sản của common.js ở tư thế tĩnh để bản nháp chạy
// qua mọi cổng; build_project.mjs tự thay bằng file shot thật ngay khi file đó có. Không dùng cho phim cuối.
//   params.tam = 'section' | 'stand' | 'dark' | 'mail' | 'swatch' | 'flight'; params.camera = cú máy tĩnh. Look: _tam_<sân khấu>.js.
import { BEATS, V0, LOOP_SPIN, filmT, guardScene, createSectionStage, createStandStage, createFlightStage, createMail } from './common.js';

export const id = 'ancient_armor_tam';
export const duration = 3;
export const config = { camera: 'drift' };

export async function setup(ctx) {
  const s = ctx.state, k = ctx.params.tam || 'stand';
  s.k = k;
  if (k === 'section') { s.a = await createSectionStage(ctx, { shards: false }); s.anch = () => ({ plate_front: s.a.section.anchors().plate_front }); }
  if (k === 'stand' || k === 'dark') { s.a = await createStandStage(ctx, { era: k === 'dark' ? 'spaet16' : 'blank15', footprint: false }); s.anch = () => ({ hit: s.a.anchors().hit }); }
  if (k === 'mail') { s.a = await createStandStage(ctx, { era: null, mail: true, footprint: false }); s.anch = () => ({ chest: s.a.bust.surface(0, 3, 1.1) }); }
  if (k === 'swatch') { s.a = await createMail(ctx, { shape: 'swatch' }); ctx.scene.add(s.a.group); s.anch = () => ({ hole: s.a.group.position.clone() }); }
  if (k === 'flight') { s.a = await createFlightStage(ctx, { muzzle: false, ring: false }); s.anch = () => ({ bullet_center: s.a.anchors().bullet_center }); }
  guardScene(ctx);
}
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  if (s.k === 'section') s.a.set({ k: 0, tipX: -3.5, spin: 2 * Math.PI * LOOP_SPIN * T, gaugeAlpha: 0 });
  if (s.k === 'flight') { s.a.bullet.setSpin(2 * Math.PI * 2.2 * T); s.a.lines.update(T, { t0: BEATS.s09, boostAt: BEATS.trifft }); }
}
export function anchors(t, ctx) { return ctx.state.anch ? ctx.state.anch() : {}; }
