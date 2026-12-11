// arrows.js — M11: mũi tên lực 3D có khối. Thân tròn thuôn (đuôi bo tròn) + cổ vát + đầu nón vát mũi, vật liệu bóng
// (MeshPhysical clearcoat, nhận ánh sáng cảnh) + viền mực mảnh cố định theo px (vỏ lộn trong, đẩy theo pháp tuyến trong
// không gian clip) để đọc rõ trên phông xanh. Dài theo độ lớn lực, có nhịp đập nhẹ, bám điểm neo của vật mỗi khung.
//   createForceArrow  — một mũi tên (push: mũi chạm điểm neo | pull: đuôi ở điểm neo, chỉ ra ngoài)
//   createArrowPair   — cặp mũi tên ép (compress, hai mũi chỉ vào nhau) / kéo (tension, chỉ ra xa)
//   createTorqueArrow — mũi tên cong quanh một trục (mô-men)
// Mọi hình học tính lại từ t (thuần). Không phát sáng → không bloom (STYLE_BIBLE: bloom chỉ vật phát sáng).
import * as THREE from 'three';
import { colorOf, makePoint, tagFx, scalarOf, basisOf, v3 } from './particles.js';
import { clamp, smoothstep } from '../core/util.js';
import { COLOR } from '../core/tokens.js';

const easeOut = (x) => 1 - (1 - clamp(x)) ** 3;
const Y = new THREE.Vector3(0, 1, 0);

// viền mực: vỏ mặt sau, đẩy theo pháp tuyến màn hình đúng `px` điểm ảnh đầu ra (không phụ thuộc supersampling)
export function inkMaterial(ctx, px = 2.6, color = COLOR.textInk) {
  const F = ctx.format;
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uNdc: { value: new THREE.Vector2((2 * px * F.u) / F.W, (2 * px * F.u) / F.H) }, uInk: { value: colorOf(color).convertSRGBToLinear() } },
    vertexShader: /* glsl */`uniform vec2 uNdc;
      void main(){ vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        vec3 nv = normalize(normalMatrix * normal); vec2 nd = (projectionMatrix * vec4(nv, 0.)).xy; float l = length(nd);
        nd = l > 1e-5 ? nd / l : vec2(0.); c.xy += nd * uNdc * c.w; gl_Position = c; }`,
    fragmentShader: /* glsl */`uniform vec3 uInk; void main(){ gl_FragColor = vec4(uInk, 1.); }`,
  });
}
export function arrowMaterial(color, o = {}) {
  const c = colorOf(color, 'force');
  return new THREE.MeshPhysicalMaterial({ color: c, roughness: o.roughness ?? 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12,
    emissive: c, emissiveIntensity: o.emissive ?? 0.16, sheen: 0.25, sheenColor: new THREE.Color('#FFD0C8') });
}

// biên dạng tiện (x = bán kính, y = trục) từ đuôi y=0 tới mũi y=L
function arrowProfile(L, r1, rh, lh) {
  const r0 = 0.62 * r1, bev = 0.16 * r1, tipR = 0.16 * rh, pts = [];
  L = Math.max(L, lh + 2.2 * r0);
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; pts.push([Math.max(1e-4, r0 * Math.sin(a)), r0 - r0 * Math.cos(a)]); }
  const yb = L - lh;
  pts.push([r1 * 0.97, yb - 2 * bev], [r1, yb - bev], [r1 + bev * 0.8, yb - bev * 0.15], [rh - bev, yb], [rh - bev * 0.25, yb + bev * 0.3], [rh, yb + bev]);
  const tipY = L - tipR * 1.4, tipX = tipR * 0.9;
  pts.push([rh * 0.5 + tipX * 0.5, (yb + bev + tipY) / 2], [tipX, tipY]);
  for (let i = 1; i <= 4; i++) { const a = (i / 4) * Math.PI / 2; pts.push([Math.max(1e-4, tipX * Math.cos(a)), tipY + (L - tipY) * Math.sin(a)]); }
  return pts.map(([x, y]) => new THREE.Vector2(x, y));
}

/**
 * createForceArrow(ctx, opts) → { object3D, update(t), dispose, tipAt }
 * opts: at (điểm neo; mũi chạm ở đây khi mode 'push'), dir ([x,y,z] hướng LỰC, hoặc hàm (t) → mảng), mode 'push'|'pull',
 *       mag (độ lớn: số | [[t,v],…] | hàm t; 1 = chuẩn), size (dài ở mag 1, đv; 0,35), thickness (bán kính thân; 0,075·size),
 *       gap (khe mũi–neo; 0,02·size), t0, t1 (biến mất), grow (0,3 s), pulse (0,05), pulseHz (1,6), color ('force'), outline (px, 2,6; 0 = tắt), shadow
 */
export function createForceArrow(ctx, opts = {}) {
  const o = opts, point = makePoint(ctx, o.anchors), size = o.size ?? 0.35, th = o.thickness ?? 0.075 * size;
  const magF = scalarOf(o.mag, o.anchors, 1, ctx), t0 = o.t0 ?? 0, t1 = o.t1 ?? Infinity, grow = o.grow ?? 0.3;
  const mat = o.material || arrowMaterial(o.color, o), ink = (o.outline ?? 2.6) > 0 ? inkMaterial(ctx, o.outline ?? 2.6, o.ink) : null;
  const group = new THREE.Group(); group.name = o.name || 'fx_forceArrow';
  const body = new THREE.Mesh(new THREE.BufferGeometry(), mat); body.name = group.name + '_than'; group.add(body);
  const hull = ink ? new THREE.Mesh(body.geometry, ink) : null; if (hull) { hull.name = group.name + '_vien'; group.add(hull); }
  tagFx(group);
  if (o.shadow) body.castShadow = true;
  const P = new THREE.Vector3(), D = new THREE.Vector3(), tip = new THREE.Vector3();
  let lastKey = '';
  const update = (t) => {
    const a = smoothstep(0, 1, (t - t0) / grow), b = Number.isFinite(t1) ? 1 - smoothstep(t1 - 0.22, t1, t) : 1;
    const k = Math.min(easeOut((t - t0) / grow), b);
    if (t < t0 || k <= 0.002) { group.visible = false; return; }
    group.visible = true;
    const mag = Math.max(0, magF(t)), pul = 1 + (o.pulse ?? 0.05) * Math.sin(2 * Math.PI * (o.pulseHz ?? 1.6) * (t - t0)) * a;
    const L = size * (0.3 + 0.7 * mag) * (0.35 + 0.65 * k) * (1 + 0.5 * (pul - 1));
    const r1 = th * (0.8 + 0.2 * Math.min(mag, 2)) * k * pul, rh = 2.35 * r1, lh = 3.1 * r1 + 0.04 * size * k;
    const key = `${L.toFixed(6)}|${r1.toFixed(7)}`;
    if (key !== lastKey) {               // tiện lại khi kích thước đổi (cùng t → cùng hình)
      const g = new THREE.LatheGeometry(arrowProfile(L, r1, rh, lh), 40);
      body.geometry.dispose(); body.geometry = g; if (hull) hull.geometry = g; lastKey = key;
    }
    point(o.at ?? [0, 0, 0], t, P);
    const dv = typeof o.dir === 'function' ? o.dir(t, ctx) : o.dir;
    D.copy(v3(dv, [0, -1, 0])).normalize();
    const gap = o.gap ?? 0.02 * size, Lr = Math.max(L, lh + 2.2 * 0.62 * r1);
    if ((o.mode || 'push') === 'push') { tip.copy(P).addScaledVector(D, -gap); group.position.copy(tip).addScaledVector(D, -Lr); }
    else { group.position.copy(P).addScaledVector(D, gap); tip.copy(group.position).addScaledVector(D, Lr); }
    group.quaternion.setFromUnitVectors(Y, D);
  };
  return { type: 'forceArrow', object3D: group, update, tipAt: () => tip.clone(), dispose() { body.geometry.dispose(); if (!o.material) mat.dispose(); ink?.dispose(); } };
}

/**
 * createArrowPair(ctx, opts): kind 'compress' (ép: hai mũi chỉ vào at từ hai phía) | 'tension' (kéo: hai mũi chỉ ra xa),
 *   at, axis ([1,0,0]), gap (khoảng từ at tới mũi / đuôi mỗi bên; ví dụ nửa bề rộng vật), các khóa còn lại như createForceArrow.
 */
export function createArrowPair(ctx, opts = {}) {
  const o = opts, axis = v3(o.axis, [1, 0, 0]).normalize(), point = makePoint(ctx, o.anchors), tension = o.kind === 'tension';
  const gapF = scalarOf(o.gap, o.anchors, 0.1, ctx), mat = arrowMaterial(o.color, o);
  const mk = (s) => createForceArrow(ctx, { ...o, material: mat, gap: 0, mode: tension ? 'pull' : 'push',
    dir: tension ? axis.clone().multiplyScalar(s) : axis.clone().multiplyScalar(-s),
    at: (t) => point(o.at ?? [0, 0, 0], t).addScaledVector(axis, s * gapF(t)).toArray(), name: `${o.name || 'fx_arrowPair'}_${s > 0 ? 'a' : 'b'}` });
  const A = mk(1), B = mk(-1);
  const group = new THREE.Group(); group.name = o.name || 'fx_arrowPair'; group.add(A.object3D, B.object3D);
  return { type: 'arrowPair', object3D: group, update(t) { A.update(t); B.update(t); }, dispose() { A.dispose(); B.dispose(); mat.dispose(); } };
}

/**
 * createTorqueArrow(ctx, opts): mũi tên cong quanh trục (mô-men).
 *   at (tâm), axis ([0,1,0]; chiều quay theo quy tắc tay phải), radius (0,2), sweep (độ, 250), start (độ, góc đầu), thickness (0,012),
 *   mag (nhân bề dày + sweep), t0, t1, grow (0,5 s: cung mọc dần), pulse, color, outline
 */
export function createTorqueArrow(ctx, opts = {}) {
  const o = opts, point = makePoint(ctx, o.anchors), R = o.radius ?? 0.2, th = o.thickness ?? 0.06 * R;
  const magF = scalarOf(o.mag, o.anchors, 1, ctx), t0 = o.t0 ?? 0, t1 = o.t1 ?? Infinity, grow = o.grow ?? 0.5;
  const NAa = 72, NR = 18;
  const mat = arrowMaterial(o.color, o), ink = (o.outline ?? 2.6) > 0 ? inkMaterial(ctx, o.outline ?? 2.6, o.ink) : null;
  const tube = new THREE.BufferGeometry(), nv = (NAa + 1) * (NR + 1);
  tube.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage));
  tube.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const idx = []; for (let i = 0; i < NAa; i++) for (let j = 0; j < NR; j++) { const a = i * (NR + 1) + j, b = a + NR + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  tube.setIndex(idx);
  // đầu nón đơn vị (bán kính 1, dài 1, đáy ở y = 0), co giãn theo (rh, lh, rh) mỗi khung
  const headGeo = new THREE.LatheGeometry([[1e-4, 0], [0.4, 0], [0.92, 0.015], [1, 0.07], [0.62, 0.45], [0.2, 0.82], [0.07, 0.95], [0.03, 0.99], [1e-4, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 40);
  const group = new THREE.Group(); group.name = o.name || 'fx_torqueArrow';
  const arc = new THREE.Mesh(tube, mat), head = new THREE.Mesh(headGeo, mat);
  group.add(arc, head);
  if (ink) { group.add(new THREE.Mesh(tube, ink)); const hh = new THREE.Mesh(headGeo, ink); head.add(hh); }
  tagFx(group);
  const C = new THREE.Vector3(), Ax = v3(o.axis, [0, 1, 0]).normalize(), [U, W] = basisOf(Ax);
  const c = new THREE.Vector3(), rad = new THREE.Vector3(), tg = new THREE.Vector3(), q = new THREE.Vector3();
  const update = (t) => {
    const b = Number.isFinite(t1) ? 1 - smoothstep(t1 - 0.25, t1, t) : 1, k = Math.min(easeOut((t - t0) / grow), b);
    if (t < t0 || k <= 0.002) { group.visible = false; return; }
    group.visible = true;
    point(o.at ?? [0, 0, 0], t, C);
    const mag = Math.max(0, magF(t)), pul = 1 + (o.pulse ?? 0.05) * Math.sin(2 * Math.PI * (o.pulseHz ?? 1.6) * (t - t0));
    const sweep = ((o.sweep ?? 250) * Math.PI / 180) * k * (0.6 + 0.4 * Math.min(mag, 1.5)), a0 = (o.start ?? 0) * Math.PI / 180;
    const r1 = th * (0.8 + 0.2 * Math.min(mag, 2)) * pul * (0.5 + 0.5 * k), r0 = 0.6 * r1, rh = 2.35 * r1, lh = 3.1 * r1;
    const sweepTube = Math.max(0.05, sweep - lh / R * 0.85);
    const pa = tube.attributes.position.array, na = tube.attributes.normal.array, cap = Math.min(0.12, (2.5 * r0) / (R * sweepTube));
    for (let i = 0; i <= NAa; i++) {
      const s = i / NAa, a = a0 + sweepTube * s, ca = Math.cos(a), sa = Math.sin(a);
      rad.copy(U).multiplyScalar(ca).addScaledVector(W, sa);
      c.copy(C).addScaledVector(rad, R);
      const rho = (r0 + (r1 - r0) * s) * Math.sqrt(clamp(s / cap));
      for (let j = 0; j <= NR; j++) {
        const be = (j / NR) * Math.PI * 2; q.copy(rad).multiplyScalar(Math.cos(be)).addScaledVector(Ax, Math.sin(be));
        const kk = (i * (NR + 1) + j) * 3;
        pa[kk] = c.x + q.x * rho; pa[kk + 1] = c.y + q.y * rho; pa[kk + 2] = c.z + q.z * rho;
        na[kk] = q.x; na[kk + 1] = q.y; na[kk + 2] = q.z;
      }
    }
    tube.attributes.position.needsUpdate = true; tube.attributes.normal.needsUpdate = true;
    tube.computeBoundingSphere();
    const ae = a0 + sweepTube, ca = Math.cos(ae), sa = Math.sin(ae);
    rad.copy(U).multiplyScalar(ca).addScaledVector(W, sa); tg.copy(U).multiplyScalar(-sa).addScaledVector(W, ca);
    head.position.copy(C).addScaledVector(rad, R);
    head.quaternion.setFromUnitVectors(Y, tg);
    head.scale.set(rh, lh, rh);
  };
  return { type: 'torqueArrow', object3D: group, update, dispose() { tube.dispose(); headGeo.dispose(); mat.dispose(); ink?.dispose(); } };
}

export default createForceArrow;
