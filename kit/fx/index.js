// index.js — M11 "Hiệu ứng": chỉ mục + trình dựng từ dữ liệu fxFromData(ctx, list).
// Cảnh khai danh sách hiệu ứng là DỮ LIỆU (params.fx của mục timeline, hoặc config.fx), mã cảnh chỉ gọi:
//   const fx = fxFromData(ctx, ctx.params.fx, { anchors: fxPoints });   // trong setup
//   fx.update(tLocal);                                                // cuối update, SAU khi đã đặt vật
// Mỗi mục: { type, id?, at, t0, …tham số riêng }. Tài liệu: fx/README.md.
import * as THREE from 'three';
import { createParticles, FX_VERSION, makePoint, tagFx } from './particles.js';
import { createForceRing, createShockwave } from './forcefield.js';
import { createForceArrow, createArrowPair, createTorqueArrow } from './arrows.js';
import { createSparks } from './sparks.js';
import { createXray } from './xray.js';
import { createTrail } from './trails.js';
import { createImpact, shakeOffset, applyShake } from './impact.js';

export { FX_VERSION, createParticles, createForceRing, createShockwave, createForceArrow, createArrowPair, createTorqueArrow,
  createSparks, createXray, createTrail, createImpact, shakeOffset, applyShake, makePoint, tagFx };

export const FX_TYPES = {
  forceRing: createForceRing, shockwave: createShockwave,
  forceArrow: createForceArrow, arrowPair: createArrowPair, torqueArrow: createTorqueArrow,
  sparks: createSparks,
  particles: createParticles,
  dust: (ctx, o) => createParticles(ctx, { preset: 'dust', ...o }),
  debris: (ctx, o) => createParticles(ctx, { preset: 'debris', ...o }),
  flow: (ctx, o) => createParticles(ctx, { preset: 'flow', ...o }),
  radial: (ctx, o) => createParticles(ctx, { preset: 'radial', ...o }),
  bubbles: (ctx, o) => createParticles(ctx, { preset: 'bubbles', ...o }),
  xray: createXray,
  trail: createTrail,
  impact: createImpact,
};

/**
 * fxFromData(ctx, list, opts) → { object3D, items, byId, update(t), shake(t), dispose }
 * list: [{ type, id?, …}] (bỏ qua mục có `off: true`). opts.anchors: hàm (t, ctx) → { tên: [x,y,z] } dùng cho `at`/`path`
 * dạng chuỗi — có thể RỘNG hơn anchors() của cảnh (vd. quỹ đạo viên bi lúc còn ngoài khung). opts.add (true): thêm vào ctx.scene.
 * shake(t): tổng offset rung của mọi mục impact (để M5 / cảnh cộng vào camera).
 */
export function fxFromData(ctx, list = [], opts = {}) {
  if (opts.anchors) ctx.state.__fxAnchors = opts.anchors;
  const root = new THREE.Group(); root.name = opts.name || 'fx';
  const items = [], byId = {};
  (list || []).forEach((spec, i) => {
    if (!spec || spec.off) return;
    const make = FX_TYPES[spec.type];
    if (!make) { console.warn(`[M11 fx] loại hiệu ứng lạ "${spec.type}" (có: ${Object.keys(FX_TYPES).join(', ')})`); return; }
    const fx = make(ctx, { seed: i + 1, ...spec, anchors: opts.anchors });
    fx.id = spec.id || `${spec.type}_${i}`;
    root.add(fx.object3D); items.push(fx); byId[fx.id] = fx;
  });
  tagFx(root);
  if (opts.add !== false) ctx.scene.add(root);
  return {
    object3D: root, items, byId,
    update(t) { for (const f of items) f.update(t); },
    shake(t) {
      const s = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0, k: 0 };
      for (const f of items) if (f.shake) { const a = f.shake(t); for (const k in s) s[k] += a[k]; }
      return s;
    },
    dispose() { for (const f of items) f.dispose?.(); root.removeFromParent(); },
  };
}

export default fxFromData;
