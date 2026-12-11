// _modeltest/poses.js — bảng tư thế của module mô hình (tài liệu): 6 tư thế tay phải (open, relaxed, fist / point, pinch, grip_tool)
// và 3 tư thế chân phải (rest, toes_spread, hallux_up), dựng đứng / nhìn 3/4. Tĩnh (mọi khung như nhau). Ảnh: poses_model_sheet.png.
export const id = '_modeltest_poses';
export const duration = 1;

import * as THREE from 'three';
import { createSoft } from '../../materials/soft.js';
import { createModelHand, MODEL_HAND_POSES } from '../../characters/model_hand.js';
import { createModelFoot } from '../../characters/model_foot.js';

const D2R = Math.PI / 180;
export const HAND_ORDER = ['open', 'relaxed', 'fist', 'point', 'pinch', 'grip_tool'];
export const FOOT_ORDER = ['rest', 'toes_spread', 'hallux_up'];

export const config = {
  look: { preset: 'studio_soft', unitScale: 0.01 },
  camera: null,
  post: { ao: { intensity: 0.6 }, grain: 0.004 },
  // vật lý: mọi tay / chân lơ lửng có chủ đích (bảng tư thế), không chạm nhau
  physics: () => ({ metersPerUnit: 0.01, objects: [...HAND_ORDER.map((n) => ({ name: 'tay_' + n, role: 'soft', support: 'none' })), ...FOOT_ORDER.map((n) => ({ name: 'chan_' + n, role: 'soft', support: 'none' }))] }),
};

export async function setup(ctx) {
  const s = ctx.state, P = ctx.params || {};
  s.soft = await createSoft(ctx);
  const X = [-27, 0, 27];
  for (let i = 0; i < HAND_ORDER.length; i++) {
    const h = await createModelHand(ctx, { side: P.handSide || 'right', soft: s.soft, name: 'tay_' + HAND_ORDER[i] });
    if (!MODEL_HAND_POSES[HAND_ORDER[i]]) throw new Error('thiếu tư thế ' + HAND_ORDER[i]);
    h.setPose(HAND_ORDER[i]);
    // mô hình: ngón −Y, lòng −Z, ngón cái +X → dựng đứng (ngón lên), xoay 3/4 cho thấy phía ngón cái + lòng (thấy rõ ngón gập)
    h.group.rotation.set(0, (P.handYaw ?? 120) * D2R, 180 * D2R, 'YXZ');
    h.group.position.set(X[i % 3], i < 3 ? 92 : 58, 0);
    ctx.scene.add(h.group);
  }
  for (let i = 0; i < FOOT_ORDER.length; i++) {
    const f = await createModelFoot(ctx, { side: P.footSide || 'right', soft: s.soft, name: 'chan_' + FOOT_ORDER[i] });
    f.setPose(FOOT_ORDER[i]);
    f.group.position.set(X[i], 26, 0);
    f.group.rotation.set((P.footTilt ?? 35) * D2R, (P.footYaw ?? 0) * D2R, 0, 'YXZ');
    ctx.scene.add(f.group);
  }
  ctx.camera.near = 1; ctx.camera.far = 4000;
}

export function update(t, ctx) {
  const c = (ctx.params || {}).camera || {};
  const T = new THREE.Vector3(...(c.target || [0, 60, 0]));
  const u = t / duration, e = u * u * (3 - 2 * u);                     // trôi máy chậm (tránh "đứng chết" của qa_motion)
  const az = ((c.azim ?? 0) + (c.dAzim ?? 3) * e) * D2R, el = (c.elev ?? 6) * D2R, d = (c.dist ?? 270) * (1 - (c.push ?? 0.03) * e);
  ctx.camera.position.copy(T).add(new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d));
  ctx.camera.up.set(0, 1, 0); ctx.camera.lookAt(T);
  ctx.camera.fov = c.fov ?? 30; ctx.camera.updateProjectionMatrix(); ctx.camera.updateMatrixWorld(true);
  ctx.state.soft.setTime(0);
}

export function dispose(ctx) { ctx.state.soft?.dispose(); }
