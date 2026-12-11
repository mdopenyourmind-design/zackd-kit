// hard.js — M6 "Vật liệu cứng": chỉ mục xuất chung.
//   import { hardLib, bevelBox } from '../../materials/hard.js';
//   const H = hardLib(ctx);                       // gọi trong setup (sau env của look, để useEnv có hiệu lực)
//   const thep = await H.steel({ variant: 'forged', wear: 0.6 });
// Xem README_HARD.md.
export { TEX_SETS, pbrFile, loadPBR, colorStats, applyHard, hardMaterial, linColor, metalDetail, woodDetail, leatherDetail, microDetail, bevelBox, bevelCylinder, boxUV } from './textures.js';
export { steel, brass, lead, castIron, rivetGeometry, rivet } from './metal.js';
export { wood, WOOD_SPECIES } from './wood.js';
export { leather, rubber, plastic, concrete, strap } from './leather.js';

import { steel, brass, lead, castIron } from './metal.js';
import { wood } from './wood.js';
import { leather, rubber, plastic, concrete } from './leather.js';
import { loadPBR } from './textures.js';

export const HARD_VERSION = '0.1.0';

// hardLib(ctx) → các hàm vật liệu đã gắn ctx: H.steel(o), H.brass(o), … , H.pbr(name, o)
export function hardLib(ctx) {
  const b = (fn) => (o) => fn(ctx, o);
  return {
    steel: b(steel), brass: b(brass), lead: b(lead), castIron: b(castIron),
    wood: b(wood), leather: b(leather), rubber: b(rubber), plastic: b(plastic), concrete: b(concrete),
    pbr: (name, o) => loadPBR(ctx, name, o),
  };
}
