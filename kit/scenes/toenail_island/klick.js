// toenail_island / klick — cận cảnh bấm móng ngón chân cái (mô hình CC0 model_hand / model_foot của kit), mẩu móng bật ra.
// Dùng hai lần: shot mở đầu (mode 'hook') và shot kết quay vòng (mode 'loop': khép lúc "Klick", rồi mở + rút về đúng tư thế khung 0).
// Đơn vị 1 cm. Camera: preset kit (params.camera). Mọi chuyển động là hàm thuần của tLocal.
//   params.mode = 'hook' | 'loop';  params.clickAt = giây cảnh khi hàm khép hẳn;  params.camera = cú máy M5
export const id = 'toenail_klick';
export const duration = 1.55;

import * as THREE from 'three';
import { createSoft } from '../../materials/soft.js';
import { PROPS } from '../../characters/props.js';
import { createModelHand, placeGrasp } from '../../characters/model_hand.js';
import { createModelFoot, lerpFootPose, MODEL_FOOT_POSES } from '../../characters/model_foot.js';
import { keyed, chipGeometry, D2R } from './common.js';

export const config = {
  look: { preset: 'studio_soft', unitScale: 0.01, subject: { center: [-1.5, 4, -14], radius: 16 } },
  post: { ao: { intensity: 0.6 }, grain: 0.006 },
  camera: { subject: { center: [-1.6, 4, -15], size: [12, 8, 16] }, target: [-1.6, 3, -17.5], near: 0.5, far: 3000,
    shots: [{ preset: 'hook_snap', from: { dist: 29, elev: 66, azim: 0, fov: 42, frameY: 960 } }] },
  physics: (ctx) => ctx.state.physics || { metersPerUnit: 0.01, objects: [] },
};

export async function setup(ctx) {
  const s = ctx.state, P = ctx.params || {};
  s.mode = P.mode || 'hook';
  s.soft = await createSoft(ctx);
  const foot = await createModelFoot(ctx, { side: 'right', soft: s.soft, tone: 'peach' });
  foot.group.position.set(0, 10.6, 0);
  foot.group.rotation.set(0, 180 * D2R, 0);
  ctx.scene.add(foot.group);
  foot.setPose(lerpFootPose(MODEL_FOOT_POSES.rest, MODEL_FOOT_POSES.hallux_up, 0.55));
  s.foot = foot;
  foot.group.updateMatrixWorld(true);
  const W = (v) => v.applyMatrix4(foot.group.matrixWorld);
  const prop = await PROPS.clipper(ctx, { name: 'bam_mong' });
  ctx.scene.add(prop.group);
  const edge = W(foot.nailEdge());
  const a = W(foot.point('hallux2', foot.head('hallux2'))), b = W(foot.point('hallux2', foot.tail('hallux2')));
  const dir = b.clone().sub(a).setY(0).normalize(), up = new THREE.Vector3(0, 1, 0);
  const pitch = 35 * D2R, yaw = 35 * D2R;
  const X = dir.clone().negate().multiplyScalar(Math.cos(pitch)).add(up.clone().multiplyScalar(-Math.sin(pitch))).normalize();
  X.applyAxisAngle(up, yaw);
  const Z = new THREE.Vector3().crossVectors(X, up).normalize();
  const Y = new THREE.Vector3().crossVectors(Z, X).normalize();
  const R = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  R.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -20 * D2R));
  prop.setState(0);
  const jaw = prop.site('jaw').p.clone().sub(new THREE.Vector3(0.05, 0.05, 0));
  s.propQ = R;
  s.propPos = edge.clone().sub(jaw.applyQuaternion(R));
  s.approach = up.clone().multiplyScalar(3.5).add(dir.clone().multiplyScalar(2.5));
  const c = P.clickAt ?? 0.95;
  s.clickAt = c;
  if (s.mode === 'loop') {
    // vào từ xa (tư thế khung 0 của hook) → khép lúc "Klick" → mở và rút về đúng tư thế khung 0 ở cuối cảnh
    const D = ctx.entry?.dur ?? duration;
    s.approachAt = keyed([{ t: 0, v: 0.6 }, { t: c - 0.35, v: 0 }, { t: c + 0.35, v: 0 }, { t: D - 0.15, v: 1 }]);
    s.stateAt = keyed([{ t: 0, v: 0 }, { t: c - 0.3, v: 0 }, { t: c, v: 1 }, { t: c + 0.3, v: 1 }, { t: D - 0.5, v: 0 }]);
  } else {
    s.approachAt = keyed([{ t: 0, v: 1 }, { t: c - 0.3, v: 0 }]);
    s.stateAt = keyed([{ t: 0, v: 0 }, { t: c - 0.28, v: 0 }, { t: c, v: 1 }, { t: c + 0.35, v: 0.85 }]);
  }
  s.prop = prop;
  const hand = await createModelHand(ctx, { side: 'right', soft: s.soft, tone: 'peach', name: 'tay_mh' });
  ctx.scene.add(hand.group);
  s.hand = hand;
  // mẩu móng bật ra lúc hàm khép, bay xiên rồi rơi khỏi khung (xuống biển ở shot sau)
  const chip = new THREE.Mesh(chipGeometry(0.62, 1.2), s.soft.keratin({ bed: null, thickness: 0.6, gloss: 0.5 }));
  chip.name = 'manh_mong'; chip.castShadow = true; chip.visible = false;
  ctx.scene.add(chip);
  s.chip = chip; s.chipV = new THREE.Vector3(-14, 46, 24);
  s.edge = edge;
  s.physics = {
    metersPerUnit: 0.01,
    objects: [{ name: foot.name, role: 'soft', support: 'fixed' }, { name: 'bam_mong', role: 'solid', support: 'none' }, { name: 'tay_mh', role: 'soft', support: 'none' }],
    relations: [
      // hàm kềm kẹp mép móng (cắt thật) và ngón tay bóp cán kềm: chạm cố ý (placeGrasp press 0, tay ở gốc cảnh)
      { a: 'bam_mong', b: foot.name, type: 'allow_overlap', maxDepthMm: 2.5 },
      { a: 'tay_mh', b: 'bam_mong', type: 'allow_overlap', maxDepthMm: 2.5 },
    ],
  };
}

export function update(t, ctx) {
  const s = ctx.state;
  const st = s.stateAt(t);
  s.prop.group.quaternion.copy(s.propQ);
  s.prop.group.position.copy(s.propPos).addScaledVector(s.approach, s.approachAt(t));
  s.prop.group.updateMatrixWorld(true);
  s.grip = placeGrasp(s.hand, s.prop, { roll: 0, press: 0, state: st });
  const dt = t - s.clickAt;
  s.chip.visible = dt >= 0 && dt < 1.2;
  if (dt >= 0) {
    const g = 981, v = s.chipV, d = dt;
    s.chip.position.set(s.edge.x + v.x * d, s.edge.y + v.y * d - 0.5 * g * d * d, s.edge.z + v.z * d);
    s.chip.rotation.set(9 * d, 5 * d, 13 * d);
  }
  s.soft.setTime(t);
}

export function anchors(t, ctx) {
  const s = ctx.state, out = {};
  if (s.edge) out.mong_chan = s.edge.clone();
  return out;
}

export function dispose(ctx) { ctx.state.soft?.dispose(); }
