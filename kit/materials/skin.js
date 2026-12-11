// skin.js — M7: da người cận cảnh.
// Kỹ thuật: lõi softMaterial (tissue.js) với
//   • tán xạ giả: wrap theo kênh (đỏ loang xa, xanh lam gần như Lambert) × độ cong màn hình + mép bóng đổ ngả đỏ
//   • thấu quang DICE theo độ mỏng (mép nhìn xiên + aSoft.x do hình học cấp: vành tai, đầu ngón, mép mỏng) → ửng hồng khi ngược sáng
//   • normal vi mô TRIPLANAR từ Skin_Human_002 (2 tỉ lệ, theo đơn vị cảnh — không cần UV, không giãn) + lỗ chân lông thủ tục
//   • specular hai thùy (thùy rộng 0,5 + thùy dầu sắc, mặt nạ dầu từ SPEC) + lọc phương sai pháp tuyến (không lấp lánh)
//   • biến thiên màu: vết loang từ COLOR (độ chói chuẩn hóa) + ửng đỏ theo aSoft.y (khớp, đầu ngón) + tĩnh mạch mờ dưới da (parallax)
import * as THREE from 'three';
import { COLOR } from '../core/tokens.js';
import { softMaterial } from './tissue.js';

export const SKIN_TEX = Object.freeze({
  normal: 'tex/Skin_Human_002/Skin_Human_002_NRM.png',
  color: 'tex/Skin_Human_002/Skin_Human_002_COLOR.png',
  spec: 'tex/Skin_Human_002/Skin_Human_002_SPEC.png',
  veins: 'tex/Organic_Matter_001/Organic_matter_001_COLOR.jpg',
});

const TONES = { light: '#E2C0B0', mid: '#C9A08C', shadow: COLOR.skinShadow };   // be hồng bão hòa thấp (tán xạ + grade M2 đã thêm đỏ / bão hòa)

/**
 * skin({ tone, pores, hair, wetness, sss, scale, flush, veins, tex, attr })
 *  tone: 'light' | 'mid' | màu hex (mặc định trộn skinLight/skinMid)
 *  pores 0..1 (độ sâu lỗ chân lông + vân), wetness 0..1 (dầu → ướt), sss 0..1 (tán xạ + thấu quang),
 *  scale = số đơn vị cảnh cho 1 cm da (mặc định 0,35). Nếp mịn có hướng (dir = trục chi, mặc định [1,0,0]: vân ngang vuông góc trục) + lỗ chân lông nhỏ, thưa.
 *  flush: { color, amount } trộn theo aSoft.y (cần setSoftAttr), veins: 0..1 tĩnh mạch mờ (cần tex.veins), tex: kết quả loadSkinTextures.
 *  hair: chưa hỗ trợ (bỏ qua, cảnh báo).
 */
const SSS_MM = 3;   // hồ sơ tán xạ da của pass SSS (M2) phủ ±3 mm
export function skin(o = {}) {
  const tone = o.tone || 'light';
  const base = TONES[tone] ? new THREE.Color(TONES[tone]) : new THREE.Color(tone);
  if (!TONES[tone] && typeof tone !== 'string') base.set(COLOR.skinLight);
  const pores = o.pores ?? 1, wet = o.wetness ?? 0.15, sss = o.sss ?? 1, cm = o.scale ?? 0.35;
  if (o.hair) console.warn('[soft] skin({hair:true}) chưa hỗ trợ — bỏ qua');
  const tex = o.tex || {};
  // Da khô mặc định: roughness 0,45–0,6, thùy rộng mềm, sheen nhẹ ở góc lướt; tán xạ ít đỏ (nền be hồng bão hòa thấp — grade M2 đã tăng bão hòa)
  const cfg = {
    color: base, roughness: 0.56 - 0.16 * wet, specularIntensity: 0.42, ior: 1.4,
    clearcoat: 0.03 + 0.5 * wet, clearcoatRoughness: 0.42 - 0.3 * wet,
    sheen: 0.55, sheenColor: new THREE.Color('#FFE4D8'), sheenRoughness: 0.6,
    // wrap giảm một nửa (0,36 → 0,18) từ khi có pass SSS màn hình của M2: tán xạ thật do pass làm, wrap chỉ giữ phần rất gần
    sss: { wrap: 0.18 * sss, scatter: [1, 0.62, 0.52], bleed: 1.8 * sss, curv: 0.22 / cm },
    trans: { color: '#FF8C74', scale: 2.6 * sss, power: 2.0, distort: 0.45, ambient: 0.012 * sss },
    thin: { base: 0.03 * sss, edge: 0.6 * sss, edgePow: 2.2, attr: sss },
    lobe2: { rough: 0.62 - 0.2 * wet, weight: 0.4 + 0.3 * wet },
    pattern: { type: 'pores', scale: 13 / cm, bump: 0.0022 * cm * pores, cavity: 0.12 * pores, edge: 0.3, dir: o.dir || [1, 0, 0], tint: [0.025, 0.07, 0.085] },
    roughVar: 0.08,
    depth: { deep: '#C08A80', edge: '#F6CDBE', amount: 0.25 * sss },
    attr: o.attr ?? !!o.flush,
    saa: 1.6,
  };
  if (tex.normal) cfg.tri = { normal: tex.normal, color: tex.color, spec: tex.spec, scale: 1.1 / cm, strength: 0.45 * pores, detail: 2.3, detailStrength: 0.35 * pores, colorAmt: 0.3, specAmt: 0.5, specRough: 0.18 };
  if (o.flush) { const f = o.flush === true ? {} : o.flush; cfg.mask = { color: f.color || '#E2A096', amount: f.amount ?? 0.5, roughness: -1, clearcoatRoughness: -1, glow: 0 }; }
  if (o.veins && tex.veins) cfg.cap = { tex: tex.veins, amount: 0.15 * o.veins, scale: 0.35 / cm, depth: 0.06 * cm, bump: 0.0, color: '#A08AA6' };
  const m = softMaterial(cfg);
  m.name = 'skin';
  m.userData.softKind = 'skin';
  m.userData.envBoost = 0.8 + 1.2 * wet;
  // pass SSS màn hình của M2 (core/post.js, README_LOOK.md mục 5b): mặt nạ đọc material.userData.sss / sssWorld.
  // sssWorld = bề rộng hồ sơ ±3 mm theo thang cảnh (cm đơn vị / 1 cm) × o.sssWidth (mặc định 1,1: đọc rõ ở khung macro).
  m.userData.sss = Math.min(1, Math.max(0, sss));
  m.userData.sssWorld = SSS_MM * 0.1 * cm * (o.sssWidth ?? 1.1);
  return m;
}

/** Nạp texture da qua ctx.assets (cache của lõi). Trả { normal, color, spec, veins }. */
export async function loadSkinTextures(ctx) {
  const ld = (p, srgb) => ctx.assets.texture(p, { srgb, repeat: true, anisotropy: 8 });
  const [normal, color, spec, veins] = await Promise.all([ld(SKIN_TEX.normal, false), ld(SKIN_TEX.color, true), ld(SKIN_TEX.spec, false), ld(SKIN_TEX.veins, true)]);
  return { normal, color, spec, veins };
}
