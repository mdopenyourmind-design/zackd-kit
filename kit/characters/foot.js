// foot.js — M10: bàn chân cận cảnh (lưới SDF + rig cổ chân / 5 ngón, ngón cái cử động riêng, móng keratin skinned).
// Đơn vị cm. Hệ bàn chân PHẢI (bind): X = về phía ngón, Y = lên (mu), Z = phía ngón út; gan chân nằm trên mặt y = 0.
import { hyp, smin, smax, smoothstep, clamp, sdTaper, frameOf, fromLocal, add, sub, mul, norm, len, segDist, polygonize, skinWeights } from './sdf.js';
import { el3, phalanx, nailData, qMul, qAxis, jointQuat } from './hand.js';

export const TOES = ['hallux', 'toe2', 'toe3', 'toe4', 'toe5'];

export const FOOT_SPEC = {
  ankle: [4.2, 7.4, 0.1],
  shin: 16,                       // độ dài cẳng chân giữ lại phía trên cổ chân (cm)
  toes: {
    hallux: { mtp: [18.4, 1.75, -2.95], dir: [1, 0.02, -0.06], len: [3.1, 1.95], r: [1.5, 1.42, 1.3], nail: { x0: 0.2 } },
    toe2:   { mtp: [18.9, 1.35, -0.75], dir: [1, -0.02, 0.02], len: [2.2, 1.2, 0.75], r: [0.8, 0.72, 0.68, 0.62] },
    toe3:   { mtp: [18.25, 1.22, 0.8], dir: [1, -0.03, 0.09], len: [1.95, 1.1, 0.7], r: [0.76, 0.68, 0.64, 0.58] },
    toe4:   { mtp: [17.25, 1.12, 2.2], dir: [1, -0.04, 0.17], len: [1.75, 1.0, 0.65], r: [0.72, 0.64, 0.6, 0.55] },
    toe5:   { mtp: [16.0, 1.02, 3.35], dir: [1, -0.05, 0.27], len: [1.45, 0.9, 0.6], r: [0.68, 0.6, 0.56, 0.5] },
  },
  sy: 0.84, sz: 0.96,
  h: 0.1,
};

export function footRig(spec = FOOT_SPEC) {
  const B = [], byName = {};
  const push = (b) => { b.index = B.length; B.push(b); byName[b.name] = b; return b; };
  const Y = [0, 1, 0], A = spec.ankle;
  const top = [A[0] - 0.4, A[1] + spec.shin, A[2]];
  push({ name: 'shin', parent: -1, head: top, frame: frameOf(top, [0, -1, 0], [1, 0, 0]), segs: [[top, [A[0] - 0.2, A[1] + 4.0, A[2]], 2.7]], sigma: 0.45 });
  const foot = push({ name: 'foot', parent: 0, head: A, frame: frameOf(A, [1, 0, 0], Y), segs: [], sigma: 0.6 });
  foot.segs.push([[1.6, 2.6, 0.3], [16.5, 1.4, 0], 1.8], [[3.5, 3.3, -1.2], [17.5, 1.8, -2.6], 1.6], [[2.8, 2.0, 1.5], [15.8, 1.2, 3.0], 1.4], [[1.8, 3.0, 0.2], [A[0], A[1], A[2]], 2.0]);
  for (const t of TOES) {
    const T = spec.toes[t], dir = norm(T.dir);
    let head = T.mtp, parent = foot.index;
    for (let k = 0; k < T.len.length; k++) {
      const tail = add(head, mul(dir, T.len[k]));
      const b = push({ name: `${t}${k + 1}`, parent, head, frame: frameOf(head, dir, Y), len: T.len[k], r: [T.r[k], T.r[k + 1]], sigma: k === 0 ? 0.22 : 0.08 });
      b.segs = [[head, tail, T.r[k + 1] * 0.9]];
      parent = b.index; head = tail;
    }
  }
  return { bones: B, byName };
}

function toeNail(T, b, isHallux) {
  const L = b.len, r0 = b.r[0], r1 = b.r[1];
  const hw = (isHallux ? 0.6 : 0.56) * r0, x0 = L * (T.nail?.x0 ?? 0.3);
  // ngón cái: móng chìa nhẹ quá đầu ngón (để hàm bấm móng luồn được dưới mép tự do)
  if (isHallux) return { x0, x1: L + 0.62 * r1 + 0.18, hw, round: hw * 0.62, recess: 0.06, thick: 0.075, clampX: L + 0.5 * r1, lift: 0.0, liftFrom: 0.8, slope: 0.12 };
  return { x0, x1: L + 0.45 * r1, hw, round: hw * 0.6, recess: 0.045, thick: 0.05, clampX: L + 0.35 * r1, lift: 0.02, liftFrom: 0.85 };
}

export function makeFootSDF(rig, spec = FOOT_SPEC) {
  const by = rig.byName, A = spec.ankle;
  const L3 = [0, 0, 0], P3 = [0, 0, 0];
  const loc = (f, x, y, z, o) => { const dx = x - f.o[0], dy = y - f.o[1], dz = z - f.o[2]; o[0] = dx * f.x[0] + dy * f.x[1] + dz * f.x[2]; o[1] = dx * f.y[0] + dy * f.y[1] + dz * f.y[2]; o[2] = dx * f.z[0] + dy * f.z[1] + dz * f.z[2]; return o; };
  const chains = TOES.map((t) => {
    const T = spec.toes[t], bs = T.len.map((_, k) => by[`${t}${k + 1}`]);
    const last = bs[bs.length - 1];
    return { t, bs, a: bs[0].head, tip: fromLocal(last.frame, [last.len, 0, 0]), rmax: T.r[0] + 0.6, nail: toeNail(T, last, t === 'hallux') };
  });
  const shinTop = A[1] + spec.shin;
  const pspec = { sy: spec.sy, sz: spec.sz };
  return function sdf(x, y, z) {
    P3[0] = x; P3[1] = y; P3[2] = z;
    // cẳng chân (tiết diện elip, bắp phình nhẹ) + gân gót
    let d = sdTaper([y - A[1] - 1.0, x - A[0] + 0.4, z - A[2]], spec.shin + 2, 2.85, 3.5, 0.92, 1.0);
    d = smin(d, el3(x - 0.9, y - 6.5, z - 0.1, 1.2, 4.2, 1.15), 1.0);
    // gót, gan, vòm trong, cột ngoài, mu bàn
    d = smin(d, el3(x - 2.1, y - 2.75, z - 0.25, 2.9, 2.75, 2.75), 1.2);
    d = smin(d, el3(x - 9.5, y - 1.55, z - 1.6, 6.8, 1.5, 1.75), 1.6);      // cột ngoài (chạm đất)
    d = smin(d, el3(x - 10.8, y - 3.1, z + 1.4, 7.2, 2.1, 1.9), 1.7);       // vòm trong (cao)
    d = smin(d, el3(x - 9.0, y - 4.75, z - 0.0, 7.4, 2.35, 3.0), 2.0);        // mu bàn chân
    d = smin(d, el3(x - 16.9, y - 1.65, z - 0.15, 2.4, 1.65, 4.3), 1.3);      // đệm ức bàn chân (khớp ngón)
    d = smin(d, el3(x - 17.4, y - 1.85, z + 2.6, 1.9, 1.6, 1.65), 0.9);      // khối khớp ngón cái
    // mắt cá trong / ngoài
    d = smin(d, el3(x - A[0], y - A[1] - 0.1, z + 2.55, 1.0, 1.25, 0.55), 1.5);
    d = smin(d, el3(x - A[0] + 0.9, y - A[1] + 0.6, z - 2.45, 0.95, 1.2, 0.5), 1.5);
    // gân mu (gân duỗi ngón cái) rất nhẹ
    d = smin(d, segDist(P3, [A[0] + 1.6, A[1] - 0.9, -1.1], [16.6, 2.9, -2.6]) - 0.42, 0.9);
    // ngón
    let dt = 1e9;
    for (const ch of chains) {
      if (segDist(P3, ch.a, ch.tip) - ch.rmax > Math.min(d, dt) + 1.0) continue;
      let dc = 1e9; const n = ch.bs.length;
      for (let k = 0; k < n; k++) {
        const b = ch.bs[k], l = loc(b.frame, x, y, z, L3);
        let dk = phalanx(l, b, pspec, k, k === n - 1, ch.nail);
        // nếp ngang mặt mu khớp ngón
        if (k > 0) {
          const r0 = b.r[0], top = smoothstep(0.4 * r0, 0.8 * r0, l[1]), lat = 1 - smoothstep(0.3 * r0, 0.7 * r0, Math.abs(l[2]));
          if (top * lat > 0) { const w = l[0] - 0.04 * Math.sin(l[2] * 5); dk += 0.03 * top * lat * (Math.exp(-(((w + 0.18) / 0.05) ** 2)) + Math.exp(-(((w - 0.0) / 0.05) ** 2))); }
        }
        dc = k === 0 ? dk : smin(dc, dk, ch.t === 'hallux' ? 0.25 : 0.16);
      }
      dt = Math.min(dt, dc);
    }
    d = smin(d, dt, 0.7);
    // gan chân phẳng trên sàn (y = 0), cắt mềm; cắt cẳng chân ở đỉnh
    d = smax(d, -y, 0.35);
    return Math.max(d, y - shinTop);
  };
}

const CACHE = new Map();
export function footMeshData(spec = FOOT_SPEC) {
  const key = JSON.stringify(spec);
  if (CACHE.has(key)) return CACHE.get(key);
  const rig = footRig(spec), sdf = makeFootSDF(rig, spec);
  const A = spec.ankle;
  const mesh = polygonize(sdf, { min: [-1.6, -0.6, -5.4], max: [26.5, A[1] + spec.shin + 0.3, 6.6], h: spec.h, coarse: 3, project: 2 });
  const bw = rig.bones.map((b) => ({ segs: b.segs, sigma: b.sigma, parent: b.parent }));
  const sw = skinWeights(mesh.positions, bw);
  const n = mesh.positions.length / 3, soft = new Float32Array(n * 2);
  const tips = [];
  for (const t of TOES) { const T = spec.toes[t], b = rig.byName[`${t}${T.len.length}`]; tips.push(fromLocal(b.frame, [b.len * 0.7, 0, 0])); }
  for (let v = 0; v < n; v++) {
    const p = [mesh.positions[v * 3], mesh.positions[v * 3 + 1], mesh.positions[v * 3 + 2]];
    let tip = 0; for (const q of tips) tip = Math.max(tip, Math.exp(-(len(sub(p, q)) ** 2) / 1.0));
    const heel = Math.exp(-(len(sub(p, [1.2, 1.2, 0.2])) ** 2) / 6), sole = smoothstep(0.9, 0.1, p[1]);
    soft[v * 2] = clamp(0.7 * tip);
    soft[v * 2 + 1] = clamp(0.5 * tip + 0.35 * heel + 0.25 * sole);
  }
  const nails = TOES.map((t) => { const T = spec.toes[t], b = rig.byName[`${t}${T.len.length}`]; return nailData(b, t === 'hallux', sdf, bw, toeNail(T, b, t === 'hallux')); });
  const out = { rig, sdf, skin: { positions: mesh.positions, normals: mesh.normals, indices: mesh.indices, skinIndex: sw.index, skinWeight: sw.weight, soft }, nails };
  CACHE.set(key, out);
  return out;
}

export const FOOT_POSES = {
  rest:        { ankle: [0, 0, 0], hallux: [4, 6, 0], toes: [-4, 22, 10, 0] },
  toes_spread: { ankle: [0, 0, 0], hallux: [-6, 0, 10], toes: [-10, 6, 2, 0], spread: [0, 3, -2, -7, -14] },
  toes_curl:   { ankle: [14, 0, 0], hallux: [30, 34, 0], toes: [28, 56, 30, 0] },
  hallux_up:   { ankle: [0, 0, 0], hallux: [-38, -8, 0], toes: [0, 22, 10, 0] },
  tiptoe:      { ankle: [-30, 0, 0], hallux: [-45, 0, 0], toes: [-40, 10, 5, 0] },
};

/** footRotations(pose, mirror) — ankle: [gập mu (+ = mũi chân lên), nghiêng, xoắn]; hallux: [gập MTP (+ = cụp xuống), gập IP, dạng];
 *  toes: [gập MTP, PIP, DIP, dạng] cho ngón 2–5 (ghi đè từng ngón bằng toe2..toe5); spread: [dạng ngón 1..5] */
export function footRotations(pose, mirror = false) {
  const R = {}, a = pose.ankle || [0, 0, 0], h = pose.hallux || [0, 0, 0], tt = pose.toes || [0, 0, 0, 0], sp = pose.spread || [0, 0, 0, 0, 0];
  R.foot = jointQuat(-a[0], a[1], a[2], mirror);         // đổi dấu: + = mũi chân LÊN (gập mu)
  R.hallux1 = jointQuat(h[0], (h[2] || 0) + sp[0], 0, mirror);
  R.hallux2 = jointQuat(h[1], 0, 0, mirror);
  for (let i = 2; i <= 5; i++) {
    const t = pose['toe' + i] || tt;
    R[`toe${i}1`] = jointQuat(t[0], (t[3] || 0) + sp[i - 1], 0, mirror);
    R[`toe${i}2`] = jointQuat(t[1], 0, 0, mirror);
    R[`toe${i}3`] = jointQuat(t[2], 0, 0, mirror);
  }
  return R;
}
