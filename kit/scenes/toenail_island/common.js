// toenail_island / common.js — hàm dùng chung cho các cảnh của phim "Fußnägel in die Nordsee".
// Mọi thứ tất định: ngẫu nhiên qua hash01(seed, i, j) của lõi; không trạng thái giữa các khung.
import * as THREE from 'three';
import { hash01, createNoise, clamp, makeCanvas } from '../../core/util.js';
import { nailGeometry } from '../../materials/keratin.js';

export const D2R = Math.PI / 180;
export const sm = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
export const ss = (a, b, x) => sm((x - a) / (b - a));
export const H = (seed, i, j = 0) => hash01(seed, i, j);

// nội suy mốc { t, v } bằng smootherstep (không vọt lố)
export function keyed(keys) {
  const K = [...keys].sort((a, b) => a.t - b.t);
  return (t) => {
    if (t <= K[0].t) return K[0].v;
    for (let i = 1; i < K.length; i++) if (t <= K[i].t) return K[i - 1].v + (K[i].v - K[i - 1].v) * sm((t - K[i - 1].t) / (K[i].t - K[i - 1].t));
    return K[K.length - 1].v;
  };
}

// mẩu móng cắt rời (lưỡi liềm có độ dày) — kích thước theo đơn vị cảnh (rộng w)
export function chipGeometry(w = 1, seg = 1) {
  const g = nailGeometry({ width: 0.62, length: 0.12, arch: 0.07, curve: 0.0, thickness: 0.026, freeEdge: 0.2, segU: Math.round(20 * seg), segV: Math.max(3, Math.round(5 * seg)) });
  // lưỡi liềm trong mặt phẳng: thuôn hai đầu + uốn cong theo bề ngang
  const pa = g.attributes.position;
  for (let i = 0; i < pa.count; i++) { const z = pa.getZ(i), s = Math.min(1, Math.abs(2 * z / 0.62)); pa.setX(i, pa.getX(i) * (0.3 + 0.7 * (1 - s * s)) + 0.1 * (1 - s * s)); }
  g.computeVertexNormals();
  g.center();
  g.scale(w / 0.62, w / 0.62, w / 0.62);
  g.computeBoundingSphere();
  return g;
}

// vật liệu keratin nhẹ cho hàng nghìn mẩu (instanced) — cùng màu token keratin, satin, hơi trong
export function chipMaterial(ctx, o = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    color: o.color || '#EFE3CF', roughness: o.roughness ?? 0.38, metalness: 0, clearcoat: o.clearcoat ?? 0.35, clearcoatRoughness: 0.3,
    sheen: 0.4, sheenColor: new THREE.Color('#FFF4E2'), sheenRoughness: 0.5, side: THREE.DoubleSide,
    emissive: new THREE.Color(o.emissive || '#2A2218'), emissiveIntensity: o.emissiveIntensity ?? 0.25,
  });
  return m;
}

// bầu nền gradient tự vẽ (dưới nước / trời) — ghi alpha 1 để post coi là vật 3D
export function gradientDome(o = {}) {
  const top = new THREE.Color(o.top || '#6FC3EA'), mid = new THREE.Color(o.mid || '#2F86B8'), bot = new THREE.Color(o.bottom || '#123E62');
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: top }, uMid: { value: mid }, uBot: { value: bot }, uSun: { value: new THREE.Vector3(...(o.sun || [0.2, 1, 0.1])).normalize() }, uSunK: { value: o.sunK ?? 0.6 }, uRays: { value: o.rays ?? 0 }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * 0.99999; }',
    fragmentShader: `uniform vec3 uTop, uMid, uBot, uSun; uniform float uSunK, uRays, uTime; varying vec3 vD;
      void main(){ float y = vD.y; vec3 c = y > 0.0 ? mix(uMid, uTop, pow(clamp(y,0.0,1.0), 0.6)) : mix(uMid, uBot, pow(clamp(-y,0.0,1.0), 0.7));
        float s = max(dot(normalize(vD), uSun), 0.0); c += uTop * uSunK * pow(s, 12.0);
        if (uRays > 0.0) { float a = atan(vD.x, vD.z); float r = 0.5 + 0.5 * sin(a * 23.0 + uTime * 0.6) * sin(a * 9.0 - uTime * 0.35);
          c += uTop * uRays * r * smoothstep(-0.2, 0.9, y) * pow(s, 2.0); }
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(o.radius || 400, 48, 24), m);
  mesh.name = o.name || 'kuppel'; mesh.frustumCulled = false; mesh.renderOrder = -10;
  mesh.userData.qaIgnore = mesh.userData.camIgnore = mesh.userData.lookIgnore = true;
  return mesh;
}

// đặt ma trận instance
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function setInst(im, i, x, y, z, rx, ry, rz, sc) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sc, sc, sc);
  _m.compose(_p, _q, _s); im.setMatrixAt(i, _m);
}

// đáy cát thủ tục (màu + gợn) — PlaneGeometry dời đỉnh theo nhiễu
export function sandFloor(o = {}) {
  const size = o.size || 60, seg = o.seg || 200, nz = createNoise(o.seed || 7);
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
  const pa = g.attributes.position, col = new Float32Array(pa.count * 3);
  const c1 = new THREE.Color(o.color || '#C9B48A'), c2 = new THREE.Color(o.color2 || '#A8936B');
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i), z = pa.getZ(i);
    const h = (o.amp ?? 0.08) * nz.fbm2(x * 0.15, z * 0.15) + 0.015 * Math.sin(x * 2.2 + 0.6 * nz.noise2(x * 0.3, z * 0.3) * 6);
    pa.setY(i, h + (o.shape ? o.shape(x, z) : 0));
    const k = clamp(0.5 + 0.9 * nz.noise2(x * 0.6 + 9, z * 0.6));
    const c = c1.clone().lerp(c2, k); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = o.name || 'sand';
  return mesh;
}

// khối gò (núi/đảo/rạn) bằng nhiễu: bán kính r, cao h — trả geometry, đáy ở y = 0
export function moundGeometry(o = {}) {
  const r = o.radius || 4, h = o.height || 2, nz = createNoise(o.seed || 21), seg = o.seg || 160;
  const g = new THREE.CircleGeometry(r * 1.25, seg, 0, Math.PI * 2); g.rotateX(-Math.PI / 2);
  // CircleGeometry chỉ có vòng ngoài → dùng PlaneGeometry tròn hóa thay thế
  const pg = new THREE.PlaneGeometry(r * 2.6, r * 2.6, seg, seg); pg.rotateX(-Math.PI / 2);
  const pa = pg.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i), z = pa.getZ(i);
    const ang = Math.atan2(z, x);
    const rr = Math.hypot(x, z) / (r * (1 + 0.18 * nz.noise2(Math.cos(ang) * 1.3 + 4, Math.sin(ang) * 1.3)));
    const base = Math.exp(-Math.pow(rr, o.sharp || 2.2) * 1.6);
    const peak = o.peak ? Math.exp(-rr * rr * 9) * o.peak : 0;
    const det = 1 + (o.detail ?? 0.22) * nz.fbm2(x * 0.7 / r * 4, z * 0.7 / r * 4);
    pa.setY(i, h * (base * det + peak) - h * 0.02);
  }
  pg.computeVertexNormals();
  g.dispose();
  return pg;
}

// tàu cá đơn giản (không logo): thân thuôn đỏ, boong gỗ, cabin trắng, cột + cần
export function fishingCutter(o = {}) {
  const grp = new THREE.Group(); grp.name = o.name || 'kutter';
  const L = o.length || 6;
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-L / 2, 0); hullShape.lineTo(L / 2 * 0.72, 0); hullShape.quadraticCurveTo(L / 2, 0.05, L / 2 * 1.02, 0.95); hullShape.lineTo(-L / 2, 0.85); hullShape.lineTo(-L / 2, 0);
  const hullG = new THREE.ExtrudeGeometry(hullShape, { depth: L * 0.32, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 3 });
  hullG.translate(0, -0.45, -L * 0.16);
  // thuôn đáy và mũi
  const pa = hullG.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
    const bow = clamp((x + L / 2) / L); const yk = clamp((y + 0.6) / 1.2);
    const narrow = (0.35 + 0.65 * Math.sqrt(yk)) * (1 - 0.75 * Math.pow(bow, 3));
    pa.setZ(i, z * narrow);
  }
  hullG.computeVertexNormals();
  const red = new THREE.MeshStandardMaterial({ color: '#C8402E', roughness: 0.55 });
  const white = new THREE.MeshStandardMaterial({ color: '#F2F2EE', roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2B3440', roughness: 0.6 });
  const wood = new THREE.MeshStandardMaterial({ color: '#8A6A4A', roughness: 0.8 });
  const hull = new THREE.Mesh(hullG, red); hull.castShadow = hull.receiveShadow = true; grp.add(hull);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(L * 0.98, 0.12, L * 0.33), white); stripe.position.set(-0.05, 0.42, 0); grp.add(stripe);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(L * 0.9, 0.06, L * 0.27), wood); deck.position.set(-0.1, 0.5, 0); deck.receiveShadow = true; grp.add(deck);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(L * 0.22, 0.95, L * 0.2), white); cab.position.set(L * 0.12, 1.0, 0); cab.castShadow = true; grp.add(cab);
  const win = new THREE.Mesh(new THREE.BoxGeometry(L * 0.225, 0.22, L * 0.205), dark); win.position.set(L * 0.12, 1.25, 0); grp.add(win);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(L * 0.26, 0.08, L * 0.23), red); roof.position.set(L * 0.12, 1.51, 0); grp.add(roof);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 10), white); mast.position.set(-L * 0.08, 1.8, 0); mast.castShadow = true; grp.add(mast);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 8), white); boom.rotation.z = 1.05; boom.position.set(-L * 0.25, 1.9, 0); boom.castShadow = true; grp.add(boom);
  grp.traverse((m) => { if (m.isMesh) { m.castShadow = true; } });
  return grp;
}

// cây rong (dải băng cong) — trả geometry dọc trục y cao h, nền ở y = 0; uốn trong shader qua uniform uTime
export function kelpMaterial(color = '#3E8C4A') {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.7, side: THREE.DoubleSide });
  m.userData.u = { uTime: { value: 0 }, uCover: { value: 0 }, uCoverH: { value: 0 } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.u);
    sh.vertexShader = 'uniform float uTime;\nvarying float vH;\nvarying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float hh = position.y; vH = hh;
      #ifdef USE_INSTANCING
      float ph = instanceMatrix[3][0] * 1.7 + instanceMatrix[3][2] * 2.3;
      #else
      float ph = 0.0;
      #endif
      transformed.x += sin(uTime * 1.3 + ph + hh * 1.4) * 0.12 * hh * hh;
      transformed.z += cos(uTime * 1.1 + ph * 0.7 + hh * 1.1) * 0.08 * hh * hh;`)
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform float uCover, uCoverH;\nvarying float vH;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float cv = smoothstep(uCoverH + 0.08, uCoverH - 0.05, vH) * uCover;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.89, 0.82), cv);`);
  };
  m.customProgramCacheKey = () => 'kelp_v1';
  return m;
}
export function kelpGeometry(h = 1.6, w = 0.14) {
  const g = new THREE.PlaneGeometry(w, h, 1, 12); g.translate(0, h / 2, 0);
  const pa = g.attributes.position;
  for (let i = 0; i < pa.count; i++) { const y = pa.getY(i); pa.setX(i, pa.getX(i) * (1 - 0.6 * (y / h)) + 0.05 * Math.sin(y * 3)); }
  g.computeVertexNormals();
  return g;
}

// cá đơn giản: thân elipsoid + đuôi tam giác, hai màu
export function fishGeometry(len = 0.5) {
  const body = new THREE.SphereGeometry(0.5, 20, 12); body.scale(len, len * 0.38, len * 0.16);
  const tail = new THREE.ConeGeometry(len * 0.22, len * 0.32, 4, 1); tail.rotateZ(Math.PI / 2); tail.scale(1, 1, 0.25); tail.translate(-len * 0.58, 0, 0);
  const g = mergeSimple([body, tail]);
  const pa = g.attributes.position, col = new Float32Array(pa.count * 3);
  const top = new THREE.Color('#E89A3C'), bel = new THREE.Color('#FFF1D6');
  for (let i = 0; i < pa.count; i++) { const k = clamp(0.5 + pa.getY(i) / (len * 0.3)); const c = bel.clone().lerp(top, k); col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// gộp geometry không index cùng thuộc tính position/normal (đủ cho hình đơn giản)
export function mergeSimple(list) {
  const geos = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of geos) { if (!g.attributes.normal) g.computeVertexNormals(); pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

// texture bề mặt phủ đầy mẩu móng (dùng cho lớp tích tụ, rạn, đảo)
export function chipTexture(ctx, o = {}) {
  const { canvas, g } = makeCanvas(1024, 1024);
  g.fillStyle = o.base || '#B9A88E'; g.fillRect(0, 0, 1024, 1024);
  const n = o.count || 1500;
  for (let i = 0; i < n; i++) {
    const x = H(11, i) * 1024, y = H(12, i) * 1024, a = H(13, i) * Math.PI * 2, r = (o.r0 || 20) + (o.r1 || 16) * H(14, i), sh = 0.82 + 0.18 * H(15, i);
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = 'rgba(70,52,36,0.35)'; g.beginPath(); g.ellipse(3, 4, r, r * 0.34, 0, Math.PI * 1.05, Math.PI * 1.95, false); g.ellipse(3, 4 - r * 0.12, r * 0.85, r * 0.16, 0, Math.PI * 1.95, Math.PI * 1.05, true); g.fill();
    g.fillStyle = `rgba(${Math.round(250 * sh)},${Math.round(240 * sh)},${Math.round(222 * sh)},0.96)`;
    g.beginPath(); g.ellipse(0, 0, r, r * 0.32, 0, Math.PI * 1.05, Math.PI * 1.95, false); g.ellipse(0, -r * 0.12, r * 0.85, r * 0.16, 0, Math.PI * 1.95, Math.PI * 1.05, true); g.fill();
    g.strokeStyle = 'rgba(150,120,95,0.35)'; g.lineWidth = 1.2; g.stroke(); g.restore();
  }
  const t = ctx.canvasTexture(canvas, { srgb: true, repeat: true }); if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]);
  return t;
}

// môi trường dưới nước: bầu gradient + mặt nước nhìn từ dưới (lấp lánh) + sương theo độ sâu
export function underwaterEnv(ctx, o = {}) {
  // shot khai "env": "underwater" → nền / tia nắng / hạt do kit/env vẽ; chỉ giữ sương theo khoảng cách (màu khớp nền env)
  if (envKind(ctx) === 'under') {
    ctx.scene.fog = new THREE.FogExp2(new THREE.Color(o.envFog || '#1F6E96'), (o.density ?? 0.045) * (o.envFogK ?? 0.8));
    return { dome: null, surf: null, update() {} };
  }
  const dome = gradientDome({ top: o.top || '#8ED8F5', mid: o.mid || '#3A97C6', bottom: o.bottom || '#1A5A84', sun: [0.15, 1, 0.1], sunK: 0.5, rays: o.rays ?? 0.35, radius: 300 });
  ctx.scene.add(dome);
  ctx.scene.fog = new THREE.FogExp2(new THREE.Color(o.fog || '#3E9CCB'), o.density ?? 0.045);
  const sm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 }, uCol: { value: new THREE.Color('#D8F6FF') } },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime; uniform vec3 uCol; varying vec2 vUv; varying vec3 vW;
      float n(vec2 p){ return sin(p.x)*sin(p.y); }
      void main(){ vec2 p = vW.xz * 0.9; float a = n(p + vec2(uTime*0.7, uTime*0.4)) + 0.6*n(p*1.9 - vec2(uTime*0.5, -uTime*0.8)) + 0.35*n(p*3.7 + uTime);
        float c = smoothstep(0.6, 1.6, a); float fall = exp(-length(vW.xz) * 0.03);
        gl_FragColor = vec4(uCol * (0.55 + 0.9 * c), (0.35 + 0.5 * c) * fall); }`,
  });
  const surf = new THREE.Mesh(new THREE.PlaneGeometry(300, 300, 1, 1), sm); surf.rotation.x = Math.PI / 2; surf.position.y = o.surfaceY ?? 8;
  surf.userData.qaIgnore = surf.userData.camIgnore = surf.userData.lookIgnore = true; surf.renderOrder = -5; surf.name = 'oberflaeche';
  ctx.scene.add(surf);
  return { dome, surf, update(t) { sm.uniforms.uTime.value = t; dome.material.uniforms.uTime.value = t; } };
}

// ---- nền dùng chung của kit (kit/env, khai "env" ở shot trong project.json) ----
// envKind(ctx) → 'sea' (sea_day/sea_midday/sea_clear/sea_sunset) | 'under' (underwater) | null (studio)
export function envKind(ctx) {
  const e = ctx.entry?.env ?? ctx.params?.env ?? null;
  if (e == null) return null;
  const n = typeof e === 'string' ? e : (e.preset || 'sea_day');
  return n.startsWith('sea') ? 'sea' : n === 'underwater' ? 'under' : null;
}
// thay water() của M8 khi biển do kit/env vẽ: cùng giao diện tối thiểu, không vẽ gì. heightAt = sóng dài giải tích (m)
// để tàu / vật nổi bập bềnh khớp nhịp biển (env không xuất độ cao mặt nước ra CPU).
export function seaStub(o = {}) {
  const A = o.amp ?? 0.18, level = o.level ?? 0;
  const heightAt = (x, z, t) => level + A * (0.55 * Math.sin(0.21 * x + 0.13 * z - 1.25 * t) + 0.3 * Math.sin(0.11 * x - 0.27 * z - 0.9 * t + 1.7) + 0.15 * Math.sin(0.43 * x + 0.31 * z - 1.9 * t + 0.4));
  return { group: new THREE.Group(), stub: true, update() {}, physics: () => [], heightAt, caustics() {}, addDrop() {}, dispose() {} };
}

// Viền bờ cho vật dạng bản đồ độ cao (moundGeometry: PlaneGeometry dời y) nằm trên biển của kit/env khi phải tắt "contact"
// (env 0.2 nhìn từ rất cao: bóng tiếp xúc thành dải chữ nhật, giao tuyến răng cưa). Lớp mỏng trong suốt đặt ngay trên mực nước:
// vầng nước nông màu ngọc (độ sâu → độ đục) + dải bọt đứt đoạn vỗ theo t đúng chỗ đáy chạm mực nước; che luôn răng cưa giao tuyến.
// mesh: Mesh có geometry PlaneGeometry(seg×seg) đã rotateX(−π/2) và dời y (đáy theo mesh.position/scale). Thuần theo t (uTime).
export function shoreOverlay(mesh, o = {}) {
  const g = mesh.geometry, pa = g.attributes.position, p = g.parameters || {};
  const seg = p.widthSegments || Math.round(Math.sqrt(pa.count)) - 1, n = seg + 1;
  const seaY = o.seaY ?? 0, sy = mesh.scale.y, oy = mesh.position.y;
  const data = new Float32Array(n * n * 4), hh = new Float32Array(n * n), dist = new Float32Array(n * n);
  for (let r = 0; r < n; r++) for (let ix = 0; ix < n; ix++) { const k = (seg - r) * n + ix; hh[r * n + ix] = pa.getY(k) * sy + oy - seaY; }
  // khoảng cách (ô lưới) tới bờ — biến đổi khoảng cách chamfer 2 lượt → vầng nước nông mờ dần ra xa bờ
  const BIG = 1e6;
  for (let i = 0; i < n * n; i++) dist[i] = hh[i] > 0 ? 0 : BIG;
  const relax = (i, j, w) => { if (dist[j] + w < dist[i]) dist[i] = dist[j] + w; };
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const i = r * n + c;
    if (c > 0) relax(i, i - 1, 1); if (r > 0) { relax(i, i - n, 1); if (c > 0) relax(i, i - n - 1, 1.414); if (c < n - 1) relax(i, i - n + 1, 1.414); } }
  for (let r = n - 1; r >= 0; r--) for (let c = n - 1; c >= 0; c--) { const i = r * n + c;
    if (c < n - 1) relax(i, i + 1, 1); if (r < n - 1) { relax(i, i + n, 1); if (c < n - 1) relax(i, i + n + 1, 1.414); if (c > 0) relax(i, i + n - 1, 1.414); } }
  // làm mềm trường khoảng cách (hộp 7×7, 3 lượt tách trục) → mép vầng nông tròn, không bậc thang ô lưới
  const tmp = new Float32Array(n * n), R = 3;
  for (let pass = 0; pass < 3; pass++) for (const ax of [1, n]) {
    for (let i = 0; i < n * n; i++) { const r = Math.floor(i / n), c = i % n; let acc = 0, w = 0;
      for (let d = -R; d <= R; d++) { const rr = ax === 1 ? r : r + d, cc = ax === 1 ? c + d : c; if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue; acc += Math.min(dist[rr * n + cc], 400); w++; }
      tmp[i] = acc / w; }
    for (let i = 0; i < n * n; i++) dist[i] = hh[i] > 0 ? 0 : tmp[i];
  }
  const cell = (p.width || 1) / seg * Math.abs(mesh.scale.x);
  for (let i = 0; i < n * n; i++) { const j = i * 4;
    data[j] = hh[i]; data[j + 1] = Math.min(dist[i] * cell, 6e4); data[j + 2] = 0; data[j + 3] = 1; }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true, fog: false,
    uniforms: { uH: { value: tex }, uTime: { value: 0 }, uShallow: { value: new THREE.Color(o.shallow || '#57CFC4') }, uFoam: { value: new THREE.Color(o.foam || '#F4FAFA') },
      uDeep: { value: o.deep ?? 1.2 }, uReach: { value: o.reach ?? 8 }, uBand: { value: o.band ?? 0.1 }, uOpacity: { value: o.opacity ?? 0.7 }, uScaleXZ: { value: o.noiseScale ?? 0.35 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D uH; uniform float uTime, uDeep, uReach, uBand, uOpacity, uScaleXZ; uniform vec3 uShallow, uFoam; varying vec2 vUv; varying vec3 vW;
      float hs(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec2 hd = texture2D(uH, vUv).rg; float h = hd.x;
        if (h > uBand * 2.0) discard;
        vec2 q = vW.xz * uScaleXZ;
        float nz = vn(q + vec2(uTime * 0.35, -uTime * 0.2)) * 0.6 + vn(q * 2.7 - vec2(uTime * 0.5, uTime * 0.3)) * 0.4;
        float reach = uReach * (0.85 + 0.15 * sin(q.x * 0.23 + 1.3) * sin(q.y * 0.19 + 0.4) + 0.08 * sin(q.x * 0.61 - q.y * 0.47));
        float shallow = (1.0 - smoothstep(0.0, reach, hd.y)) * (1.0 - smoothstep(0.0, uBand, h));
        shallow *= 0.55 + 0.45 * smoothstep(-uDeep, -0.02, h);
        float lap = 0.5 + 0.5 * sin(uTime * 1.6 + nz * 6.2831);
        float d = h + uBand * (0.35 + 0.45 * lap);
        float foam = (1.0 - smoothstep(0.0, uBand * 1.1, abs(d))) * smoothstep(0.25, 0.6, nz + 0.15);
        float edge = 1.0 - smoothstep(0.0, uBand * 0.6, abs(h));
        foam = max(foam, edge * 0.9);
        vec3 c = mix(uShallow, uFoam, foam);
        float a = max(shallow * uOpacity * (0.9 + 0.1 * nz), foam);
        gl_FragColor = vec4(c, a);
      }`,
  });
  const ov = new THREE.Mesh(new THREE.PlaneGeometry(p.width || 1, p.height || 1, 1, 1).rotateX(-Math.PI / 2), m);
  ov.position.set(mesh.position.x, seaY + (o.lift ?? 0.02), mesh.position.z); ov.scale.set(mesh.scale.x, 1, mesh.scale.z); ov.rotation.y = mesh.rotation.y;
  ov.renderOrder = 950; ov.name = (mesh.name || 'mesh') + '_ufer';
  ov.userData.qaIgnore = ov.userData.camIgnore = ov.userData.lookIgnore = true; ov.userData.waterContact = false;
  return { mesh: ov, update(t) { m.uniforms.uTime.value = t; }, dispose() { tex.dispose(); m.dispose(); ov.geometry.dispose(); } };
}
