// splinters / common.js — dùng chung cho mọi cảnh của video 02 "Splinters" (Der Splitter).
// Hợp đồng cho người dựng cảnh: kit/scenes/splinters/CONTRACT.md. Tất định: ngẫu nhiên chỉ qua hash01 (H); mọi thứ là hàm của t.
//
// Nội dung:
//   PAL            bảng màu của DAO_DIEN_HINH mục 2.2
//   BEATS          mốc giây PHIM của các sự kiện (theo giọng; sửa ở đây khi giọng đổi → mọi cảnh theo)
//   filmT(ctx, t)  giây phim của khung (params.t0 + tLocal) — cảnh trong mặt cắt chạy theo giờ phim để liền mạch giữa các shot
//   woodMaterial / splinterGeometry / splinterMesh / plankMesh   gỗ dằm có thớ #C9A26B (mục 4.1, 4.6)
//   createSection(ctx, o)  THẾ GIỚI MẶT CẮT dùng chung S02–S12: khối da đầu ngón (không lông), dằm gỗ, viêm, buồng mủ, sưng,
//                          hành trình dằm đi ngược ra; update(filmT) — xem CONTRACT.md
//   SECTION_CONFIG(o)      config cảnh mặt cắt (look/post/camera/physics) để export const config = SECTION_CONFIG()
//   createFinger(ctx, o)   ngón trỏ dựng đứng + dằm nhô 3 mm + quầng ửng (S01, S13) — FINGER_CAM là tư thế máy khung 0 / khung cuối
import * as THREE from 'three';
import { hash01, clamp, smoothstep, makeCanvas } from '../../core/util.js';
import { buildAnatomy } from '../../anatomy/anatomy.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSoft, dropGeometry, placeOnSurface } from '../../materials/soft.js';

export const D2R = Math.PI / 180;
export const sm = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
export const ss = (a, b, x) => sm((x - a) / (b - a));
export const H = (seed, i, j = 0) => hash01(seed, i, j);
export const lerp = (a, b, k) => a + (b - a) * k;

// nội suy mốc [{ t, v }] bằng smootherstep (không vọt lố)
export function keyed(keys) {
  const K = [...keys].sort((a, b) => a.t - b.t);
  return (t) => {
    if (t <= K[0].t) return K[0].v;
    for (let i = 1; i < K.length; i++) if (t <= K[i].t) return K[i - 1].v + (K[i].v - K[i - 1].v) * sm((t - K[i - 1].t) / (K[i].t - K[i - 1].t));
    return K[K.length - 1].v;
  };
}

// ---------------- bảng màu (DAO_DIEN_HINH 2.2) ----------------
export const PAL = Object.freeze({
  skinLight: '#EDB194', skinMid: '#D08A6C', skinDark: '#8E4F3A', skinFlush: '#F0705E',
  corneum: '#F7B9AE', dermis: '#D9574C', dermisInflamed: '#F2452C', fat: '#DE8E34',
  artery: '#D4202B', vein: '#7A2A55',
  pus: '#F2DA58', pusCore: '#FEFDE9', pusRim: '#D9A441',
  wbc: '#F4F1E4', wbcNucleus: '#8F7AD9', bacteria: '#5FD3A6',
  wood: '#C9A26B', woodGrain: '#5E4126', woodBreak: '#E6CFA0',
  steel: '#9AA3A6',
  bgCenter: '#BFEBFF', bgBody: '#5BB6F2', bgCorner: '#1F7FCC',
  key: '#FDE047', pain: '#FB7185', info: '#9FE6FF', force: '#FF4D4D', ink: '#0B1220',
});

// ---------------- mốc giây phim (giọng) ----------------
// Nguồn hiện tại: giọng THẬT projects/splinters/voice/voice.json (35,41 s), ánh xạ từ mốc phân cảnh bằng tools/build_project.mjs --beats. Khi giọng thật về, tools/build_project.mjs in lại
// bảng này; sửa tay tại đây. Cảnh KHÔNG được ghi cứng giây phim: luôn đọc BEATS.
export const BEATS = {
  end: 35.415,
  dive: 1.415,          // S02 bắt đầu: máy lặn vào da
  snap: 4.059,          // S03: nhíp kẹp → đầu dằm (phần nhô) gãy, nhíp trượt
  notfall: 5.519,       // S04: viêm bật (đổi nhiệt màu lần 1)
  alarm: [7.315, 7.81, 8.305],   // S05: 3 vòng sóng báo động
  rasen: 9.341,         // S06: bạch cầu chạy trong mạch
  extravasate: 11.295,  // S06: đoàn bạch cầu chui qua thành mạch
  kamikaze: 12.197,     // S07: bạch cầu ập vào vi khuẩn
  burst0: 13.399,       // S07: con đầu tiên vỡ thành giọt vàng
  abscess0: 13.599,     // ổ mủ bắt đầu thành hình
  eiter: 15.467,        // S08: mủ xỉn
  nichtNur: 16.974,     // S08: „Nicht nur!" — mủ bừng sáng, dằm giật lên nấc nhỏ
  hydraulik: 18.162,    // S09: buồng mủ lớn dần, sưng
  druck: [19.442, 21.411], // S09: bộ đếm áp suất chạy
  arrows: 19.836,        // S09: mũi tên ép vách
  kolben: [22.793, 23.458, 24.124],  // S10a: 3 nấc pít-tông
  band: 24.799,         // S10b: băng chuyền biểu bì
  durch0: 27.502,       // S11: trồi lên mặt da, sưng xẹp dần
  durch: 29.121,        // S11: đầu dằm chọc thủng vòm
  grip: 30.489,         // S12: nhíp kẹp chắc
  pull: [30.623, 31.245],  // S12: rút một hơi
  loop: 32.607,         // S13
  touch: 34.4,        // S13: ngón chạm mảnh gỗ
};

/** giây phim của khung: ưu tiên params.t0 (build_project ghi vào mọi shot → đúng cả khi --only), rồi entry.start. */
export function filmT(ctx, t) {
  const t0 = ctx.params?.t0 ?? ctx.entry?.start ?? 0;
  return t0 + t;
}

// ---------------- gỗ dằm ----------------
let _woodTex = null;
/** texture thớ gỗ (canvas, tất định): trục X của ảnh = dọc thớ; sọc kéo dài ≈ 12:1. */
export function woodTexture(ctx) {
  if (_woodTex && _woodTex.__ctx === ctx) return _woodTex;
  const W = 1024, Hh = 256;
  const { canvas, g } = makeCanvas(W, Hh);
  g.fillStyle = PAL.wood; g.fillRect(0, 0, W, Hh);
  // dải màu rộng (vòng năm) chạy dọc
  for (let i = 0; i < 14; i++) {
    const y = H(301, i) * Hh, h = 6 + 18 * H(302, i), a = 0.10 + 0.16 * H(303, i);
    const light = H(304, i) > 0.55;
    g.fillStyle = light ? `rgba(230,207,160,${a})` : `rgba(94,65,38,${a * 0.8})`;
    g.fillRect(0, y - h / 2, W, h);
  }
  // sọc thớ mảnh, dài (12:1), lượn nhẹ
  for (let i = 0; i < 260; i++) {
    const y0 = H(311, i) * Hh, x0 = H(312, i) * W, len = 120 + 520 * H(313, i), th = 0.6 + 1.8 * H(314, i);
    const dark = H(315, i) < 0.72;
    g.strokeStyle = dark ? `rgba(94,65,38,${0.25 + 0.45 * H(316, i)})` : `rgba(240,222,180,${0.25 + 0.35 * H(316, i)})`;
    g.lineWidth = th; g.beginPath();
    for (let k = 0; k <= 12; k++) { const x = x0 + (k / 12) * len, y = y0 + 3.5 * Math.sin(k * 0.9 + i) * H(317, i); k ? g.lineTo(x % W, y) : g.moveTo(x % W, y); }
    g.stroke();
  }
  // lỗ mạch gỗ (vệt ngắn tối)
  for (let i = 0; i < 400; i++) {
    const x = H(321, i) * W, y = H(322, i) * Hh, l = 6 + 14 * H(323, i);
    g.fillStyle = `rgba(70,46,26,${0.25 + 0.3 * H(324, i)})`; g.fillRect(x, y, l, 1.2);
  }
  const t = ctx.canvasTexture(canvas, { srgb: true, repeat: true });
  t.anisotropy = 8; t.__ctx = ctx;
  _woodTex = t;
  return t;
}

/**
 * woodMaterial(ctx, { rim, rimColor, emissive, repeat }) — gỗ dằm mới: thân #C9A26B, thớ #5E4126, roughness 0,75, không clearcoat.
 * Có viền fresnel nhẹ (rim) để dằm tách khỏi mô đỏ trong mặt cắt.
 */
export function woodMaterial(ctx, o = {}) {
  const map = woodTexture(ctx).clone(); map.needsUpdate = true;
  map.repeat.set(o.repeat?.[0] ?? 1, o.repeat?.[1] ?? 1);
  const m = new THREE.MeshPhysicalMaterial({
    color: '#FFFFFF', map, roughness: o.roughness ?? 0.75, metalness: 0, clearcoat: 0, side: THREE.DoubleSide,
    bumpMap: map, bumpScale: o.bump ?? 1.2, sheen: 0.25, sheenColor: new THREE.Color(PAL.woodBreak), sheenRoughness: 0.6,
    emissive: new THREE.Color(o.emissive || '#3A2810'), emissiveIntensity: o.emissiveIntensity ?? 0.35,
  });
  const rim = o.rim ?? 0.45, rc = new THREE.Color(o.rimColor || '#FFE9C2');
  // uWetY: mặt da (y thế giới) — phần nằm dưới tối 15 % và ướt (roughness 0,45). Mặc định −1e6 = không ướt. m.userData.setWetY(y)
  m.userData.u = { uRim: { value: rim }, uRimCol: { value: rc }, uGlow: { value: new THREE.Color(0, 0, 0) }, uWetY: { value: o.wetY ?? -1e6 } };
  m.userData.setWetY = (y) => { m.userData.u.uWetY.value = y; };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.u);
    sh.vertexShader = 'attribute float aBrk; varying float vBrk; varying float vWoodY;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vWoodY = (modelMatrix * vec4(transformed, 1.0)).y; vBrk = aBrk;');
    sh.fragmentShader = 'uniform float uRim; uniform vec3 uRimCol; uniform vec3 uGlow; uniform float uWetY; varying float vWoodY; varying float vBrk;\n' + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.45, smoothstep(0.0, 0.012, uWetY - vWoodY));')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.79, 0.62, 0.35), clamp(vBrk, 0.0, 1.0));\n  diffuseColor.rgb *= mix(1.0, 0.85, smoothstep(0.0, 0.012, uWetY - vWoodY));')
      .replace('#include <opaque_fragment>',
      `{ vec3 vv = normalize(vViewPosition); float fr = pow(1.0 - abs(dot(normalize(normal), vv)), 3.0);
         outgoingLight += uRimCol * fr * uRim + uGlow; }
       #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'splinter_wood_v3';
  return m;
}

/**
 * splinterGeometry({ length, width, thick, from, to, seed, broken0, broken1, frayed }) — dằm dọc +X: đuôi x = 0, mũi x = length.
 * Tiết diện dẹt 3 cạnh (rộng theo y, mỏng theo z), mũi nhọn từ 55 % chiều dài, cong 1 %; from/to (0..1) cắt một đoạn.
 * broken0 / broken1: đầu đoạn / cuối đoạn là MẶT GÃY (nắp hơi lồi + 3 xơ ngắn ≤ 0,6 × bề rộng, màu mặt gãy #E6CFA0);
 * false = đầu hở sạch (khớp liền với đoạn kia — dùng trước khi gãy). Mặc định: broken0 = true, broken1 = false.
 * uv.x = độ dài thực × uvK (dọc thớ), uv.y = vòng quanh. Thuộc tính aBrk (0/1) đánh dấu mặt gãy.
 */
export function splinterGeometry(o = {}) {
  const L = o.length ?? 1, w = (o.width ?? L / 10) / 2, th = o.thick ?? 0.55, seed = o.seed ?? 17;
  const s0 = o.from ?? 0, s1 = o.to ?? 1, N = o.seg ?? 48, M = 15, uvK = o.uvK ?? (1 / L);
  const b0 = o.broken0 ?? true, b1 = o.broken1 ?? false;
  const ts = o.taperStart ?? 0.55;
  const prof = (s) => Math.max(0, Math.pow(clamp(1 - Math.max(0, s - ts) / (1 - ts)), 1.05) * (0.88 + 0.12 * smoothstep(0, 0.1, s)));
  const bendAt = (s) => 0.010 * L * Math.sin(s * 3.1 + seed);
  const secAt = (s, j) => { const a = (j / M) * Math.PI * 2; const tri = 1 + 0.22 * Math.cos(3 * a + 0.4) + 0.05 * (H(seed, j % M, Math.floor(s * 23)) - 0.5); return [Math.cos(a) * tri, Math.sin(a) * tri * th]; };
  const pos = [], uv = [], brk = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const s = s0 + (s1 - s0) * (i / N), r = prof(s) * w, x = s * L, bd = bendAt(s);
    for (let j = 0; j <= M; j++) { const [cy, cz] = secAt(s, j); pos.push(x, bd + cy * r, cz * r); uv.push(x * uvK, j / M); brk.push(0); }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  // nắp gãy: 2 vòng thu vào + tâm lồi lởm chởm nhẹ (không còn tấm tam giác phẳng)
  const cap = (s, dir) => {
    const r = prof(s) * w, x = s * L, bd = bendAt(s), base = pos.length / 3, ring0 = (s === s0 ? 0 : N) * (M + 1);
    for (let j = 0; j <= M; j++) { const [cy, cz] = secAt(s, j), k = 0.55 + 0.1 * H(seed + 7, j % M);
      pos.push(x + dir * r * (0.25 + 0.35 * H(seed + 8, j % M)), bd + cy * r * k, cz * r * k); uv.push(x * uvK, j / M); brk.push(1); }
    const c = pos.length / 3; pos.push(x + dir * r * 0.5, bd, 0); uv.push(x * uvK, 0.5); brk.push(1);
    for (let j = 0; j < M; j++) {
      const a0 = ring0 + j, a1 = ring0 + j + 1, m0 = base + j, m1 = base + j + 1;
      if (dir < 0) { idx.push(a0, a1, m0, a1, m1, m0, m0, m1, c); } else { idx.push(a0, m0, a1, a1, m0, m1, m0, c, m1); }
    }
  };
  if (b0) cap(s0, -1);
  if (b1) cap(s1, 1);
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aBrk', new THREE.Float32BufferAttribute(brk, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  // xơ ở mặt gãy: 3 que mảnh dọc trục, dài ≤ 0,6 × bề rộng (≤ 0,05 u ở mặt cắt), chân ≤ 0,012 u, nằm trong bóng thân
  const fr = o.frayed ?? 3, parts = [g.toNonIndexed()];
  const addFray = (s, dir) => {
    const r0 = prof(s) * w, x0 = s * L, bd = bendAt(s);
    for (let k = 0; k < fr; k++) {
      const a = (k / fr) * Math.PI * 2 + H(seed + 31, k) * 1.4, len = Math.min(0.05 * (L / 0.98) * (o.frayScale ?? 1), 1.2 * w) * (0.6 + 0.4 * H(seed + 32, k));
      const rad = Math.min(0.006 * (L / 0.98) * (o.frayScale ?? 1), r0 * 0.28);
      const cg = new THREE.ConeGeometry(rad, len, 6, 1, true); cg.rotateZ(dir < 0 ? Math.PI / 2 : -Math.PI / 2);
      cg.translate(x0 + dir * len * 0.5, bd + Math.cos(a) * r0 * 0.45, Math.sin(a) * r0 * th * 0.45);
      const P = cg.attributes.position, U = cg.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) * uvK, U.getX(i));
      cg.setAttribute('aBrk', new THREE.Float32BufferAttribute(new Float32Array(P.count).fill(0.35), 1));
      parts.push(cg.toNonIndexed());
    }
  };
  if (fr > 0 && b0) addFray(s0, -1);
  if (fr > 0 && b1) addFray(s1, 1);
  if (parts.length > 1) g = mergeGeos(parts); else g = parts[0];
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

function mergeGeos(list) {   // giữ pháp tuyến sẵn có (không tính lại → không bị mặt phẳng / vân chữ V)
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), brk = new Float32Array(n); let o = 0;
  for (const g of list) {
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2); if (g.attributes.aBrk) brk.set(g.attributes.aBrk.array, o);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('aBrk', new THREE.BufferAttribute(brk, 1));
  return out;
}

/** đặt một mesh dọc +X (đuôi ở gốc) vào đoạn tail → tip trong không gian cha; up = hướng "rộng" của dằm (mặc định nhìn về +z). */
export function alignAlong(obj, tail, tip, face = new THREE.Vector3(0, 0, 1)) {
  const a = new THREE.Vector3().subVectors(tip, tail).normalize();
  const z = face.clone().sub(a.clone().multiplyScalar(face.dot(a))).normalize();
  const y = new THREE.Vector3().crossVectors(z, a).normalize();
  obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, y, z));
  obj.position.copy(tail);
  return obj;
}

/** splinterMesh(ctx, { length, width, from, to, name, material }) → Mesh dằm (dọc +X), castShadow. */
export function splinterMesh(ctx, o = {}) {
  const m = new THREE.Mesh(splinterGeometry(o), o.material || woodMaterial(ctx, o));
  m.name = o.name || 'dam_go'; m.castShadow = true; m.receiveShadow = true;
  return m;
}

/** mảnh gỗ thô (S13): hộp bo cạnh cùng vật liệu gỗ, 3–4 xơ dựng ở mép. Kích thước w×h×d (đơn vị cảnh). */
export function plankMesh(ctx, o = {}) {
  const w = o.w ?? 6, h = o.h ?? 1.2, d = o.d ?? 3, r = o.r ?? 0.04;   // bo cạnh ≤ 0,5 mm
  const grp = new THREE.Group(); grp.name = o.name || 'van_go';
  const shape = new THREE.Shape(); const hw = w / 2 - r, hd = d / 2 - r;
  shape.moveTo(-hw, -d / 2); shape.lineTo(hw, -d / 2); shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -hd); shape.lineTo(w / 2, hd);
  shape.quadraticCurveTo(w / 2, d / 2, hw, d / 2); shape.lineTo(-hw, d / 2); shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, hd); shape.lineTo(-w / 2, -hd);
  shape.quadraticCurveTo(-w / 2, -d / 2, -hw, -d / 2);
  const g = new THREE.ExtrudeGeometry(shape, { depth: h - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 4 });
  g.rotateX(-Math.PI / 2); g.translate(0, r, 0);
  // uv theo mặt trên: X dọc thớ
  const P = g.attributes.position, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / w * 2, (P.getZ(i) + P.getY(i) * 0.6) / d * 0.5);
  g.computeVertexNormals();
  const mat = o.material || woodMaterial(ctx, { rim: 0.2, repeat: [1, 1] });
  const body = new THREE.Mesh(g, mat); body.name = grp.name + '_than'; body.castShadow = body.receiveShadow = true; grp.add(body);
  // đầu phải (+x) là mặt cưa thô: 4 xơ dựng dài 2–4 mm chĩa ra khỏi đầu gỗ
  for (let k = 0; k < (o.fibers ?? 4); k++) {
    const fl = 0.2 + 0.2 * H(401, k);
    const fm = splinterMesh(ctx, { length: fl, width: fl / 6, seed: 40 + k, material: mat, frayed: 0, broken0: false });
    const y = h * (0.2 + 0.6 * H(402, k)), z = (H(403, k) - 0.5) * d * 0.8;
    alignAlong(fm, new THREE.Vector3(w / 2 - 0.03, y, z), new THREE.Vector3(w / 2 + fl * 0.9, y + fl * 0.35 * (H(404, k) - 0.3), z + fl * 0.2 * (H(405, k) - 0.5)));
    fm.name = grp.name + '_xo' + k; grp.add(fm);
  }
  return grp;
}

// ---------------- THẾ GIỚI MẶT CẮT (S02–S12) ----------------
// Đơn vị mét-cảnh của kit/anatomy (khối rộng 2,4). Mặt cắt ở z = Z1 = 0,3, nhìn về +z. y lên.
export const SECTION = Object.freeze({
  entryX: -0.12,            // x chỗ dằm cắm trên mép mặt cắt
  angle: 25,                // độ so với pháp tuyến da (mũi lệch sang +x)
  depth: 0.74,              // phần dằm nằm dưới da (dọc trục) — ứng với "2,4 mm" (minh hoạ, F01)
  stub: 0.24,               // phần nhô trên da trước khi gãy (S01–S03)
  breakAt: 0.30,            // chỗ gãy, tính từ mặt da dọc trục (phần còn lại nằm dưới da)
  width: 0.082,             // ≤ 1/9 chiều dài
  zLift: 0.045,             // dời dằm ra trước mặt cắt (z) — không dùng rãnh 'dent' của kit nữa
  layers: { corneum: 0.06, epidermis: 0.09, dermis: 0.62, fat: 0.42, muscle: 1.10 },   // cơ dày: đáy khối luôn ngoài khung
});

export const SECTION_TOP = Object.values(SECTION.layers).reduce((a, b) => a + b, 0);   // y mặt da (≈ 2,29)
// buồng mủ (DUYET mục 2): bán trục 0,16 (dọc trục dằm) × 0,125, tâm trên trục cách mũi 0,05 về phía thân; vách 0,035 #B5261C
export const CHAMBER = Object.freeze({ along: 0.16, across: 0.125, deep: 0.055, offset: 0.08, wall: 0.035 });   // offset 0,08 (thay 0,05): đáy buồng không lấn lớp mỡ
const SWELL_X = (SECTION.entryX + (SECTION.entryX + Math.sin(SECTION.angle * D2R) * (SECTION.depth - CHAMBER.offset))) / 2;

// hành trình dằm đi NGƯỢC ra (dọc trục, đơn vị cảnh) theo giờ phim
export function splinterOut(T) {
  const B = BEATS, st = 0.065;
  let v = 0.016 * ss(B.nichtNur - 0.05, B.nichtNur + 0.12, T);
  for (let i = 0; i < 3; i++) v += st * ss(B.kolben[i] - 0.14, B.kolben[i] + 0.06, T);   // mỗi nấc đi trong 0,2 s rồi dừng
  v += 0.035 * ss(B.band, B.durch0 - 0.1, T);                         // băng chuyền biểu bì (chậm, đều)
  v += 0.16 * ss(B.durch - 0.55, B.durch + 0.05, T);                  // chọc thủng vòm (đầu dằm nhô ≥ 90 px ở S11)
  return v;
}

export const SECTION_SPEC = (o = {}) => {
  const S = SECTION, B = BEATS;
  return {
    seed: 11,
    block: { layers: S.layers, relief: 0.7, size: { w: 3.6, d: o.depthD ?? 3.0 }, dermisColor: PAL.dermis, papillae: { amp: 0.045, scale: 1 },
      skin: { tone: PAL.skinLight, pores: 1, wetness: 0.18, dir: [0, 0, 1], scale: 0.22 } },
    sweat: [{ x: -0.78, seed: 19, name: 'sweat_gland_1' }, { x: 0.86, seed: 23, name: 'sweat_gland_2' }],
    foreign: { type: 'splinter', entry: [S.entryX], angle: S.angle, depth: S.depth, length: S.depth + S.stub, width: S.width, t0: -3, t1: -2, seed: 913,
      dent: { radius: 0.12, depth: 0.02, rim: 0 } },
    abscess: { radius: 0.16, t0: B.abscess0, t1: B.hydraulik + 3.4, glow: 0.12, embed: 0.1 },
    inflame: { t0: B.notfall - 0.2, t1: B.hydraulik, amount: [0, 4], radius: 0.36, color: '#D8402F', skinColor: '#F0705E' },
    swell: { at: [SWELL_X, 0.3 - 0.05], t0: B.hydraulik, t1: B.hydraulik + 3.4, height: 0.14, radius: 0.34, face: false },   // DUYET mục 6: đỉnh giữa lỗ cắm và tâm buồng   // face: false — mặt cắt không phồng ra (che thân dằm)
    vessels: { seed: 7, face: { embed: 0.3 }, layers: ['dermis', 'fat'], levels: 3, spacing: 0.44,
      branchProb: [1, 0.9, 0.75, 0.6], maxLen: [1.4, 0.9, 0.4, 0.2], ratio: 0.52, branchUpBias: 1.3, rise: 1.0,
      capillaries: { radius: 0.0032, twigs: 3, depth: 0.3, spacing: 0.09, length: [0.05, 0.1] },
      trunks: [{ kind: 'artery', radius: 0.04, layer: 'fat', at: 0.78, wander: 0.012 }, { kind: 'vein', radius: 0.048, layer: 'fat', at: 0.42, wander: 0.012 }],
      pulse: { artery: 0.7, vein: 0.2, capillary: 0, waves: 0.7, speed: 1.0 }, arteryColor: PAL.artery, veinColor: PAL.vein, capillaryColor: '#B22A2E' },
    shade: { rim: 0.42, shadow: 0.45, depth: 0.55, edge: 0.4, mottle: 0.22, mottleScale: 7, lighten: 0.6, focusR: 0.5 },
    focus: 'abscess',
    ...o,
  };
};

/**
 * createSection(ctx, o) → sec
 *   o.spec: ghi đè SECTION_SPEC (ít khi cần) · o.inflame(T) / o.glow(T) / o.swell(T): ghi đè đường cong theo giờ phim
 * sec = { anat, block, splinter (nhóm dằm, dời theo splinterOut), body (mesh phần dưới da), stub (mesh phần nhô — cảnh S03 có thể
 *         dời/xoay nó; mặc định hiện tới BEATS.snap rồi ẩn), abscess, axis (Vector3 hướng ra khỏi da dọc trục dằm),
 *         update(T), anchors(T) → { splinter_tip, splinter_mid, splinter_top, abscess, skin_entry, block_face, dermis_label },
 *         physics(), focusAt(T), subject (hộp chủ thể mặc định) }
 */
export async function createSection(ctx, o = {}) {
  const s = ctx.state;
  s.soft = s.soft || await createSoft(ctx);
  const soft = s.soft;
  const spec = SECTION_SPEC(o.spec || {});
  spec.block.materials = {
    corneum: soft.tissue({ type: 'epidermis', color: PAL.corneum, wet: 0.55, bump: 0.6, scale: 1.4 }),
    fat: soft.tissue({ type: 'fat', color: '#DE8E34', wet: 1, bump: 0.5 }),          // DUYET mục 2: mỡ dịu hơn mủ
  };
  const anat = await buildAnatomy(ctx, spec);
  const block = anat.block, f = anat.foreign, plan = f.plan, Z1 = block.Z1;
  ridgePatch(block.materials.skin);                         // vân tay (gờ song song bước 0,14 u)
  const apron = o.surface ? surfaceApron(ctx, block, spec, plan) : null;   // S11–S12: da phủ trước mặt cắt → không lộ mặt cắt khi nhìn từ trên
  // --- dằm gỗ: MỘT khối liền trước BEATS.snap (thân + phần nhô dùng chung pháp tuyến, khớp không lộ); sau snap: 2 mặt gãy có xơ
  const tail = new THREE.Vector3(...plan.tail).add(new THREE.Vector3(0, 0, SECTION.zLift)), tip = new THREE.Vector3(...plan.tip).add(new THREE.Vector3(0, 0, SECTION.zLift));
  const L = tail.distanceTo(tip), NSEG = 64, sBreak = Math.round(((SECTION.stub + SECTION.breakAt) / L) * NSEG) / NSEG;
  const wood = woodMaterial(ctx, { rim: 0.55 });
  const place = new THREE.Object3D(); alignAlong(place, tail, tip); place.updateMatrix();
  const G = { length: L, width: SECTION.width, thick: 0.75, seed: 913, uvK: 1.4, seg: NSEG };
  const whole = splinterGeometry({ ...G, from: 0, to: 1, broken0: true });
  const [stubClean, bodyClean] = splitGeo(whole, sBreak * L);
  const bodyBroken = splinterGeometry({ ...G, from: sBreak, to: 1, broken0: true, seg: Math.round(NSEG * (1 - sBreak)) });
  const stubBroken = splinterGeometry({ ...G, from: 0, to: sBreak, broken0: true, broken1: true, seg: Math.round(NSEG * sBreak) });
  for (const g of [stubClean, bodyClean, bodyBroken, stubBroken]) { g.applyMatrix4(place.matrix); g.computeBoundingSphere(); g.computeBoundingBox(); }
  // foreign.update() ghi đè mesh.position → hình học đã nướng phép đặt (mesh ở gốc nhóm)
  const body = f.mesh; body.geometry.dispose(); body.geometry = bodyClean; body.material = wood;
  body.position.set(0, 0, 0); body.quaternion.identity();
  const stub = new THREE.Mesh(stubClean, wood); stub.name = 'splinter_stub'; stub.castShadow = true;
  const stubRoot = new THREE.Group(); stubRoot.name = 'splinter_stub_root'; stubRoot.add(stub);
  anat.group.add(stubRoot);
  const axis = tail.clone().sub(tip).normalize();         // hướng ra khỏi da
  // --- rãnh cũ: khe khép #B23A32 rộng 0,012 u dọc đường cắm (bị dằm che; lộ khi dằm đã rời chỗ)
  const slit = (() => {
    const e = new THREE.Vector3(...plan.entry), t = new THREE.Vector3(...plan.tip), n = 40, wv = 0.0095, sd = new THREE.Vector3(-axis.y, axis.x, 0);
    // DUYET_NHAP mục 8: màu của lớp nó đi qua, tối 15 %, rộng ≤ 0,5 bề rộng dằm, mờ hẳn ở lớp sừng
    const pos = [], col = [], idx = [], cDer = new THREE.Color(PAL.dermis).multiplyScalar(0.85), cEpi = new THREE.Color('#EE9C90').multiplyScalar(0.85);
    for (let i = 0; i <= n; i++) { const p = e.clone().lerp(t, i / n);
      const yEpi = block.y('epidermis', p.x, Z1) - SECTION.layers.epidermis, yCor = block.y('corneum', p.x, Z1) - SECTION.layers.corneum;
      const c = cEpi.clone().lerp(cDer, smoothstep(yEpi + 0.01, yEpi - 0.03, p.y)), a = 0.9 * (1 - smoothstep(yCor - 0.03, yCor + 0.005, p.y));
      for (const sg of [-1, 1]) { const q = p.clone().addScaledVector(sd, sg * wv); q.z = block.faceZ(q.x, q.y) + 0.003; pos.push(q.x, q.y, q.z); col.push(c.r, c.g, c.b, a); } }
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.55, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.name = 'ranh_cu'; m.userData.qaIgnore = m.userData.camIgnore = true; block.track?.(m); anat.group.add(m); return m;
  })();
  // --- buồng mủ (thay hình + vật liệu của kit, giữ mesh để physics không đổi): elip mịn, vách vòng 0,035 u
  const ab = anat.abscess;
  const rotZ = Math.atan2(axis.y, axis.x);
  const sph = new THREE.SphereGeometry(1, 72, 48);
  const pusMat = pusMaterial({ opacity: 0.82 });
  ab.mesh.geometry = sph; ab.mesh.material = pusMat; ab.mesh.rotation.set(0, 0, rotZ); ab.mesh.renderOrder = 5; ab.mesh.castShadow = false;
  if (ctx.look?.markBloom) ctx.look.markBloom(ab.mesh);
  if (ab.wall) { ab.wall.geometry = sph; ab.wall.material = soft.tissue({ type: 'dermis', color: '#B5261C', wet: 1, bump: 0.25, scale: 2.2 }); ab.wall.rotation.set(0, 0, rotZ); }
  const tip0 = tip.clone();
  const derMat = block.materials.dermis, derBase = derMat?.color?.clone(), derCalm = derBase ? (() => { const c = derBase.clone(), hsl = {}; c.getHSL(hsl); return c.setHSL(hsl.h, hsl.s * 0.8, hsl.l); })() : null;
  const inflK = o.inflame || keyed([{ t: BEATS.notfall - 0.15, v: 0 }, { t: BEATS.notfall + 0.6, v: 2.2 }, { t: BEATS.kamikaze + 1.5, v: 2.8 }, { t: BEATS.hydraulik, v: 3.2 },
    { t: BEATS.durch0, v: 3.0 }, { t: BEATS.grip + 1.4, v: 0.9 }]);
  const glowK = o.glow || keyed([{ t: BEATS.abscess0, v: 0.12 }, { t: BEATS.nichtNur - 0.05, v: 0.12 }, { t: BEATS.nichtNur + 0.25, v: 0.45 }, { t: BEATS.durch, v: 0.42 }, { t: BEATS.durch + 1.0, v: 0.3 }]);
  const swellK = o.swell || keyed([{ t: BEATS.hydraulik, v: 0 }, { t: BEATS.hydraulik + 3.4, v: 1 }, { t: BEATS.durch0, v: 1 }, { t: BEATS.durch0 + 2.3, v: 0.5 }, { t: BEATS.grip + 1.2, v: 0.15 }]);
  const growK = keyed([{ t: BEATS.abscess0, v: 0 }, { t: BEATS.eiter, v: 0.42 }, { t: BEATS.hydraulik, v: 0.5 }, { t: BEATS.hydraulik + 3.4, v: 1 }, { t: BEATS.durch0, v: 1.0 }, { t: BEATS.durch0 + 0.95, v: 0.45 }, { t: BEATS.grip, v: 0.4 }, { t: BEATS.pull[1] + 0.4, v: 0 }]);   // S11 co ≤ 45 % trước 28,5 s; S12 biến hẳn khi rút
  // hạt mủ trào ở đỉnh vòm (S11–S12): #F2DA58, bán kính 0,03 u, glow 0,30
  let drop = null;
  if (o.surface) {
    drop = new THREE.Mesh(dropGeometry({ radius: 0.03, height: 0.024, foot: 0.55, seed: 4, wobble: 0.06 }), pusMaterial({ opacity: 1, color: PAL.pus, glow: 0.3 }));
    drop.name = 'hat_mu'; drop.castShadow = true; drop.visible = false; drop.userData.qaIgnore = true; ctx.scene.add(drop);
    if (ctx.look?.markBloom) ctx.look.markBloom(drop);
  }
  const tmp = new THREE.Vector3();
  const sec = {
    anat, block, splinter: f.group, body, stub, stubRoot, slit, abscess: ab, axis, tail, tip, length: L, sBreak, wood, apron, drop, pusMaterial: pusMat,
    subject: { center: [0.1, block.top(0, Z1) - 0.38, Z1], size: [1.1, 0.95, 0.3] },
    out: 0,
    update(T) {
      anat.update(T);
      const inf = inflK(T); block.setInflame(inf, inf * 0.5 * (o.flushBoost ?? 1));
      // DUYET_NHAP mục 10: trước BEATS.notfall trung bì màu thường, giảm bão hoà 20 % → đổi màu ở „Notfall“ thấy rõ
      if (derMat) derMat.color.copy(derCalm).lerp(derBase, ss(BEATS.notfall - 0.1, BEATS.notfall + 0.5, T));
      block.setMorph('swell', swellK(T));
      const out = splinterOut(T); this.out = out;
      f.group.position.copy(axis).multiplyScalar(out);
      // khe cũ chỉ hiện phần từ mặt da tới đầu gãy hiện tại (phía dưới mũi dằm đã được mủ lấp)
      { const dl = Math.max(0, SECTION.breakAt - out + 0.02) / SECTION.depth, n = 40; slit.geometry.setDrawRange(0, Math.max(0, Math.min(n, Math.ceil(dl * n))) * 6); }
      const broken = T >= BEATS.snap;
      body.geometry = broken ? bodyBroken : bodyClean; stub.geometry = broken ? stubBroken : stubClean;
      stub.visible = !broken;                               // S03 tự dời stubRoot / đặt stub.visible SAU update để diễn cú gãy
      // buồng mủ: đáy cố định, đỉnh bám mũi dằm (mũi luôn ngập ≥ 0,03 u)
      const k = growK(T), vis = k > 0.01;
      ab.mesh.visible = vis; if (ab.wall) ab.wall.visible = vis;
      const br = 1 + 0.025 * Math.sin(T * 5.03) * k;
      // DUYET_NHAP mục 4: buồng ĐI LÊN theo dằm (tâm bám 0,8 × hành trình), chỉ dài thêm 0,25 × hành trình (≤ 1,6 × cuối S09)
      const A = (CHAMBER.along * k + out * 0.25) * br, C = CHAMBER.across * k * br, D = CHAMBER.deep * Math.max(k, 0.15);
      tmp.copy(tip0).addScaledVector(axis, CHAMBER.offset * k + out * 0.8); tmp.z = Z1;
      ab.mesh.position.copy(tmp); ab.mesh.scale.set(Math.max(A, 1e-3), Math.max(C, 1e-3), D);
      if (ab.wall) { const W = CHAMBER.wall * Math.min(1, k * 2); ab.wall.position.set(tmp.x, tmp.y, Z1 - 0.012); ab.wall.scale.set(Math.max(A + W, 1e-3), Math.max(C + W, 1e-3), D * 0.9); }
      block.setMorph('push', Math.min(1, k));
      pusMat.userData.setGlow(glowK(T));
      if (apron) apron.update(swellK(T));
      if (drop) { const hk = ss(BEATS.durch - 0.02, BEATS.durch + 0.25, T) * (o.dropOff ? 1 - ss(o.dropOff, o.dropOff + 0.2, T) : 1); drop.visible = hk > 0.003;
        if (drop.visible) { const tp = this.anchors(T).splinter_top, x = tp.x + 0.045, z = Z1 + 0.03;
          const y = (apron ? apron.heightAt(x, z) : block.top(x, z) + spec.swell.height * swellK(T)) - 0.005;
          drop.position.set(x, y, z); drop.scale.setScalar(Math.max(0.001, hk)); } }
      wood.userData.setWetY(this.skinY(SECTION.entryX, T) - 0.004);
      this.swellK = swellK(T); this.growK = k;
    },
    /** y mặt da (gồm vòm sưng) tại x trên mép mặt cắt, giờ T */
    skinY(x, T) { const sw = spec.swell, r2 = ((x - sw.at[0]) ** 2 + (Z1 - sw.at[1]) ** 2) / (sw.radius * sw.radius); return block.top(x, Z1) + sw.height * swellK(T) * Math.exp(-r2); },
    anchors(T) {
      const out = splinterOut(T);
      const tipW = tip.clone().addScaledVector(axis, out);
      const topW = tail.clone().addScaledVector(tip.clone().sub(tail), sBreak).addScaledVector(axis, out);
      return {
        splinter_tip: tipW, splinter_top: topW, splinter_mid: tipW.clone().lerp(topW, 0.5),
        abscess: ab.mesh.position.clone(),
        skin_entry: new THREE.Vector3(plan.entry[0], this.skinY(plan.entry[0], T), plan.entry[2]),
        block_face: new THREE.Vector3(...anat.anchors().block_face),
        dermis_label: new THREE.Vector3(tipW.x - 0.30, tipW.y + 0.24, Z1),
        epidermis_label: new THREE.Vector3(topW.x + 0.2, block.y('epidermis', topW.x + 0.2, Z1) - 0.05, Z1),   // gần dằm (không ra ngoài khung ở cỡ cận)
        vessels_artery: anat.anchors().vessels_artery ? new THREE.Vector3(...anat.anchors().vessels_artery) : undefined,
      };
    },
    physics() {
      const p = anat.physics().slice();
      p.push({ name: 'splinter_stub', object: stub, role: 'solid', support: 'fixed', intentional_embed: ['skin_corneum', 'skin_epidermis', 'skin_dermis'], allowOverlapWith: ['skin_corneum', 'skin_epidermis', 'skin_dermis', body.name] });
      for (const d of p) {
        if (d.name === body.name) { d.support = 'fixed'; d.allowOverlapWith = [...new Set([...(d.allowOverlapWith || []), 'abscess', 'abscess_wall', 'skin_corneum', 'splinter_stub'])]; }
        if (d.name === 'abscess_wall' || d.name === 'abscess') d.allowOverlapWith = [...new Set([...(d.allowOverlapWith || []), 'skin_fat', 'skin_dermis', body.name])];
      }
      return p;
    },
    focusAt(T) { return this.anchors(T).splinter_mid; },
    /** z của mặt cắt (có relief) tại (x, y) — vật bám mặt cắt đặt ở faceZ + bán kính */
    faceZ(x, y) { return block.faceZ(x, y); },
    /** thành mạch bán trong (S06): mặt trước opacity op, lòng mạch đỏ #D4202B (vẽ mặt sau của ống) ở lumen */
    setVesselOpacity(op, kinds = ['artery'], lumen = 0.45) {
      const V = anat.vessels; if (!V) return;
      for (const k of kinds) { const m = V.materials[k], me = V.meshes[k]; if (!m) continue; const tr = op < 0.999;
        if (m.transparent !== tr) { m.transparent = tr; m.depthWrite = !tr; m.needsUpdate = true; } m.opacity = op; if (me) me.renderOrder = tr ? 6 : 0;
        if (tr && me && !me.userData.lumen) {
          const lm = new THREE.Mesh(me.geometry, new THREE.MeshStandardMaterial({ color: k === 'vein' ? PAL.vein : PAL.artery, side: THREE.BackSide, roughness: 0.5,
            emissive: new THREE.Color(k === 'vein' ? PAL.vein : PAL.artery), emissiveIntensity: lumen }));
          lm.name = me.name + '_long'; lm.userData.qaIgnore = lm.userData.camIgnore = true; block.track(lm); me.parent.add(lm); me.userData.lumen = lm;
          // lòng mạch đỏ phẳng ngay trước mặt cắt (mặt sau của ống nằm sau mặt mô nên bị che): dải ±0,92 r dọc đường tâm thân mạch
          const tr = this.trunk(k);
          if (tr) { const P = tr.points, pos = [], idx = [];
            for (let i = 0; i < P.length; i++) { const a0 = P[Math.max(0, i - 1)], a1 = P[Math.min(P.length - 1, i + 1)]; const dx = a1[0] - a0[0], dy = a1[1] - a0[1], dl = Math.hypot(dx, dy) || 1;
              for (const sg of [-1, 1]) { const x = P[i][0] - dy / dl * sg * tr.r0 * 0.92, y = P[i][1] + dx / dl * sg * tr.r0 * 0.92; pos.push(x, y, block.faceZ(x, y) + 0.003); } }
            for (let i = 0; i < P.length - 1; i++) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
            const rb = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: k === 'vein' ? PAL.vein : PAL.artery, roughness: 0.5, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide,
              emissive: new THREE.Color(k === 'vein' ? PAL.vein : PAL.artery), emissiveIntensity: lumen, polygonOffset: true, polygonOffsetFactor: -1 }));
            rb.name = me.name + '_long_phang'; rb.renderOrder = 2; rb.userData.qaIgnore = rb.userData.camIgnore = true; me.parent.add(rb); }
        }
      }
    },
    /** đường tâm mạch: { kind, level, points:[[x,y,z]], r0, r1 } — thân động mạch: sec.trunk('artery') */
    trunk(kind = 'artery') { const V = anat.vessels; return V ? V.centerlines.find((c) => c.kind === kind && c.level === 0) : null; },
  };
  // chặn NaN / Inf ở điểm ảnh đầu ra của mọi vật liệu thế giới mặt cắt: một điểm ảnh NaN (shader mạch của kit ở vài pha xung)
  // bị DOF/bloom của post lan thành ô đen ~100 px (lỗi T ≈ 8,4 / 9,2 s). Vá cuối shader, giữ hook cũ.
  ctx.scene.traverse((m) => { if (m.isMesh) for (const mt of [].concat(m.material)) nanGuard(mt); });
  sec.update(o.T0 ?? 2);
  return sec;
}

/** vá vật liệu: điểm ảnh NaN/Inf → màu mô trung tính (không lan qua post). Gọi được nhiều lần (chỉ vá một lần). */
export function nanGuard(m) {
  if (!m || m.userData?.nanGuard || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshBasicMaterial || m.isShaderMaterial)) return m;
  if (m.isShaderMaterial) return m;
  const ob = m.onBeforeCompile, ok = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (ob) ob.call(this, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace(/}\s*$/, `  if (any(isnan(gl_FragColor)) || any(isinf(gl_FragColor))) gl_FragColor = vec4(0.55, 0.12, 0.10, 1.0);
}`);
  };
  m.customProgramCacheKey = () => (ok ? ok.call(m) : '') + '|nan';
  m.userData.nanGuard = true; m.needsUpdate = true;
  return m;
}

/** tách hình (không index) theo mặt phẳng x = xs (hệ dọc +X): [tam giác có trọng tâm x < xs, phần còn lại] — giữ nguyên pháp tuyến */
function splitGeo(g, xs) {
  const P = g.attributes.position, n = P.count / 3, A = [], B = [];
  for (let t = 0; t < n; t++) { const cx = (P.getX(3 * t) + P.getX(3 * t + 1) + P.getX(3 * t + 2)) / 3; (cx < xs ? A : B).push(t); }
  const pick = (list) => {
    const out = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes)) {
      const sz = attr.itemSize, arr = new Float32Array(list.length * 3 * sz);
      list.forEach((t, k) => { for (let v = 0; v < 3; v++) for (let c = 0; c < sz; c++) arr[(k * 3 + v) * sz + c] = attr.array[(3 * t + v) * sz + c]; });
      out.setAttribute(name, new THREE.BufferAttribute(arr, sz));
    }
    return out;
  };
  return [pick(A), pick(B)];
}

/**
 * pusMaterial({ color, core, rim, opacity, glow }) — mủ mịn (DUYET mục 2): thân #F5E06A, lõi sáng #FFFBE0 theo hướng nhìn thẳng,
 * mép hổ phách #D9A441 + vệt sáng mép trong #FFB199; glow đặt theo t qua material.userData.setGlow(g). Không vân rạn, không mặt đa giác.
 */
export function pusMaterial(o = {}) {
  const op = o.opacity ?? 0.82;
  const m = new THREE.MeshPhysicalMaterial({ color: o.color || '#F5E06A', roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12,
    sheen: 0.3, sheenColor: new THREE.Color('#FFF6C8'), transparent: op < 1, opacity: op, depthWrite: true });
  const U = { uGlow: { value: o.glow ?? 0.12 }, uCore: { value: new THREE.Color(o.core || '#FFFBE0') }, uRimC: { value: new THREE.Color(o.rim || '#D9A441') }, uEdge: { value: new THREE.Color('#FFB199') } };
  m.userData.u = U; m.userData.setGlow = (g) => { U.uGlow.value = g; };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = 'uniform float uGlow; uniform vec3 uCore, uRimC, uEdge;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { float fc = abs(dot(normalize(normal), normalize(vViewPosition)));
    vec3 g = mix(uRimC, diffuseColor.rgb, smoothstep(0.2, 0.7, fc)); g = mix(g, uCore, smoothstep(0.9, 1.0, fc));
    totalEmissiveRadiance += g * uGlow * (0.45 + 0.9 * smoothstep(0.5, 1.0, fc));
    totalEmissiveRadiance += uEdge * 0.35 * (1.0 - smoothstep(0.08, 0.22, fc)) * smoothstep(0.0, 0.05, fc); }`);
  };
  m.customProgramCacheKey = () => 'splinter_pus_v2';
  return m;
}

/** gờ vân tay trên mặt da: bump thủ tục (đạo hàm màn hình), bước 0,14 u, cung nhẹ — vá vật liệu skin của khối (giữ hook cũ). */
export function ridgePatch(m, o = {}) {
  if (!m || m.userData.ridged) return m;
  const step = o.step ?? 0.14, amp = o.amp ?? 6, f = (v) => Number(v).toFixed(5);
  // pha: 'lines' = gờ song song theo z, cung nhẹ (mặt da khối) · 'arcs' = vòng cung đồng tâm quanh o.center (đầu ngón, cm)
  const phase = o.mode === 'arcs'
    ? `length((vRidgeW - vec3(${o.center.map(f).join(',')})) * vec3(1.0, ${f(o.squash ?? 0.72)}, 1.0))`
    : `(vRidgeW.z + 0.10 * sin(vRidgeW.x * 2.6) + 0.22 * vRidgeW.x * vRidgeW.x)`;
  const crease = o.crease ? `hR -= ${f(o.crease.depth ?? 0.03)} * exp(-pow((vRidgeW.y - ${f(o.crease.y)}) / ${f(o.crease.w ?? 0.04)}, 2.0));` : '';
  const creaseCol = o.crease ? `diffuseColor.rgb *= 1.0 - 0.28 * exp(-pow((vRidgeW.y - ${f(o.crease.y)}) / ${f((o.crease.w ?? 0.04) * 0.8)}, 2.0));` : '';
  const ob = m.onBeforeCompile, ok = m.customProgramCacheKey, key = JSON.stringify([o.mode, o.center, step, amp, o.crease]);
  m.onBeforeCompile = function (sh, r) {
    if (ob) ob.call(this, sh, r);
    sh.vertexShader = 'varying vec3 vRidgeW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vRidgeW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vRidgeW;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n  ${creaseCol}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { float ph = ${phase} * ${(2 * Math.PI / step).toFixed(4)};
    float hR = ${(amp * 0.0016 * (o.unit ?? 1)).toFixed(6)} * (0.5 + 0.5 * sin(ph)); ${crease}
    vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float dhx = dFdx(hR), dhy = dFdy(hR);
    vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
    vec3 grd = sign(det) * (dhx * r1 + dhy * r2);
    normal = normalize(abs(det) * normal - grd); }`);
  };
  m.customProgramCacheKey = () => (ok ? ok.call(m) : '') + '|ridge3' + key;   // chèn SAU khối pháp tuyến của soft (SOFT_TRI ghi đè normal)
  m.userData.ridged = true; m.needsUpdate = true;
  return m;
}

/** tấm da phủ TRƯỚC mặt cắt (z từ Z1 tới Z1 + 2,6): cùng cao độ mặt da, cùng sưng / lõm → nhìn từ trên thấy "cảnh quan da" liền. */
function surfaceApron(ctx, block, spec, plan) {
  const X0 = block.X0, X1 = block.X1, Z1 = block.Z1, D = 2.6, NX = 220, NZ = 160;
  const sw = { at: spec.swell.at, r: spec.swell.radius ?? 0.34, h: spec.swell.height ?? 0.14 };
  const dn = { at: [plan.entry[0], Z1 - 0.02], r: spec.foreign.dent?.radius ?? 0.12, h: spec.foreign.dent?.depth ?? 0.02 };
  const g = new THREE.PlaneGeometry(X1 - X0, D, NX, NZ); g.rotateX(-Math.PI / 2); g.translate((X0 + X1) / 2, 0, Z1 + D / 2 - 0.004);
  const P = g.attributes.position, base = new Float32Array(P.count), a = new Float32Array(P.count * 2);
  const inf = spec.inflame, iat = [(plan.entry[0] + plan.tip[0]) / 2, Z1];   // = tâm viêm của khối (anatomy.js)
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); base[i] = block.top(x, z);
    const r2 = ((x - iat[0]) ** 2 + ((z - iat[1]) * 0.8) ** 2) / ((inf.radius ?? 0.36) ** 2); a[i * 2 + 1] = 1.1 * 0.92 * Math.exp(-r2); }
  g.setAttribute('aSoft', new THREE.BufferAttribute(a, 2));
  const m = new THREE.Mesh(g, block.materials.skin); m.name = 'skin_apron'; m.receiveShadow = true; m.castShadow = false; m.userData.camIgnore = true;
  ctx.scene.add(m);
  const fieldAt = (x, z, k) => { const r2 = ((x - sw.at[0]) ** 2 + (z - sw.at[1]) ** 2) / (sw.r * sw.r), d2 = ((x - dn.at[0]) ** 2 + (z - dn.at[1]) ** 2) / (dn.r * dn.r);
    return sw.h * k * Math.exp(-r2) - dn.h * Math.exp(-d2); };
  let lastK = -1;
  return {
    mesh: m,
    heightAt(x, z) { return block.top(x, z) + fieldAt(x, z, Math.max(0, lastK)); },
    update(k) {
      if (Math.abs(k - lastK) < 1e-5) return; lastK = k;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, base[i] + fieldAt(x, z, k)); }
      P.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
    },
  };
}

/** config chuẩn cho cảnh mặt cắt: export const config = SECTION_CONFIG({ fStop: 9 }) */
export function SECTION_CONFIG(o = {}) {
  return {
    look: { preset: 'macro_wet' },
    post: { dof: { focus: (t, ctx) => ctx.state.focusPoint, fStop: o.fStop ?? 9 }, ao: { intensity: 0.9, radius: 0.09, radius2: 0.022 }, grain: 0.005, ...(o.post || {}) },
    camera: { preset: 'drift', subject: { center: [0.1, SECTION_TOP - 0.38, 0.3], size: [1.1, 0.95, 0.3] }, target: [0.1, SECTION_TOP - 0.38, 0.3], near: 0.02, far: 80, ...(o.camera || {}) },
    subject: (t, ctx) => ctx.state.subjectBox,
    physics: (ctx) => (ctx.state.sec ? ctx.state.sec.physics() : []),
  };
}

/** khởi tạo chuẩn trong setup của cảnh mặt cắt: s.sec, s.focusPoint, s.subjectBox */
export async function setupSection(ctx, o = {}) {
  const s = ctx.state;
  s.sec = await createSection(ctx, o);
  const sb = o.subject || s.sec.subject;
  s.subjectBox = [[sb.center[0] - sb.size[0] / 2, sb.center[1] - sb.size[1] / 2, sb.center[2] - sb.size[2] / 2], [sb.center[0] + sb.size[0] / 2, sb.center[1] + sb.size[1] / 2, sb.center[2] + sb.size[2] / 2]];
  s.focusPoint = s.sec.focusAt(filmT(ctx, 0)).clone();
  ctx.camera.near = 0.02; ctx.camera.far = 80;
  return s.sec;
}

// ---------------- NGÓN TAY (S01, S13) ----------------
// Đơn vị cm (unitScale 0,01). Ngón trỏ dựng đứng nghiêng 8°, mặt gan quay về máy (+z); đệm đầu ngón ở gốc toạ độ.
// DUYET mục 1: dằm nhô 4,5 mm, rộng 0,75 mm, ngập 2,4 mm; hình chiếu phần nhô ≥ 170 px chếch lên-trái 35–50° (lean) → nghiêng 62° so với pháp tuyến
// mô hình ngón rộng ≈ 2 cm → ở 660 px là ≈ 32 px/mm (không phải 42): để đạt hình chiếu ≥ 170 px × ≥ 28 px cần nhô 6 mm × rộng 0,9 mm (tỉ lệ 1 : 9,3)
export const FINGER = Object.freeze({ stub: 0.60, buried: 0.24, width: 0.09, angle: 66, lean: 42, tilt: 8, padY: 12 });   // cm; đệm ngón ở (0, padY, 0) — trên sàn studio
export const FINGER_CAM = Object.freeze({ fill: 0.8, azim: 18, elev: 12, fStop: 16, fov: 30, maxBlur: 4 });   // DUYET: đầu ngón rộng ≈ 660 px, f/16, maxBlur 4 px
export const FINGER_SUBJECT = Object.freeze({ center: [0, 11.6, 0.2], size: [2.0, 3.0, 1.6] });

export function FINGER_CONFIG(o = {}) {
  return {
    look: { preset: 'studio_soft', unitScale: 0.01, subject: { center: [0, 11.5, 0], radius: 2.2 } },
    post: { dof: { focus: (t, ctx) => ctx.state.focusPoint, fStop: FINGER_CAM.fStop, maxBlur: FINGER_CAM.maxBlur }, ao: { intensity: 0.6 }, grain: 0.005, ...(o.post || {}) },
    camera: { subject: { ...FINGER_SUBJECT }, target: 'dam_dau', near: 0.3, far: 3000, ...(o.camera || {}) },
    physics: (ctx) => ctx.state.physics || { metersPerUnit: 0.01, objects: [] },
  };
}

/**
 * createFinger(ctx, o) → { hand, splinter, flush, pad (Vector3 hệ cảnh), tipW, entryW, normal, setFlush(a), anchors(), physics }
 * Ngón trỏ phải, tư thế 'point', ending 'fade'. Dằm nhô FINGER.stub cm, nghiêng FINGER.angle° so với pháp tuyến da.
 */
export async function createFinger(ctx, o = {}) {
  const s = ctx.state;
  s.soft = s.soft || await createSoft(ctx);
  const { createModelHand } = await import('../../characters/model_hand.js');
  const hand = await createModelHand(ctx, { side: 'right', soft: s.soft, tone: o.tone || PAL.skinMid, name: o.name || 'ngon_tro', ending: 'fade' });
  ctx.scene.add(hand.group);
  hand.group.traverse((m) => { if (m.isMesh) m.userData.camIgnore = true; });
  hand.setPose('point');
  hand.group.updateMatrixWorld(true);
  // trục ngón trỏ (đốt xa) + pháp tuyến gan ngón tại đệm
  const pad = hand.pad('index'), h3 = hand.point('index3', hand.head('index3')), t3 = hand.point('index3', hand.tail('index3'));
  const h2 = hand.point('index2', hand.head('index2'));
  const dir = t3.clone().sub(h2).normalize();
  const proj = h3.clone().add(dir.clone().multiplyScalar(pad.clone().sub(h3).dot(dir)));
  const palm = pad.clone().sub(proj).normalize();
  const Bs = new THREE.Matrix4().makeBasis(dir, palm, new THREE.Vector3().crossVectors(dir, palm).normalize());
  const up = new THREE.Vector3(Math.sin(-FINGER.tilt * D2R), Math.cos(FINGER.tilt * D2R), 0), front = new THREE.Vector3(0, 0, 1);
  const fr = front.clone().sub(up.clone().multiplyScalar(front.dot(up))).normalize();
  const Bt = new THREE.Matrix4().makeBasis(up, fr, new THREE.Vector3().crossVectors(up, fr).normalize());
  const R = new THREE.Matrix4().multiplyMatrices(Bt, Bs.clone().invert());
  hand.group.quaternion.setFromRotationMatrix(R);
  hand.group.updateMatrixWorld(true);
  const padW = hand.pad('index').applyMatrix4(hand.group.matrixWorld);
  // đệm ngón về gốc; điểm cắm hơi dưới đỉnh đệm
  hand.group.position.sub(padW).add(new THREE.Vector3(0, FINGER.padY, 0));
  hand.group.updateMatrixWorld(true);
  const entry = hand.pad('index').applyMatrix4(hand.group.matrixWorld).add(new THREE.Vector3(0, -0.15, 0));
  // pháp tuyến da tại điểm cắm ≈ fr (mặt gan quay về máy)
  const n = fr.clone();
  const ang = FINGER.angle * D2R;
  // nghiêng về phía trên-trái FINGER.lean° so với phương đứng (trong mặt phẳng khung) → phần nhô chiếu dài trên khung
  const side = new THREE.Vector3().crossVectors(up, n).normalize();
  const lean = up.clone().multiplyScalar(Math.cos(FINGER.lean * D2R)).addScaledVector(side, -Math.sin(FINGER.lean * D2R)).normalize();
  const outDir = n.clone().multiplyScalar(Math.cos(ang)).addScaledVector(lean, Math.sin(ang)).normalize();
  const buried = FINGER.buried, stubL = FINGER.stub;
  const sp = splinterMesh(ctx, { length: buried + stubL, width: FINGER.width, seed: 913, name: 'dam_dau', from: 0, to: 1, uvK: 3.2, frayed: 3, taperStart: FINGER.stub / (FINGER.stub + FINGER.buried) + 0.04, frayScale: 0.07 / 0.98 * 0.69 / 0.069, rim: 0.45 });
  sp.castShadow = false;                                     // bóng thật quá gắt (nét thứ hai chữ "L") → bóng mềm decal ≤ 35 %
  const tail = entry.clone().addScaledVector(outDir, stubL), tipP = entry.clone().addScaledVector(outDir, -buried);
  alignAlong(sp, tail, tipP, n.clone());                    // mặt rộng của dằm quay về máy (rộng 0,75 mm ≥ 28 px)
  ctx.scene.add(sp);
  // quầng ửng quanh chỗ cắm (decal trong suốt, không ghi depth)
  const { canvas, g } = makeCanvas(256, 256);
  const grd = g.createRadialGradient(128, 128, 8, 128, 128, 126);
  grd.addColorStop(0, 'rgba(240,112,94,0.85)'); grd.addColorStop(0.45, 'rgba(240,112,94,0.45)'); grd.addColorStop(1, 'rgba(240,112,94,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  const fm = new THREE.MeshBasicMaterial({ map: ctx.canvasTexture(canvas, { srgb: true }), transparent: true, depthWrite: false, opacity: 0.55,
    polygonOffset: true, polygonOffsetFactor: -4, blending: THREE.MultiplyBlending, premultipliedAlpha: true, toneMapped: false });
  fm.blending = THREE.NormalBlending;
  const flush = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), fm);
  flush.position.copy(entry).addScaledVector(n, 0.02); flush.lookAt(entry.clone().add(n.clone().multiplyScalar(5)));
  flush.name = 'quang_ung'; flush.renderOrder = 5; flush.userData.qaIgnore = flush.userData.camIgnore = flush.userData.lookIgnore = true;
  ctx.scene.add(flush);
  // bóng mềm của phần nhô trên da: vệt elip mờ dọc hình chiếu, lệch phải-dưới (key trên-trái), độ đục 0,3, mép mềm
  const sh = makeCanvas(256, 64); const sg = sh.g.createRadialGradient(128, 32, 2, 128, 32, 120);
  sg.addColorStop(0, 'rgba(60,20,12,0.9)'); sg.addColorStop(0.5, 'rgba(60,20,12,0.45)'); sg.addColorStop(1, 'rgba(60,20,12,0)'); sh.g.fillStyle = sg; sh.g.fillRect(0, 0, 256, 64);
  const shM = new THREE.MeshBasicMaterial({ map: ctx.canvasTexture(sh.canvas, { srgb: true }), transparent: true, depthWrite: false, opacity: 0.3, polygonOffset: true, polygonOffsetFactor: -6, toneMapped: false });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(stubL * 1.05, stubL * 0.32), shM);
  const ld = lean.clone().sub(n.clone().multiplyScalar(lean.dot(n))).normalize();
  shadow.position.copy(entry).addScaledVector(ld, stubL * 0.42).addScaledVector(side, 0.05).addScaledVector(up, -0.05).addScaledVector(n, 0.025);
  shadow.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ld, new THREE.Vector3().crossVectors(n, ld).normalize(), n));
  shadow.name = 'bong_dam'; shadow.renderOrder = 6; shadow.userData.qaIgnore = shadow.userData.camIgnore = shadow.userData.lookIgnore = true;
  ctx.scene.add(shadow);
  // vân tay vòng cung (bước 0,45 mm) quanh đệm ngón + 1 nếp gấp đốt dưới đệm
  ridgePatch(hand.skin?.material, { mode: 'arcs', center: [entry.x + 0.05, entry.y + 0.25, entry.z - 0.4], step: 0.045, amp: 1.0, unit: 1.6, crease: { y: entry.y - 1.45, w: 0.035, depth: 0.004 } });
  const f = {
    hand, splinter: sp, flush, shadow, entryW: entry, tipW: tail.clone(), outDir, normal: n, up,
    setFlush(a) { fm.opacity = 0.55 * a; },
    setSplinter(v) { sp.visible = v; shadow.visible = v; },
    anchors() { return { dam_dau: tail.clone().lerp(entry, 0.75) }; },   // gần chân dằm: nét cả dằm lẫn da quanh
    physics: { metersPerUnit: 0.01, objects: [{ name: hand.name || 'ngon_tro', role: 'soft', support: 'fixed' }, { name: 'dam_dau', role: 'solid', support: 'none' }],
      relations: [{ a: 'dam_dau', b: hand.name || 'ngon_tro', type: 'allow_overlap', maxDepthMm: 30 }] },
  };
  s.physics = f.physics;
  return f;
}

// ======================================================================================================================
// TÀI SẢN MỚI (KE_HOACH_CHI_TIET mục 2.4–2.9)
// ======================================================================================================================
const _M4 = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _V = new THREE.Vector3(), _S = new THREE.Vector3();
// ẩn instance: KHÔNG dùng scale 0 (ma trận pháp tuyến suy biến → NaN → ô đen lan qua post) — dời xa + thu rất nhỏ
const HIDDEN = new THREE.Matrix4().compose(new THREE.Vector3(0, -60, -60), new THREE.Quaternion(), new THREE.Vector3(1e-4, 1e-4, 1e-4));

/** icosphere méo theo seed (8 %) + nu lồi thấp (cao 6 % bán kính). r = 1. */
function wbcBodyGeometry(seed, bumps = 12) {
  let g = new THREE.IcosahedronGeometry(1, 3); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const P = g.attributes.position, cs = [];
  for (let k = 0; k < bumps; k++) { const u = H(seed, k) * 2 - 1, a = H(seed + 1, k) * Math.PI * 2, r = Math.sqrt(1 - u * u); cs.push(new THREE.Vector3(r * Math.cos(a), u, r * Math.sin(a))); }
  const v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).normalize();
    let k = 1 + 0.08 * (Math.sin(v.x * 2.3 + seed) * Math.sin(v.y * 1.9 + seed * 0.7) * Math.sin(v.z * 2.1 + 1.3 * seed));
    for (const c of cs) { const d = v.distanceTo(c); k += 0.06 * Math.exp(-(d * d) / 0.035); }
    v.multiplyScalar(k); P.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
/** nhân 3 thuỳ (3 cầu gộp), r ≈ 0,45 thân, lệch tâm 15 %. */
function wbcNucleusGeometry() {
  const parts = [];
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + 0.4; let sg = new THREE.IcosahedronGeometry(0.21, 3); sg.deleteAttribute('normal'); sg.deleteAttribute('uv'); sg = mergeVertices(sg); sg.computeVertexNormals();
    sg.translate(0.15 + 0.17 * Math.cos(a), 0.17 * Math.sin(a), 0.06 * Math.sin(a * 2));
    parts.push(sg.toNonIndexed());
  }
  const link = new THREE.CylinderGeometry(0.08, 0.08, 0.36, 8); link.rotateZ(Math.PI / 2.4); link.translate(0.15, 0, 0);
  parts.push(link.toNonIndexed());
  return mergeGeos(parts);
}
function wbcBodyMaterial(o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color: PAL.wbc, roughness: 0.35, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3,
    sheen: 0.6, sheenColor: new THREE.Color('#FFFFFF'), sheenRoughness: 0.5, transparent: true, opacity: o.opacity ?? 0.8, depthWrite: true,
    emissive: new THREE.Color('#F4F1E4'), emissiveIntensity: 0.34 });   // tự sáng nhẹ: không ngả đào dưới đèn ấm, sáng hơn mỡ
  m.onBeforeCompile = (sh) => {   // bán trong: giữa trong hơn, mép đục hơn → thấy nhân tím qua thân
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>',
      `{ float fr = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition))); diffuseColor.a *= mix(0.86, 1.0, smoothstep(0.1, 0.8, fr)); }
       #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'wbc_body_v2';
  return m;
}

/**
 * createWbc(ctx, { count, radius, leadRadius, variants, name }) → wbc
 *   wbc.set(i, pos, quat, scale, squash = 1, squashAxis)  — đặt con i (squash < 1: ép dẹt theo trục squashAxis hệ thế giới)
 *   wbc.hide(i) · wbc.commit() (gọi sau khi đặt xong mỗi khung)
 *   wbc.lead: Group (thân + nhân) cho con dẫn đầu (× leadRadius/radius); wbc.setLead(pos, quat, squash, squashAxis)
 *   wbc.roll(axisDir, dist, radius) → quaternion lăn không trượt (góc = quãng đường / bán kính)
 * Mặc định: 320 con, r 0,0225 u (đường kính 0,045), dẫn đầu r 0,033 u. Thân `#F4F1E4` bán trong, nhân 3 thuỳ `#B9A7E6`. Không bloom.
 */
export function createWbc(ctx, o = {}) {
  const count = o.count ?? 320, r = o.radius ?? 0.0225, rl = o.leadRadius ?? 0.033, NV = o.variants ?? 4;
  const group = new THREE.Group(); group.name = o.name || 'bach_cau';
  const bodyMat = wbcBodyMaterial(o), nucMat = new THREE.MeshPhysicalMaterial({ color: PAL.wbcNucleus, roughness: 0.45, sheen: 0.4, sheenColor: new THREE.Color('#C8B8FF'), emissive: new THREE.Color('#4A3690'), emissiveIntensity: 0.3 });
  const nucG = wbcNucleusGeometry();
  const per = Math.ceil(count / NV), bodies = [], nucs = [];
  for (let v = 0; v < NV; v++) {
    const bm = new THREE.InstancedMesh(wbcBodyGeometry(70 + v), bodyMat, per); bm.name = group.name + '_than' + v;
    const nm = new THREE.InstancedMesh(nucG, nucMat, per); nm.name = group.name + '_nhan' + v;
    for (const m of [bm, nm]) { m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; m.userData.qaIgnore = true; m.userData.camIgnore = true; m.count = per; group.add(m); }
    bm.renderOrder = 3; bodies.push(bm); nucs.push(nm);
  }
  // con dẫn đầu: mesh riêng
  const lead = new THREE.Group(); lead.name = group.name + '_dan_dau';
  const lb = new THREE.Mesh(wbcBodyGeometry(91, 14), bodyMat); lb.renderOrder = 3; lb.name = lead.name + '_than';
  const ln = new THREE.Mesh(nucG, nucMat); ln.name = lead.name + '_nhan';
  const inner = new THREE.Group(); inner.add(ln, lb); lead.add(inner); inner.scale.setScalar(rl);
  lead.userData.camIgnore = true; lb.castShadow = true;
  group.add(lead); lead.visible = !!o.lead;
  const qsq = new THREE.Quaternion(), zAx = new THREE.Vector3(0, 0, 1), one = new THREE.Vector3(1, 1, 1);
  const hidden = HIDDEN;
  // ép dẹt theo trục thế giới a: M = T · Rsq · S(s,1/√s,1/√s theo a) · Rsq⁻¹ · R
  const sqMat = (pos, quat, sc, squash, axis, out) => {
    out.compose(pos, quat, _S.set(sc, sc, sc));
    if (squash != null && Math.abs(squash - 1) > 1e-4 && axis) {
      qsq.setFromUnitVectors(new THREE.Vector3(1, 0, 0), _V.copy(axis).normalize());
      const R = new THREE.Matrix4().makeRotationFromQuaternion(qsq), Ri = R.clone().invert();
      const k = 1 / Math.sqrt(squash), Sm = new THREE.Matrix4().makeScale(squash, k, k);
      const L = new THREE.Matrix4().compose(new THREE.Vector3(), quat, _S.set(sc, sc, sc));
      out.copy(new THREE.Matrix4().makeTranslation(pos.x, pos.y, pos.z).multiply(R).multiply(Sm).multiply(Ri).multiply(L));
    }
    return out;
  };
  const wbc = {
    group, bodies, nucs, lead, count, radius: r, leadRadius: rl, material: bodyMat, nucleusMaterial: nucMat,
    set(i, pos, quat, scale = 1, squash = 1, axis = null) {
      const v = i % NV, k = Math.floor(i / NV); if (k >= per) return;
      sqMat(pos, quat, r * scale, squash, axis, _M4);
      bodies[v].setMatrixAt(k, _M4); nucs[v].setMatrixAt(k, _M4);
    },
    hide(i) { const v = i % NV, k = Math.floor(i / NV); if (k >= per) return; bodies[v].setMatrixAt(k, hidden); nucs[v].setMatrixAt(k, hidden); },
    hideAll() { for (let i = 0; i < per * NV; i++) this.hide(i); },
    commit() { for (const m of [...bodies, ...nucs]) m.instanceMatrix.needsUpdate = true; },
    setLead(pos, quat, squash = 1, axis = null) {
      lead.visible = true;
      sqMat(pos, quat, 1, squash, axis, _M4); _M4.decompose(lead.position, lead.quaternion, lead.scale);
      if (squash !== 1 && axis) { lead.matrixAutoUpdate = false; lead.matrix.copy(_M4); lead.matrixWorldNeedsUpdate = true; } else lead.matrixAutoUpdate = true;
    },
    roll(dir, dist, rad, out = new THREE.Quaternion()) {   // lăn trên mặt có pháp tuyến ≈ +z (mặt cắt) — trục quay ⟂ hướng đi và pháp tuyến
      const ax = _V.crossVectors(zAx, dir).normalize(); if (ax.lengthSq() < 1e-8) ax.set(0, 1, 0);
      return out.setFromAxisAngle(ax, dist / rad);
    },
  };
  wbc.hideAll(); wbc.commit();
  ctx.scene.add(group);
  return wbc;
}

/**
 * createBacteria(ctx, sec, { count, seed }) — viên nang 0,018 × 0,009 u, 48 con bám 40 % thân dằm phía mũi thành 5–6 cụm, #5FD3A6,
 * emissive 0,25, rung ±4° ở 2–4 Hz. Con của nhóm dằm (đi theo dằm). bact.eatAt[i] = giây phim bị nuốt (Infinity = không);
 * bact.update(T): thu nhỏ về 0 trong 0,3 s sau eatAt. bact.worldPos(i, T) → Vector3 (cho bạch cầu nhắm tới). bact.clusters: tâm cụm (cục bộ).
 */
export function createBacteria(ctx, sec, o = {}) {
  const n = o.count ?? 48, seed = o.seed ?? 515;
  const g = new THREE.CapsuleGeometry(0.0045, 0.009, 4, 10); g.rotateZ(Math.PI / 2);   // dài 0,018 theo x
  const m = new THREE.MeshPhysicalMaterial({ color: PAL.bacteria, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.25, emissive: new THREE.Color(PAL.bacteria), emissiveIntensity: 0.25 });
  const im = new THREE.InstancedMesh(g, m, n); im.name = 'vi_khuan'; im.frustumCulled = false; im.castShadow = true; im.userData.qaIgnore = true; im.userData.camIgnore = true;
  sec.splinter.add(im);
  // dằm (lúc out = 0): tail → tip; vùng mũi 40 %; mặt trước (z +) và hai mép
  const tail = sec.tail, tip = sec.tip, ax = tip.clone().sub(tail).normalize(), side = new THREE.Vector3(-ax.y, ax.x, 0).normalize(), fz = new THREE.Vector3(0, 0, 1);
  const L = sec.length, w = SECTION.width / 2;
  const NC = 6, clusters = [];
  for (let c = 0; c < NC; c++) clusters.push({ s: 0.62 + 0.33 * (c + H(seed, c)) / NC, ang: (H(seed + 1, c) - 0.5) * 2.4 });
  const base = [], eatAt = new Float32Array(n).fill(Infinity);
  for (let i = 0; i < n; i++) {
    const c = clusters[i % NC], s = clamp(c.s + (H(seed + 2, i) - 0.5) * 0.06, 0.6, 0.97);
    const prof = Math.max(0.15, 1 - Math.max(0, s - 0.55) / 0.45);
    const a = c.ang + (H(seed + 3, i) - 0.5) * 1.2;                  // góc quanh trục (0 = mặt trước)
    const rr = w * prof * 1.05 + 0.004;
    const p = tail.clone().addScaledVector(ax, s * L).addScaledVector(fz, Math.cos(a) * rr * 0.9).addScaledVector(side, Math.sin(a) * rr);
    const dir = ax.clone().applyAxisAngle(fz, (H(seed + 4, i) - 0.5) * 2.2);
    base.push({ p, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir), f: 2 + 2 * H(seed + 5, i), ph: H(seed + 6, i) * 6.28, cl: i % NC });
  }
  const wob = new THREE.Quaternion();
  const bact = {
    mesh: im, count: n, eatAt, base, clusters: clusters.map((c) => tail.clone().addScaledVector(ax, c.s * L).addScaledVector(fz, w * 0.9)),
    scaleAt(i, T) { const e = eatAt[i]; return T < e ? 1 : Math.max(0, 1 - (T - e) / 0.3); },
    worldPos(i, T) { return base[i].p.clone().addScaledVector(sec.axis, splinterOut(T)); },
    update(T) {
      for (let i = 0; i < n; i++) {
        const b = base[i], sc = this.scaleAt(i, T);
        if (sc <= 0.001) { im.setMatrixAt(i, HIDDEN); continue; }
        wob.setFromAxisAngle(fz, 4 * D2R * Math.sin(T * b.f * 6.283 + b.ph));
        _Q.copy(wob).multiply(b.q);
        im.setMatrixAt(i, _M4.compose(b.p, _Q, _S.set(sc, sc, sc)));
      }
      im.instanceMatrix.needsUpdate = true;
    },
  };
  bact.update(0);
  return bact;
}

/**
 * createConveyor(ctx, sec, { lanes, speed, spacing, seed }) — băng chuyền biểu bì: hạt dẹt 0,022 × 0,008 u màu #FBD3C8 viền tối,
 * 5 làn mỗi bên dằm (x ± 0,25 quanh thân), từ đáy biểu bì chéo lên lớp sừng rồi nằm ngang; 0,05 u/s, cách 0,03 u;
 * hiện 0 → 0,9 trong 0,4 s từ BEATS.band. Không hạt nào chồng thân dằm. conv.update(T).
 */
export function createConveyor(ctx, sec, o = {}) {
  const block = sec.block, Z1 = block.Z1, lanes = o.lanes ?? 5, speed = o.speed ?? 0.05, gap = o.spacing ?? 0.03, seed = o.seed ?? 77;
  const { canvas, g: c2 } = makeCanvas(96, 32);   // DUYET mục 8: #FFE3DA viền #C9736A, không chấm giữa
  c2.fillStyle = '#C9736A'; c2.beginPath(); c2.ellipse(48, 16, 47, 15, 0, 0, Math.PI * 2); c2.fill();
  c2.fillStyle = '#FFE3DA'; c2.beginPath(); c2.ellipse(48, 16, 44, 12.5, 0, 0, Math.PI * 2); c2.fill();
  const tex = ctx.canvasTexture(canvas, { srgb: true });
  // đục + alphaTest (sắc nét, không lẫn vào nền hồng); hiện dần bằng cỡ hạt thay cho độ đục
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.45, emissive: new THREE.Color('#FFE6DE'), emissiveMap: tex, emissiveIntensity: 0.25,
    polygonOffset: true, polygonOffsetFactor: -2 });
  // đường làn (x, y) trên mặt cắt; z = mặt cắt + đẩy nhẹ ra trước
  const sx = sec.anchors(BEATS.band).splinter_top.x;
  const paths = [];
  for (const sd of [-1, 1]) for (let k = 0; k < lanes; k++) {
    const tanA = Math.tan(SECTION.angle * D2R), topY = sec.anchors(BEATS.band).splinter_top.y;
    let x0 = sx + sd * (0.075 + 0.03 * k);
    const yb = block.y('epidermis', x0, Z1) - SECTION.layers.epidermis - 0.005, yc = block.y('corneum', x0, Z1) - SECTION.layers.corneum * 0.5;
    x0 += (topY - yb) * tanA * 0 + Math.max(0, (topY - yb)) * tanA;   // bám theo trục dằm nghiêng ở độ sâu lớp đáy
    const x1 = x0 + sd * 0.03, x2 = x1 + sd * 0.12;
    const yTop = block.top(x2, Z1) - 0.012;
    paths.push([[x0, yb], [x1, yc], [x2, Math.min(yc + 0.015, yTop)]]);
  }
  const lenOf = (P) => { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L; };
  const at = (P, d) => { for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (d <= l) { const k = d / l; return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k, Math.atan2(P[i][1] - P[i - 1][1], P[i][0] - P[i - 1][0])]; } d -= l; } const e = P[P.length - 1]; return [e[0], e[1], 0]; };
  const per = paths.map((P) => Math.ceil(lenOf(P) / gap) + 1), total = per.reduce((a, b) => a + b, 0);
  const geo = new THREE.PlaneGeometry(0.030, 0.010);
  const im = new THREE.InstancedMesh(geo, mat, total); im.name = 'bang_chuyen'; im.frustumCulled = false; im.renderOrder = 4; im.userData.qaIgnore = im.userData.camIgnore = im.userData.lookIgnore = true;
  ctx.scene.add(im);
  const q = new THREE.Quaternion(), p = new THREE.Vector3(), zAx = new THREE.Vector3(0, 0, 1);
  const conv = {
    mesh: im, paths,
    update(T) {
      const a = 0.9 * ss(BEATS.band, BEATS.band + 0.4, T) * (1 - ss(BEATS.durch0 + 0.2, BEATS.durch0 + 0.6, T));
      const grow = a / 0.9; im.visible = a > 0.002;
      if (!im.visible) return;
      const an = sec.anchors(T), A = an.splinter_top, B = an.splinter_tip;
      let n = 0;
      paths.forEach((P, li) => {
        const L = lenOf(P), ph = (T * speed + H(seed, li) * gap) % gap;
        for (let k = 0; k < per[li]; k++, n++) {
          const d = ph + k * gap;
          if (d > L) { im.setMatrixAt(n, HIDDEN); continue; }
          const [x, y, ang] = at(P, d);
          // không chồng thân dằm: khoảng cách tới đoạn A–B
          const t = clamp(((x - A.x) * (B.x - A.x) + (y - A.y) * (B.y - A.y)) / ((B.x - A.x) ** 2 + (B.y - A.y) ** 2));
          const dd = Math.hypot(x - (A.x + (B.x - A.x) * t), y - (A.y + (B.y - A.y) * t));
          const fade = clamp(d / 0.03) * clamp((L - d) / 0.04) * grow;
          const sc = dd < SECTION.width * 0.9 ? 0 : fade;
          if (sc < 0.01) { im.setMatrixAt(n, HIDDEN); continue; }
          p.set(x, y, block.faceZ(x, y) + 0.012);
          q.setFromAxisAngle(zAx, ang);                   // trục dài theo hướng đi
          im.setMatrixAt(n, _M4.compose(p, q, _S.set(sc, sc, sc)));
        }
      });
      im.instanceMatrix.needsUpdate = true;
    },
  };
  conv.update(0);
  return conv;
}

/**
 * createScaleBar({ x, y, w, h, max, unit, ticks, t0, t1, dur, value, group }) — thanh thang 0–100 mbar (lớp 2D) chạy cùng pha bộ đếm.
 * Dùng trong cảnh: export function overlay(g, tLocal, ctx) { bar.draw(g, filmT(ctx, tLocal), ctx); }
 *                  export function textBoxes(tLocal, ctx) { return bar.boxes(filmT(ctx, tLocal), ctx); }
 * Mặc định: x 100–500, y 556, dày 10 px, đầy #FDE047 0 → 65 % trong BEATS.druck; vạch „0", „50", „100 mbar" 26 px. Fact F09.
 */
export function createScaleBar(o = {}) {
  const x = o.x ?? 100, y = o.y ?? 556, w = o.w ?? 400, h = o.h ?? 10, max = o.max ?? 100, val = o.value ?? 65;
  const t0 = o.t0 ?? BEATS.druck[0], t1 = o.t1 ?? Infinity, dur = o.dur ?? (BEATS.druck[1] - BEATS.druck[0]);
  const ticks = o.ticks ?? [[0, '0'], [50, '50'], [100, '100 mbar']];
  const alphaAt = (T) => ss(t0 - 0.15, t0 + 0.1, T) * (1 - ss(t1 - 0.15, t1, T));
  const fillAt = (T) => (val / max) * ss(t0, t0 + dur, T);
  const ease = (T) => { const k = clamp((T - t0) / dur); return (val / max) * (1 - Math.pow(1 - k, 3)); };
  return {
    alphaAt, fillAt: o.easeOut === false ? fillAt : ease,
    draw(g, T, ctx) {
      const a = alphaAt(T); if (a <= 0.003) return;
      const u = ctx.format.u, X = x * u, Y = y * u, W = w * u, Hh = h * u;
      g.save(); g.globalAlpha *= a;
      g.fillStyle = 'rgba(11,18,32,0.90)'; rr(g, X - 8 * u, Y - 8 * u, W + 16 * u, Hh + 16 * u + 34 * u, 10 * u); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.16)'; rr(g, X, Y, W, Hh, Hh / 2); g.fill();
      const f = this.fillAt(T); if (f > 0) { g.fillStyle = PAL.key; rr(g, X, Y, Math.max(Hh, W * f), Hh, Hh / 2); g.fill(); }
      g.font = `700 ${Math.round(26 * u)}px "Archivo", "Space Grotesk", sans-serif`; g.fillStyle = '#E8F4FF'; g.textBaseline = 'top';
      for (const [v, s] of ticks) {
        const tx = X + W * (v / max); g.fillRect(tx - 1 * u, Y + Hh + 2 * u, 2 * u, 6 * u);
        g.textAlign = v === 0 ? 'left' : v === max ? 'right' : 'center'; g.fillText(s, v === max ? X + W : tx, Y + Hh + 9 * u);
      }
      g.restore();
    },
    boxes(T, ctx) {
      if (alphaAt(T) <= 0.003) return [];
      return [{ id: 'thang_mbar', text: '0 50 100 mbar', kind: 'graphic', group: o.group || 'counter_druck', x: x - 8, y: y - 8, w: w + 16, h: h + 16 + 34 }];
    },
  };
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

/**
 * createTweezers(ctx, { name, length, gapOpen, gapClosed }) — nhíp BẢN DẸT (DUYET mục 7), đơn vị mặt cắt: mỗi má rộng 0,05 u ở mũi →
 * 0,16 u tại 1,0 u phía trên, dày 0,018 u, mũi cắt phẳng; hai má xếp chữ V trong mặt phẳng khung, MẶT RỘNG QUAY VỀ MÁY (+z cục bộ).
 * Cùng giao diện với makeTweezers của light__shared.js: { root, prop: { setState(v) }, tipLocal } → dùng được với placeTweezers(tw, tip, toTail, pinch).
 * Hệ cục bộ: +X dọc nhíp từ mũi (x = tipLocal.x) về… (giống props.tweezers: mũi ở +X, đuôi ở gốc); hai má tách theo Y. setState(0) mở 0,16 u → (1) khép 0,03 u.
 */
export function createTweezers(ctx, o = {}) {
  const name = o.name || 'nhip', L = o.length ?? 1.8, open = o.gapOpen ?? 0.16, closed = o.gapClosed ?? 0.03;
  const steel = new THREE.MeshPhysicalMaterial({ color: PAL.steel, metalness: 1, roughness: 0.28, clearcoat: 0.3, clearcoatRoughness: 0.2 });
  if (ctx.look?.useEnv) ctx.look.useEnv(steel, 2.6);
  const blade = () => {   // bản dẹt: dọc +X từ đuôi (x=0) tới mũi (x=L); rộng theo Y; dày theo Z
    const sh = new THREE.Shape(), wTip = 0.05, wTop = 0.16;
    sh.moveTo(0, -wTop / 2); sh.lineTo(L - 1.0, -wTop / 2); sh.lineTo(L, -wTip / 2); sh.lineTo(L, wTip / 2); sh.lineTo(L - 1.0, wTop / 2); sh.lineTo(0, wTop / 2); sh.lineTo(0, -wTop / 2);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 });
    g.translate(0, 0, -0.009); g.computeVertexNormals(); return g;
  };
  const root = new THREE.Group(); root.name = name + '_root';
  const grp = new THREE.Group(); grp.name = name; root.add(grp);
  const arms = [];
  for (const sgn of [1, -1]) {
    const pv = new THREE.Group(); grp.add(pv);
    const m = new THREE.Mesh(blade(), steel); m.name = `${name}:ma${sgn > 0 ? 1 : 2}`; m.castShadow = true; m.receiveShadow = true;
    m.position.set(0, sgn * 0.085, 0); pv.add(m); arms.push({ pv, sgn });
  }
  const butt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 0.03), steel); butt.position.set(0.06, 0, 0); butt.castShadow = true; butt.name = name + ':duoi'; grp.add(butt);
  const prop = {
    group: grp, state: 0,
    setState(v) { v = clamp(v); const gap = open + (closed - open) * v;   // khe giữa hai mũi = gap
      for (const { pv, sgn } of arms) { const ang = Math.atan2((gap / 2 + 0.025) - 0.085 - 0.0, L); pv.rotation.z = sgn * ang; } this.state = v; grp.updateMatrixWorld(true); },
  };
  prop.setState(0);
  const setGap = (gap) => { for (const { pv, sgn } of arms) pv.rotation.z = sgn * Math.asin(Math.max(-0.5, Math.min(0.5, (gap / 2 + 0.025 - 0.085) / L))); grp.updateMatrixWorld(true); };
  return { root, prop, setGap, tipLocal: new THREE.Vector3(L, 0, 0), scale: 1 };
}
