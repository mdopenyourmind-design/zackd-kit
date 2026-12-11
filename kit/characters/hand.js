// hand.js — M10: bàn tay cận cảnh (lưới SDF liền khối + rig xương ngón + skinning mượt + móng keratin skinned theo cùng xương).
// Đơn vị: cm (1 đơn vị cảnh = 1 cm → config.physics.metersPerUnit = 0.01). Hệ bàn tay (bind):
//   X = hướng các ngón (cổ tay ở gốc 0), Y = mu bàn tay, Z = phía ngón út (tay PHẢI; tay trái = đối xứng Z → −Z).
// Dữ liệu giải phẫu ở HAND_SPEC (đổi tỉ lệ ngón / độ thô bằng dữ liệu, không sửa mã).
import { hyp, smin, smax, smoothstep, clamp, sdTaper, sdEllipsoid, sdSphere, polyDist2, segDist, frameOf, toLocal, fromLocal,
  add, sub, mul, norm, cross, dot, len, polygonize, relax, skinWeights } from './sdf.js';

export const FINGERS = ['index', 'middle', 'ring', 'pinky'];

/** Số đo tay phải mặc định (cm). Hơi to so với người thật (~19 cm cổ tay → đầu ngón giữa) để đọc rõ trên điện thoại. */
export const HAND_SPEC = {
  fingers: {
    index:  { mcp: [9.35, 0.12, -2.86], dir: [1, 0.0, -0.075], len: [4.3, 2.55, 1.65], r: [1.03, 0.92, 0.84, 0.75] },
    middle: { mcp: [9.85, 0.18, -0.84], dir: [1, 0.0, -0.012], len: [4.7, 2.95, 1.8], r: [1.06, 0.95, 0.86, 0.77] },
    ring:   { mcp: [9.45, 0.10, 1.2], dir: [1, 0.0, 0.05], len: [4.4, 2.75, 1.7], r: [1.01, 0.91, 0.82, 0.74] },
    pinky:  { mcp: [8.55, -0.08, 3.07], dir: [1, -0.02, 0.13], len: [3.5, 2.1, 1.5], r: [0.89, 0.8, 0.73, 0.66] },
  },
  thumb: {
    cmc: [1.55, -0.6, -1.85], mcp: [4.95, -1.45, -3.9],
    dir2: [0.84, -0.22, -0.5], dir3: [0.9, -0.14, -0.42], up: [0.05, 0.55, -0.83],
    len: [3.05, 2.15], r: [1.22, 1.02, 0.93, 0.82],
  },
  forearm: 9,          // độ dài cẳng tay phía sau cổ tay (cm)
  sy: 0.84, sz: 0.93,  // tiết diện ngón (dày / rộng so với bán kính)
  creases: 1,          // độ sâu nếp (0 = tắt)
  h: 0.085,            // cỡ ô lưới đa giác hóa (cm). Toàn thân dùng thô hơn
};

// ---------------------------------------------------------------- khung xương (bind)
/**
 * handRig(spec, side) → { bones: [{ name, parent, head, frame, segs, sigma, len, r }], byName }
 * Thứ tự cố định: forearm, hand, thumb1..3, index1..3, middle1..3, ring1..3, pinky1..3.
 */
export function handRig(spec = HAND_SPEC) {
  const B = [], byName = {};
  const push = (b) => { b.index = B.length; B.push(b); byName[b.name] = b; return b; };
  const I = [1, 0, 0], Y = [0, 1, 0];
  push({ name: 'forearm', parent: -1, head: [-spec.forearm, 0, 0], frame: frameOf([-spec.forearm, 0, 0], I, Y), segs: [[[-spec.forearm - 1, 0, 0], [-1.4, 0, 0], 2.55]], sigma: 0.7 });
  const hand = push({ name: 'hand', parent: 0, head: [0, 0, 0], frame: frameOf([0, 0, 0], I, Y), segs: [], sigma: 0.45 });
  // xương bàn (đốt bàn) làm các đoạn của xương 'hand'
  const T = spec.thumb;
  for (const f of FINGERS) { const F = spec.fingers[f]; hand.segs.push([[0.6, F.mcp[1] * 0.5, F.mcp[2] * 0.52], F.mcp, F.r[0] * 1.05]); }
  hand.segs.push([[0.2, -0.4, 0], [5.5, -0.7, 2.0], 1.2]);           // khối bàn phía út
  // ngón cái
  const d1 = norm(sub(T.mcp, T.cmc));
  const t1 = push({ name: 'thumb1', parent: hand.index, head: T.cmc, frame: frameOf(T.cmc, d1, T.up), len: len(sub(T.mcp, T.cmc)), r: [T.r[0], T.r[1]], sigma: 0.55 });
  t1.segs = [[T.cmc, T.mcp, T.r[0] * 0.95]];
  const p2 = add(T.mcp, mul(norm(T.dir2), T.len[0]));
  const t2 = push({ name: 'thumb2', parent: t1.index, head: T.mcp, frame: frameOf(T.mcp, T.dir2, T.up), len: T.len[0], r: [T.r[1], T.r[2]], sigma: 0.12 });
  t2.segs = [[T.mcp, p2, T.r[1] * 0.9]];
  const p3 = add(p2, mul(norm(T.dir3), T.len[1]));
  const t3 = push({ name: 'thumb3', parent: t2.index, head: p2, frame: frameOf(p2, T.dir3, T.up), len: T.len[1], r: [T.r[2], T.r[3]], sigma: 0.07 });
  t3.segs = [[p2, p3, T.r[3] * 0.95]];
  // 4 ngón
  for (const f of FINGERS) {
    const F = spec.fingers[f], dir = norm(F.dir);
    let head = F.mcp, parent = hand.index;
    for (let k = 0; k < 3; k++) {
      const tail = add(head, mul(dir, F.len[k]));
      const b = push({ name: `${f}${k + 1}`, parent, head, frame: frameOf(head, dir, Y), len: F.len[k], r: [F.r[k], F.r[k + 1]], sigma: k === 0 ? 0.16 : 0.07 });
      b.segs = [[head, tail, F.r[k + 1] * 0.92]];
      parent = b.index; head = tail;
    }
  }
  return { bones: B, byName };
}

// ---------------------------------------------------------------- SDF bàn tay
/** ellipsoid không cấp phát */
export function el3(x, y, z, a, b, c) {
  const k0 = hyp(x / a, y / b, z / c), k1 = hyp(x / (a * a), y / (b * b), z / (c * c));
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(a, b, c);
}
export function phalanx(l, b, spec, k, isDistal, nail) {
  const L = b.len, r0 = b.r[0], r1 = b.r[1];
  let d = sdTaper(l, L, r0, r1, spec.sy, spec.sz);
  // đệm bụng ngón (phía lòng) → nếp gấp tự nhiên giữa các đệm ở khớp
  const pr = 0.5 * (r0 + r1);
  if (isDistal) d = smin(d, el3(l[0] - L * 0.6, l[1] + pr * 0.2, l[2], L * 0.46, pr * 0.74, pr * 0.9), 0.22);
  else d = smin(d, el3(l[0] - L * 0.52, l[1] + pr * 0.26, l[2], L * 0.42, pr * 0.6, pr * 0.82), 0.2);
  // u khớp mặt mu ở gốc đốt (khớp PIP / DIP)
  if (k > 0) d = smin(d, el3(l[0] + 0.02, l[1] - r0 * 0.42, l[2], r0 * 0.46, r0 * 0.4, r0 * 0.6), 0.22);
  if (isDistal && nail) {
    // mu đốt xa phẳng hơn (giường móng), rồi lõm giường móng + nếp da quanh móng
    const top = smoothstep(0.25 * r1, 0.7 * r1, l[1]);
    const sd = nailSD(l[0], l[2], nail);
    const inside = 1 - smoothstep(-0.05, 0.0, sd);
    d += nail.recess * inside * top;
    const distal = smoothstep(nail.x1 - 0.32, nail.x1 - 0.1, l[0]);
    const fold = Math.exp(-(((sd - 0.012) / 0.04) ** 2)) * (1 - distal);
    d -= 0.045 * fold * top;
  }
  return d;
}

/** khoảng cách có dấu tới viền móng (hộp bo góc, thon dần về phía gốc) trong mặt (x, z) của đốt xa */
export function nailSD(x, z, n) {
  const cx = (n.x0 + n.x1) / 2, hx = (n.x1 - n.x0) / 2 - n.round, hz = n.hw - n.round;
  const taper = 1 - 0.1 * clamp((n.x1 - x) / (n.x1 - n.x0));
  const qx = Math.abs(x - cx) - hx, qz = Math.abs(z) / taper - hz;
  return hyp(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - n.round;
}

export function nailParams(b, isThumb) {
  const L = b.len, r1 = b.r[1], r0 = b.r[0];
  const hw = (isThumb ? 0.66 : 0.63) * r0;
  return { x0: L * (isThumb ? 0.22 : 0.26), x1: L + 0.5 * r1, hw, round: hw * 0.55, recess: 0.055, thick: 0.05, clampX: L + 0.4 * r1, lift: 0.03, liftFrom: 0.86 };
}

const CREASES = [     // nếp lòng bàn tay (mặt x, z của hệ bàn tay; mặt lòng)
  { pts: [[7.85, 4.15], [7.45, 3.0], [7.55, 1.6], [7.85, 0.25], [8.35, -1.3]], depth: 0.075, w: 0.075 },          // đường tim
  { pts: [[7.5, -3.85], [6.85, -2.6], [6.3, -1.1], [5.85, 0.6], [5.55, 2.1]], depth: 0.07, w: 0.07 },            // đường trí
  { pts: [[7.35, -3.65], [6.0, -2.75], [4.6, -2.05], [3.2, -1.65], [1.9, -1.35], [0.9, -0.95]], depth: 0.075, w: 0.075 },   // đường đời
  { pts: [[0.45, -2.4], [0.4, 0.0], [0.5, 2.4]], depth: 0.05, w: 0.06 }, { pts: [[-0.35, -2.3], [-0.4, 2.3]], depth: 0.035, w: 0.06 },  // cổ tay
];

/** makeHandSDF(rig, spec) → hàm sdf(x, y, z) trong hệ bàn tay (bind). Viết không cấp phát (mảng nháp) để đa giác hóa nhanh. */
export function makeHandSDF(rig, spec = HAND_SPEC) {
  const by = rig.byName, cr = spec.creases ?? 1;
  const L3 = [0, 0, 0], E3 = [0, 0, 0];
  const loc = (f, x, y, z, o) => { const dx = x - f.o[0], dy = y - f.o[1], dz = z - f.o[2]; o[0] = dx * f.x[0] + dy * f.x[1] + dz * f.x[2]; o[1] = dx * f.y[0] + dy * f.y[1] + dz * f.y[2]; o[2] = dx * f.z[0] + dy * f.z[1] + dz * f.z[2]; return o; };
  const ell = el3;
  const chains = [['thumb1', 'thumb2', 'thumb3'], ...FINGERS.map((f) => [f + '1', f + '2', f + '3'])].map((names) => {
    const bs = names.map((n) => by[n]);
    const a = bs[0].head, tip = fromLocal(bs[2].frame, [bs[2].len, 0, 0]);
    const rmax = Math.max(...bs.map((b) => b.r[0])) + 0.6;
    const nail = nailParams(bs[2], names[0] === 'thumb1');
    return { bs, a, tip, rmax, nail, thumb: names[0] === 'thumb1' };
  });
  const thFr = by.thumb1.frame;
  const mcps = FINGERS.map((f) => spec.fingers[f].mcp);
  const meta = mcps.map((m) => { const a = [0.9, m[1] * 0.4, m[2] * 0.5], dir = sub(m, a); return { f: frameOf(a, dir, [0, 1, 0]), L: len(dir) }; });
  const webs = [0, 1, 2].map((i) => { const a = mcps[i], b = mcps[i + 1]; return [(a[0] + b[0]) / 2 + 1.0, (a[1] + b[1]) / 2 - 0.35, (a[2] + b[2]) / 2]; });
  const P3 = [0, 0, 0];
  return function sdf(x, y, z) {
    P3[0] = x; P3[1] = y; P3[2] = z;
    // cẳng tay + cổ tay: côn tiết diện elip
    L3[0] = -x + 1.0; L3[1] = y; L3[2] = z;
    let d = sdTaper(L3, spec.forearm + 2.5, 2.62, 3.05, 0.7, 1.0);
    // khối bàn: các đốt bàn hợp mượt → mu có gờ nhẹ
    for (let i = 0; i < 4; i++) d = smin(d, sdTaper(loc(meta[i].f, x, y, z, L3), meta[i].L, 1.3, 1.02, 0.8, 1.0), 1.5);
    // gò cái, gò út, đệm dưới khớp ngón
    loc(thFr, x, y, z, L3);
    d = smin(d, ell(L3[0] - 1.4, L3[1] + 0.45, L3[2] + 0.25, 2.6, 1.35, 1.5), 0.9);
    d = smin(d, ell(x - 4.0, y + 0.55, z - 2.45, 3.4, 1.05, 1.25), 1.0);
    d = smin(d, ell(x - 8.15, y + 0.6, z - 0.15, 1.25, 0.8, 3.55), 0.7);
    // u xương cổ tay phía út + u khớp đốt bàn (mặt mu)
    d = smin(d, el3(x + 0.6, y - 0.7, z - 2.3, 0.75, 0.45, 0.5), 0.8);
    for (let i = 0; i < 4; i++) d = smin(d, el3(x - mcps[i][0] + 0.15, y - mcps[i][1] - 0.32, z - mcps[i][2], 0.62, 0.5, 0.55 - 0.04 * i), 0.6);
    // màng giữa các ngón (phía lòng, đến ~1/3 đốt gần)
    for (let i = 0; i < 3; i++) d = smin(d, ell(x - webs[i][0], y - webs[i][1], z - webs[i][2], 1.15, 0.55, 0.85), 0.5);
    // nếp lòng bàn tay
    if (cr > 0 && y < -0.2 && x < 9) {
      const mask = smoothstep(-0.2, -0.75, y);
      for (const c of CREASES) { const dd = polyDist2(x, z, c.pts); if (dd < 4 * c.w) d += cr * c.depth * mask * Math.exp(-((dd / c.w) ** 2)); }
    }
    // ngón
    let df = 1e9;
    for (const ch of chains) {
      if (segDist(P3, ch.a, ch.tip) - ch.rmax > Math.min(d, df) + 1.0) continue;
      let dc = 1e9;
      for (let k = 0; k < 3; k++) {
        const b = ch.bs[k], l = loc(b.frame, x, y, z, L3);
        let dk = phalanx(l, b, spec, k, k === 2, ch.nail);
        if (cr > 0) {
          const r0 = b.r[0];
          if (k > 0) {
            const palm = smoothstep(-0.15 * r0, -0.6 * r0, l[1]), lat = 1 - smoothstep(0.55 * r0, 0.95 * r0, Math.abs(l[2]));
            if (palm * lat > 0) { if (k === 1) dk += cr * 0.07 * palm * lat * (Math.exp(-(((l[0] + 0.14) / 0.065) ** 2)) + Math.exp(-(((l[0] - 0.12) / 0.065) ** 2))); else dk += cr * 0.07 * palm * lat * Math.exp(-(((l[0] + 0.02) / 0.065) ** 2)); }
            const top = smoothstep(0.45 * r0, 0.8 * r0, l[1]), lat2 = 1 - smoothstep(0.25 * r0, 0.62 * r0, Math.abs(l[2]));
            if (top * lat2 > 0) {
              const w = l[0] - 0.04 * Math.sin(l[2] * 4.0);
              const g = k === 1 ? Math.exp(-(((w + 0.3) / 0.05) ** 2)) + Math.exp(-(((w + 0.12) / 0.05) ** 2)) + Math.exp(-(((w - 0.06) / 0.05) ** 2)) : Math.exp(-(((w + 0.12) / 0.05) ** 2)) + Math.exp(-(((w - 0.04) / 0.05) ** 2));
              dk += cr * 0.026 * top * lat2 * g;
            }
          } else if (!ch.thumb) {
            const palm = smoothstep(-0.15 * r0, -0.6 * r0, l[1]), lat = 1 - smoothstep(0.55 * r0, 0.95 * r0, Math.abs(l[2]));
            if (palm * lat > 0) dk += cr * 0.06 * palm * lat * Math.exp(-(((l[0] - 1.55) / 0.07) ** 2));     // nếp gốc ngón (ngang mức màng)
          }
        }
        dc = k === 0 ? dk : smin(dc, dk, 0.16);
      }
      if (ch.thumb) d = smin(d, dc, 0.9);
      else df = Math.min(df, dc);
    }
    // ngón hợp với bàn: gốc ngón mượt, giữa các ngón KHÔNG dính (min thường giữa các ngón)
    return smin(d, df, 0.55);
  };
}

// ---------------------------------------------------------------- dữ liệu lưới (thuần JS, có cache theo spec)
const CACHE = new Map();
/**
 * handMeshData(spec) → { rig, skin: { positions, normals, indices, skinIndex, skinWeight, soft }, nails: [{ positions, normals, uvs, indices, skinIndex, skinWeight }] , ms }
 * Thuần, tất định. Cache theo JSON(spec) để nhiều cảnh trong một trang không dựng lại.
 */
export function handMeshData(spec = HAND_SPEC) {
  const key = JSON.stringify(spec);
  if (CACHE.has(key)) return CACHE.get(key);
  const t0 = typeof performance !== 'undefined' ? 0 : 0;
  const rig = handRig(spec), sdf = makeHandSDF(rig, spec), h = spec.h;
  const ext = rig.bones.reduce((m, b) => { for (const s of b.segs) for (const q of [s[0], s[1]]) for (let i = 0; i < 3; i++) { m[0][i] = Math.min(m[0][i], q[i] - s[2] - 1.6); m[1][i] = Math.max(m[1][i], q[i] + s[2] + 1.6); } return m; }, [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]);
  ext[0][0] = -spec.forearm - 0.2;    // cắt cẳng tay hở ở đầu (vật lý: lưới vẫn kín vì mặt cắt nằm ngoài hộp → dùng nắp)
  const mesh = polygonize((x, y, z) => Math.max(sdf(x, y, z), -spec.forearm - x), { min: ext[0], max: ext[1], h, coarse: 3, project: 2 });
  const bw = rig.bones.map((b) => ({ segs: b.segs, sigma: b.sigma, parent: b.parent }));
  const sw = skinWeights(mesh.positions, bw);
  // aSoft: x = độ mỏng (đầu ngón, mép màng), y = ửng (đầu ngón, u khớp mu, gò lòng)
  const n = mesh.positions.length / 3, soft = new Float32Array(n * 2);
  const tips = [], knuckles = [];
  for (const b of rig.bones) if (/[23]$/.test(b.name)) { knuckles.push(fromLocal(b.frame, [0, b.r[0] * 0.6, 0])); if (/3$/.test(b.name)) tips.push(fromLocal(b.frame, [b.len * 0.75, 0, 0])); }
  for (const f of FINGERS) knuckles.push(add(spec.fingers[f].mcp, [0, 0.9, 0]));
  for (let v = 0; v < n; v++) {
    const p = [mesh.positions[v * 3], mesh.positions[v * 3 + 1], mesh.positions[v * 3 + 2]];
    let tip = 0, kn = 0;
    for (const q of tips) tip = Math.max(tip, Math.exp(-(len(sub(p, q)) ** 2) / 0.9));
    for (const q of knuckles) kn = Math.max(kn, Math.exp(-(len(sub(p, q)) ** 2) / 0.35));
    const palm = smoothstep(-0.4, -1.2, p[1]) * smoothstep(1.0, 3.0, p[0]) * (1 - smoothstep(8.5, 10, p[0]));
    soft[v * 2] = clamp(0.8 * tip);
    soft[v * 2 + 1] = clamp(0.55 * tip + 0.45 * kn + 0.22 * palm);
  }
  // móng (5) — bám mặt đốt xa, skinned theo cùng xương
  const nails = [];
  for (const nm of ['thumb3', 'index3', 'middle3', 'ring3', 'pinky3']) nails.push(nailData(rig.byName[nm], nm === 'thumb3', sdf, bw));
  const out = { rig, sdf, skin: { positions: mesh.positions, normals: mesh.normals, indices: mesh.indices, skinIndex: sw.index, skinWeight: sw.weight, soft }, nails };
  CACHE.set(key, out);
  return out;
}

/** tấm móng: lưới thấu kính (uv: u ngang, v gốc → mép tự do) đặt theo mặt mu đốt xa (dò tia theo −Y cục bộ tới mặt SDF chưa lõm) */
export function nailData(b, isThumb, sdf, bw, np = null) {
  const n = np || nailParams(b, isThumb), f = b.frame;
  const segU = 28, segV = 34, X0 = n.x0 - 0.06, X1 = n.x1, W = n.hw + 0.035, FE = n.liftFrom ?? 0.86;
  const topAt = (x, z) => {        // mặt da (đã lõm) tại (x, z) cục bộ: dò từ trên xuống
    const xx = Math.min(x, n.clampX ?? b.len - 0.12);
    let lo = -0.2, hi = b.r[0] * 1.6;
    for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (sdf(...fromLocal(f, [xx, m, z])) > 0) hi = m; else lo = m; }
    return (lo + hi) / 2;
  };
  const P = [], N = [], UV = [], I = [];
  // hai mặt: trên (off = +thick) và dưới (off = 0); mép bo bằng cách khép độ dày về 0 ở viền
  const rows = segV + 1, cols = segU + 1;
  for (let side = 0; side < 2; side++) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const u = i / segU, v = j / segV;
    const x = X0 + (X1 - X0) * v;
    const taper = 1 - 0.1 * clamp((X1 - x) / (X1 - X0));
    const z = (u * 2 - 1) * W * taper;
    const edge = Math.min(1, 4 * Math.min(u, 1 - u)) * Math.min(1, 6 * Math.min(v, 1 - v) + (v > 0.5 ? 0.35 : 0));
    const th = n.thick * Math.sqrt(Math.max(0, edge));
    const lift = (n.lift ?? 0.03) * Math.max(0, (v - FE) / (1 - FE)) ** 1.5 + Math.max(0, x - (n.clampX ?? 1e9)) * (n.slope ?? 0);       // mép tự do hơi vểnh, không bám da
    const y0 = topAt(x, z) - 0.006 + lift;      // mặt dưới nằm trong lõm (bên dưới mặt da quanh móng)
    const y = side === 0 ? y0 + th : y0 + 0.002;
    P.push(...fromLocal(f, [x, y, z])); UV.push(u, v);
  }
  const off = rows * cols;
  for (let j = 0; j < segV; j++) for (let i = 0; i < segU; i++) {
    const a = j * cols + i, b2 = a + 1, c = a + cols, d = c + 1;
    I.push(a, c, b2, b2, c, d);                       // mặt trên
    I.push(off + a, off + b2, off + c, off + b2, off + d, off + c);   // mặt dưới (ngược chiều)
  }
  // khâu viền (nối trên–dưới) để tấm kín
  const ring = [];
  for (let i = 0; i < segU; i++) ring.push(i);
  for (let j = 0; j < segV; j++) ring.push(j * cols + segU);
  for (let i = segU; i > 0; i--) ring.push(segV * cols + i);
  for (let j = segV; j > 0; j--) ring.push(j * cols);
  for (let k = 0; k < ring.length; k++) { const a = ring[k], b2 = ring[(k + 1) % ring.length]; I.push(a, b2, off + a, b2, off + b2, off + a); }
  const pos = new Float32Array(P);
  const sw = skinWeights(pos, bw);
  return { positions: pos, uvs: new Float32Array(UV), indices: new Uint32Array(I), skinIndex: sw.index, skinWeight: sw.weight, bone: b.name, params: n };
}

// ---------------------------------------------------------------- tư thế → quaternion cục bộ (thuần, mảng [x,y,z,w])
const D2R = Math.PI / 180;
export function qMul(a, b) {
  return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
}
export const qAxis = (ax, deg) => { const h = deg * D2R / 2, s = Math.sin(h); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(h)]; };
export function qSlerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], bb = b;
  if (d < 0) { d = -d; bb = b.map((v) => -v); }
  if (d > 0.9995) { const r = a.map((v, i) => v + (bb[i] - v) * t); const l = Math.sqrt(r[0] * r[0] + r[1] * r[1] + r[2] * r[2] + r[3] * r[3]) || 1; return r.map((v) => v / l); }
  const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
  return a.map((v, i) => v * wa + bb[i] * wb);
}
/** xoay cục bộ của MỘT xương theo bộ góc (độ): flex quanh −Z, spread quanh Y, twist quanh X (thứ tự: twist · spread · flex) */
export function jointQuat(flex = 0, spread = 0, twist = 0, mirror = false) {
  const s = mirror ? -1 : 1;
  return qMul(qMul(qAxis([1, 0, 0], twist * s), qAxis([0, 1, 0], spread * s)), qAxis([0, 0, 1], -flex));
}

/**
 * poseRotations(pose, mirror) → { boneName: [x,y,z,w] } (xoay TƯ THẾ, nhân sau xoay nghỉ)
 * pose = { wrist: [gập, lệch, xoắn], thumb: [gập CMC, dạng CMC, xoắn CMC, gập MCP, gập IP],
 *          index|middle|ring|pinky: [gập MCP, gập PIP, gập DIP, dạng] }  (độ; dạng + = về phía ngón cái)
 */
export function poseRotations(pose, mirror = false) {
  const R = {};
  const w = pose.wrist || [0, 0, 0];
  R.hand = jointQuat(w[0], w[1], w[2], mirror);
  const t = pose.thumb || [0, 0, 0, 0, 0];
  R.thumb1 = jointQuat(t[0], -t[1], t[2], mirror);     // dạng + = về phía các ngón (đối chiếu)
  R.thumb2 = jointQuat(t[3], 0, 0, mirror);
  R.thumb3 = jointQuat(t[4], 0, 0, mirror);
  for (const f of FINGERS) {
    const a = pose[f] || [0, 0, 0, 0];
    R[f + '1'] = jointQuat(a[0], a[3] || 0, 0, mirror);
    R[f + '2'] = jointQuat(a[1], 0, 0, mirror);
    R[f + '3'] = jointQuat(a[2], 0, 0, mirror);
  }
  return R;
}

// ---------------------------------------------------------------- FK thuần + IK ngón cái (dùng để dựng tư thế chụm / nắm)
function quatFromFrame(f) {
  const m00 = f.x[0], m10 = f.x[1], m20 = f.x[2], m01 = f.y[0], m11 = f.y[1], m21 = f.y[2], m02 = f.z[0], m12 = f.z[1], m22 = f.z[2];
  const tr = m00 + m11 + m22; let x, y, z, w;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); w = 0.25 / s; x = (m21 - m12) * s; y = (m02 - m20) * s; z = (m10 - m01) * s; }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); w = (m21 - m12) / s; x = 0.25 * s; y = (m01 + m10) / s; z = (m02 + m20) / s; }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); w = (m02 - m20) / s; x = (m01 + m10) / s; y = 0.25 * s; z = (m12 + m21) / s; }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = 0.25 * s; }
  return [x, y, z, w];
}
const qConj = (q) => [-q[0], -q[1], -q[2], q[3]];
export function qRot(q, v) { const p = qMul(qMul(q, [v[0], v[1], v[2], 0]), qConj(q)); return [p[0], p[1], p[2]]; }

/** handFK(rig, R) → { at(name, local[3]) → điểm hệ bàn tay } với R = poseRotations(...) (tay phải, không lật) */
export function handFK(rig, R) {
  const B = rig.bones, W = [], P = [];
  const W0 = B.map((b) => quatFromFrame(b.frame));
  for (let i = 0; i < B.length; i++) {
    const b = B[i], r = R[b.name] || [0, 0, 0, 1];
    if (b.parent < 0) { W[i] = qMul(W0[i], r); P[i] = b.head.slice(); continue; }
    const pa = b.parent, rel = qMul(qConj(W0[pa]), W0[i]), lp = qRot(qConj(W0[pa]), sub(b.head, B[pa].head));
    W[i] = qMul(qMul(W[pa], rel), r);
    P[i] = add(P[pa], qRot(W[pa], lp));
  }
  const by = rig.byName;
  return { at: (n, l) => add(P[by[n].index], qRot(W[by[n].index], l)), dir: (n, l) => qRot(W[by[n].index], l) };
}

/**
 * solveThumb(rig, pose, target) → pose mới với thumb đã giải (hạ tọa độ từng biến, bước giảm dần; tất định).
 * target = { bone, local: [x,y,z], normal: [x,y,z] (pháp tuyến mặt đích, hệ xương), gap } — đệm ngón cái chạm điểm đó.
 */
export function solveThumb(rig, pose, target, { extra = [] } = {}) {
  // biến: 5 góc ngón cái + (tuỳ chọn) góc khác, vd extra = [['index', 0, 20, 80], ['index', 1, 20, 90]]
  const vars = [0, 1, 2, 3, 4].map((i) => ['thumb', i, [-25, -25, -45, -15, -20][i], [70, 75, 70, 70, 85][i]]).concat(extra);
  const t3 = rig.byName.thumb3, pad = [t3.len * 0.62, -t3.r[1] * 0.85, 0];
  const base = JSON.parse(JSON.stringify(pose));
  const make = (x) => { const p = JSON.parse(JSON.stringify(base)); vars.forEach(([k, i], j) => { p[k] = p[k] || [0, 0, 0, 0, 0]; p[k][i] = x[j]; }); return p; };
  const cost = (x) => {
    const p = make(x), fk = handFK(rig, poseRotations(p));
    const pT = fk.at('thumb3', pad), nT = fk.dir('thumb3', [0, -1, 0]);
    const pI = fk.at(target.bone, target.local), nI = fk.dir(target.bone, target.normal || [0, -1, 0]);
    const dd = sub(pT, add(pI, mul(norm(nI), target.gap ?? 0.05)));
    let c = dot(dd, dd) + 0.8 * (1 + dot(nT, norm(nI)));
    vars.forEach(([k, i], j) => { c += 2e-5 * (x[j] - ((base[k] || [])[i] || 0)) ** 2; });
    return c;
  };
  let x = vars.map(([k, i]) => (base[k] || [])[i] || 0), best = cost(x);
  for (let step = 16; step > 0.2; step /= 2) {
    let improved = true;
    while (improved) {
      improved = false;
      for (let j = 0; j < x.length; j++) for (const sg of [1, -1]) {
        const c = x.slice(); c[j] = Math.min(vars[j][3], Math.max(vars[j][2], c[j] + sg * step));
        const v = cost(c); if (v < best - 1e-9) { best = v; x = c; improved = true; }
      }
    }
  }
  const out = make(x.map((v) => Math.round(v * 10) / 10));
  const fk = handFK(rig, poseRotations(out));
  out.__ikErr = Math.round(len(sub(fk.at('thumb3', pad), fk.at(target.bone, target.local))) * 100) / 100;
  return out;
}
