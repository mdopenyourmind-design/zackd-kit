// grasp.js — M10: đặt bàn tay cầm đạo cụ sao cho đầu ngón CHẠM mặt đạo cụ mà không xuyên.
// Chạy MỘT lần ở setup (tất định), kết quả là góc khớp đã bake (dữ liệu tư thế) + vị trí tay so với đạo cụ + khai báo vật lý.
//   1. tư thế gốc (vd 'grip_tool') → điểm đệm ngón cái / ngón trỏ;
//   2. hướng tay theo gợi ý của đạo cụ (trục dọc đạo cụ ≈ trục ngón, mặt "up" của đạo cụ quay về ngón cái), rồi xoay tối thiểu để
//      đoạn đệm cái → đệm trỏ song song đoạn điểm tiếp xúc, tịnh tiến cho trung điểm trùng (cách mặt `gap`);
//   3. mỗi ngón tiếp xúc: dò tham số cuộn c (quét thô + chia đôi) tới khi khoảng cách nhỏ nhất (SDF giải tích của đạo cụ) từ các ĐỈNH DA
//      đã skinning (CPU) của ngón đó = −press (lún mô mềm, mặc định 0,4 mm < ngưỡng 1,2 mm của qa_physics);
//   4. ngón tự do: nếu chạm / xuyên thì duỗi bớt tới khi cách ≥ clearance; lòng bàn tay chỉ kiểm và cảnh báo;
//   5. đạo cụ có trạng thái (bấm móng ép cần): giải lại ngón tiếp xúc ở nhiều trạng thái → bảng tư thế nội suy theo trạng thái.
import * as THREE from 'three';
import { FINGERS, poseRotations } from './hand.js';
import { HAND_POSES, resolvePose } from './poses.js';
import { applyRotations } from './skinned.js';

const CURL = { thumb: [18, 5, 0, 16, 12], finger: [24, 26, 16] };
const clone = (p) => JSON.parse(JSON.stringify(p));

function curled(pose, finger, c) {
  const p = clone(pose);
  if (finger === 'thumb') { const t = p.thumb || [0, 0, 0, 0, 0]; p.thumb = t.map((v, i) => v + CURL.thumb[i] * c); }
  else { const a = p[finger] || [0, 0, 0, 0]; p[finger] = [a[0] + CURL.finger[0] * c, a[1] + CURL.finger[1] * c, a[2] + CURL.finger[2] * c, a[3] || 0]; }
  return p;
}

/** chỉ số đỉnh theo chuỗi xương trội (thumb, index, …, palm), lấy thưa `step` */
function chainVerts(hand, step = 2) {
  const g = hand.mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const names = hand.data.rig.bones.map((b) => b.name);
  const out = { thumb: [], palm: [] }; for (const f of FINGERS) out[f] = [];
  for (let i = 0; i < si.count; i += step) {
    let best = -1, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } }
    const n = names[best];
    if (/^thumb[23]/.test(n)) out.thumb.push(i);
    else if (n === 'hand' || n === 'thumb1') out.palm.push(i);
    else { const f = FINGERS.find((x) => n.startsWith(x)); if (f) out[f].push(i); }
  }
  return out;
}

/**
 * grasp(hand, prop, opts) → { pose, poses: [{ state, pose }], matrix (tay trong hệ đạo cụ), contacts, warnings, physics, poseAt(state) }
 * opts: { pose, contacts: { thumb: 'site', index: 'site' }, press = 0.04, clearance = 0.06, gap = 0.25, states = [0], roll = 0, pitch = 0 }
 * Yêu cầu: hand.group và prop.group cùng một cha (holder); hàm đặt hand.group.matrix theo kết quả (trong hệ của cha).
 */
export function grasp(hand, prop, opts = {}) {
  const G = prop.grip || {};
  const base = clone(resolvePose(opts.pose || G.pose || 'grip_tool', HAND_POSES));
  const contacts = opts.contacts || G.contacts || { thumb: 'top', index: 'bottom' };
  const press = opts.press ?? 0.04, clearance = opts.clearance ?? 0.06, gap = opts.gap ?? 0.25;
  const states = opts.states || [prop.state ?? 0];
  const warnings = [];
  const mesh = hand.mesh, verts = chainVerts(hand, opts.step ?? 2);
  const tmp = new THREE.Vector3(), w = new THREE.Vector3();
  const parent = hand.group.parent;
  if (!parent || parent !== prop.group.parent) throw new Error('[grasp] hand.group và prop.group phải cùng một cha (holder)');

  // ---- 1. điểm đệm ngón ở tư thế gốc, trong hệ hand.group (bind = hệ bàn tay)
  hand.group.position.set(0, 0, 0); hand.group.quaternion.identity(); hand.group.scale.set(1, 1, 1); hand.group.updateMatrixWorld(true);
  applyRotations(hand.sk, poseRotations(base, hand.mirror)); hand.group.updateMatrixWorld(true);
  const padOf = (finger) => {
    const bn = finger === 'thumb' ? 'thumb3' : finger + '3';
    const rb = hand.data.rig.byName[bn], bone = hand.sk.byName[bn];
    const lp = new THREE.Vector3(rb.len * 0.62, -rb.r[1] * 0.85, 0);   // đệm đầu ngón trong khung xương (mirror: khung xương đã lật)
    bone.updateMatrixWorld(true);
    return lp.applyMatrix4(bone.matrixWorld).applyMatrix4(new THREE.Matrix4().copy(hand.group.matrixWorld).invert());
  };
  const padNormal = (finger) => {
    const bone = hand.sk.byName[finger === 'thumb' ? 'thumb3' : finger + '3'];
    const m = new THREE.Matrix4().copy(hand.group.matrixWorld).invert().multiply(bone.matrixWorld);
    return new THREE.Vector3(0, -1, 0).transformDirection(m);
  };
  const fingersC = Object.keys(contacts);
  if (fingersC.length < 2) throw new Error('[grasp] cần ≥ 2 ngón tiếp xúc');
  const A = padOf(fingersC[0]), B = padOf(fingersC[1]);
  prop.setState(states[0]);
  const SA = prop.site(contacts[fingersC[0]]), SB = prop.site(contacts[fingersC[1]]);
  if (!SA || !SB) throw new Error(`[grasp] đạo cụ ${prop.name} không có điểm ${contacts[fingersC[0]]} / ${contacts[fingersC[1]]}`);
  const TA = SA.p.clone().addScaledVector(SA.n, gap), TB = SB.p.clone().addScaledVector(SB.n, gap);

  // ---- 2. hướng: hand X ≈ prop X (nghiêng pitch quanh prop Z), phía ngón cái của tay ≈ prop +Y (mặt "up") + roll quanh X
  const thumbSide = hand.mirror ? 1 : -1;                 // tay phải: ngón cái ở −Z bàn tay
  const hx = new THREE.Vector3(1, 0, 0), hz = new THREE.Vector3(0, -thumbSide, 0);  // Z bàn tay (phía út) = −(phía ngón cái)
  const hy = new THREE.Vector3().crossVectors(hz, hx);
  const R0 = new THREE.Matrix4().makeBasis(hx, hy, hz);
  const Rp = new THREE.Matrix4().makeRotationZ(((opts.pitch ?? 0) * Math.PI) / 180);
  const R = new THREE.Matrix4().multiplyMatrices(Rp, R0);
  const q = new THREE.Quaternion().setFromRotationMatrix(R);
  const v1 = B.clone().sub(A).applyQuaternion(q).normalize(), v2 = TB.clone().sub(TA).normalize();
  const qFix = new THREE.Quaternion().setFromUnitVectors(v1, v2);
  q.premultiply(qFix);
  // xoay quanh trục đệm→đệm sao cho pháp tuyến đệm ngón hướng VÀO mặt tiếp xúc (−n) — quét 1°, giữ góc tốt nhất (tất định)
  const NA = padNormal(fingersC[0]), NB = padNormal(fingersC[1]);
  let bestA = 0, bestS = -1e9;
  for (let k = 0; k < 360; k++) {
    const qa = new THREE.Quaternion().setFromAxisAngle(v2, (k * Math.PI) / 180).multiply(q);
    const sc = -NA.clone().applyQuaternion(qa).dot(SA.n) - NB.clone().applyQuaternion(qa).dot(SB.n);
    if (sc > bestS + 1e-9) { bestS = sc; bestA = k; }
  }
  q.premultiply(new THREE.Quaternion().setFromAxisAngle(v2, ((bestA + (opts.roll ?? 0)) * Math.PI) / 180));
  const mid = A.clone().add(B).multiplyScalar(0.5).applyQuaternion(q);
  const t = TA.clone().add(TB).multiplyScalar(0.5).sub(mid);
  // hand.group trong hệ cha = (prop.group trong hệ cha) × (tay trong hệ đạo cụ)
  const inProp = new THREE.Matrix4().compose(t, q, new THREE.Vector3(1, 1, 1));
  prop.group.updateMatrix();
  const M = new THREE.Matrix4().multiplyMatrices(prop.group.matrix, inProp);
  M.decompose(hand.group.position, hand.group.quaternion, hand.group.scale);
  hand.group.updateMatrixWorld(true);

  // ---- 3–4. dò cuộn
  const minDist = (pose, list, sdf) => {
    applyRotations(hand.sk, poseRotations(pose, hand.mirror)); hand.group.updateMatrixWorld(true); mesh.skeleton.update();
    const toProp = new THREE.Matrix4().copy(prop.group.matrixWorld).invert().multiply(mesh.matrixWorld);
    let d = 1e9, at = null;
    for (const i of list) { mesh.getVertexPosition(i, tmp); w.copy(tmp).applyMatrix4(toProp); const v = sdf(w); if (v < d) { d = v; at = i; } }
    return { d, at };
  };
  const solveContact = (pose, finger, sdf, quiet = false, cr = [-1.2, 2.71, 0.15]) => {
    const list = verts[finger];
    let prev = null, lo = null, hi = null; const prof = [];
    for (let c = cr[0]; c <= cr[1]; c += cr[2]) {
      const r = minDist(curled(pose, finger, c), list, sdf); prof.push(r.d.toFixed(2));
      if (r.d <= -press) { hi = c; lo = prev; break; }
      prev = c;
    }
    if (hi === null && quiet) return { pose, c: null, depth: null, fail: true };
    if (hi === null) { warnings.push(`${finger}: không với tới mặt "${contacts[finger]}" (đã cuộn hết tầm; d: ${prof.join(' ')})`); return { pose: curled(pose, finger, 2.7), c: 2.7, depth: null }; }
    if (lo === null && quiet) return { pose, c: null, depth: null, fail: true };
    if (lo === null) { warnings.push(`${finger}: đã xuyên ngay ở tầm duỗi nhất`); return { pose: curled(pose, finger, -1.2), c: -1.2, depth: null }; }
    for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (minDist(curled(pose, finger, m), list, sdf).d <= -press) hi = m; else lo = m; }
    const res = minDist(curled(pose, finger, hi), list, sdf);
    return { pose: curled(pose, finger, hi), c: hi, depth: -res.d, at: res.at };
  };
  const solveFree = (pose, finger, sdf) => {
    let p = pose, c = 0;
    for (let k = 0; k < 30; k++) { const r = minDist(p, verts[finger], sdf); if (r.d >= clearance) return { pose: p, c, d: r.d }; c -= 0.08; p = curled(pose, finger, c); }
    warnings.push(`${finger}: không tránh được đạo cụ`); return { pose: p, c, d: null };
  };

  const results = [];
  const solvedContacts = [];
  const pM = () => { prop.group.updateMatrix(); return prop.group.matrix.clone(); };
  const setHandIn = (mIn) => { new THREE.Matrix4().multiplyMatrices(pM(), mIn).decompose(hand.group.position, hand.group.quaternion, hand.group.scale); hand.group.updateMatrixWorld(true); };
  let pivot = null;
  for (let si = 0; si < states.length; si++) {
    prop.setState(states[si]);
    const sdf = prop.sdf.snapshot ? prop.sdf.snapshot() : prop.sdf;
    let p = clone(si === 0 ? base : results[0].pose), mIn = inProp.clone();
    const cs = [];
    setHandIn(mIn);
    for (const f of fingersC) {
      if (si > 0 && !(opts.resolveEach || ['thumb']).includes(f)) continue;    // trạng thái sau: chỉ giải lại ngón theo phần động
      let r = si === 0 ? solveContact(p, f, sdf) : solveContact(p, f, sdf, true, [-0.6, 1.6, 0.1]);
      if (si > 0 && r.fail && pivot) {
        // ngón không theo kịp phần động → xoay cả bàn tay quanh điểm tiếp xúc của ngón đỡ (trục ⊥ mặt cử động của đạo cụ)
        for (let deg = 1; deg <= 30 && r.fail; deg++) for (const sg of [1, -1]) {
          const Rm = new THREE.Matrix4().makeTranslation(pivot.p.x, pivot.p.y, pivot.p.z).multiply(new THREE.Matrix4().makeRotationAxis(pivot.axis, (sg * deg * Math.PI) / 180)).multiply(new THREE.Matrix4().makeTranslation(-pivot.p.x, -pivot.p.y, -pivot.p.z));
          const cand = Rm.multiply(inProp);
          setHandIn(cand);
          const rr = solveContact(p, f, sdf, true, [-0.6, 1.6, 0.1]);
          if (!rr.fail) { r = rr; mIn = cand; r.pivotDeg = sg * deg; break; }
        }
        if (r.fail) { setHandIn(inProp); r = solveContact(p, f, sdf); }
      }
      p = r.pose;
      cs.push({ finger: f, site: contacts[f], c: +r.c.toFixed(3), depthMm: r.depth == null ? null : +(r.depth * 10).toFixed(2), pivotDeg: r.pivotDeg || 0 });
      if (si === 0 && f !== fingersC[0] && r.at != null && !pivot) {
        // điểm tiếp xúc của ngón đỡ (hệ đạo cụ) làm tâm xoay cho các trạng thái sau
        applyRotations(hand.sk, poseRotations(p, hand.mirror)); hand.group.updateMatrixWorld(true); mesh.skeleton.update();
        mesh.getVertexPosition(r.at, tmp);
        const pp = tmp.clone().applyMatrix4(new THREE.Matrix4().copy(prop.group.matrixWorld).invert().multiply(mesh.matrixWorld));
        pivot = { p: pp, axis: new THREE.Vector3(...(opts.pivotAxis || [0, 0, 1])).normalize() };
      }
    }
    if (si === 0) for (const f of ['thumb', ...FINGERS]) if (!contacts[f]) p = solveFree(p, f, sdf).pose;
    const palm = minDist(p, verts.palm, sdf);
    if (palm.d < 0) warnings.push(`lòng bàn tay xuyên đạo cụ ${(-palm.d * 10).toFixed(2)} mm ở trạng thái ${states[si]}`);
    const other = fingersC.filter((f) => !cs.find((c) => c.finger === f)).map((f) => ({ finger: f, dMm: +(minDist(p, verts[f], sdf).d * 10).toFixed(2) }));
    results.push({ state: states[si], pose: p, matrix: mIn, contacts: cs, others: other, palmClearMm: +(palm.d * 10).toFixed(2) });
    solvedContacts.push(...cs.map((c) => ({ ...c, state: states[si] })), ...other.map((o) => ({ finger: o.finger, depthMm: -o.dMm, state: states[si], held: true })));
  }
  prop.setState(states[0]);
  setHandIn(results[0].matrix);
  applyRotations(hand.sk, poseRotations(results[0].pose, hand.mirror)); hand.group.updateMatrixWorld(true);
  for (const w0 of warnings) console.warn(`[grasp ${hand.name} → ${prop.name}] ${w0}`);

  /** tư thế (góc) tại trạng thái s của đạo cụ — nội suy tuyến tính góc giữa các trạng thái đã giải */
  const poseAt = (s) => {
    if (results.length === 1 || s <= results[0].state) return results[0].pose;
    for (let i = 1; i < results.length; i++) if (s <= results[i].state) {
      const a = results[i - 1], b = results[i], u = (s - a.state) / Math.max(1e-6, b.state - a.state), o = {};
      for (const k of Object.keys(a.pose)) o[k] = a.pose[k].map((v, j) => v + ((b.pose[k] || a.pose[k])[j] - v) * u);
      return o;
    }
    return results[results.length - 1].pose;
  };
  /** đặt hand.group (hệ của holder) theo trạng thái s: nội suy vị trí + slerp hướng giữa các trạng thái đã giải */
  const _a = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()], _b = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
  const placeAt = (s, group) => {
    let a = results[0], b = results[0], u = 0;
    for (let i = 1; i < results.length; i++) if (s > results[i - 1].state) { a = results[i - 1]; b = results[i]; u = Math.min(1, (s - a.state) / Math.max(1e-6, b.state - a.state)); }
    prop.group.updateMatrix();
    new THREE.Matrix4().multiplyMatrices(prop.group.matrix, a.matrix).decompose(_a[0], _a[1], _a[2]);
    new THREE.Matrix4().multiplyMatrices(prop.group.matrix, b.matrix).decompose(_b[0], _b[1], _b[2]);
    group.position.copy(_a[0]).lerp(_b[0], u); group.quaternion.copy(_a[1]).slerp(_b[1], u); group.scale.set(1, 1, 1);
  };
  return {
    pose: results[0].pose, poses: results, matrix: inProp, contacts: solvedContacts, warnings, poseAt, placeAt,
    physics: {
      objects: [{ name: hand.mesh.name, role: 'soft', support: 'none' }, { name: prop.name, role: 'solid', support: 'none', heldBy: hand.mesh.name }],
      relations: [],      // mặc định "phải rời nhau": tiếp xúc lún ≤ press được ngưỡng mô mềm của qa_physics chấp nhận
      contacts: solvedContacts.map((c) => ({ a: hand.mesh.name, b: prop.name, finger: c.finger, site: c.site, depthMm: c.depthMm, state: c.state })),
    },
  };
}
