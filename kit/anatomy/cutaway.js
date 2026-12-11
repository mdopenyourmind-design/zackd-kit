// cutaway.js — M9: mặt cắt có NẮP cho vật bất kỳ, mặt phẳng cắt động theo t.
// Lõi M1 tắt stencil (renderer stencil:false, depth Float không stencil) nên dùng "stencil giả" bằng một render target riêng:
//   1. Mọi mesh của các phần (parts) bị cắt bằng THREE.Plane (clippingPlanes của vật liệu, clipShadows = true).
//   2. Mỗi khung (hooks.onAfterUpdate, sau khi camera đã chốt) vẽ PROXY của các phần vào maskRT (RW×RH, cùng lưới điểm ảnh với
//      sceneRT): mỗi phần ghi id; mặt SAU ghi g = 1, mặt trước g = 0 (vẽ 2 lượt FrontSide/BackSide); depth test → mặt gần nhất sau mặt cắt thắng.
//      Mặt sau được kéo gần (polygonOffset) để thắng mặt trước trùng chỗ của lớp kề (ranh chung giữa hai lớp).
//   3. Nắp = tấm phẳng nằm đúng trên mặt cắt, vật liệu = bản sao vật liệu của phần (cùng uniform → cùng hoạt ảnh),
//      chỉ giữ điểm ảnh mà maskRT nói "mặt gần nhất sau mặt cắt là mặt SAU của phần id" (= điểm ảnh nằm trong khối kín đó).
// Nắp ghi depth đúng mặt phẳng → AO / DOF / vật nằm sau mặt cắt đều đúng. Vật nằm trong (mạch, tiểu thùy) bị nắp che đúng.
// Yêu cầu: mỗi phần là khối KÍN (skinBlock dựng vỏ kín từng lớp). Phần không kín → nắp có lỗ ở chỗ hở.
import * as THREE from 'three';
import { softMaterial } from '../materials/soft.js';
import { smoothstep } from '../core/util.js';

const MASK_VS = /* glsl */`
#include <common>
#include <morphtarget_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <project_vertex>
  #include <clipping_planes_vertex>
}`;
const MASK_FS = /* glsl */`
uniform float uId;
uniform float uBack;      // three vẽ BackSide bằng cách lật frontFace → gl_FrontFacing luôn true, nên đánh dấu bằng uniform
#include <clipping_planes_pars_fragment>
void main() {
  #include <clipping_planes_fragment>
  gl_FragColor = vec4(uId / 255.0, uBack, 0.0, 1.0);
}`;

/** Bản sao vật liệu cho nắp: vật liệu M7 dựng lại từ softCfg và DÙNG CHUNG uniform; vật liệu khác clone(). Vá phép thử mặt nạ. */
export function makeCapMaterial(ctx, base, U) {
  let m;
  if (base.userData?.softCfg) {
    m = softMaterial(base.userData.softCfg);
    m.userData.softU = base.userData.softU;             // chung uniform: uTime, uMask… theo vật liệu gốc
    m.userData.softKind = base.userData.softKind;
    if (base.userData.envBoost) ctx.look?.useEnv?.(m, base.userData.envBoost);
  } else m = base.clone();
  m.name = (base.name || 'mat') + ':cap';
  m.clippingPlanes = null;
  const ob = m.onBeforeCompile, ok = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (ob) ob.call(this, sh, r);
    sh.uniforms.tCutMask = U.tCutMask; sh.uniforms.uCutId = U.uCutId;
    sh.fragmentShader = 'uniform sampler2D tCutMask;\nuniform float uCutId;\n' + sh.fragmentShader.replace('void main() {', `void main() {
  { vec4 cm = texelFetch(tCutMask, ivec2(gl_FragCoord.xy), 0); if (abs(cm.r * 255.0 - uCutId) > 0.5 || cm.g < 0.5) discard; }`);
  };
  m.customProgramCacheKey = () => (ok ? ok.call(m) : '') + '|cut';
  m.needsUpdate = true;
  return m;
}

/**
 * cutaway(ctx, opts) → { planeObj (THREE.Plane), caps, update(t), physics, dispose }
 * opts:
 *   parts: [{ name, object (Object3D | mảng), cap: material | null (null = dùng vật liệu mesh đầu tiên) }]   — khối kín, có nắp
 *   clip:  [Object3D]   — chỉ bị cắt, không nắp (vật nằm trong phần có nắp: tiểu thùy, nang lông…)
 *   plane: { normal:[x,y,z] (chỉ vào phía GIỮ LẠI), from:[x,y,z], to:[x,y,z], t0, t1, ease:'smooth'|'linear' } | (t) => { normal, point }
 *   size:  cạnh tấm nắp (mặc định 6), center: [x,y,z] điểm neo tâm nắp (chiếu lên mặt cắt)
 */
export function cutaway(ctx, o = {}) {
  const { renderer, format } = ctx;
  renderer.localClippingEnabled = true;
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  const RW = format.RW || format.W, RH = format.RH || format.H;
  const maskRT = new THREE.WebGLRenderTarget(RW, RH, { type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true, samples: 0 });
  const U = { tCutMask: { value: maskRT.texture }, uCutId: { value: 0 } };
  const maskScene = new THREE.Scene(); maskScene.matrixWorldAutoUpdate = false;
  const caps = [], proxies = [], physics = [];
  const clipMat = (m) => { for (const x of [].concat(m)) { if (!x) continue; x.clippingPlanes = [plane]; x.clipShadows = true; x.needsUpdate = true; } };
  const meshesOf = (obj) => { const out = []; for (const ob of [].concat(obj)) ob?.traverse?.((c) => { if (c.isMesh) out.push(c); }); return out; };
  const capGeo = (() => {
    const g = new THREE.PlaneGeometry(1, 1, 1, 1);
    g.setAttribute('aSoft', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    return g;
  })();
  const size = o.size ?? 6;
  (o.parts || []).forEach((p, i) => {
    const id = i + 1, ms = meshesOf(p.object);
    if (!ms.length) return;
    for (const m of ms) clipMat(m.material);
    const capU = { tCutMask: U.tCutMask, uCutId: { value: id } };
    const cm = makeCapMaterial(ctx, p.cap || ms[0].material, capU);
    const cap = new THREE.Mesh(capGeo, cm);
    cap.name = `${p.name || 'part' + id}_cap`; cap.castShadow = false; cap.receiveShadow = true; cap.frustumCulled = false;
    cap.scale.set(size, size, 1); cap.userData.lookIgnore = true; cap.userData.camIgnore = true;
    ctx.scene.add(cap); caps.push(cap);
    physics.push({ name: cap.name, object: cap, role: 'ghost' });
    for (const m of ms) {
      for (const back of [false, true]) {
        const mat = new THREE.ShaderMaterial({ vertexShader: MASK_VS, fragmentShader: MASK_FS, uniforms: { uId: { value: id }, uBack: { value: back ? 1 : 0 } }, side: back ? THREE.BackSide : THREE.FrontSide, clipping: true,
          polygonOffset: back, polygonOffsetFactor: back ? -1 : 0, polygonOffsetUnits: back ? -4 : 0 });
        mat.clippingPlanes = [plane];
        const px = new THREE.Mesh(m.geometry, mat);
        px.matrixAutoUpdate = false; px.frustumCulled = false;
        if (m.morphTargetInfluences) { px.morphTargetInfluences = m.morphTargetInfluences; px.morphTargetDictionary = m.morphTargetDictionary; }
        maskScene.add(px); proxies.push([px, m]);
      }
    }
  });
  for (const ob of o.clip || []) for (const m of meshesOf(ob)) clipMat(m.material);

  const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), N = new THREE.Vector3(), pt = new THREE.Vector3(), cen = new THREE.Vector3(...(o.center || [0, 0, 0]));
  const evalPlane = (t) => {
    const s = o.plane || {};
    if (typeof s === 'function') { const r = s(t); N.fromArray(r.normal).normalize(); pt.fromArray(r.point); return; }
    N.fromArray(s.normal || [0, 0, -1]).normalize();
    P0.fromArray(s.from || [0, 0, 0]); P1.fromArray(s.to || s.from || [0, 0, 0]);
    const k = s.t1 > s.t0 ? (s.ease === 'linear' ? Math.min(1, Math.max(0, (t - s.t0) / (s.t1 - s.t0))) : smoothstep(s.t0, s.t1, t)) : 0;
    pt.copy(P0).lerp(P1, k);
  };
  const q = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1), negN = new THREE.Vector3();
  const update = (t) => {
    evalPlane(t);
    plane.setFromNormalAndCoplanarPoint(N, pt);
    negN.copy(N).negate();                                  // nắp nhìn về phía bị cắt bỏ
    q.setFromUnitVectors(zAxis, negN);
    const c = plane.projectPoint(cen, new THREE.Vector3());
    for (const cap of caps) { cap.position.copy(c); cap.quaternion.copy(q); }
  };
  const tmpC = new THREE.Color();
  const pass = (c) => {
    if (c !== ctx) return;
    for (const [px, m] of proxies) {
      m.updateWorldMatrix(true, false);
      px.matrixWorld.copy(m.matrixWorld);
      let vis = m.visible, p = m.parent; while (vis && p) { vis = p.visible; p = p.parent; }
      px.visible = vis;
    }
    const prev = renderer.getRenderTarget(); renderer.getClearColor(tmpC); const ca = renderer.getClearAlpha();
    renderer.setRenderTarget(maskRT); renderer.setClearColor(0x000000, 0); renderer.clear(true, true, false);
    renderer.render(maskScene, ctx.camera);
    renderer.setRenderTarget(prev); renderer.setClearColor(tmpC, ca);
  };
  ctx.hooks.onAfterUpdate(pass);
  update(0);
  return {
    plane, caps, update, physics, maskRT,
    dispose() {
      const arr = ctx.hooks.after; if (Array.isArray(arr)) { const i = arr.indexOf(pass); if (i >= 0) arr.splice(i, 1); }
      maskRT.dispose(); for (const [px] of proxies) px.material.dispose(); for (const c of caps) c.material.dispose(); capGeo.dispose();
    },
  };
}
