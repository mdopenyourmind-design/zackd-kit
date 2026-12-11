// body.js — M10: nhân vật toàn thân THREE (SkinnedMesh da / áo / quần / giày + tóc khối + mặt có biểu cảm + 2 bàn tay M10).
// Hình học thuần ở bodymesh.js (dựng một lần trong setup, cache). update(t) CHỈ đổi xương, morph và góc mí (không dựng lại hình).
//   createCharacter(ctx, { soft, variant: 'a'|'b'|'c'|{...}, poses: [{ t, pose, ease? }], expr: [{ t, expr }], name })
//   → { group, mesh (=group, tên vật lý), update(t), anchors(), setPose(tên), hands: { right, left } }
import * as THREE from 'three';
import { bodyMeshData, BODY_SPEC, EYE, faceZ } from './bodymesh.js';
import { buildSkeleton, makeGeometry, mergeData, skinnedMesh } from './skinned.js';
import { createHand, skinMaterials } from './handrig.js';
import { qMul, qAxis, qSlerp } from './hand.js';
import { HAND_POSES, resolvePose, blendRotations, EASE } from './poses.js';

// ---------------------------------------------------------------- dữ liệu: biến thể, tư thế, biểu cảm
export const VARIANTS = {
  a: { tone: 'peach', hair: '#3A2A20', hairStyle: 'short', shirt: '#ECE7DC', pants: '#2F3E55', shoes: '#F4F4F2', eyes: '#5A3B24' },
  b: { tone: 'tan', hair: '#16120F', hairStyle: 'short', shirt: '#D2643C', pants: '#3A3A3F', shoes: '#2A2A2C', eyes: '#3A2614' },
  c: { tone: 'fair', hair: '#A8652F', hairStyle: 'long', shirt: '#3F7A68', pants: '#C8B38C', shoes: '#FAFAF8', eyes: '#4F6E7C' },
};

// góc (độ) theo trục THẾ GIỚI lúc bind, thứ tự Euler XYZ (Z trước): X+ = cúi / gập về trước (thân, đầu), X− = đưa tay / đùi ra trước;
// tay: [X, Y, Z, xoắn quanh trục xương — CÙNG dấu hai bên = đối xứng]; upperarm_r Z+ / upperarm_l Z− = hạ tay sát thân (bind là chữ A 35°).
// root: dời chậu (cm); eyes: [cúi, quay]; hands: tư thế bàn tay M10.
export const BODY_POSES = {
  standing: {
    upperarm_r: [-4, 0, 30, 0], forearm_r: [-14, 0, 0, 0], upperarm_l: [-4, 0, -30, 0], forearm_l: [-14, 0, 0, 0],
    pelvis: [0, 0, 1.5], chest: [0, 0, -1.5], head: [0, 0, 0], hands: { right: 'relaxed', left: 'relaxed' },
  },
  pointing: {
    upperarm_r: [-78, -10, 24, -50], forearm_r: [-8, 0, 0, 0], upperarm_l: [-4, 0, -30, 0], forearm_l: [-14, 0, 0, 0],
    chest: [0, -8, 0], head: [0, -14, 0], eyes: [0, -10], hands: { right: 'point', left: 'relaxed' },
  },
  look_hand: {
    spine: [4, 0, 0], neck: [10, 0, 0], head: [22, -6, 0], eyes: [14, -4],
    upperarm_r: [-20, 0, 29, 0], forearm_r: [-90, 38, 0, 65], upperarm_l: [-4, 0, -30, 0], forearm_l: [-14, 0, 0, 0],
    hands: { right: 'relaxed', left: 'relaxed' },
  },
  sitting: {
    root: [0, -41, 0], spine: [6, 0, 0], head: [-4, 0, 0],
    thigh_r: [-90, 0, -4], shin_r: [90, 0, 0], thigh_l: [-90, 0, 4], shin_l: [90, 0, 0],
    upperarm_r: [-30, 0, 26, 0], forearm_r: [-46, 0, 0, 30], upperarm_l: [-30, 0, -26, 0], forearm_l: [-46, 0, 0, 30],
    hands: { right: 'relaxed', left: 'relaxed' },
  },
  startle: {
    spine: [-7, 0, 0], chest: [-6, 0, 0], neck: [-4, 0, 0], head: [-8, 8, 0], eyes: [-4, 0],
    upperarm_r: [-46, 0, 18, 0], forearm_r: [-84, 30, 0, 0], upperarm_l: [-46, 0, -18, 0], forearm_l: [-84, -30, 0, 0],
    thigh_r: [-8, 0, 0], shin_r: [14, 0, 0], foot_r: [-6, 0, 0], thigh_l: [-8, 0, 0], shin_l: [14, 0, 0], foot_l: [-6, 0, 0],
    root: [0, -1.2, -1.5], hands: { right: 'open', left: 'open' },
  },
  thumbs_up: {
    upperarm_r: [-28, 0, 26, 0], forearm_r: [-82, 0, 0, 0], upperarm_l: [-4, 0, -30, 0], forearm_l: [-14, 0, 0, 0],
    head: [0, -8, 5], hands: { right: 'thumbs_up', left: 'relaxed' },
  },
};

// biểu cảm: morph miệng [cười, ngạc nhiên, đau], mày [nhướn, nhíu lo], mí [trên, dưới] (độ; trên âm = mở rộng)
export const EXPRESSIONS = {
  neutral: { mouth: [0.15, 0, 0], brow: [0, 0], lid: [-22, 18] },
  surprised: { mouth: [0, 1, 0], brow: [1, 0], lid: [-44, 26] },
  pain: { mouth: [0, 0, 1], brow: [0.2, 1], lid: [8, 4] },
  smile: { mouth: [1, 0, 0], brow: [0.25, 0], lid: [-12, 6] },
};

const D2R = Math.PI / 180;
function eulerQ(e) { return qMul(qMul(qAxis([1, 0, 0], e[0] || 0), qAxis([0, 1, 0], e[1] || 0)), qAxis([0, 0, 1], e[2] || 0)); }
/** bảng xoay thân từ tư thế (thuần) */
export function bodyRotations(pose, rig) {
  const R = {};
  for (const b of rig.bones) {
    const e = pose[b.name]; if (!e) continue;
    let q = eulerQ(e);
    if (e.length > 3 && e[3] && b.dir) q = qMul(q, qAxis(b.dir, e[3] * (b.name.endsWith('_r') ? -1 : 1)));
    R[b.name] = q;
  }
  return R;
}

// ---------------------------------------------------------------- mặt: dải bám mặt có morph (miệng, răng, mày)
function faceStrip(shapes, nu, nv, off) {
  // shapes: [base, ...targets], mỗi cái (u) → { x, top, bot }
  const n = nu * nv, idx = [];
  const build = (S) => {
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < nu; i++) {
      const u = -1 + (2 * i) / (nu - 1), s = S(u);
      for (let j = 0; j < nv; j++) {
        const v = j / (nv - 1), y = s.bot + (s.top - s.bot) * v, x = s.x;
        const k = (i * nv + j) * 3; pos[k] = x; pos[k + 1] = y; pos[k + 2] = faceZ(x, y, off);
      }
    }
    return pos;
  };
  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) { const a = i * nv + j, b = a + nv; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(build(shapes[0]), 3));
  g.setIndex(idx);
  // "morph" tự làm: aM1..aM3 = vị trí đích tuyệt đối, trộn trong vertex shader theo uniform uMorphW (morph gốc của three không hiển thị đúng trong pipeline này)
  for (let i = 0; i < 3; i++) g.setAttribute('aM' + (i + 1), new THREE.BufferAttribute(shapes[i + 1] ? build(shapes[i + 1]) : g.attributes.position.array, 3));
  // pháp tuyến: lấy từ hình mở nhất (hình gốc có thể suy biến, vd răng khi ngậm → NaN làm đen hậu kỳ)
  const tmp = new THREE.BufferGeometry(); tmp.setAttribute('position', new THREE.BufferAttribute(build(shapes[shapes.length - 1]), 3)); tmp.setIndex(idx); tmp.computeVertexNormals();
  const nr = tmp.attributes.normal.array;
  for (let i = 0; i < nr.length; i += 3) if (!Number.isFinite(nr[i]) || !Number.isFinite(nr[i + 1]) || !Number.isFinite(nr[i + 2]) || nr[i] * nr[i] + nr[i + 1] * nr[i + 1] + nr[i + 2] * nr[i + 2] < 0.5) { nr[i] = 0; nr[i + 1] = 0; nr[i + 2] = 1; }
  g.setAttribute('normal', new THREE.BufferAttribute(nr, 3));
  return g;
}
/** vật liệu cho dải mặt: chèn trộn hình (uMorphW) vào shader chuẩn; mỗi dải một vật liệu (uniform riêng) */
function morphMat(base) {
  const m = base.clone();
  const w = { value: new THREE.Vector3() };
  m.userData.morphW = w;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uMorphW = w;
    sh.vertexShader = 'attribute vec3 aM1; attribute vec3 aM2; attribute vec3 aM3; uniform vec3 uMorphW;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + uMorphW.x * (aM1 - position) + uMorphW.y * (aM2 - position) + uMorphW.z * (aM3 - position);');
  };
  m.customProgramCacheKey = () => 'm10_facestrip';
  return m;
}
const C = (u) => Math.sqrt(Math.max(0, 1 - u * u));
const C4 = (u) => Math.pow(Math.max(0, 1 - u ** 4), 0.25);
const MOUTH = {
  neutral: (u) => { const y = 148.12 + 0.12 * u * u; return { x: 2.0 * u, top: y + 0.05 * C(u), bot: y - 0.07 * C(u) }; },
  smile: (u) => { const y = 148.02 + 0.55 * u * u; return { x: 2.35 * u, top: y + 0.05 * C(u), bot: y - 0.5 * C(u) }; },
  surprised: (u) => ({ x: 1.05 * u, top: 147.78 + 0.95 * C(u), bot: 147.78 - 1.0 * C(u) }),
  pain: (u) => { const y = 147.95 - 0.12 * u * u; return { x: 2.4 * u, top: y + 0.45 * C4(u), bot: y - 0.55 * C4(u) }; },
};
const TEETH = {
  neutral: (u) => { const y = 148.12; return { x: 1.6 * u, top: y, bot: y }; },
  smile: (u) => { const s = MOUTH.smile(u * 0.8); return { x: s.x, top: s.top - 0.02, bot: s.top - 0.03 - 0.18 * C(u) }; },
  surprised: (u) => { const s = MOUTH.surprised(u * 0.8); return { x: s.x, top: s.top - 0.03, bot: s.top - 0.03 - 0.28 * C(u) }; },
  pain: (u) => { const s = MOUTH.pain(u * 0.85); return { x: s.x, top: s.top - 0.03, bot: s.top - 0.03 - 0.36 * C4(u) }; },
};
const brow = (sgn, kind) => (u) => {
  // u: −1 = đầu trong, +1 = đuôi ngoài
  const w = (u + 1) / 2;
  let y = 157.75 + 0.32 * (1 - u * u) - 0.1 * w;
  if (kind === 'raise') y += 0.75 + 0.2 * (1 - u * u);
  if (kind === 'worried') y += 0.75 * (1 - w) - 0.1 * w;
  const th = 0.44 * (1 - 0.5 * w);
  return { x: sgn * (1.45 + 3.4 * w), top: y + th / 2, bot: y - th / 2 };
};

/** chớp mắt tất định: khoảng 2,6–3,6 s một lần, mỗi lần 0,16 s */
export function blinkAt(t, seed = 0) {
  let b = 0;
  for (let k = 0; k < 40; k++) {
    const tk = 0.7 + 3.05 * k + 0.45 * Math.sin(k * 1.7 + seed);
    const x = (t - tk) / 0.08; if (x > -1 && x < 1) b = Math.max(b, 1 - x * x);
    if (tk > t + 1) break;
  }
  return b;
}

// ---------------------------------------------------------------- dựng
export async function createCharacter(ctx, { soft, variant = 'a', poses = [{ t: 0, pose: 'standing' }], expr = [{ t: 0, expr: 'neutral' }], name = 'nhan_vat', seed = 0 } = {}) {
  const V = typeof variant === 'string' ? VARIANTS[variant] || VARIANTS.a : { ...VARIANTS.a, ...variant };
  const data = bodyMeshData(BODY_SPEC, { hair: V.hairStyle });
  const rig = data.rig;
  const mats = skinMaterials(ctx, soft, { tone: V.tone });
  const cloth = (hex, sheen = 0.6) => new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.82, metalness: 0, sheen, sheenRoughness: 0.7, sheenColor: new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.4) });
  const M = {
    shirt: cloth(V.shirt), pants: cloth(V.pants, 0.4), shoes: new THREE.MeshPhysicalMaterial({ color: V.shoes, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.5 }),
    hair: new THREE.MeshPhysicalMaterial({ color: V.hair, roughness: 0.5, sheen: 0.8, sheenRoughness: 0.45, sheenColor: new THREE.Color(V.hair).lerp(new THREE.Color('#ffffff'), 0.35) }),
    sclera: new THREE.MeshPhysicalMaterial({ color: '#F3EFE9', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 }),
    iris: new THREE.MeshPhysicalMaterial({ color: V.eyes, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 }),
    pupil: new THREE.MeshStandardMaterial({ color: '#0B0907', roughness: 0.2 }),
    glint: new THREE.MeshBasicMaterial({ color: '#FFFFFF' }),
    mouth: new THREE.MeshStandardMaterial({ color: '#5C2A2A', roughness: 0.6, side: THREE.DoubleSide }),
    teeth: new THREE.MeshStandardMaterial({ color: '#F1ECE2', roughness: 0.35, side: THREE.DoubleSide }),
    brow: new THREE.MeshStandardMaterial({ color: new THREE.Color(V.hair).multiplyScalar(0.8), roughness: 0.8, side: THREE.DoubleSide }),
    lid: mats.skin,
  };
  const sk = buildSkeleton(rig.bones, { prefix: name + ':' });
  const group = new THREE.Group(); group.name = name;
  const skin = skinnedMesh(makeGeometry(mergeData(data.skin)), mats.skin, sk, { name: name + '_da' });
  skin.userData.sss = 1; skin.userData.sssWidth = 1;
  const skel = skin.skeleton;
  const sub = (d, mat, n) => skinnedMesh(makeGeometry(Array.isArray(d) ? mergeData(d) : d), mat, sk, { attachRoot: false, skeleton: skel, name: name + '_' + n });
  const shirt = sub(data.shirt, M.shirt, 'ao'), pants = sub(data.pants, M.pants, 'quan'), shoes = sub(data.shoes, M.shoes, 'giay');
  group.add(skin, shirt, pants, shoes);
  // tóc + mặt gắn xương đầu (khung bind trùng thế giới → tọa độ cục bộ = thế giới − đầu khớp)
  const headB = sk.byName.head, hb = rig.byName.head.head;
  const face = new THREE.Group(); face.position.set(-hb[0], -hb[1], -hb[2]); headB.add(face);
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(data.hair.positions, 3)); hg.setAttribute('normal', new THREE.BufferAttribute(data.hair.normals, 3)); hg.setIndex(new THREE.BufferAttribute(data.hair.indices, 1));
  const hair = new THREE.Mesh(hg, M.hair); hair.name = name + '_toc'; hair.castShadow = hair.receiveShadow = true; face.add(hair);
  // mắt
  const eyes = [], lids = [];
  const cap = (r, th, mat) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 8, 0, Math.PI * 2, 0, th), mat); m.rotation.x = Math.PI / 2; return m; };
  for (const s of [-1, 1]) {
    const eg = new THREE.Group(); eg.position.set(s * EYE.x, EYE.y, EYE.z);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(EYE.r, 40, 24), M.sclera);
    const iris = cap(EYE.r + 0.004, Math.asin(0.62 / EYE.r), M.iris), pupil = cap(EYE.r + 0.008, Math.asin(0.27 / EYE.r), M.pupil);
    const glint = cap(EYE.r + 0.012, 0.055, M.glint); glint.rotation.set(Math.PI / 2 - 0.22, 0, 0); glint.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), -0.2 * s);
    eg.add(ball, iris, pupil, glint); face.add(eg); eyes.push(eg);
    const lg = new THREE.Group(); lg.position.copy(eg.position); face.add(lg);
    const up = new THREE.Mesh(new THREE.SphereGeometry(EYE.r + 0.08, 36, 12, 0, Math.PI, 0, Math.PI / 2), M.lid);
    const lo = new THREE.Mesh(new THREE.SphereGeometry(EYE.r + 0.07, 36, 12, 0, Math.PI, Math.PI / 2, Math.PI / 2), M.lid);
    up.material = M.lid; lg.add(up, lo); lids.push({ up, lo });
  }
  const strip = (shapes, nu, nv, off, mat, n) => { const m = new THREE.Mesh(faceStrip(shapes, nu, nv, off), morphMat(mat)); m.name = name + '_' + n; face.add(m); return m; };
  const mouth = strip([MOUTH.neutral, MOUTH.smile, MOUTH.surprised, MOUTH.pain], 28, 7, 0.03, M.mouth, 'mieng');
  const teeth = strip([TEETH.neutral, TEETH.smile, TEETH.surprised, TEETH.pain], 22, 4, 0.05, M.teeth, 'rang');
  const brows = [-1, 1].map((s) => { return strip([brow(s, ''), brow(s, 'raise'), brow(s, 'worried')], 14, 3, 0.07, M.brow, 'may'); });
  // bàn tay M10 gắn cẳng tay ở cổ tay: X = hướng xương, Y = mu (hướng ra ngoài thân), ngón cái hướng trước
  const hands = {};
  for (const [sd, side] of [['r', 'right'], ['l', 'left']]) {
    const j = data.J[sd];
    const h = createHand(ctx, { side, soft, tone: V.tone, name: `${name}_tay_${sd === 'r' ? 'phai' : 'trai'}`, pose: 'relaxed' });
    const X = new THREE.Vector3(...j.d), Y = new THREE.Vector3(); Y.set(j.s * Math.abs(j.d[1]), Math.abs(j.d[0]), 0).normalize();                 // vuông góc X, chĩa ra ngoài / lên
    const Z = new THREE.Vector3().crossVectors(X, Y);
    h.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
    h.group.position.set(j.W[0] - j.E[0], j.W[1] - j.E[1], j.W[2] - j.E[2]);
    h.group.scale.setScalar(BODY_SPEC.handScale);
    sk.byName['forearm_' + sd].add(h.group);
    hands[side] = h;
  }
  const eyeMid = new THREE.Object3D(); eyeMid.position.set(0, EYE.y, EYE.z + 1); face.add(eyeMid);
  const chestPt = new THREE.Object3D(); chestPt.position.set(0, 8, 4); sk.byName.chest.add(chestPt);

  // ---- đường tư thế (thuần theo t): slerp từng xương + lerp root / mắt; tay = bảng xoay M10 trộn theo cùng tham số
  const K = [...poses].sort((a, b) => a.t - b.t).map((k) => {
    const P = typeof k.pose === 'string' ? BODY_POSES[k.pose] : k.pose;
    if (!P) throw new Error(`[characters] không có tư thế thân "${k.pose}"`);
    const hp = P.hands || {};
    return { t: k.t, ease: EASE[k.ease || 'inOutSine'], R: bodyRotations(P, rig), root: P.root || [0, 0, 0], eyes: P.eyes || [0, 0],
      hr: hands.right.rot(resolvePose(hp.right || 'relaxed', HAND_POSES)), hl: hands.left.rot(resolvePose(hp.left || 'relaxed', HAND_POSES)) };
  });
  const EK = [...expr].sort((a, b) => a.t - b.t).map((k) => ({ t: k.t, E: EXPRESSIONS[k.expr] || EXPRESSIONS.neutral, d: k.dur ?? 0.25 }));
  const lerpA = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
  const blendR = (A, B, u) => { const o = {}; for (const n of new Set([...Object.keys(A), ...Object.keys(B)])) o[n] = qSlerp(A[n] || [0, 0, 0, 1], B[n] || [0, 0, 0, 1], u); return o; };
  const poseAt = (t) => {
    if (t <= K[0].t || K.length === 1) return K[0];
    for (let i = 1; i < K.length; i++) if (t <= K[i].t) {
      const a = K[i - 1], b = K[i], u = b.ease(Math.min(1, Math.max(0, (t - a.t) / Math.max(1e-6, b.t - a.t))));
      return { R: blendR(a.R, b.R, u), root: lerpA(a.root, b.root, u), eyes: lerpA(a.eyes, b.eyes, u), hr: blendRotations(a.hr, b.hr, u), hl: blendRotations(a.hl, b.hl, u) };
    }
    return K[K.length - 1];
  };
  const exprAt = (t) => {
    // mỗi khóa biểu cảm chuyển trong d giây (smootherstep) từ biểu cảm trước
    let cur = EK[0].E;
    for (let i = 1; i < EK.length; i++) {
      if (t < EK[i].t) break;
      const u = Math.min(1, (t - EK[i].t) / Math.max(1e-6, EK[i].d)), s = u * u * u * (u * (u * 6 - 15) + 10);
      cur = { mouth: lerpA(cur.mouth, EK[i].E.mouth, s), brow: lerpA(cur.brow, EK[i].E.brow, s), lid: lerpA(cur.lid, EK[i].E.lid, s) };
    }
    return cur;
  };
  const q = new THREE.Quaternion();
  const pelvis = sk.byName.pelvis;
  function update(t) {
    const p = poseAt(t);
    for (const [n, bone] of Object.entries(sk.byName)) {
      bone.quaternion.copy(bone.userData.q0);
      let r = p.R[n];
      // thở: ngực ngửa nhẹ + vai nâng nhẹ (chu kỳ 4,2 s)
      const br = Math.sin((2 * Math.PI * t) / 4.2 + seed);
      if (n === 'chest') r = qMul(r || [0, 0, 0, 1], qAxis([1, 0, 0], -0.9 * br));
      if (n === 'upperarm_r') r = qMul(qAxis([0, 0, 1], -0.5 * br), r || [0, 0, 0, 1]);
      if (n === 'upperarm_l') r = qMul(qAxis([0, 0, 1], 0.5 * br), r || [0, 0, 0, 1]);
      if (r) bone.quaternion.multiply(q.set(r[0], r[1], r[2], r[3]));
    }
    pelvis.position.copy(pelvis.userData.p0).add(new THREE.Vector3(p.root[0], p.root[1] + 0.25 * Math.sin((2 * Math.PI * t) / 4.2 + seed), p.root[2]));
    hands.right.setPose(p.hr); hands.left.setPose(p.hl);
    for (const e of eyes) e.rotation.set(p.eyes[0] * D2R, p.eyes[1] * D2R, 0, 'YXZ');
    const E = exprAt(t), b = blinkAt(t, seed);
    mouth.material.userData.morphW.value.set(E.mouth[0], E.mouth[1], E.mouth[2]);
    teeth.material.userData.morphW.value.set(E.mouth[0], E.mouth[1], E.mouth[2]);
    for (const m of brows) m.material.userData.morphW.value.set(E.brow[0], E.brow[1], 0);
    const lu = E.lid[0] + (58 - E.lid[0]) * b, ll = E.lid[1] + (6 - E.lid[1]) * b;
    const look = p.eyes[0] * 0.5;    // mí trên đi theo hướng nhìn
    for (const l of lids) { l.up.rotation.x = (lu + look) * D2R; l.lo.rotation.x = (ll + look * 0.5) * D2R; }
    group.updateMatrixWorld(true);
  }
  const W = (o) => o.getWorldPosition(new THREE.Vector3());
  function anchors() {
    group.updateMatrixWorld(true);
    return { mat: W(eyeMid), dau: W(headB).add(new THREE.Vector3(0, 9, 0).applyQuaternion(headB.getWorldQuaternion(new THREE.Quaternion()))), nguoi: W(chestPt),
      tay_nv: hands.right.boneWorld('index1', new THREE.Vector3()).lerp(hands.right.boneWorld('hand', new THREE.Vector3()), 0.4) };
  }
  update(0);
  return { group, mesh: group, skin, shirt, pants, shoes, hair, hands, sk, rig, update, anchors, variant: V,
    setPose(n) { K.length = 0; const P = BODY_POSES[n]; K.push({ t: 0, ease: EASE.inOutSine, R: bodyRotations(P, rig), root: P.root || [0, 0, 0], eyes: P.eyes || [0, 0], hr: hands.right.rot(P.hands?.right || 'relaxed'), hl: hands.left.rot(P.hands?.left || 'relaxed') }); update(0); } };
}
