// wet.js — M7: màng ướt dùng chung + chất lỏng (máu, mủ, nhầy) + hình học giọt có chân nối bề mặt (meniscus).
// Kỹ thuật "ướt" (khóa cho mọi vật liệu mềm):
//   • clearcoat gần như gương (0,03–0,08) phủ trên lớp nền có vi cấu trúc: pháp tuyến clearcoat BÁM dáng lớn nhưng làm mượt
//     vi cấu trúc (follow 0,2–0,7) → highlight to, liền, có hình softbox (env × 2,5–3,5 qua ctx.look.useEnv) trên nền gồ ghề = chiều sâu
//   • gợn nhẹ (noise 2 tỉ lệ) + vệt chảy theo trọng lực (đường mảnh trơn hơn, uTime cho chảy chậm)
//   • thùy specular rộng mềm (lobe2 ≈ 0,55) + thùy sắc (clearcoat) — "highlight mềm rộng + highlight sắc nhỏ"
//   • chất lỏng đục: thấu quang + lớp trong parallax + màu theo độ dày (mép mỏng bão hòa, lõi dày đục), phát sáng lõi nhẹ (mủ)
import * as THREE from 'three';
import { COLOR } from '../core/tokens.js';
import { softMaterial, softify, recomputeSmoothNormals } from './tissue.js';
import { createNoise } from '../core/util.js';

/**
 * wetFilm(material, { amount, ripple, streaks, flow, follow, dir, roughness }) — phủ màng ướt lên một vật liệu (mềm hoặc
 * MeshPhysicalMaterial thường). amount 0..1. Trả lại chính material.
 */
export function wetFilm(m, o = {}) {
  const a = o.amount ?? 1;
  const cfg = { ...(m.userData.softCfg || {}) };
  cfg.coat = { follow: o.follow ?? 0.5, ripple: (o.ripple ?? 1) * 0.0014 * a, rippleScale: o.rippleScale ?? 16, streak: (o.streaks ?? 0.5) * a,
    streakScale: o.streakScale ?? 8, flow: o.flow ?? 0.03, roughStreak: 0.4, dir: o.dir || [0, -1, 0] };
  if (!m.isMeshPhysicalMaterial) { console.warn('[soft] wetFilm cần MeshPhysicalMaterial'); return m; }
  m.clearcoat = Math.max(m.clearcoat || 0, a);
  m.clearcoatRoughness = Math.min(m.clearcoatRoughness ?? 0.1, o.roughness ?? (0.03 + 0.1 * (1 - a)));
  softify(m, cfg);
  m.userData.envBoost = Math.max(m.userData.envBoost || 1, 1.5 + 1.8 * a);
  return m;
}

/** Máu tươi / máu đọng: đỏ sẫm, rất bóng, mép mỏng đỏ tươi trong. */
export function blood({ fresh = 1, glow = 0 } = {}) {
  const base = new THREE.Color(COLOR.bloodWet).lerp(new THREE.Color('#B0141A'), 0.3 * fresh);
  const m = softMaterial({
    color: base, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.025, specularIntensity: 0.9, ior: 1.36,
    sss: { wrap: 0.7, scatter: [1, 0.2, 0.2], bleed: 2, curv: 0.1 },
    trans: { color: '#FF2A1E', scale: 1.6, power: 2.2, distort: 0.5, ambient: 0.05, forward: 0.5 },
    thin: { base: 0.05, edge: 0.9, edgePow: 1.8, attr: 1 },
    lobe2: { rough: 0.45, weight: 0.25 },
    depth: { deep: '#2E0204', edge: '#E8261E', amount: 1.1 },
    inner: { amount: 0.2, depth: 0.02, scale: 20, contrast: 1.2, dark: '#a07070', light: '#ffffff' },
    coat: { follow: 0.15, ripple: 0.0008, rippleScale: 24, streak: 0.3, streakScale: 10, flow: 0.04, roughStreak: 0.2 },
    glow: glow ? { color: '#FF2010', intensity: glow, power: 0.5 } : null,
    attr: true,
  });
  m.name = 'blood'; m.userData.softKind = 'liquid'; m.userData.envBoost = 3.2;
  return m;
}

/**
 * Mủ: bán trong có độ đục (lõi kem gần trắng, thân vàng chanh, mép mỏng vàng bão hòa trong), ướt bóng, phát sáng lõi nhẹ.
 * glow 0..1 (0,35 mặc định — STYLE_BIBLE: "phát sáng nhẹ"; muốn loe thì ctx.look.markBloom và glow > 1).
 */
export function pus({ glow = 0.12, opacity = 1, color } = {}) {
  // kem ngả vàng nâu (không vàng chanh): albedo thấp để tone map không nén thành mảng phẳng — khối đọc bằng specular + tán xạ thuận + lõi đục
  const base = new THREE.Color(color || '#E8C27E');
  const m = softMaterial({
    color: base.clone().multiplyScalar(0.6), roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1, ior: 1.42,
    sheen: 0.3, sheenColor: new THREE.Color('#FFF2C0'), sheenRoughness: 0.35,
    sss: { wrap: 0.45, scatter: [1, 0.62, 0.28], bleed: 2.8, curv: 0.2 },     // phía tối ngả cam (vàng sẫm đọc thành ô liu)
    trans: { color: '#F29A28', scale: 1.4, power: 2.2, distort: 0.55, ambient: 0.09, forward: 1.0 },
    thin: { base: 0.12, edge: 0.9, edgePow: 1.5, attr: 1 },
    lobe2: { rough: 0.45, weight: 0.35 },
    depth: { deep: '#D08A40', edge: '#EAA020', amount: 1.0 },           // lõi dày: kem đục ngả nâu; mép mỏng: hổ phách trong
    inner: { amount: 0.55, depth: 0.05, scale: 14, contrast: 1.9, dark: '#C47E40', light: '#FFF1CC' },  // đục: các cụm bạch cầu lơ lửng
    pattern: { type: 'mottle', scale: 9, bump: 0.004, cavity: 0.0, edge: 0.3, tint: [0.03, 0.03, 0.06] },
    coat: { follow: 0.25, ripple: 0.0009, rippleScale: 22, streak: 0.2, streakScale: 12, flow: 0.03, roughStreak: 0.2 },
    glow: glow > 0 ? { color: '#FFD050', intensity: glow, power: 1.6 } : null,
    attr: true,
    transparent: opacity < 1, opacity,
  });
  m.name = 'pus'; m.userData.softKind = 'liquid'; m.userData.envBoost = 0.8;   // env thấp: đáy giọt không ngả ô liu vì phản chiếu phông xanh
  return m;
}

/** Nhầy / dịch trong: gần trong suốt, rất bóng. Vật trong suốt ghi alpha < 1 (post M2 grade một phần — chấp nhận được). */
export function mucus({ opacity = 0.55, tint = '#F6EED6' } = {}) {
  const m = softMaterial({
    color: tint, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1, ior: 1.34,
    transparent: true, opacity, depthWrite: false,
    sss: { wrap: 0.5, scatter: [1, 0.9, 0.7], bleed: 1, curv: 0 },
    thin: { base: 0.3, edge: 0.7, edgePow: 2, attr: 0 },
    coat: { follow: 0.2, ripple: 0.0012, rippleScale: 20, streak: 0.5, streakScale: 10, flow: 0.05, roughStreak: 0.3 },
    lobe2: { rough: 0.35, weight: 0.3 },
  });
  m.name = 'mucus'; m.userData.softKind = 'liquid'; m.userData.envBoost = 3.0;
  return m;
}

// ------------------------------------------------------------------------------------------
// Hình học
// ------------------------------------------------------------------------------------------
/**
 * dropGeometry({ radius, height, foot, seed, wobble, segments }) — giọt chất lỏng có CHÂN loe lõm (meniscus) nối mặt đỡ:
 * gốc tọa độ = tâm chân trên mặt đỡ, trục +y = pháp tuyến mặt. Chân rộng radius·(1+foot), chạm mặt tiếp tuyến.
 * aSoft.x = độ mỏng (chân + mép = mỏng). Đặt lên mặt bằng placeOnSurface(mesh, point, normal).
 */
export function dropGeometry({ radius = 0.08, height = 0.09, foot = 0.45, seed = 2, wobble = 0.05, segments = 72, rings = 48 } = {}) {
  const pts = [];
  const yc = height * 0.48, hb = height * 0.52;
  const nTop = Math.round(rings * 0.7);
  for (let i = 0; i <= nTop; i++) {                     // vòm: elip từ đỉnh xuống quá xích đạo
    const th = Math.PI / 2 - (i / nTop) * (Math.PI / 2 + 0.75);
    pts.push(new THREE.Vector2(Math.max(1e-4, radius * Math.cos(th)), yc + hb * Math.sin(th)));
  }
  const p0 = pts[pts.length - 1], pf = new THREE.Vector2(radius * (1 + foot), 0), c = new THREE.Vector2(p0.x * 0.98 + (pf.x - p0.x) * 0.15, 0);
  const nFoot = rings - nTop;
  for (let i = 1; i <= nFoot; i++) {                    // chân lõm: Bézier bậc 2, tiếp tuyến mặt đỡ ở mép ngoài
    const t = i / nFoot, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, d = t * t;
    pts.push(new THREE.Vector2(a * p0.x + b * c.x + d * pf.x, a * p0.y + b * c.y + d * pf.y + (i === nFoot ? -0.002 * radius : 0)));
  }
  pts[0].x = 0;
  pts.reverse();                                        // Lathe: điểm từ dưới lên → pháp tuyến hướng ra ngoài
  const g = new THREE.LatheGeometry(pts, segments);
  const nz = createNoise(seed);
  const pos = g.attributes.position, thin = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = Math.min(1, y / (height * 0.3));          // chân bám mặt: không lắc
    const w = 1 + wobble * k * nz.noise3(x / radius * 1.3, y / radius * 1.3, z / radius * 1.3);
    pos.setXYZ(i, x * w, y * (1 + wobble * 0.5 * k * nz.noise3(x / radius + 5, y / radius, z / radius)), z * w);
    const r = Math.hypot(x, z);
    thin[i * 2] = Math.min(1, Math.max(0, (r - radius * 0.85) / (radius * foot + 1e-6))) * 0.8 + (1 - Math.min(1, y / height)) * 0.15;
    thin[i * 2 + 1] = 0;
  }
  g.setAttribute('aSoft', new THREE.BufferAttribute(thin, 2));
  recomputeSmoothNormals(g);
  return g;
}

/**
 * meniscus({ radius, height, spread, segments }) — vành lõm nối một vật trụ / cầu (bán kính radius ở độ cao height) với mặt
 * đỡ (y = 0), loe ra radius + spread. Dùng chung vật liệu với chất lỏng hoặc màng ướt. Trục +y = pháp tuyến mặt.
 */
export function meniscus({ radius = 0.05, height = 0.03, spread = 0.03, segments = 64, rings = 16 } = {}) {
  const pts = [new THREE.Vector2(radius * 0.92, height * 1.25)];
  for (let i = 0; i <= rings; i++) {
    const a = Math.PI + (i / rings) * (Math.PI / 2);   // cung lõm: tâm (radius + spread, height)
    pts.push(new THREE.Vector2(radius + spread + spread * Math.cos(a), height + height * Math.sin(a)));
  }
  pts[pts.length - 1].y = -0.001 * radius;
  pts.reverse();
  const g = new THREE.LatheGeometry(pts, segments);
  const pos = g.attributes.position, a = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) { const r = Math.hypot(pos.getX(i), pos.getZ(i)); a[i * 2] = Math.min(1, (r - radius) / spread) * 0.9; }
  g.setAttribute('aSoft', new THREE.BufferAttribute(a, 2));
  recomputeSmoothNormals(g);
  return g;
}

/** Đặt vật (gốc = chân) lên một điểm của mặt đỡ với pháp tuyến cho trước. */
export function placeOnSurface(obj, point, normal) {
  obj.position.set(...(Array.isArray(point) ? point : point.toArray()));
  const n = Array.isArray(normal) ? new THREE.Vector3(...normal) : normal.clone();
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n.normalize());
  return obj;
}
