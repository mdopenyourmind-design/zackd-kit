// metal.js — M6: kim loại. Mọi hàm async (ctx, opts) → MeshPhysicalMaterial đã chỉnh (metalness 1, env riêng qua ctx.look.useEnv).
// Màu là F0 TUYẾN TÍNH. Thép: xám trung tính hơi ấm (r ≥ g ≥ b), không ngả xanh.
// Chung cho mọi hàm: { triplanar=true, scale (lặp texture / đơn vị cảnh), detailScale, seed, env (hệ số useEnv), tint,
//   edgeWidth (bề rộng mép theo đơn vị cảnh, mặc định 0.03 — cảnh tính bằng cm thì đặt ≈ 1) }.
import * as THREE from 'three';
import { hardMaterial, metalDetail, linColor, seedOf } from './textures.js';

const STEEL = {
  //           bộ texture PBR    F0 tuyến tính             dải roughness   normal  búa  chải  env   lặp
  forged:   { set: 'Metal038_2K', color: [0.56, 0.546, 0.522], rough: [0.15, 0.4], ns: 0.5, hammer: 1, brushed: 0, env: 2.6, scale: 1.4, colC: 0.9 },
  polished: { set: 'Metal032_2K', color: [0.64, 0.63, 0.61], rough: [0.05, 0.13], ns: 0.1, hammer: 0, brushed: 0, env: 2.3, scale: 1.2, colC: 0.35 },
  brushed:  { set: 'Metal009_2K', color: [0.69, 0.675, 0.65], rough: [0.2, 0.4], ns: 0.35, hammer: 0, brushed: 1, env: 2.7, scale: 1.6, colC: 0.5 },
  blued:    { set: 'Metal032_2K', color: [0.10, 0.125, 0.19], rough: [0.16, 0.3], ns: 0.15, hammer: 0, brushed: 0, env: 3.2, scale: 1.2, colC: 0.4 },
};

// steel({ variant:'forged'|'polished'|'brushed'|'blued', wear 0..1, scratches 0..1, edgeDark 0..1, tint, rough:[min,max] })
//  wear: loang mòn + mép bị miết sáng; scratches: vết xước (cả roughness lẫn normal); edgeDark: cáu bẩn tối ở mép/khe.
export async function steel(ctx, o = {}) {
  const v = STEEL[o.variant] ? o.variant : 'forged', P = STEEL[v];
  const wear = o.wear ?? 0.5, scr = o.scratches ?? 0.5, ed = o.edgeDark ?? 0.25;
  const color = linColor(P.color); if (o.tint) color.multiply(linColor(o.tint));
  const scale = (o.scale ?? P.scale), seed = seedOf(o.seed ?? 1107);
  const det = metalDetail(ctx, { seed, hammer: o.hammer ?? P.hammer, brushed: P.brushed });
  return hardMaterial(ctx, {
    name: `steel_${v}`, set: o.set || P.set,
    params: { color, metalness: 1, roughness: 1, clearcoat: v === 'blued' ? 0.35 : 0, clearcoatRoughness: 0.12 },
    hard: {
      triplanar: o.triplanar ?? true, scale, rotation: o.rotation || 0,
      normalize: { chroma: 0, contrast: o.colorContrast ?? P.colC }, normalScale: o.normalScale ?? P.ns,
      roughRange: o.rough || P.rough, specAA: 0.8, cavity: 0.5, useAO: false,
      edge: { width: o.edgeWidth ?? 0.03, dark: ed, wear: wear * 0.9 },
    },
    detail: {
      ...det, scale: o.detailScale ?? scale * 1.6, normalScale: v === 'polished' ? 0.25 : 0.7,
      blotch: 0.35 + 0.65 * wear, blotchColor: 0.22, blotchRough: 0.35,
      scratch: scr, scratchColor: 0.25, scratchRough: v === 'polished' ? 0.35 : 0.3,
      pits: v === 'polished' ? 0.15 * wear : 0.35 + 0.4 * wear, pitsColor: 0.55,
    },
    env: o.env ?? P.env,
  });
}

// brass({ wear, scratches, tarnish 0..1, tint }) — đồng thau hơi cũ: vàng ấm, loang xỉn, rỗ ngả nâu, mép miết sáng
export async function brass(ctx, o = {}) {
  const wear = o.wear ?? 0.45, tar = o.tarnish ?? 0.4, scale = o.scale ?? 1.3;
  const color = linColor(o.color ?? [0.74, 0.52, 0.25]); if (o.tint) color.multiply(linColor(o.tint));
  return hardMaterial(ctx, {
    name: 'brass', set: o.set || 'Metal032_2K',
    params: { color, metalness: 1, roughness: 1 },
    hard: {
      triplanar: o.triplanar ?? true, scale, normalize: { chroma: 0, contrast: 0.6 }, normalScale: 0.18,
      roughRange: o.rough || [0.2, 0.42], specAA: 0.8, cavity: 0.55, useAO: false,
      edge: { width: o.edgeWidth ?? 0.03, dark: 0.15 + 0.3 * tar, wear: 0.8 * wear },
    },
    detail: {
      ...metalDetail(ctx, { seed: seedOf(o.seed ?? 2203) }), scale: o.detailScale ?? scale * 1.8, normalScale: 0.45,
      blotch: 0.3 + 0.7 * tar, blotchColor: 0.3, blotchRough: 0.45,
      scratch: o.scratches ?? 0.35, scratchColor: 0.2, scratchRough: 0.22, pits: 0.3 + 0.5 * tar, pitsColor: 0.7,
    },
    env: o.env ?? 2.4,
  });
}

// lead({ wear, oxide 0..1 }) — chì: xám xỉn hơi lam rất nhẹ, mềm, nhiều vết móp nhỏ, oxit sáng loang
export async function lead(ctx, o = {}) {
  const ox = o.oxide ?? 0.5, scale = o.scale ?? 1.5;
  const color = linColor(o.color ?? [0.34, 0.345, 0.355]); if (o.tint) color.multiply(linColor(o.tint));
  return hardMaterial(ctx, {
    name: 'lead', set: o.set || 'Metal046B_2K',
    params: { color, metalness: 0.92, roughness: 1 },
    hard: {
      triplanar: o.triplanar ?? true, scale, normalize: { chroma: 0, contrast: 0.7 }, normalScale: 0.45,
      roughRange: o.rough || [0.42, 0.72], specAA: 0.8, cavity: 0.5, useAO: false,
      edge: { width: o.edgeWidth ?? 0.03, dark: 0.1, wear: 0.6 * (o.wear ?? 0.5) },
    },
    detail: {
      ...metalDetail(ctx, { seed: seedOf(o.seed ?? 6401), hammer: 0.45 }), scale: o.detailScale ?? scale * 1.5, normalScale: 0.8,
      blotch: 0.4 + 0.6 * ox, blotchColor: 0.35, blotchRough: 0.25,
      scratch: o.scratches ?? 0.4, scratchColor: 0.3, scratchRough: -0.15, pits: 0.6, pitsColor: 0.5,
    },
    env: o.env ?? 2.2,
  });
}

// castIron({ wear, rust 0..1 }) — gang đúc: tối, sần cát đúc, mép mòn sáng
export async function castIron(ctx, o = {}) {
  const scale = o.scale ?? 1.6;
  const color = linColor(o.color ?? [0.21, 0.205, 0.2]); if (o.tint) color.multiply(linColor(o.tint));
  return hardMaterial(ctx, {
    name: 'castIron', set: o.set || 'Metal046B_2K',
    params: { color, metalness: 0.88, roughness: 1 },
    hard: {
      triplanar: o.triplanar ?? true, scale, normalize: { chroma: 0, contrast: 1.0 }, normalScale: 0.9,
      roughRange: o.rough || [0.52, 0.86], specAA: 0.8, cavity: 0.6, useAO: false,
      edge: { width: o.edgeWidth ?? 0.03, dark: 0.1, wear: 0.9 * (o.wear ?? 0.5) },
    },
    detail: {
      ...metalDetail(ctx, { seed: seedOf(o.seed ?? 8807) }), scale: o.detailScale ?? scale * 2, normalScale: 0.7,
      blotch: 0.5, blotchColor: 0.3, blotchRough: 0.2, scratch: 0.25, scratchColor: 0.35, scratchRough: -0.2, pits: 0.9, pitsColor: 0.6,
    },
    env: o.env ?? 2.2,
  });
}

// ------------------------------------------------------------------------------------------------
// Đinh tán
// rivetGeometry({ radius 1, height 0.55, seg 32 }) — mũ vòm có gờ chân nhỏ (bắt sáng), đáy ở y = 0, trục Y
export function rivetGeometry({ radius = 1, height = 0.55, seg = 32 } = {}) {
  const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(radius * 1.04, 0), new THREE.Vector2(radius * 1.04, height * 0.08)];
  const A = 10;
  for (let i = 0; i <= A; i++) {               // vòm elip
    const a = (Math.PI / 2) * (i / A);
    pts.push(new THREE.Vector2(radius * Math.cos(a), height * 0.1 + height * 0.9 * Math.sin(a)));
  }
  const g = new THREE.LatheGeometry(pts, seg);
  g.computeVertexNormals();
  return g;
}
// rivet(material, list [{ p: Vector3, n: Vector3 }], { radius, height, geometry, castShadow }) → InstancedMesh
export function rivet(material, list, { radius = 1, height = 0.55, geometry = null, castShadow = true } = {}) {
  const geo = geometry || rivetGeometry({ radius: 1, height: height / radius });
  const im = new THREE.InstancedMesh(geo, material, list.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(radius, radius, radius);
  list.forEach((it, i) => { Q.setFromUnitVectors(UP, (it.n || UP).clone().normalize()); M.compose(it.p, Q, S); im.setMatrixAt(i, M); });
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = castShadow; im.receiveShadow = true;
  return im;
}
