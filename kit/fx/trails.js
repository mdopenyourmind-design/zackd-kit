// trails.js — M11: vệt chuyển động cho vật bay nhanh. Dải băng hướng về máy dọc quỹ đạo GIẢI TÍCH p(τ) do cảnh cung cấp
// (hàm, hoặc tên điểm neo — neo phải là hàm giải tích của t), lấy mẫu τ ∈ [t − length, t]. Bề rộng thuôn về đuôi,
// mờ dần theo tuổi + mặt cắt Gauss (mép mềm, không cạnh cứng), tự tắt khi vật chậm (vệt co lại tự nhiên).
import * as THREE from 'three';
import { colorOf, makePoint, tagFx, additive, premulOver, bloomTwin } from './particles.js';
import { smoothstep, clamp } from '../core/util.js';

const VS = /* glsl */`
  attribute float aS; attribute float aV; attribute float aA; varying float vS; varying float vV; varying float vA;
  void main(){ vS = aS; vV = aV; vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const FS = /* glsl */`
  uniform vec3 uColor, uHead; uniform float uI, uGain, uAlpha; varying float vS; varying float vV; varying float vA;
  void main(){
    float prof = exp(-vV * vV * 3.2) * (1. - smoothstep(0.85, 1., abs(vV)));
    float age = pow(1. - vS, 1.7);
    vec3 col = mix(uColor, uHead, pow(1. - vS, 4.)) * uI;
    float a = clamp(prof * age * vA, 0., 1.) * uAlpha;
    gl_FragColor = vec4(col * a * uGain, a);
  }`;

/**
 * createTrail(ctx, opts) → { object3D, update(t), dispose }
 * opts: path (hàm (t) → [x,y,z] | Vector3, hoặc tên neo), length (giây vệt, 0,14), samples (48), width (bề rộng ở đầu, đv; 0,03),
 *       taper (1,2 — mũ thuôn), color ('#EAF8FF'), head (màu đầu), intensity (1), alpha (0,6), blend ('over' | 'add'),
 *       minSpeed / fullSpeed (đv/s: dưới min vệt tắt; 0,2·/1·width/length), t0, t1, bloom (0 = tắt), headGap (giây: chừa đầu vệt sau vật, 0)
 */
export function createTrail(ctx, opts = {}) {
  const o = opts, point = makePoint(ctx, o.anchors), K = Math.max(4, o.samples ?? 48);
  const len = o.length ?? 0.14, width = o.width ?? 0.03, t0 = o.t0 ?? -Infinity, t1 = o.t1 ?? Infinity;
  const geo = new THREE.BufferGeometry(), nv = K * 2;
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(nv), 1).setUsage(THREE.DynamicDrawUsage));
  const aS = new Float32Array(nv), aV = new Float32Array(nv);
  for (let k = 0; k < K; k++) { aS[2 * k] = aS[2 * k + 1] = k / (K - 1); aV[2 * k] = -1; aV[2 * k + 1] = 1; }
  geo.setAttribute('aS', new THREE.BufferAttribute(aS, 1)); geo.setAttribute('aV', new THREE.BufferAttribute(aV, 1));
  const idx = []; for (let k = 0; k < K - 1; k++) { const a = 2 * k; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  geo.setIndex(idx);
  const blendFn = o.blend === 'add' ? additive : premulOver;
  const col = colorOf(o.color ?? '#EAF8FF');
  const mat = blendFn(new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide,
    uniforms: { uColor: { value: col }, uHead: { value: o.head ? colorOf(o.head) : col.clone() }, uI: { value: o.intensity ?? 1 }, uGain: { value: 1 }, uAlpha: { value: o.alpha ?? 0.6 } } }));
  const mesh = new THREE.Mesh(geo, mat); mesh.name = o.name || 'fx_trail';
  const group = new THREE.Group(); group.name = mesh.name + '_nhom'; group.add(mesh);
  if ((o.bloom ?? 0) > 0) bloomTwin(ctx, mesh, o.bloom);
  tagFx(group);
  const pts = Array.from({ length: K }, () => new THREE.Vector3());
  const tg = new THREE.Vector3(), vw = new THREE.Vector3(), sd = new THREE.Vector3(), cam = new THREE.Vector3();
  const vMin = o.minSpeed ?? (0.2 * width) / len, vFull = o.fullSpeed ?? width / len;
  const update = (t) => {
    if (t < t0 || t > t1 + len) { mesh.visible = false; return; }
    const hg = o.headGap ?? 0;
    for (let k = 0; k < K; k++) point(o.path, Math.max(t0, t - hg - (len * k) / (K - 1)), pts[k]);
    // tốc độ đầu vệt (sai phân trên chính hàm quỹ đạo → thuần theo t)
    const sp = pts[0].distanceTo(pts[Math.min(K - 1, 2)]) / Math.max(1e-6, Math.min(len * 2 / (K - 1), Math.max(1e-6, t - hg - t0)));
    const live = smoothstep(vMin, vFull, sp) * (Number.isFinite(t1) ? 1 - smoothstep(t1, t1 + len, t) : 1);
    if (live <= 0.002) { mesh.visible = false; return; }
    mesh.visible = true;
    ctx.camera.getWorldPosition(cam);
    const pa = geo.attributes.position.array, aa = geo.attributes.aA.array;
    for (let k = 0; k < K; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(K - 1, k + 1)];
      tg.subVectors(a, b); if (tg.lengthSq() < 1e-14) tg.set(0, 1, 0); tg.normalize();
      vw.subVectors(cam, pts[k]).normalize();
      sd.crossVectors(tg, vw); if (sd.lengthSq() < 1e-12) sd.set(1, 0, 0); sd.normalize();
      const s = k / (K - 1), w = width * Math.pow(1 - s, o.taper ?? 1.2) * (0.25 + 0.75 * smoothstep(0, 0.12, s) + 0.0) ;
      const p = pts[k];
      pa.set([p.x - sd.x * w, p.y - sd.y * w, p.z - sd.z * w, p.x + sd.x * w, p.y + sd.y * w, p.z + sd.z * w], k * 6);
      const fadeIn = clamp((t - hg - t0 - (len * k) / (K - 1)) / 0.02 + 1, 0, 1);
      aa[2 * k] = aa[2 * k + 1] = live * fadeIn;
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.aA.needsUpdate = true;
  };
  return { type: 'trail', object3D: group, update, dispose() { geo.dispose(); mat.dispose(); mesh.children.forEach((c) => c.material.dispose()); } };
}

export default createTrail;
