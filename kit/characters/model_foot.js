// model_foot.js — M10b: bàn chân từ MÔ HÌNH có sẵn (Blender Human Base Meshes, CC0) — mặc định của kit cho cảnh cận.
// GLB: kit/assets/models/human_base/foot_l.glb, foot_r.glb (cm, Y lên, ngón chĩa +Z, gan y ≈ −10,6; 8 xương: leg, foot,
// hallux1, hallux2, toe2..toe5). Chân phải là lưới lật gương NƯỚNG sẵn (không scale âm). Vật liệu: skin() / keratin() của kit.
import * as THREE from 'three';
import { loadRigged, lerpPose, poseTrack, FOOT_URLS } from './model_hand.js';

// Góc (độ): ankle [gập mu (+ = mũi chân xuống), lệch, xoắn] · hallux [MTP, IP] (+ = cụp xuống, − = nhấc) · toes [gập] cho toe2..5 · spread
export const MODEL_FOOT_POSES = {
  rest:        { ankle: [0, 0, 0], hallux: [0, 0], toes: 0, spread: 0 },
  toes_spread: { ankle: [0, 0, 0], hallux: [-4, 0], toes: -4, spread: 6 },
  hallux_up:   { ankle: [0, 0, 0], hallux: [-16, -4], toes: 2, spread: 0 },
};

export function footAngles(p) {
  const a = p.ankle || [0, 0, 0], h = p.hallux || [0, 0], s = p.spread || 0;
  const out = { foot: { flex: a[0], abd: a[1], twist: a[2] }, hallux1: { flex: h[0], abd: -s * 0.5 }, hallux2: { flex: h[1] } };
  ['toe2', 'toe3', 'toe4', 'toe5'].forEach((n, i) => { out[n] = { flex: p.toes || 0, abd: s * (i + 1) * 0.5 }; });
  return out;
}
// bảng góc dạng mảng cho lerpPose (ankle/hallux là mảng; toes/spread là số → bọc)
const toArr = (p) => ({ ankle: p.ankle || [0, 0, 0], hallux: p.hallux || [0, 0], ts: [p.toes || 0, p.spread || 0] });
const fromArr = (a) => ({ ankle: a.ankle, hallux: a.hallux, toes: a.ts[0], spread: a.ts[1] });
export const lerpFootPose = (A, B, u) => fromArr(lerpPose(toArr(A), toArr(B), u));

/**
 * createModelFoot(ctx, { side = 'left' | 'right', soft, tone, name, pose, ending = 'fade' | 'sleeve' | 'none' | {…} }) → foot
 *  foot.setPose(tên | object) · foot.track(keys)(t) · foot.nailEdge() (mép tự do móng ngón cái, hệ group) · foot.soleY
 */
export async function createModelFoot(ctx, { side = 'left', soft, tone = 'peach', name, pose = 'rest', ending } = {}) {
  const url = FOOT_URLS[side];
  if (!url) throw new Error(`[model_foot] side "${side}" không hợp lệ (left | right)`);
  name = name || (side === 'left' ? 'chan_mh' : 'chan_mh_phai');
  const rig = await loadRigged(ctx, url, { soft, tone, name, ending });
  // mép tự do móng ngón cái (hệ rest): các đỉnh tấm móng xa nhất theo trục hallux2, lớp trên
  const ax2 = rig.axes.hallux2, h2 = rig.head('hallux2'), t2 = rig.tail('hallux2');
  const nailMesh = rig.meshes.find((m) => /_mong$/.test(m.name));
  const P = nailMesh.geometry.attributes.position, v = new THREE.Vector3(), cand = [];
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    const rel = v.clone().sub(h2), along = rel.dot(ax2.dirW), lat = rel.clone().sub(ax2.dirW.clone().multiplyScalar(along)).length();
    if (lat < 1.4 && along > -0.5 && along < t2.distanceTo(h2) + 1.0) cand.push({ p: v.clone(), along, up: rel.dot(ax2.dorsW) });
  }
  if (!cand.length) throw new Error('[model_foot] không tìm thấy tấm móng ngón cái trong GLB');
  const amax = Math.max(...cand.map((c) => c.along));
  const tip = cand.filter((c) => c.along > amax - 0.05), umax = Math.max(...tip.map((c) => c.up));
  const edgeRest = new THREE.Vector3(); let ne = 0;
  for (const c of tip) if (c.up > umax - 0.02) { edgeRest.add(c.p); ne++; }
  edgeRest.multiplyScalar(1 / Math.max(1, ne));
  const foot = {
    ...rig, name, kind: 'model_foot', soleY: -10.6, edgeRest,
    setPose(p) { const Q = typeof p === 'string' ? MODEL_FOOT_POSES[p] : p; if (!Q) throw new Error(`[model_foot] không có tư thế "${p}"`); rig.apply(footAngles(Q)); return Q; },
    track(keys) { const K = keys.map((k) => ({ t: k.t, pose: toArr(typeof k.pose === 'string' ? MODEL_FOOT_POSES[k.pose] : k.pose) })); const f = poseTrack(K, {}); return (t) => fromArr(f(t)); },
    nailEdge(out = new THREE.Vector3()) { return rig.point('hallux2', edgeRest, out); },
    nailFrame() { const q = new THREE.Quaternion(); rig.bones.hallux2.getWorldQuaternion(q); return q; },
  };
  foot.setPose(pose);
  return foot;
}
