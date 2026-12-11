// xray.js — M11: hiệu ứng nhìn xuyên. Một mặt quét (mặt phẳng trượt dọc trục, hoặc mặt cầu nở từ một điểm) đi qua vật:
//   • phía ĐÃ quét: vỏ ngoài bị loại (discard trong shader của chính vật liệu vỏ + vật liệu bóng đổ tương ứng) và thay bằng
//     bản sao "kính X-quang": fresnel xanh #9FE6FF cộng sáng (mặt trước + mặt sau mờ), có thớ quét ngang rất nhẹ;
//   • đường quét: dải phát sáng ở giao tuyến mặt quét với vỏ (HDR + bloom) và một "tấm sáng" mỏng của mặt quét, mờ dần ra mép;
//   • lõi bên trong sáng lên (emissive của vật liệu lõi tăng theo phần đã quét).
// Dùng với vật bất kỳ: opts.shells = [mesh | tên], opts.cores = [mesh | tên]. Vật liệu vỏ được VÁ (onBeforeCompile nối tiếp
// bản vá có sẵn, vd. M6) — vỏ dùng chung vật liệu với vật khác thì vật đó cũng bị quét: hãy clone vật liệu trước.
import * as THREE from 'three';
import { colorOf, tagFx, additive, bloomTwin, v3, seedOf } from './particles.js';
import { clamp, smoothstep, getEase } from '../core/util.js';

const MASK_GLSL = /* glsl */`
  uniform vec4 uFxXr; uniform float uFxXrMode;       // plane: (n, s) giữ phần dot(n,p) > s ; sphere: (c, r) giữ phần |p−c| > r
  float fxXrDist(vec3 p){ return uFxXrMode < 0.5 ? dot(uFxXr.xyz, p) - uFxXr.w : length(p - uFxXr.xyz) - uFxXr.w; }`;

// vá vật liệu: thêm vFxW (toạ độ thế giới) + discard phía đã quét. Nối tiếp onBeforeCompile / cacheKey sẵn có.
function patchMaterial(mat, U) {
  if (mat.userData.__fxXray) return mat;
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    sh.uniforms.uFxXr = U.plane; sh.uniforms.uFxXrMode = U.mode;
    sh.vertexShader = 'varying vec3 vFxW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vFxW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vFxW;\n' + MASK_GLSL + '\n' + sh.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/, 'void main() {\n  if (fxXrDist(vFxW) < 0.0) discard;');
  };
  mat.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + '|m11xray'; };
  mat.userData.__fxXray = true;
  mat.needsUpdate = true;
  return mat;
}

const XR_VS = /* glsl */`
  varying vec3 vW; varying vec3 vN; varying vec3 vV;
  void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
    vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const XR_FS = /* glsl */`
  ${MASK_GLSL}
  uniform vec3 uColor, uLine; uniform float uBase, uRim, uLineW, uLineI, uGain, uAlpha, uScan, uOn;
  varying vec3 vW; varying vec3 vN; varying vec3 vV;
  void main(){
    float d = fxXrDist(vW);
    if (d > 0.0 || uOn < 0.5) discard;
    float ndv = abs(dot(normalize(vN), normalize(vV)));
    float fr = pow(1. - ndv, 2.6);
    float face = gl_FrontFacing ? 1.0 : 0.45;
    float band = exp(-(d * d) / (uLineW * uLineW));                     // dải sáng sát mặt quét
    float lines = 0.92 + 0.08 * sin(dot(vW, vec3(0., 1., 0.)) * uScan);   // thớ quét rất nhẹ
    vec3 col = uColor * (uBase + uRim * fr) * face * lines + uLine * band * uLineI;
    float a = clamp((uBase * 0.6 + fr * 0.8) * face + band * 0.9, 0., 1.) * uAlpha;
    gl_FragColor = vec4(col * uGain, a);
  }`;
const SHEET_FS = /* glsl */`
  uniform vec3 uLine; uniform float uI, uGain, uAlpha; varying vec2 vUv;
  void main(){ vec2 q = vUv * 2. - 1.; float r = length(q);
    float a = exp(-r * r * 6.0) * (1. - smoothstep(0.6, 1., r));
    gl_FragColor = vec4(uLine * a * uI * uGain, a * 0.35 * uAlpha); }`;

/**
 * createXray(ctx, opts) → { object3D, update(t), dispose, progressAt(t) }
 * opts: shells [mesh|tên], cores [mesh|tên], mode 'plane'|'sphere', t0, t1 (quét xong), ease ('inOutSine'),
 *   plane: axis ([0,-1,0] hướng quét), from / to (vị trí dọc trục; mặc định theo hộp bao vỏ ± lề)
 *   sphere: center ([x,y,z] | mặc định tâm hộp), from (0) / to (bán kính phủ hết hộp)
 *   back: { t0, t1 } (quét ngược trả lại vỏ, tùy chọn), color ('info' = #9FE6FF), lineColor ('#CFF6FF'), lineWidth (0,018·R),
 *   lineIntensity (3,2), base (0,08), rim (0,9), coreColor, coreGlow (1,1: emissiveIntensity khi đã quét), coreBloom (false),
 *   sheet (true: tấm sáng của mặt quét), bloom (1,3), cutShadow (false: phần đã quét vẫn đổ bóng)
 */
export function createXray(ctx, opts = {}) {
  const o = opts, find = (x) => (typeof x === 'string' ? ctx.scene.getObjectByName(x) || ctx.state[x] : x);
  const meshesOf = (list) => { const out = []; for (const x of list || []) find(x)?.traverse((m) => { if (m.isMesh) out.push(m); }); return out; };
  const shells = meshesOf(o.shells), cores = meshesOf(o.cores);
  const mode = o.mode === 'sphere' ? 1 : 0;
  const U = { plane: { value: new THREE.Vector4(0, 1, 0, -1e9) }, mode: { value: mode } };
  // hộp bao vỏ (lúc dựng) → tham số quét mặc định
  const box = new THREE.Box3(); for (const m of shells) { m.updateWorldMatrix(true, false); box.expandByObject(m); }
  const ctr = box.getCenter(new THREE.Vector3()), Rb = box.getSize(new THREE.Vector3()).length() / 2 || 1;
  const axis = v3(o.axis, [0, -1, 0]).normalize();
  // vị trí dọc trục (dot(axis, p)) của mặt quét: từ trước hộp tới sau hộp
  let from = o.from, to = o.to;
  if (mode === 0) {
    const ds = []; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) ds.push(axis.x * x + axis.y * y + axis.z * z);
    from ??= Math.min(...ds) - 0.04 * Rb; to ??= Math.max(...ds) + 0.04 * Rb;
  } else { from ??= 0; to ??= Rb * 1.15; }
  const center = v3(o.center, ctr.toArray());
  const t0 = o.t0 ?? 0.5, t1 = o.t1 ?? t0 + 1.6, ease = getEase(o.ease || 'inOutSine');

  // vỏ: vá vật liệu + vật liệu bóng đổ cùng discard
  const group = new THREE.Group(); group.name = o.name || 'fx_xray';
  const clones = [];
  const xrMat = additive(new THREE.ShaderMaterial({ vertexShader: XR_VS, fragmentShader: XR_FS, side: THREE.DoubleSide,
    uniforms: { uFxXr: U.plane, uFxXrMode: U.mode, uColor: { value: colorOf(o.color, 'info') }, uLine: { value: colorOf(o.lineColor ?? '#CFF6FF') },
      uBase: { value: o.base ?? 0.08 }, uRim: { value: o.rim ?? 0.9 }, uLineW: { value: o.lineWidth ?? 0.011 * Rb }, uLineI: { value: o.lineIntensity ?? 2.2 },
      uGain: { value: 1 }, uAlpha: { value: 1 }, uScan: { value: 2 * Math.PI / (0.012 * Rb) }, uOn: { value: 0 } } }));
  for (const m of shells) {
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    mats.forEach((mm) => patchMaterial(mm, U));
    if (m.castShadow && o.cutShadow) {   // mặc định vỏ VẪN đổ bóng (vật thật vẫn ở đó, chỉ nhìn xuyên)
      m.customDepthMaterial = patchMaterial(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), U);
      m.customDistanceMaterial = patchMaterial(new THREE.MeshDistanceMaterial(), U);
    }
    const c = new THREE.Mesh(m.geometry, xrMat); c.name = (m.name || 'vo') + '_xray'; c.matrixAutoUpdate = false;
    group.add(c); clones.push([m, c]);
    if ((o.bloom ?? 1.3) > 0) bloomTwin(ctx, c, o.bloom ?? 1.3);
  }
  // tấm sáng của mặt quét (chỉ mặt phẳng)
  let sheet = null;
  if (mode === 0 && o.sheet !== false) {
    const sm = additive(new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: SHEET_FS, side: THREE.DoubleSide, uniforms: { uLine: { value: colorOf(o.lineColor ?? '#CFF6FF') }, uI: { value: o.sheetIntensity ?? 0.4 }, uGain: { value: 1 }, uAlpha: { value: 1 } } }));
    sheet = new THREE.Mesh(new THREE.PlaneGeometry(2.6 * Rb, 2.6 * Rb), sm); sheet.name = group.name + '_tam';
    sheet.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
    group.add(sheet);
  }
  // lõi: emissive tăng theo phần đã quét
  const coreMats = [];
  for (const m of cores) for (const mm of Array.isArray(m.material) ? m.material : [m.material]) {
    if (!mm.emissive) continue;
    coreMats.push({ mm, e0: mm.emissive.clone(), i0: mm.emissiveIntensity ?? 1, col: colorOf(o.coreColor ?? '#' + mm.color.getHexString()) });
  }
  if (o.coreBloom) for (const m of cores) (ctx.look?.markBloom || ((x) => x.layers.enable(10)))(m);
  tagFx(group);
  for (const m of shells) m.userData.fxXray = true;

  const progressAt = (t) => {
    let p = ease(clamp((t - t0) / (t1 - t0)));
    if (o.back) p *= 1 - ease(clamp((t - o.back.t0) / (o.back.t1 - o.back.t0)));
    return p;
  };
  const update = (t) => {
    const p = progressAt(t), s = from + (to - from) * p, on = p > 0 && p < 1 ? 1 : p >= 1 ? 1 : 0;
    if (mode === 0) U.plane.value.set(axis.x, axis.y, axis.z, p <= 0 ? -1e9 : s);   // giữ phần dot(axis,p) > s (chưa quét)
    else U.plane.value.set(center.x, center.y, center.z, p <= 0 ? -1 : s);
    xrMat.uniforms.uOn.value = on;
    // dải sáng chỉ khi đang quét; khi đã quét xong (p = 1) giữ kính X-quang, tắt dải
    const sweeping = p > 0.001 && p < 0.999;
    xrMat.uniforms.uLineI.value = (o.lineIntensity ?? 2.2) * smoothstep(0, 0.04, p) * smoothstep(1, 0.96, p);
    for (const [m, c] of clones) { m.updateWorldMatrix(true, false); c.matrix.copy(m.matrixWorld); c.matrixWorldNeedsUpdate = true; c.visible = on > 0; }
    if (sheet) {
      sheet.visible = sweeping;
      if (sweeping) { const k = s - axis.dot(ctr); sheet.position.copy(ctr).addScaledVector(axis, k); sheet.material.uniforms.uAlpha.value = smoothstep(0, 0.08, p) * smoothstep(1, 0.92, p); }
    }
    const glow = smoothstep(0.15, 0.85, p);
    for (const c of coreMats) {
      c.mm.emissive.copy(c.e0).lerp(c.col, glow);
      c.mm.emissiveIntensity = c.i0 + ((o.coreGlow ?? 1.1) - c.i0) * glow;
    }
    group.visible = on > 0;
  };
  return { type: 'xray', object3D: group, update, progressAt, params: { from, to, t0, t1, center, axis },
    dispose() { xrMat.dispose(); sheet?.geometry.dispose(); sheet?.material.dispose(); clones.forEach(([, c]) => c.children.forEach((k) => k.material.dispose())); } };
}

export default createXray;
