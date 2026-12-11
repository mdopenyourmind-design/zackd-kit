// wood.js — M6: gỗ. wood(ctx, { species, grainScale, finish, color, wear, seed, triplanar, scale, rotation })
// Màu: ảnh màu của bộ texture được CHUẨN HÓA về `color` (mặc định tokens.COLOR.wood): giữ biến thiên vân (độ sáng + một
// phần sắc độ) nhưng trung bình đúng màu token → không sẫm / cam như ảnh gốc. color: 'native' = giữ màu ảnh.
// Thớ: normal của bộ texture + lớp thớ tưa / lỗ mạch thủ tục chạy theo hướng vân (axis của bộ).
import { hardMaterial, woodDetail, linColor, seedOf } from './textures.js';

export const WOOD_SPECIES = Object.freeze({
  oak: { set: 'oak_veneer_01', axis: 'v', scale: 1.5, chroma: 0.45, contrast: 1.35, ns: 1.1 },
  walnut: { set: 'Wood066_2K', axis: 'u', scale: 1.3, chroma: 0.4, contrast: 1.15, ns: 1.0 },
  plywood: { set: 'plywood', axis: 'u', scale: 1.2, chroma: 0.4, contrast: 1.25, ns: 0.9 },
  mahogany: { set: 'wood_table_001', axis: 'v', scale: 1.4, chroma: 0.35, contrast: 1.1, ns: 1.0 },
});

const FINISH = {
  //          dải roughness   clearcoat  ccRough  nhân màu  normal  thớ   env
  raw:       { rough: [0.62, 0.92], cc: 0, ccr: 0.4, mul: 1.0, ns: 1.0, det: 1.0, env: 0 },
  oiled:     { rough: [0.34, 0.58], cc: 0.3, ccr: 0.32, mul: 0.86, ns: 0.8, det: 0.75, env: 1.3 },
  varnished: { rough: [0.38, 0.6], cc: 1.0, ccr: 0.07, mul: 0.9, ns: 0.6, det: 0.5, env: 1.6 },
};

export async function wood(ctx, o = {}) {
  const sp = WOOD_SPECIES[o.species] ? o.species : 'oak', S = WOOD_SPECIES[sp];
  const fin = FINISH[o.finish] ? o.finish : 'raw', F = FINISH[fin];
  const native = o.color === 'native';
  const color = native ? linColor('#ffffff') : linColor(o.color ?? ctx.tokens.COLOR.wood);
  color.multiplyScalar(F.mul);
  const scale = (o.scale ?? S.scale) * (o.grainScale ?? 1), seed = seedOf(o.seed ?? 3301);
  const det = woodDetail(ctx, { seed, axis: S.axis });
  const wear = o.wear ?? 0.25;
  return hardMaterial(ctx, {
    name: `wood_${sp}_${fin}`, set: S.set,
    params: {
      color, metalness: 0, roughness: 1, specularIntensity: fin === 'raw' ? 0.45 : 0.7,
      clearcoat: F.cc, clearcoatRoughness: F.ccr,
    },
    hard: {
      triplanar: o.triplanar ?? true, scale, rotation: o.rotation || 0,
      normalize: native ? null : { chroma: S.chroma, contrast: S.contrast * (fin === 'raw' ? 1 : 1.08) },
      normalScale: (o.normalScale ?? S.ns) * F.ns, roughRange: o.rough || F.rough, specAA: 0.5,
      aoIntensity: 0.6, cavity: 0.6,
      edge: { width: o.edgeWidth ?? 0.03, dark: 0.0, wear: 0.35 * wear, dust: 0.0 },
    },
    detail: {
      ...det, scale: o.detailScale ?? scale * 2.2, normalScale: 0.9 * F.det,
      blotch: 0.5, blotchColor: 0.12, blotchRough: 0.2, scratch: 0.4 * wear, scratchColor: 0.15, scratchRough: 0.15,
      pits: 0.7 * F.det, pitsColor: 0.45,
    },
    env: o.env ?? F.env,
  });
}
