// bodymesh.js — M10: nhân vật toàn thân, phần THUẦN JS (không THREE): kích thước, bộ xương, SDF da / áo / quần / giày / tóc, trọng số skin.
// Thiết kế GỐC (không dựa nhân vật nào có sẵn): ~170 cm, đầu 26 cm (≈ 6,5 đầu), mặt đơn giản, tóc khối, áo phông trơn + quần dài + giày thể thao.
// Hệ trục: Y lên, mặt nhìn +Z, chân trên sàn y = 0; bên PHẢI nhân vật ở x < 0. Đơn vị cm. Tư thế bind: tay chữ A (35°) — KHÔNG dùng để hiển thị.
import { hyp, smin, smax, smoothstep, clamp, segDist, polygonize, skinWeights, norm, sub, add, mul, dot } from './sdf.js';
import { el3 } from './hand.js';

const A_DEG = 35;
const DR = [Math.sin(A_DEG * Math.PI / 180), -Math.cos(A_DEG * Math.PI / 180), 0];
export const BODY_SPEC = {
  height: 170, head: 26,
  shoulder: 17.5, shoulderY: 136, upperArm: 29, foreArm: 25,
  hipX: 8.8, hipY: 89, kneeY: 48, ankleY: 8.5,
  handScale: 0.92,
};

/** điểm khớp chính (bind) của một bên: s = -1 phải, +1 trái */
export function joints(spec = BODY_SPEC) {
  const J = {};
  for (const [side, s] of [['r', -1], ['l', 1]]) {
    const d = [DR[0] * s, DR[1], 0];
    const S = [spec.shoulder * s, spec.shoulderY, 0];
    const E = add(S, mul(d, spec.upperArm)), W = add(E, mul(d, spec.foreArm));
    J[side] = { s, d, S, E, W, H: [spec.hipX * s, spec.hipY, 0], K: [(spec.hipX + 0.5) * s, spec.kneeY, 0.5], A: [(spec.hipX + 0.8) * s, spec.ankleY, -1], T: [(spec.hipX + 1.2) * s, 3, 14] };
  }
  return J;
}

const I3 = { x: [1, 0, 0], y: [0, 1, 0] };
/** bộ xương thân (khung trùng trục thế giới khi bind → góc tư thế đọc như trục thế giới) */
export function bodyRig(spec = BODY_SPEC) {
  const J = joints(spec), bones = [], byName = {};
  const push = (b) => { b.index = bones.length; b.frame = I3; bones.push(b); byName[b.name] = b; return b; };
  push({ name: 'pelvis', parent: -1, head: [0, 95, 0], segs: [[[-8, 92, 0], [8, 92, 0], 9]], sigma: 2.2, crossScale: 40 });
  push({ name: 'spine', parent: 0, head: [0, 104, 0], segs: [[[0, 101, 0], [0, 112, 0], 11]], sigma: 2.6, crossScale: 40 });
  push({ name: 'chest', parent: 1, head: [0, 116, 0], segs: [[[0, 117, 0], [0, 131, 0], 12], [[-11, 134, 0], [11, 134, 0], 5]], sigma: 2.6, crossScale: 40 });
  push({ name: 'neck', parent: 2, head: [0, 138, -0.5], segs: [[[0, 138, -0.5], [0, 146, -0.5], 4.8]], sigma: 1.4, crossScale: 40 });
  push({ name: 'head', parent: 3, head: [0, 147, 0], segs: [[[0, 150, 1], [0, 166, 0], 9]], sigma: 1.6, crossScale: 40 });
  for (const sd of ['r', 'l']) {
    const j = J[sd];
    push({ name: 'upperarm_' + sd, parent: 2, head: j.S, segs: [[j.S, j.E, 4.2]], sigma: 2.0, crossScale: 40, dir: j.d });
    push({ name: 'forearm_' + sd, parent: byName['upperarm_' + sd].index, head: j.E, segs: [[j.E, j.W, 3.2]], sigma: 1.6, crossScale: 40, dir: j.d });
  }
  for (const sd of ['r', 'l']) {
    const j = J[sd];
    push({ name: 'thigh_' + sd, parent: 0, head: j.H, segs: [[j.H, j.K, 6.5]], sigma: 2.2, crossScale: 40 });
    push({ name: 'shin_' + sd, parent: byName['thigh_' + sd].index, head: j.K, segs: [[j.K, j.A, 4.2]], sigma: 1.8, crossScale: 40 });
    push({ name: 'foot_' + sd, parent: byName['shin_' + sd].index, head: j.A, segs: [[j.A, j.T, 3.5]], sigma: 1.4, crossScale: 40 });
  }
  return { bones, byName, joints: J };
}

// ---------------------------------------------------------------- SDF
/** côn tròn giữa hai điểm (gần đúng, đủ cho chiếu Newton) */
function cone(p, a, b, r0, r1) {
  const ab0 = b[0] - a[0], ab1 = b[1] - a[1], ab2 = b[2] - a[2];
  const L2 = ab0 * ab0 + ab1 * ab1 + ab2 * ab2;
  const t = clamp(((p[0] - a[0]) * ab0 + (p[1] - a[1]) * ab1 + (p[2] - a[2]) * ab2) / L2);
  return hyp(p[0] - a[0] - ab0 * t, p[1] - a[1] - ab1 * t, p[2] - a[2] - ab2 * t) - (r0 + (r1 - r0) * t);
}
const P = [0, 0, 0];

/** đầu + mặt (da). Mắt: hốc nông; tai; mũi; môi nhẹ. */
export function sdHead(x, y, z) {
  let d = el3(x, y - 158.6, z + 0.8, 8.5, 9.6, 10.0);                      // sọ
  d = smin(d, el3(x, y - 152.4, z - 2.2, 7.1, 7.9, 7.6), 3.0);               // khối mặt
  d = smin(d, el3(x, y - 148.1, z - 2.6, 5.8, 3.9, 5.8), 2.6);             // hàm
  d = smin(d, el3(x, y - 146.2, z - 6.0, 2.5, 1.8, 2.1), 1.6);             // cằm
  const ax = Math.abs(x);
  d = smin(d, el3(ax - 4.3, y - 152.8, z - 5.7, 2.5, 1.8, 2.2), 2.0);      // gò má
  d = smin(d, el3(x, y - 157.4, z - 7.2, 6.0, 1.4, 2.0), 1.6);             // cung mày
  // mũi
  P[0] = x; P[1] = y; P[2] = z;
  let n = segDist(P, [0, 156.0, 8.0], [0, 151.6, 10.3]) - 0.85;
  n = smin(n, el3(x, y - 151.1, z - 10.2, 1.45, 1.25, 1.35), 0.8);
  n = smin(n, el3(ax - 1.35, y - 150.9, z - 9.2, 0.95, 0.85, 0.9), 0.6);
  d = smin(d, n, 0.9);
  // môi
  d = smin(d, el3(x, y - 148.55, z - 8.35, 2.3, 0.55, 0.9), 0.6);
  d = smin(d, el3(x, y - 147.65, z - 8.15, 2.0, 0.6, 0.9), 0.6);
  // tai
  d = smin(d, el3(ax - 7.8, y - 154, z + 0.6, 1.0, 3.0, 2.0), 0.9);
  // hốc mắt (khoét nông)
  d = smax(d, -el3(ax - 3.2, y - 155.2, z - 8.35, 2.05, 1.5, 0.95), 0.7);
  return d;
}
export const EYE = { x: 3.2, y: 155.2, z: 6.85, r: 1.45 };

/** thân trần (dùng làm lõi cho áo / quần) */
function sdTorso(x, y, z) {
  const ax = Math.abs(x);
  let d = el3(x, y - 124, z - 0.5, 15, 14, 9.5);                            // ngực
  d = smin(d, el3(x, y - 113, z, 13.5, 9, 8.6), 4);                         // sườn
  d = smin(d, el3(x, y - 104, z - 0.8, 13, 9, 8.6), 4);                     // bụng
  d = smin(d, el3(x, y - 93, z + 0.5, 15.5, 8.5, 10), 4);                   // chậu
  d = smin(d, el3(ax - 6, y - 90, z + 5, 6.5, 7, 5.5), 3);                  // mông
  d = smin(d, el3(ax - 6, y - 127, z - 6.4, 6, 4.5, 3), 3);                 // ngực lớn
  d = smin(d, el3(ax - 7, y - 137.5, z + 1.5, 6.5, 2.6, 3.6), 3);           // vai thang
  d = smin(d, el3(ax - 16.2, y - 135.2, z, 4.4, 4.8, 4.8), 3);                // cơ delta
  return d;
}
function sdNeck(x, y, z) { P[0] = x; P[1] = y; P[2] = z; return segDist(P, [0, 128, -0.5], [0, 148, -0.5]) - 5.3; }

/** tay (cánh + cẳng) bên j; tới cách cổ tay 3,5 cm (bàn tay riêng nối vào) */
function sdArm(x, y, z, j) {
  P[0] = x; P[1] = y; P[2] = z;
  let d = cone(P, j.S, j.E, 4.6, 3.7);
  d = smin(d, cone(P, add(j.E, mul(j.d, 0.5)), add(j.W, mul(j.d, -3.5)), 3.9, 2.95), 1.8);
  // bắp tay / cơ cẳng tay
  const bi = add(add(j.S, mul(j.d, 13)), [0, 0, 1.2]);
  d = smin(d, el3(x - bi[0], y - bi[1], z - bi[2], 3.6, 3.6, 3.9), 2.0);
  const fo = add(j.E, mul(j.d, 6));
  d = smin(d, el3(x - fo[0], y - fo[1], z - fo[2], 3.9, 3.9, 3.7), 2.0);
  return d;
}
function sdLeg(x, y, z, j) {
  P[0] = x; P[1] = y; P[2] = z;
  let d = cone(P, j.H, j.K, 8.0, 5.3);
  d = smin(d, cone(P, j.K, j.A, 5.0, 3.3), 2.0);
  d = smin(d, el3(x - j.H[0] * 1.0, y - 72, z - 1.5, 7.2, 13, 6.8), 3);      // đùi trước
  d = smin(d, el3(x - j.K[0], y - 36, z + 2.2, 4.6, 9, 4.4), 2.5);          // bắp chân
  return d;
}

export function makeBodySDF(spec = BODY_SPEC) {
  const J = joints(spec);
  const R = J.r, L = J.l;
  const arms = (x, y, z) => Math.min(sdArm(x, y, z, R), sdArm(x, y, z, L));
  const legs = (x, y, z) => Math.min(sdLeg(x, y, z, R), sdLeg(x, y, z, L));
  const along = (x, y, z, j) => (x - j.S[0]) * j.d[0] + (y - j.S[1]) * j.d[1] + (z - j.S[2]) * j.d[2];
  const SLEEVE = 13.5;
  // da hở: đầu + cổ (tới y 128, nằm trong cổ áo) và tay từ trong tay áo trở ra
  const skinHead = (x, y, z) => Math.max(smin(sdHead(x, y, z), sdNeck(x, y, z), 2.2), 128 - y);
  const skinArm = (j) => (x, y, z) => Math.max(sdArm(x, y, z, j), SLEEVE - 3 - along(x, y, z, j));
  // áo phông: thân + cánh tay tới tay áo, phồng 0,9 cm, vạt ở y 90, khoét cổ tròn
  const shirt = (x, y, z) => {
    let d = sdTorso(x, y, z);
    for (const j of [R, L]) {
      P[0] = x; P[1] = y; P[2] = z;
      const a = smax(cone(P, j.S, add(j.S, mul(j.d, SLEEVE + 2)), 4.9, 4.4), along(x, y, z, j) - SLEEVE, 0.5);
      d = smin(d, a, 2.5);
    }
    d = smin(d, sdNeck(x, y, z) + 0.3, 2.0);
    d -= 1.0;
    P[0] = x; P[1] = y; P[2] = z;
    const collar = segDist(P, [0, 130, 0.2], [0, 152, 1.6]) - 6.0;
    d = smax(d, -collar, 0.6);
    return Math.max(smax(d, 90 - y, 0.5), y - 141);
  };
  // quần dài: chậu + chân, phồng 1,1 cm, cạp ở y 101, gấu ở y 8
  const pants = (x, y, z) => {
    let d = smin(el3(x, y - 94, z + 0.4, 15.6, 8.6, 10.1), legs(x, y, z), 3.0);
    d = smin(d, el3(Math.abs(x) - 6, y - 90, z + 5, 6.5, 7, 5.5), 3);
    d -= 1.15;
    return Math.max(d, y - 101, 8 - y);
  };
  // giày thể thao (mỗi bên), đế phẳng trên sàn
  const shoe = (j) => (x, y, z) => {
    const cx = j.A[0] + 0.3 * j.s, s = j.s;
    let d = el3(x - cx, y - 4.4, z + 1.8, 4.3, 4.4, 4.5);                         // gót + cổ giày
    d = smin(d, el3(x - (cx + 0.4 * s), y - 3.4, z - 7.0, 4.6, 3.3, 8.0), 2.2);   // mũi + thân trên
    d = smin(d, el3(x - (cx + 0.7 * s), y - 2.5, z - 13.2, 4.1, 2.5, 3.8), 1.6);  // mũi giày
    const sole = Math.max(d - 0.35, y - 1.3);                                     // đế (viền nhô 3,5 mm)
    d = smin(d, sole, 0.25);
    return Math.max(smax(d, -y, 0.15), y - 10.2);
  };

  return { skinHead, skinArmR: skinArm(R), skinArmL: skinArm(L), shirt, pants, shoeR: shoe(R), shoeL: shoe(L), J };
}

/** tóc khối (cứng, gắn xương đầu): mũ tóc phồng trên sọ + mái + vài lọn khối; đường chân tóc né tai */
export function makeHairSDF(style = 'short') {
  return (x, y, z) => {
    const ax = Math.abs(x);
    let d = el3(x, y - 159.2, z + 0.9, 9.6, 10.6, 11.0);
    d = smin(d, el3(x - 1.2, y - 166.2, z - 3.6, 7.0, 3.0, 5.6), 2.0);          // mái vuốt
    d = smin(d, el3(x + 3.4, y - 166.0, z + 2.0, 5.2, 3.2, 6.0), 2.0);
    d = smin(d, el3(x - 4.6, y - 164.6, z + 3.5, 4.6, 3.3, 5.4), 2.0);
    if (style === 'long') d = smin(d, el3(x, y - 150, z + 6.5, 9.0, 9.5, 4.5), 3.0);
    // khe rẽ ngôi
    P[0] = x; P[1] = y; P[2] = z;
    d = smax(d, -(segDist(P, [3.2, 169.6, 6.5], [3.4, 168.2, -6]) - 0.25), 0.4);
    // đường chân tóc: trước cao (trán), hai bên trên tai, sau thấp
    const front = smoothstep(-3, 6, z), side = smoothstep(4.5, 7.0, ax) * (1 - smoothstep(-5, -1.5, -z) * 0) * smoothstep(-6, 2, z);
    const line = (style === 'long' ? 146 : 149.5) + 12.2 * front + 6.5 * side * (1 - front);
    d = smax(d, line - y, 0.9);
    return d;
  };
}

// ---------------------------------------------------------------- lưới thuần (cache)
const CACHE = new Map();
const H_SKIN = 0.32, H_CLOTH = 0.45;
export function bodyMeshData(spec = BODY_SPEC, { hair = 'short' } = {}) {
  const key = JSON.stringify(spec) + hair;
  if (CACHE.has(key)) return CACHE.get(key);
  const rig = bodyRig(spec), S = makeBodySDF(spec), J = S.J;
  const bw = rig.bones.map((b) => ({ segs: b.segs, sigma: b.sigma, parent: b.parent, crossScale: b.crossScale }));
  const part = (sdf, min, max, h) => {
    const m = polygonize(sdf, { min, max, h, coarse: 3, project: 2 });
    const w = skinWeights(m.positions, bw);
    return { positions: m.positions, normals: m.normals, indices: m.indices, skinIndex: w.index, skinWeight: w.weight };
  };
  const boxArm = (j) => {
    const a = add(j.S, mul(j.d, 9)), b = add(j.W, mul(j.d, 1));
    return [[Math.min(a[0], b[0]) - 5.5, Math.min(a[1], b[1]) - 5.5, -5.5], [Math.max(a[0], b[0]) + 5.5, Math.max(a[1], b[1]) + 5.5, 5.5]];
  };
  const bA = boxArm(J.r), bB = boxArm(J.l);
  const out = {
    rig, J,
    skin: [part(S.skinHead, [-10, 127, -12], [10, 170, 12.5], H_SKIN), part(S.skinArmR, bA[0], bA[1], 0.4), part(S.skinArmL, bB[0], bB[1], 0.4)],
    shirt: part(S.shirt, [-27, 88.5, -13], [27, 142, 13], H_CLOTH),
    pants: part(S.pants, [-19, 7, -14], [19, 102, 13], H_CLOTH),
    shoes: [part(S.shoeR, [-17, -0.5, -8], [-3, 11, 20], 0.4), part(S.shoeL, [3, -0.5, -8], [17, 11, 20], 0.4)],
    hair: (() => { const m = polygonize(makeHairSDF(hair), { min: [-12, 144, -14], max: [12, 172, 13], h: 0.3, coarse: 3, project: 2 }); return m; })(),
  };
  CACHE.set(key, out);
  return out;
}

/** chiếu điểm mặt (x, y) lên da đầu theo −Z → z mặt (dùng cho miệng / mày bám mặt) */
export function faceZ(x, y, off = 0.04) {
  let z = 14;
  for (let i = 0; i < 80; i++) { const d = sdHead(x, y, z); if (d < 0.004) break; z -= Math.max(0.01, d * 0.9); }
  return z + off;
}
