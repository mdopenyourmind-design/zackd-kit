// handrig.js — M10: bàn tay THREE (SkinnedMesh da + móng skinned) dựng từ hand.js, vật liệu da / móng của M7 (soft.js).
import * as THREE from 'three';
import { HAND_SPEC, handMeshData, poseRotations } from './hand.js';
import { buildSkeleton, makeGeometry, mergeData, skinnedMesh, applyRotations } from './skinned.js';
import { HAND_POSES, poseTrack, resolvePose } from './poses.js';

export const SKIN_TONES = { peach: '#D8A48E', warm: '#C98E72', tan: '#B5795C', deep: '#8A5A44', fair: '#E3B8A6' };

/** vật liệu da + móng dùng chung cho mọi bộ phận (cache trong ctx.state theo tông) */
export function skinMaterials(ctx, soft, { tone = 'peach', sss = true } = {}) {
  const key = '__m10_mat_' + tone;
  if (ctx.state[key]) return ctx.state[key];
  const hex = SKIN_TONES[tone] || tone;
  const skinOpts = { tone: hex, pores: 0.8, wetness: 0.1, sss: 1, scale: 1.0, dir: [1, 0, 0], flush: { color: '#D98C82', amount: 0.5 }, veins: 0.15 };
  const skin = soft.skin(skinOpts);
  skin.userData.__skinOpts = skinOpts;            // model_ending.js dựng bản trong suốt cùng tham số (ống nối 'fade')
  if (sss && skin.userData.softU) skin.userData.softU.uSssWrap.value *= 0.55;     // pass SSS màn hình của M2 lo phần còn lại
  const nail = soft.keratin({ thickness: 0.4, translucency: 1, freeEdge: 0.86, lunula: 0.7, ridges: 0.35, gloss: 0.55, bed: '#E8A49A' });
  const out = { skin, nail, tone: hex };
  ctx.state[key] = out;
  return out;
}

/**
 * createHand(ctx, { side, soft, tone, spec, name, pose }) → hand
 *  hand.group (đặt vị trí / hướng tay ở đây), hand.mesh (SkinnedMesh da, tên = name), hand.nails, hand.sk (xương), hand.side
 *  hand.setPose(poseOrRot) — tên tư thế | object góc | bảng xoay đã tính; hand.track(keys) → hàm t → bảng xoay
 *  hand.boneWorld(name, out) — vị trí đầu khớp (thế giới)
 */
export function createHand(ctx, { side = 'right', soft, tone = 'peach', spec = HAND_SPEC, name = 'tay_' + (side === 'left' ? 'trai' : 'phai'), pose = 'relaxed', sss = true } = {}) {
  const mirror = side === 'left';
  const data = handMeshData(spec);
  const mats = skinMaterials(ctx, soft, { tone, sss });
  const sk = buildSkeleton(data.rig.bones, { mirror, prefix: name + ':' });
  const mesh = skinnedMesh(makeGeometry(data.skin, mirror), mats.skin, sk, { name });
  if (sss) { mesh.userData.sss = 1; mesh.userData.sssWidth = 1; }
  const nailData = mergeData(data.nails.map((n) => ({ positions: n.positions, uvs: n.uvs, indices: n.indices, skinIndex: n.skinIndex, skinWeight: n.skinWeight })));
  const nails = skinnedMesh(makeGeometry(nailData, mirror), mats.nail, sk, { attachRoot: false, skeleton: mesh.skeleton, name: name + '_mong' });
  nails.userData.qaIgnore = true;      // móng nằm trên da, thuộc cùng vật "tay" → không đo riêng
  const group = new THREE.Group(); group.name = name + '_goc';
  group.add(mesh, nails);
  const hand = {
    side, mirror, name, group, mesh, nails, sk, data, spec, materials: mats,
    rot: (p) => poseRotations(resolvePose(p, HAND_POSES), mirror),
    setPose(p) { const R = p && Array.isArray(p.hand) && p.hand.length === 4 ? p : this.rot(p); applyRotations(sk, R); group.updateMatrixWorld(true); return R; },
    track(keys) { return poseTrack(keys, { toRot: (p) => poseRotations(p, mirror), lib: HAND_POSES }); },
    boneWorld(n, out = new THREE.Vector3()) { group.updateMatrixWorld(true); return sk.byName[n].getWorldPosition(out); },
  };
  hand.setPose(pose);
  return hand;
}

// ---------------------------------------------------------------- bàn chân
import { FOOT_SPEC, FOOT_POSES, footMeshData, footRotations } from './foot.js';

/**
 * createFoot(ctx, { side, soft, tone, spec, name, pose }) → foot (cùng giao diện với createHand: group, mesh, nails, sk, setPose, track, boneWorld)
 * Tư thế: FOOT_POSES (rest, toes_spread, toes_curl, hallux_up, tiptoe) hoặc object { ankle, hallux, toes, toe2..toe5, spread }.
 */
export function createFoot(ctx, { side = 'right', soft, tone = 'peach', spec = FOOT_SPEC, name = 'ban_chan_' + (side === 'left' ? 'trai' : 'phai'), pose = 'rest', sss = true } = {}) {
  const mirror = side === 'left';
  const data = footMeshData(spec);
  const mats = skinMaterials(ctx, soft, { tone, sss });
  const sk = buildSkeleton(data.rig.bones, { mirror, prefix: name + ':' });
  const mesh = skinnedMesh(makeGeometry(data.skin, mirror), mats.skin, sk, { name });
  if (sss) mesh.userData.sss = 1;
  const nailMeshes = data.nails.map((n, i) => {
    const m = skinnedMesh(makeGeometry({ positions: n.positions, uvs: n.uvs, indices: n.indices, skinIndex: n.skinIndex, skinWeight: n.skinWeight }, mirror), mats.nail, sk, { attachRoot: false, skeleton: mesh.skeleton, name: `${name}_mong${i + 1}` });
    m.userData.qaIgnore = i !== 0;     // móng ngón cái khai riêng cho vật lý (bấm móng), các móng khác thuộc vật "chân"
    return m;
  });
  const group = new THREE.Group(); group.name = name + '_goc';
  group.add(mesh, ...nailMeshes);
  const rot = (p) => footRotations(resolvePose(p, FOOT_POSES), mirror);
  const foot = {
    side, mirror, name, group, mesh, nails: nailMeshes, sk, data, spec, materials: mats, rot,
    setPose(p) { const R = p && Array.isArray(p.foot) && p.foot.length === 4 ? p : rot(p); applyRotations(sk, R); group.updateMatrixWorld(true); return R; },
    track(keys) { return poseTrack(keys, { toRot: (p) => footRotations(p, mirror), lib: FOOT_POSES }); },
    boneWorld(n, out = new THREE.Vector3()) { group.updateMatrixWorld(true); return sk.byName[n].getWorldPosition(out); },
  };
  foot.setPose(pose);
  return foot;
}
