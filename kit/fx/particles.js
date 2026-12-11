// particles.js — M11: bộ hạt dùng chung (InstancedMesh, GIẢI TÍCH theo t) + tiện ích chung của mọi hiệu ứng M11.
// Mỗi hạt i có hằng số riêng lấy từ hash01(seed, i, k) (không trạng thái); vị trí / cỡ / xoay là hàm đóng của t.
// Chế độ: 'burst' (bụi, mảnh vụn bắn ra: đạn đạo + cản tuyến tính, chạm sàn), 'path' (trôi theo đường tâm — hồng cầu
// trong mạch), 'radial' (tỏa ra / hút về một điểm), 'bubbles' (bong bóng nổi lên, lắc ngang, vỡ ở đỉnh).
// Hình: 'rock' (mảnh vụn khối đa diện méo), 'dust' (cụm bụi mềm, mép mờ theo fresnel), 'rbc' (đĩa lõm hai mặt),
// 'bubble' (vỏ trong, viền sáng), 'sphere'. Tài liệu: fx/README.md.
import * as THREE from 'three';
import { hash01, hashString, clamp, smoothstep, fract, monotone } from '../core/util.js';
import { COLOR } from '../core/tokens.js';

export const FX_VERSION = '0.1.0';
export const FX_BLOOM_LAYER = 10;          // = BLOOM_LAYER của M2 (core/post.js)

// ---------------------------------------------------------------- tiện ích chung
export const seedOf = (s, salt = 0) => {
  const n = typeof s === 'string' ? hashString(s) : Math.floor(Number(s ?? 1)) || 1;
  return (Math.imul(n ^ 0x5bd1e995, 2654435761) + salt * 7919) >>> 0;
};
export const H = (seed, i, j = 0) => hash01(seed, i, j);

const TOKEN_COLOR = { force: COLOR.accentForce, key: COLOR.accentKey, key2: COLOR.accentKey2, info: COLOR.accentInfo, white: '#FFFFFF' };
export function colorOf(c, def = COLOR.accentForce) {
  if (c == null) c = def;
  if (c && c.isColor) return c.clone();
  if (typeof c === 'string' && TOKEN_COLOR[c]) c = TOKEN_COLOR[c];
  if (typeof c === 'string' && COLOR[c]) c = COLOR[c];
  if (Array.isArray(c)) return new THREE.Color(c[0], c[1], c[2]);
  return new THREE.Color(c);
}
export const v3 = (a, d = [0, 0, 0]) => (a && a.isVector3 ? a.clone() : Array.isArray(a) ? new THREE.Vector3(a[0], a[1], a[2]) : new THREE.Vector3(d[0], d[1], d[2]));

// Gia tốc trọng trường theo đơn vị cảnh: opts.g (số = độ lớn theo −Y, hoặc [gx,gy,gz]) › config.physics.metersPerUnit › 9,80665
export function gravityOf(ctx, o = {}) {
  if (o.g != null) return typeof o.g === 'number' ? new THREE.Vector3(0, -o.g, 0) : v3(o.g);
  let ph = ctx?.config?.physics;
  if (typeof ph === 'function') { try { ph = ph(ctx, 0); } catch { ph = null; } }
  const mpu = ph && !Array.isArray(ph) && typeof ph === 'object' ? ph.metersPerUnit : null;
  return new THREE.Vector3(0, -9.80665 / (mpu || 1), 0);
}

// Bộ giải điểm: [x,y,z] · Vector3 · hàm (t, ctx) · tên neo (opts.anchors(t, ctx) hoặc ctx.state.__fxAnchors) · tên vật
// (scene.getObjectByName → tâm thế giới) · { anchor|object|point, offset }. Tên neo được gọi ở t BẤT KỲ (vệt, tia lửa) →
// hàm neo phải giải tích theo t.
export function makePoint(ctx, anchorsFn) {
  const tmp = new THREE.Vector3();
  const point = (at, t, out = new THREE.Vector3()) => {
    if (at == null) return out.set(0, 0, 0);
    if (at.isVector3) return out.copy(at);
    if (Array.isArray(at)) return out.set(+at[0], +at[1], +at[2]);
    if (typeof at === 'function') return point(at(t, ctx), t, out);
    if (typeof at === 'object') { point(at.anchor ?? at.object ?? at.point, t, out); if (at.offset) out.add(tmp.set(at.offset[0], at.offset[1], at.offset[2])); return out; }
    if (typeof at === 'string') {
      const fn = anchorsFn || ctx.state.__fxAnchors;
      if (fn) { const a = fn(t, ctx); if (a && a[at] != null) return point(a[at], t, out); }
      const o = ctx.scene.getObjectByName(at) || (ctx.state[at] && ctx.state[at].isObject3D ? ctx.state[at] : null);
      if (o) { o.updateWorldMatrix(true, false); return new THREE.Box3().setFromObject(o).getCenter(out); }
      console.warn(`[M11 fx] không tìm thấy điểm "${at}"`);
    }
    return out.set(0, 0, 0);
  };
  return point;
}

// Vật hiệu ứng: QA vật lý bỏ qua, M5 / M2 không tính vào chủ thể, không đổ bóng.
export function tagFx(obj) {
  obj.traverse((o) => {
    o.userData.qaIgnore = true; o.userData.camIgnore = true; o.userData.lookIgnore = true;
    if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; }
  });
  obj.userData.fx = true;
  return obj;
}

// Pha trộn cộng (thứ tự không quan trọng), GHI ALPHA để post của M2 coi điểm ảnh là "3D" (tone map thay vì cháy trắng
// trên phông alpha 0). Shader xuất vec4(rgb·a, a).
export function additive(mat) {
  Object.assign(mat, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
  return mat;
}
// Phủ (premultiplied): shader xuất vec4(rgb·a, a).
export function premulOver(mat) {
  Object.assign(mat, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  return mat;
}

// Bản sao chỉ ở lớp bloom (layer 10, KHÔNG ở lớp 0): ghi depth trong bloomRT để bloom của M2 kiểm che khuất được,
// trong khi bản hiện ở lớp 0 không ghi depth (không làm bẩn AO / DOF). Dùng chung uniform với bản gốc, riêng uGain.
export function bloomTwin(ctx, mesh, gain = 1) {
  const src = mesh.material, m = src.clone();
  if (src.uniforms) m.uniforms = { ...src.uniforms, uGain: { value: gain } };
  m.depthWrite = true; m.depthTest = true;
  const twin = mesh.isInstancedMesh ? new THREE.InstancedMesh(mesh.geometry, m, mesh.count) : new THREE.Mesh(mesh.geometry, m);
  if (mesh.isInstancedMesh) { twin.instanceMatrix = mesh.instanceMatrix; if (mesh.instanceColor) twin.instanceColor = mesh.instanceColor; }
  twin.name = (mesh.name || 'fx') + '_bloom';
  if (ctx.look?.markBloom) ctx.look.markBloom(twin); else twin.layers.enable(FX_BLOOM_LAYER);
  twin.layers.disable(0);
  twin.frustumCulled = false; twin.userData.qaIgnore = true; twin.userData.camIgnore = true; twin.userData.lookIgnore = true;
  mesh.add(twin);
  return twin;
}

// Giá trị theo thời gian: số · hàm (t) · khóa [[t, v], …] (nội suy đơn điệu, không vọt lố).
export function valueOf(spec, def = 1) {
  if (spec == null) return () => def;
  if (typeof spec === 'number') return () => spec;
  if (typeof spec === 'function') return spec;
  if (Array.isArray(spec) && Array.isArray(spec[0])) {
    if (spec.length === 1) return () => spec[0][1];
    const f = monotone(spec.map((k) => k[0]), spec.map((k) => k[1]));
    const a = spec[0][0], b = spec[spec.length - 1][0];
    return (t) => f(clamp(t, a, b));
  }
  return () => def;
}
// Như valueOf, thêm dạng chuỗi = tên khóa SỐ trong hàm neo (vd. { mag: 0.8 }) — để dữ liệu JSON bám một đại lượng của cảnh.
export function scalarOf(spec, anchorsFn, def = 1, ctx = null) {
  if (typeof spec === 'string') return (t) => { const a = (anchorsFn || ctx?.state?.__fxAnchors)?.(t, ctx); const v = a ? a[spec] : undefined; return typeof v === 'number' ? v : def; };
  return valueOf(spec, def);
}
export const range2 = (r, def) => (Array.isArray(r) ? r : r != null ? [r, r] : def);
export const pick = (h, r) => r[0] + (r[1] - r[0]) * h;

// Hệ trục vuông góc với n: [u, w]
export function basisOf(n) {
  const a = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(a, n).normalize();
  const w = new THREE.Vector3().crossVectors(n, u).normalize();
  return [u, w];
}
// Hướng trong nón quanh trục d (nửa góc cone, độ); flat 0..1 ép về mặt phẳng vuông góc flatAxis (vd. tia lửa bắn sát mặt)
export function coneDir(d, coneDeg, h1, h2, out = new THREE.Vector3(), flat = 0, flatAxis = null) {
  const [u, w] = basisOf(d), ca = Math.cos(coneDeg * Math.PI / 180);
  const z = 1 - h1 * (1 - ca), r = Math.sqrt(Math.max(0, 1 - z * z)), ph = h2 * Math.PI * 2;
  out.copy(d).multiplyScalar(z).addScaledVector(u, r * Math.cos(ph)).addScaledVector(w, r * Math.sin(ph));
  if (flat > 0 && flatAxis) { const k = out.dot(flatAxis); out.addScaledVector(flatAxis, -k * flat); }
  return out.normalize();
}

// ---------------------------------------------------------------- hình hạt
function jitterGeo(geo, seed, amt) {
  const p = geo.attributes.position, m = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    if (!m.has(key)) m.set(key, 1 + amt * (2 * H(seed, m.size, 3) - 1));
    const k = m.get(key);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * (0.75 + 0.25 * k), p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  return geo;
}
function rbcGeo() {               // đĩa lõm hai mặt (Evans–Fung), đường kính 2, dày ≈ 0,55 ở mép
  const pts = [], N = 22;
  for (let i = 0; i <= N; i++) {
    const r = Math.sin((i / N) * Math.PI / 2) * 0.999, x2 = r * r;
    const h = 0.5 * Math.sqrt(Math.max(0, 1 - x2)) * (0.21 + 2.0 * x2 - 1.12 * x2 * x2);
    pts.push(new THREE.Vector2(r, -Math.max(h, 0.002)));
  }
  for (let i = N; i >= 0; i--) { const p = pts[i]; pts.push(new THREE.Vector2(p.x, -p.y)); }
  const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(p.x, 1e-4), p.y)), 36);
  g.computeVertexNormals();
  return g;
}
function shapeGeo(shape, seed) {
  if (shape === 'rock') return jitterGeo(new THREE.IcosahedronGeometry(1, 0).toNonIndexed(), seed, 0.35);
  if (shape === 'dust') return jitterGeo(new THREE.SphereGeometry(1, 22, 16), seed, 0.22);   // có chỉ số → pháp tuyến mượt (cụm bụi mềm, không lộ mặt đa giác)
  if (shape === 'rbc') return rbcGeo();
  if (shape === 'bubble') return new THREE.SphereGeometry(1, 28, 18);
  return new THREE.SphereGeometry(1, 20, 14);
}
// Mép mờ theo fresnel (bụi mềm, bong bóng): sửa alpha cuối shader chuẩn
function fresnelAlpha(mat, mode) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      { float ndv = clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0., 1.);
        ${mode === 'bubble' ? 'gl_FragColor.a = clamp(mix(0.06, 0.85, pow(1. - ndv, 2.2)) * gl_FragColor.a * 2.0, 0., 1.);'
          : 'gl_FragColor.a *= smoothstep(0.08, 0.9, ndv) * smoothstep(0.08, 0.9, ndv);'} }`);
  };
  mat.customProgramCacheKey = () => 'm11fres' + mode;
  return mat;
}
function shapeMat(shape, color, o) {
  const c = colorOf(color, shape === 'rbc' ? COLOR.artery : shape === 'dust' ? '#D9CDB8' : shape === 'bubble' ? '#E8F7FF' : '#8E8A84');
  if (shape === 'rbc') return new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.25, sheen: 0.4, sheenColor: new THREE.Color('#FF8A80'), ...o.material });
  if (shape === 'dust') return fresnelAlpha(new THREE.MeshStandardMaterial({ color: c, roughness: 1, transparent: true, opacity: o.opacity ?? 0.42, depthWrite: false, ...o.material }), 'dust');
  if (shape === 'bubble') return fresnelAlpha(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.04, metalness: 0, clearcoat: 1, transparent: true, opacity: o.opacity ?? 0.5, depthWrite: false, iridescence: 0.6, iridescenceIOR: 1.3, ...o.material }), 'bubble');
  if (shape === 'rock') return new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: o.metal ?? 0.35, flatShading: true, ...o.material });
  return new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, ...o.material });
}

// Preset cấu hình (opts ghi đè được)
const PRESETS = {
  dust:   { mode: 'burst', shape: 'dust', count: 60, speed: [0.2, 0.7], cone: 80, drag: 3.2, life: [0.9, 1.7], size: [0.008, 0.02], grow: 1.2, buoy: 0.35, spin: [0.5, 2] },
  debris: { mode: 'burst', shape: 'rock', count: 40, speed: [0.6, 2.2], cone: 70, drag: 0.6, life: [0.9, 1.6], size: [0.003, 0.009], grow: 0, spin: [6, 16] },
  flow:   { mode: 'path', shape: 'rbc', count: 60, size: [0.009, 0.012], speed: 0.12, spin: [0.4, 1.4] },
  radial: { mode: 'radial', shape: 'sphere', count: 50, size: [0.006, 0.012], period: 1.6, radius: 0.3 },
  bubbles:{ mode: 'bubbles', shape: 'bubble', count: 40, size: [0.006, 0.018], height: 0.5, radius: 0.12, speed: 0.18 },
};

/**
 * createParticles(ctx, opts) → { object3D, update(t), dispose, mesh }
 * chung: preset ('dust'|'debris'|'flow'|'radial'|'bubbles') hoặc mode + shape, count, seed, size [a,b], color, material {…}
 * burst:   at, dir [x,y,z], cone (độ), flat, flatAxis, t0, emit (giây rải lúc phát), speed [a,b], drag (1/s), life [a,b],
 *          g (mặc định theo metersPerUnit), buoy (0..1 bù trọng lực — bụi), grow (nở theo τ), floorY (chạm sàn thì nằm lại), spin [a,b] (rad/s)
 * path:    points [[x,y,z]…] (đường tâm), radius (bán kính ống — hạt rải trong ống), speed (đv/s dọc đường), loop, t0, t1 (ẩn ngoài [t0,t1])
 * radial:  at, radius, period, attract (true = hút về tâm), cone/dir (mặc định cả cầu), t0, t1
 * bubbles: at (đáy), radius (vùng phát), height, speed, wobble, t0, t1
 */
export function createParticles(ctx, opts = {}) {
  const o = { ...(PRESETS[opts.preset] || {}), ...opts };
  const mode = o.mode || 'burst', shape = o.shape || 'sphere', N = Math.max(1, o.count ?? 40), seed = seedOf(o.seed ?? 1, 11);
  const point = makePoint(ctx, o.anchors);
  const geo = shapeGeo(shape, seed), mat = shapeMat(shape, o.color, o);
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.name = o.name || `fx_particles_${mode}`;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // biến thiên màu nhẹ theo hạt
  const base = mat.color.clone(), cc = new THREE.Color(), hsl = {};
  base.getHSL(hsl);
  for (let i = 0; i < N; i++) { cc.setHSL(hsl.h + (H(seed, i, 9) - 0.5) * 0.03, hsl.s * (0.85 + 0.3 * H(seed, i, 10)), clamp(hsl.l * (0.82 + 0.36 * H(seed, i, 11)), 0, 1)); mesh.setColorAt(i, cc); }
  mat.color.set('#ffffff');
  const group = new THREE.Group(); group.name = mesh.name + '_nhom'; group.add(mesh); tagFx(group);

  const size = range2(o.size, [0.01, 0.02]), g = gravityOf(ctx, o), spinR = range2(o.spin, [0.5, 2]);
  const t0 = o.t0 ?? 0, t1 = o.t1 ?? Infinity;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), A = new THREE.Vector3(), tmp = new THREE.Vector3();
  const axes = [], rot0 = [];
  for (let i = 0; i < N; i++) {
    axes.push(new THREE.Vector3(H(seed, i, 20) - 0.5, H(seed, i, 21) - 0.5, H(seed, i, 22) - 0.5).normalize());
    rot0.push(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(H(seed, i, 23) - 0.5, H(seed, i, 24) - 0.5, H(seed, i, 25) - 0.5).normalize(), H(seed, i, 26) * 6.283));
  }
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  let curve = null, frames = null, L = 1;
  if (mode === 'path') {
    const pts = (o.points || [[0, 0, 0], [1, 0, 0]]).map((p) => v3(p));
    curve = new THREE.CatmullRomCurve3(pts, !!o.closed, 'centripetal');
    L = curve.getLength();
    frames = curve.computeFrenetFrames(200, !!o.closed);
  }
  const dir0 = v3(o.dir, [0, 1, 0]).normalize(), flatAxis = o.flatAxis ? v3(o.flatAxis).normalize() : dir0;
  const origin = new THREE.Vector3();
  const update = (t) => {
    if (t < t0 - 1e-6 || t > t1 + (mode === 'burst' ? 10 : 0)) { mesh.visible = false; return; }
    mesh.visible = true;
    point(o.at ?? [0, 0, 0], mode === 'burst' ? t0 : t, origin);
    let any = false;
    for (let i = 0; i < N; i++) {
      const h = (k) => H(seed, i, k);
      const s0 = size[0] + (size[1] - size[0]) * h(1);
      let sc = s0, ang = 0;
      if (mode === 'burst') {
        const te = t0 + (o.emit ?? 0.05) * h(2), tau = t - te, life = pick(h(3), range2(o.life, [1, 1.5]));
        if (tau < 0 || tau > life) { mesh.setMatrixAt(i, ZERO); continue; }
        const v = coneDir(dir0, o.cone ?? 60, h(4), h(5), A, o.flat ?? 0, flatAxis).multiplyScalar(pick(h(6), range2(o.speed, [0.5, 1])));
        const k = (o.drag ?? 0) * (0.7 + 0.6 * h(7)), gg = tmp.copy(g).multiplyScalar(1 - (o.buoy ?? 0) * (0.6 + 0.8 * h(8)));
        let e1, e2;
        if (k > 1e-4) { const ek = Math.exp(-k * tau); e1 = (1 - ek) / k; e2 = (tau - e1) / k; } else { e1 = tau; e2 = 0.5 * tau * tau; }
        P.copy(origin).addScaledVector(v, e1).addScaledVector(gg, e2);
        const u = tau / life;
        sc = s0 * (1 + (o.grow ?? 0) * u) * smoothstep(0, 0.06, tau) * (shape === 'dust' ? (1 - u * u) : smoothstep(1, 0.8, u));
        if (o.floorY != null && P.y < o.floorY + sc * 0.6) P.y = o.floorY + sc * 0.6;
        ang = pick(h(12), spinR) * e1;
      } else if (mode === 'path') {
        const u = o.closed || o.loop !== false ? fract(h(2) + ((o.speed ?? 0.1) * (0.85 + 0.3 * h(3)) * t) / L) : clamp(h(2) + ((o.speed ?? 0.1) * t) / L);
        curve.getPointAt(u, P);
        const fi = u * 200, i0 = Math.min(199, Math.floor(fi)), fk = fi - i0;
        const nrm = tmp.copy(frames.normals[i0]).lerp(frames.normals[Math.min(200, i0 + 1)], fk).normalize();
        const bin = A.copy(frames.binormals[i0]).lerp(frames.binormals[Math.min(200, i0 + 1)], fk).normalize();
        const rr = (o.radius ?? 0.02) * Math.sqrt(h(4)) * 0.85, aa = h(5) * 6.283 + 0.6 * t * (h(6) - 0.5);
        P.addScaledVector(nrm, rr * Math.cos(aa)).addScaledVector(bin, rr * Math.sin(aa));
        if (!o.closed) sc *= smoothstep(0, 0.04, u) * smoothstep(1, 0.96, u);
        ang = pick(h(12), spinR) * t;
      } else if (mode === 'radial') {
        const per = (o.period ?? 1.5) * (0.8 + 0.4 * h(3)), u = fract(h(2) + (t - t0) / per);
        const d = o.dir ? coneDir(dir0, o.cone ?? 180, h(4), h(5), A) : A.set(h(4) - 0.5, h(5) - 0.5, h(6) - 0.5).normalize();
        const r = (o.radius ?? 0.3) * (o.attract ? 1 - u : u) * (0.7 + 0.3 * h(7));
        P.copy(origin).addScaledVector(d, r);
        sc *= Math.sin(Math.PI * u) ** 0.7 * smoothstep(t0, t0 + 0.3, t) * (Number.isFinite(t1) ? smoothstep(t1, t1 - 0.3, t) : 1);
        ang = pick(h(12), spinR) * t;
      } else {   // bubbles
        const sp = (o.speed ?? 0.2) * (0.7 + 0.6 * h(3)), Hh = o.height ?? 0.5, u = fract(h(2) + ((t - t0) * sp) / Hh);
        const rr = (o.radius ?? 0.1) * Math.sqrt(h(4)), aa = h(5) * 6.283, wob = (o.wobble ?? 0.012) * (0.5 + h(6));
        P.copy(origin).add(tmp.set(rr * Math.cos(aa) + wob * Math.sin(9 * t * (0.7 + 0.6 * h(7)) + 6 * h(8)), Hh * u, rr * Math.sin(aa) + wob * Math.cos(7 * t * (0.7 + 0.6 * h(9)))));
        sc *= (0.8 + 0.4 * u) * smoothstep(0, 0.06, u) * smoothstep(1, 0.95, u) * smoothstep(t0, t0 + 0.25, t) * (Number.isFinite(t1) ? smoothstep(t1, t1 - 0.25, t) : 1);
      }
      if (sc <= 1e-6) { mesh.setMatrixAt(i, ZERO); continue; }
      any = true;
      Q.setFromAxisAngle(axes[i], ang).multiply(rot0[i]);
      const flat = shape === 'rock' ? 0.55 + 0.45 * H(seed, i, 13) : 1;
      S.set(sc, sc * flat, sc * (shape === 'rock' ? 0.7 + 0.5 * H(seed, i, 14) : 1));
      M.compose(P, Q, S); mesh.setMatrixAt(i, M);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = any;
  };
  return { type: 'particles', object3D: group, mesh, update, dispose() { geo.dispose(); mat.dispose(); mesh.dispose(); } };
}

export default createParticles;
