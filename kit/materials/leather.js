// leather.js — M6: vật liệu điện môi không phải gỗ: da thuộc, cao su, nhựa, bê tông; + hình học đai da strap().
// Mọi hàm vật liệu async (ctx, opts) → MeshPhysicalMaterial đã chỉnh (lõi applyHard của textures.js).
import * as THREE from 'three';
import { hardMaterial, leatherDetail, microDetail, linColor, seedOf } from './textures.js';

// leather({ color '#5E4030', wear 0..1, grainScale, set 'brown_leather' | 'Leather026_2K', seed }) — da thuộc: hạt sần
// (normal brown_leather + lỗ chân da thủ tục), sheen nhẹ, mép và chỗ mòn sáng + nhám hơn, nếp gấp mảnh.
export async function leather(ctx, o = {}) {
  const wear = o.wear ?? 0.4, scale = (o.scale ?? 1.6) * (o.grainScale ?? 1);
  const color = linColor(o.color ?? '#5E4030');
  return hardMaterial(ctx, {
    name: 'leather', set: o.set || 'brown_leather',
    params: {
      color, metalness: 0, roughness: 1, specularIntensity: 0.6,
      sheen: 0.35, sheenRoughness: 0.55, sheenColor: color.clone().lerp(new THREE.Color(1, 1, 1), 0.35),
      clearcoat: o.polish ?? 0.12, clearcoatRoughness: 0.45,
    },
    hard: {
      triplanar: o.triplanar ?? true, scale, rotation: o.rotation || 0,
      normalize: { chroma: 0.25, contrast: 1.25 }, normalScale: o.normalScale ?? 1.1,
      roughRange: o.rough || [0.4, 0.74], specAA: 0.6, cavity: 0.7,
      edge: { width: o.edgeWidth ?? 0.03, dark: 0.15, wear: 0.9 * wear },
    },
    detail: {
      ...leatherDetail(ctx, { seed: seedOf(o.seed ?? 5507) }), scale: o.detailScale ?? scale * 1.2, normalScale: 0.5,
      blotch: 0.3 + 0.7 * wear, blotchColor: 0.3, blotchRough: -0.25, scratch: 0.3 + 0.5 * wear, scratchColor: 0.3, scratchRough: 0.15,
      pits: 0.6, pitsColor: 0.35,
    },
    env: o.env ?? 0,
  });
}

// rubber({ color '#262628', wear }) — cao su: nhám đều, vỏ cam mịn, bụi bám mép
export async function rubber(ctx, o = {}) {
  const scale = o.scale ?? 4;
  return hardMaterial(ctx, {
    name: 'rubber',
    params: { color: linColor(o.color ?? '#262628'), metalness: 0, roughness: o.roughness ?? 0.82, specularIntensity: 0.45, sheen: 0.25, sheenRoughness: 0.7, sheenColor: new THREE.Color(0.25, 0.25, 0.27) },
    hard: {
      triplanar: o.triplanar ?? true, scale, specAA: 0.5, cavity: 0.4,
      edge: { width: o.edgeWidth ?? 0.03, dust: 0.25 * (o.wear ?? 0.5), dustColor: '#77736c' },
    },
    detail: { ...microDetail(ctx, { seed: seedOf(o.seed ?? 7703), peel: 1.6 }), scale: o.detailScale ?? scale, normalScale: 0.6, blotch: 0.4, blotchColor: 0.15, blotchRough: 0.1, scratch: 0.3, scratchColor: 0.4, scratchRough: 0.1, pits: 0.5, pitsColor: 0.3 },
    env: o.env ?? 0,
  });
}

// plastic({ color, gloss 0..1 }) — nhựa đúc: gloss cao → roughness thấp + clearcoat; vỏ cam rất nhẹ
export async function plastic(ctx, o = {}) {
  const gloss = Math.min(1, Math.max(0, o.gloss ?? 0.6)), scale = o.scale ?? 3;
  return hardMaterial(ctx, {
    name: 'plastic',
    params: {
      color: linColor(o.color ?? '#DCD6CA'), metalness: 0, roughness: 0.58 - 0.46 * gloss, specularIntensity: 1,
      clearcoat: 0.6 * gloss, clearcoatRoughness: 0.06 + 0.2 * (1 - gloss),
    },
    hard: { triplanar: o.triplanar ?? true, scale, specAA: 0.7, cavity: 0.3, edge: { width: o.edgeWidth ?? 0.03, wear: 0.15 } },
    detail: { ...microDetail(ctx, { seed: seedOf(o.seed ?? 7711), peel: 0.6 }), scale: o.detailScale ?? scale, normalScale: 0.18 + 0.2 * (1 - gloss), blotch: 0.25, blotchColor: 0.05, blotchRough: 0.3, scratch: o.scratches ?? 0.25, scratchColor: 0.05, scratchRough: 0.2, pits: 0.15, pitsColor: 0.2 },
    env: o.env ?? (0.8 + 0.8 * gloss),
  });
}

// concrete({ set 'Concrete034_2K' | 'concrete_floor_worn_001', color '#9C978F' }) — bê tông / sàn: nhám, rỗ khí, loang
export async function concrete(ctx, o = {}) {
  const scale = o.scale ?? 0.8;
  return hardMaterial(ctx, {
    name: 'concrete', set: o.set || 'Concrete034_2K',
    params: { color: linColor(o.color ?? '#9C978F'), metalness: 0, roughness: 1, specularIntensity: 0.4 },
    hard: {
      triplanar: o.triplanar ?? true, scale, normalize: { chroma: 0.15, contrast: 1.3 }, normalScale: 1.2,
      roughRange: [0.72, 0.96], specAA: 0.4, cavity: 0.6, edge: { width: o.edgeWidth ?? 0.03, wear: 0.3 },
    },
    detail: { ...microDetail(ctx, { seed: seedOf(o.seed ?? 9901), peel: 1.2 }), scale: o.detailScale ?? scale * 4, normalScale: 0.5, blotch: 0.6, blotchColor: 0.15, blotchRough: 0.05, scratch: 0.2, scratchColor: 0.1, scratchRough: 0, pits: 0.8, pitsColor: 0.5 },
    env: o.env ?? 0,
  });
}

// ------------------------------------------------------------------------------------------------
// strap(points, { width, thickness, side | normalAt, segments, uvScale, closed, caps }) — đai da có bề dày ôm theo đường cong.
//  points: Vector3[] (đi qua, CatmullRom centripetal). Hướng bề ngang của đai:
//   - normalAt(p, i, t) → Vector3 pháp tuyến bề mặt mà đai nằm lên (đai nằm áp mặt; bề ngang ⟂ tiếp tuyến và pháp tuyến), hoặc
//   - side: Vector3 cố định (bề ngang), mặc định (1,0,0).
//  Tiết diện chữ nhật, 4 mặt tách đỉnh (mép vuông bắt sáng đúng), mép vát nhỏ bevel (tỉ lệ bề dày), có nắp hai đầu.
//  UV: u theo bề ngang (đơn vị thế giới × uvScale), v theo chiều dài → texture da không méo.
export function strap(points, { width = 1, thickness = 0.12, side = null, normalAt = null, segments = 96, uvScale = 1, closed = false, caps = true, bevel = 0.3 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
  const len = curve.getLength(), n = segments;
  const P = [], N = [], UV = [], I = [];
  const T = new THREE.Vector3(), B = new THREE.Vector3(), Nn = new THREE.Vector3(), p = new THREE.Vector3();
  const sideV = (side || new THREE.Vector3(1, 0, 0)).clone().normalize();
  const hw = width / 2, ht = thickness / 2, bv = Math.min(bevel * thickness, hw * 0.4);
  // tiết diện (x theo bề ngang, y theo bề dày) gồm 8 điểm vát; mỗi cạnh một mặt riêng
  const prof = [[-hw + bv, ht], [hw - bv, ht], [hw, ht - bv], [hw, -ht + bv], [hw - bv, -ht], [-hw + bv, -ht], [-hw, -ht + bv], [-hw, ht - bv]];
  const E = prof.length, frames = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n; curve.getPointAt(t, p); curve.getTangentAt(t, T);
    if (normalAt) { Nn.copy(normalAt(p, i, t)).normalize(); B.crossVectors(T, Nn).normalize(); Nn.crossVectors(B, T).normalize(); }
    else { B.copy(sideV).addScaledVector(T, -sideV.dot(T)).normalize(); Nn.crossVectors(B, T).normalize(); }
    frames.push({ p: p.clone(), B: B.clone(), N: Nn.clone(), v: t * len });
  }
  const at = (f, q) => new THREE.Vector3().copy(f.p).addScaledVector(f.B, q[0]).addScaledVector(f.N, q[1]);
  for (let e = 0; e < E; e++) {
    const a = prof[e], b = prof[(e + 1) % E];
    const en = new THREE.Vector2(-(b[1] - a[1]), b[0] - a[0]).normalize();       // pháp tuyến mặt cạnh trong tiết diện
    const base = P.length / 3;
    for (let i = 0; i <= n; i++) {
      const f = frames[i], nn = new THREE.Vector3().addScaledVector(f.B, en.x).addScaledVector(f.N, en.y).normalize();
      for (const [q, uu] of [[a, a[0] + a[1]], [b, b[0] + b[1]]]) {
        const v3 = at(f, q); P.push(v3.x, v3.y, v3.z); N.push(nn.x, nn.y, nn.z); UV.push(uu * uvScale, f.v * uvScale);
      }
      if (i < n) { const k = base + i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
  }
  if (caps && !closed) for (const [fi, s] of [[0, -1], [n, 1]]) {
    const f = frames[fi], tn = new THREE.Vector3(); curve.getTangentAt(fi / n, tn); tn.multiplyScalar(s);
    const base = P.length / 3;
    for (const q of prof) { const v3 = at(f, q); P.push(v3.x, v3.y, v3.z); N.push(tn.x, tn.y, tn.z); UV.push(q[0] * uvScale, q[1] * uvScale); }
    for (let k = 1; k < E - 1; k++) s > 0 ? I.push(base, base + k, base + k + 1) : I.push(base, base + k + 1, base + k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setIndex(I);
  g.computeBoundingSphere();
  return g;
}
