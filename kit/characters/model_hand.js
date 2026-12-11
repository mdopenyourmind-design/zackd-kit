// model_hand.js — M10b: bàn tay từ MÔ HÌNH có sẵn (Blender Human Base Meshes, CC0) — mặc định của kit cho cảnh cận.
// GLB: kit/assets/models/human_base/hand_r.glb, hand_l.glb (cm, Y lên, skin 17 xương; dữ liệu khớp + hướng mu trong extras
// "m10" của nút armature; tay trái là lưới lật gương NƯỚNG sẵn, không dùng scale âm). Dựng lại: kit/tools/blender/export_human_base.py.
// Vật liệu: skin() / keratin() của kit (soft.js). Tư thế = xoay xương quanh trục tính từ hình học, thuần theo dữ liệu (tất định).
// Module SDF cũ (hand.js / foot.js) vẫn giữ làm phương án dự phòng / cảnh xa máy.
import * as THREE from 'three';
import { skinMaterials } from './handrig.js';
import { createSoft } from '../materials/soft.js';
import { attachEnding } from './model_ending.js';

const D2R = Math.PI / 180;
const MODEL_DIR = new URL('../assets/models/human_base/', import.meta.url).href;
export const HAND_URLS = { right: MODEL_DIR + 'hand_r.glb', left: MODEL_DIR + 'hand_l.glb' };
export const FOOT_URLS = { left: MODEL_DIR + 'foot_l.glb', right: MODEL_DIR + 'foot_r.glb' };
export const HAND_URL = HAND_URLS.right, FOOT_URL = FOOT_URLS.left;
const smoother = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10); };

/** sao chép cây có SkinnedMesh (gắn lại xương theo tên) — thay SkeletonUtils.clone (không có trong vendor) */
export function cloneSkinned(src) {
  const c = src.clone(true), bones = {};
  c.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  c.traverse((o) => {
    if (o.isSkinnedMesh) {
      const sk = o.skeleton;
      o.bind(new THREE.Skeleton(sk.bones.map((b) => bones[b.name]), sk.boneInverses.map((m) => m.clone())), o.bindMatrix.clone());
    }
  });
  return c;
}

/** vật liệu mềm dùng chung: soft truyền vào, hoặc tự tạo một lần cho cảnh (ctx.state.__mh_soft; cảnh tự dispose nếu dùng) */
async function softOf(ctx, soft) {
  if (soft) return soft;
  if (!ctx.state.__mh_soft) ctx.state.__mh_soft = await createSoft(ctx);
  return ctx.state.__mh_soft;
}
/** móng mô hình: tấm cong, bờ tự do ở v ≥ 0,90 của UV → freeEdge 0,935 cho đường "cười" cong, viền ngà mỏng */
function nailMaterial(ctx, soft) {
  if (!ctx.state.__mh_nail) ctx.state.__mh_nail = soft.keratin({ thickness: 0.2, translucency: 1, freeEdge: 0.935, lunula: 0.3, ridges: 0.4, gloss: 0.35, bed: '#DC968C' });
  return ctx.state.__mh_nail;
}

/**
 * loadRigged(ctx, url, { soft, tone, name, ending }) → rig chung cho tay / chân mô hình (bản thứ hai cùng url tự sao chép).
 *  rig.group (đặt vị trí ở đây), rig.model, rig.bones[tên], rig.meta (extras m10), rig.meshes, rig.skin (lưới da)
 *  ending: 'fade' (mặc định) | 'sleeve' | 'none' | object — che miệng cắt cổ tay / cổ chân (model_ending.js); rig.ending = { type, mesh }
 *  rig.apply(angles) — angles: { tênXương: { flex, abd, twist } (độ) }; xương không có trong angles về tư thế nghỉ.
 *    Lưới lật gương (meta.mirrored): dạng / xoắn đổi dấu để cùng một bảng góc cho ra tư thế đối xứng.
 *  rig.point(bone, pRest) — điểm (hệ rest của mô hình) → hệ rig.group theo tư thế hiện tại
 */
export async function loadRigged(ctx, url, { soft, tone = 'peach', name = 'model', ending } = {}) {
  soft = await softOf(ctx, soft);
  const gltf = await ctx.assets.gltf(url);
  // luôn sao chép: bộ nhớ đệm gltf dùng chung giữa các cảnh của một phim → dùng thẳng gltf.scene sẽ bị cảnh sau "giật" mất
  const model = cloneSkinned(gltf.scene);
  model.name = name + '_model';
  let meta = null; const bones = {}, meshes = [];
  model.traverse((o) => {
    if (o.userData && typeof o.userData.m10 === 'string') meta = JSON.parse(o.userData.m10);
    if (o.isBone) bones[o.name] = o;
    if (o.isMesh) meshes.push(o);
  });
  if (!meta) throw new Error(`[model] ${url}: thiếu extras m10 (xuất lại bằng export_human_base.py)`);
  const mats = { ...skinMaterials(ctx, soft, { tone }), nail: nailMaterial(ctx, soft) };
  const tris = { skin: 0, nail: 0 };
  let skin = null;
  for (const m of meshes) {
    const isNail = m.userData.mhNail ?? /nail/i.test(m.material?.name || '');      // bản sao: vật liệu đã thay → dựa vào cờ
    m.userData.mhNail = isNail;
    m.material = isNail ? mats.nail : mats.skin;
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;                        // hộp bao của SkinnedMesh không theo tư thế
    m.name = isNail ? name + '_mong' : name;
    if (!isNail) { m.userData.sss = 1; m.userData.sssWidth = 1; skin = m; } else m.userData.qaIgnore = true;   // móng: lớp mỏng trên da, QA vật lý đo theo da
    tris[isNail ? 'nail' : 'skin'] += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
  }
  const group = new THREE.Group(); group.name = name + '_goc';
  group.add(model);
  group.updateMatrixWorld(true);
  const endInfo = { type: 'none', mesh: null };
  const rest = {}, inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  for (const [n, b] of Object.entries(bones)) {
    const M = new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld);
    const q = new THREE.Quaternion(); M.decompose(new THREE.Vector3(), q, new THREE.Vector3());
    rest[n] = { q: b.quaternion.clone(), M, Minv: M.clone().invert(), qW: q };
  }
  const sg = meta.mirrored ? -1 : 1;
  const axes = {};
  for (const [n, info] of Object.entries(meta.bones)) {
    if (!bones[n]) continue;
    const h = new THREE.Vector3(...info.head), t = new THREE.Vector3(...info.tail);
    const dir = t.clone().sub(h).normalize();
    const dors = new THREE.Vector3(...(meta.dorsal[n] || [0, 0, 1]));
    dors.sub(dir.clone().multiplyScalar(dors.dot(dir))).normalize();
    const flexW = new THREE.Vector3().crossVectors(dors, dir).normalize();     // +gập: hướng xương quay về phía gan (−mu)
    const qi = rest[n].qW.clone().invert();
    axes[n] = { flex: flexW.applyQuaternion(qi), abd: dors.clone().applyQuaternion(qi), twist: dir.clone().applyQuaternion(qi), dirW: dir, dorsW: dors, len: t.distanceTo(h) };
  }
  const tmpQ = new THREE.Quaternion();
  const rig = {
    group, model, bones, meta, meshes, skin, rest, axes, tris, materials: mats, side: meta.side, ending: endInfo,
    apply(angles = {}) {
      for (const [n, b] of Object.entries(bones)) {
        b.quaternion.copy(rest[n].q);
        const a = angles[n], ax = axes[n];
        if (!a || !ax) continue;
        if (a.abd) b.quaternion.multiply(tmpQ.setFromAxisAngle(ax.abd, sg * a.abd * D2R));
        if (a.flex) b.quaternion.multiply(tmpQ.setFromAxisAngle(ax.flex, a.flex * D2R));
        if (a.twist) b.quaternion.multiply(tmpQ.setFromAxisAngle(ax.twist, sg * a.twist * D2R));
      }
      group.updateMatrixWorld(true);
    },
    point(n, pRest, out = new THREE.Vector3()) {
      const b = bones[n];
      const toGroup = new THREE.Matrix4().copy(group.matrixWorld).invert().multiply(b.matrixWorld);
      return out.copy(pRest).applyMatrix4(rest[n].Minv).applyMatrix4(toGroup);
    },
    head(n) { return new THREE.Vector3(...meta.bones[n].head); },
    tail(n) { return new THREE.Vector3(...meta.bones[n].tail); },
  };
  Object.assign(endInfo, attachEnding(ctx, rig, { soft, ending }));
  group.updateMatrixWorld(true);
  return rig;
}

/** điểm đệm (mặt da phía gan) của đốt xa `bone`, hệ rest: trung bình các đỉnh da gan nhất quanh tỉ lệ `at` của đốt */
export function skinPad(rig, bone, { at = 0.62, win = 0.22, lat = 0.9 } = {}) {
  const ax = rig.axes[bone], h = rig.head(bone), L = ax.len, P = rig.skin.geometry.attributes.position, v = new THREE.Vector3();
  const c = [];
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    const r = v.clone().sub(h), a = r.dot(ax.dirW);
    if (Math.abs(a - at * L) > win * L) continue;
    const d = r.dot(ax.dorsW), side = r.clone().sub(ax.dirW.clone().multiplyScalar(a)).sub(ax.dorsW.clone().multiplyScalar(d)).length();
    if (side < lat && d < 0) c.push({ p: v.clone(), d });
  }
  if (!c.length) throw new Error(`[model] không tìm thấy đệm da của ${bone}`);
  const dmin = Math.min(...c.map((x) => x.d)), out = new THREE.Vector3(); let n = 0;
  for (const x of c) if (x.d < dmin + 0.04) { out.add(x.p); n++; }
  return out.multiplyScalar(1 / n);
}

// ---------------------------------------------------------------- tư thế
// Góc (độ), cùng quy ước với kit/characters/poses.js:
//   wrist [gập, lệch, xoắn] · thumb [gập CMC, dạng CMC, xoắn CMC, gập MCP, gập IP] · index|middle|ring|pinky [gập MCP, PIP, DIP, dạng (+ về ngón cái)]
// Lưới gốc đã hơi khum nên số nhỏ hơn bản SDF. Cùng bảng cho tay phải và tay trái.
export const MODEL_HAND_POSES = {
  rest:      { wrist: [0, 0, 0], thumb: [0, 0, 0, 0, 0], index: [0, 0, 0, 0], middle: [0, 0, 0, 0], ring: [0, 0, 0, 0], pinky: [0, 0, 0, 0] },
  open:      { wrist: [0, 0, 0], thumb: [-6, -8, 0, -4, -6], index: [-6, -6, -4, 3], middle: [-6, -6, -4, 0], ring: [-6, -6, -4, -3], pinky: [-6, -6, -4, -6] },
  relaxed:   { wrist: [6, 0, 0], thumb: [4, 6, 0, 6, 10], index: [12, 18, 10, 0], middle: [16, 22, 12, 0], ring: [20, 26, 14, 0], pinky: [24, 30, 16, 0] },
  fist:      { wrist: [4, 0, 0], thumb: [26, 30, 18, 34, 30], index: [78, 92, 52, 0], middle: [80, 94, 54, 0], ring: [82, 94, 54, -2], pinky: [84, 94, 52, -4] },
  point:     { wrist: [2, 0, 0], thumb: [22, 28, 14, 26, 22], index: [0, 2, 0, 2], middle: [76, 92, 52, 0], ring: [80, 92, 52, -2], pinky: [82, 92, 50, -4] },
  pinch:     { wrist: [0, 0, 0], thumb: [20, -4, 4, 12, 18], index: [36, 40, 20, 2], middle: [34, 40, 22, 0], ring: [40, 46, 26, -2], pinky: [44, 50, 28, -4] },
  // cầm dụng cụ: ngón cái + ngón trỏ kẹp (khoảng cách giải theo đạo cụ), ngón giữa đỡ cạnh ngón trỏ, 2 ngón cuối cuộn
  grip_tool: { wrist: [0, 0, 0], thumb: [24, 0, 22, 16, 26], index: [52, 62, 34, 2], middle: [58, 70, 40, -1], ring: [66, 76, 44, -3], pinky: [72, 80, 48, -6] },
};
/** tư thế "mở trước khi kẹp" cho cơ chế cầm (nội suy preshape → tư thế cầm để khớp bề dày vật) */
export const GRASP_PRESHAPE = {
  grip_tool: { wrist: [0, 0, 0], thumb: [12, 26, 12, 6, 8], index: [36, 40, 20, 2], middle: [44, 50, 26, -1], ring: [56, 62, 32, -3], pinky: [64, 68, 36, -6] },
  pinch:     { wrist: [0, 0, 0], thumb: [8, 22, 6, 4, 6], index: [22, 24, 12, 2], middle: [26, 30, 16, 0], ring: [34, 40, 22, -2], pinky: [40, 46, 24, -4] },
};

/** tư thế (object góc) → bảng angles theo tên xương của GLB */
export function handAngles(p) {
  const out = {};
  const w = p.wrist || [0, 0, 0]; out.hand = { flex: w[0], abd: w[1], twist: w[2] };
  const t = p.thumb || [0, 0, 0, 0, 0];
  out.thumb1 = { flex: t[0], abd: t[1], twist: t[2] }; out.thumb2 = { flex: t[3] }; out.thumb3 = { flex: t[4] };
  for (const f of ['index', 'middle', 'ring', 'pinky']) {
    const a = p[f] || [0, 0, 0, 0];
    out[f + '1'] = { flex: a[0], abd: a[3] }; out[f + '2'] = { flex: a[1] }; out[f + '3'] = { flex: a[2] };
  }
  return out;
}
export function lerpPose(A, B, u) {
  const o = {};
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) { const a = A[k] || B[k].map(() => 0), b = B[k] || a; o[k] = a.map((v, i) => v + (b[i] - v) * u); }
  return o;
}
/** poseTrack(keys, table) → (t) → tư thế nội suy (smootherstep giữa hai khoá; thuần theo t). keys: [{ t, pose: tên | object }] */
export function poseTrack(keys, table) {
  const K = [...keys].sort((a, b) => a.t - b.t).map((k) => ({ t: k.t, p: typeof k.pose === 'string' ? table[k.pose] : k.pose }));
  for (const k of K) if (!k.p) throw new Error('[model] poseTrack: tư thế không có trong bảng');
  return (t) => {
    if (t <= K[0].t) return K[0].p;
    for (let i = 1; i < K.length; i++) if (t <= K[i].t) return lerpPose(K[i - 1].p, K[i].p, smoother((t - K[i - 1].t) / (K[i].t - K[i - 1].t)));
    return K[K.length - 1].p;
  };
}

/**
 * createModelHand(ctx, { side = 'right' | 'left', soft, tone, name, pose, ending = 'fade' | 'sleeve' | 'none' | {…} }) → hand
 *  hand.group (đặt vào cảnh ở GỐC cảnh hoặc nhóm không scale âm) · hand.setPose(tên | object) · hand.track(keys)(t)
 *  hand.pad(finger) → điểm đệm da đầu ngón (hệ hand.group) · hand.wrist() · hand.tris · hand.side
 */
export async function createModelHand(ctx, { side = 'right', soft, tone = 'peach', name, pose = 'relaxed', ending } = {}) {
  const url = HAND_URLS[side];
  if (!url) throw new Error(`[model_hand] side "${side}" không hợp lệ (right | left)`);
  name = name || (side === 'right' ? 'tay_mh' : 'tay_mh_trai');
  const rig = await loadRigged(ctx, url, { soft, tone, name, ending });
  const padRest = {};
  for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) padRest[f] = skinPad(rig, f + '3');
  // đỉnh da phía gan của các đốt dùng cho cơ chế cầm (xương chi phối chính), thưa còn ≤ 800 mỗi nhóm
  const graspVerts = { thumb: [], support: [] };
  {
    const G = rig.skin.geometry, P = G.attributes.position, SI = G.attributes.skinIndex, SW = G.attributes.skinWeight;
    const names = rig.skin.skeleton.bones.map((b) => b.name), v = new THREE.Vector3();
    // ngón cái: đỉnh gan của 2 đốt ngoài; đỡ: đỉnh gan đốt giữa + đốt xa ngón trỏ, ngón giữa
    const group = { thumb2: 'thumb', thumb3: 'thumb', index2: 'support', index3: 'support', middle2: 'support', middle3: 'support' };
    for (let i = 0; i < P.count; i++) {
      let bi = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = SW.getComponent(i, k); if (w > bw) { bw = w; bi = SI.getComponent(i, k); } }
      const n = names[bi], gname = group[n]; if (!gname) continue;
      v.fromBufferAttribute(P, i);
      if (v.clone().sub(rig.head(n)).dot(rig.axes[n].dorsW) >= 0) continue;
      graspVerts[gname].push(i);
    }
    for (const k of Object.keys(graspVerts)) { const a = graspVerts[k], st = Math.max(1, Math.ceil(a.length / 800)); graspVerts[k] = a.filter((_, j) => j % st === 0); }
  }
  const hand = {
    ...rig, name, kind: 'model_hand', graspVerts,
    setPose(p) { const P = typeof p === 'string' ? MODEL_HAND_POSES[p] : p; if (!P) throw new Error(`[model_hand] không có tư thế "${p}"`); rig.apply(handAngles(P)); return P; },
    track(keys) { return poseTrack(keys, MODEL_HAND_POSES); },
    pad(f, out) { return rig.point(f + '3', padRest[f], out); },
    wrist(out = new THREE.Vector3()) { return rig.point('hand', rig.head('hand'), out); },
  };
  hand.setPose(pose);
  return hand;
}

// ---------------------------------------------------------------- cơ chế cầm vật chung (grasp theo dữ liệu)
/**
 * graspProp(hand, prop, { state, press, roll, slide, pose, contacts, axis }) → { pose, u, local (Matrix4: hệ tay trong hệ prop.group), gap, target }
 * Đạo cụ khai sẵn (props.js): prop.site(tên) → { p, n } (hệ group, theo trạng thái hiện tại; n hướng ra khỏi vật) và
 *   prop.grip = { pose, contacts: { thumb: tên site, index: tên site }, axis: 'x' | 'y' | 'z' | [x,y,z] (hướng cổ tay → đầu ngón) }.
 * Cách giải (thuần, tất định), theo MẶT DA thật của lưới đã skin:
 *   1. hướng tay: đệm ngón trỏ → đệm ngón cái căn theo site index → site thumb, cổ tay → chỗ kẹp căn theo trục `axis`
 *      (`roll` độ xoay thêm quanh trục kẹp, `slide` cm dời dọc trục);
 *   2. mặt tiếp xúc = mặt phẳng qua mỗi site (pháp tuyến n của site). Đẩy tay theo n của site ngón cái cho MỌI đỉnh da gan của
 *      ngón cái nằm phía ngoài mặt đó (lún tối đa `press` cm; press âm = cách ra) → không có cạnh ngón nào xiên qua vật mỏng;
 *   3. chia đôi hệ số trộn GRASP_PRESHAPE[pose] → MODEL_HAND_POSES[pose] cho mặt gan đốt giữa + đốt xa ngón trỏ, ngón giữa vừa chạm mặt site index.
 */
export function graspProp(hand, prop, opt = {}) {
  const g = prop.grip || {};
  const contacts = opt.contacts || g.contacts || {};
  if (opt.state != null && prop.setState) prop.setState(opt.state);
  // tất định: giải trong hệ tay với group ở gốc — không để vị trí của khung TRƯỚC lọt vào phép tính (sai số làm tròn khác theo thứ tự vẽ)
  hand.group.position.set(0, 0, 0); hand.group.quaternion.identity(); hand.group.scale.set(1, 1, 1); hand.group.updateMatrixWorld(true);
  const sT = prop.site(contacts.thumb), sI = prop.site(contacts.index);
  if (!sT || !sI) throw new Error(`[graspProp] ${prop.name}: thiếu site cầm (${contacts.thumb}, ${contacts.index})`);
  const press = opt.press ?? 0;
  const nT = sT.n.clone().normalize(), nI = sI.n.clone().normalize();
  const axisV = (() => { const a = opt.axis || g.axis || 'x'; return Array.isArray(a) ? new THREE.Vector3(...a) : new THREE.Vector3(a === 'x' ? 1 : 0, a === 'y' ? 1 : 0, a === 'z' ? 1 : 0); })().normalize();
  const pT = sT.p.clone(), pI = sI.p.clone();
  if (opt.slide) { pT.addScaledVector(axisV, opt.slide); pI.addScaledVector(axisV, opt.slide); }
  const upP = pT.clone().sub(pI).normalize(), midP = pT.clone().add(pI).multiplyScalar(0.5);
  const poseName = MODEL_HAND_POSES[opt.pose || g.pose] ? (opt.pose || g.pose) : 'grip_tool';
  const B = MODEL_HAND_POSES[poseName], A = GRASP_PRESHAPE[poseName] || MODEL_HAND_POSES.open;
  const sk = hand.skin, cand = hand.graspVerts, gInv = new THREE.Matrix4(), v = new THREE.Vector3();
  const T = new THREE.Vector3(), I = new THREE.Vector3();
  const basis = (up, fwd) => { const Y = up.clone().normalize(); const X = fwd.clone().sub(Y.clone().multiplyScalar(fwd.dot(Y))).normalize(); return new THREE.Matrix4().makeBasis(X, Y, new THREE.Vector3().crossVectors(X, Y)); };
  const rollQ = opt.roll ? new THREE.Quaternion().setFromAxisAngle(upP, opt.roll * D2R) : null;
  let q = new THREE.Quaternion(), pos = new THREE.Vector3();
  // tư thế u → đặt tay (q, pos) theo bước 1–2, trả khe của vùng đệm ngón trỏ/giữa tới mặt site index (+ = còn hở)
  const evalU = (u) => {
    hand.setPose(lerpPose(A, B, u));
    hand.pad('thumb', T); hand.pad('index', I);
    const W = hand.wrist(), mid = T.clone().add(I).multiplyScalar(0.5);
    q = new THREE.Quaternion().setFromRotationMatrix(basis(upP, axisV).multiply(basis(T.clone().sub(I), mid.clone().sub(W)).transpose()));
    if (rollQ) q.premultiply(rollQ);
    pos = midP.clone().sub(mid.clone().applyQuaternion(q));
    gInv.copy(hand.group.matrixWorld).invert();
    const toP = (i) => { sk.getVertexPosition(i, v); return v.applyMatrix4(sk.matrixWorld).applyMatrix4(gInv).applyQuaternion(q).add(pos); };
    let tMin = Infinity; for (const i of cand.thumb) { const d = toP(i).sub(sT.p).dot(nT); if (d < tMin) tMin = d; }
    pos.addScaledVector(nT, -press - tMin);                                 // ngón cái vừa chạm (lún press) mặt site thumb
    let sMin = Infinity; for (const i of cand.support) { const d = toP(i).sub(sI.p).dot(nI); if (d < sMin) sMin = d; }
    return sMin + press;
  };
  let lo = 0, hi = 1;
  const f0 = evalU(0), f1 = evalU(1);
  if (f0 <= 0) hi = 0; else if (f1 >= 0) lo = 1;
  for (let i = 0; i < 20 && hi > lo; i++) { const m = (lo + hi) / 2; if (evalU(m) > 0) lo = m; else hi = m; }
  const u = lo;                                                             // phía "chưa lún" của khoảng chia đôi
  const gap = evalU(u), pose = lerpPose(A, B, u);
  return { pose, u, local: new THREE.Matrix4().compose(pos, q, new THREE.Vector3(1, 1, 1)), gap, target: pT.distanceTo(pI) };
}

/** placeGrasp(hand, prop, opt) — giải graspProp rồi đặt hand.group (ở gốc cảnh, KHÔNG làm con của đạo cụ) theo thế giới. */
export function placeGrasp(hand, prop, opt = {}) {
  const r = graspProp(hand, prop, opt);
  prop.group.updateMatrixWorld(true);
  const parentInv = hand.group.parent ? new THREE.Matrix4().copy(hand.group.parent.matrixWorld).invert() : new THREE.Matrix4();
  const M = parentInv.multiply(prop.group.matrixWorld).multiply(r.local);
  M.decompose(hand.group.position, hand.group.quaternion, hand.group.scale);
  hand.group.updateMatrixWorld(true);
  return r;
}