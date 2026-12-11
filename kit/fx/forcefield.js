// forcefield.js — M11: vòng sóng lực (forceRing / shockwave) lan trên MẶT PHẲNG hoặc MẶT CẦU từ điểm va chạm.
// Mỗi vòng = (1) viền sáng mảnh: dải băng bám mặt, mặt cắt ngang Gauss (lõi mảnh + quầng mềm), phát sáng HDR + bloom;
//            (2) thấu kính khúc xạ: dải gồ nhẹ dùng MeshPhysicalMaterial transmission (khúc xạ ảnh thật phía sau,
//                bề dày về 0 ở hai mép nên không lộ đường nối) → méo khúc xạ nhẹ của "sóng" trên bề mặt.
// Bán kính r(u) = R·(1 − (1 − u)^2,2), u = τ / T, T = 2,2·R / speed (tốc độ đầu đúng bằng speed), tắt dần (1 − u)^1,4.
// Hình học dải tính lại MỖI KHUNG trên CPU từ t (thuần, không trạng thái). Mặt cầu: khoảng cách trắc địa trên cầu.
import * as THREE from 'three';
import { seedOf, H, colorOf, makePoint, tagFx, additive, premulOver, bloomTwin, basisOf, v3 } from './particles.js';
import { smoothstep } from '../core/util.js';

const NA = 192;                      // số đoạn quanh vòng

const RIM_VS = /* glsl */`
  attribute float aV; attribute float aFade; varying float vV; varying float vFade;
  void main(){ vV = aV; vFade = aFade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const RIM_FS = /* glsl */`
  uniform vec3 uColor, uCore; uniform float uI, uGain, uAlpha, uSharp;
  varying float vV; varying float vFade;
  void main(){
    float v = vV;
    float thin = exp(-v * v * uSharp), halo = exp(-v * v * 3.2) * (1. - smoothstep(0.8, 1., abs(v)));
    vec3 col = mix(uColor, uCore, thin * 0.55) * (thin * 1.0 + halo * 0.22) * uI * vFade;
    float a = clamp((thin * 0.9 + halo * 0.3) * vFade, 0., 1.) * uAlpha;
    gl_FragColor = vec4(col * uGain, a);
  }`;

function bandGeometry(NB) {
  const g = new THREE.BufferGeometry(), nv = (NA + 1) * NB;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aFade', new THREE.BufferAttribute(new Float32Array(nv), 1).setUsage(THREE.DynamicDrawUsage));
  const aV = new Float32Array(nv), uv = new Float32Array(nv * 2);
  for (let i = 0; i <= NA; i++) for (let j = 0; j < NB; j++) { const k = i * NB + j, v = -1 + (2 * j) / (NB - 1); aV[k] = v; uv[k * 2] = i / NA; uv[k * 2 + 1] = (v + 1) / 2; }
  g.setAttribute('aV', new THREE.BufferAttribute(aV, 1)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const idx = [];
  for (let i = 0; i < NA; i++) for (let j = 0; j < NB - 1; j++) { const a = i * NB + j, b = (i + 1) * NB + j; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  g.setIndex(idx);
  return g;
}

// bề dày thấu kính theo bề ngang dải: (1 − v²)², về 0 ở hai mép
let profileTex = null;
function lensProfile() {
  if (profileTex) return profileTex;
  const n = 64, d = new Uint8Array(n * 4);
  for (let j = 0; j < n; j++) { const v = -1 + (2 * j) / (n - 1), k = Math.round(255 * (1 - v * v) ** 2); d.set([k, k, k, 255], j * 4); }
  profileTex = new THREE.DataTexture(d, 1, n, THREE.RGBAFormat); profileTex.needsUpdate = true;
  profileTex.magFilter = profileTex.minFilter = THREE.LinearFilter;
  return profileTex;
}

/**
 * createForceRing(ctx, opts) → { object3D, update(t), dispose, radiusAt(t) }
 * opts: at (điểm va chạm), t0, speed (đv/s, mặc định 3·radius), radius (bán kính cuối R), rings (3), gap (0,085 s giữa các vòng),
 *       decay (0,62 biên độ vòng sau / vòng trước), width (bề rộng viền, 0,035·R), color ('force' = #FF4D4D), core (màu lõi),
 *       intensity (3,2), bloom (1,4; 0 = tắt), distort (0..1, 0,8 — méo khúc xạ; 0 = tắt thấu kính), lensWidth (4 × width),
 *       normal [x,y,z] (mặt phẳng; mặc định [0,1,0]) | sphere: { center, radius } (mặt cầu, `at` nằm trên cầu),
 *       bounds: { center, u, halfU, halfV, edge } (chỉ mặt phẳng: mờ dần ngoài hình chữ nhật — vd. mép tấm thép),
 *       follow: Object3D (nhóm vòng chép matrixWorld của vật mỗi khung — toạ độ at/sphere tính trong hệ của vật), seed, lift
 */
export function createForceRing(ctx, opts = {}) {
  const o = opts, seed = seedOf(o.seed ?? 1, 31), point = makePoint(ctx, o.anchors);
  const R = o.radius ?? 0.25, speed = o.speed ?? 3 * R, T = (2.2 * R) / speed, t0 = o.t0 ?? 0;
  const nR = Math.max(1, o.rings ?? 3), gap = o.gap ?? 0.11, decay = o.decay ?? 0.5;
  const width = o.width ?? 0.035 * R, lensW = o.lensWidth ?? 4 * width, distort = o.distort ?? 0.8, lift = o.lift ?? 0.004 * R;
  const sphere = o.sphere ? { c: v3(o.sphere.center), r: o.sphere.radius ?? 1 } : null;
  const N = v3(o.normal, [0, 1, 0]).normalize();
  const group = new THREE.Group(); group.name = o.name || 'fx_forceRing';
  if (o.follow) group.matrixAutoUpdate = false;
  const col = colorOf(o.color, 'force'), core = o.core ? colorOf(o.core) : col.clone().lerp(new THREE.Color('#FFE9E0'), 0.45);
  // nhiễu dọc vòng (cố định theo seed): vòng không đều tăm tắp
  const ph = [H(seed, 1) * 6.28, H(seed, 2) * 6.28, H(seed, 3) * 6.28];
  const along = new Float32Array(NA + 1);
  for (let i = 0; i <= NA; i++) { const a = (i / NA) * Math.PI * 2; along[i] = 0.78 + 0.12 * Math.sin(3 * a + ph[0]) + 0.07 * Math.sin(7 * a + ph[1]) + 0.05 * Math.sin(13 * a + ph[2]); }

  const rings = [];
  for (let k = 0; k < nR; k++) {
    const rimGeo = bandGeometry(7);
    // viền PHỦ (premultiplied) thay vì cộng: trên phông xanh, đỏ cộng xanh sẽ ra hồng tím — phủ giữ đúng #FF4D4D
    const rimMat = (o.blend === 'add' ? additive : premulOver)(new THREE.ShaderMaterial({ vertexShader: RIM_VS, fragmentShader: RIM_FS, side: THREE.DoubleSide,
      uniforms: { uColor: { value: col }, uCore: { value: core }, uI: { value: o.intensity ?? 3.2 }, uGain: { value: 1 }, uAlpha: { value: o.alpha ?? 0.9 }, uSharp: { value: o.sharp ?? 40 } } }));
    const rim = new THREE.Mesh(rimGeo, rimMat); rim.name = `${group.name}_rim${k}`; group.add(rim);
    if ((o.bloom ?? 1.4) > 0) bloomTwin(ctx, rim, o.bloom ?? 1.4);
    let lens = null;
    if (distort > 0) {
      const lensGeo = bandGeometry(9);
      const lensMat = new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', roughness: 0.05, metalness: 0, transmission: 1, ior: 1.33,
        thickness: lensW * 0.9 * distort, thicknessMap: lensProfile(), specularIntensity: 0.35, depthWrite: false, side: THREE.FrontSide });
      lens = new THREE.Mesh(lensGeo, lensMat); lens.name = `${group.name}_lens${k}`; lens.renderOrder = -1; group.add(lens);
    }
    rings.push({ rim, lens, k });
  }
  tagFx(group);

  const P = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(), n0 = new THREE.Vector3();
  const rd = new THREE.Vector3(), q = new THREE.Vector3(), nn = new THREE.Vector3(), tg = new THREE.Vector3();
  let bU = null, bW = null, bC = null;
  const setFrame = (t) => {
    if (o.follow) { o.follow.updateWorldMatrix(true, false); group.matrix.copy(o.follow.matrixWorld); group.matrixWorldNeedsUpdate = true; }
    point(o.at ?? [0, 0, 0], t, P);
    if (sphere) { n0.copy(P).sub(sphere.c).normalize(); const [bu, bw] = basisOf(n0); U.copy(bu); W.copy(bw); }
    else {
      n0.copy(N);
      if (o.bounds?.u) { U.copy(v3(o.bounds.u)); U.addScaledVector(N, -U.dot(N)).normalize(); W.crossVectors(N, U).normalize(); }
      else { const [bu, bw] = basisOf(N); U.copy(bu); W.copy(bw); }
      if (o.bounds) { bC = v3(o.bounds.center ?? P.toArray()); bU = U; bW = W; }
    }
  };
  // điểm trên mặt ở khoảng cách d (trắc địa) theo góc φ, nâng h theo pháp tuyến; trả pháp tuyến nghiêng theo độ dốc dh/dd
  const surf = (c, s, d, h, slope, out, nOut) => {
    rd.copy(U).multiplyScalar(c).addScaledVector(W, s);
    if (!sphere) {
      out.copy(P).addScaledVector(rd, d).addScaledVector(n0, h);
      nOut.copy(n0).addScaledVector(rd, -slope).normalize();
    } else {
      const th = d / sphere.r, ct = Math.cos(th), st = Math.sin(th);
      nn.copy(n0).multiplyScalar(ct).addScaledVector(rd, st);
      tg.copy(n0).multiplyScalar(-st).addScaledVector(rd, ct);
      out.copy(sphere.c).addScaledVector(nn, sphere.r + h);
      nOut.copy(nn).addScaledVector(tg, -slope).normalize();
    }
  };
  const boundFade = (pos) => {
    if (!bC) return 1;
    q.copy(pos).sub(bC); const e = o.bounds.edge ?? 0.06 * R;
    return smoothstep(o.bounds.halfU, o.bounds.halfU - e, Math.abs(q.dot(bU))) * smoothstep(o.bounds.halfV, o.bounds.halfV - e, Math.abs(q.dot(bW)));
  };
  const radiusAt = (t, k = 0) => { const u = (t - t0 - k * gap) / T; return u <= 0 ? 0 : u >= 1 ? R : R * (1 - (1 - u) ** 2.2); };
  const pos = new THREE.Vector3(), nrm = new THREE.Vector3();

  const fillBand = (mesh, NB, r, halfW, hAmp, fadeK) => {
    const pa = mesh.geometry.attributes.position.array, na = mesh.geometry.attributes.normal.array, fa = mesh.geometry.attributes.aFade.array;
    for (let i = 0; i <= NA; i++) {
      const a = (i / NA) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      for (let j = 0; j < NB; j++) {
        const v = -1 + (2 * j) / (NB - 1), d = Math.max(0, r + v * halfW);
        const w = 1 - v * v, h = lift + hAmp * w * w, slope = hAmp * 2 * w * (-2 * v) / halfW;   // dh/dd
        surf(c, s, d, h, slope, pos, nrm);
        const k = i * NB + j;
        pa[k * 3] = pos.x; pa[k * 3 + 1] = pos.y; pa[k * 3 + 2] = pos.z;
        na[k * 3] = nrm.x; na[k * 3 + 1] = nrm.y; na[k * 3 + 2] = nrm.z;
        fa[k] = fadeK * along[i] * boundFade(pos);
      }
    }
    const g = mesh.geometry; g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.attributes.aFade.needsUpdate = true;
  };

  const update = (t) => {
    let any = false;
    const live = t > t0 && t < t0 + (nR - 1) * gap + T;
    if (live) setFrame(t);
    for (const rg of rings) {
      const u = (t - t0 - rg.k * gap) / T;
      if (!live || u <= 0 || u >= 1) { rg.rim.visible = false; if (rg.lens) rg.lens.visible = false; continue; }
      const amp = decay ** rg.k * (1 - u) ** 1.4 * smoothstep(0, 0.05, u), r = radiusAt(t, rg.k);
      const hw = width * (0.7 + 0.6 * u);
      if (amp < 0.004) { rg.rim.visible = false; if (rg.lens) rg.lens.visible = false; continue; }
      any = true;
      rg.rim.visible = true;
      fillBand(rg.rim, 7, r, hw, 0, amp);
      if (rg.lens) {
        const la = amp * distort;
        rg.lens.visible = la > 0.03;
        if (rg.lens.visible) { fillBand(rg.lens, 9, r - 0.4 * hw, lensW * (0.6 + 0.5 * u), lensW * 0.22 * la, 1); }
      }
    }
    group.visible = any;
  };
  return {
    type: 'forceRing', object3D: group, update, radiusAt, params: { t0, T, R, end: t0 + (nR - 1) * gap + T },
    dispose() { for (const rg of rings) { rg.rim.geometry.dispose(); rg.rim.material.dispose(); rg.rim.children.forEach((c) => c.material.dispose()); if (rg.lens) { rg.lens.geometry.dispose(); rg.lens.material.dispose(); } } },
  };
}

export const createShockwave = (ctx, opts = {}) => createForceRing(ctx, { rings: 4, gap: 0.07, distort: 1, ...opts });
export default createForceRing;
