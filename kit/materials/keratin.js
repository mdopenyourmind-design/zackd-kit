// keratin.js — M7: móng (keratin) bán trong.
// Quy ước UV của tấm móng (nailGeometry tạo sẵn): v = 0 ở gốc (dưới nếp móng) → 1 ở mép tự do; u = 0..1 ngang móng.
// Màu: giường móng hồng nhìn xuyên tấm móng → liềm trắng (lunula) ở gốc → dải hồng sẫm (dải móng–da) → mép tự do trắng ngà trong,
// mỏng nên sáng rõ khi ngược sáng (thấu quang theo aSoft.x). Vệt dọc: bump gợn theo u. Bóng: clearcoat + thùy rộng.
import * as THREE from 'three';
import { COLOR } from '../core/tokens.js';
import { softMaterial, recomputeSmoothNormals } from './tissue.js';

/**
 * keratin({ thickness, translucency, bed, freeEdge, lunula, ridges, color, gloss })
 *  thickness 0..1 (dày → đục hơn, ít hồng giường móng), translucency 0..1, bed = màu giường móng, freeEdge = vị trí v bắt đầu mép tự do,
 *  lunula 0..1 (độ rõ liềm trắng), ridges 0..1 (vệt dọc), gloss 0..1 (mặc định 0,6 = satin).
 *  Dùng cho mảnh móng cắt rời: bed: null → toàn bộ màu keratin (một shader cho mọi cỡ cảnh).
 */
export function keratin(o = {}) {
  const th = o.thickness ?? 0.5, tr = o.translucency ?? 1, gloss = o.gloss ?? 0.6;
  const base = new THREE.Color(o.color || COLOR.keratin);
  const bed = o.bed === null ? base.clone() : new THREE.Color(o.bed || '#E8A8A0');
  const U = {
    uNailBed: new THREE.Color(bed).lerp(base, 0.1 + 0.25 * th), uNailKer: base.clone(),
    uNailLun: new THREE.Color('#F4ECE8'), uNailBand: new THREE.Color('#D88C86'), uNailFree: new THREE.Color('#F3EAD9'),
    uNailP: new THREE.Vector4(o.freeEdge ?? 0.8, o.lunula ?? 0.8, (o.ridges ?? 0.5), o.bed === null ? 0 : 1),
  };
  // satin (không gương): roughness ~0,3, clearcoat mỏng hơi nhám → một dải phản chiếu dài mềm thay vì điểm gắt
  const m = softMaterial({
    color: base, roughness: 0.42 - 0.12 * gloss, clearcoat: 0.25 + 0.35 * gloss, clearcoatRoughness: 0.2 - 0.1 * gloss, specularIntensity: 0.6, ior: 1.55,
    sheen: 0.25, sheenColor: new THREE.Color('#FFF4EC'), sheenRoughness: 0.5,
    sss: { wrap: 0.45 * tr, scatter: [1, 0.75, 0.62], bleed: 1.2, curv: 0 },
    trans: { color: '#FFD2BC', scale: 1.2 * tr, power: 2.4, distort: 0.3, ambient: 0.04 * tr },
    thin: { base: 0.08 * tr * (1 - 0.5 * th), edge: 0.18 * tr, edgePow: 2, attr: 0.6 * tr },
    lobe2: { rough: 0.55, weight: 0.25 },
    coat: { follow: 0.6, ripple: 0.0002, rippleScale: 40, streak: 0, streakScale: 10, flow: 0, roughStreak: 0 },
    attr: true,
    saa: 1.4,
    hook: {
      uniforms: Object.fromEntries(Object.entries(U).map(([k, v]) => [k, { value: v }])),
      head: 'uniform vec3 uNailBed, uNailKer, uNailLun, uNailBand, uNailFree; uniform vec4 uNailP;',
      map: /* glsl */`
        {
          vec2 nuv = vNailUv;
          float fe = uNailP.x;
          float lunD = length(vec2((nuv.x - 0.5) / 0.36, (nuv.y - 0.02) / max(0.05, 0.3 * uNailP.y)));
          float lun = (1. - smoothstep(0.55, 1.0, lunD)) * 0.7 * min(1., uNailP.y);      // liềm trắng MỜ, biên mềm
          float free = smoothstep(fe - 0.015, fe + 0.03, nuv.y + 0.035 * sin(nuv.x * 3.14159));
          float band = exp(-pow((nuv.y - fe + 0.025 + 0.035 * sin(nuv.x * 3.14159)) / 0.03, 2.));
          vec3 c = uNailBed;
          c *= 0.985 + 0.015 * sin(nuv.x * 60. + sk_gn(vec3(nuv * vec2(30., 4.), 0.)) * 2.);  // vệt dọc rất nhẹ
          c = mix(c, uNailLun, lun);
          c = mix(c, uNailBand, band * 0.35 * uNailP.w);
          // giường móng nhìn XUYÊN tấm keratin: góc nhìn xiên → đường đi qua keratin dài → ngả màu keratin (lớp phủ trong)
          float nv = abs(dot(normalize(vSoftN), normalize(vSoftVo)));
          c = mix(c, uNailKer, (0.08 + 0.5 * pow(1. - nv, 2.)) * uNailP.w);
          c = mix(c, uNailFree, free);                                          // bờ tự do: trắng đục ngà
          diffuseColor.rgb = mix(uNailKer, c, max(uNailP.w, free));
          softMaskV = free;
        }`,
      height: /* glsl */`
        {
          float r = sin(vNailUv.x * 70. + sk_gn(vec3(vNailUv * vec2(24., 3.), 1.)) * 1.8) * 0.5 + 0.5;
          float r2 = sk_gn(vec3(vNailUv.x * 140., vNailUv.y * 6., 2.));
          Hw += (r * 0.7 + r2 * 0.3) * 0.00018 * uNailP.z;
        }`,
    },
  });
  // UV của tấm móng cần varying riêng (vUv chỉ có khi có map) → thêm vào vertex qua onBeforeCompile bọc ngoài
  const inner = m.onBeforeCompile;
  m.onBeforeCompile = function (sh, r) {
    inner.call(this, sh, r);
    sh.vertexShader = 'varying vec2 vNailUv;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vNailUv = uv;');
    sh.fragmentShader = 'varying vec2 vNailUv;\n' + sh.fragmentShader;
  };
  m.name = 'keratin'; m.userData.softKind = 'keratin'; m.userData.envBoost = 1.8;
  m.userData.sss = 0;   // móng: không qua pass SSS màn hình (M2) — thấu quang của móng do vật liệu tự làm
  return m;
}

/**
 * nailGeometry({ width, length, arch, curve, thickness, segU, segV }) — tấm móng cong (vòm ngang + cong dọc nhẹ), tiết diện
 * thấu kính bo tròn, mép tự do bo cung. Trục: dài theo +x (gốc ở x = 0), ngang theo z, mặt trên theo +y.
 * uv: u ngang (0..1), v dọc (0 gốc → 1 mép tự do). aSoft.x = độ mỏng (mép tự do ≈ 1, mép bên ≈ 0,4).
 */
export function nailGeometry({ width = 0.3, length = 0.36, arch = 0.05, curve = 0.03, thickness = 0.018, freeEdge = 0.8, segU = 64, segV = 72 } = {}) {
  const pos = [], uv = [], soft = [], idx = [];
  const shape = (u, v) => {                             // biên móng: hơi thon về gốc, đầu tự do bo cung
    const tip = v > 0.82 ? Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.82) / 0.18, 2))) : 1;
    const root = v < 0.08 ? 0.9 + 0.1 * Math.sqrt(v / 0.08) : 1;
    return (u - 0.5) * width * (0.92 + 0.08 * v) * Math.max(0.12, tip) * root;
  };
  const surf = (u, v, side) => {
    const z = shape(u, v), x = v * length;
    const s = 2 * z / width;                            // -1..1 ngang
    const yArch = arch * (1 - s * s) - curve * Math.pow(v - 0.4, 2);
    const e = Math.min(u, 1 - u, v, 1 - v);
    const lens = Math.sqrt(Math.min(1, e / 0.06));      // mép bo: dày giảm về 0 ở biên
    return [x, yArch + side * thickness * 0.5 * (0.35 + 0.65 * lens), z * (1 + side * 0.0)];
  };
  for (const side of [1, -1]) {
    const o = pos.length / 3;
    for (let j = 0; j <= segV; j++) for (let i = 0; i <= segU; i++) {
      const u = i / segU, v = j / segV, p = surf(u, v, side);
      pos.push(...p); uv.push(u, v);
      const thin = Math.min(1, Math.max(0, (v - freeEdge) / (1 - freeEdge)) * 1.2) + 0.25 * Math.pow(Math.abs(2 * u - 1), 4);
      soft.push(Math.min(1, thin), 0);
    }
    for (let j = 0; j < segV; j++) for (let i = 0; i < segU; i++) {
      const a = o + j * (segU + 1) + i, b = a + 1, c = a + segU + 1, d = c + 1;
      if (side > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
  }
  // vành nối mặt trên – mặt dưới (dọc biên)
  const ring = [];
  for (let i = 0; i <= segU; i++) ring.push([i, 0]);
  for (let j = 1; j <= segV; j++) ring.push([segU, j]);
  for (let i = segU - 1; i >= 0; i--) ring.push([i, segV]);
  for (let j = segV - 1; j >= 1; j--) ring.push([0, j]);
  const o = pos.length / 3;
  for (const [i, j] of ring) for (const side of [1, -1]) {
    const u = i / segU, v = j / segV; pos.push(...surf(u, v, side)); uv.push(u, v);
    soft.push(Math.min(1, Math.max(0, (v - freeEdge) / (1 - freeEdge)) * 1.2), 0);
  }
  for (let k = 0; k < ring.length; k++) {
    const k2 = (k + 1) % ring.length, a = o + k * 2, b = a + 1, c = o + k2 * 2, d = c + 1;
    idx.push(a, b, c, c, b, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aSoft', new THREE.Float32BufferAttribute(soft, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

/**
 * cuticle({ color, opacity }) — lớp biểu bì mỏng bán trong phủ lên gốc móng (eponychium). Dùng với cuticleGeometry
 * (alpha theo đỉnh: đặc ở nếp da → mờ dần về phía mép tự do).
 */
export function cuticle({ color = '#E8C4B6', opacity = 0.8 } = {}) {
  const m = softMaterial({
    color, roughness: 0.5, specularIntensity: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.3, sheen: 0.4, sheenColor: new THREE.Color('#FFF0E8'), sheenRoughness: 0.5,
    transparent: true, opacity, depthWrite: false,
    sss: { wrap: 0.5, scatter: [1, 0.7, 0.6], bleed: 1, curv: 0 },
    thin: { base: 0.3, edge: 0.4, edgePow: 2, attr: 0 },
  });
  m.vertexColors = true;
  m.name = 'cuticle'; m.userData.softKind = 'keratin'; m.userData.envBoost = 1.0;
  m.userData.sss = 0.3; m.userData.sssWidth = 0.6;   // da mỏng quanh móng: tán xạ nhẹ, hẹp (pass SSS màn hình M2)
  return m;
}

/**
 * cuticleGeometry(surfaceFn, { x0, x1, z0, z1, segU, segV }) — dải mỏng bám mặt: surfaceFn(x, z) → [x, y, z] (đã nâng khỏi móng).
 * Alpha đỉnh: 1 ở x0 (nếp da) → 0 ở x1, mép hai bên mờ.
 */
export function cuticleGeometry(surfaceFn, { x0 = 0, x1 = 0.05, z0 = -0.2, z1 = 0.2, segU = 64, segV = 10 } = {}) {
  const pos = [], colA = [], idx = [];
  for (let j = 0; j <= segV; j++) for (let i = 0; i <= segU; i++) {
    const v = j / segV, u = i / segU, x = x0 + (x1 - x0) * v, z = z0 + (z1 - z0) * u;
    pos.push(...surfaceFn(x, z, v, u));
    const side = Math.min(1, Math.min(u, 1 - u) / 0.08);
    colA.push(1, 1, 1, Math.pow(1 - v, 1.6) * side);
  }
  for (let j = 0; j < segV; j++) for (let i = 0; i < segU; i++) {
    const a = j * (segU + 1) + i, b = a + 1, c = a + segU + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);                      // mặt trên hướng +y (x dọc, z ngang)
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colA, 4));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export { recomputeSmoothNormals };
