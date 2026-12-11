// splinters / assets / finger_assets — ảnh kiểm A05 (khung 0), A06 (khung cuối S13), A15 (mảnh gỗ S13 lúc chạm). cm.
import * as THREE from 'three';
import { BEATS, filmT, createFinger, FINGER_CONFIG, plankMesh } from '../common.js';

export const id = 'splinters_finger_assets';
export const duration = 1;
export const config = FINGER_CONFIG();

export async function setup(ctx) {
  const s = ctx.state, v = ctx.params.view || 'A05';
  s.f = await createFinger(ctx);
  s.focusPoint = s.f.anchors().dam_dau.clone();
  if (v === 'A15') {
    s.plank = plankMesh(ctx, { w: 6, h: 0.5, d: 3 });
    // mảnh gỗ nằm ngang từ mép trái, đầu phải (góc bo + xơ) chạm chân dằm lúc BEATS.touch; chỉ lộ một góc
    const e = s.f.entryW;
    const th = 0.35, end = new THREE.Vector3(e.x - 0.15, e.y - 0.25, e.z - 0.3);   // đầu phải của tấm ván (góc chạm)
    s.plank.rotation.set(0, th, 0);                        // tấm nằm ngang, xoay để lộ góc đầu; thân kéo ra ngoài mép trái
    s.plank.position.copy(end).sub(new THREE.Vector3(Math.cos(th), 0, -Math.sin(th)).multiplyScalar(3.0));
    ctx.scene.add(s.plank);
    s.f.setFlush(0.05);
  } else s.f.setFlush(1);
  ctx.state.physics = s.f.physics;
}
export function update(t, ctx) { ctx.state.soft.setTime(filmT(ctx, t)); }
export function anchors(t, ctx) { return ctx.state.f.anchors(); }
export function dispose(ctx) { ctx.state.soft?.dispose(); }
