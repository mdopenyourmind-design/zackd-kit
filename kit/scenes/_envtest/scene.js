// _envtest — cảnh thử module nền dùng chung kit/env (sea_day / underwater). Cảnh KHÔNG biết gì về nền: nền đổi hoàn toàn bằng
// "env" của mục timeline trong project.json (xem projects/_envtest/project.json). Đơn vị 1 cm (look.unitScale 0,01 → env tính mét đúng).
//   params.mode   = 'duo' (bàn chân + bàn tay mô hình cạnh nhau) | 'far' (một bàn tay nhỏ, máy gần ngang tầm mắt → chân trời) |
//                   'under' (bàn chân + bàn tay lơ lửng, máy hơi ngước lên) |
//                   'dip' (bàn chân đứng cắm xuống nước tới mắt cá + bàn tay nhúng đầu ngón, nhấp nhô theo t — thử vật chạm nước;
//                          mực nước = env.seaY = 0 theo đơn vị cảnh)
//   params.ending = 'fade' | 'sleeve' | 'none' | {…} — đầu cắt cổ tay / cổ chân (characters/model_ending.js), mặc định của module
//   params.camera = { target: [x,y,z], azim, elev, dist, fov, dAzim (độ trôi trong shot), push (tỉ lệ lùi/tiến) }
// Mọi chuyển động là hàm thuần của tLocal (máy trôi chậm + bàn tay đung đưa nhẹ).
export const id = '_envtest';
export const duration = 3;

import * as THREE from 'three';
import { createSoft } from '../../materials/soft.js';
import { createModelHand } from '../../characters/model_hand.js';
import { createModelFoot } from '../../characters/model_foot.js';

const D2R = Math.PI / 180;
const sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

export const config = {
  look: { preset: 'studio_soft', unitScale: 0.01 },
  camera: null,
  post: { ao: { intensity: 0.6 }, grain: 0.005 },
  subject: (t, ctx) => ctx.state.subjects || [],
  physics: (ctx) => ({ metersPerUnit: 0.01, objects: (ctx.state.names || []).map((n) => ({ name: n, role: 'soft', support: 'none' })) }),
};

const LAYOUT = {
  duo:   { foot: { at: [-9, 0, 0], tilt: 22, yaw: -18 }, hand: { at: [11, 6, 2], yaw: 120, pose: 'open' } },
  far:   { hand: { at: [0, 0, 0], yaw: 140, pose: 'open' } },
  under: { foot: { at: [-8, -4, 0], tilt: 48, yaw: -25 }, hand: { at: [10, 6, 3], yaw: 110, pose: 'relaxed' } },
  dip:   { foot: { at: [-8, 4.2, 0], tilt: 6, yaw: -20 }, hand: { at: [9, 15.8, 1], yaw: 200, pose: 'relaxed', down: true, bob: 1.3 } },
};

export async function setup(ctx) {
  const s = ctx.state, P = ctx.params || {};
  const L = LAYOUT[P.mode] || LAYOUT.duo;
  s.soft = await createSoft(ctx);
  s.names = []; s.subjects = []; s.anchorPts = {};
  if (L.foot) {
    const f = await createModelFoot(ctx, { side: 'right', soft: s.soft, name: 'chan_env', ...(P.ending ? { ending: P.ending } : {}) });
    f.setPose('rest');
    f.group.position.fromArray(L.foot.at);
    f.group.rotation.set(L.foot.tilt * D2R, L.foot.yaw * D2R, 0, 'YXZ');
    ctx.scene.add(f.group);
    s.foot = f; s.names.push(f.name || 'chan_env'); s.subjects.push(f.skin);
  }
  if (L.hand) {
    const h = await createModelHand(ctx, { side: 'right', soft: s.soft, name: 'tay_env', ...(P.ending ? { ending: P.ending } : {}) });
    h.setPose(L.hand.pose);
    // mô hình: ngón −Y, lòng −Z → dựng đứng ngón lên (như bảng tư thế của _modeltest); 'down': giữ ngón chúc xuống (nhúng nước)
    s.handRoll = L.hand.down ? 0 : 180; s.handBob = L.hand.bob ?? 0.6;
    h.group.rotation.set(0, L.hand.yaw * D2R, s.handRoll * D2R, 'YXZ');
    h.group.position.fromArray(L.hand.at);
    ctx.scene.add(h.group);
    s.hand = h; s.handBase = new THREE.Vector3().fromArray(L.hand.at); s.handYaw = L.hand.yaw;
    s.names.push(h.name || 'tay_env'); s.subjects.push(h.skin);
  }
  ctx.camera.near = 1; ctx.camera.far = 6000;
}

function camAt(t, ctx) {
  const c = (ctx.params || {}).camera || {};
  const T = new THREE.Vector3(...(c.target || [0, 6, 0]));
  const e = sm(t / duration);
  const az = ((c.azim ?? 0) + (c.dAzim ?? 6) * e) * D2R, el = (c.elev ?? 8) * D2R, d = (c.dist ?? 130) * (1 - (c.push ?? 0.04) * e);
  return { T, pos: T.clone().add(new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d)), fov: c.fov ?? 30 };
}

export function update(t, ctx) {
  const s = ctx.state;
  if (s.hand) {   // đung đưa nhẹ (hàm thuần của t)
    s.hand.group.position.copy(s.handBase).add(new THREE.Vector3(0, s.handBob * Math.sin(t * 1.9), 0));
    s.hand.group.rotation.set(0, (s.handYaw + 4 * Math.sin(t * 1.3)) * D2R, s.handRoll * D2R, 'YXZ');
  }
  s.soft.setTime(t);
  const C = camAt(t, ctx), cam = ctx.camera;
  cam.position.copy(C.pos); cam.up.set(0, 1, 0); cam.lookAt(C.T);
  cam.fov = C.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
}

// neo chủ thể cho QA: tâm khối bao chung của LƯỚI DA bàn chân + bàn tay (cặp vật là MỘT chủ thể của khung; ống nối đầu cắt không tính)
const _b = new THREE.Box3();
export function anchors(t, ctx) {
  const s = ctx.state; _b.makeEmpty();
  for (const g of s.subjects || []) _b.expandByObject(g);
  return _b.isEmpty() ? {} : { chu_the: _b.getCenter(new THREE.Vector3()) };
}

export function dispose(ctx) { ctx.state.soft?.dispose(); }
