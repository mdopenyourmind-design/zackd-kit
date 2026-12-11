// hair.js — M9: nang lông + sợi lông.
//   planHairs(spec, dims) → kế hoạch tất định (vị trí, góc nghiêng có seed) + dimples (lõm da quanh chân lông) + holes (chừa
//                            relief mặt cắt quanh nang). Gọi TRƯỚC skinBlock để da lõm đúng chỗ.
//   hairFollicle(ctx, block, plan, { materials }) → nang phồng ở gốc (bầu sẫm + bao rễ nhạt + nhú bì), tuyến bã, cơ dựng lông,
//                            sợi lông thuôn nhọn mọc xuyên các lớp ra ngoài. Lông "face" nằm trên mặt cắt (nổi nửa khối);
//                            lông "top" rải trên mặt da (chỉ phần sợi, nang ẩn trong khối).
import * as THREE from 'three';
import { mulberry32 } from '../core/util.js';
import { softMaterial } from '../materials/soft.js';
import { tube, lathe, mergeIndexed, mesh, weld } from './geo.js';

const DEG = Math.PI / 180;

/**
 * spec: { seed, face: [{ x, tilt (độ, + = nghiêng sang +x), shafts 1..3, length, depth, radius, bulb, gland, muscle }],
 *         top: { count, length:[a,b], tilt:[a,b], radius, zRange:[a,b] } }
 * dims: { X0, X1, Z0, Z1, top(x,z) (tĩnh, chưa có lõm) }
 */
export function planHairs(spec = {}, dims) {
  const R = mulberry32(spec.seed ?? 31);
  const items = [], dimples = [], holes = [];
  const rise = spec.maxRise ?? Infinity;                 // ngọn không cao quá mặt da + maxRise (giữ lông ngoài vùng 15 % trên khung)
  const cap = (len, axis) => Math.min(len, rise / Math.max(0.2, axis[1]));
  for (const f of spec.face || []) {
    const tilt = (f.tilt ?? (R() - 0.5) * 30) * DEG;
    const radius = f.radius ?? 0.0075, bulb = f.bulb ?? 0.036, depth = f.depth ?? 0.42;
    const axis = [Math.sin(tilt), Math.cos(tilt), 0];
    const ex = f.x, ez = dims.Z1 - bulb * 0.22;            // điểm ra khỏi da (ở mép mặt cắt)
    const ey = dims.top(ex, dims.Z1);
    const base = [ex - axis[0] * depth, ey - axis[1] * depth, ez];
    const it = { kind: 'face', exit: [ex, ey, ez], base, axis, radius, bulb, depth, length: cap(f.length ?? 0.75, axis), shafts: f.shafts ?? 1,
      splay: (f.splay ?? 7) * DEG, bend: f.bend ?? (R() - 0.5) * 0.25, gland: f.gland ?? true, muscle: f.muscle ?? true, side: f.side ?? (R() < 0.5 ? -1 : 1), seed: Math.floor(R() * 1e6) };
    items.push(it);
    dimples.push({ x: ex, z: dims.Z1, r: f.dimple?.r ?? 0.05, d: f.dimple?.d ?? 0.022 });
    holes.push({ a: [base[0], base[1]], b: [ex, ey - 0.02], r: bulb * 0.95, fade: 0.035, rim: 0.006 });
  }
  const tp = spec.top;
  if (tp && tp.count) {
    const zr = tp.zRange || [dims.Z0 + 0.12, dims.Z1 - 0.12];
    for (let i = 0; i < tp.count; i++) {
      const x = dims.X0 + 0.08 + (dims.X1 - dims.X0 - 0.16) * R(), z = zr[0] + (zr[1] - zr[0]) * R();
      const tl = ((tp.tilt?.[0] ?? 8) + ((tp.tilt?.[1] ?? 28) - (tp.tilt?.[0] ?? 8)) * R()) * DEG, az = R() * Math.PI * 2;
      const axis = [Math.sin(tl) * Math.cos(az), Math.cos(tl), Math.sin(tl) * Math.sin(az)];
      const y = dims.top(x, z);
      const len = (tp.length?.[0] ?? 0.4) + ((tp.length?.[1] ?? 0.8) - (tp.length?.[0] ?? 0.4)) * R();
      items.push({ kind: 'top', exit: [x, y, z], base: [x - axis[0] * 0.12, y - axis[1] * 0.12, z - axis[2] * 0.12], axis, radius: tp.radius ?? 0.0065,
        length: cap(len, axis), shafts: 1, bend: (R() - 0.5) * 0.3, seed: Math.floor(R() * 1e6), depth: 0.12 });
      dimples.push({ x, z, r: 0.03, d: 0.012 });
    }
  }
  return { items, dimples, holes };
}

/** Vật liệu sợi lông: keratin sẫm bóng (lõi M7 softMaterial). */
export function hairMaterial(ctx, o = {}) {
  const m = softMaterial({
    color: o.color || '#2B1A14', roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.12, specularIntensity: 0.9, ior: 1.55,
    sheen: 0.6, sheenColor: new THREE.Color('#8A6A5A'), sheenRoughness: 0.35,
    sss: { wrap: 0.2, scatter: [1, 0.6, 0.45], bleed: 1, curv: 0 },
    trans: { color: '#6A2A14', scale: 0.6, power: 3, distort: 0.3, ambient: 0.01 },
    thin: { base: 0.05, edge: 0.4, edgePow: 2, attr: 0 },
    lobe2: { rough: 0.5, weight: 0.3 },
    pattern: { type: 'fibers', scale: 120, bump: 0.0002, cavity: 0.1, edge: 0.2, dir: [0, 1, 0], tint: [0.04, 0.04, 0.04] },
    saa: 1,
  });
  m.name = 'hair';
  m.userData.softKind = 'hair';
  ctx.look?.useEnv?.(m, 2.2);
  return m;
}

/** Đường tâm một sợi: từ gốc theo trục, ra khỏi da, uốn nhẹ, tới ngọn. */
function shaftPath(it, axis, length, bend, n = 28) {
  const a = new THREE.Vector3(...axis).normalize();
  const side = new THREE.Vector3(a.y, -a.x, 0); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
  const base = new THREE.Vector3(...it.base), total = it.depth + length, pts = [];
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * total, above = Math.max(0, s - it.depth);
    pts.push(base.clone().addScaledVector(a, s).addScaledVector(side, bend * above * above / Math.max(0.2, length)));
  }
  return { pts, uExit: it.depth / total };
}

export function hairFollicle(ctx, block, plan, o = {}) {
  const soft = o.soft;
  const mats = {
    hair: o.materials?.hair || hairMaterial(ctx),
    sheath: o.materials?.sheath || soft.tissue({ type: 'epidermis', color: '#F2B9A8', wet: 1, bump: 0.3, scale: 2 }),
    gland: o.materials?.gland || soft.tissue({ type: 'fat', color: '#F0CF7A', wet: 1, bump: 0.4, scale: 2.5 }),
    muscle: o.materials?.muscle || soft.tissue({ type: 'muscle', color: '#C9535A', wet: 0.9, scale: 3 }),
  };
  const group = new THREE.Group(); group.name = 'hairs';
  const physics = [], anchors = {}, shaftGeos = [];
  const embed = ['skin_corneum', 'skin_epidermis', 'skin_dermis'];
  plan.items.forEach((it, i) => {
    const R = mulberry32(it.seed);
    const hg = new THREE.Group(); hg.name = `hair_${i}`; group.add(hg);
    // sợi (1–3 sợi từ cùng nang, xòe nhẹ)
    for (let k = 0; k < it.shafts; k++) {
      const off = it.shafts === 1 ? 0 : (k / (it.shafts - 1) - 0.5) * 2 * it.splay;
      const ax = [it.axis[0] * Math.cos(off) - it.axis[1] * Math.sin(off), it.axis[0] * Math.sin(off) + it.axis[1] * Math.cos(off), it.axis[2]];
      const len = it.length * (1 - 0.12 * k + 0.08 * (R() - 0.5));
      const { pts, uExit } = shaftPath(it, ax, len, it.bend + (k - 0.5) * 0.04);
      const r0 = it.radius * (1 - 0.08 * k);
      const g = tube(pts, (u) => (u < uExit ? r0 : r0 * Math.max(0.02, Math.pow(1 - (u - uExit) / (1 - uExit), 0.85))), { segments: 60, radial: 10, closeEnd: false });
      shaftGeos.push(g);
    }
    if (it.kind === 'face') {
      const a = it.axis, rb = it.bulb, rh = it.radius;
      // bầu nang sẫm: nhú bì lõm ở đáy, phồng, thu về cổ ôm sợi
      const prof = [[0, rb * 0.32], [rb * 0.28, rb * 0.12], [rb * 0.62, rb * 0.06], [rb * 0.9, rb * 0.35], [rb, rb * 0.7], [rb * 0.86, rb * 1.15],
        [rb * 0.5, rb * 1.65], [rh * 1.7, rb * 2.3], [rh * 1.45, it.depth * 0.55], [0, it.depth * 0.56]];
      const bulb = lathe(prof, { base: it.base, axis: a, radial: 28 });
      // bao rễ: lớn hơn bầu một chút, lùi vào trong mặt cắt → viền nhạt quanh bầu sẫm; loe ở miệng nang
      const d = it.depth;
      const sprof = [[0, -rb * 0.12], [rb * 0.7, -rb * 0.08], [rb * 1.14, rb * 0.45], [rb * 1.16, rb * 0.95], [rb * 0.7, rb * 1.9], [rh * 2.5, rb * 2.8],
        [rh * 2.3, d * 0.75], [rh * 3.2, d * 0.97], [rh * 4.2, d * 1.04], [0, d * 1.05]];
      const sheath = lathe(sprof, { base: [it.base[0], it.base[1], it.base[2] - rb * 0.42], axis: a, radial: 28 });
      mesh(block.deform(bulb), mats.hair, { name: `hair_${i}_bulb`, parent: hg });
      mesh(block.deform(sheath), mats.sheath, { name: `hair_${i}_sheath`, parent: hg });
      const sd = it.side, perp = [a[1] * sd, -a[0] * sd, 0];
      // tuyến bã: chùm 3–5 thùy nhỏ bên hông nang, ~35 % độ sâu dưới da
      if (it.gland) {
        const gg = [], n = 3 + Math.floor(R() * 3);
        const c0 = [it.exit[0] - a[0] * d * 0.38 + perp[0] * rb * 0.95, it.exit[1] - a[1] * d * 0.38 + perp[1] * rb * 0.95];
        for (let k = 0; k < n; k++) {
          const rr = rb * (0.42 + 0.25 * R());
          const g = new THREE.IcosahedronGeometry(rr, 3);
          g.scale(1, 1.15, 0.8);
          g.translate(c0[0] + perp[0] * rb * 0.5 * (R() - 0.2) + a[0] * rb * (k - n / 2) * 0.55, c0[1] + perp[1] * rb * 0.5 * (R() - 0.2) + a[1] * rb * (k - n / 2) * 0.55, block.Z1 - rr * 0.35);
          gg.push(weld(g));
        }
        const merged = mergeIndexed(gg);
        merged.computeVertexNormals();
        mesh(block.deform(merged), mats.gland, { name: `hair_${i}_gland`, parent: hg });
      }
      // cơ dựng lông: dải mảnh từ giữa nang chéo lên ranh thượng bì
      if (it.muscle) {
        const p0 = [it.base[0] + a[0] * d * 0.42 + perp[0] * rb * 0.6, it.base[1] + a[1] * d * 0.42 + perp[1] * rb * 0.6, block.Z1 - 0.004];
        const xe = p0[0] + perp[0] * 0.2, ye = block.y('dermis', xe, block.Z1) - 0.01;
        const pts = [p0, [(p0[0] + xe) / 2 + a[0] * 0.03, (p0[1] + ye) / 2 + 0.01, block.Z1 - 0.002], [xe, ye, block.Z1 - 0.004]];
        mesh(block.deform(tube(pts, (u) => 0.0075 * (0.6 + 0.4 * Math.sin(Math.PI * u)), { segments: 30, radial: 10, flatten: [1, 0.7] })), mats.muscle, { name: `hair_${i}_muscle`, parent: hg });
      }
      anchors[`hair${i}_bulb`] = [it.base[0] + a[0] * rb * 0.6, it.base[1] + a[1] * rb * 0.6, block.Z1];
    }
    anchors[`hair${i}_tip`] = [it.exit[0] + it.axis[0] * it.length, it.exit[1] + it.axis[1] * it.length, it.exit[2] + it.axis[2] * it.length];
    // nang lông (bầu, bao rễ, tuyến bã, cơ dựng lông) là mô mềm nằm trong trung bì; chỉ lông trên mặt cắt mới có nang
    if (hg.children.length) physics.push({ name: `hair_${i}`, object: hg, role: 'soft', support: 'fixed', intentional_embed: embed.slice(), allowOverlapWith: [...embed, 'hair_shafts'] });
  });
  // các sợi gộp một geometry (1 draw call), morph dựng trên geometry gộp
  const shafts = mesh(block.deform(mergeIndexed(shaftGeos)), mats.hair, { name: 'hair_shafts', parent: group });
  physics.push({ name: 'hair_shafts', object: shafts, role: 'solid', intentional_embed: embed.slice(), allowOverlapWith: embed.slice(), support: 'fixed' });   // cắm trong nang: được giữ, không rơi
  group.traverse((m) => { if (m.isMesh) block.track(m); });
  return { group, materials: mats, physics, anchors, plan };
}
