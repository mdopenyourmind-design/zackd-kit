// model_ending.js — M10b: che miệng cắt cổ tay / cổ chân của tay / chân mô hình (lưới CC0 bị cắt ở ~7 cm trên cổ tay / cổ chân,
// đầu cắt là một vòm thấp, nhìn từ dưới hoặc khi vật nổi giữa khung thì lộ ra "mặt cắt").
// Dùng chung cho createModelHand / createModelFoot (qua loadRigged), KHÔNG sửa từng cảnh:
//   ending: 'fade'   (mặc định) — ống da nối tiếp cẳng tay / cẳng chân, thuôn nhẹ và MỜ DẦN tới trong suốt (kiểu hình minh hoạ y khoa)
//           'sleeve' — ống tay áo / ống quần vải đơn giản (gấu cuộn, nếp nhẹ, màu tham số) che mép cắt, đầu xa cũng mờ dần
//           'none'   — như cũ (lộ vòm cắt)
//   hoặc object: { type: 'fade' | 'sleeve' | 'none', length (cm, đoạn mờ dần), hold (cm, đoạn giữ đặc sau vòm cắt), taper (0–0,4),
//                  color (sleeve), sleeveLength (cm, đoạn vải đặc), offset (cm, sleeve cách da) }
// Cách làm (thuần, tất định, không sửa GLB, không động tới lưới da → QA vật lý / tư thế / cầm vật y như cũ):
//   1. đo lưới da ở tư thế nghỉ: trục xương gốc (forearm / leg, đầu → đuôi ngược), vị trí vòm cắt (dải đỉnh còn |n·trục| > 0,2),
//      mặt cắt ngang của thành ống ngay dưới vòm (48 góc, bán kính lớn nhất trong dải ±0,35 cm + pháp tuyến thật của da);
//   2. dựng ống mới (SkinnedMesh riêng, cùng skeleton, 100 % theo xương gốc) bắt đầu ĐÚNG trên thành da dưới vòm, phủ kín vòm, kéo dài
//      ra ngoài; độ đục theo s (cm dọc trục, thuộc tính aEndS): 'fade' hiện dần trên đoạn chồng da (không thấy đường nối) → đặc →
//      mờ hết; đoạn đặc dài thêm R·cot θ khi tia nhìn gần song song trục chi (nhìn từ dưới lên vẫn không thấy vòm cắt bên trong);
//   3. vật liệu: 'fade' = skin() của kit cùng tham số với da (trong suốt, không ghi depth, không đổ bóng);
//      'sleeve' = vải (MeshPhysical + sheen), hai mặt, ghi depth.
//   Lưới ống mang cờ lookIgnore / camIgnore / qaIgnore (không vào mặt nạ SSS, không vào khối chủ thể / bóng / QA).
import * as THREE from 'three';

export const ENDINGS = Object.freeze(['fade', 'sleeve', 'none']);
export const DEFAULT_ENDING = 'fade';
const NB = 48;                                  // số góc của mặt cắt ngang
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function resolveEnding(e) {
  const o = typeof e === 'string' ? { type: e } : { ...(e || {}) };
  o.type = o.type || DEFAULT_ENDING;
  if (!ENDINGS.includes(o.type)) { console.warn(`[model] ending "${o.type}" không có — dùng ${DEFAULT_ENDING}. Có: ${ENDINGS.join(', ')}`); o.type = DEFAULT_ENDING; }
  return o;
}

/** đo lưới da (hệ rest của mô hình): trục, mức vòm, mặt cắt ngang. Trả null nếu không tìm thấy đầu cắt. */
export function measureCut(rig) {
  const sk = rig.skin, G = sk.geometry, P = G.attributes.position, N = G.attributes.normal;
  const root = sk.skeleton.bones.find((b) => !(b.parent && b.parent.isBone)) || sk.skeleton.bones[0];
  const info = rig.meta.bones[root.name];
  if (!info) return null;
  const head = new THREE.Vector3(...info.head), tail = new THREE.Vector3(...info.tail);
  const axis = head.clone().sub(tail).normalize();             // hướng RA KHỎI bàn tay / bàn chân (về khuỷu / gối)
  const n = P.count, a = new Float32Array(n), v = new THREE.Vector3(), nv = new THREE.Vector3();
  let amax = -Infinity;
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i); a[i] = v.sub(tail).dot(axis); if (a[i] > amax) amax = a[i]; }
  // vòm cắt: từ đỉnh đi xuống theo dải 0,1 cm, dải đầu tiên có |n·trục| trung bình < 0,2 = thành ống
  let dome = amax - 3;
  for (let L = amax; L > amax - 4; L -= 0.1) {
    let s = 0, c = 0;
    for (let i = 0; i < n; i++) if (a[i] <= L && a[i] > L - 0.1) { nv.fromBufferAttribute(N, i); s += Math.abs(nv.dot(axis)); c++; }
    if (c >= 6 && s / c < 0.2) { dome = L; break; }
  }
  const ac = dome - 0.4;                                        // mặt bắt đầu ống (dưới vòm 0,4 cm)
  // hệ trục ngang
  const ref = Math.abs(axis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
  const U = new THREE.Vector3().crossVectors(axis, ref).normalize(), V = new THREE.Vector3().crossVectors(axis, U).normalize();
  const band = [];
  for (let i = 0; i < n; i++) if (Math.abs(a[i] - ac) < 0.35) band.push(i);
  if (band.length < NB) return null;
  const ctr = new THREE.Vector2();
  for (const i of band) { v.fromBufferAttribute(P, i).sub(tail); ctr.x += v.dot(U); ctr.y += v.dot(V); }
  ctr.multiplyScalar(1 / band.length);
  const R = new Float64Array(NB).fill(-1), NX = new Float64Array(NB), NY = new Float64Array(NB), RE = new Float64Array(NB);
  let rootW = 0;
  const SI = G.attributes.skinIndex, SW = G.attributes.skinWeight, ri = sk.skeleton.bones.indexOf(root);
  for (const i of band) {
    v.fromBufferAttribute(P, i).sub(tail);
    const x = v.dot(U) - ctr.x, y = v.dot(V) - ctr.y, r = Math.hypot(x, y);
    const b = ((Math.round((Math.atan2(y, x) / (2 * Math.PI)) * NB) % NB) + NB) % NB;
    if (r > R[b]) { R[b] = r; nv.fromBufferAttribute(N, i); NX[b] = nv.dot(U); NY[b] = nv.dot(V); }
    for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === ri) rootW += SW.getComponent(i, k);
  }
  // bán kính bao: mọi đỉnh từ dải trở lên (thành + vòm) — ống phải bọc kín, không để vòm lồi ra ngoài
  for (let i = 0; i < n; i++) {
    if (a[i] < ac - 0.35) continue;
    v.fromBufferAttribute(P, i).sub(tail);
    const x = v.dot(U) - ctr.x, y = v.dot(V) - ctr.y, r = Math.hypot(x, y);
    const b = ((Math.round((Math.atan2(y, x) / (2 * Math.PI)) * NB) % NB) + NB) % NB;
    if (r > RE[b]) RE[b] = r;
  }
  // góc trống → nội suy vòng
  for (let b = 0; b < NB; b++) if (R[b] < 0) {
    let l = 1, r = 1; while (R[(b - l + NB) % NB] < 0 && l < NB) l++; while (R[(b + r) % NB] < 0 && r < NB) r++;
    const A = (b - l + NB) % NB, B = (b + r) % NB, w = l / (l + r);
    R[b] = R[A] * (1 - w) + R[B] * w; NX[b] = NX[A] * (1 - w) + NX[B] * w; NY[b] = NY[A] * (1 - w) + NY[B] * w;
  }
  const smooth = (X, k) => { let Y = Float64Array.from(X); for (let it = 0; it < k; it++) { const Z = new Float64Array(NB); for (let b = 0; b < NB; b++) Z[b] = 0.25 * Y[(b + NB - 1) % NB] + 0.5 * Y[b] + 0.25 * Y[(b + 1) % NB]; Y = Z; } return Y; };
  const Rs = smooth(R, 2), nx = smooth(NX, 2), ny = smooth(NY, 2);
  // bao: max(thành, vòm) theo góc, trải ±2 góc (đỉnh thưa) rồi làm mượt
  const REm = new Float64Array(NB);
  for (let b = 0; b < NB; b++) { let m = Rs[b]; for (let d = -2; d <= 2; d++) m = Math.max(m, RE[(b + d + NB) % NB]); REm[b] = m; }
  const Re = smooth(REm, 2), Rround = smooth(Re, 24);
  return { root, rootIndex: ri, axis, tail, U, V, ctr, amax, dome, ac, R: Rs, Re, Rround, nx, ny, rootWeight: rootW / band.length };
}

/** hình học ống nối (hệ rest), thuộc tính aFade. mode 'fade' | 'sleeve' */
function tubeGeometry(cut, mode, o) {
  const { axis, tail, U, V, ctr, amax, ac, R, Re, Rround, nx, ny } = cut;
  const domeH = amax - ac;                                      // vòm + lề
  let rings, prof;                                              // rings: [s (cm từ ac), bán kính cộng thêm, hệ số tròn, nếp, tỉ lệ]
  // prof = độ đục theo s, tính trong shader: hiện dần trên [0, ramp], đặc tới H + R·min(cot θ, K) (θ = góc tia nhìn ↔ trục chi:
  // nhìn dọc trục thì đoạn đặc dài ra, che vòm cắt bên trong), rồi mờ hết trên F cm
  const Rm = R.reduce((x, y) => x + y, 0) / R.length;
  const K = o.cover ?? 2.5;
  if (mode === 'sleeve') {
    const off = o.offset ?? 0.32, hold = o.sleeveLength ?? 12, F = o.length ?? 9, s0 = -(o.cuff ?? 1.6);
    rings = [[s0, 0.07, 0, 0], [s0 + 0.05, off * 0.85, 0, 0], [s0 + 0.16, off * 1.28, 0, 0.3], [s0 + 0.32, off * 1.12, 0, 0.6], [s0 + 0.6, off, 0, 1]];
    const end = domeH + hold + K * (Rm + off) + F;
    for (let s = s0 + 1.2; s < end + 1e-6; s += 1.0) rings.push([s, off, sstep(0, domeH + hold, s) * 0.7, 1]);
    rings.forEach((r) => { r[1] *= 1 + 0.015 * Math.max(0, r[0]); });
    prof = { ramp: 0, H: domeH + hold, F, R: Rm + off, K, s0 };
  } else {
    const hold = o.hold ?? 0.7, F = o.length ?? 8, H = domeH + hold, taper = o.taper ?? 0.12, end = H + K * Rm + F;
    const S = [0, 0.15, 0.35, 0.6, 0.9, 1.3, 1.8, H * 0.8, H];
    for (let k = 1; k <= 14; k++) S.push(H + (end - H) * k / 14);
    const seen = new Set();
    rings = S.filter((s) => { const q = s.toFixed(3); if (seen.has(q) || s > end + 1e-6) return false; seen.add(q); return true; }).sort((x, y) => x - y)
      .map((s) => [s, 0.012 + 0.02 * sstep(0.3, 1.4, s), sstep(H, H + F * 0.7, s), 0, 1 - taper * sstep(H, end, s)]);
    prof = { ramp: o.ramp ?? 0.6, H, F, R: Rm, K, s0: 0 };
  }
  const nr = rings.length, nvtx = nr * (NB + 1);
  const pos = new Float32Array(nvtx * 3), nor = new Float32Array(nvtx * 3), uv = new Float32Array(nvtx * 2), es = new Float32Array(nvtx);
  const p = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let k = 0; k < nr; k++) {
    const [s, add, round, fold, scl = 1] = rings[k];
    for (let j = 0; j <= NB; j++) {
      const b = j % NB, th = (b / NB) * 2 * Math.PI, c = Math.cos(th), si = Math.sin(th);
      let r = (R[b] * (1 - round) + Rround[b] * round) * scl + add;
      if (fold) r += fold * 0.055 * Math.sin(3 * th + 0.8 * s + 1.3) * Math.sin(2 * th - 0.35 * s) + fold * 0.03 * Math.sin(7 * th + 1.7 * s);
      p.copy(tail).addScaledVector(axis, ac + s).addScaledVector(U, ctr.x + c * r).addScaledVector(V, ctr.y + si * r);
      // pháp tuyến: da thật ở đầu ống → hướng tròn ở xa
      const w = Math.min(1, round + (mode === 'sleeve' ? 0.6 : 0));
      const gx = nx[b] * (1 - w) + c * w, gy = ny[b] * (1 - w) + si * w;
      nn.set(0, 0, 0).addScaledVector(U, gx).addScaledVector(V, gy).normalize();
      const i = k * (NB + 1) + j;
      p.toArray(pos, i * 3); nn.toArray(nor, i * 3);
      uv[i * 2] = j / NB; uv[i * 2 + 1] = s;
      es[i] = s;
    }
  }
  const idx = [];
  for (let k = 0; k < nr - 1; k++) for (let j = 0; j < NB; j++) {
    const a = k * (NB + 1) + j, b = a + 1, c = a + NB + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aEndS', new THREE.BufferAttribute(es, 1));
  g.setIndex(idx);
  // hướng mặt: tam giác đầu phải quay ra ngoài (so với pháp tuyến đỉnh); không thì đảo
  {
    const A = new THREE.Vector3().fromArray(pos, idx[0] * 3), B = new THREE.Vector3().fromArray(pos, idx[1] * 3), C = new THREE.Vector3().fromArray(pos, idx[2] * 3);
    const fn = new THREE.Vector3().crossVectors(B.sub(A), C.sub(A)), vn = new THREE.Vector3().fromArray(nor, idx[0] * 3);
    if (fn.dot(vn) < 0) { for (let t = 0; t < idx.length; t += 3) { const x = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = x; } g.setIndex(idx); }
  }
  const si = new Uint16Array(nvtx * 4), sw = new Float32Array(nvtx * 4);
  for (let i = 0; i < nvtx; i++) { si[i * 4] = cut.rootIndex; sw[i * 4] = 1; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return { g, prof };
}

/** vá vật liệu: độ đục theo s (thuộc tính aEndS) và góc nhìn so với trục chi (uniform theo từng lưới, cập nhật trong onBeforeRender).
 *  Giữ onBeforeCompile / khóa chương trình sẵn có của vật liệu (vd. skin() của soft.js). */
export function patchEndFade(m, U) {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aEndS;\nvarying float vEndS;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vEndS = aEndS;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEndS;\nuniform vec4 uEndProf; uniform vec3 uEndAxisV; uniform float uEndK;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
  {
    float cE = abs(dot(normalize(vViewPosition), uEndAxisV));
    float cotE = min(cE / sqrt(max(1. - cE * cE, 1e-4)), uEndK);
    float hE = uEndProf.y + uEndProf.w * cotE;
    float aE = (uEndProf.x > 0. ? smoothstep(0., uEndProf.x, vEndS) : 1.) * (1. - smoothstep(hE, hE + uEndProf.z, vEndS));
    gl_FragColor.a *= aE;
  }`);
  };
  m.customProgramCacheKey = function () { return prevKey.call(this) + '|endfade2'; };
  m.transparent = true;
  m.needsUpdate = true;
  return m;
}

function fadeMaterial(soft, skinMat) {
  // cùng tham số với da (handrig.skinMaterials): soft.skin(...) mới (một vật liệu cho mỗi ống: uniform trục theo lưới)
  const o = skinMat.userData.__skinOpts;
  const m = o ? soft.skin(o) : skinMat.clone();
  // giữ nguyên wrap tán xạ gốc của skin() (KHÔNG giảm 0,55 như da): ống nằm ngoài mặt nạ SSS màn hình nên tự bù phần tán xạ
  m.name = 'skin_fade';
  m.depthWrite = false;
  return m;
}

function sleeveMaterial(o) {
  const c = new THREE.Color(o.color || '#46566C');
  const m = new THREE.MeshPhysicalMaterial({
    color: c, roughness: 0.86, metalness: 0, sheen: 0.8, sheenRoughness: 0.75,
    sheenColor: c.clone().lerp(new THREE.Color(1, 1, 1), 0.35), side: THREE.DoubleSide, specularIntensity: 0.25,
  });
  m.name = 'sleeve';
  return m;
}

/** vòm cắt của lưới da hơi loe (rộng hơn thành ống vài mm) → ép các đỉnh trên mặt bắt đầu ống vào trong bán kính thành (theo góc),
 *  trên một BẢN SAO thuộc tính vị trí của riêng lưới này (hình học gốc dùng chung giữa các bản sao không đổi; lưới vẫn kín cho QA). */
function tuckDome(sk, cut) {
  const src = sk.geometry, P = src.attributes.position, n = P.count;
  const pos = new Float32Array(P.array.length); pos.set(P.array);
  const { axis, tail, U, V, ctr, ac, R } = cut, v = new THREE.Vector3();
  let moved = 0;
  for (let i = 0; i < n; i++) {
    v.fromArray(pos, i * 3).sub(tail);
    const a = v.dot(axis); if (a < ac + 0.2) continue;
    const x = v.dot(U) - ctr.x, y = v.dot(V) - ctr.y, r = Math.hypot(x, y);
    const f = ((Math.atan2(y, x) / (2 * Math.PI)) * NB % NB + NB) % NB, b0 = Math.floor(f), w = f - b0;
    const lim = (R[b0 % NB] * (1 - w) + R[(b0 + 1) % NB] * w) - 0.03 * sstep(ac + 0.25, ac + 0.8, a);
    if (a < ac + 0.25) continue;
    if (r <= lim) continue;
    const k = lim / r;
    v.addScaledVector(U, x * (k - 1)).addScaledVector(V, y * (k - 1)).add(tail);
    v.toArray(pos, i * 3); moved++;
  }
  const g = new THREE.BufferGeometry();
  for (const [k, at] of Object.entries(src.attributes)) g.setAttribute(k, k === 'position' ? new THREE.BufferAttribute(pos, 3) : at);
  g.setIndex(src.index);
  for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  g.computeBoundingSphere(); g.computeBoundingBox();
  sk.geometry = g;
  return moved;
}

/**
 * attachEnding(ctx, rig, { soft, ending }) → { type, mesh | null, cut } — gắn ống nối vào mô hình (cùng cha với lưới da).
 */
export function attachEnding(ctx, rig, { soft, ending } = {}) {
  const o = resolveEnding(ending);
  if (o.type === 'none') return { type: 'none', mesh: null, cut: null };
  const cut = measureCut(rig);
  if (!cut) { console.warn(`[model] ${rig.skin?.name}: không đo được đầu cắt → ending 'none'`); return { type: 'none', mesh: null, cut: null }; }
  if (cut.rootWeight < 0.97) console.warn(`[model] ${rig.skin.name}: đỉnh dưới vòm cắt chỉ ${(cut.rootWeight * 100).toFixed(0)} % theo xương gốc — ống có thể hở khi gập`);
  cut.tucked = tuckDome(rig.skin, cut);
  const { g, prof } = tubeGeometry(cut, o.type, o);
  const mat = o.type === 'sleeve' ? sleeveMaterial(o) : fadeMaterial(soft, rig.skin.material);
  const U = { uEndProf: { value: new THREE.Vector4(prof.ramp, prof.H, prof.F, prof.R) }, uEndAxisV: { value: new THREE.Vector3(0, 1, 0) }, uEndK: { value: prof.K } };
  patchEndFade(mat, U);
  mat.depthWrite = o.type === 'sleeve';
  const sk = rig.skin;
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.name = sk.name + (o.type === 'sleeve' ? '_ong_vai' : '_noi');
  mesh.position.copy(sk.position); mesh.quaternion.copy(sk.quaternion); mesh.scale.copy(sk.scale);
  sk.parent.add(mesh);
  mesh.bind(sk.skeleton, sk.bindMatrix.clone());
  mesh.frustumCulled = false;
  mesh.castShadow = false; mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  Object.assign(mesh.userData, { lookIgnore: true, camIgnore: true, qaIgnore: true, modelEnding: o.type });
  // trục chi trong hệ camera (theo tư thế xương gốc hiện tại), cập nhật ngay trước khi vẽ lưới này
  const M = new THREE.Matrix4(), boneInv = sk.skeleton.boneInverses[cut.rootIndex];
  mesh.onBeforeRender = (r, sc, cam) => {
    M.multiplyMatrices(cut.root.matrixWorld, boneInv).multiply(mesh.bindMatrix);
    U.uEndAxisV.value.copy(cut.axis).transformDirection(M).transformDirection(cam.matrixWorldInverse);
  };
  return { type: o.type, mesh, cut, profile: prof };
}
