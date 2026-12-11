// props.js — M10: đạo cụ mẫu để thử cầm (đơn vị cm): bấm móng thép (2 lưỡi + chốt + cần, mở/đóng theo t), nhíp, que gỗ.
// Mỗi đạo cụ: { name, group (Object3D, tên = name — khai vật lý theo tên này), setState(v) (thuần), sdf(pLocal) (khoảng cách tới
// đạo cụ trong hệ của group, đúng trạng thái hiện tại — dùng cho grasp), sites (điểm tiếp xúc gợi ý cho tay), grip (tư thế cầm mặc định) }.
import * as THREE from 'three';
import { hardLib, bevelBox, bevelCylinder } from '../materials/hard.js';

const D2R = Math.PI / 180;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** hộp bo: khoảng cách có dấu (cục bộ, tâm 0, nửa cạnh h, bán kính bo r) */
export function sdRoundBox(p, h, r) {
  const qx = Math.abs(p.x) - h[0] + r, qy = Math.abs(p.y) - h[1] + r, qz = Math.abs(p.z) - h[2] + r;
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
  return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - r;
}
function sdCylY(p, r, h) {            // trụ đứng đáy y = 0, cao h
  const dx = Math.hypot(p.x, p.z) - r, dy = Math.max(-p.y, p.y - h);
  return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
}

/** phần cứng: mesh + hàm sdf cục bộ của chính mesh (gom để đo grasp) */
function part(parentObj, geo, mat, name, sdfLocal) {
  const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = m.receiveShadow = true;
  parentObj.add(m); m.userData.sdf = sdfLocal; return m;
}
function sdfOfGroup(group) {
  const parts = []; group.traverse((o) => { if (o.isMesh && o.userData.sdf) parts.push(o); });
  const q = new THREE.Vector3();
  /** snapshot(): chụp ma trận các phần ở trạng thái hiện tại → hàm nhanh (pLocal của group) → khoảng cách */
  const snapshot = () => {
    group.updateMatrixWorld(true);
    const gw = group.matrixWorld;
    const mats = parts.map((m) => new THREE.Matrix4().copy(m.matrixWorld).invert().multiply(gw));   // group → mesh
    return (pLocal) => { let d = 1e9; for (let i = 0; i < parts.length; i++) { q.copy(pLocal).applyMatrix4(mats[i]); const v = parts[i].userData.sdf(q); if (v < d) d = v; } return d; };
  };
  const f = (pLocal) => snapshot()(pLocal);
  f.snapshot = snapshot;
  return f;
}

/**
 * clipper(ctx, { name = 'bam_mong', size = 1 }) → đạo cụ bấm móng. setState(press): 0 = cần nâng, hàm mở · 1 = cần ép, hàm khép kín.
 * Hệ cục bộ: X dọc thân (đuôi x = 0 → hàm x ≈ 5,9), Y = phía cần, Z = bề ngang.
 */
export async function clipper(ctx, { name = 'bam_mong' } = {}) {
  const H = hardLib(ctx);
  const steel = await H.steel({ variant: 'polished', wear: 0.25, scratches: 0.35, scale: 0.8, edgeWidth: 0.025 });
  const steel2 = await H.steel({ variant: 'brushed', wear: 0.3, scratches: 0.3, scale: 0.9, edgeWidth: 0.025, seed: 7 });
  const g = new THREE.Group(); g.name = name;
  const L = 5.9, W = 1.32, T = 0.1, R = 0.035;
  // lưỡi dưới + môi cắt + khối đệm đuôi (cố định)
  const lower = new THREE.Group(); g.add(lower);
  part(lower, bevelBox(L, T, W, R), steel, name + ':luoi_duoi', (p) => sdRoundBox(p, [L / 2, T / 2, W / 2], R)).position.set(L / 2, T / 2, 0);
  part(lower, bevelBox(0.42, 0.32, W, 0.05), steel, name + ':moi_duoi', (p) => sdRoundBox(p, [0.21, 0.16, W / 2], 0.05)).position.set(L - 0.21, 0.16, 0);
  part(lower, bevelBox(0.6, 0.62, W - 0.08, 0.06), steel2, name + ':dem_duoi', (p) => sdRoundBox(p, [0.3, 0.31, (W - 0.08) / 2], 0.06)).position.set(0.32, 0.41, 0);
  // lưỡi trên: xoay quanh đuôi (0,45; 0,77)
  const upperPivot = new THREE.Group(); upperPivot.position.set(0.45, 0.77, 0); g.add(upperPivot);
  part(upperPivot, bevelBox(L - 0.4, T, W, R), steel, name + ':luoi_tren', (p) => sdRoundBox(p, [(L - 0.4) / 2, T / 2, W / 2], R)).position.set((L - 0.4) / 2 - 0.15, 0, 0);
  part(upperPivot, bevelBox(0.42, 0.24, W, 0.05), steel, name + ':moi_tren', (p) => sdRoundBox(p, [0.21, 0.12, W / 2], 0.05)).position.set(L - 0.45 - 0.21 - 0.0, -0.12 - T / 2 + 0.02, 0);
  // chốt (gắn lưỡi dưới, xuyên lưỡi trên)
  const PX = 4.72;
  part(lower, bevelCylinder(0.11, 1.36, 0.02, { radial: 32 }), steel2, name + ':chot', (p) => sdCylY(p, 0.11, 1.36)).position.set(PX, 0, 0);
  // cần: xoay quanh đầu chốt
  const leverPivot = new THREE.Group(); leverPivot.position.set(PX, 1.42, 0); g.add(leverPivot);
  const LL = 5.75, LW = 1.18;
  part(leverPivot, bevelBox(LL, 0.1, LW, 0.04), steel, name + ':can', (p) => sdRoundBox(p, [LL / 2, 0.05, LW / 2], 0.04)).position.set(-LL / 2 + 0.5, 0, 0);
  part(leverPivot, bevelBox(0.5, 0.34, LW - 0.1, 0.06), steel2, name + ':cam', (p) => sdRoundBox(p, [0.25, 0.17, (LW - 0.1) / 2], 0.06)).position.set(0.36, -0.16, 0);
  part(leverPivot, bevelCylinder(0.24, 0.1, 0.03, { radial: 32 }), steel2, name + ':mu_chot', (p) => sdCylY(p, 0.24, 0.1)).position.set(0, 0.04, 0);
  const sdf = sdfOfGroup(g);
  const LEVER_OPEN = 17, LEVER_CLOSED = 2.5, GAP_ANG = 1.6;   // độ
  const prop = {
    name, group: g, kind: 'clipper', sdf, state: 0,
    setState(press) {
      const p = Math.min(1, Math.max(0, press));
      leverPivot.rotation.z = -(LEVER_OPEN + (LEVER_CLOSED - LEVER_OPEN) * p) * D2R;      // − = nâng đuôi cần
      upperPivot.rotation.z = -GAP_ANG * smooth(0.25, 1, p) * D2R;                         // khép hàm
      this.state = p; g.updateMatrixWorld(true);
    },
    // điểm tiếp xúc gợi ý (hệ cục bộ cần / thân, theo trạng thái hiện tại) → hệ group
    site(nameS) {
      g.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
      if (nameS === 'lever_press') return { p: new THREE.Vector3(-3.5, 0.05, 0).applyMatrix4(leverPivot.matrixWorld).applyMatrix4(inv), n: new THREE.Vector3(0, 1, 0).transformDirection(leverPivot.matrixWorld).transformDirection(inv) };
      if (nameS === 'under') return { p: new THREE.Vector3(1.3, 0, 0), n: new THREE.Vector3(0, -1, 0) };
      if (nameS === 'jaw') return { p: new THREE.Vector3(L - 0.1, 0.41, 0), n: new THREE.Vector3(1, 0, 0) };
      return null;
    },
    // tư thế cầm mặc định: thumb ép đuôi cần, ngón trỏ đỡ dưới lưỡi dưới; các ngón còn lại cuộn tự do
    grip: { pose: 'grip_tool', contacts: { thumb: 'lever_press', index: 'under' }, axis: 'x', up: 'thumb' },
  };
  prop.setState(0);
  return prop;
}

/** nhíp: 2 nhánh thép thon, kẹp theo setState(v): 0 = mở, 1 = khép. X dọc nhíp (đuôi x = 0, mũi x = 9). */
export async function tweezers(ctx, { name = 'nhip' } = {}) {
  const H = hardLib(ctx);
  const steel = await H.steel({ variant: 'brushed', wear: 0.2, scratches: 0.25, scale: 0.9, edgeWidth: 0.02 });
  const g = new THREE.Group(); g.name = name;
  const L = 9, arms = [];
  for (const s of [1, -1]) {
    const pv = new THREE.Group(); pv.position.set(0.3, 0, 0); g.add(pv);
    const geo = bevelBox(L, 0.07, 0.55, 0.025, { seg: 3 });
    const P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i) + L / 2, k = 1 - 0.55 * (x / L); P.setZ(i, P.getZ(i) * k); }
    geo.computeVertexNormals();
    const m = part(pv, geo, steel, `${name}:nhanh${s > 0 ? 1 : 2}`, (p) => sdRoundBox({ x: p.x, y: p.y, z: p.z / (1 - 0.55 * Math.min(1, Math.max(0, (p.x + L / 2) / L))) }, [L / 2, 0.035, 0.275], 0.025) * 0.7);
    m.position.set(L / 2, 0.06 * s, 0);
    arms.push({ pv, s });
  }
  part(g, bevelBox(0.7, 0.26, 0.6, 0.06), steel, name + ':duoi', (p) => sdRoundBox(p, [0.35, 0.13, 0.3], 0.06)).position.set(0.3, 0, 0);
  const sdf = sdfOfGroup(g);
  return {
    name, group: g, kind: 'tweezers', sdf, state: 0,
    setState(v) { const a = (1 - Math.min(1, Math.max(0, v))) * 5.5 + 0.35; for (const { pv, s } of arms) pv.rotation.z = s * a * D2R; this.state = v; g.updateMatrixWorld(true); },
    site(n) { return n === 'arm_top' ? { p: new THREE.Vector3(5.5, 0.6, 0), n: new THREE.Vector3(0, 1, 0) } : n === 'arm_bottom' ? { p: new THREE.Vector3(5.5, -0.6, 0), n: new THREE.Vector3(0, -1, 0) } : null; },
    grip: { pose: 'pinch', contacts: { thumb: 'arm_top', index: 'arm_bottom' }, axis: 'x', up: 'thumb' },
  };
}

/** que gỗ (trụ bo hai đầu, gỗ sồi phủ dầu). X dọc que, dài len (cm). */
export async function stick(ctx, { name = 'que_go', len = 12, radius = 0.28 } = {}) {
  const H = hardLib(ctx);
  const wood = await H.wood({ species: 'oak', finish: 'oiled', scale: 0.5, edgeWidth: 0.03 });
  const g = new THREE.Group(); g.name = name;
  const geo = new THREE.CapsuleGeometry(radius, len - 2 * radius, 12, 32); geo.rotateZ(Math.PI / 2);
  part(g, geo, wood, name + ':than', (p) => { const x = Math.max(Math.abs(p.x) - (len / 2 - radius), 0); return Math.hypot(x, p.y, p.z) - radius; }).position.set(len / 2, 0, 0);
  return {
    name, group: g, kind: 'stick', sdf: sdfOfGroup(g), state: 0, setState() {},
    site(n) { return n === 'top' ? { p: new THREE.Vector3(3, radius, 0), n: new THREE.Vector3(0, 1, 0) } : n === 'bottom' ? { p: new THREE.Vector3(3.3, -radius, 0), n: new THREE.Vector3(0, -1, 0) } : null; },
    grip: { pose: 'hold_small', contacts: { thumb: 'top', index: 'bottom' }, axis: 'x', up: 'thumb' },
  };
}

/** ghế đẩu gỗ (mặt ngồi cao h cm, đáy y = 0) — cho tư thế ngồi của nhân vật */
export async function stool(ctx, { name = 'ghe', h = 40, w = 38, d = 34 } = {}) {
  const H = hardLib(ctx);
  const wood = await H.wood({ species: 'oak', finish: 'oiled', scale: 6, edgeWidth: 0.3 });
  const g = new THREE.Group(); g.name = name;
  part(g, bevelBox(w, 3.2, d, 0.8, { seg: 3 }), wood, name + ':mat', (p) => sdRoundBox(p, [w / 2, 1.6, d / 2], 0.8)).position.set(0, h - 1.6, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    part(g, bevelCylinder(1.6, h - 3.2, 0.3, { radial: 20 }), wood, name + ':chan', (p) => sdCylY(p, 1.6, h - 3.2)).position.set(sx * (w / 2 - 3), 0, sz * (d / 2 - 3));
  }
  return { name, group: g, kind: 'stool', sdf: sdfOfGroup(g), state: 0, setState() {}, site() { return null; }, grip: null };
}

export const PROPS = { clipper, tweezers, stick, stool };
