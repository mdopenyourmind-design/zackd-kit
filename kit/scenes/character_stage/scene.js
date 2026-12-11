// character_stage — cảnh dùng chung của M10: bàn tay / bàn chân / nhân vật / đạo cụ dựng hoàn toàn từ params (dữ liệu tách khỏi mã).
// Xem kit/characters/README.md. Đơn vị cảnh = 1 cm (metersPerUnit 0,01). Mọi chuyển động là hàm thuần của tLocal.
//   params.hands     = [{ side, pose | poses: [{ t, pose, ease }], hold: 'clipper'|'tweezers'|'stick', grip: { pitch, roll, gap, press },
//                         at, rot, path: [{ t, at, rot }], state: [{ t, v }] (trạng thái đạo cụ: ép cần / khép nhíp) }]
//   params.foot      = { side, at, rot, pose | poses }
//   params.character = { variant, at, rot, poses: [{ t, pose }], expr: [{ t, expr }], look: [{ t, target }] }
//   params.props     = [{ type, at, rot, state }]   (đạo cụ không ai cầm)
//   params.anchors   = ['tên', ...] — chỉ khai các neo chủ thể này (mặc định: tất cả)
//   params.camera    = dữ liệu M5 (đích có thể là tên điểm neo: tay, ham_bam, mong_chan, ban_chan, mat, dau, nguoi)
export const id = 'character_stage';
export const duration = 4;

import * as THREE from 'three';
import { createSoft } from '../../materials/soft.js';
import { createHand, createFoot } from '../../characters/handrig.js';
import { PROPS } from '../../characters/props.js';
import { grasp } from '../../characters/grasp.js';
import { createCharacter } from '../../characters/body.js';

export const config = {
  look: { preset: 'studio_soft', unitScale: 0.01 },
  camera: 'drift',
  post: { ao: { intensity: 0.9 }, grain: 0.006 },
  physics: (ctx) => ctx.state.physics || { metersPerUnit: 0.01, objects: [] },
};

const D2R = Math.PI / 180;
const v3 = (a, d = [0, 0, 0]) => new THREE.Vector3(...(a || d));
const qDeg = (a) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...(a || [0, 0, 0]).map((x) => x * D2R), 'YXZ'));
const sm = (x) => x * x * x * (x * (x * 6 - 15) + 10);
/** khóa [{ t, ...giá trị }] → hàm t → nội suy (smootherstep từng đoạn; giữ ở hai biên). Thuần. */
function keyed(keys, get, lerpFn) {
  const K = [...keys].sort((a, b) => a.t - b.t);
  return (t) => {
    if (t <= K[0].t) return get(K[0]);
    for (let i = 1; i < K.length; i++) if (t <= K[i].t) { const u = sm((t - K[i - 1].t) / Math.max(1e-6, K[i].t - K[i - 1].t)); return lerpFn(get(K[i - 1]), get(K[i]), u); }
    return get(K[K.length - 1]);
  };
}
const lerpNum = (a, b, u) => a + (b - a) * u;
const lerpArr = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);

function placeTrack(o) {
  if (o.path && o.path.length) {
    const P = keyed(o.path, (k) => k.at || o.at || [0, 0, 0], lerpArr);
    const R = keyed(o.path, (k) => qDeg(k.rot || o.rot), (a, b, u) => a.clone().slerp(b, u));
    return (t, obj) => { obj.position.fromArray(P(t)); obj.quaternion.copy(R(t)); };
  }
  const p = v3(o.at), q = qDeg(o.rot);
  return (t, obj) => { obj.position.copy(p); obj.quaternion.copy(q); };
}

/**
 * aim: đưa đạo cụ đang cầm tới mép tự do móng ngón cái chân (tự tính từ lưới móng đã skin ở tư thế chân lúc tiếp xúc).
 *   aim = { t: [tBắtĐầu, tChạm, tKết], from: [dx,dy,dz] (lệch lúc đầu, hệ ngón: x dọc ngón ra ngoài, y lên mu, z ngang),
 *           to: [dx,dy,dz] (lệch lúc cuối), depth: độ sâu mép móng trong miệng hàm (cm), roll: xoay quanh trục đạo cụ (độ) }
 */
function aimTrack(ctx, aim, prop, F, fp) {
  const foot = F.foot, tC = aim.t[1];
  F.place(tC, foot.group); foot.setPose(F.track ? F.track(tC) : F.static); foot.group.updateMatrixWorld(true);
  const b = foot.sk.byName.hallux2, q = b.getWorldQuaternion(new THREE.Quaternion());
  const X = new THREE.Vector3(1, 0, 0).applyQuaternion(q), Y = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  const nail = foot.nails[0], v = new THREE.Vector3(), pts = [];
  for (let i = 0; i < nail.geometry.attributes.position.count; i++) { nail.getVertexPosition(i, v); v.applyMatrix4(nail.matrixWorld); pts.push(v.clone()); }
  const mx = Math.max(...pts.map((p) => p.dot(X)));
  const edge = new THREE.Vector3(); let n = 0; for (const p of pts) if (p.dot(X) > mx - 0.03) { edge.add(p); n++; } edge.multiplyScalar(1 / n);
  // hướng đạo cụ: X_đạo cụ = −X ngón (miệng hàm quay về phía gót), Y_đạo cụ = mu móng
  const Xc = X.clone().negate(), Yc = Y.clone().sub(Xc.clone().multiplyScalar(Y.dot(Xc))).normalize(), Zc = new THREE.Vector3().crossVectors(Xc, Yc);
  const R = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(Xc, Yc, Zc));
  if (aim.roll) R.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), aim.roll * D2R));
  prop.setState(0);
  const jaw = prop.site('jaw').p.clone().sub(new THREE.Vector3(aim.depth ?? 0.15, 0, 0));
  const P0 = edge.clone().sub(jaw.applyQuaternion(R));
  const Zt = new THREE.Vector3().crossVectors(X, Y);
  const off = (o) => P0.clone().add(X.clone().multiplyScalar(o[0])).add(Y.clone().multiplyScalar(o[1])).add(Zt.clone().multiplyScalar(o[2]));
  const keys = [{ t: aim.t[0], p: off(aim.from || [6, 3, 0]) }, { t: tC, p: P0 }];
  if (aim.hold) keys.push({ t: aim.hold, p: P0 });
  keys.push({ t: aim.t[2], p: off(aim.to || [1.5, 1, 0]) });
  const Pt = keyed(keys, (k) => k.p.toArray(), lerpArr);
  if (typeof window !== 'undefined') { window.__m10log = window.__m10log || []; window.__m10log.push('aim edge ' + edge.toArray().map((x) => x.toFixed(2)) + ' P0 ' + P0.toArray().map((x) => x.toFixed(2))); }
  return (t, obj) => { obj.position.fromArray(Pt(t)); obj.quaternion.copy(R); };
}

export async function setup(ctx) {
  const s = ctx.state, P = ctx.params || {};
  s.soft = await createSoft(ctx);
  s.hands = []; s.props = []; s.anchors = {};
  const phys = { metersPerUnit: 0.01, objects: [], relations: [] };
  const tone = P.tone || 'peach';
  // ---- bàn chân
  if (P.foot) {
    const fp = P.foot;
    const foot = createFoot(ctx, { side: fp.side || 'right', soft: s.soft, tone: fp.tone || tone, pose: fp.pose || 'rest' });
    ctx.scene.add(foot.group);
    s.foot = { foot, place: placeTrack(fp), track: fp.poses ? foot.track(fp.poses) : null, static: fp.poses ? null : foot.rot(fp.pose || 'rest') };
    phys.objects.push({ name: foot.mesh.name, role: 'soft', support: fp.support || 'none' });
    phys.objects.push({ name: foot.nails[0].name, role: 'solid', support: 'none' });
    phys.relations.push({ a: foot.nails[0].name, b: foot.mesh.name, type: 'allow_overlap' });     // móng nằm trong lõm giường móng
  }
  // ---- tay (có thể cầm đạo cụ)
  for (const [i, hp] of (P.hands || []).entries()) {
    const hand = createHand(ctx, { side: hp.side || 'right', soft: s.soft, tone: hp.tone || tone, pose: hp.pose || 'relaxed', name: hp.name || (hp.side === 'left' ? 'tay_trai' : 'tay_phai') + (i > 1 ? i : '') });
    const holder = new THREE.Group(); holder.name = hand.name + '_holder';
    ctx.scene.add(holder);
    holder.add(hand.group);
    const H = { hand, holder, place: placeTrack(hp), prop: null, solve: null };
    if (hp.hold) {
      const make = PROPS[hp.hold]; if (!make) throw new Error(`[character_stage] không có đạo cụ "${hp.hold}"`);
      const prop = await make(ctx, {});
      holder.add(prop.group);
      const g = hp.grip || {};
      const states = hp.hold === 'clipper' ? [0, 0.25, 0.5, 0.75, 1] : [0, 1];
      H.solve = grasp(hand, prop, { ...g, states });
      H.prop = prop;
      H.stateAt = hp.state ? keyed(hp.state, (k) => k.v, lerpNum) : () => 0;
      if (hp.aim && s.foot) H.place = aimTrack(ctx, hp.aim, prop, s.foot, P.foot);
      if (prop.kind === 'clipper' && s.foot && P.foot.cut) phys.relations.push({ a: prop.name, b: s.foot.foot.nails[0].name, type: 'allow_overlap', timeWindow: P.foot.cut, maxDepthMm: 1.2 });
      s.props.push(prop);
      phys.objects.push({ name: prop.name, role: 'solid', support: 'none', heldBy: hand.mesh.name });
      s.grasp = s.grasp || []; s.grasp.push({ hand: hand.name, prop: prop.name, contacts: H.solve.contacts, warnings: H.solve.warnings, palm: H.solve.poses.map((p) => p.palmClearMm) });
    } else {
      H.track = hp.poses ? hand.track(hp.poses) : null;
      H.static = hp.poses ? null : hand.rot(hp.pose || 'relaxed');
    }
    phys.objects.push({ name: hand.mesh.name, role: 'soft', support: 'none' });
    s.hands.push(H);
  }
  // ---- đạo cụ tự do
  for (const pp of P.props || []) {
    const prop = await PROPS[pp.type](ctx, { name: pp.name });
    ctx.scene.add(prop.group);
    prop.group.position.copy(v3(pp.at)); prop.group.quaternion.copy(qDeg(pp.rot));
    prop.setState(pp.state ?? 0);
    phys.objects.push({ name: prop.name, role: 'solid', support: pp.support || 'none' });
    s.props.push(prop);
  }
  // ---- nhân vật toàn thân
  if (P.character) {
    const ch = await createCharacter(ctx, { ...P.character, soft: s.soft });
    ctx.scene.add(ch.group);
    s.character = ch;
    s.charPlace = placeTrack(P.character);
    phys.objects.push({ name: ch.mesh.name, role: 'soft', support: 'none' });
  }
  s.physics = phys;
  s.tmpV = new THREE.Vector3();
  ctx.camera.near = 0.5; ctx.camera.far = 3000;
  if (typeof window !== 'undefined') { window.__m10log = window.__m10log || []; if (s.grasp) window.__m10log.push(JSON.stringify(s.grasp)); }
}

export function update(t, ctx) {
  const s = ctx.state;
  for (const H of s.hands) {
    H.place(t, H.holder);
    if (H.prop) {
      const st = H.stateAt(t);
      H.prop.setState(st);
      H.solve.placeAt(st, H.hand.group);
      H.hand.setPose(H.solve.poseAt(st));
    } else H.hand.setPose(H.track ? H.track(t) : H.static);
    H.holder.updateMatrixWorld(true);
  }
  if (s.foot) { s.foot.place(t, s.foot.foot.group); s.foot.foot.setPose(s.foot.track ? s.foot.track(t) : s.foot.static); }
  if (s.character) { s.charPlace(t, s.character.group); s.character.update(t); }
  s.soft.setTime(t);
}

/** điểm neo (thế giới) cho camera M5 / QA vùng an toàn */
export function anchors(t, ctx) {
  const s = ctx.state, out = {};
  const P = ctx.params || {};
  if (P.focus) out.chu_the = v3(P.focus);
  const H0 = s.hands && s.hands[0];
  if (H0) {
    out.tay = H0.hand.boneWorld('index1', new THREE.Vector3()).lerp(H0.hand.boneWorld('hand', new THREE.Vector3()), 0.4);
    if (H0.prop) { const jaw = H0.prop.site('jaw'); if (jaw) out.ham_bam = jaw.p.clone().applyMatrix4(H0.prop.group.matrixWorld); }
  }
  if (s.foot) {
    const f = s.foot.foot;
    out.mong_chan = f.boneWorld('hallux2', new THREE.Vector3()).lerp(f.boneWorld('hallux1', new THREE.Vector3()), -0.35);
    out.ban_chan = f.boneWorld('foot', new THREE.Vector3()).lerp(f.boneWorld('toe31', new THREE.Vector3()), 0.6);
  }
  if (s.character) Object.assign(out, s.character.anchors());
  // params.anchors = ['mong_chan', ...]: chỉ khai các điểm neo là CHỦ THỂ của cảnh (QA vùng an toàn kiểm mọi neo khai ra)
  if (Array.isArray(P.anchors)) for (const k of Object.keys(out)) if (!P.anchors.includes(k)) delete out[k];
  return out;
}

export function dispose(ctx) { ctx.state.soft?.dispose(); }
