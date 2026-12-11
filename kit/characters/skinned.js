// skinned.js — M10: dựng THREE.SkinnedMesh + Skeleton từ dữ liệu thuần (hand.js / foot.js / body.js).
// Xương: vị trí đầu khớp + khung trực chuẩn (bind, hệ lưới). Tư thế = xoay nghỉ q0 × xoay tư thế (bảng tên → quaternion [x,y,z,w]).
// Đối xứng trái / phải: lật Z (vị trí, pháp tuyến, khung xương), đảo chiều tam giác; góc tư thế đổi dấu ở trục X, Y (xem hand.jointQuat).
import * as THREE from 'three';

const M = (v, mirror) => (mirror ? [v[0], v[1], -v[2]] : v);
function frameQuat(f, mirror) {
  const x = new THREE.Vector3(...M(f.x, mirror)), y = new THREE.Vector3(...M(f.y, mirror));
  const z = new THREE.Vector3().crossVectors(x, y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/** buildSkeleton(rigBones, { mirror }) → { bones: THREE.Bone[], byName, root } (bind: xương ở tư thế nghỉ) */
export function buildSkeleton(rigBones, { mirror = false, prefix = '' } = {}) {
  const bones = [], byName = {}, wq = [];
  for (const b of rigBones) {
    const bone = new THREE.Bone();
    bone.name = prefix + b.name;
    const q = frameQuat(b.frame, mirror), head = new THREE.Vector3(...M(b.head, mirror));
    wq.push({ q, head });
    if (b.parent >= 0) {
      const P = wq[b.parent], inv = P.q.clone().invert();
      bone.position.copy(head).sub(P.head).applyQuaternion(inv);
      bone.quaternion.copy(inv).multiply(q);
      bones[b.parent].add(bone);
    } else { bone.position.copy(head); bone.quaternion.copy(q); }
    bone.userData.q0 = bone.quaternion.clone();
    bone.userData.p0 = bone.position.clone();
    bones.push(bone); byName[b.name] = bone;
  }
  return { bones, byName, root: bones[0] };
}

/** geometry từ dữ liệu thuần (positions, normals?, indices, skinIndex, skinWeight, soft?, uvs?) — có lật Z khi mirror */
export function makeGeometry(d, mirror = false) {
  const g = new THREE.BufferGeometry();
  let pos = d.positions, nor = d.normals, idx = d.indices;
  if (mirror) {
    pos = Float32Array.from(pos); for (let i = 2; i < pos.length; i += 3) pos[i] = -pos[i];
    if (nor) { nor = Float32Array.from(nor); for (let i = 2; i < nor.length; i += 3) nor[i] = -nor[i]; }
    idx = Uint32Array.from(idx); for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (d.uvs) g.setAttribute('uv', new THREE.BufferAttribute(d.uvs, 2));
  if (d.skinIndex) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(d.skinIndex, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(d.skinWeight, 4)); }
  if (d.soft) g.setAttribute('aSoft', new THREE.BufferAttribute(d.soft, 2));
  if (d.colors) g.setAttribute('color', new THREE.BufferAttribute(d.colors, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  if (nor) g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); else g.computeVertexNormals();
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

/** gộp nhiều dữ liệu lưới thuần thành một (cùng skeleton) */
export function mergeData(list) {
  let nv = 0, ni = 0; for (const d of list) { nv += d.positions.length / 3; ni += d.indices.length; }
  const out = { positions: new Float32Array(nv * 3), indices: new Uint32Array(ni) };
  const has = (k) => list.every((d) => d[k]);
  if (has('normals')) out.normals = new Float32Array(nv * 3);
  if (has('uvs')) out.uvs = new Float32Array(nv * 2);
  if (has('skinIndex')) { out.skinIndex = new Uint16Array(nv * 4); out.skinWeight = new Float32Array(nv * 4); }
  if (has('soft')) out.soft = new Float32Array(nv * 2);
  if (has('colors')) out.colors = new Float32Array(nv * 3);
  let ov = 0, oi = 0;
  for (const d of list) {
    const n = d.positions.length / 3;
    out.positions.set(d.positions, ov * 3);
    if (out.normals) out.normals.set(d.normals, ov * 3);
    if (out.uvs) out.uvs.set(d.uvs, ov * 2);
    if (out.skinIndex) { out.skinIndex.set(d.skinIndex, ov * 4); out.skinWeight.set(d.skinWeight, ov * 4); }
    if (out.soft) out.soft.set(d.soft, ov * 2);
    if (out.colors) out.colors.set(d.colors, ov * 3);
    for (let i = 0; i < d.indices.length; i++) out.indices[oi + i] = d.indices[i] + ov;
    ov += n; oi += d.indices.length;
  }
  return out;
}

/**
 * skinnedMesh(geometry, material, skeletonInfo, { attachRoot = true, bindMatrix }) → SkinnedMesh đã bind (lưới ở gốc tọa độ khi bind).
 * Lưới đầu tiên của một bộ xương: attachRoot = true (xương gốc làm con của lưới). Lưới phụ (móng, áo…): attachRoot = false, dùng chung skeleton.
 */
export function skinnedMesh(geometry, material, sk, { attachRoot = true, skeleton = null, name = '' } = {}) {
  const m = new THREE.SkinnedMesh(geometry, material);
  m.name = name;
  if (attachRoot) m.add(sk.root);
  m.updateMatrixWorld(true);
  const skel = skeleton || new THREE.Skeleton(sk.bones);
  m.bind(skel, new THREE.Matrix4());
  m.frustumCulled = false;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

/** đặt tư thế: R = { tênXương: [x,y,z,w] } (xoay tư thế); xương không có trong R về nghỉ */
export function applyRotations(sk, R) {
  const q = new THREE.Quaternion();
  for (const [name, bone] of Object.entries(sk.byName)) {
    const r = R[name];
    bone.quaternion.copy(bone.userData.q0);
    if (r) bone.quaternion.multiply(q.set(r[0], r[1], r[2], r[3]));
  }
}
