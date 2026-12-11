// geo.js — M9 "Giải phẫu": tiện ích hình học dùng chung (thuần JS + THREE, tất định, không random/đồng hồ).
//   grid(nu, nv, fn, out)      lưới chữ nhật có index, pháp tuyến hướng theo vector `out` (tự lật tam giác)
//   tube(points, radius, opt)  ống bán kính thay đổi theo u (khung vận chuyển song song), hai đầu khép kín → khối kín
//   lathe(profile, axis, ...)  khối tròn xoay quanh một trục bất kỳ (nang lông, bầu tuyến)
//   addMorphs(geo, fields)     morph target tương đối từ các trường dời (x,y,z) → [dx,dy,dz] (+ pháp tuyến)
//   capsuleDist2D, smooth01, mergeIndexed, softAttr
import * as THREE from 'three';

export const smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const clamp01 = (x) => Math.min(1, Math.max(0, x));

/** Lưới (nu × nv ô). fn(u, v) → [x, y, z] (u, v ∈ [0,1]). out: [x,y,z] hướng pháp tuyến mong muốn (so ở ô giữa). */
export function grid(nu, nv, fn, out = null) {
  const cnt = (nu + 1) * (nv + 1);
  const pos = new Float32Array(cnt * 3), uv = new Float32Array(cnt * 2);
  let k = 0;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) {
    const u = i / nu, v = j / nv, p = fn(u, v);
    pos[k * 3] = p[0]; pos[k * 3 + 1] = p[1]; pos[k * 3 + 2] = p[2];
    uv[k * 2] = u; uv[k * 2 + 1] = v;
  }
  const idx = new Uint32Array(nu * nv * 6);
  let q = 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx[q++] = a; idx[q++] = b; idx[q++] = d; idx[q++] = a; idx[q++] = d; idx[q++] = c;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  if (out) {
    // pháp tuyến hình học của tam giác ở giữa lưới
    const i0 = Math.floor(nu / 2), j0 = Math.floor(nv / 2), a = j0 * (nu + 1) + i0, b = a + 1, d = a + nu + 2;
    const A = new THREE.Vector3().fromArray(pos, a * 3), B = new THREE.Vector3().fromArray(pos, b * 3), D = new THREE.Vector3().fromArray(pos, d * 3);
    const n = B.sub(A).cross(D.sub(A));
    if (n.dot(new THREE.Vector3(...out)) < 0) { for (let t = 0; t < idx.length; t += 3) { const s = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = s; } }
  }
  g.computeVertexNormals();
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

/** Khung vận chuyển song song dọc polyline (mảng Vector3) → { T, N, B } mảng Vector3. */
export function transportFrames(pts) {
  const n = pts.length, T = [], N = [], B = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    T.push(new THREE.Vector3().subVectors(b, a).normalize());
  }
  const t0 = T[0], up = Math.abs(t0.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  N.push(new THREE.Vector3().crossVectors(t0, up).normalize());
  B.push(new THREE.Vector3().crossVectors(t0, N[0]).normalize());
  for (let i = 1; i < n; i++) {
    const q = new THREE.Quaternion().setFromUnitVectors(T[i - 1], T[i]);
    const nn = N[i - 1].clone().applyQuaternion(q).normalize();
    N.push(nn); B.push(new THREE.Vector3().crossVectors(T[i], nn).normalize());
  }
  return { T, N, B };
}

/** Lấy mẫu lại polyline theo độ dài cung → n điểm đều. Trả { pts, len, cum }. */
export function resample(points, n) {
  const P = points.map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(...p)));
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + P[i].distanceTo(P[i - 1]));
  const L = cum[cum.length - 1] || 1e-6, out = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = (i / (n - 1)) * L;
    while (k < P.length - 2 && cum[k + 1] < s) k++;
    const f = (s - cum[k]) / Math.max(1e-9, cum[k + 1] - cum[k]);
    out.push(P[k].clone().lerp(P[k + 1], Math.min(1, Math.max(0, f))));
  }
  return { pts: out, len: L };
}

/**
 * tube(points, radius, { segments, radial, closeStart, closeEnd, uvStart, uvScale, smooth, flatten })
 *  radius: số hoặc hàm (u ∈ [0,1]) → bán kính. Đầu ống khép bằng vòm thu nhỏ (khối kín cho cutaway / QA vật lý).
 *  uv.x = uvStart + u · len · uvScale (dùng cho xung mạch: pha liên tục từ gốc cây), uv.y = góc.
 *  flatten: [sx, sy] dẹt tiết diện theo (N, B) (dằm gỗ, gai).
 */
export function tube(points, radius, o = {}) {
  const segs = o.segments ?? Math.max(8, points.length * 4), rad = o.radial ?? 12;
  const { pts, len } = resample(points, segs + 1);
  const { T, N, B } = transportFrames(pts);
  const rf = typeof radius === 'function' ? radius : () => radius;
  const capS = o.closeStart !== false, capE = o.closeEnd !== false;
  const domeRings = o.domeRings ?? 3;
  const rings = [];      // [center, N, B, r, u]
  const r0 = rf(0), r1 = rf(1);
  if (capS) for (let k = domeRings; k >= 1; k--) { const a = (k / domeRings) * Math.PI / 2; rings.push([pts[0].clone().addScaledVector(T[0], -Math.sin(a) * r0 * 0.9), N[0], B[0], r0 * Math.cos(a), 0]); }
  for (let i = 0; i <= segs; i++) rings.push([pts[i], N[i], B[i], rf(i / segs), i / segs]);
  if (capE) for (let k = 1; k <= domeRings; k++) { const a = (k / domeRings) * Math.PI / 2; rings.push([pts[segs].clone().addScaledVector(T[segs], Math.sin(a) * r1 * 0.9), N[segs], B[segs], r1 * Math.cos(a), 1]); }
  const fl = o.flatten || [1, 1], twist = o.twist || 0, jag = o.jag || null;
  const nr = rings.length, cnt = nr * (rad + 1);
  const pos = new Float32Array(cnt * 3), uv = new Float32Array(cnt * 2);
  let k = 0;
  const uS = o.uvStart ?? 0, uSc = o.uvScale ?? 1;
  for (let i = 0; i < nr; i++) {
    const [c, n, b, r, u] = rings[i];
    for (let j = 0; j <= rad; j++, k++) {
      const a = (j / rad) * Math.PI * 2 + twist * u;
      const jr = jag ? jag(u, j % rad) : 1;
      const x = Math.cos(a) * r * fl[0] * jr, y = Math.sin(a) * r * fl[1] * jr;
      pos[k * 3] = c.x + n.x * x + b.x * y; pos[k * 3 + 1] = c.y + n.y * x + b.y * y; pos[k * 3 + 2] = c.z + n.z * x + b.z * y;
      uv[k * 2] = uS + u * len * uSc; uv[k * 2 + 1] = j / rad;
    }
  }
  // chiều tam giác: pháp tuyến (dọc trục × chiều tăng góc) phải hướng RA NGOÀI (= +N ở góc 0) — tùy độ thuận tay của khung N, B
  const outward = new THREE.Vector3().crossVectors(T[0], B[0]).dot(N[0]) * (fl[0] * fl[1] >= 0 ? 1 : -1) > 0;
  const idx = [];
  for (let i = 0; i < nr - 1; i++) for (let j = 0; j < rad; j++) {
    const a = i * (rad + 1) + j, b2 = a + 1, c2 = a + rad + 1, d = c2 + 1;
    if (outward) idx.push(a, c2, b2, b2, c2, d); else idx.push(a, b2, c2, b2, d, c2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // khép mối nối góc 0/2π: gộp pháp tuyến hai cột trùng nhau
  const nm = g.attributes.normal;
  for (let i = 0; i < nr; i++) {
    const a = i * (rad + 1), b2 = a + rad;
    const x = nm.getX(a) + nm.getX(b2), y = nm.getY(a) + nm.getY(b2), z = nm.getZ(a) + nm.getZ(b2), l = Math.hypot(x, y, z) || 1;
    nm.setXYZ(a, x / l, y / l, z / l); nm.setXYZ(b2, x / l, y / l, z / l);
  }
  g.computeBoundingBox(); g.computeBoundingSphere();
  g.userData.len = len;
  return g;
}

/**
 * lathe(profile, { base, axis, radial, side }) → khối tròn xoay. profile: [[r, h], …] theo h tăng dần (h dọc trục từ base).
 * Hai đầu nên có r = 0 để khối kín.
 */
export function lathe(profile, { base = [0, 0, 0], axis = [0, 1, 0], radial = 24, squash = 1 } = {}) {
  const pts = profile.map(([r, h]) => new THREE.Vector2(Math.max(1e-5, r), h));
  const g = new THREE.LatheGeometry(pts, radial);
  if (squash !== 1) g.scale(1, 1, squash);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...axis).normalize());
  g.applyQuaternion(q);
  g.translate(base[0], base[1], base[2]);
  return weld(g);
}

/** Gộp đỉnh trùng (tự viết, không phụ thuộc addon) rồi tính pháp tuyến mượt. */
export function weld(g, eps = 1e-6) {
  const src = g.index ? g.toNonIndexed() : g;
  const p = src.attributes.position, uvA = src.attributes.uv;
  const map = new Map(), pos = [], uv = [], idx = [];
  const inv = 1 / eps;
  for (let i = 0; i < p.count; i++) {
    const key = `${Math.round(p.getX(i) * inv)},${Math.round(p.getY(i) * inv)},${Math.round(p.getZ(i) * inv)}`;
    let id = map.get(key);
    if (id === undefined) { id = pos.length / 3; map.set(key, id); pos.push(p.getX(i), p.getY(i), p.getZ(i)); uv.push(uvA ? uvA.getX(i) : 0, uvA ? uvA.getY(i) : 0); }
    idx.push(id);
  }
  // bỏ tam giác suy biến (đỉnh cực)
  const clean = [];
  for (let t = 0; t < idx.length; t += 3) if (idx[t] !== idx[t + 1] && idx[t + 1] !== idx[t + 2] && idx[t] !== idx[t + 2]) clean.push(idx[t], idx[t + 1], idx[t + 2]);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(clean);
  out.computeVertexNormals(); out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}

/** Gộp nhiều geometry có index (position, normal, uv; aSoft nếu mọi cái đều có). */
export function mergeIndexed(geos) {
  const list = geos.filter(Boolean);
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const hasSoft = list.every((g) => g.attributes.aSoft);
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), soft = hasSoft ? new Float32Array(nv * 2) : null;
  const idx = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const g of list) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, ov * 3);
    if (!g.attributes.normal) g.computeVertexNormals();
    nor.set(g.attributes.normal.array, ov * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, ov * 2);
    if (soft) soft.set(g.attributes.aSoft.array, ov * 2);
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) idx[oi + i] = a[i] + ov; oi += a.length; }
    else { for (let i = 0; i < c; i++) idx[oi + i] = ov + i; oi += c; }
    ov += c;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (soft) out.setAttribute('aSoft', new THREE.BufferAttribute(soft, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}

/**
 * addMorphs(geo, fields): fields = [fn(x, y, z) → [dx, dy, dz] | null]. Morph tương đối (morphTargetsRelative), kèm pháp tuyến
 * tính lại ở biên độ 1. Gọi TRƯỚC khi tạo Mesh (để Mesh tạo morphTargetInfluences).
 */
export function addMorphs(geo, fields) {
  const p = geo.attributes.position, n = geo.attributes.normal || (geo.computeVertexNormals(), geo.attributes.normal);
  const mp = [], mn = [];
  for (const f of fields) {
    const d = new Float32Array(p.count * 3);
    let any = false;
    for (let i = 0; i < p.count; i++) {
      const v = f ? f(p.getX(i), p.getY(i), p.getZ(i)) : null;
      if (v) { d[i * 3] = v[0]; d[i * 3 + 1] = v[1]; d[i * 3 + 2] = v[2]; if (v[0] || v[1] || v[2]) any = true; }
    }
    mp.push(new THREE.BufferAttribute(d, 3));
    const dn = new Float32Array(p.count * 3);
    if (any) {
      const tmp = new THREE.BufferGeometry();
      const pp = new Float32Array(p.array.length); for (let i = 0; i < pp.length; i++) pp[i] = p.array[i] + d[i];
      tmp.setAttribute('position', new THREE.BufferAttribute(pp, 3)); if (geo.index) tmp.setIndex(geo.index);
      tmp.computeVertexNormals();
      const tn = tmp.attributes.normal.array;
      for (let i = 0; i < dn.length; i++) dn[i] = tn[i] - n.array[i];
      tmp.dispose();
    }
    mn.push(new THREE.BufferAttribute(dn, 3));
  }
  geo.morphAttributes.position = mp;
  geo.morphAttributes.normal = mn;
  geo.morphTargetsRelative = true;
  return geo;
}

/** aSoft (độ mỏng, mặt nạ viêm) theo hàm (x,y,z) → [thin, mask]. */
export function softAttr(geo, fn) {
  const p = geo.attributes.position, a = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i), p.getY(i), p.getZ(i)) || [0, 0]; a[i * 2] = v[0]; a[i * 2 + 1] = v[1]; }
  geo.setAttribute('aSoft', new THREE.BufferAttribute(a, 2));
  return geo;
}

/** Khoảng cách 2D từ điểm (px, py) tới đoạn AB. */
export function capsuleDist2D(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1e-9;
  const t = Math.min(1, Math.max(0, ((px - ax) * vx + (py - ay) * vy) / l2));
  return Math.hypot(px - ax - vx * t, py - ay - vy * t);
}

/** Khoảng cách 3D điểm–đoạn. */
export function segDist3(p, a, b) {
  const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const l2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2] || 1e-9;
  const t = Math.min(1, Math.max(0, (w[0] * v[0] + w[1] * v[1] + w[2] * v[2]) / l2));
  return Math.hypot(w[0] - v[0] * t, w[1] - v[1] * t, w[2] - v[2] * t);
}

/** Tạo Mesh có tên, đổ/nhận bóng, thêm vào parent. */
export function mesh(geo, mat, { name, parent, cast = true, receive = true, order } = {}) {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  m.castShadow = cast; m.receiveShadow = receive;
  if (order !== undefined) m.renderOrder = order;
  if (parent) parent.add(m);
  return m;
}
