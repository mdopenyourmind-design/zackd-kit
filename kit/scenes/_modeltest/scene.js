// _modeltest — M10b: cận cảnh bấm móng ngón chân cái dựng bằng MÔ HÌNH (Blender Human Base Meshes, CC0) — cảnh chứng minh module
// model_hand / model_foot + cơ chế cầm chung (placeGrasp) qua đủ cổng build. Bố cục học từ khung tham chiếu (máy từ trên chếch xuống,
// bàn chân chiếm phần lớn khung, tay cầm bấm móng kề móng ngón cái). Đơn vị 1 cm. Mọi chuyển động là hàm thuần của tLocal.
//   params.foot   = { side, at: [x,y,z], yaw (độ), pose: tên | { from, to, u } }
//   params.clip   = { pitch (độ, đuôi bấm nâng), yaw (độ, xoay ngang quanh trục đứng), roll (độ, quanh trục thân), depth (cm mép móng trong hàm),
//                     approach: [lên, lùi] (cm, quãng hạ xuống lúc đầu), state: [{ t, v }] }
//   params.grip   = { roll, press, slide } (xem graspProp trong model_hand.js; press âm = đệm ngón cách mặt vật |press| cm)
//   params.chip   = { t0, v: [x,y,z] (cm/s, hệ thế giới) }
//   params.camera = { target, azim, elev, dist, dist1, fov, roll }
export const id = '_modeltest';
export const duration = 4.5;

import * as THREE from 'three';
import { createSoft } from '../../materials/soft.js';
import { nailGeometry } from '../../materials/keratin.js';
import { PROPS } from '../../characters/props.js';
import { createModelHand, placeGrasp } from '../../characters/model_hand.js';
import { createModelFoot, lerpFootPose, MODEL_FOOT_POSES } from '../../characters/model_foot.js';

const D2R = Math.PI / 180;
const sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10); };
function keyed(keys) {
  const K = [...keys].sort((a, b) => a.t - b.t);
  return (t) => {
    if (t <= K[0].t) return K[0].v;
    for (let i = 1; i < K.length; i++) if (t <= K[i].t) return K[i - 1].v + (K[i].v - K[i - 1].v) * sm((t - K[i - 1].t) / (K[i].t - K[i - 1].t));
    return K[K.length - 1].v;
  };
}

export const config = {
  look: { preset: 'studio_soft', unitScale: 0.01 },
  camera: null,
  post: { ao: { intensity: 0.6 }, grain: 0.006, dof: { focus: (t, ctx) => ctx.state.focusDist || 40, fStop: 32 } },
  physics: (ctx) => ctx.state.physics || { metersPerUnit: 0.01, objects: [] },
};

export async function setup(ctx) {
  const s = ctx.state, P = ctx.params || {};
  s.soft = await createSoft(ctx);
  const tone = P.tone || 'peach';
  // ---- bàn chân (mặc định chân phải như khung tham chiếu; lưới lật gương nướng sẵn → không scale âm)
  const fp = P.foot || {};
  const foot = await createModelFoot(ctx, { side: fp.side || 'right', soft: s.soft, tone });
  foot.group.position.fromArray(fp.at || [0, 10.6, 0]);
  foot.group.rotation.set(0, (fp.yaw ?? 180) * D2R, 0);
  ctx.scene.add(foot.group);
  const fpose = fp.pose || { from: 'rest', to: 'hallux_up', u: 0.55 };
  foot.setPose(typeof fpose === 'string' ? fpose : lerpFootPose(MODEL_FOOT_POSES[fpose.from], MODEL_FOOT_POSES[fpose.to], fpose.u));
  s.foot = foot;
  foot.group.updateMatrixWorld(true);
  const W = (v) => v.applyMatrix4(foot.group.matrixWorld);
  // ---- bấm móng (đạo cụ sẵn của kit): hàm ôm mép tự do móng ngón cái
  const cp = P.clip || {};
  const prop = await PROPS.clipper(ctx, { name: 'bam_mong' });
  ctx.scene.add(prop.group);
  const edge = W(foot.nailEdge());
  const a = W(foot.point('hallux2', foot.head('hallux2'))), b = W(foot.point('hallux2', foot.tail('hallux2')));
  const dir = b.clone().sub(a).setY(0).normalize(), up = new THREE.Vector3(0, 1, 0);
  const pitch = (cp.pitch ?? 35) * D2R, yaw = (cp.yaw ?? 0) * D2R;
  const X = dir.clone().negate().multiplyScalar(Math.cos(pitch)).add(up.clone().multiplyScalar(-Math.sin(pitch))).normalize();
  X.applyAxisAngle(up, yaw);
  const Z = new THREE.Vector3().crossVectors(X, up).normalize();
  const Y = new THREE.Vector3().crossVectors(Z, X).normalize();
  const R = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  if (cp.roll) R.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), cp.roll * D2R));
  prop.setState(0);
  const jaw = prop.site('jaw').p.clone().sub(new THREE.Vector3(cp.depth ?? 0.05, cp.lift ?? 0, 0));   // lift: mép móng thấp hơn tâm miệng hàm (cm)
  s.propQ = R;
  s.propPos = edge.clone().sub(jaw.applyQuaternion(R));
  const ap = cp.approach || [3.5, 2.5];
  s.approach = up.clone().multiplyScalar(ap[0]).add(dir.clone().multiplyScalar(ap[1]));
  s.approachAt = keyed([{ t: 0, v: 1 }, { t: 1.3, v: 0 }, { t: 3.3, v: 0 }, { t: 4.3, v: 0.35 }]);
  s.stateAt = keyed(cp.state || [{ t: 0, v: 0 }, { t: 1.6, v: 0 }, { t: 2.5, v: 1 }, { t: 3.2, v: 1 }, { t: 3.9, v: 0.15 }]);
  s.prop = prop;
  // ---- bàn tay phải cầm bấm bằng cơ chế cầm chung (đặt ở gốc cảnh, không làm con của đạo cụ)
  const hand = await createModelHand(ctx, { side: 'right', soft: s.soft, tone, name: 'tay_mh' });
  ctx.scene.add(hand.group);
  s.hand = hand; s.gripOpt = P.grip || {};
  // ---- mẩu móng bật ra khi hàm khép (quỹ đạo ném xiên thuần theo t, dừng trên sàn)
  const ch = P.chip || {};
  const chip = new THREE.Mesh(nailGeometry({ width: 0.62, length: 0.12, arch: 0.05, curve: 0.0, thickness: 0.02, freeEdge: 0.2, segU: 24, segV: 6 }), s.soft.keratin({ bed: null, thickness: 0.6, gloss: 0.5 }));
  chip.name = 'manh_mong'; chip.castShadow = true; chip.visible = false;
  ctx.scene.add(chip);
  s.chip = chip; s.chipT0 = ch.t0 ?? 2.45; s.chipV = new THREE.Vector3(...(ch.v || [-18, 42, 26]));
  s.edge = edge;
  s.physics = {
    metersPerUnit: 0.01,
    objects: [{ name: 'chan_mh_phai', role: 'soft', support: 'fixed' }, { name: 'bam_mong', role: 'solid', support: 'none' }, { name: 'tay_mh', role: 'soft', support: 'none' }],
    relations: [
      { a: 'bam_mong', b: 'chan_mh_phai', type: 'allow_overlap', maxDepthMm: 1.5 },          // hàm ôm mép móng, chạm da đầu ngón
      { a: 'tay_mh', b: 'bam_mong', type: 'allow_overlap', maxDepthMm: 2.5 },               // đệm ngón ép vào cần / lưỡi (mô mềm lún)
    ],
  };
  if (foot.name !== 'chan_mh_phai') { s.physics.objects[0].name = foot.name; s.physics.relations[0].b = foot.name; }
  ctx.camera.near = 0.5; ctx.camera.far = 3000;
  if (typeof window !== 'undefined') { window.__m10log = window.__m10log || []; window.__m10log.push('modeltest ' + JSON.stringify({ handTris: hand.tris, footTris: foot.tris, edge: edge.toArray().map((x) => +x.toFixed(2)) })); }
}

function camAt(t, ctx) {
  const c = (ctx.params || {}).camera || {};
  const T = new THREE.Vector3(...(c.target || [0, 4, -6]));
  const u = sm(t / duration);
  const d0 = c.dist ?? 52, d1 = c.dist1 ?? d0;
  const dist = d0 * Math.pow(d1 / d0, u);
  const az = ((c.azim ?? 0) + (c.dAzim ?? 0) * u) * D2R, el = ((c.elev ?? 55) + (c.dElev ?? 0) * u) * D2R;
  const pos = T.clone().add(new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist));
  return { T, pos, roll: (c.roll ?? 0) * D2R, fov: c.fov };
}

export function update(t, ctx) {
  const s = ctx.state;
  const st = s.stateAt(t);
  s.prop.group.quaternion.copy(s.propQ);
  s.prop.group.position.copy(s.propPos).addScaledVector(s.approach, s.approachAt(t));
  s.prop.group.updateMatrixWorld(true);
  s.grip = placeGrasp(s.hand, s.prop, { ...s.gripOpt, state: st });
  // mẩu móng: hiện từ chipT0, bay theo vận tốc đầu + trọng lực 981 cm/s², quay đều, dừng ở sàn (y = 0)
  const dt = t - s.chipT0;
  s.chip.visible = dt >= 0;
  if (dt >= 0) {
    const g = 981, v = s.chipV, y0 = s.edge.y;
    const tHit = (v.y + Math.sqrt(v.y * v.y + 2 * g * Math.max(0, y0 - 0.03))) / g, d = Math.min(dt, tHit);
    s.chip.position.set(s.edge.x + v.x * d, y0 + v.y * d - 0.5 * g * d * d, s.edge.z + v.z * d);
    s.chip.rotation.set(9 * d, 5 * d, 13 * d);
  }
  s.soft.setTime(t);
  const cam = ctx.camera, C = camAt(t, ctx);
  cam.position.copy(C.pos); cam.up.set(0, 1, 0); cam.lookAt(C.T);
  if (C.roll) cam.rotateZ(C.roll);
  if (C.fov) cam.fov = C.fov;
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  s.focusDist = cam.position.distanceTo(s.edge) * 0.9;
}

export function anchors(t, ctx) {
  const s = ctx.state, out = {};
  if (s.edge) out.mong_chan = s.edge.clone();
  if (s.prop) { const j = s.prop.site('jaw'); out.ham_bam = j.p.clone().applyMatrix4(s.prop.group.matrixWorld); }
  return out;
}

export function dispose(ctx) { ctx.state.soft?.dispose(); }
