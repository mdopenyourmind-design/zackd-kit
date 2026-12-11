// thumb_b — Phương án B „Sinkt!": mặt cắt chia đôi đúng mặt nước. Trên: trời sáng, dải mặt biển, tàu cá trắng/xanh nhỏ.
// Dưới (mặt cắt nhìn qua mặt trước khối nước z = 0): nước ngọc → hải quân theo độ sâu, tia nắng xuyên, cột mẩu móng đang chìm
// thưa dần, núi keratin trắng mọc từ đáy cát với đỉnh gần chạm tàu. Vạch mặt nước + mũi tên đỏ cam vẽ 2D trong compose.js.
// Cảnh TĨNH, tự dựng (không dùng env của kit vì env thay mọi thứ dưới mực nước bằng mặt biển). Dùng lại moundGeometry /
// chipTexture / chipGeometry / sandFloor / gradientDome / fishingCutter của phim. Đơn vị mét. Toạ độ spec theo 1080×1920:
// mặt nước y ≈ 760, tàu (540, 730), núi đáy tâm x 540 đỉnh y ≈ 900 đáy y ≈ 1600, cột mẩu x 300–780 / y 800–1300.
import * as THREE from 'three';
import { moundGeometry, chipTexture, fishingCutter, chipMaterial, sandFloor, gradientDome } from '../common.js';
import { placeCamera, screenRay, pxPerUnit, chipsOnHeightfield, chipGeometry, H } from './thumb_common.js';

export const id = 'thumb_b';
export const duration = 1;

const D = 120, PITCH = 4.3 * Math.PI / 180, FOV = 30, EDGE_Y = 760;
// chiều cao máy để mép trước mặt nước (0,0,0) rơi đúng y = 760
const camH = () => { const f = (1920 / 2) / Math.tan(FOV * Math.PI / 360); const a = Math.atan((EDGE_Y - 960) / f); return D * Math.tan(PITCH + a); };
const CAM = () => ({ pos: [0, camH(), D], yaw: 0, pitch: -PITCH, fov: FOV, near: 0.5, far: 8000 });

export const config = {
  look: { preset: 'studio_soft', exposure: 1.0, backdrop: false, subject: { center: [0, -18, -16], radius: 26 },
    key: { dirCam: [-0.62, 0.74, 0.26], intensity: 5.2, angle: 4 }, rim: { intensity: 2.6, dirCam: [0.15, 0.9, -0.4], color: '#E9FBFF' },
    hemi: { sky: '#CFEFFF', ground: '#1F5578', intensity: 0.6 } },
  post: { ao: { intensity: 0.8 }, grain: 0.006, vignette: 0.08, grade: { saturation: 1.08, sCurve: 0.2 } },
  camera: null,
  physics: () => ({ metersPerUnit: 1, objects: [] }),
};

// điểm trên mặt phẳng z = const nhìn thấy tại (x, y)
function screenToPlaneZ(cam, x, y, z) { const { o, d } = screenRay(cam, x, y); return o.addScaledVector(d, (z - o.z) / d.z); }

// màu nước theo điểm vào mặt cắt (cross-section): ngọc ở sát mặt nước → hải quân ở sâu; sương theo quãng đường sau mặt cắt
const WATER = { top: '#1FA3B8', mid: '#13628A', deep: '#0B2A4A', depth: 34, k: 0.022 };
function underwater(mat, o = {}) {
  const k = o.k ?? WATER.k;
  const u = { uTop: { value: new THREE.Color(WATER.top) }, uMid: { value: new THREE.Color(WATER.mid) }, uDeep: { value: new THREE.Color(WATER.deep) }, uDepth: { value: WATER.depth }, uK: { value: k }, uMin: { value: o.min ?? 0 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vWpU;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWpU = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vWpU; uniform vec3 uTop, uMid, uDeep; uniform float uDepth, uK, uMin;\n' + sh.fragmentShader.replace('#include <fog_fragment>', `#include <fog_fragment>
      { vec3 rd = vWpU - cameraPosition; float t0 = clamp((0.0 - cameraPosition.z) / rd.z, 0.0, 1.0); vec3 ent = cameraPosition + rd * t0;
        float dd = clamp(-ent.y / uDepth, 0.0, 1.0);
        vec3 wc = dd < 0.45 ? mix(uTop, uMid, dd / 0.45) : mix(uMid, uDeep, (dd - 0.45) / 0.55);
        float L = length(vWpU - ent); float f = max(uMin, 1.0 - exp(-L * uK - max(0.0, -vWpU.y) * uK * 0.35)) * smoothstep(0.04, -0.04, vWpU.y);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, wc, f); }`);
  };
  mat.customProgramCacheKey = () => 'thumb_underwater_' + k + '_' + (o.min ?? 0);
  return mat;
}

export async function setup(ctx) {
  const s = ctx.state, cam = ctx.camera;
  placeCamera(cam, CAM());
  // --- trời (nửa trên bầu gradient) + dải mặt biển từ mép cắt tới chân trời
  ctx.scene.add(gradientDome({ top: '#2C78BE', mid: '#BFE2F5', bottom: '#BFE2F5', sun: [-0.5, 0.75, 0.3], sunK: 0.3, radius: 5000 }));
  const seaM = new THREE.ShaderMaterial({ fog: false,
    uniforms: { uNear: { value: new THREE.Color('#1D6F96') }, uFar: { value: new THREE.Color('#9FCFE6') }, uCam: { value: new THREE.Vector3() } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uNear, uFar; varying vec3 vW;
      void main(){ float d = length(vW - cameraPosition); float k = 1.0 - exp(-d / 900.0);
        float g = 0.5 + 0.5 * sin(vW.x * 0.9 + sin(vW.z * 0.35) * 2.0) * sin(vW.z * 0.6);
        vec3 c = mix(uNear, uFar, pow(k, 0.8)) * (0.94 + 0.1 * g * (1.0 - k));
        gl_FragColor = vec4(c, 1.0);
      }` });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 6000).rotateX(-Math.PI / 2).translate(0, 0, -3000), seaM);
  sea.name = 'meer_oben'; sea.userData.qaIgnore = sea.userData.lookIgnore = true; ctx.scene.add(sea);
  // --- đáy cát (gần: gợn thủ tục; xa: phẳng) — mọi vật dưới nước nhuộm màu nước theo mặt cắt
  const FLOOR = -28.5;
  const sandN = sandFloor({ size: 260, seg: 260, amp: 0.25, color: '#A89068', color2: '#8A7552', seed: 9 });
  sandN.position.set(0, FLOOR, -130); underwater(sandN.material, { k: 0.03 }); ctx.scene.add(sandN);
  const sandF = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), underwater(new THREE.MeshStandardMaterial({ color: '#A8936B', roughness: 1 })));
  sandF.position.set(0, FLOOR - 0.3, -4600); ctx.scene.add(sandF);
  // mặt cắt lớp trầm tích dưới đáy (mặt trước z = 0, dưới đáy cát): dải cát ẩm + lớp tối hơn
  const sedC = document.createElement('canvas'); sedC.width = 8; sedC.height = 256; const sg = sedC.getContext('2d');
  const lg = sg.createLinearGradient(0, 0, 0, 256); lg.addColorStop(0, '#B79F74'); lg.addColorStop(0.18, '#9C8560'); lg.addColorStop(0.2, '#7E6A4C'); lg.addColorStop(0.55, '#6A5940'); lg.addColorStop(0.57, '#55472F'); lg.addColorStop(1, '#3E3424');
  sg.fillStyle = lg; sg.fillRect(0, 0, 8, 256);
  const sed = new THREE.Mesh(new THREE.PlaneGeometry(600, 16), new THREE.MeshStandardMaterial({ map: ctx.canvasTexture(sedC), roughness: 1, emissive: '#2A2218', emissiveIntensity: 0.4 }));
  sed.position.set(0, FLOOR - 8 + 0.12, 0.01); sed.name = 'sediment'; sed.userData.qaIgnore = true; ctx.scene.add(sed);
  // --- núi keratin đáy biển: tam giác tâm x 540, đáy y ≈ 1600, đỉnh y ≈ 900
  const zM = -18;
  const base = screenToPlaneZ(cam, 540, 1600, zM), peak = screenToPlaneZ(cam, 540, 900, zM);
  const hM = peak.y - FLOOR;
  const rm = underwater(new THREE.MeshPhysicalMaterial({ map: chipTexture(ctx, { base: '#D3C5AB', r0: 16, r1: 14, count: 2600, repeat: [9, 9] }), color: '#F7F0E2', roughness: 0.5, clearcoat: 0.3 }), { k: 0.012 });
  const berg = new THREE.Mesh(moundGeometry({ radius: 11.5, height: hM / 1.18, seed: 61, peak: 0.18, sharp: 1.55, detail: 0.3, seg: 200 }), rm);
  berg.position.set(0, FLOOR - 0.6, zM); berg.name = 'riff_berg'; berg.castShadow = berg.receiveShadow = true; ctx.scene.add(berg);
  const ppuM = pxPerUnit(cam, D - zM);
  const chips = chipsOnHeightfield(ctx, berg, { count: 12000, w0: 16 / ppuM, w1: 28 / ppuM, minY: 0.3, seed: 512, tilt: 0.4, lift: 0.04,
    c0: '#FFFDF8', c1: '#E6DBC6', material: underwater(chipMaterial(ctx, { color: '#FFFFFF', emissive: '#E9E0CF', emissiveIntensity: 0.22, roughness: 0.42 }), { k: 0.01 }) });
  ctx.scene.add(chips);
  s.base = base; s.peak = peak;
  // --- cột mẩu móng đang chìm: x 300–780, y 800–1300, thưa dần xuống dưới (spec)
  const NC = 64;
  const col = new THREE.InstancedMesh(chipGeometry(1, 1.2), underwater(chipMaterial(ctx, { color: '#FBF5EA', emissive: '#E6DCCB', emissiveIntensity: 0.35 }), { k: 0.01 }), NC);
  col.name = 'sinkende_schnipsel'; col.castShadow = true; col.frustumCulled = false;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
  let n = 0;
  for (let i = 0; n < NC && i < 4000; i++) {
    const u = H(801, i), v = Math.pow(H(802, i), 1.9);                 // v nhỏ = gần mặt nước → dày ở trên, thưa dần xuống
    const x = 300 + 480 * u, y = 800 + 500 * v;
    const halfW = 240 * (1 - 0.35 * v);
    if (Math.abs(x - 540) > halfW) continue;
    if (y > 860 && Math.abs(x - 540) < 120 && y > 880) { /* tránh đè đỉnh núi quá dày */ if (H(803, i) < 0.6) continue; }
    const z = -6 - 14 * H(804, i);
    const p = screenToPlaneZ(cam, x, y, z);
    const w = (24 + 18 * H(805, i)) * (1 - 0.25 * v) / pxPerUnit(cam, D - z);
    e.set((H(806, i) - 0.5) * 2.4 + 1.2, H(807, i) * 6.28, (H(808, i) - 0.5) * 1.6); q.setFromEuler(e); sc.setScalar(w);
    m4.compose(p, q, sc); col.setMatrixAt(n++, m4);
  }
  col.count = n; col.instanceMatrix.needsUpdate = true; ctx.scene.add(col);
  // --- vài bọt khí nhỏ (không cá, không rong)
  const NB = 14;
  const bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshPhysicalMaterial({ color: '#E8FBFF', roughness: 0.05, transmission: 0, transparent: true, opacity: 0.55, emissive: '#BFEFFF', emissiveIntensity: 0.25 }), NB);
  bub.userData.qaIgnore = bub.userData.lookIgnore = true; bub.frustumCulled = false;
  for (let i = 0; i < NB; i++) {
    const x = 230 + 640 * H(821, i), y = 820 + 560 * H(822, i), z = -4 - 10 * H(823, i);
    const p = screenToPlaneZ(cam, x, y, z); const r = (4 + 6 * H(824, i)) / pxPerUnit(cam, D - z);
    m4.compose(p, q.identity(), sc.setScalar(r)); bub.setMatrixAt(i, m4);
  }
  bub.instanceMatrix.needsUpdate = true; ctx.scene.add(bub);
  // --- tia nắng xuyên (4 dải cộng sáng, chéo từ trên trái xuống phải, chỉ dưới mặt nước)
  const rayM = (a) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
    uniforms: { uA: { value: a }, uC: { value: new THREE.Color('#BDF3FF') } },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uA; uniform vec3 uC; varying vec2 vUv; varying vec3 vW;
      void main(){ if (vW.y > -0.05) discard; float side = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x); float down = pow(vUv.y, 1.6);
        gl_FragColor = vec4(uC * uA * side * down, 1.0); }` });
  [[330, 0.16, 7, -10], [520, 0.12, 5, -24], [700, 0.14, 8, -14], [880, 0.1, 5, -30]].forEach(([sx, a, w, z], i) => {
    const top = screenToPlaneZ(cam, sx, EDGE_Y + 6, z); top.y = -0.06;
    const len = 46;
    const g = new THREE.PlaneGeometry(w, len); g.translate(0, -len / 2, 0);
    const r = new THREE.Mesh(g, rayM(a)); r.position.copy(top); r.rotation.z = 0.32; r.renderOrder = 50 + i;
    r.userData.qaIgnore = r.userData.lookIgnore = r.userData.camIgnore = true; ctx.scene.add(r);
  });
  // --- tàu cá trắng / xanh (không đỏ: đỏ cam chỉ dành cho mũi tên), ngay trên đỉnh núi
  const bp = (() => { const { o, d } = screenRay(cam, 540, 742); return o.addScaledVector(d, (0 - o.y) / d.y); })();
  const boat = fishingCutter({ length: 8.5 }); boat.name = 'kutter';
  boat.traverse((m) => { if (m.isMesh && m.material.color) { const h = m.material.color.getHexString(); if (h === 'c8402e') { m.material = m.material.clone(); m.material.color.set('#2F6DB0'); } } });
  boat.position.set(bp.x, 0.05, bp.z); boat.rotation.set(0, 0.18, 0); ctx.scene.add(boat);
  boat.traverse((m) => { if (m.isMesh) underwater(m.material, { k: 0.05 }); });
  // bọt quanh thân tàu trên mặt nước
  const foam = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#F4FBFF', transparent: true, opacity: 0.7, depthWrite: false }));
  foam.scale.set(5.4, 1, 1.9); foam.position.set(bp.x, 0.03, bp.z); foam.rotation.y = 0.18; foam.renderOrder = 20; ctx.scene.add(foam);
  s.boatZ = bp.z;
}

export function update(t, ctx) { placeCamera(ctx.camera, CAM()); }
export function anchors(t, ctx) { return { berg: [0, -14, -18] }; }
