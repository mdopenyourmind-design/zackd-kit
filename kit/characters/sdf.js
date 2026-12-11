// sdf.js — M10: dựng lưới da liền khối từ trường khoảng cách (SDF) và tính trọng số skinning. Chỉ chạy ở setup, tất định
// (không ngẫu nhiên, không đồng hồ). Thuần JS (không cần THREE), trả mảng typed để module khác dựng BufferGeometry.
//
//  • Nguyên hàm: roundCone (côn bo hai đầu), ellipsoid, capsule tiết diện elip theo khung xương, smin/smax mượt.
//  • polygonize(sdf, bounds, h): "surface nets" (Gibson / Lysenko) trên lưới đều, có lượt thô 4h để bỏ qua vùng xa mặt,
//    rồi chiếu đỉnh lên mặt bằng Newton theo gradient → lưới kín, đỉnh nằm trên mặt, pháp tuyến = gradient (mượt).
//  • skinWeights(pos, bones): trọng số theo khoảng cách tới đoạn xương − bán kính, mềm theo σ của từng xương;
//    xương "khác chuỗi" (không phải cha / con / chính nó của xương gần nhất) dùng σ rất nhỏ → ngón không kéo ngón bên cạnh.

/** Math.hypot chậm trong V8 → căn thủ công */
export function hyp(a, b, c = 0) { return Math.sqrt(a * a + b * b + c * c); }
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function smin(a, b, k) { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
export function smax(a, b, k) { return -smin(-a, -b, k); }

// ---------- vector nhỏ (mảng 3)
export const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => hyp(a[0], a[1], a[2]);
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** khung trực chuẩn: X = hướng dir, Y ≈ up (trực giao hóa), Z = X × Y. Trả {o, x, y, z} */
export function frameOf(origin, dir, up) {
  const x = norm(dir); let y = sub(up, mul(x, dot(up, x))); y = norm(y); const z = cross(x, y);
  return { o: origin.slice(), x, y, z };
}
/** điểm thế giới → tọa độ cục bộ của khung */
export function toLocal(f, p) { const d = [p[0] - f.o[0], p[1] - f.o[1], p[2] - f.o[2]]; return [dot(d, f.x), dot(d, f.y), dot(d, f.z)]; }
export function fromLocal(f, l) { return [f.o[0] + f.x[0] * l[0] + f.y[0] * l[1] + f.z[0] * l[2], f.o[1] + f.x[1] * l[0] + f.y[1] * l[1] + f.z[1] * l[2], f.o[2] + f.x[2] * l[0] + f.y[2] * l[1] + f.z[2] * l[2]]; }

// ---------- nguyên hàm (tọa độ cục bộ)
/** côn bo: trục X từ 0 tới L, bán kính r0 → r1; tiết diện elip: hệ số (sy, sz) nhân bán kính theo Y / Z */
export function sdTaper(l, L, r0, r1, sy = 1, sz = 1) {
  // co tọa độ ngang theo tiết diện elip rồi đo như côn tròn (xấp xỉ, đủ cho đa giác hóa + chiếu Newton)
  const x = l[0], q = hyp(l[1] / sy, l[2] / sz);
  // sdRoundCone (Inigo Quilez), q = (ngang, dọc trục)
  const b = (r0 - r1) / L, a = Math.sqrt(Math.max(1e-9, 1 - b * b));
  const k = -b * q + a * x;
  let d;
  if (k < 0) d = hyp(q, x) - r0;
  else if (k > a * L) d = hyp(q, x - L) - r1;
  else d = a * q + b * x - r0;
  return d * Math.sqrt(sy * sz);
}
/** ellipsoid tâm 0 bán trục r=[a,b,c] (xấp xỉ "bound" của IQ, gradient gần 1 gần mặt) */
export function sdEllipsoid(l, r) {
  const k0 = hyp(l[0] / r[0], l[1] / r[1], l[2] / r[2]);
  const k1 = hyp(l[0] / (r[0] * r[0]), l[1] / (r[1] * r[1]), l[2] / (r[2] * r[2]));
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(r[0], r[1], r[2]);
}
export function sdSphere(p, c, r) { return hyp(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r; }
/** khoảng cách tới đoạn ab, kèm tham số t */
export function segDist(p, a, b) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const L2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  const t = L2 > 0 ? clamp((ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L2) : 0;
  return hyp(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
}
/** khoảng cách 2D tới đường gấp khúc (mảng [x, y]) */
export function polyDist2(px, py, pts) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], ay = pts[i][1], bx = pts[i + 1][0], by = pts[i + 1][1];
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    const t = L2 > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / L2) : 0;
    const d = hyp(px - ax - dx * t, py - ay - dy * t); if (d < best) best = d;
  }
  return best;
}

// ---------- đa giác hóa
/**
 * polygonize(sdf, { min, max, h, project = 3, coarse = 4 }) → { positions: Float32Array, normals: Float32Array, indices: Uint32Array }
 * sdf(x, y, z) → số (âm = trong). Mặt kín nếu vật nằm gọn trong hộp.
 */
export function polygonize(sdf, { min, max, h, project = 2, coarse = 3 }) {
  const nx = Math.ceil((max[0] - min[0]) / h) + 1, ny = Math.ceil((max[1] - min[1]) / h) + 1, nz = Math.ceil((max[2] - min[2]) / h) + 1;
  const ox = min[0], oy = min[1], oz = min[2];
  // lượt thô
  const H = h * coarse, cx = Math.ceil((nx - 1) / coarse) + 1, cy = Math.ceil((ny - 1) / coarse) + 1, cz = Math.ceil((nz - 1) / coarse) + 1;
  const C = new Float32Array(cx * cy * cz);
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) C[i + cx * (j + cy * k)] = sdf(ox + i * H, oy + j * H, oz + k * H);
  const F = new Float32Array(nx * ny * nz), far = 1.15 * H;   // nút thô gần nhất cách nút mịn ≤ 0,87H → dấu đúng khi |c| > 1,15H
  for (let k = 0; k < nz; k++) {
    const kk = Math.min(cz - 1, Math.round(k / coarse));
    for (let j = 0; j < ny; j++) {
      const jj = Math.min(cy - 1, Math.round(j / coarse));
      for (let i = 0; i < nx; i++) {
        const ii = Math.min(cx - 1, Math.round(i / coarse));
        const c = C[ii + cx * (jj + cy * kk)];
        F[i + nx * (j + ny * k)] = Math.abs(c) > far ? c : sdf(ox + i * h, oy + j * h, oz + k * h);
      }
    }
  }
  // đỉnh: mỗi ô có đổi dấu → trung bình các điểm cắt trên 12 cạnh
  const cellIdx = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const P = [];
  const cornerOff = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const g = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { const o = cornerOff[c]; const v = F[(i + o[0]) + nx * ((j + o[1]) + ny * (k + o[2]))]; g[c] = v; if (v < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      const ga = g[a], gb = g[b];
      if ((ga < 0) === (gb < 0)) continue;
      const t = ga / (ga - gb), A = cornerOff[a], B = cornerOff[b];
      sx += A[0] + (B[0] - A[0]) * t; sy += A[1] + (B[1] - A[1]) * t; sz += A[2] + (B[2] - A[2]) * t; n++;
    }
    cellIdx[i + (nx - 1) * (j + (ny - 1) * k)] = P.length / 3;
    P.push(ox + (i + sx / n) * h, oy + (j + sy / n) * h, oz + (k + sz / n) * h);
  }
  // mặt: mỗi cạnh lưới có đổi dấu → một tứ giác nối 4 ô quanh cạnh
  const I = [];
  const cid = (i, j, k) => cellIdx[i + (nx - 1) * (j + (ny - 1) * k)];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v0 = F[i + nx * (j + ny * k)] < 0;
    // cạnh theo x: (i,j,k) → (i+1,j,k), ô quanh: (i, j-1..j, k-1..k)
    if (i < nx - 1 && v0 !== (F[(i + 1) + nx * (j + ny * k)] < 0)) quad(cid(i, j - 1, k - 1), cid(i, j, k - 1), cid(i, j, k), cid(i, j - 1, k), !v0);
    if (j < ny - 1 && v0 !== (F[i + nx * ((j + 1) + ny * k)] < 0)) quad(cid(i - 1, j, k - 1), cid(i - 1, j, k), cid(i, j, k), cid(i, j, k - 1), !v0);
    if (k < nz - 1 && v0 !== (F[i + nx * (j + ny * (k + 1))] < 0)) quad(cid(i - 1, j - 1, k), cid(i, j - 1, k), cid(i, j, k), cid(i - 1, j, k), !v0);
  }
  // chiếu đỉnh lên mặt + pháp tuyến gradient
  const nV = P.length / 3, pos = new Float32Array(P), nor = new Float32Array(nV * 3);
  projectAll(sdf, pos, nor, h, project);
  return { positions: pos, normals: nor, indices: new Uint32Array(I), grid: [nx, ny, nz] };
}

/** gradient tứ diện (4 lần gọi) → chiếu Newton `iters` lần, rồi pháp tuyến. Ghi đè pos / nor. */
export function projectAll(sdf, pos, nor, h, iters = 2) {
  const e = h * 0.25, n = pos.length / 3;
  for (let v = 0; v < n; v++) {
    let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], gx = 0, gy = 0, gz = 0;
    for (let it = 0; it <= iters; it++) {
      const a = sdf(x + e, y - e, z - e), b = sdf(x - e, y - e, z + e), c = sdf(x - e, y + e, z - e), d = sdf(x + e, y + e, z + e);
      gx = (a - b - c + d) / (4 * e); gy = (-a - b + c + d) / (4 * e); gz = (-a + b - c + d) / (4 * e);
      if (it === iters) break;
      const f = (a + b + c + d) / 4, g2 = gx * gx + gy * gy + gz * gz;
      if (g2 < 1e-8) break;
      let s = f / g2; const st = Math.sqrt(g2) * Math.abs(s); if (st > 0.6 * h) s *= (0.6 * h) / st;
      x -= gx * s; y -= gy * s; z -= gz * s;
    }
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
    const l = hyp(gx, gy, gz) || 1; nor[v * 3] = gx / l; nor[v * 3 + 1] = gy / l; nor[v * 3 + 2] = gz / l;
  }
}

/** làm mượt Taubin nhẹ (giữ thể tích) rồi chiếu lại lên mặt — bỏ răng cưa hướng lưới của surface nets */
export function relax(sdf, mesh, { iters = 2, lambda = 0.45, mu = -0.47, h = 0.1, project = 1 } = {}) {
  const { positions: p, indices: I } = mesh, n = p.length / 3;
  const nb = new Array(n); for (let i = 0; i < n; i++) nb[i] = new Set();
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  const nbA = nb.map((s) => Int32Array.from(s));
  const tmp = new Float32Array(p.length);
  const pass = (f) => {
    for (let i = 0; i < n; i++) {
      const L = nbA[i]; if (!L.length) { tmp.set(p.subarray(i * 3, i * 3 + 3), i * 3); continue; }
      let x = 0, y = 0, z = 0; for (const j of L) { x += p[j * 3]; y += p[j * 3 + 1]; z += p[j * 3 + 2]; }
      x /= L.length; y /= L.length; z /= L.length;
      tmp[i * 3] = p[i * 3] + f * (x - p[i * 3]); tmp[i * 3 + 1] = p[i * 3 + 1] + f * (y - p[i * 3 + 1]); tmp[i * 3 + 2] = p[i * 3 + 2] + f * (z - p[i * 3 + 2]);
    }
    p.set(tmp);
  };
  for (let k = 0; k < iters; k++) { pass(lambda); pass(mu); }
  projectAll(sdf, p, mesh.normals, h, project);
  return mesh;
}

/**
 * skinWeights(positions, bones) → { index: Uint16Array(4n), weight: Float32Array(4n) }
 * bones[i] = { segs: [[a, b, r], …] (bind, đơn vị cảnh), sigma, parent (chỉ số | -1) }.
 */
export function skinWeights(positions, bones) {
  const n = positions.length / 3, nb = bones.length;
  const idx = new Uint16Array(n * 4), wt = new Float32Array(n * 4);
  const d = new Float64Array(nb), w = new Float64Array(nb);
  const near = (a, b) => a === b || bones[a].parent === b || bones[b].parent === a;
  for (let v = 0; v < n; v++) {
    const p = [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]];
    let dmin = 1e9, bi = 0;
    for (let b = 0; b < nb; b++) {
      let best = 1e9; for (const s of bones[b].segs) { const x = segDist(p, s[0], s[1]) - s[2]; if (x < best) best = x; }
      d[b] = best; if (best < dmin) { dmin = best; bi = b; }
    }
    for (let b = 0; b < nb; b++) {
      if (bones[b].segs.length === 0) { w[b] = 0; continue; }
      const sg = near(b, bi) ? Math.max(bones[b].sigma, bones[bi].sigma) : 0.035 * (bones[b].crossScale ?? 1);
      w[b] = Math.exp(-(d[b] - dmin) / sg);
    }
    // 4 lớn nhất
    const top = [-1, -1, -1, -1];
    for (let b = 0; b < nb; b++) {
      for (let k = 0; k < 4; k++) { if (top[k] < 0 || w[b] > w[top[k]]) { top.splice(k, 0, b); top.length = 4; break; } }
    }
    let s = 0; for (let k = 0; k < 4; k++) if (top[k] >= 0 && w[top[k]] > 1e-3) s += w[top[k]];
    for (let k = 0; k < 4; k++) {
      const b = top[k];
      if (b >= 0 && w[b] > 1e-3) { idx[v * 4 + k] = b; wt[v * 4 + k] = w[b] / s; } else { idx[v * 4 + k] = 0; wt[v * 4 + k] = 0; }
    }
  }
  return { index: idx, weight: wt };
}
