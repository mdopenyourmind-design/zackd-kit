// foreign.js — M9: dị vật cắm vào da (dằm gỗ, gai, mảnh kim loại) + ổ mủ lớn dần.
//   planForeign(spec, dims) → hình học đích (đoạn thân trên mặt cắt, mũi) + cấu hình morph 'dent' cho skinBlock (da lõm quanh
//                             chỗ cắm, mô ép thành gờ dọc thân ở mặt cắt). Gọi TRƯỚC skinBlock.
//   foreignBody(ctx, block, plan, opts) → Mesh dựng MỘT lần ở vị trí cuối; update(t) chỉ tịnh tiến dọc trục (cắm vào theo t)
//                             và đặt morph 'dent'.
//   planAbscess / abscess(ctx, block, plan) → khối mủ (pus của M7) cục mịn, scale theo t; morph 'push' đẩy mô ra; đầu mủ trên da.
import * as THREE from 'three';
import { createNoise, mulberry32, smoothstep } from '../core/util.js';
import { hardLib } from '../materials/hard.js';
import { dropGeometry, placeOnSurface } from '../materials/soft.js';
import { tube, mesh, weld } from './geo.js';

const DEG = Math.PI / 180;
const TYPES = {
  splinter: { length: 0.95, width: 0.07, thick: 0.55, radial: 7 },
  thorn: { length: 0.42, width: 0.075, thick: 1, radial: 14 },
  metal: { length: 0.55, width: 0.07, thick: 0.22, radial: 4 },
};

/** spec: { type, entry:[x] (x trên mép mặt cắt), angle (độ so với phương thẳng đứng, + = mũi lệch sang +x), depth (đoạn nằm dưới da),
 *          length, width, t0, t1 (cắm vào), approach (khoảng lơ lửng trước khi cắm), dent:{radius, depth} } */
export function planForeign(spec, dims) {
  const T = TYPES[spec.type] || TYPES.splinter;
  const length = spec.length ?? T.length, width = spec.width ?? T.width, depth = spec.depth ?? length * 0.62;
  const a = (spec.angle ?? 28) * DEG;
  const d = [Math.sin(a), -Math.cos(a), 0];
  const ex = spec.entry?.[0] ?? spec.x ?? 0, z = dims.Z1 - width * T.thick * 0.12;
  const ey = dims.top(ex, dims.Z1);
  const tip = [ex + d[0] * depth, ey + d[1] * depth, z], tail = [tip[0] - d[0] * length, tip[1] - d[1] * length, z];
  const dent = { at: [ex, dims.Z1 - 0.02], radius: spec.dent?.radius ?? 0.16, depth: spec.dent?.depth ?? 0.045, fall: 0.3,
    groove: { a: [ex, ey], b: [tip[0], tip[1]], w: width * 0.85, depth: 0.004, rim: spec.dent?.rim ?? 0.014 } };
  return { ...spec, type: spec.type || 'splinter', T, length, width, depth, dir: d, entry: [ex, ey, z], tip, tail, dent, t0: spec.t0 ?? 0.4, t1: spec.t1 ?? 1.2, approach: spec.approach ?? 0.35 };
}

export async function foreignBody(ctx, block, plan, o = {}) {
  const H = hardLib(ctx), R = mulberry32(o.seed ?? 913), nz = createNoise(o.seed ?? 913);
  const T = plan.T, w = plan.width / 2;
  const tail = new THREE.Vector3(...plan.tail), tip = new THREE.Vector3(...plan.tip);
  const axis = tip.clone().sub(tail).normalize();
  const side = new THREE.Vector3(-axis.y, axis.x, 0).normalize();
  let mat = o.material, geo;
  if (plan.type === 'metal') {
    mat = mat || await H.steel({ variant: 'forged', wear: 0.7, scratches: 0.8, edgeDark: 0.4, edgeWidth: 0.004, scale: 6 });
    const pts = []; for (let i = 0; i <= 12; i++) pts.push(tail.clone().lerp(tip, i / 12));
    geo = tube(pts, (u) => w * (u < 0.15 ? 0.75 + u : Math.pow(1 - (u - 0.15) / 0.85, 0.9) * 0.9 + 0.02), { segments: 40, radial: 4, flatten: [1, T.thick], domeRings: 1 });
  } else if (plan.type === 'thorn') {
    mat = mat || await H.wood({ species: 'walnut', finish: 'oiled', color: '#7A6440', scale: 9 });
    const pts = []; for (let i = 0; i <= 16; i++) { const u = i / 16; pts.push(tail.clone().lerp(tip, u).addScaledVector(side, 0.06 * Math.sin(u * Math.PI) * (plan.curve ?? 1))); }
    geo = tube(pts, (u) => w * (1.6 * Math.pow(1 - u, 1.6) + 0.02), { segments: 50, radial: 14, flatten: [1, 0.8] });
  } else {
    mat = mat || await H.wood({ species: 'oak', finish: 'raw', scale: 7, grainScale: 1.4, wear: 0.4 });
    const jag = Array.from({ length: T.radial }, () => 0.75 + 0.5 * R());
    const pts = []; for (let i = 0; i <= 20; i++) { const u = i / 20; pts.push(tail.clone().lerp(tip, u).addScaledVector(side, 0.012 * Math.sin(u * 3.1 + 0.5))); }
    geo = tube(pts, (u) => {
      const tipT = Math.pow(Math.max(0, 1 - Math.max(0, u - 0.55) / 0.45), 1.15);           // mũi nhọn
      const tailT = 0.78 + 0.22 * smoothstep(0, 0.12, u);                                    // đuôi gãy hơi nhỏ
      return w * Math.max(0.025, tipT * tailT);
    }, { segments: 70, radial: T.radial, flatten: [T.thick, 1], twist: 0.35, domeRings: 1,
      jag: (u, j) => jag[j] * (1 + 0.12 * nz.noise2(u * 9, j * 1.7)) * (u < 0.06 ? 0.7 + 0.5 * nz.noise2(j * 3.1, 1) : 1) });
    // dăm tưa ở đầu gãy
    const extra = [];
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + R();
      const off = side.clone().multiplyScalar(Math.cos(a) * w * 0.5).add(new THREE.Vector3(0, 0, Math.sin(a) * w * 0.3));
      const p0 = tail.clone().addScaledVector(axis, 0.03).add(off), p1 = tail.clone().addScaledVector(axis, -0.04 - 0.05 * R()).add(off.clone().multiplyScalar(1.4));
      extra.push(tube([p0, p0.clone().lerp(p1, 0.5), p1], (u) => w * 0.22 * (1 - u * 0.9), { segments: 8, radial: 5 }));
    }
    geo = mergeAll([geo, ...extra]);
  }
  const m = mesh(geo, mat, { name: o.name || 'foreign_' + plan.type });
  m.userData.anatomy = 'foreign';
  const group = new THREE.Group(); group.name = (o.name || 'foreign_' + plan.type) + '_root'; group.add(m);
  const embed = ['skin_corneum', 'skin_epidermis', 'skin_dermis'];
  const travel = plan.depth + plan.approach;
  const progress = (t) => smoothstep(plan.t0, plan.t1, t);
  const update = (t) => {
    const p = progress(t);
    const e = 1 - Math.pow(1 - p, 2.2);
    m.position.copy(new THREE.Vector3(...plan.dir).multiplyScalar(-(1 - e) * travel));
    // lõm sâu nhất lúc đang đẩy, giãn một phần khi đã nằm yên
    const push = Math.sin(Math.PI * Math.min(1, p * 1.15)) * 0.35;
    block.setMorph('dent', Math.min(1.25, e + push));
  };
  update(0);
  return {
    group, mesh: m, material: mat, plan, update, progress,
    anchors: { [`${m.name}_tip`]: plan.tip, [`${m.name}_entry`]: plan.entry, [`${m.name}_mid`]: plan.tail.map((v, i) => (v + plan.tip[i]) / 2) },
    physics: [{ name: m.name, object: m, role: 'solid', intentional_embed: embed.slice(), allowOverlapWith: embed.slice(), support: 'skin_dermis' }],
  };
}

function mergeAll(geos) {
  // tube trả geometry có index; gộp đơn giản
  let nv = 0, ni = 0;
  for (const g of geos) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, ov * 3); nor.set(g.attributes.normal.array, ov * 3); uv.set(g.attributes.uv.array, ov * 2);
    const a = g.index.array; for (let i = 0; i < a.length; i++) idx[oi + i] = a[i] + ov;
    ov += g.attributes.position.count; oi += a.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}

/** spec: { at:[x,y] (mặc định = mũi dị vật), radius (tối đa), t0, t1, push (biên độ đẩy mô), head:{ scale, t0, t1 } } */
export function planAbscess(spec, dims, foreignPlan = null) {
  const at = spec.at || (foreignPlan ? [foreignPlan.tip[0] - foreignPlan.dir[0] * 0.03, foreignPlan.tip[1] - foreignPlan.dir[1] * 0.03] : [0, dims.top(0, dims.Z1) - 0.35]);
  const radius = spec.radius ?? 0.12;
  const center = [at[0], at[1], dims.Z1 - radius * (spec.embed ?? 0.12)];
  return { ...spec, at, radius, center, t0: spec.t0 ?? 1.8, t1: spec.t1 ?? 4.8,
    push: { center, radius: radius * 1.25, amount: spec.push ?? radius * 0.25, lift: 0.15 } };
}

export function abscess(ctx, block, plan, o = {}) {
  const soft = o.soft, nz = createNoise(o.seed ?? 61);
  const mat = o.material || soft.pus({ glow: plan.glow ?? 0.14 });
  const r = plan.radius;
  const g0 = new THREE.IcosahedronGeometry(r, 5);
  const p = g0.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.1 * nz.noise3(x / r * 1.6, y / r * 1.6, z / r * 1.6) + 0.035 * nz.noise3(x / r * 5, y / r * 5, z / r * 5);
    p.setXYZ(i, x * 1.22 * k, y * 0.86 * k, z * 0.82 * k);
  }
  const g = weld(g0);
  const m = mesh(g, mat, { name: o.name || 'abscess' });
  const group = new THREE.Group(); group.name = (o.name || 'abscess') + '_root'; group.add(m);
  m.position.set(...plan.center);
  // vỏ mô viêm ôm sát túi mủ: cùng dáng, lớn hơn một chút, lùi ra sau → chỉ thấy một vành đỏ thẫm quanh mủ (không hở khe đen / trắng)
  let wall = null;
  if (plan.wall !== false) {
    const wmat = o.wallMaterial || soft.tissue({ type: 'dermis', color: plan.wallColor || '#8C1B20', wet: 1, bump: 0.5, scale: 2.2 });
    wall = mesh(g.clone().scale(1.3, 1.36, 0.62), wmat, { name: (o.name || 'abscess') + '_wall', parent: group });
    wall.userData.dz = -r * 0.3;
    wall.position.set(plan.center[0], plan.center[1], plan.center[2] + wall.userData.dz);
  }
  // đầu mủ trên mặt da (tùy chọn)
  let head = null;
  if (plan.head) {
    head = mesh(dropGeometry({ radius: plan.head.radius ?? 0.05, height: plan.head.height ?? 0.05, foot: 0.55, seed: 4, wobble: 0.06 }), mat, { name: (o.name || 'abscess') + '_head' });
    const hx = plan.head.x ?? plan.at[0], hz = plan.head.z ?? block.Z1 - 0.06, e = 0.004;
    const y = block.top(hx, hz);
    const n = new THREE.Vector3(-(block.top(hx + e, hz) - block.top(hx - e, hz)) / (2 * e), 1, -(block.top(hx, hz + e) - block.top(hx, hz - e)) / (2 * e)).normalize();
    placeOnSurface(head, [hx, y - 0.003, hz], n);
    head.userData.base = head.position.clone();
    group.add(head);
  }
  const grow = (t) => smoothstep(plan.t0, plan.t1, t);
  const update = (t) => {
    const k = grow(t), s = 0.05 + 0.95 * Math.pow(k, 0.8);
    const br = 1 + 0.03 * Math.sin(t * 5.2) * k;                    // "thở" nhẹ theo mạch
    m.scale.set(s * br, s * br, s);
    m.visible = k > 0.001;
    if (wall) { wall.scale.set(s, s, s); wall.visible = m.visible; }
    block.setMorph('push', k);
    if (head) {
      const hk = smoothstep(plan.head.t0 ?? plan.t0 + 1, plan.head.t1 ?? plan.t1, t);
      head.scale.setScalar(Math.max(1e-3, hk)); head.visible = hk > 0.001;
      // da phồng ở đó theo morph swell → nâng đầu mủ theo
      head.position.copy(head.userData.base); head.position.y += (block.influence.swell || 0) * (o.headLift ?? 0.04);
    }
  };
  update(0);
  return { group, mesh: m, wall, head, material: mat, plan, update, grow,
    anchors: { [m.name]: plan.center },
    physics: [{ name: m.name, object: m, role: 'liquid', contained_within: 'skin_dermis', allowOverlapWith: ['skin_dermis', 'skin_epidermis', ...(wall ? [wall.name] : []), ...(o.overlap || [])] },
      ...(wall ? [{ name: wall.name, object: wall, role: 'soft', support: 'fixed', allowOverlapWith: ['skin_dermis', 'skin_epidermis', m.name, ...(o.overlap || [])] }] : []),
      ...(head ? [{ name: head.name, object: head, role: 'liquid', support: 'skin_corneum', allowOverlapWith: ['skin_corneum'] }] : [])] };
}
