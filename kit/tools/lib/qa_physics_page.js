// qa_physics_page.js — phần chạy TRONG trang kit của qa_physics.mjs (M14). Công cụ tự import động file này qua server tĩnh,
// cảnh không phải nạp gì. Chỉ đọc cảnh (KIT.engine.physicsOf(inst, t, { refs: true })), không vẽ vào canvas chính;
// tầng 2 vẽ vào render target nhỏ riêng rồi trả lại vật liệu / cờ đã đổi.
// Thư viện: three-mesh-bvh 0.10 (MIT) và ConvexHull / OBB của three r186 (MIT), đều ở kit/vendor.
import * as THREE from 'three';
import { MeshBVH } from '../../vendor/three-mesh-bvh/src/index.js';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';
import { OBB } from 'three/addons/math/OBB.js';

const FPS = 60;
const E = () => window.KIT.engine;
const geoCache = new WeakMap();      // geometry → thông tin tĩnh (vỏ lồi, kín, phẳng, điểm mẫu, BVH)
const R3 = (v) => Math.round(v * 1e6) / 1e6;

// ---------------------------------------------------------------- lưới của một vật
function worldVisible(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }
function ignored(o) { for (let p = o; p; p = p.parent) if (p.userData && p.userData.qaIgnore) return true; return false; }
// DECLARED: Object3D gốc của mọi vật đã khai ở lần đặt tư thế gần nhất. Lưới nằm dưới một vật KHÁC đã khai (vd. tay làm con
// của đạo cụ) thuộc về vật đó, không gộp vào vật cha (prune). gapAt quét cả cảnh nên gọi với prune = false.
let DECLARED = new Set();
function meshesOf(root, camera, prune = true) {
  const out = [];
  if (!root || !root.isObject3D) return out;
  const walk = (o) => {
    if (o !== root && prune && DECLARED.has(o)) return;   // cây con của vật khai riêng
    if (o.isMesh && !o.isInstancedMesh && o.geometry?.attributes?.position && !ignored(o) && worldVisible(o)) {   // Points / Line / Sprite không phải isMesh
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (!mats.every((m) => !m || m.visible === false || m.blending === THREE.AdditiveBlending) && !(camera && !o.layers.test(camera.layers))) out.push(o);
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
  return out;
}
// mốc khung: lưới động (xương / morph) chỉ dựng lại BVH + điểm MỘT lần mỗi khung (không phải mỗi lần gọi)
let FRAME = 0;
const dynCache = new WeakMap();
const poseAt = (inst, t, o) => {
  FRAME++;
  const list = E().physicsOf(inst, t, o);
  DECLARED = new Set(list.map((it) => it.object3d).filter((x) => x && x.isObject3D));
  return list;
};
// vật cha gần nhất (đã khai) của mỗi vật — để báo trong describe
function declaredParent(o) { for (let p = o?.parent; p; p = p.parent) if (DECLARED.has(p)) return p; return null; }
const dynOf = (m) => { let c = dynCache.get(m); if (!c || c.f !== FRAME) { c = { f: FRAME }; dynCache.set(m, c); } return c; };
const isDynamic = (m) => m.isSkinnedMesh || (m.geometry.morphAttributes?.position && (m.morphTargetInfluences || []).some((v) => v));

// thông tin tĩnh của geometry: kín (mỗi cạnh dùng bởi đúng 2 tam giác sau khi gộp đỉnh trùng), phẳng, vỏ lồi, điểm mẫu
function geoInfo(g) {
  let gi = geoCache.get(g);
  if (gi) return gi;
  const P = g.attributes.position, idx = g.index;
  if (!g.boundingBox) g.computeBoundingBox();
  const bb = g.boundingBox, diag = bb.getSize(new THREE.Vector3()).length() || 1, q = diag * 1e-6;
  const map = new Map(), uid = new Int32Array(P.count), uniq = [];
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = `${Math.round(x / q)},${Math.round(y / q)},${Math.round(z / q)}`;
    let id = map.get(k);
    if (id === undefined) { id = uniq.length; map.set(k, id); uniq.push(new THREE.Vector3(x, y, z)); }
    uid[i] = id;
  }
  const triCount = idx ? idx.count / 3 : P.count / 3, edges = new Map(), M = uniq.length + 1;
  const tri = (t, k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k);
  const cen = [], mid = [];
  let nTri = 0, normal = null;
  for (let t = 0; t < triCount; t++) {
    const a = tri(t, 0), b = tri(t, 1), c = tri(t, 2), A = uid[a], B = uid[b], C = uid[c];
    if (A === B || B === C || A === C) continue;
    nTri++;
    for (const [u, v] of [[A, B], [B, C], [C, A]]) { const key = u < v ? u * M + v : v * M + u; edges.set(key, (edges.get(key) || 0) + 1); }
    const pa = uniq[A], pb = uniq[B], pc = uniq[C];
    if (!normal) { const n = new THREE.Vector3().subVectors(pb, pa).cross(new THREE.Vector3().subVectors(pc, pa)); if (n.lengthSq() > 0) normal = n.normalize(); }
    cen.push(new THREE.Vector3().add(pa).add(pb).add(pc).multiplyScalar(1 / 3));
    mid.push(new THREE.Vector3().addVectors(pa, pb).multiplyScalar(0.5), new THREE.Vector3().addVectors(pb, pc).multiplyScalar(0.5), new THREE.Vector3().addVectors(pc, pa).multiplyScalar(0.5));
  }
  let closed = nTri > 0;
  for (const n of edges.values()) if (n !== 2) { closed = false; break; }
  const size = bb.getSize(new THREE.Vector3()), minAxis = size.x <= size.y && size.x <= size.z ? 0 : size.y <= size.z ? 1 : 2;
  const planar = size.getComponent(minAxis) <= diag * 1e-7 && normal ? { normal, center: bb.getCenter(new THREE.Vector3()), axis: minAxis } : null;
  // vỏ lồi: điểm cực trị (hộp bao chính xác, điểm thấp nhất, mép khung) luôn là đỉnh của vỏ lồi
  let hull = uniq;
  if (!planar && uniq.length > 48) {
    try {
      const h = new ConvexHull().setFromPoints(uniq), set = new Set();
      for (const f of h.faces) { let e = f.edge; do { set.add(e.head().point); e = e.next; } while (e !== f.edge); }
      if (set.size >= 4) hull = [...set];
    } catch { hull = uniq; }
  }
  const cap = (arr, n) => { if (arr.length <= n) return arr; const s = arr.length / n, o = []; for (let i = 0; i < n; i++) o.push(arr[Math.floor(i * s)]); return o; };
  hull = cap(hull, 4000);
  // điểm mẫu đo độ sâu: đỉnh + trọng tâm tam giác + trung điểm cạnh (bắt được xuyên cạnh-cạnh của lưới thô)
  const samples = [...cap(uniq, 3000), ...cap(cen, 2000), ...cap(mid, 3000)];
  gi = { closed, planar, hull, samples, bb: bb.clone(), triangles: nTri, vertices: uniq.length, bvh: null };
  geoCache.set(g, gi);
  return gi;
}
function bvhOf(mesh) {
  if (isDynamic(mesh)) {                       // lưới có xương / morph: dựng BVH trên tư thế hiện tại (một lần mỗi khung)
    const dc = dynOf(mesh); if (dc.bvh) return dc.bvh;
    const g = mesh.geometry, P = g.attributes.position, pos = new Float32Array(P.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) { mesh.getVertexPosition(i, v); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); if (g.index) pg.setIndex(g.index);
    return (dc.bvh = new MeshBVH(pg, { indirect: true }));
  }
  const gi = geoInfo(mesh.geometry);
  if (!gi.bvh) gi.bvh = new MeshBVH(mesh.geometry, { indirect: true });   // indirect: không sắp lại index của lưới
  return gi.bvh;
}
// điểm (cục bộ) của lưới: vỏ lồi hoặc điểm mẫu; lưới động lấy tư thế hiện tại (thưa)
function localPoints(mesh, kind) {
  if (!isDynamic(mesh)) return geoInfo(mesh.geometry)[kind];
  const dc = dynOf(mesh); if (dc.pts) return dc.pts;
  const P = mesh.geometry.attributes.position, step = Math.max(1, Math.floor(P.count / 1500)), out = [];
  for (let i = 0; i < P.count; i += step) out.push(mesh.getVertexPosition(i, new THREE.Vector3()));
  return (dc.pts = out);
}

// ---------------------------------------------------------------- cắt mặt phẳng (clippingPlanes)
function clipPlanesOf(mesh) {
  const r = E().renderer, out = [];
  if (r.clippingPlanes?.length) out.push({ planes: r.clippingPlanes, inter: false });
  if (r.localClippingEnabled) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) if (m?.clippingPlanes?.length) out.push({ planes: m.clippingPlanes, inter: !!m.clipIntersection });
  }
  return out;
}
function clipped(sets, p) {   // điểm (thế giới) nằm ở phần bị cắt bỏ → không tồn tại khi vẽ
  for (const s of sets) {
    if (s.inter) { if (s.planes.every((pl) => pl.distanceToPoint(p) < 0)) return true; }
    else if (s.planes.some((pl) => pl.distanceToPoint(p) < 0)) return true;
  }
  return false;
}

// ---------------------------------------------------------------- trong / ngoài một lưới + khoảng tới mặt
const DIRS = [new THREE.Vector3(0.5773, 0.5774, 0.5773).normalize(), new THREE.Vector3(-0.3141, 0.8090, 0.4970).normalize(), new THREE.Vector3(0.7071, -0.1234, -0.6963).normalize()];
const _ray = new THREE.Ray(), _inv = new THREE.Matrix4(), _lp = new THREE.Vector3(), _hit = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
// → { inside: bool | null (không đo được), dist (thế giới, tới mặt gần nhất), surf (điểm mặt, thế giới) }
function insideInfo(mesh, pWorld, inv, noDist = false) {
  const gi = geoInfo(mesh.geometry);
  inv = inv || _inv.copy(mesh.matrixWorld).invert();
  _lp.copy(pWorld).applyMatrix4(inv);
  if (gi.planar && !isDynamic(mesh)) {           // tấm phẳng (sàn PlaneGeometry…): nửa không gian phía sau mặt, trong phạm vi tấm
    const { normal, center, axis } = gi.planar, d = _lp.clone().sub(center).dot(normal);
    const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3, bb = gi.bb;
    const inFoot = _lp.getComponent(a1) >= bb.min.getComponent(a1) && _lp.getComponent(a1) <= bb.max.getComponent(a1) && _lp.getComponent(a2) >= bb.min.getComponent(a2) && _lp.getComponent(a2) <= bb.max.getComponent(a2);
    const surf = _lp.clone().addScaledVector(normal, -d).applyMatrix4(mesh.matrixWorld);
    return { inside: inFoot && d < 0, dist: surf.distanceTo(pWorld), surf };
  }
  const bvh = bvhOf(mesh);
  let inside = null;
  if (gi.closed) {
    let odd = 0, even = 0;   // đa số 2/3: dừng sớm khi hai tia đầu đã đồng ý
    for (const dir of DIRS) {
      _ray.origin.copy(_lp); _ray.direction.copy(dir);
      if (bvh.raycast(_ray, THREE.DoubleSide).length & 1) odd++; else even++;
      if (odd >= 2 || even >= 2) break;
    }
    inside = odd >= 2;
  }
  if (inside === false || (inside && noDist)) return { inside, dist: 0, surf: null };
  bvh.closestPointToPoint(_lp, _hit);
  const surf = _hit.point.clone().applyMatrix4(mesh.matrixWorld);
  return { inside, dist: surf.distanceTo(pWorld), surf };
}

// ---------------------------------------------------------------- hộp bao chính xác (vỏ lồi) của một vật
function objectExtents(meshes, up, out) {
  const box = out.box.makeEmpty(), v = new THREE.Vector3();
  let hMin = Infinity, hMax = -Infinity;
  for (const m of meshes) for (const p of localPoints(m, 'hull')) {
    v.copy(p).applyMatrix4(m.matrixWorld); box.expandByPoint(v);
    const h = v.dot(up); if (h < hMin) hMin = h; if (h > hMax) hMax = h;
  }
  out.hMin = hMin; out.hMax = hMax;
  return out;
}

// ---------------------------------------------------------------- khai báo (đối tượng spec gọn, không hàm)
function plainDecl(inst) {
  const ctx = inst.ctx;
  let d = ctx.config.physics;
  if (d == null) return null;
  if (typeof d === 'function') d = d(ctx, inst.entry.offset);
  const strip = (o) => { if (!o || typeof o !== 'object') return o; const r = {}; for (const [k, v] of Object.entries(o)) if (typeof v !== 'function' && !(v && v.isObject3D)) r[k] = v; return r; };
  if (Array.isArray(d)) return { form: 'array', objects: d.map(strip), relations: [], metersPerUnit: null, gravity: null, cuts: [], thresholds: null };
  if (typeof d === 'object') {
    const objs = typeof d.objects === 'function' ? d.objects(ctx, inst.entry.offset) : d.objects;
    return { form: 'object', objects: Array.isArray(objs) ? objs.map(strip) : objs ?? null, relations: d.relations ?? [], metersPerUnit: d.metersPerUnit ?? null, gravity: d.gravity ?? null, cuts: d.cuts ?? [], thresholds: d.thresholds ?? null, groundY: d.groundY ?? 0 };
  }
  return { form: typeof d, objects: null };
}
const upOf = (decl) => {
  const g = decl && decl.gravity;
  if (Array.isArray(g) && g.length === 3 && Math.hypot(...g) > 0) return new THREE.Vector3(-g[0], -g[1], -g[2]).normalize();
  return new THREE.Vector3(0, 1, 0);
};

// ================================================================ API cho node
// 1) Khai báo + thông tin tĩnh mỗi cảnh (tầng 0)
export function describe() {
  const out = [];
  for (const inst of E().instances) {
    const decl = plainDecl(inst), e = inst.entry;
    const rec = { id: e.id, sceneId: inst.mod.id, start: e.start, dur: e.dur, offset: e.offset, n: Math.max(2, Math.round(e.dur * FPS)), decl, objects: [] };
    if (decl && Array.isArray(decl.objects) && decl.objects.length) {
      const list = poseAt(inst, e.offset, { refs: true });
      const nameOf = new Map(list.filter((it) => it.object3d).map((it) => [it.object3d, it.name]));
      for (const it of list) {
        const ms = meshesOf(it.object3d, inst.ctx.camera), gis = ms.map((m) => geoInfo(m.geometry));
        const par = declaredParent(it.object3d);
        const clipSets = ms.some((m) => clipPlanesOf(m).length);
        rec.objects.push({
          name: it.name, role: it.role, found: it.found, isObject: !!it.object3d, meshes: ms.length,
          instanced: (() => { let n = 0; it.object3d?.traverse((o) => { if (o.isInstancedMesh) n++; }); return n; })(),
          closed: ms.length > 0 && gis.every((g) => g.closed || g.planar), planar: ms.length > 0 && gis.every((g) => g.planar),
          triangles: gis.reduce((s, g) => s + g.triangles, 0), hullPts: gis.reduce((s, g) => s + g.hull.length, 0),
          clipped: clipSets, castShadow: ms.some((m) => m.castShadow), receiveShadow: ms.some((m) => m.receiveShadow),
          skinned: ms.some((m) => isDynamic(m)), obb: it.obb,
          parent: par ? nameOf.get(par) ?? null : null, meshIds: ms.map((m) => m.uuid),
        });
      }
    }
    out.push(rec);
  }
  return out;
}

// 2) Lấy mẫu MỌI khung của cảnh k (tầng 1a; không vẽ): tư thế camera, mỗi vật: vị trí, quaternion, hộp bao chính xác,
//    độ cao thấp nhất / cao nhất theo trục "lên", định thức, NaN, mép khung (vật mustStayInFrame), nghi camera chạm vật.
export function sample(k) {
  const inst = E().instances[k], ctx = inst.ctx, e = inst.entry, cam = ctx.camera, decl = plainDecl(inst), up = upOf(decl);
  const n = Math.max(2, Math.round(e.dur * FPS)), W = 1080, H = 1920;
  const res = { cam: [], obj: {} };
  const st = { box: new THREE.Box3() }, v = new THREE.Vector3(), q = new THREE.Quaternion(), fwd = new THREE.Vector3(), c = new THREE.Vector3(), tmp = new THREE.Box3();
  const objDecl = new Map((decl?.objects || []).map((o) => [o.name, o]));
  for (let i = 0; i < n; i++) {
    const tl = e.offset + i / FPS;
    const list = poseAt(inst, tl, { refs: true });
    cam.updateMatrixWorld(); cam.getWorldPosition(v); cam.getWorldQuaternion(q); cam.getWorldDirection(fwd);
    res.cam.push([R3(v.x), R3(v.y), R3(v.z), q.x, q.y, q.z, q.w, cam.fov, cam.near, cam.aspect]);
    const camPos = v.clone(), hh = cam.near * Math.tan((cam.fov * Math.PI) / 360), rad = Math.hypot(hh, hh * cam.aspect) * 1.05;
    c.copy(camPos).addScaledVector(fwd, cam.near);
    const through = (ctx.camRig && Math.abs(ctx.camRig.t - tl) < 1e-9 && ctx.camRig.through) ? ctx.camRig.through.map((x) => x.label) : [];
    for (const it of list) {
      const rows = res.obj[it.name] || (res.obj[it.name] = []);
      const o = it.object3d, ms = o ? meshesOf(o, cam) : [];
      if (!o || !ms.length) { rows.push(null); continue; }
      const mw = o.matrixWorld.elements, nan = mw.some((x) => !Number.isFinite(x)) ? 1 : 0, det = o.matrixWorld.determinant();
      if (nan) { rows.push([1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, det, 1, 0, 0, 0, 0]); continue; }
      objectExtents(ms, up, st);
      const b = st.box;
      // mép khung: chiếu đỉnh vỏ lồi (cực trị của hình chiếu luôn là đỉnh)
      let over = 0, side = 0, inFrac = 1;
      const msf = objDecl.get(it.name)?.mustStayInFrame;
      if (msf) {
        const y0 = msf === 'safe' ? 288 : 0, y1 = msf === 'safe' ? 1440 : H;
        let nIn = 0, nAll = 0;
        cam.updateMatrixWorld();
        for (const m of ms) for (const p of localPoints(m, 'hull')) {
          v.copy(p).applyMatrix4(m.matrixWorld); nAll++;
          const vz = v.clone().applyMatrix4(cam.matrixWorldInverse).z;
          if (vz > -cam.near) { if (over < 1e9) { over = 1e9; side = 5; } continue; }
          v.project(cam);
          const X = (v.x * 0.5 + 0.5) * W, Y = (0.5 - v.y * 0.5) * H;
          const o4 = [-X, X - W, y0 - Y, Y - y1], mx = Math.max(...o4);
          if (mx > over) { over = mx; side = 1 + o4.indexOf(mx); }
          if (mx <= 0) nIn++;
        }
        inFrac = nAll ? nIn / nAll : 0;
      }
      // nghi camera chạm / chui vào: hình cầu bao mặt phẳng near giao hộp bao của vật
      let camHit = 0;
      if (!through.includes(it.name)) { tmp.copy(b).expandByScalar(rad); if (tmp.containsPoint(c) || b.containsPoint(camPos)) camHit = 1; }
      o.getWorldPosition(v); o.getWorldQuaternion(q);
      rows.push([1, v.x, v.y, v.z, q.x, q.y, q.z, q.w, b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z, st.hMin, st.hMax, det, 0, over, side, inFrac, camHit]);
    }
  }
  return res;
}

// 3) Đo bằng BVH tại các khung được hỏi (tầng 1b). queries: [{ id, type: 'pen'|'embed'|'contain'|'gap', a, b?, frames: [i], support?, exclude? }]
export const stats = {};
export function measure(k, queries, budgetMs = Infinity) {
  const tStart = performance.now();
  const inst = E().instances[k], ctx = inst.ctx, e = inst.entry, cam = ctx.camera, decl = plainDecl(inst), up = upOf(decl);
  const byFrame = new Map();
  for (const qy of queries) for (const f of qy.frames) { if (!byFrame.has(f)) byFrame.set(f, []); byFrame.get(f).push(qy); }
  const frames = [...byFrame.keys()].sort((a, b) => a - b), results = {};
  const ba = new THREE.Box3(), bb = new THREE.Box3(), bx = new THREE.Box3(), w = new THREE.Vector3(), obbA = new OBB(), obbB = new OBB();
  for (const f of frames) {
    if (performance.now() - tStart > budgetMs) {   // hết ngân sách thời gian: các khung còn lại đánh dấu chưa đo (cảnh báo, không tất định)
      for (const qy of byFrame.get(f)) (results[qy.id] || (results[qy.id] = {}))[f] = { skipped: true };
      continue;
    }
    const list = poseAt(inst, e.offset + f / FPS, { refs: true });
    const objs = new Map(list.map((it) => [it.name, it]));
    const meshCache = new Map();
    const getMeshes = (name) => { if (!meshCache.has(name)) meshCache.set(name, meshesOf(objs.get(name)?.object3d, cam)); return meshCache.get(name); };
    const boxOf = (ms, out) => { out.makeEmpty(); for (const m of ms) for (const p of localPoints(m, 'hull')) out.expandByPoint(w.copy(p).applyMatrix4(m.matrixWorld)); return out; };
    // điểm mẫu của msP nằm trong msQ (chỉ xét trong hộp giao, bỏ phần bị clippingPlanes cắt): [{ p (thế giới), mq, near }]
    const insidePts = (msP, msQ, inter) => {
      const res = { pts: [], n: 0, unmeasured: false };
      for (const mq of msQ) {
        const gq = geoInfo(mq.geometry);
        // tấm phẳng chỉ coi là nửa không gian khi nó là lưới DUY NHẤT của vật (sàn); vật ghép từ nhiều tấm (hộp lớp da…) → không đo được
        if ((!gq.closed && !gq.planar) || (gq.planar && msQ.length > 1)) { res.unmeasured = true; continue; }
        const inv = new THREE.Matrix4().copy(mq.matrixWorld).invert(), clipQ = clipPlanesOf(mq);
        for (const mp of msP) {
          const pts = localPoints(mp, 'samples'), clipP = clipPlanesOf(mp), step = Math.max(1, Math.floor(pts.length / 3000));
          for (let i = 0; i < pts.length; i += step) {
            w.copy(pts[i]).applyMatrix4(mp.matrixWorld);
            if (!inter.containsPoint(w)) continue;
            if (clipped(clipP, w) || clipped(clipQ, w)) continue;
            res.n++;
            const r = insideInfo(mq, w, inv);
            if (r.inside) res.pts.push({ p: w.clone(), mq, inv, near: r.dist, surf: r.surf });
          }
        }
      }
      return res;
    };
    // quãng đường đi theo hướng dir (thế giới) để điểm p (trong lưới m) ra khỏi m
    const exitDist = (it, dir) => {
      const gi = geoInfo(it.mq.geometry);
      const lo = it.p.clone().applyMatrix4(it.inv), ld = dir.clone().transformDirection(it.inv);
      if (gi.planar) {   // nửa không gian sau tấm phẳng: ra khỏi khi chạm mặt tấm theo hướng dir
        const { normal, center } = gi.planar, den = ld.dot(normal);
        if (den <= 1e-12) return Infinity;
        return lo.clone().addScaledVector(ld, (center.clone().sub(lo).dot(normal)) / den).applyMatrix4(it.mq.matrixWorld).distanceTo(it.p);
      }
      const hit = bvhOf(it.mq).raycastFirst(new THREE.Ray(lo, ld), THREE.DoubleSide);
      return hit ? hit.point.applyMatrix4(it.mq.matrixWorld).distanceTo(it.p) : Infinity;
    };
    // một đỉnh bất kỳ của msP nằm trong một lưới kín của msQ (dùng sau khi biết không có tam giác nào cắt nhau)
    const anyInside = (msP, msQ) => {
      for (const mp of msP) {
        const p0 = localPoints(mp, 'hull')[0]; if (!p0) continue;
        w.copy(p0).applyMatrix4(mp.matrixWorld);
        for (const mq of msQ) { const g = geoInfo(mq.geometry); if (!(g.closed || g.planar)) continue; if (insideInfo(mq, w, null, true).inside) return true; }
      }
      return false;
    };
    const crossing = (msA, msB) => {
      for (const ma of msA) for (const mb of msB) {
        if (isDynamic(ma) || isDynamic(mb)) continue;
        obbA.fromBox3(geoInfo(ma.geometry).bb).applyMatrix4(ma.matrixWorld); obbB.fromBox3(geoInfo(mb.geometry).bb).applyMatrix4(mb.matrixWorld);
        if (!obbA.intersectsOBB(obbB, 1e-9)) continue;
        const mBtoA = new THREE.Matrix4().copy(ma.matrixWorld).invert().multiply(mb.matrixWorld);
        // gắn tạm boundsTree cho geometry b → three-mesh-bvh duyệt BVH–BVH thay vì từng tam giác của b; trả lại ngay
        const g = mb.geometry, had = Object.prototype.hasOwnProperty.call(g, 'boundsTree'), old = g.boundsTree;
        g.boundsTree = bvhOf(mb);
        let hit;
        try { hit = bvhOf(ma).intersectsGeometry(g, mBtoA); } finally { if (had) g.boundsTree = old; else delete g.boundsTree; }
        if (hit) return true;
      }
      return false;
    };
    for (const qy of byFrame.get(f)) {
      const t0 = performance.now();
      try { measureOne(qy); } finally { const st = stats[qy.type] || (stats[qy.type] = { n: 0, ms: 0 }); st.n++; st.ms += performance.now() - t0; }
    }
    function measureOne(qy) {
      const msA = getMeshes(qy.a), r = (results[qy.id] || (results[qy.id] = {}));
      if (!msA.length) { r[f] = null; return; }
      if (qy.type === 'gap') { r[f] = gapAt(qy, objs, msA, getMeshes, up, decl); return; }
      const msB = getMeshes(qy.b);
      if (!msB.length) { r[f] = null; return; }
      boxOf(msA, ba); boxOf(msB, bb);
      if (qy.type === 'contain') {   // a phải nằm trọn trong b: điểm của a ở ngoài b → khoảng lòi ra
        let prot = 0, pt = null, sf = null, nOut = 0, n = 0, unmeasured = false;
        for (const mb of msB) { const g = geoInfo(mb.geometry); if (!g.closed) unmeasured = true; }
        if (!unmeasured) {
          const invs = msB.map((mb) => new THREE.Matrix4().copy(mb.matrixWorld).invert());
          for (const mp of msA) {
            const pts = localPoints(mp, 'hull'), step = Math.max(1, Math.floor(pts.length / 800)), clipP = clipPlanesOf(mp);   // lòi ra xa nhất luôn ở đỉnh vỏ lồi (vật chứa lồi)
            for (let i = 0; i < pts.length; i += step) {
              w.copy(pts[i]).applyMatrix4(mp.matrixWorld);
              if (clipped(clipP, w)) continue;
              n++;
              let inAny = false, dMin = Infinity, sBest = null;
              for (let j = 0; j < msB.length; j++) {
                const mb = msB[j], ri = insideInfo(mb, w, invs[j], true);
                if (ri.inside) { inAny = true; break; }
                bvhOf(mb).closestPointToPoint(_lp.copy(w).applyMatrix4(invs[j]), _hit);
                const s = _hit.point.clone().applyMatrix4(mb.matrixWorld), d = s.distanceTo(w);
                if (d < dMin) { dMin = d; sBest = s; }
              }
              if (!inAny) { nOut++; if (dMin > prot) { prot = dMin; pt = w.toArray(); sf = sBest.toArray(); } }
            }
          }
        }
        r[f] = { prot: R3(prot), nOut, n, unmeasured, p: pt, surf: sf };
        return;
      }
      // pen / embed
      if (!ba.intersectsBox(bb)) { r[f] = { depth: 0, dAB: 0, dBA: 0, cross: false, sep: true }; return; }
      bx.copy(ba).intersect(bb).expandByScalar(Math.max(1e-9, ba.getSize(w).length() * 1e-6));
      // lối tắt: hai lưới tĩnh không cắt nhau (tam giác) và không vật nào chứa trọn vật kia → rời nhau, khỏi lấy mẫu
      if (![...msA, ...msB].some(isDynamic) && !crossing(msA, msB) && !anyInside(msA, msB) && !anyInside(msB, msA)) { r[f] = { depth: 0, dAB: 0, dBA: 0, cross: false, sep: true }; return; }
      const ab = insidePts(msA, msB, bx);
      const bA = qy.type === 'embed' ? { pts: [], unmeasured: false, n: 0 } : insidePts(msB, msA, bx);
      const cross = ab.pts.length || bA.pts.length ? true : crossing(msA, msB);
      let dAB = 0, dBA = 0, push = null, pt = null;
      const all = [...ab.pts, ...bA.pts];
      if (all.length) {
        // hướng đẩy chung a ra: từ tâm vùng chồng lấn về phía tâm a (phần a còn ở ngoài b); a nằm trọn trong b → từ tâm b ra tâm a → "lên"
        const cR = new THREE.Vector3(); for (const x of all) cR.add(x.p); cR.multiplyScalar(1 / all.length);
        const cA = ba.getCenter(new THREE.Vector3()), cB = bb.getCenter(new THREE.Vector3()), tol = ba.getSize(w).length() * 1e-3;
        let dir = cA.clone().sub(cR);
        if (dir.length() < tol) dir = cA.clone().sub(cB);
        if (dir.length() < tol) dir = up.clone();
        dir.normalize();
        const back = dir.clone().negate();
        if (qy.type === 'embed') {
          // CẮM (embed): độ sâu theo hướng a đi vào b (README: "độ sâu đo theo hướng a đi vào b") — như cũ
          let deep = null;
          for (const x of ab.pts) { let e = exitDist(x, dir); if (!Number.isFinite(e)) e = x.near; if (e > dAB) { dAB = e; deep = x; } }
          push = dir.clone().multiplyScalar(dAB).toArray(); pt = deep ? deep.p.toArray() : null;
        } else {
          // XUYÊN (pen): độ sâu mỗi điểm theo HƯỚNG THOÁT NGẮN NHẤT. near = khoảng tới mặt gần nhất của lưới chứa điểm
          // (closestPointToPoint / mặt tấm phẳng) = quãng thoát ngắn nhất, luôn ≤ quãng thoát theo hướng chung.
          // Hướng chung chỉ được dùng khi nó không dài quá 2 × near (xuyên sâu vào tấm dày vừa: thoát qua mặt sau gần hơn nhưng
          // sai nghĩa, vd. hộp lún 25 mm vào sàn dày 40 mm → near 15 mm, hướng chung 25 mm). Dài hơn 2 × near nghĩa là hướng chung
          // đi xiên dọc thân vật (vật mỏng bị kẹp hai phía: lún 0,5 mm mỗi bên, hướng chung dọc tấm cho vài chục mm) → lấy near.
          // Vector đẩy a ra: theo hướng chung nếu dùng nó; không thì điểm của a trong b → (mặt b − p), điểm của b trong a → (p − mặt a).
          const depthOf = (x, d) => { const e = exitDist(x, d); return Number.isFinite(e) && e <= 2 * x.near + 1e-12 ? { v: e, common: true } : { v: x.near, common: false }; };
          let deep = null, vec = null;
          for (const x of ab.pts) { const r = depthOf(x, dir); if (r.v > dAB) { dAB = r.v; if (dAB >= dBA) { deep = x; vec = r.common ? dir.clone().multiplyScalar(r.v) : x.surf ? x.surf.clone().sub(x.p) : null; } } }
          for (const x of bA.pts) { const r = depthOf(x, back); if (r.v > dBA) { dBA = r.v; if (dBA > dAB) { deep = x; vec = r.common ? dir.clone().multiplyScalar(r.v) : x.surf ? x.p.clone().sub(x.surf) : null; } } }
          push = vec ? vec.toArray() : null; pt = deep ? deep.p.toArray() : null;
        }
      }
      r[f] = { depth: R3(Math.max(dAB, dBA)), dAB: R3(dAB), dBA: R3(dBA), cross: !!cross, push: push && push.map(R3), p: pt && pt.map(R3),
        unmeasured: (ab.unmeasured && bA.unmeasured) || (qy.type === 'embed' && ab.unmeasured), n: ab.n + bA.n };
    }
  }
  return results;
}

// khe hở dưới vật: từ các đỉnh thấp nhất của vật, đo xuống theo trục "lên" tới mặt đỡ gần nhất (âm = đỉnh lún trong vật đỡ)
function meshCross(msA, msB) {
  const oa = new OBB(), ob = new OBB();
  for (const ma of msA) for (const mb of msB) {
    if (isDynamic(ma) || isDynamic(mb)) continue;
    oa.fromBox3(geoInfo(ma.geometry).bb).applyMatrix4(ma.matrixWorld); ob.fromBox3(geoInfo(mb.geometry).bb).applyMatrix4(mb.matrixWorld);
    if (!oa.intersectsOBB(ob, 1e-9)) continue;
    const g = mb.geometry, had = Object.prototype.hasOwnProperty.call(g, 'boundsTree'), old = g.boundsTree;
    g.boundsTree = bvhOf(mb);
    let hit;
    try { hit = bvhOf(ma).intersectsGeometry(g, new THREE.Matrix4().copy(ma.matrixWorld).invert().multiply(mb.matrixWorld)); } finally { if (had) g.boundsTree = old; else delete g.boundsTree; }
    if (hit) return true;
  }
  return false;
}
function gapAt(qy, objs, msA, getMeshes, up, decl) {
  const scene = objs.get(qy.a).object3d;
  let root = scene; while (root.parent) root = root.parent;
  const own = new Set(msA), excl = new Set();
  for (const nm of qy.exclude || []) for (const m of getMeshes(nm)) excl.add(m);
  let cands;
  const named = !!(qy.support && qy.support !== 'ground');
  if (named) cands = getMeshes(qy.support);
  else cands = meshesOf(root, null, false).filter((m) => !own.has(m) && !excl.has(m));
  // các đỉnh vỏ lồi thấp nhất
  const pts = [], w = new THREE.Vector3();
  for (const m of msA) for (const p of localPoints(m, 'hull')) { w.copy(p).applyMatrix4(m.matrixWorld); pts.push([w.dot(up), w.clone()]); }
  pts.sort((a, b) => a[0] - b[0]);
  const low = pts.slice(0, 8).map((x) => x[1]);
  const size = Math.max(1e-9, pts[pts.length - 1][0] - pts[0][0]), eps = size * 1e-4;
  const down = up.clone().negate(), ray = new THREE.Ray(), box = new THREE.Box3();
  let gap = Infinity, by = null;
  for (const v of low) {
    if (qy.support === 'ground') { const g = v.dot(up) - (decl?.groundY ?? 0); if (g < gap) { gap = g; by = 'ground'; } }
    for (const m of cands) {
      const gi = geoInfo(m.geometry);
      box.copy(gi.bb).applyMatrix4(m.matrixWorld);
      ray.origin.copy(v).addScaledVector(up, eps); ray.direction.copy(down);
      if (!ray.intersectsBox(box) && !box.containsPoint(v)) continue;
      let val = Infinity;
      if (gi.closed || gi.planar) { const ri = insideInfo(m, v); if (ri.inside && ri.dist <= size) val = -ri.dist; }   // lún nông = đang tựa; nằm sâu trong vật bao (phông) thì đo tia
      if (val === Infinity) {
        const inv = new THREE.Matrix4().copy(m.matrixWorld).invert(), lr = ray.clone().applyMatrix4(inv);
        const hit = bvhOf(m).raycastFirst(lr, THREE.DoubleSide);
        if (hit) {
          val = hit.point.applyMatrix4(m.matrixWorld).distanceTo(ray.origin) - eps;
          // tia đi xuống chạm MẶT SAU (pháp tuyến cùng chiều tia) → điểm thấp nhất đang ở trong vỏ của vật đỡ (lớp ghép từ tấm, chân cắm vào)
          const n = hit.face?.normal ? hit.face.normal.clone().transformDirection(m.matrixWorld) : null;
          if (n && n.dot(down) > 0 && (named || val <= size)) val = 0;
        }
      }
      if (val < gap) { gap = val; by = m.name || m.parent?.name || m.type; }
    }
  }
  // mặt đỡ khai tên mà tam giác của vật cắt tam giác của mặt đỡ → đang cắm / tựa vào nó (chân tóc, dằm…)
  if (named && !(gap <= 0) && meshCross(msA, cands)) { gap = 0; by = (cands[0]?.name || qy.support) + ' (cắt nhau)'; }
  return { gap: Number.isFinite(gap) ? R3(gap) : null, by };
}

// 4) Tầng 2 — ảnh GPU nhỏ (270×480, không hậu kỳ, không chữ). Không đụng canvas chính.
//    req: { ids: [tên vật được kiểm mặt sau], cam: [khung], shadow: [{ name, frames }] }
const VS = `#include <common>
#include <batching_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
  #include <batching_vertex>
  #include <skinbase_vertex>
  #include <morphinstance_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  #include <clipping_planes_vertex>
}`;
const FS = `uniform float uId;
#include <clipping_planes_pars_fragment>
void main() {
  #include <clipping_planes_fragment>
  float b = gl_FrontFacing ? 0.0 : 1.0;
  gl_FragColor = vec4(b * uId / 255.0, (1.0 - b) * uId / 255.0, 0.0, 1.0);
  gl_FragDepth = min(1.0, gl_FragCoord.z + b * 4e-6);   // mặt sau lùi một chút: không lẫn với mép bóng của mặt trước
}`;
let gpuRes = null;
function gpuSetup() {
  if (gpuRes) return gpuRes;
  const w = 270, h = 480;
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: true, samples: 0, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  gpuRes = { w, h, rt, mats: new Map(), buf: new Uint8Array(w * h * 4), buf2: new Uint8Array(w * h * 4) };
  return gpuRes;
}
function idMat(id, planes, inter) {
  const key = `${id}|${planes ? planes.map((p) => p.normal.toArray().concat(p.constant).join(',')).join(';') : ''}|${inter}`;
  const G = gpuSetup();
  if (!G.mats.has(key)) {
    const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uId: { value: id } }, side: THREE.DoubleSide });
    if (planes) { m.clipping = true; m.clippingPlanes = planes; m.clipIntersection = inter; }
    G.mats.set(key, m);
  }
  return G.mats.get(key);
}
function idPass(inst, ids, through) {
  const { scene, camera } = inst.ctx, r = E().renderer, G = gpuSetup();
  const idOf = new Map();
  ids.forEach((name, j) => { const it = inst.__objs.get(name); if (!it || through.includes(name)) return; for (const m of meshesOf(it.object3d, camera)) idOf.set(m, j + 1); });
  const saved = [], hidden = [];
  scene.traverse((o) => {
    if ((o.isPoints || o.isLine || o.isSprite) && o.visible) { hidden.push(o); o.visible = false; return; }
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material], m0 = mats[0];
    if (m0 && m0.visible === false) { if (o.visible) { hidden.push(o); o.visible = false; } return; }
    saved.push([o, o.material]);
    const local = r.localClippingEnabled && m0?.clippingPlanes?.length ? m0.clippingPlanes : null;
    o.material = idMat(idOf.get(o) || 0, local, !!m0?.clipIntersection);
  });
  const bg = scene.background, ov = scene.overrideMaterial, au = r.shadowMap.autoUpdate, fog = scene.fog;
  scene.background = null; scene.overrideMaterial = null; scene.fog = null; r.shadowMap.autoUpdate = false;
  const keepRT = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
  try {
    r.setRenderTarget(G.rt); r.setClearColor(0x000000, 0); r.clear(); r.render(scene, camera);
    r.readRenderTargetPixels(G.rt, 0, 0, G.w, G.h, G.buf);
  } finally {
    for (const [o, m] of saved) o.material = m;
    for (const o of hidden) o.visible = true;
    scene.background = bg; scene.overrideMaterial = ov; scene.fog = fog; r.shadowMap.autoUpdate = au;
    r.setRenderTarget(keepRT); r.setClearColor(cc, ca);
  }
  // đếm: mặt sau (R) sau khi ăn mòn 1 điểm ảnh (bỏ vệt mép bóng), mặt trước (G)
  const { w, h, buf } = G, back = {}, front = {}, backRaw = {};
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, R = buf[i], Gg = buf[i + 1];
    if (Gg) front[Gg] = (front[Gg] || 0) + 1;
    if (!R) continue;
    backRaw[R] = (backRaw[R] || 0) + 1;
    if (x > 0 && y > 0 && x < w - 1 && y < h - 1 && buf[i - 4] === R && buf[i + 4] === R && buf[i - w * 4] === R && buf[i + w * 4] === R) back[R] = (back[R] || 0) + 1;
  }
  const name = (j) => ids[j - 1];
  const mapN = (o) => Object.fromEntries(Object.entries(o).map(([j, c]) => [name(+j), c]));
  return { back: mapN(back), backRaw: mapN(backRaw), front: mapN(front), total: w * h };
}
export function gpu(k, req) {
  const inst = E().instances[k], ctx = inst.ctx, e = inst.entry, r = E().renderer, G = gpuSetup(), out = { cam: {}, shadow: {} };
  const pose = (f, full) => {
    const tl = e.offset + f / FPS;
    const list = poseAt(inst, tl, { refs: true });
    if (full) { E().updateInstance(inst, tl); ctx.scene.updateMatrixWorld(true); }
    inst.__objs = new Map(list.map((it) => [it.name, it]));
    return (ctx.camRig && Math.abs(ctx.camRig.t - tl) < 1e-9 && ctx.camRig.through) ? ctx.camRig.through.map((x) => x.label) : [];
  };
  for (const f of req.cam || []) { const th = pose(f, false); out.cam[f] = idPass(inst, req.ids, th); }
  for (const s of req.shadow || []) {
    const res = out.shadow[s.name] = {};
    for (const f of s.frames) {
      const th = pose(f, true);
      const cover = idPass(inst, [s.name], th).front[s.name] || 0;
      const it = inst.__objs.get(s.name), ms = meshesOf(it?.object3d, ctx.camera);
      let lights = 0, recv = 0;
      ctx.scene.traverse((o) => { if (o.isLight && o.castShadow && worldVisible(o)) lights++; if (o.isMesh && o.receiveShadow && !ms.includes(o) && worldVisible(o)) recv++; });
      if (!ms.length) { res[f] = null; continue; }
      // vật vô hình với camera nhưng vẫn đổ bóng (vật liệu không ghi màu / độ sâu); so ảnh có bóng và không bóng của RIÊNG vật này
      const saved = ms.map((m) => [m, m.material, m.castShadow]);
      const inv = new Map();
      for (const m of ms) {
        const m0 = Array.isArray(m.material) ? m.material[0] : m.material;
        const key = `${m0.side}|${m0.shadowSide}`;
        if (!inv.has(key)) inv.set(key, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: m0.side, shadowSide: m0.shadowSide ?? null }));
        m.material = inv.get(key);
      }
      const keepRT = r.getRenderTarget(), au = r.shadowMap.autoUpdate;
      try {
        r.shadowMap.autoUpdate = true;
        r.setRenderTarget(G.rt); r.clear(); r.render(ctx.scene, ctx.camera); r.readRenderTargetPixels(G.rt, 0, 0, G.w, G.h, G.buf);
        for (const m of ms) m.castShadow = false;
        r.shadowMap.needsUpdate = true;
        r.setRenderTarget(G.rt); r.clear(); r.render(ctx.scene, ctx.camera); r.readRenderTargetPixels(G.rt, 0, 0, G.w, G.h, G.buf2);
      } finally {
        for (const [m, mat, cs] of saved) { m.material = mat; m.castShadow = cs; }
        r.shadowMap.autoUpdate = au; r.setRenderTarget(keepRT);
        for (const mm of inv.values()) mm.dispose();
      }
      let px = 0;
      for (let i = 0; i < G.buf.length; i += 4) if ((G.buf2[i] + G.buf2[i + 1] + G.buf2[i + 2]) - (G.buf[i] + G.buf[i + 1] + G.buf[i + 2]) > 12) px++;
      res[f] = { px, cover, lights, recv, total: G.w * G.h };
    }
  }
  return out;
}
